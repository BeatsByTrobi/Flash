'use strict';
// Prefix-commands (bijv. "!balance" of "!eco balance") voor servers die ze aanzetten met /config prefix.
// De slash commands blijven ongewijzigd: een bericht wordt omgezet naar een nagebootste interactie met
// dezelfde opties, en via runCommand() uitgevoerd met dezelfde rechten- en cooldowncontroles.
//
// Opties worden op volgorde gelezen. De laatste tekstoptie krijgt alle overgebleven tekst
// ("!mod ban @iemand spammen in alle kanalen"); opties daarna worden van achteren gelezen
// ("!eco sell golden_koi 3"). Tekst met spaties kan ook tussen "aanhalingstekens".
const {
  ApplicationCommandOptionType: T, CommandInteractionOptionResolver, MessageFlags, MessageFlagsBitField,
} = require('discord.js');
const { tree, runCommand } = require('./commandHandler');
const i18n = require('./i18n');
const ui = require('./ui');
const logger = require('./logger');
const settings = require('./guildSettings');

const isSub = (o) => o.type === T.Subcommand || o.type === T.SubcommandGroup;
const TRUE = new Set(['true', 'yes', 'y', 'on', 'ja', 'aan', '1', 'enable']);
const FALSE = new Set(['false', 'no', 'n', 'off', 'nee', 'uit', '0', 'disable']);

/** Splitst tekst in woorden (met "aanhalingstekens") en onthoudt waar elk woord staat. */
function tokenize(text) {
  const out = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(text))) out.push({ text: m[1] ?? m[2], start: m.index, end: m.index + m[0].length, quoted: m[1] !== undefined });
  return out;
}

/** Zoekt het command bij de eerste woorden: "balance", "eco balance" of "search google ...". */
function resolve(client, tokens) {
  const tr = tree(client.commands);
  const first = tokens[0]?.text.toLowerCase();
  if (!first) return null;
  const solo = tr.standalone.get(first);
  if (solo) return { cmd: solo, used: 1, path: [first] };
  const g = tr.top.get(first);
  const next = tokens[1]?.text.toLowerCase();
  const r = g && next && g.routes.get(next);
  if (r) return r.mode === 'hoist' ? { cmd: r.cmd, used: 1, path: [first] } : { cmd: r.cmd, used: 2, path: [first, next] };
  // Kort: "!balance" zonder categorie. Bij dubbele namen (bijv. search) wint het command met die categorienaam.
  const matches = [...client.commands.values()].filter((c) => c.data.name === first && !c.ownerOnly);
  const cmd = matches.find((c) => c.topName === first) || matches[0];
  if (!cmd) return null;
  return { cmd, used: 1, path: cmd.topName === first ? [first] : [cmd.topName, first] };
}

const ID = (re, s) => (re.exec(s) || /^(\d{17,20})$/.exec(s))?.[1];

/** Zet één woord om naar een optie-object zoals discord.js het in een interactie heeft. Retourneert null als het niet past. */
async function parseValue(opt, raw, message) {
  const base = { name: opt.name, type: opt.type };
  const pickChoice = (v) => {
    if (!opt.choices?.length) return v;
    const c = opt.choices.find((x) => String(x.value).toLowerCase() === String(v).toLowerCase() || x.name.toLowerCase() === String(v).toLowerCase());
    return c ? c.value : null;
  };
  switch (opt.type) {
    case T.String: {
      let v = pickChoice(raw);
      if (v === null || v === '') return null;
      if (opt.max_length) v = v.slice(0, opt.max_length);
      if (opt.min_length && v.length < opt.min_length) return null;
      return { ...base, value: v };
    }
    case T.Integer:
    case T.Number: {
      const n = opt.type === T.Integer ? Number.parseInt(raw, 10) : Number.parseFloat(String(raw).replace(',', '.'));
      if (!Number.isFinite(n) || (opt.type === T.Integer && String(n) !== String(raw).replace(/^\+/, ''))) return null;
      if ((opt.min_value !== undefined && n < opt.min_value) || (opt.max_value !== undefined && n > opt.max_value)) return null;
      const v = pickChoice(n);
      return v === null ? null : { ...base, value: v };
    }
    case T.Boolean: {
      const s = String(raw).toLowerCase();
      if (TRUE.has(s)) return { ...base, value: true };
      if (FALSE.has(s)) return { ...base, value: false };
      return null;
    }
    case T.User:
    case T.Mentionable: {
      const uid = ID(/^<@!?(\d+)>$/, raw);
      const user = uid && await message.client.users.fetch(uid).catch(() => null);
      if (user) return { ...base, value: user.id, user, member: await message.guild.members.fetch(user.id).catch(() => null) ?? undefined };
      if (opt.type === T.User) return null;
      const role = message.guild.roles.cache.get(ID(/^<@&(\d+)>$/, raw));
      return role ? { ...base, value: role.id, role } : null;
    }
    case T.Channel: {
      const channel = message.guild.channels.cache.get(ID(/^<#(\d+)>$/, raw));
      if (!channel || (opt.channel_types?.length && !opt.channel_types.includes(channel.type))) return null;
      return { ...base, value: channel.id, channel };
    }
    case T.Role: {
      const role = message.guild.roles.cache.get(ID(/^<@&(\d+)>$/, raw));
      return role ? { ...base, value: role.id, role } : null;
    }
    default:
      return null;
  }
}

/** Leest de opties uit de woorden. Retourneert { options } of { error: optienaam }. */
async function parseOptions(opts, tokens, text, message) {
  const values = new Map();
  const attachments = [...message.attachments.values()];
  const greedy = opts.findLastIndex((o) => o.type === T.String);
  let lo = 0;
  let hi = tokens.length;

  const fill = async (opt, tok) => {
    const v = tok && await parseValue(opt, tok.text, message);
    if (v) values.set(opt.name, v);
    return !!v;
  };

  const before = greedy === -1 ? opts : opts.slice(0, greedy);
  for (const opt of before) {
    if (opt.type === T.Attachment) {
      const a = attachments.shift();
      if (a) values.set(opt.name, { name: opt.name, type: opt.type, value: a.id, attachment: a });
      continue;
    }
    if (lo < hi && await fill(opt, tokens[lo])) lo++;
  }
  if (greedy !== -1) {
    for (const opt of opts.slice(greedy + 1).reverse()) {
      if (opt.type === T.Attachment) {
        const a = attachments.shift();
        if (a) values.set(opt.name, { name: opt.name, type: opt.type, value: a.id, attachment: a });
        continue;
      }
      if (hi > lo + 1 && await fill(opt, tokens[hi - 1])) hi--;
    }
    if (lo < hi) {
      const rest = hi - lo === 1 && tokens[lo].quoted ? tokens[lo].text : text.slice(tokens[lo].start, tokens[hi - 1].end);
      await fill(opts[greedy], { text: rest.trim() });
    }
  }

  const missing = opts.find((o) => o.required && !values.has(o.name));
  if (missing) return { error: missing.name };
  // Discord levert opties in de volgorde van de definitie.
  return { options: opts.filter((o) => values.has(o.name)).map((o) => values.get(o.name)) };
}

/** Gebruiksregel, bijv. "!eco sell <what> [amount]". */
function usage(prefix, path, opts) {
  return `${prefix}${path.join(' ')} ${opts.map((o) => (o.required ? `<${o.name}>` : `[${o.name}]`)).join(' ')}`.trim();
}

/** Een object dat genoeg op een ChatInputCommandInteraction lijkt voor de commands. */
function fakeInteraction(message, cmd, data, t) {
  let sent = null;
  const clean = (p) => {
    const { ephemeral, fetchReply, withResponse, ...rest } = typeof p === 'string' ? { content: p } : p;
    // Ephemeral bestaat niet bij gewone berichten: dan gewoon zichtbaar.
    if (rest.flags !== undefined) rest.flags = Number(new MessageFlagsBitField(rest.flags).remove(MessageFlags.Ephemeral).bitfield);
    rest.allowedMentions = { parse: [], ...rest.allowedMentions, repliedUser: false };
    return rest;
  };
  const send = async (p) => {
    sent = await message.reply({ ...clean(p), failIfNotExists: false });
    return sent;
  };
  const me = message.guild.members.me;
  const i = {
    id: message.id,
    client: message.client,
    applicationId: message.client.application?.id,
    commandName: cmd.topName,
    guild: message.guild,
    guildId: message.guildId,
    channel: message.channel,
    channelId: message.channelId,
    user: message.author,
    member: message.member,
    memberPermissions: message.channel.permissionsFor(message.member),
    appPermissions: me ? message.channel.permissionsFor(me) : null,
    locale: message.guild.preferredLocale,
    guildLocale: message.guild.preferredLocale,
    createdTimestamp: message.createdTimestamp,
    createdAt: message.createdAt,
    options: new CommandInteractionOptionResolver(message.client, data, {}),
    deferred: false,
    replied: false,
    ephemeral: false,
    inGuild: () => true,
    inCachedGuild: () => true,
    inRawGuild: () => false,
    isRepliable: () => true,
    isCommand: () => true,
    isChatInputCommand: () => true,
    isAutocomplete: () => false,
    async reply(p) {
      const msg = await send(p);
      i.replied = true;
      return p?.withResponse ? { resource: { message: msg } } : msg;
    },
    async deferReply() {
      i.deferred = true;
      message.channel.sendTyping().catch(() => {});
    },
    async editReply(p) {
      i.replied = true;
      return sent ? sent.edit(clean(p)) : send(p);
    },
    async followUp(p) {
      return message.channel.send(clean(p));
    },
    async fetchReply() { return sent; },
    async deleteReply() { await sent?.delete().catch(() => {}); },
    // Formulieren (modals) kunnen alleen via een echte slash command-interactie.
    async showModal() {
      i.replied = true;
      return send(ui.warning(t('prefix.slash_only', { cmd: `/${(cmd.paths?.[0]?.path || cmd.data.name)}` })));
    },
  };
  return i;
}

/**
 * Verwerkt een bericht als prefix-command. Retourneert true als het een (poging tot een) command was.
 * @param {import('discord.js').Message} message
 * @param {object} s serverinstellingen
 */
async function handle(message, s) {
  const prefix = s.prefix?.value || '!';
  if (!s.prefix?.enabled || !message.content.startsWith(prefix)) return false;
  const text = message.content.slice(prefix.length);
  const tokens = tokenize(text);
  const found = resolve(message.client, tokens);
  if (!found) return false; // onbekend: misschien voor een andere bot

  const { cmd, path } = found;
  let rest = tokens.slice(found.used);
  const t = i18n.bind(await settings.language(message.guildId));

  // Subcommands en groepen kiezen: "!ticket close", "!config automod words add ...".
  let opts = cmd.data.toJSON().options || [];
  const chain = [];
  while (opts.some(isSub)) {
    const name = rest[0]?.text.toLowerCase();
    const o = opts.find((x) => isSub(x) && x.name === name);
    if (!o) {
      const subs = opts.filter(isSub).map((x) => `\`${x.name}\``).join(', ');
      await message.reply({ ...ui.error(t('prefix.choose_sub', { cmd: `${prefix}${[...path, ...chain.map((c) => c.name)].join(' ')}`, subs })), failIfNotExists: false, allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
      return true;
    }
    chain.push(o);
    rest = rest.slice(1);
    opts = o.options || [];
  }

  const parsed = await parseOptions(opts, rest, text, message);
  if (parsed.error) {
    const u = usage(prefix, [...path, ...chain.map((c) => c.name)], opts);
    await message.reply({ ...ui.error(t('prefix.invalid_option', { option: parsed.error, usage: `\`${u}\`` })), failIfNotExists: false, allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
    return true;
  }

  // Terug in de vorm van een interactie: [groep > subcommand > opties].
  let data = parsed.options;
  for (const o of [...chain].reverse()) data = [{ name: o.name, type: o.type, options: data }];

  try {
    await runCommand(cmd, fakeInteraction(message, cmd, data, t));
  } catch (e) {
    logger.error(`Fout in prefix-command ${path.join(' ')} (guild ${message.guildId}):`, e);
  }
  return true;
}

module.exports = { handle, tokenize, parseOptions, resolve };
