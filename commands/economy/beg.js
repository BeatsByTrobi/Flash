'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const config = require('../../modules/core/config');
const { ts, randInt } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('beg').setDescription('Bedel om een paar munten.'),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const c = config.economy.beg;
    const until = await eco.useCooldown(interaction.guildId, interaction.user.id, 'beg', c.cooldown);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));
    if (Math.random() < 0.3) return interaction.reply(ui.warning(t('economy.beg.fail')));
    const amount = randInt(c.min, c.max);
    await eco.addMoney(interaction.guildId, interaction.user.id, amount);
    return interaction.reply(ui.success(t('economy.beg.success', { amount: eco.fmt(amount, lang) })));
  },
};
