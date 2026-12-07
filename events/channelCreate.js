'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.ChannelCreate,
  async execute(client, channel) {
    if (!channel.guild) return;
    const entry = await logs.executor(channel.guild, AuditLogEvent.ChannelCreate, channel.id);
    logs.send(channel.guild, 'channels', (t) => ({
      title: t('logs.channel_create.title'),
      fields: [
        { name: t('common.channel'), value: `${channel} (\`${channel.name}\`)` },
        { name: t('common.type'), value: t(`channelTypes.${channel.type}`) },
        channel.parent ? { name: t('common.category'), value: channel.parent.name } : null,
        entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
      ],
    }), { kind: 'create' });
  },
};
