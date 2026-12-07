'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.GuildEmojiCreate,
  async execute(client, emoji) {
    logs.send(emoji.guild, 'emojis', (t) => ({ title: t('logs.emoji_create.title'), thumbnail: emoji.imageURL(), description: `${emoji} \`:${emoji.name}:\`` }), { kind: 'create' });
  },
};
