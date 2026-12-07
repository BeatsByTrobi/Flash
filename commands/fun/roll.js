'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { randInt } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('roll').setDescription('Gooi een dobbelsteen of kies een willekeurig getal.')
    .addIntegerOption((o) => o.setName('max').setDescription('Hoogste getal (standaard 6)').setMinValue(2).setMaxValue(1000000)),
  cooldown: 2,
  async execute(interaction, { t }) {
    const max = interaction.options.getInteger('max') || 6;
    return interaction.reply(ui.info(t('fun.roll', { result: randInt(1, max), max })));
  },
};
