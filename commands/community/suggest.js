'use strict';
const { SlashCommandBuilder } = require('discord.js');
const { modal } = require('../../modules/feedback/handlers');

module.exports = {
  data: new SlashCommandBuilder().setName('suggest').setDescription('Doe een suggestie voor deze server.'),
  cooldown: 30,
  async execute(interaction, { t }) {
    return interaction.showModal(modal(t, 'suggestion'));
  },
};
