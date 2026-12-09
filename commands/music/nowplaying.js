'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { formatDuration, bar } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('nowplaying').setDescription('Wat speelt er nu?'),
  cooldown: 3,
  async execute(interaction, { t }) {
    const player = interaction.client.lavalink?.getPlayer(interaction.guildId);
    const cur = player?.queue.current;
    if (!cur) return interaction.reply(ui.warning(t('music.nothing_playing'), { ephemeral: true }));
    const radio = player.get('radio');
    const progress = cur.info.isStream ? `${ic('red')} LIVE` : `\`${bar(player.position, cur.info.duration, 18)}\` ${formatDuration(player.position, t)} / ${formatDuration(cur.info.duration, t)}`;
    return interaction.reply(ui.msg({
      title: radio ? `${ic('headphones')} ${radio.stationName}` : t('music.now_playing'),
      thumbnail: cur.info.artworkUrl || undefined,
      description: `${radio ? '' : `[${cur.info.title}](${cur.info.uri})\n${cur.info.author}\n`}${progress}`,
      footer: `${ic('mic')} ${player.volume}% • ${ic('next')} ${t(`music.loop_modes.${player.repeatMode}`)}${cur.requester?.username ? ` • ${t('music.requested_by', { user: cur.requester.username })}` : ''}`,
    }));
  },
};
