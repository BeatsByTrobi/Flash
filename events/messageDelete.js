'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');
const { clip } = require('../modules/core/ui');
const minigames = require('../modules/minigames');

module.exports = {
  name: Events.MessageDelete,
  async execute(client, message) {
    if (!message.guild) return;
    minigames.onDelete(message).catch(() => {});
    if (message.author?.bot) return;
    logs.send(message.guild, 'messages', (t) => ({
      title: t('logs.message_delete.title'),
      thumbnail: message.author?.displayAvatarURL({ size: 128 }),
      fields: [
        { name: t('common.author'), value: message.author ? `${message.author} (\`${message.author.id}\`)` : t('common.unknown') },
        { name: t('common.channel'), value: `${message.channel}` },
        { name: t('common.content'), value: message.content ? clip(message.content, 1500) : (message.partial ? t('logs.not_cached') : t('common.none')) },
        message.attachments?.size ? { name: t('common.attachments'), value: message.attachments.map((a) => a.name).join(', ') } : null,
      ],
    }), { kind: 'delete', channelId: message.channelId });
  },
};
