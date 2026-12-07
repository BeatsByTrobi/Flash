'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { Profile } = require('../../database/models');

module.exports = {
  data: new SlashCommandBuilder().setName('economy-admin').setDescription('Economie beheren (admins).')
    .addSubcommand((s) => s.setName('give').setDescription('Geld geven')
      .addUserOption((o) => o.setName('user').setDescription('Gebruiker').setRequired(true))
      .addIntegerOption((o) => o.setName('amount').setDescription('Bedrag').setRequired(true).setMinValue(1).setMaxValue(1e9)))
    .addSubcommand((s) => s.setName('take').setDescription('Geld afnemen')
      .addUserOption((o) => o.setName('user').setDescription('Gebruiker').setRequired(true))
      .addIntegerOption((o) => o.setName('amount').setDescription('Bedrag').setRequired(true).setMinValue(1).setMaxValue(1e9)))
    .addSubcommand((s) => s.setName('reset').setDescription('Profiel van een gebruiker resetten')
      .addUserOption((o) => o.setName('user').setDescription('Gebruiker').setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t, lang }) {
    const sub = interaction.options.getSubcommand();
    const user = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');
    if (sub === 'give') {
      const p = await eco.addMoney(interaction.guildId, user.id, amount);
      return interaction.reply(ui.success(t('economy.admin.given', { amount: eco.fmt(amount, lang), user: `${user}`, wallet: eco.fmt(p.wallet, lang) })));
    }
    if (sub === 'take') {
      const p = await eco.get(interaction.guildId, user.id);
      const take = Math.min(amount, p.wallet);
      await Profile.updateOne({ guildId: interaction.guildId, userId: user.id }, { $inc: { wallet: -take } });
      return interaction.reply(ui.success(t('economy.admin.taken', { amount: eco.fmt(take, lang), user: `${user}` })));
    }
    await Profile.deleteOne({ guildId: interaction.guildId, userId: user.id });
    return interaction.reply(ui.success(t('economy.admin.reset', { user: `${user}` })));
  },
};
