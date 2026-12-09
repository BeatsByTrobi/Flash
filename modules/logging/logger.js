'use strict';
// Server-logs (moderatielog). Elk logtype kan een eigen kanaal hebben, anders het standaardkanaal.
const { PermissionFlagsBits } = require('discord.js');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const logger = require('../core/logger');
const { ic } = require('../core/emojis');

const TYPES = ['messages', 'members', 'moderation', 'roles', 'channels', 'voice', 'server', 'invites', 'emojis', 'threads', 'automod', 'tickets'];

const COLORS = { create: 'success', delete: 'error', update: 'warning', info: 'info' };

// Icoon per logtype (komt in de voettekst).
const TYPE_ICONS = {
  messages: 'hashtag', members: 'user', moderation: 'gavel', roles: 'role', channels: 'folder', voice: 'mic',
  server: 'crown', invites: 'link', emojis: 'game', threads: 'hashtag', automod: 'shield', tickets: 'support',
};

/**
 * Stuurt een log naar het juiste kanaal.
 * @param {import('discord.js').Guild} guild
 * @param {string} type een van TYPES
 * @param {(t:Function)=>object} build functie die met de vertaler de container-opties bouwt
 * @param {{channelId?:string, kind?:'create'|'delete'|'update'|'info', files?:any[]}} [opts]
 */
async function send(guild, type, build, opts = {}) {
  if (!guild?.available) return;
  try {
    const s = await settings.get(guild.id);
    if (s.logs.disabled?.includes(type)) return;
    if (opts.channelId && s.logs.ignoredChannels?.includes(opts.channelId)) return;
    const channelId = (s.logs.channels && (s.logs.channels[type] || s.logs.channels.get?.(type))) || s.logs.defaultChannelId;
    if (!channelId) return;
    const channel = guild.channels.cache.get(channelId);
    if (!channel?.isTextBased()) return;
    const perms = channel.permissionsFor(guild.members.me);
    if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) return;

    const t = i18n.bind(s.language || i18n.DEFAULT);
    const o = build(t);
    if (!o) return;
    o.color = o.color || COLORS[opts.kind || 'info'];
    // Discord-tijdstempel: toont automatisch de lokale tijd van de lezer.
    o.footer = o.footer || `${ic(TYPE_ICONS[type] || 'scroll')} ${t(`logs.types.${type}`)} • <t:${Math.floor(Date.now() / 1000)}:f>`;
    await channel.send(ui.payload(ui.container(o), { files: opts.files }));
  } catch (e) {
    logger.debug(`Log versturen mislukt (${guild.id}/${type}):`, e.message);
  }
}

/** Zoekt in de audit log wie een actie uitvoerde (binnen 10 seconden). */
async function executor(guild, auditType, targetId) {
  try {
    if (!guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog)) return null;
    const logs = await guild.fetchAuditLogs({ type: auditType, limit: 5 });
    const entry = logs.entries.find((e) => (!targetId || e.targetId === targetId) && Date.now() - e.createdTimestamp < 10000);
    return entry || null;
  } catch {
    return null;
  }
}

module.exports = { send, executor, TYPES };
