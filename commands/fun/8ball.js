'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('8ball').setDescription('Stel een vraag aan de magische 8-ball.')
    .addStringOption((o) => o.setName('question').setDescription('Je vraag').setRequired(true).setMaxLength(250)),
  cooldown: 3,
  async execute(interaction, { t }) {
    return interaction.reply(ui.msg({
      title: `${ic('eye')} 8-ball`,
      fields: [
        { name: t('fun.8ball.question'), value: interaction.options.getString('question') },
        { name: t('fun.8ball.answer'), value: t('fun.8ball.answers') },
      ],
    }));
  },
};
