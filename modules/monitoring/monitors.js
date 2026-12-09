'use strict';
// Voert periodiek de monitors uit van servers op deze shard, meldt statuswijzigingen
// en houdt een live statuspanel bij.
const { PermissionFlagsBits } = require('discord.js');
const { Monitor } = require('../../database/models');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const config = require('../core/config');
const logger = require('../core/logger');
const scheduler = require('../core/scheduler');
const { mapLimit, ts, formatDuration } = require('../core/utils');
const { check } = require('./checkers');

const { ic } = require('../core/emojis');

// Proxies: het icoontje wordt pas bij gebruik opgezocht (na het synchroniseren van de emoji's).
const iconMap = (keys) => new Proxy(keys, { get: (o, k) => ic(o[k] || 'dot') });
const ICON = iconMap({ up: 'green', down: 'red', unknown: 'grey', paused: 'yellow' });
const TYPE_ICON = iconMap({ http: 'link', tcp: 'code', minecraft: 'game', bedrock: 'game' });
const FAILS_BEFORE_DOWN = 2; // voorkom vals alarm bij één mislukte check

function uptime(m) {
  return m.totalChecks ? `${((m.upChecks / m.totalChecks) * 100).toFixed(2)}%` : '-';
}

function errorText(t, err) {
  if (!err) return '-';
  return err === 'PRIVATE_ADDRESS' ? t('monitoring.private') : err;
}

/** Live overzicht van alle monitors van een server. */
async function panelPayload(guildId, t) {
  const monitors = await Monitor.find({ guildId }).sort({ name: 1 }).lean();
  const lines = monitors.map((m) => `${ICON[m.status]} ${TYPE_ICON[m.type]} **${m.name}** — ${m.status === 'up' ? `${m.lastLatency ?? '?'}ms${m.lastInfo ? ` • ${m.lastInfo}` : ''}` : m.status === 'down' ? errorText(t, m.lastError) : t('monitoring.pending')}\n-# ${t('monitoring.uptime')}: ${uptime(m)} • ${m.lastChangeAt ? t('monitoring.since', { time: ts(m.lastChangeAt) }) : ''}`);
  const up = monitors.filter((m) => m.status === 'up').length;
  return ui.payload(ui.container({
    title: t('monitoring.panel.title'),
    description: lines.join('\n') || t('monitoring.none'),
    color: monitors.some((m) => m.status === 'down') ? 'error' : 'success',
    footer: t('monitoring.panel.footer', { up, total: monitors.length, time: new Date().toLocaleTimeString(t.lang === 'nl' ? 'nl-NL' : 'en-GB') }),
  }));
}

async function updatePanel(client, guildId) {
  const s = await settings.get(guildId);
  if (!s.monitorPanel?.channelId || !s.monitorPanel?.messageId) return;
  const t = i18n.bind(s.language || i18n.DEFAULT);
  const ch = client.channels.cache.get(s.monitorPanel.channelId);
  const msg = ch && await ch.messages.fetch(s.monitorPanel.messageId).catch(() => null);
  if (!msg) return settings.update(guildId, { $set: { 'monitorPanel.channelId': null, 'monitorPanel.messageId': null } });
  await msg.edit({ components: (await panelPayload(guildId, t)).components }).catch(() => {});
}

async function notify(client, m, newStatus, result, downtimeMs) {
  const guild = client.guilds.cache.get(m.guildId);
  const channel = guild?.channels.cache.get(m.channelId);
  if (!channel?.isTextBased() || !channel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.SendMessages)) return;
  const s = await settings.get(m.guildId);
  const t = i18n.bind(s.language || i18n.DEFAULT);
  const up = newStatus === 'up';
  const payload = ui.payload(ui.container({
    title: `${ICON[newStatus]} ${t(up ? 'monitoring.up_title' : 'monitoring.down_title', { name: m.name })}`,
    description: (m.mentionRoleId ? `<@&${m.mentionRoleId}>\n` : '') + t(up ? 'monitoring.up_body' : 'monitoring.down_body', { name: m.name }),
    fields: [
      { name: t('monitoring.target'), value: `\`${m.target}\` (${TYPE_ICON[m.type]} ${m.type})` },
      up ? { name: t('monitoring.latency'), value: `${result.latency}ms${result.info ? ` • ${result.info}` : ''}` } : { name: t('monitoring.error'), value: errorText(t, result.error) },
      up && downtimeMs ? { name: t('monitoring.downtime'), value: formatDuration(downtimeMs, t) } : null,
    ],
    color: up ? 'success' : 'error',
  }), { allowedMentions: m.mentionRoleId ? { roles: [m.mentionRoleId] } : { parse: [] } });
  await channel.send(payload).catch(() => {});
}

async function runOne(client, m) {
  const result = await check(m.type, m.target);
  const now = new Date();
  const failCount = result.up ? 0 : m.failCount + 1;
  let status = m.status;
  if (result.up) status = 'up';
  else if (failCount >= FAILS_BEFORE_DOWN || m.status === 'unknown') status = 'down';
  const changed = status !== m.status;

  await Monitor.updateOne({ _id: m._id }, {
    $set: {
      status,
      failCount,
      lastLatency: result.latency,
      lastError: result.error,
      lastInfo: result.info,
      lastCheckAt: now,
      nextCheckAt: new Date(now.getTime() + m.intervalSeconds * 1000),
      ...(changed ? { lastChangeAt: now } : {}),
    },
    $inc: { totalChecks: 1, upChecks: result.up ? 1 : 0 },
  });

  // Geen melding bij de allereerste check van een monitor die meteen online is.
  if (changed && !(m.status === 'unknown' && status === 'up')) {
    const downtime = status === 'up' && m.lastChangeAt ? now - new Date(m.lastChangeAt) : null;
    await notify(client, m, status, result, downtime);
  }
  return m.guildId;
}

async function tick(client) {
  const due = await Monitor.find({ enabled: true, nextCheckAt: { $lte: new Date() }, guildId: { $in: scheduler.localGuildIds(client) } }).limit(200).lean();
  if (!due.length) return;
  const guilds = await mapLimit(due, config.monitoring?.concurrency || 10, (m) => runOne(client, m));
  for (const gid of new Set(guilds.filter((g) => typeof g === 'string'))) {
    await updatePanel(client, gid).catch((e) => logger.debug('Monitorpanel bijwerken mislukt:', e.message));
  }
}

module.exports = { tick, panelPayload, updatePanel, ICON, TYPE_ICON, uptime, errorText };
