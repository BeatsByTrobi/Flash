'use strict';
// AutoMod: woordenfilter, anti-link en anti-spam. Acties: delete, warn of timeout.
const { PermissionFlagsBits } = require('discord.js');
const { findBadWord } = require('./normalize');
const { levenshtein } = require('../core/utils');
const i18n = require('../core/i18n');
const logs = require('../logging/logger');
const cases = require('../moderation/cases');
const { clip } = require('../core/ui');

const URL_RE = /(?:https?:\/\/|www\.)[^\s<]+|(?:\b[a-z0-9-]+\.)+(?:com|net|org|nl|be|de|io|gg|xyz|ru|co|me|tv|ly|app|dev|link|site|info|online|shop|store|club|top|live)\b[^\s<]*/gi;
const INVITE_RE = /(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg|discord\.me)\/[\w-]+/i;

// In-memory spamgegevens per gebruiker: { times: number[], contents: string[] }
const spam = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of spam) if (now - (v.times.at(-1) || 0) > 60000) spam.delete(k);
}, 60000).unref();

function isExempt(message, am) {
  const m = message.member;
  if (!m) return true;
  if (m.permissions.has(PermissionFlagsBits.ManageMessages) || m.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (am.ignoredChannels?.includes(message.channelId) || am.ignoredChannels?.includes(message.channel.parentId)) return true;
  if (am.ignoredRoles?.some((r) => m.roles.cache.has(r))) return true;
  return false;
}

function domainAllowed(url, allowed) {
  try {
    const host = new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, '').toLowerCase();
    return allowed.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

function checkLinks(content, cfg) {
  if (!cfg.enabled) return null;
  if (INVITE_RE.test(content)) return cfg.allowInvites ? null : 'invite';
  const urls = content.match(URL_RE) || [];
  const bad = urls.find((u) => !domainAllowed(u, cfg.allowedDomains || []));
  return bad ? 'link' : null;
}

function checkSpam(message, cfg) {
  if (!cfg.enabled) return null;
  if (message.mentions.users.size + message.mentions.roles.size > cfg.maxMentions) return 'mentions';
  const key = `${message.guildId}:${message.author.id}`;
  const now = Date.now();
  const data = spam.get(key) || { times: [], contents: [] };
  data.times = data.times.filter((t) => now - t < cfg.intervalSeconds * 1000);
  data.times.push(now);
  data.contents = [...data.contents.slice(-9), message.content.toLowerCase().trim()];
  spam.set(key, data);
  if (data.times.length > cfg.maxMessages) return 'flood';
  const last = message.content.toLowerCase().trim();
  if (last && data.contents.filter((c) => c === last).length >= cfg.maxDuplicates) return 'duplicate';
  return null;
}

async function punish(message, action, reasonKey, s, detail) {
  const t = i18n.bind(s.language || i18n.DEFAULT);
  const reason = t('automod.reason', { reason: t(`automod.reasons.${reasonKey}`) });
  await message.delete().catch(() => {});

  if (action === 'warn') {
    await cases.create(message.guild, { type: 'warn', user: message.author, moderator: message.client.user, reason }, t);
  } else if (action === 'timeout' && message.member?.moderatable) {
    const ms = (s.automod.timeoutSeconds || 300) * 1000;
    await message.member.timeout(ms, reason).catch(() => {});
    await cases.create(message.guild, { type: 'timeout', user: message.author, moderator: message.client.user, reason, duration: ms }, t);
  }

  // Korte melding in het kanaal die zichzelf verwijdert.
  const notice = await message.channel.send({
    content: t('automod.notice', { user: `${message.author}`, reason: t(`automod.reasons.${reasonKey}`) }),
    allowedMentions: { users: [message.author.id] },
  }).catch(() => null);
  if (notice) setTimeout(() => notice.delete().catch(() => {}), 6000).unref();

  logs.send(message.guild, 'automod', (lt) => ({
    title: lt('logs.automod.title'),
    thumbnail: message.author.displayAvatarURL({ size: 128 }),
    fields: [
      { name: lt('common.user'), value: `${message.author} (\`${message.author.id}\`)` },
      { name: lt('common.channel'), value: `${message.channel}` },
      { name: lt('common.reason'), value: lt(`automod.reasons.${reasonKey}`) + (detail ? ` (\`${detail}\`)` : '') },
      { name: lt('automod.action'), value: lt(`automod.actions.${action}`) },
      { name: lt('common.content'), value: clip(message.content || '-', 1000) },
    ],
  }), { kind: 'delete' });
}

/** Retourneert true als het bericht door AutoMod afgehandeld (verwijderd) is. */
async function handle(message, s) {
  const am = s.automod;
  if (!am?.enabled || !message.content || isExempt(message, am)) return false;
  if (!message.guild.members.me.permissionsIn(message.channel).has(PermissionFlagsBits.ManageMessages)) return false;

  if (am.words?.enabled) {
    const hit = findBadWord(message.content, am.words.list, levenshtein);
    if (hit) { await punish(message, am.words.action, 'word', s, hit.replace(/./g, (c, i) => (i === 0 ? c : '*'))); return true; }
  }
  const link = checkLinks(message.content, am.antiLink || {});
  if (link) { await punish(message, am.antiLink.action, link, s); return true; }
  const sp = checkSpam(message, am.antiSpam || {});
  if (sp) { await punish(message, am.antiSpam.action, sp, s); return true; }
  return false;
}

module.exports = { handle, checkLinks };
