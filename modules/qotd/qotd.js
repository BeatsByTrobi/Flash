'use strict';
// Vraag van de dag. Vragen komen van de gratis Truth or Dare Bot API
// (https://docs.truthordarebot.xyz, geen sleutel nodig): afwisselend "Would you rather" en
// open vragen, met rating PG. Eigen vragen van de server (qotd.custom) gaan altijd voor.
// Is de API onbereikbaar, dan valt de bot terug op een eigen lijst in de locale.
const { PermissionFlagsBits } = require('discord.js');
const http = require('../core/http');
const ui = require('../core/ui');
const i18n = require('../core/i18n');
const settings = require('../core/guildSettings');
const logger = require('../core/logger');
const { Guild } = require('../../database/models');
const scheduler = require('../core/scheduler');

const API = 'https://api.truthordarebot.xyz/v1';
const TYPES = ['wyr', 'truth', 'wyr', 'truth', 'nhie'];

/** Datum en uur in een tijdzone, bijv. { day: '2026-12-09', hour: 14 }. */
function localNow(timezone) {
  let tz = timezone;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'UTC'; }
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

async function fetchQuestion(counter = 0) {
  const type = TYPES[counter % TYPES.length];
  try {
    const res = await http.request(`${API}/${type}?rating=pg`, { timeout: 8000 });
    if (res?.question) return { text: res.question, type, source: 'api' };
  } catch (e) {
    logger.debug('QOTD-API onbereikbaar:', e.message);
  }
  return null;
}

/** Plaatst de vraag van vandaag. Retourneert het bericht of gooit een fout. */
async function post(client, guildId, { force = false } = {}) {
  const s = await settings.get(guildId);
  const cfg = s.qotd;
  const guild = client.guilds.cache.get(guildId);
  const channel = guild?.channels.cache.get(cfg.channelId);
  if (!channel?.isTextBased()) throw new Error('NO_CHANNEL');
  if (!channel.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.ViewChannel])) throw new Error('NO_PERMS');
  const t = i18n.bind(s.language || i18n.DEFAULT);

  // Eerst de eigen vragen, dan de API, dan de reservelijst.
  let q = null;
  let fromCustom = false;
  if (cfg.custom?.length) { q = { text: cfg.custom[0], type: 'custom' }; fromCustom = true; }
  if (!q) q = await fetchQuestion(cfg.counter);
  if (!q) {
    const list = t.raw('qotd.fallback') || [];
    q = { text: list[Math.floor(Math.random() * list.length)] || 'What made you smile today?', type: 'custom' };
  }

  const number = (cfg.counter || 0) + 1;
  const today = localNow(cfg.timezone).day;
  const update = { $set: { 'qotd.lastPostedDay': today }, $inc: { 'qotd.counter': 1 } };
  if (fromCustom) update.$pop = { 'qotd.custom': -1 };
  await settings.update(guildId, update);

  const msg = await channel.send(ui.payload(ui.container({
    title: t('qotd.title', { number }),
    icon: 'question',
    subtitle: t(`qotd.types.${q.type}`),
    description: `## ${q.text}\n${cfg.roleId ? `\n<@&${cfg.roleId}>` : ''}`,
    footer: cfg.thread ? t('qotd.footer_thread') : t('qotd.footer'),
  }), { allowedMentions: { roles: cfg.roleId ? [cfg.roleId] : [] } }));

  if (cfg.thread && channel.threads && guild.members.me.permissionsIn(channel).has(PermissionFlagsBits.CreatePublicThreads)) {
    await msg.startThread({ name: t('qotd.thread_name', { number }).slice(0, 100), autoArchiveDuration: 1440 }).catch(() => {});
  }
  if (!force) logger.debug(`QOTD #${number} geplaatst in ${guildId}`);
  return msg;
}

/** Elke minuut: servers op deze shard waar het tijd is voor de vraag van vandaag. */
async function tick(client) {
  const docs = await Guild.find({ 'qotd.enabled': true, guildId: { $in: scheduler.localGuildIds(client) } }, { guildId: 1, qotd: 1 }).lean();
  for (const d of docs) {
    const now = localNow(d.qotd.timezone);
    if (now.hour < d.qotd.hour || d.qotd.lastPostedDay === now.day) continue;
    // Atomaire claim zodat de vraag nooit dubbel geplaatst wordt.
    const claimed = await Guild.updateOne({ guildId: d.guildId, 'qotd.lastPostedDay': d.qotd.lastPostedDay }, { $set: { 'qotd.lastPostedDay': now.day } });
    if (!claimed.modifiedCount) continue;
    settings.invalidate(d.guildId);
    await post(client, d.guildId).catch((e) => logger.debug(`QOTD in ${d.guildId} mislukt: ${e.message}`));
  }
}

const TIMEZONES = (() => {
  try { return Intl.supportedValuesOf('timeZone'); } catch { return ['UTC', 'Europe/Amsterdam', 'Europe/London', 'America/New_York']; }
})();

module.exports = { post, tick, localNow, fetchQuestion, TIMEZONES };
