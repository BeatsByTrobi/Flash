'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { Profile } = require('../../database/models');

const STATS = { atk: { field: 'rpg.atk', gain: 1, base: 300 }, def: { field: 'rpg.def', gain: 1, base: 300 }, hp: { field: 'rpg.maxHp', gain: 10, base: 250 } };

module.exports = {
  data: new SlashCommandBuilder().setName('train').setDescription('Train een stat (kosten stijgen per level van die stat).')
    .addStringOption((o) => o.setName('stat').setDescription('Stat').setRequired(true).addChoices({ name: 'attack', value: 'atk' }, { name: 'defense', value: 'def' }, { name: 'health', value: 'hp' })),
  cooldown: 5,
  async execute(interaction, { t, lang }) {
    const key = interaction.options.getString('stat');
    const st = STATS[key];
    const p = await eco.get(interaction.guildId, interaction.user.id);
    const current = key === 'hp' ? p.rpg.maxHp / 10 : p.rpg[key];
    const cost = Math.round(st.base * Math.pow(1.15, current));
    if (!(await eco.takeMoney(interaction.guildId, interaction.user.id, cost))) return interaction.reply(ui.error(t('rpg.train.too_expensive', { cost: eco.fmt(cost, lang) }), { ephemeral: true }));
    const res = await Profile.findOneAndUpdate({ guildId: interaction.guildId, userId: interaction.user.id }, { $inc: { [st.field]: st.gain } }, { new: true });
    const value = key === 'hp' ? res.rpg.maxHp : res.rpg[key];
    return interaction.reply(ui.success(t('rpg.train.done', { stat: t(`rpg.stat_names.${key}`), value, cost: eco.fmt(cost, lang) })));
  },
};
