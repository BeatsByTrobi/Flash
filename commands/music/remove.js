'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { voiceCheck } = require('../../modules/music/lavalink');

module.exports = {
  data: new SlashCommandBuilder().setName('remove').setDescription('Verwijder een nummer uit de wachtrij.')
    .addIntegerOption((o) => o.setName('position').setDescription('Positie in de wachtrij').setRequired(true).setMinValue(1)),
  cooldown: 2,
  async execute(interaction, { t }) {
    const err = voiceCheck(interaction);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const player = interaction.client.lavalink.getPlayer(interaction.guildId);
    const pos = interaction.options.getInteger('position');
    if (pos > player.queue.tracks.length) return interaction.reply(ui.error(t('music.invalid_position'), { ephemeral: true }));
    const removed = await player.queue.splice(pos - 1, 1);
    const tr = Array.isArray(removed) ? removed[0] : removed;
    return interaction.reply(ui.success(t('music.removed', { title: tr?.info?.title || '?' })));
  },
};
