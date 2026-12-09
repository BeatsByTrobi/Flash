'use strict';
const { Events } = require('discord.js');
const logger = require('../modules/core/logger');
const settings = require('../modules/core/guildSettings');

module.exports = {
  name: Events.GuildCreate,
  async execute(client, guild) {
    logger.info(`Toegevoegd aan server ${guild.name} (${guild.id}), ${guild.memberCount} leden.`);
    await settings.get(guild.id); // maak standaardinstellingen aan
    // Even wachten zodat kanalen en rechten volledig binnen zijn.
    setTimeout(() => require('../modules/welcome/handlers').onGuildJoin(client, guild).catch(() => {}), 3000).unref();
  },
};
