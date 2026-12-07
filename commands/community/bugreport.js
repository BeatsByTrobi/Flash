'use strict';
const { SlashCommandBuilder } = require('discord.js');
const { modal } = require('../../modules/feedback/handlers');

module.exports = {
  data: new SlashCommandBuilder().setName('bugreport').setDescription('Meld een bug.'),
  cooldown: 30,
  async execute(interaction, { t }) {
    return interaction.showModal(modal(t, 'bug'));
  },
};
