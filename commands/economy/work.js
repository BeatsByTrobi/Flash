'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const config = require('../../modules/core/config');
const { ts, randInt } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('work').setDescription('Werk voor geld.'),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const c = config.economy.work;
    const until = await eco.useCooldown(interaction.guildId, interaction.user.id, 'work', c.cooldown);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));
    const amount = randInt(c.min, c.max);
    await eco.addMoney(interaction.guildId, interaction.user.id, amount);
    await eco.addStat(interaction.guildId, interaction.user.id, 'timesWorked');
    return interaction.reply(ui.success(t('economy.work.jobs', { amount: eco.fmt(amount, lang) }), { title: t('economy.work.title'), icon: 'clipboard' }));
  },
};
