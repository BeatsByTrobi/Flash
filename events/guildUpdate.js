'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.GuildUpdate,
  async execute(client, oldG, newG) {
    const changes = [];
    if (oldG.name !== newG.name) changes.push(['name', oldG.name, newG.name]);
    if (oldG.icon !== newG.icon) changes.push(['icon', '-', newG.iconURL() || '-']);
    if (oldG.verificationLevel !== newG.verificationLevel) changes.push(['verification', oldG.verificationLevel, newG.verificationLevel]);
    if (oldG.vanityURLCode !== newG.vanityURLCode) changes.push(['vanity', oldG.vanityURLCode || '-', newG.vanityURLCode || '-']);
    if (oldG.ownerId !== newG.ownerId) changes.push(['owner', `<@${oldG.ownerId}>`, `<@${newG.ownerId}>`]);
    if (oldG.afkChannelId !== newG.afkChannelId) changes.push(['afk', oldG.afkChannelId ? `<#${oldG.afkChannelId}>` : '-', newG.afkChannelId ? `<#${newG.afkChannelId}>` : '-']);
    if (!changes.length) return;
    const entry = await logs.executor(newG, AuditLogEvent.GuildUpdate);
    logs.send(newG, 'server', (t) => ({
      title: t('logs.guild_update.title'),
      thumbnail: newG.iconURL() || undefined,
      fields: [
        ...changes.map(([k, a, b]) => ({ name: t(`logs.fields.${k}`), value: `${a} → ${b}` })),
        entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
      ],
    }), { kind: 'update' });
  },
};
