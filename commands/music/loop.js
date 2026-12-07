'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { voiceCheck } = require('../../modules/music/lavalink');

module.exports = {
  data: new SlashCommandBuilder().setName('loop').setDescription('Herhaal het nummer of de wachtrij.')
    .addStringOption((o) => o.setName('mode').setDescription('Modus').setRequired(true).addChoices({ name: 'off', value: 'off' }, { name: 'track', value: 'track' }, { name: 'queue', value: 'queue' })),
  cooldown: 2,
  async execute(interaction, { t }) {
    const err = voiceCheck(interaction);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const mode = interaction.options.getString('mode');
    await interaction.client.lavalink.getPlayer(interaction.guildId).setRepeatMode(mode);
    return interaction.reply(ui.success(t('music.loop', { mode: t(`music.loop_modes.${mode}`) })));
  },
};
