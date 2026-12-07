'use strict';
const { Events } = require('discord.js');
const { handleCommand, handleAutocomplete } = require('../modules/core/commandHandler');
const router = require('../modules/core/componentRouter');

module.exports = {
  name: Events.InteractionCreate,
  async execute(client, interaction) {
    if (interaction.isChatInputCommand()) return handleCommand(interaction);
    if (interaction.isAutocomplete()) return handleAutocomplete(interaction);
    if (interaction.isMessageComponent() || interaction.isModalSubmit()) return router.handle(interaction);
  },
};
