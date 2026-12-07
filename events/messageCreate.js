'use strict';
const { Events } = require('discord.js');
const settings = require('../modules/core/guildSettings');
const automod = require('../modules/automod/automod');
const minigames = require('../modules/minigames');

module.exports = {
  name: Events.MessageCreate,
  async execute(client, message) {
    if (!message.inGuild() || message.author.bot || message.webhookId || message.system) return;
    const s = await settings.get(message.guildId);
    // AutoMod eerst: als het bericht verwijderd is, stopt de verwerking.
    if (await automod.handle(message, s)) return;
    await minigames.handle(message, s);
  },
};
