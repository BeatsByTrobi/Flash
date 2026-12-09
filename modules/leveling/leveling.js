'use strict';
// Leveling: XP voor berichten en voice, beloningsrollen, multipliers en level-up meldingen.
// XP-curve (zelfde als de meeste level-bots): van level L naar L+1 kost 5·L² + 50·L + 100 XP.
const { PermissionFlagsBits } = require('discord.js');
const { Level } = require('../../database/models');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const logger = require('../core/logger');
const scheduler = require('../core/scheduler');

const needed = (level) => 5 * level * level + 50 * level + 100;

/** Totale XP -> { level, current, needed }. */
function progress(total) {
  let level = 0;
  let rest = Math.max(0, Math.floor(total));
  while (rest >= needed(level) && level < 1000) { rest -= needed(level); level++; }
  return { level, current: rest, needed: needed(level) };
}

/** Totale XP die nodig is om level L te bereiken. */
function xpForLevel(level) {
  let xp = 0;
  for (let l = 0; l < level; l++) xp += needed(l);
  return xp;
}

const cooldowns = new Map(); // guildId:userId -> timestamp
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of cooldowns) if (now - v > 10 * 60 * 1000) cooldowns.delete(k);
}, 5 * 60 * 1000).unref();

function multiplier(member, cfg) {
  let m = 1;
  for (const x of cfg.multipliers || []) if (member.roles.cache.has(x.roleId)) m = Math.max(m, x.multiplier);
  return m;
}

function blocked(member, channel, cfg) {
  if (cfg.noXpChannels?.includes(channel?.id) || cfg.noXpChannels?.includes(channel?.parentId)) return true;
  return cfg.noXpRoles?.some((r) => member.roles.cache.has(r));
}

/** Geeft XP en handelt een level-up af. Retourneert het nieuwe document. */
async function addXp(member, amount, s, { channel, messages = 0, voiceMinutes = 0 } = {}) {
  const doc = await Level.findOneAndUpdate(
    { guildId: member.guild.id, userId: member.id },
    { $inc: { xp: Math.max(0, Math.round(amount)), messages, voiceMinutes }, $set: { lastXpAt: new Date() } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();
  const p = progress(doc.xp);
  if (p.level !== doc.level) {
    await Level.updateOne({ _id: doc._id }, { $set: { level: p.level } });
    if (p.level > doc.level) await onLevelUp(member, p.level, s, channel);
    else await syncRewards(member, p.level, s);
    doc.level = p.level;
  }
  return doc;
}

/** Beloningsrollen gelijktrekken met het level. */
async function syncRewards(member, level, s) {
  const cfg = s.leveling;
  if (!cfg.rewards?.length) return [];
  const me = member.guild.members.me;
  if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) return [];
  const usable = cfg.rewards
    .filter((r) => { const role = member.guild.roles.cache.get(r.roleId); return role && !role.managed && role.position < me.roles.highest.position; })
    .sort((a, b) => a.level - b.level);
  const earned = usable.filter((r) => r.level <= level);
  const keep = cfg.stackRewards === false ? earned.slice(-1) : earned;
  const add = keep.filter((r) => !member.roles.cache.has(r.roleId)).map((r) => r.roleId);
  const remove = usable.filter((r) => !keep.includes(r) && member.roles.cache.has(r.roleId)).map((r) => r.roleId);
  if (add.length) await member.roles.add(add, `Leveling: level ${level}`).catch((e) => logger.debug('Level-rol toevoegen mislukt:', e.message));
  if (remove.length) await member.roles.remove(remove, `Leveling: level ${level}`).catch((e) => logger.debug('Level-rol verwijderen mislukt:', e.message));
  return add;
}

function render(template, member, level, roles) {
  return String(template)
    .replaceAll('{user}', `${member}`)
    .replaceAll('{user.name}', member.user.username)
    .replaceAll('{level}', String(level))
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{roles}', roles)
    .replace(/\\n/g, '\n');
}

async function onLevelUp(member, level, s, channel) {
  const cfg = s.leveling;
  const t = i18n.bind(s.language || i18n.DEFAULT);
  const added = await syncRewards(member, level, s);
  if (cfg.announceMode === 'off') return;
  const roles = added.map((id) => `<@&${id}>`).join(' ');
  const text = render(cfg.message || t('leveling.default_message'), member, level, roles || '-');
  const payload = ui.payload(ui.container({
    title: t('leveling.levelup_title'),
    icon: 'level',
    thumbnail: member.user.displayAvatarURL({ size: 128 }),
    description: text + (roles && !String(cfg.message || '').includes('{roles}') ? `\n> ${ui.ic('gift')} ${t('leveling.reward_line', { roles })}` : ''),
    footer: t('leveling.levelup_footer', { level: level + 1, xp: needed(level).toLocaleString('en-US') }),
  }), { allowedMentions: { users: [member.id] } });
  try {
    if (cfg.announceMode === 'dm') return void (await member.send(payload));
    const target = cfg.announceMode === 'channel' ? member.guild.channels.cache.get(cfg.announceChannelId) : channel;
    if (!target?.isTextBased() || !target.permissionsFor(member.guild.members.me)?.has(PermissionFlagsBits.SendMessages)) return;
    await target.send(payload);
  } catch (e) {
    logger.debug('Level-up melding mislukt:', e.message);
  }
}

/** Wordt bij elk bericht aangeroepen (na AutoMod). */
async function onMessage(message, s) {
  const cfg = s.leveling;
  if (!cfg?.enabled || !message.member) return;
  if (blocked(message.member, message.channel, cfg)) return;
  const key = `${message.guildId}:${message.author.id}`;
  const now = Date.now();
  if (now - (cooldowns.get(key) || 0) < (cfg.cooldownSeconds ?? 60) * 1000) return;
  cooldowns.set(key, now);
  const min = Math.min(cfg.xpMin ?? 15, cfg.xpMax ?? 25);
  const max = Math.max(cfg.xpMin ?? 15, cfg.xpMax ?? 25);
  const xp = (min + Math.floor(Math.random() * (max - min + 1))) * multiplier(message.member, cfg);
  await addXp(message.member, xp, s, { channel: message.channel, messages: 1 });
}

/** Elke minuut: XP voor iedereen die echt in een voicekanaal zit (niet alleen, niet doof, niet AFK). */
async function voiceTick(client) {
  for (const guild of client.guilds.cache.values()) {
    if (!guild.voiceStates.cache.size) continue;
    const s = await settings.get(guild.id);
    const cfg = s.leveling;
    if (!cfg?.enabled || !cfg.voiceEnabled) continue;
    for (const vs of guild.voiceStates.cache.values()) {
      const ch = vs.channel;
      const m = vs.member;
      if (!ch || !m || m.user.bot || ch.id === guild.afkChannelId) continue;
      if (vs.selfDeaf || vs.deaf || vs.selfMute || vs.serverMute) continue;
      if (ch.members.filter((x) => !x.user.bot).size < 2) continue;
      if (blocked(m, ch, cfg)) continue;
      await addXp(m, (cfg.voicePerMinute ?? 5) * multiplier(m, cfg), s, { voiceMinutes: 1 }).catch(() => {});
    }
  }
}

function start(client) {
  scheduler.every('voice-xp', 60 * 1000, () => voiceTick(client));
}

async function rankOf(guildId, xp) {
  return (await Level.countDocuments({ guildId, xp: { $gt: xp } })) + 1;
}

module.exports = { progress, xpForLevel, needed, addXp, syncRewards, onMessage, start, rankOf, render };
