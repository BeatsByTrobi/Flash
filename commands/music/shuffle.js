'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { voiceCheck } = require('../../modules/music/lavalink');

module.exports = {
  data: new SlashCommandBuilder().setName('shuffle').setDescription('Schud de wachtrij.'),
  cooldown: 2,
  async execute(interaction, { t }) {
    const err = voiceCheck(interaction);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const player = interaction.client.lavalink.getPlayer(interaction.guildId);
    if (player.queue.tracks.length < 2) return interaction.reply(ui.warning(t('music.queue_too_small'), { ephemeral: true }));
    await player.queue.shuffle();
    return interaction.reply(ui.success(t('music.shuffled')));
  },
};
