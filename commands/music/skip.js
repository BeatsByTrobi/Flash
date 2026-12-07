'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { voiceCheck } = require('../../modules/music/lavalink');

module.exports = {
  data: new SlashCommandBuilder().setName('skip').setDescription('Sla het huidige nummer over.'),
  cooldown: 2,
  async execute(interaction, { t }) {
    const err = voiceCheck(interaction);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const player = interaction.client.lavalink.getPlayer(interaction.guildId);
    if (!player.queue.tracks.length) { await player.stopPlaying(true, false); return interaction.reply(ui.success(t('music.skipped_last'))); }
    await player.skip();
    return interaction.reply(ui.success(t('music.skipped')));
  },
};
