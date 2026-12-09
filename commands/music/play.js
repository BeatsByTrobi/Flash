'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const config = require('../../modules/core/config');
const spotify = require('../../modules/music/spotify');
const { voiceCheck } = require('../../modules/music/lavalink');
const { formatDuration } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('play').setDescription('Speel een nummer of playlist af (YouTube, Spotify-link of zoekterm).')
    .addStringOption((o) => o.setName('query').setDescription('Zoekterm of link').setRequired(true).setMaxLength(500).setAutocomplete(true)),
  cooldown: 3,
  async execute(interaction, { t }) {
    const err = voiceCheck(interaction, { needPlayer: false });
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const vc = interaction.member.voice.channel;
    if (!vc.permissionsFor(interaction.guild.members.me).has([PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
      return interaction.reply(ui.error(t('music.errors.no_voice_perms'), { ephemeral: true }));
    }
    await interaction.deferReply();
    const query = interaction.options.getString('query');
    const lavalink = interaction.client.lavalink;

    let player = lavalink.getPlayer(interaction.guildId);
    if (player?.get('radio')) {
      // Muziek gaat voor: radio uit (ook 24/7), anders zet de watchdog hem terug.
      await require('../../modules/core/guildSettings').update(interaction.guildId, { $set: { 'radio.enabled247': false } });
      await player.destroy('music-over-radio').catch(() => {});
      player = null;
    }
    if (!player) {
      player = lavalink.createPlayer({ guildId: interaction.guildId, voiceChannelId: vc.id, textChannelId: interaction.channelId, selfDeaf: true, volume: config.music.defaultVolume ?? 70 });
    }
    if (!player.connected) await player.connect();

    const max = config.music.maxQueue || 500;
    const room = max - player.queue.tracks.length;
    if (room <= 0) return interaction.editReply(ui.error(t('music.queue_full', { max })));

    let tracks = [];
    let playlistName = null;
    if (spotify.parse(query)) {
      // Spotify -> metadata -> lazy YouTube-zoekopdracht per nummer (UnresolvedTrack).
      const data = await spotify.resolve(query, room).catch(() => null);
      if (!data?.tracks?.length) return interaction.editReply(ui.error(t('music.spotify_failed')));
      tracks = data.tracks.map((s) => lavalink.utils.buildUnresolvedTrack({ title: s.title, author: s.author, duration: s.duration }, interaction.user));
      playlistName = data.tracks.length > 1 ? data.name : null;
    } else {
      const isUrl = /^https?:\/\//i.test(query);
      const res = await player.search(isUrl ? { query } : { query, source: 'ytsearch' }, interaction.user);
      if (!res?.tracks?.length || res.loadType === 'error' || res.loadType === 'empty') return interaction.editReply(ui.error(t('music.no_results')));
      if (res.loadType === 'playlist') { tracks = res.tracks.slice(0, room); playlistName = res.playlist?.name || res.playlist?.title; }
      else tracks = [res.tracks[0]];
    }

    await player.queue.add(tracks);
    if (!player.playing && !player.paused) await player.play();
    const first = tracks[0];
    return interaction.editReply(ui.success(playlistName
      ? t('music.added_playlist', { count: tracks.length, name: playlistName })
      : t('music.added', { title: first.info.title, author: first.info.author || '-', duration: first.info.duration ? formatDuration(first.info.duration, t) : 'LIVE', position: player.queue.tracks.length })));
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused();
    const lavalink = interaction.client.lavalink;
    if (!q || q.length < 3 || /^https?:\/\//i.test(q) || !lavalink?.nodeManager.leastUsedNodes().length) return interaction.respond([]);
    const node = lavalink.nodeManager.leastUsedNodes()[0];
    const res = await node.search({ query: q, source: 'ytsearch' }, interaction.user).catch(() => null);
    return interaction.respond((res?.tracks || []).slice(0, 10).map((tr) => ({ name: `${tr.info.title} — ${tr.info.author}`.slice(0, 100), value: tr.info.uri.slice(0, 100) })));
  },
};
