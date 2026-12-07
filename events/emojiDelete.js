'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.GuildEmojiDelete,
  async execute(client, emoji) {
    logs.send(emoji.guild, 'emojis', (t) => ({ title: t('logs.emoji_delete.title'), thumbnail: emoji.imageURL(), description: `\`:${emoji.name}:\` (\`${emoji.id}\`)` }), { kind: 'delete' });
  },
};
