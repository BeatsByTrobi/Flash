'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');

module.exports = {
  data: new SlashCommandBuilder().setName('pay').setDescription('Geef geld aan iemand.')
    .addUserOption((o) => o.setName('user').setDescription('Ontvanger').setRequired(true))
    .addIntegerOption((o) => o.setName('amount').setDescription('Bedrag').setRequired(true).setMinValue(1)),
  cooldown: 5,
  async execute(interaction, { t, lang }) {
    const target = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');
    if (target.bot || target.id === interaction.user.id) return interaction.reply(ui.error(t('economy.pay.invalid'), { ephemeral: true }));
    const ok = await eco.takeMoney(interaction.guildId, interaction.user.id, amount);
    if (!ok) return interaction.reply(ui.error(t('economy.not_enough'), { ephemeral: true }));
    await eco.addMoney(interaction.guildId, target.id, amount);
    return interaction.reply(ui.success(t('economy.pay.success', { user: `${target}`, amount: eco.fmt(amount, lang) }), { allowedMentions: { users: [target.id] } }));
  },
};
