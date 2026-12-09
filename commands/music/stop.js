'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { voiceCheck } = require('../../modules/music/lavalink');

module.exports = {
  data: new SlashCommandBuilder().setName('stop').setDescription('Stop de muziek en verlaat het kanaal.'),
  cooldown: 2,
  async execute(interaction, { t }) {
    const err = voiceCheck(interaction);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const player = interaction.client.lavalink.getPlayer(interaction.guildId);
    // Ook de 24/7-radio uitzetten, anders start de radio-watchdog hem opnieuw.
    if (player.get('radio')) await require('../../modules/core/guildSettings').update(interaction.guildId, { $set: { 'radio.enabled247': false } });
    await player.destroy('stop');
    return interaction.reply(ui.success(t('music.stopped')));
  },
};
