'use strict';
const { Events } = require('discord.js');
const settings = require('../modules/core/guildSettings');
const automod = require('../modules/automod/automod');
const minigames = require('../modules/minigames');
const leveling = require('../modules/leveling/leveling');
const logger = require('../modules/core/logger');
const prefix = require('../modules/core/prefix');

module.exports = {
  name: Events.MessageCreate,
  async execute(client, message) {
    if (!message.inGuild() || message.author.bot || message.webhookId || message.system) return;
    const s = await settings.get(message.guildId);
    // AutoMod eerst: als het bericht verwijderd is, stopt de verwerking.
    if (await automod.handle(message, s)) return;
    // Leveling en minigames los van elkaar: een databasefout in de één stopt de ander niet.
    leveling.onMessage(message, s).catch((e) => logger.debug('Leveling-fout:', e.message));
    // Prefix-commands (alleen als de server ze heeft aangezet). Een command telt niet mee voor minigames.
    if (await prefix.handle(message, s).catch((e) => { logger.error('Prefix-fout:', e); return true; })) return;
    await minigames.handle(message, s).catch((e) => logger.debug('Minigame-fout:', e.message));
  },
};
