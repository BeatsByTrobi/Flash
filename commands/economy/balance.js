'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { bar } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('balance').setDescription('Bekijk je saldo.')
    .addUserOption((o) => o.setName('user').setDescription('Gebruiker')),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const user = interaction.options.getUser('user') || interaction.user;
    if (user.bot) return interaction.reply(ui.error(t('errors.is_bot'), { ephemeral: true }));
    const p = await eco.get(interaction.guildId, user.id);
    return interaction.reply(ui.msg({
      title: t('economy.balance.title', { user: user.username }),
      thumbnail: user.displayAvatarURL({ size: 128 }),
      fields: [
        { name: `${ic('card')} ${t('economy.wallet')}`, value: eco.fmt(p.wallet, lang) },
        { name: `${ic('lock')} ${t('economy.bank')}`, value: `${eco.fmt(p.bank, lang)} / ${eco.fmt(p.bankLimit, lang)}\n\`${bar(p.bank, p.bankLimit)}\`` },
        { name: `${ic('card')} ${t('economy.networth')}`, value: eco.fmt(p.wallet + p.bank, lang) },
      ],
    }));
  },
};
