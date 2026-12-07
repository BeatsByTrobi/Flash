'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { voiceCheck } = require('../../modules/music/lavalink');

module.exports = {
  data: new SlashCommandBuilder().setName('volume').setDescription('Stel het volume in.')
    .addIntegerOption((o) => o.setName('percent').setDescription('0-150').setRequired(true).setMinValue(0).setMaxValue(150)),
  cooldown: 2,
  async execute(interaction, { t }) {
    const err = voiceCheck(interaction);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const v = interaction.options.getInteger('percent');
    await interaction.client.lavalink.getPlayer(interaction.guildId).setVolume(v);
    return interaction.reply(ui.success(t('music.volume', { volume: v })));
  },
};
