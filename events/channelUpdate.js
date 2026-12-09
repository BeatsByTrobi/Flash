'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const logs = require('../modules/logging/logger');
const { ic } = require('../modules/core/emojis');

module.exports = {
  name: Events.ChannelUpdate,
  async execute(client, oldC, newC) {
    if (!newC.guild) return;
    const changes = [];
    const cmp = (key, label, fmt = (v) => v ?? '-') => {
      if (oldC[key] !== newC[key]) changes.push({ label, before: fmt(oldC[key]), after: fmt(newC[key]) });
    };
    cmp('name', 'name');
    cmp('topic', 'topic');
    cmp('nsfw', 'nsfw', (v) => (v ? ic('tick') : ic('cross')));
    cmp('rateLimitPerUser', 'slowmode', (v) => `${v || 0}s`);
    cmp('parentId', 'category', (v) => (v ? `<#${v}>` : '-'));
    cmp('bitrate', 'bitrate');
    cmp('userLimit', 'user_limit');
    const permsChanged = oldC.permissionOverwrites?.cache && !oldC.permissionOverwrites.cache.equals(newC.permissionOverwrites.cache)
      && JSON.stringify([...oldC.permissionOverwrites.cache.values()].map((o) => [o.id, o.allow.bitfield.toString(), o.deny.bitfield.toString()]))
      !== JSON.stringify([...newC.permissionOverwrites.cache.values()].map((o) => [o.id, o.allow.bitfield.toString(), o.deny.bitfield.toString()]));
    if (!changes.length && !permsChanged) return;
    const entry = await logs.executor(newC.guild, permsChanged ? AuditLogEvent.ChannelOverwriteUpdate : AuditLogEvent.ChannelUpdate, newC.id);
    logs.send(newC.guild, 'channels', (t) => ({
      title: t('logs.channel_update.title'),
      fields: [
        { name: t('common.channel'), value: `${newC}` },
        ...changes.map((c) => ({ name: t(`logs.fields.${c.label}`), value: `${String(c.before).slice(0, 400)} → ${String(c.after).slice(0, 400)}` })),
        permsChanged ? { name: t('logs.fields.permissions'), value: t('logs.permissions_changed') } : null,
        entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
      ],
    }), { kind: 'update', channelId: newC.id });
  },
};
