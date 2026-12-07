'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.ChannelDelete,
  async execute(client, channel) {
    if (!channel.guild) return;
    const entry = await logs.executor(channel.guild, AuditLogEvent.ChannelDelete, channel.id);
    logs.send(channel.guild, 'channels', (t) => ({
      title: t('logs.channel_delete.title'),
      fields: [
        { name: t('common.channel'), value: `#${channel.name} (\`${channel.id}\`)` },
        { name: t('common.type'), value: t(`channelTypes.${channel.type}`) },
        entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
      ],
    }), { kind: 'delete' });
  },
};
