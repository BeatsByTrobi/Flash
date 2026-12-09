'use strict';
// AutoMod: woordenfilter, anti-link, anti-spam, hoofdletters, emoji-spam en kanaal-flood.
//
// Hoe spam herkend wordt (per gebruiker, per server):
//  - flood:      meer dan maxMessages berichten binnen intervalSeconds (ook als ze allemaal anders zijn)
//  - burst:      4 berichten binnen 2 seconden (dat typt niemand met de hand)
//  - duplicate:  maxDuplicates berichten die (bijna) hetzelfde zijn binnen 30 seconden
//  - mentions:   te veel mentions in één bericht
// Daarnaast per kanaal: komen er van meerdere mensen samen te veel berichten binnen, dan zet
// AutoMod tijdelijk slowmode aan (raid/flood). Zo werkt het ook als twee of meer mensen tegelijk spammen.
//
// Straffen: bij de eerste overtreding (warnFirst) alleen verwijderen + een korte waarschuwing.
// Daarna de ingestelde actie. De berichten van de spam-golf worden in één keer opgeruimd, en
// tijdens een korte "afkoelperiode" worden verdere berichten stil verwijderd in plaats van
// voor elk bericht opnieuw te straffen.
const { PermissionFlagsBits } = require('discord.js');
const { findBadWord, base } = require('./normalize');
const { levenshtein } = require('../core/utils');
const i18n = require('../core/i18n');
const logs = require('../logging/logger');
const cases = require('../moderation/cases');
const { clip } = require('../core/ui');
const logger = require('../core/logger');

const URL_RE = /(?:https?:\/\/|www\.)[^\s<]+|(?:\b[a-z0-9-]+\.)+(?:com|net|org|nl|be|de|io|gg|xyz|ru|co|me|tv|ly|app|dev|link|site|info|online|shop|store|club|top|live)\b[^\s<]*/gi;
const INVITE_RE = /(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg|discord\.me)\/[\w-]+/i;
const CUSTOM_EMOJI_RE = /<a?:\w+:\d+>/g;
const UNICODE_EMOJI_RE = /\p{Extended_Pictographic}/gu;

const DUP_WINDOW = 30000;
const STRIKE_WINDOW = 10 * 60 * 1000; // waarschuwingen tellen 10 minuten mee
const COOLDOWN = 8000; // na een straf: zo lang verdere berichten stil verwijderen

// Per gebruiker: { msgs: [{id, channelId, at, norm}], strikes: [at], cooldownUntil }
const users = new Map();
// Per kanaal: { times: [at], authors: Map<userId, at>, slowUntil, oldSlowmode }
const channels = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of users) {
    if (now - (v.msgs.at(-1)?.at || 0) > 60000 && now - (v.strikes.at(-1) || 0) > STRIKE_WINDOW) users.delete(k);
  }
  for (const [k, v] of channels) if (now - (v.times.at(-1) || 0) > 60000 && !v.slowUntil) channels.delete(k);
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
  if (!cfg?.enabled) return null;
  if (INVITE_RE.test(content)) return cfg.allowInvites ? null : 'invite';
  const urls = content.match(URL_RE) || [];
  const bad = urls.find((u) => !INVITE_RE.test(u) && !domainAllowed(u, cfg.allowedDomains || []));
  return bad ? 'link' : null;
}

/** Tekst vergelijkbaar maken: kleine letters, geen leestekens/emoji, herhalingen samengevouwen. */
function normalize(content) {
  return base(content).replace(CUSTOM_EMOJI_RE, ' ').replace(/[^\p{L}\p{N}]+/gu, '').replace(/(.)\1{2,}/g, '$1$1').slice(0, 300);
}

/** Lijken twee berichten (bijna) op elkaar? */
function similar(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4) return false;
  if (a.includes(b) || b.includes(a)) return Math.min(a.length, b.length) / Math.max(a.length, b.length) > 0.6;
  if (Math.abs(a.length - b.length) > Math.max(a.length, b.length) * 0.3 || a.length > 120 || b.length > 120) return false;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length) >= 0.8;
}

/** Controleert de (al bijgewerkte) berichtgeschiedenis en geeft een spam-reden terug (of null). */
function checkSpam(message, cfg, state) {
  if (!cfg?.enabled) return null;
  if (message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 5 : 0) > cfg.maxMentions) return 'mentions';
  const now = Date.now();
  const windowMs = (cfg.intervalSeconds || 5) * 1000;
  const recent = state.msgs.filter((m) => now - m.at < windowMs);
  if (recent.length > (cfg.maxMessages || 5)) return 'flood';
  if (state.msgs.filter((m) => now - m.at < 2000).length >= 4) return 'flood';
  const norm = state.msgs.at(-1)?.norm;
  if (norm !== undefined && norm) {
    const same = state.msgs.filter((m) => now - m.at < DUP_WINDOW && similar(m.norm, norm)).length;
    if (same >= (cfg.maxDuplicates || 3)) return 'duplicate';
  }
  return null;
}

function checkCaps(content, cfg) {
  if (!cfg?.enabled) return null;
  const letters = content.replace(CUSTOM_EMOJI_RE, '').replace(/<[@#][!&]?\d+>/g, '').replace(/[^\p{L}]/gu, '');
  if (letters.length < (cfg.minLength || 12)) return null;
  const upper = letters.replace(/[^\p{Lu}]/gu, '').length;
  return (upper / letters.length) * 100 >= (cfg.percent || 70) ? 'caps' : null;
}

function checkEmojis(content, cfg) {
  if (!cfg?.enabled) return null;
  const count = (content.match(CUSTOM_EMOJI_RE) || []).length + (content.replace(CUSTOM_EMOJI_RE, '').match(UNICODE_EMOJI_RE) || []).length;
  return count > (cfg.max || 10) ? 'emojis' : null;
}

/** Kanaal-flood: veel berichten van verschillende mensen in korte tijd -> tijdelijk slowmode. */
async function checkRaid(message, cfg, t) {
  if (!cfg?.enabled) return;
  const now = Date.now();
  const st = channels.get(message.channelId) || { times: [], authors: new Map(), slowUntil: 0 };
  st.times = st.times.filter((x) => now - x < cfg.intervalSeconds * 1000);
  st.times.push(now);
  st.authors.set(message.author.id, now);
  for (const [id, at] of st.authors) if (now - at > cfg.intervalSeconds * 1000) st.authors.delete(id);
  channels.set(message.channelId, st);
  if (st.slowUntil > now || st.times.length < cfg.maxMessages || st.authors.size < 2) return;
  const ch = message.channel;
  if (!ch.setRateLimitPerUser || !message.guild.members.me.permissionsIn(ch).has(PermissionFlagsBits.ManageChannels)) return;
  st.slowUntil = now + cfg.durationSeconds * 1000;
  st.oldSlowmode = ch.rateLimitPerUser || 0;
  if (st.oldSlowmode >= cfg.slowmodeSeconds) return;
  await ch.setRateLimitPerUser(cfg.slowmodeSeconds, 'AutoMod: flood').catch(() => {});
  await ch.send(t('automod.raid_on', { seconds: cfg.slowmodeSeconds, minutes: Math.ceil(cfg.durationSeconds / 60) })).catch(() => {});
  setTimeout(async () => {
    st.slowUntil = 0;
    if (ch.rateLimitPerUser === cfg.slowmodeSeconds) {
      await ch.setRateLimitPerUser(st.oldSlowmode || 0, 'AutoMod: flood voorbij').catch(() => {});
      await ch.send(t('automod.raid_off')).catch(() => {});
    }
  }, cfg.durationSeconds * 1000).unref();
}

/** Ruimt de recente berichten van deze gebruiker in dit kanaal op (de hele spam-golf). */
async function cleanup(message, state) {
  const ids = state.msgs.filter((m) => m.channelId === message.channelId && Date.now() - m.at < DUP_WINDOW).map((m) => m.id);
  state.msgs = state.msgs.filter((m) => !ids.includes(m.id));
  if (ids.length > 1 && message.channel.bulkDelete) {
    await message.channel.bulkDelete(ids, true).catch(() => message.delete().catch(() => {}));
  } else {
    await message.delete().catch(() => {});
  }
}

async function punish(message, action, reasonKey, s, state, detail) {
  const t = i18n.bind(s.language || i18n.DEFAULT);
  const am = s.automod;
  const now = Date.now();
  state.strikes = state.strikes.filter((x) => now - x < STRIKE_WINDOW);
  state.strikes.push(now);
  state.cooldownUntil = now + COOLDOWN;

  // Eerste keer: alleen een waarschuwing (tenzij warnFirst uit staat of actie al "delete" is).
  const effective = am.warnFirst !== false && state.strikes.length === 1 && action !== 'delete' ? 'delete' : action;
  const reason = t('automod.reason', { reason: t(`automod.reasons.${reasonKey}`) });

  if (['flood', 'duplicate'].includes(reasonKey)) await cleanup(message, state);
  else await message.delete().catch(() => {});

  try {
    if (effective === 'warn') {
      await cases.create(message.guild, { type: 'warn', user: message.author, moderator: message.client.user, reason }, t);
    } else if (effective === 'timeout' && message.member?.moderatable) {
      const ms = (am.timeoutSeconds || 300) * 1000;
      await message.member.timeout(ms, reason);
      await cases.create(message.guild, { type: 'timeout', user: message.author, moderator: message.client.user, reason, duration: ms }, t);
    }
  } catch (e) {
    logger.debug('AutoMod-straf mislukt:', e.message);
  }

  const key = effective !== action ? 'automod.notice_first' : 'automod.notice';
  const notice = await message.channel.send({
    content: t(key, { user: `${message.author}`, reason: t(`automod.reasons.${reasonKey}`), action: t(`automod.actions.${action}`) }),
    allowedMentions: { users: [message.author.id] },
  }).catch(() => null);
  if (notice) setTimeout(() => notice.delete().catch(() => {}), 7000).unref();

  logs.send(message.guild, 'automod', (lt) => ({
    title: lt('logs.automod.title'),
    thumbnail: message.author.displayAvatarURL({ size: 128 }),
    fields: [
      { name: lt('common.user'), value: `${message.author} (\`${message.author.id}\`)` },
      { name: lt('common.channel'), value: `${message.channel}` },
      { name: lt('common.reason'), value: lt(`automod.reasons.${reasonKey}`) + (detail ? ` (\`${detail}\`)` : '') },
      { name: lt('automod.action'), value: lt(`automod.actions.${effective}`) },
      { name: lt('common.content'), value: clip(message.content || '-', 1000) },
    ],
  }), { kind: 'delete' });
}

/** Retourneert true als het bericht door AutoMod afgehandeld (verwijderd) is. */
async function handle(message, s) {
  const am = s.automod;
  if (!am?.enabled || isExempt(message, am)) return false;
  if (!message.guild.members.me.permissionsIn(message.channel).has(PermissionFlagsBits.ManageMessages)) return false;
  const t = i18n.bind(s.language || i18n.DEFAULT);

  // Bijhouden vóór de controles, zodat alle berichten (ook zonder tekst) meetellen.
  const key = `${message.guildId}:${message.author.id}`;
  const state = users.get(key) || { msgs: [], strikes: [], cooldownUntil: 0 };
  users.set(key, state);
  const now = Date.now();
  state.msgs = state.msgs.filter((m) => now - m.at < DUP_WINDOW).slice(-30);

  checkRaid(message, am.raid, t).catch(() => {});

  // Net gestraft: verdere spam stil opruimen in plaats van opnieuw straffen.
  if (state.cooldownUntil > now) {
    await message.delete().catch(() => {});
    return true;
  }

  const content = message.content || '';
  state.msgs.push({ id: message.id, channelId: message.channelId, at: now, norm: normalize(content) });
  const spamNow = checkSpam(message, am.antiSpam, state);

  if (content && am.words?.enabled) {
    const hit = findBadWord(content, am.words.list, levenshtein);
    if (hit) { await punish(message, am.words.action, 'word', s, state, hit.replace(/./g, (c, i) => (i === 0 ? c : '*'))); return true; }
  }
  if (content) {
    const link = checkLinks(content, am.antiLink);
    if (link) { await punish(message, am.antiLink.action, link, s, state); return true; }
  }
  if (spamNow) { await punish(message, am.antiSpam.action, spamNow, s, state); return true; }
  if (content) {
    const caps = checkCaps(content, am.caps);
    if (caps) { await punish(message, am.caps.action, caps, s, state); return true; }
    const emo = checkEmojis(content, am.emojis);
    if (emo) { await punish(message, am.emojis.action, emo, s, state); return true; }
  }
  return false;
}

/** Kant-en-klare instellingen voor het setup-paneel. */
const PRESETS = {
  relaxed: {
    'automod.antiSpam.maxMessages': 7, 'automod.antiSpam.intervalSeconds': 5, 'automod.antiSpam.maxDuplicates': 4, 'automod.antiSpam.maxMentions': 8,
    'automod.caps.percent': 85, 'automod.emojis.max': 15, 'automod.raid.maxMessages': 25, 'automod.warnFirst': true,
  },
  balanced: {
    'automod.antiSpam.maxMessages': 5, 'automod.antiSpam.intervalSeconds': 5, 'automod.antiSpam.maxDuplicates': 3, 'automod.antiSpam.maxMentions': 5,
    'automod.caps.percent': 70, 'automod.emojis.max': 10, 'automod.raid.maxMessages': 15, 'automod.warnFirst': true,
  },
  strict: {
    'automod.antiSpam.maxMessages': 4, 'automod.antiSpam.intervalSeconds': 6, 'automod.antiSpam.maxDuplicates': 2, 'automod.antiSpam.maxMentions': 3,
    'automod.caps.percent': 60, 'automod.emojis.max': 6, 'automod.raid.maxMessages': 10, 'automod.warnFirst': false,
  },
};

module.exports = { handle, checkLinks, checkCaps, checkEmojis, similar, normalize, PRESETS };
