'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { formatDuration } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('queue').setDescription('Bekijk de wachtrij.')
    .addIntegerOption((o) => o.setName('page').setDescription('Pagina').setMinValue(1)),
  cooldown: 3,
  async execute(interaction, { t }) {
    const player = interaction.client.lavalink?.getPlayer(interaction.guildId);
    if (!player?.queue.current) return interaction.reply(ui.warning(t('music.nothing_playing'), { ephemeral: true }));
    const tracks = player.queue.tracks;
    const pages = Math.max(1, Math.ceil(tracks.length / 10));
    const page = Math.min(pages, interaction.options.getInteger('page') || 1);
    const list = tracks.slice((page - 1) * 10, page * 10).map((tr, i) => `**${(page - 1) * 10 + i + 1}.** ${tr.info.title} — ${tr.info.author || '-'} \`${tr.info.duration ? formatDuration(tr.info.duration, t) : '?'}\``);
    const cur = player.queue.current;
    const total = tracks.reduce((a, tr) => a + (tr.info.duration || 0), 0);
    return interaction.reply(ui.msg({
      title: t('music.queue_title'),
      thumbnail: cur.info.artworkUrl || undefined,
      fields: [
        { name: t('music.now_playing'), value: `[${cur.info.title}](${cur.info.uri}) — ${cur.info.author}` },
        { name: t('music.up_next', { count: tracks.length }), value: list.join('\n') || t('music.queue_empty') },
      ],
      footer: t('music.queue_footer', { page, pages, duration: formatDuration(total, t), loop: t(`music.loop_modes.${player.repeatMode}`) }),
    }));
  },
};
