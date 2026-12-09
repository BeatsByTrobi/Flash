'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { randInt } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('dice').setDescription('Gooi twee dobbelstenen tegen de bot.')
    .addIntegerOption((o) => o.setName('bet').setDescription('Inzet').setRequired(true).setMinValue(10).setMaxValue(1000000)),
  cooldown: 4,
  async execute(interaction, { t, lang }) {
    const bet = interaction.options.getInteger('bet');
    if (!(await eco.takeMoney(interaction.guildId, interaction.user.id, bet))) return interaction.reply(ui.error(t('economy.not_enough'), { ephemeral: true }));
    await eco.addStat(interaction.guildId, interaction.user.id, 'gambled', bet);
    const you = randInt(1, 6) + randInt(1, 6);
    const bot = randInt(1, 6) + randInt(1, 6);
    let key = 'lose';
    if (you > bot) { key = 'win'; await eco.addMoney(interaction.guildId, interaction.user.id, bet * 2); }
    else if (you === bot) { key = 'draw'; await eco.addMoney(interaction.guildId, interaction.user.id, bet); }
    return interaction.reply(ui.msg({
      title: `${ic('game')} Dice`,
      description: `${t('economy.dice.you')}: **${you}** • ${t('economy.dice.bot')}: **${bot}**\n${t(`economy.dice.${key}`, { amount: eco.fmt(bet, lang) })}`,
      color: key === 'win' ? 'success' : key === 'draw' ? 'warning' : 'error',
    }));
  },
};
