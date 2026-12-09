'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const config = require('../../modules/core/config');
const { ts } = require('../../modules/core/utils');

/** Gedeeld door /eco daily en /eco weekly. */
async function claim(interaction, { t, lang }, key, seconds, amount) {
  const until = await eco.useCooldown(interaction.guildId, interaction.user.id, key, seconds);
  if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));
  const p = await eco.addMoney(interaction.guildId, interaction.user.id, amount);
  return interaction.reply(ui.success(t(`economy.${key}.claimed`, { amount: eco.fmt(amount, lang), wallet: eco.fmt(p.wallet, lang) })));
}

module.exports = {
  data: new SlashCommandBuilder().setName('daily').setDescription('Claim je dagelijkse beloning.'),
  cooldown: 3,
  execute: (i, ctx) => claim(i, ctx, 'daily', 86400, config.economy.daily),
  claim,
};
