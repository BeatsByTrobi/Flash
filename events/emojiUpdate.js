'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.GuildEmojiUpdate,
  async execute(client, oldE, newE) {
    if (oldE.name === newE.name) return;
    logs.send(newE.guild, 'emojis', (t) => ({ title: t('logs.emoji_update.title'), thumbnail: newE.imageURL(), description: `${newE} \`:${oldE.name}:\` → \`:${newE.name}:\`` }), { kind: 'update' });
  },
};
