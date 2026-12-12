'use strict';
// Alleen voor bot-eigenaren: custom bots maken en beheren. Een custom bot draait op de Flash-code met
// een eigen token, naam, avatar, kleur en status, en telt mee in het Flash-netwerk.
// De supervisor (modules/custombots/supervisor.js) pikt wijzigingen binnen customBots.checkSeconds op.
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const config = require('../../modules/core/config');
const secret = require('../../modules/core/secret');
const shardStats = require('../../modules/core/shardStats');
const { CustomBot } = require('../../database/models');
const { inviteUrl } = require('../../modules/welcome/handlers');
const { num, escapeMd } = require('../../modules/core/utils');
const { onoff } = require('../../modules/core/emojis');

const API = 'https://discord.com/api/v10';
const HEX = /^#?[0-9a-f]{6}$/i;
// Privileged intents die de bot gebruikt (zie index.js): leden en berichtinhoud.
const FLAG_MEMBERS = (1 << 14) | (1 << 15);
const FLAG_CONTENT = (1 << 18) | (1 << 19);

async function discord(token, route, init = {}) {
  const res = await fetch(API + route, {
    ...init,
    headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json', ...init.headers },
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.message || `HTTP ${res.status}`), { status: res.status });
  return body;
}

/** Naam en/of avatar van de bot-gebruiker aanpassen. Retourneert een waarschuwing of null. */
async function brand(token, { name, avatar }) {
  const body = {};
  if (name) body.username = name;
  if (avatar) {
    const res = await fetch(avatar.url, { signal: AbortSignal.timeout(15000) });
    body.avatar = `data:${avatar.contentType || 'image/png'};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
  }
  if (!Object.keys(body).length) return null;
  try { await discord(token, '/users/@me', { method: 'PATCH', body: JSON.stringify(body) }); return null; } catch (e) { return e.message; }
}

const color = (s) => (s && HEX.test(s) ? `#${s.replace('#', '').toUpperCase()}` : null);
const statuses = (s) => String(s || '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 10).map((x) => x.slice(0, 128));
const days = (n) => n * 24 * 3600 * 1000;
const d = (date) => `<t:${Math.floor(new Date(date).getTime() / 1000)}:R>`;

module.exports = {
  data: new SlashCommandBuilder().setName('bots').setDescription('Custom bots op Flash maken en beheren (alleen bot-eigenaren).')
    .addSubcommand((s) => s.setName('create').setDescription('Nieuwe custom bot')
      .addStringOption((o) => o.setName('token').setDescription('Bot-token uit de Developer Portal').setRequired(true))
      .addUserOption((o) => o.setName('owner').setDescription('Klant (eigenaar van de bot)').setRequired(true))
      .addIntegerOption((o) => o.setName('days').setDescription('Looptijd abonnement in dagen').setRequired(true).setMinValue(1).setMaxValue(3650))
      .addStringOption((o) => o.setName('name').setDescription('Naam van de bot (wordt ook de gebruikersnaam)').setMaxLength(32))
      .addStringOption((o) => o.setName('color').setDescription('Accentkleur, bijv. #FF0066'))
      .addStringOption((o) => o.setName('status').setDescription('Statusregels, gescheiden door | (leeg = standaard)'))
      .addAttachmentOption((o) => o.setName('avatar').setDescription('Profielfoto')))
    .addSubcommand((s) => s.setName('list').setDescription('Alle custom bots'))
    .addSubcommand((s) => s.setName('edit').setDescription('Branding of eigenaar wijzigen (herstart de bot)')
      .addStringOption((o) => o.setName('bot').setDescription('Custom bot').setRequired(true).setAutocomplete(true))
      .addStringOption((o) => o.setName('name').setDescription('Nieuwe naam').setMaxLength(32))
      .addStringOption((o) => o.setName('color').setDescription('Accentkleur, bijv. #FF0066 (of "reset")'))
      .addStringOption((o) => o.setName('status').setDescription('Statusregels, gescheiden door | (of "reset")'))
      .addAttachmentOption((o) => o.setName('avatar').setDescription('Nieuwe profielfoto'))
      .addUserOption((o) => o.setName('owner').setDescription('Nieuwe eigenaar'))
      .addStringOption((o) => o.setName('token').setDescription('Nieuwe token (na een reset in de Developer Portal)')))
    .addSubcommand((s) => s.setName('extend').setDescription('Abonnement verlengen (of inkorten met een negatief getal)')
      .addStringOption((o) => o.setName('bot').setDescription('Custom bot').setRequired(true).setAutocomplete(true))
      .addIntegerOption((o) => o.setName('days').setDescription('Aantal dagen').setRequired(true).setMinValue(-3650).setMaxValue(3650)))
    .addSubcommand((s) => s.setName('toggle').setDescription('Custom bot aan of uit zetten')
      .addStringOption((o) => o.setName('bot').setDescription('Custom bot').setRequired(true).setAutocomplete(true))
      .addBooleanOption((o) => o.setName('enabled').setDescription('Aan of uit').setRequired(true)))
    .addSubcommand((s) => s.setName('delete').setDescription('Custom bot verwijderen (stopt hem en wist de token)')
      .addStringOption((o) => o.setName('bot').setDescription('Custom bot').setRequired(true).setAutocomplete(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  ownerOnly: true,
  dmAllowed: true,
  cooldown: 2,
  async execute(interaction, { t, lang }) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply(ui.EPHEMERAL);
    if (config.customBots?.enabled === false) return interaction.editReply(ui.error(t('custombots.disabled')));
    if (!secret.available()) return interaction.editReply(ui.error(t('custombots.no_secret')));
    const later = t('custombots.applies_soon', { s: config.customBots?.checkSeconds ?? 30 });

    if (sub === 'create') {
      const token = interaction.options.getString('token').trim();
      let me; let app;
      try {
        [me, app] = await Promise.all([discord(token, '/users/@me'), discord(token, '/applications/@me')]);
      } catch (e) {
        return interaction.editReply(ui.error(t('custombots.bad_token', { error: e.message })));
      }
      if (!me.bot) return interaction.editReply(ui.error(t('custombots.bad_token', { error: 'not a bot token' })));
      if (me.id === interaction.client.user.id) return interaction.editReply(ui.error(t('custombots.is_flash')));
      if (await CustomBot.exists({ clientId: me.id })) return interaction.editReply(ui.error(t('custombots.exists')));
      const missing = [!(app.flags & FLAG_MEMBERS) && 'Server Members Intent', !(app.flags & FLAG_CONTENT) && 'Message Content Intent'].filter(Boolean);
      if (missing.length) return interaction.editReply(ui.error(t('custombots.intents', { intents: missing.join(', ') })));

      const c = interaction.options.getString('color');
      if (c && !color(c)) return interaction.editReply(ui.error(t('custombots.bad_color')));
      const name = interaction.options.getString('name')?.trim() || me.username;
      const warn = await brand(token, { name: name !== me.username && name, avatar: interaction.options.getAttachment('avatar') });
      const owner = interaction.options.getUser('owner');
      const bot = await CustomBot.create({
        clientId: me.id, name, ownerId: owner.id, tokenEnc: secret.encrypt(token), color: color(c),
        statuses: statuses(interaction.options.getString('status')),
        expiresAt: new Date(Date.now() + days(interaction.options.getInteger('days'))), createdBy: interaction.user.id,
      });
      return interaction.editReply(ui.msg({
        title: t('custombots.created', { name: escapeMd(name) }),
        icon: 'bot',
        color: 'success',
        description: [
          `${t('custombots.owner')}: <@${owner.id}>`,
          `${t('custombots.expires')}: ${d(bot.expiresAt)}`,
          `${t('custombots.invite')}: ${inviteUrl(me.id)}`,
          warn ? `-# ${t('custombots.brand_failed', { error: warn })}` : null,
          `-# ${later}`,
        ].filter(Boolean).join('\n'),
      }));
    }

    if (sub === 'list') {
      const bots = await CustomBot.find().sort({ expiresAt: 1 }).lean();
      const live = await shardStats.perBot().catch(() => new Map());
      const running = (b) => live.has(b.clientId);
      const lines = bots.map((b) => {
        const s = live.get(b.clientId);
        const expired = new Date(b.expiresAt) < new Date();
        const state = expired ? t('custombots.state_expired') : !b.enabled ? t('custombots.state_off') : running(b) ? t('custombots.state_on') : t('custombots.state_starting');
        return `${onoff(running(b))} **${escapeMd(b.name)}** \`${b.clientId}\` • ${state}\n-# <@${b.ownerId}> • ${t('custombots.expires')} ${d(b.expiresAt)}${s ? ` • ${num(s.guilds, lang)} servers • ${num(s.members, lang)} ${t('owner.members')}` : ''}${b.lastError ? `\n-# ${escapeMd(b.lastError)}` : ''}`;
      });
      return interaction.editReply(ui.msg({
        title: t('custombots.list_title'),
        icon: 'bot',
        description: ui.clip(lines.join('\n'), 3500) || t('custombots.none'),
      }));
    }

    const id = interaction.options.getString('bot');
    const bot = await CustomBot.findOne({ clientId: id });
    if (!bot) return interaction.editReply(ui.error(t('custombots.not_found')));

    if (sub === 'delete') {
      await bot.deleteOne();
      return interaction.editReply(ui.success(t('custombots.deleted', { name: escapeMd(bot.name) }) + `\n-# ${later}`));
    }
    if (sub === 'toggle') {
      bot.enabled = interaction.options.getBoolean('enabled');
      bot.lastError = null;
      await bot.save();
      return interaction.editReply(ui.success(t(bot.enabled ? 'custombots.enabled' : 'custombots.disabled_bot', { name: escapeMd(bot.name) }) + `\n-# ${later}`));
    }
    if (sub === 'extend') {
      const base = Math.max(Date.now(), bot.expiresAt.getTime());
      const n = interaction.options.getInteger('days');
      // Verlengen telt vanaf nu als het al verlopen was; inkorten vanaf de huidige einddatum.
      bot.expiresAt = new Date((n > 0 ? base : bot.expiresAt.getTime()) + days(n));
      await bot.save();
      return interaction.editReply(ui.success(t('custombots.extended', { name: escapeMd(bot.name), date: d(bot.expiresAt) })));
    }

    // edit
    const o = interaction.options;
    const newToken = o.getString('token')?.trim();
    if (newToken) {
      const me = await discord(newToken, '/users/@me').catch(() => null);
      if (me?.id !== bot.clientId) return interaction.editReply(ui.error(t('custombots.token_mismatch')));
      bot.tokenEnc = secret.encrypt(newToken);
    }
    const c = o.getString('color');
    if (c) {
      if (c === 'reset') bot.color = null;
      else if (color(c)) bot.color = color(c);
      else return interaction.editReply(ui.error(t('custombots.bad_color')));
    }
    const st = o.getString('status');
    if (st) bot.statuses = st === 'reset' ? [] : statuses(st);
    if (o.getUser('owner')) bot.ownerId = o.getUser('owner').id;
    const name = o.getString('name')?.trim();
    const warn = await brand(newToken || secret.decrypt(bot.tokenEnc), { name, avatar: o.getAttachment('avatar') });
    if (name && !warn) bot.name = name;
    bot.lastError = null;
    bot.markModified('statuses');
    await bot.save(); // ook zonder wijziging: nieuwe updatedAt = herstart
    return interaction.editReply(ui.success(t('custombots.edited', { name: escapeMd(bot.name) })
      + (warn ? `\n-# ${t('custombots.brand_failed', { error: warn })}` : '') + `\n-# ${later}`));
  },
  async autocomplete(interaction) {
    if (!config.owners.includes(interaction.user.id)) return interaction.respond([]);
    const q = interaction.options.getFocused().toLowerCase();
    const bots = await CustomBot.find({}, { name: 1, clientId: 1 }).lean();
    return interaction.respond(bots.filter((b) => b.name.toLowerCase().includes(q) || b.clientId.includes(q))
      .slice(0, 25).map((b) => ({ name: `${b.name} (${b.clientId})`.slice(0, 100), value: b.clientId })));
  },
};
