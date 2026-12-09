'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { leaderboard } = require('../../modules/leveling/handlers');
const leveling = require('../../modules/leveling/leveling');

module.exports = {
  data: new SlashCommandBuilder().setName('levels').setDescription('Ranglijst en beloningen van het level-systeem.')
    .addSubcommand((s) => s.setName('leaderboard').setDescription('De hoogste levels van deze server')
      .addIntegerOption((o) => o.setName('page').setDescription('Pagina').setMinValue(1)))
    .addSubcommand((s) => s.setName('rewards').setDescription('Welke rollen je verdient met levels')),
  cooldown: 5,
  async execute(interaction, { t, guildSettings: s }) {
    if (!s.leveling.enabled) return interaction.reply(ui.warning(t('leveling.disabled'), { ephemeral: true }));
    if (interaction.options.getSubcommand() === 'leaderboard') {
      await interaction.deferReply();
      return interaction.editReply(ui.payload(await leaderboard(interaction.guild, t, (interaction.options.getInteger('page') || 1) - 1)));
    }
    const rewards = [...s.leveling.rewards].sort((a, b) => a.level - b.level);
    return interaction.reply(ui.msg({
      title: t('leveling.rewards_title'),
      icon: 'gift',
      description: rewards.length
        ? rewards.map((r) => `${ui.ic('role')} **${t('leveling.level')} ${r.level}** → <@&${r.roleId}>\n-# ${leveling.xpForLevel(r.level).toLocaleString('en-US')} XP`).join('\n')
        : t('leveling.panel.no_rewards'),
      footer: s.leveling.stackRewards !== false ? t('leveling.panel.stacked') : t('leveling.panel.highest_only'),
    }));
  },
};
