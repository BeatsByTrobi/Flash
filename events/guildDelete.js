'use strict';
const { Events } = require('discord.js');
const logger = require('../modules/core/logger');
const settings = require('../modules/core/guildSettings');

module.exports = {
  name: Events.GuildDelete,
  async execute(client, guild) {
    if (!guild.available) return; // outage, geen echte verwijdering
    logger.info(`Verwijderd uit server ${guild.name} (${guild.id}).`);
    settings.invalidate(guild.id);
    // Gegevens blijven bewaard zodat instellingen terugkomen als de bot opnieuw wordt toegevoegd.
    client.lavalink?.getPlayer(guild.id)?.destroy().catch(() => {});
  },
};
