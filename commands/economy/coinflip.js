'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('coinflip').setDescription('Gok op kop of munt.')
    .addStringOption((o) => o.setName('side').setDescription('Kant').setRequired(true).addChoices({ name: 'heads', value: 'heads' }, { name: 'tails', value: 'tails' }))
    .addIntegerOption((o) => o.setName('bet').setDescription('Inzet').setRequired(true).setMinValue(10).setMaxValue(1000000)),
  cooldown: 4,
  async execute(interaction, { t, lang }) {
    const bet = interaction.options.getInteger('bet');
    const side = interaction.options.getString('side');
    if (!(await eco.takeMoney(interaction.guildId, interaction.user.id, bet))) return interaction.reply(ui.error(t('economy.not_enough'), { ephemeral: true }));
    await eco.addStat(interaction.guildId, interaction.user.id, 'gambled', bet);
    const result = Math.random() < 0.5 ? 'heads' : 'tails';
    const win = result === side;
    if (win) await eco.addMoney(interaction.guildId, interaction.user.id, bet * 2);
    return interaction.reply((win ? ui.success : ui.error)(t(win ? 'economy.coinflip.win' : 'economy.coinflip.lose', { result: t(`economy.coinflip.${result}`), amount: eco.fmt(bet, lang) }), { title: `${ic('gem')} Coinflip` }));
  },
};
