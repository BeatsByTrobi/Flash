'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { voiceCheck } = require('../../modules/music/lavalink');

module.exports = {
  data: new SlashCommandBuilder().setName('pause').setDescription('Pauzeer de muziek.'),
  cooldown: 2,
  async execute(interaction, { t }) {
    const err = voiceCheck(interaction);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const player = interaction.client.lavalink.getPlayer(interaction.guildId);
    if (player.paused) return interaction.reply(ui.warning(t('music.already_paused'), { ephemeral: true }));
    await player.pause();
    return interaction.reply(ui.success(t('music.paused')));
  },
};
