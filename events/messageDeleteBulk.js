'use strict';
const { Events, AttachmentBuilder } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.MessageBulkDelete,
  async execute(client, messages, channel) {
    if (!channel.guild) return;
    const lines = [...messages.values()].reverse().map((m) => `[${new Date(m.createdTimestamp).toISOString()}] ${m.author?.tag ?? '?'}: ${m.content ?? ''}`);
    const file = new AttachmentBuilder(Buffer.from(lines.join('\n') || '-'), { name: `bulk-delete-${channel.id}.txt` });
    logs.send(channel.guild, 'messages', (t) => ({
      title: t('logs.message_bulk.title'),
      description: t('logs.message_bulk.body', { count: messages.size, channel: `${channel}` }),
    }), { kind: 'delete', files: [file], channelId: channel.id });
  },
};
