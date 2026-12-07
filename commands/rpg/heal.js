'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const config = require('../../modules/core/config');
const { Profile } = require('../../database/models');

module.exports = {
  data: new SlashCommandBuilder().setName('heal').setDescription('Laat je genezen door de dokter (kost munten).'),
  cooldown: 5,
  async execute(interaction, { t, lang }) {
    const p = await eco.get(interaction.guildId, interaction.user.id);
    const missing = p.rpg.maxHp - p.rpg.hp;
    if (missing <= 0) return interaction.reply(ui.warning(t('rpg.full_hp'), { ephemeral: true }));
    const cost = missing * (config.rpg.healCostPerHp || 3);
    if (!(await eco.takeMoney(interaction.guildId, interaction.user.id, cost))) return interaction.reply(ui.error(t('rpg.heal.too_expensive', { cost: eco.fmt(cost, lang) }), { ephemeral: true }));
    await Profile.updateOne({ guildId: interaction.guildId, userId: interaction.user.id }, { 'rpg.hp': p.rpg.maxHp });
    return interaction.reply(ui.success(t('rpg.heal.done', { cost: eco.fmt(cost, lang), hp: p.rpg.maxHp })));
  },
};
