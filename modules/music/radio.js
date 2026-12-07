'use strict';
// Radio: stations zoeken via de Radio Browser API (gratis, open data, geen sleutel)
// en 24/7 afspelen via Lavalink (HTTP-stream bron).
const { PermissionFlagsBits } = require('discord.js');
const http = require('../core/http');
const config = require('../core/config');
const logger = require('../core/logger');
const settings = require('../core/guildSettings');
const scheduler = require('../core/scheduler');

const base = () => config.apis?.radioBrowserBase || 'https://all.api.radio-browser.info';

async function search(query, limit = 25) {
  const params = new URLSearchParams({ name: query, limit: String(limit), hidebroken: 'true', order: 'clickcount', reverse: 'true' });
  return http.request(`${base()}/json/stations/search?${params}`, { cacheMs: 5 * 60 * 1000 });
}

async function byUuid(uuid) {
  const res = await http.request(`${base()}/json/stations/byuuid/${encodeURIComponent(uuid)}`, { cacheMs: 5 * 60 * 1000 });
  return res[0] || null;
}

/** Start (of herstart) een radiostream in een voicekanaal. */
async function start(client, guildId, { voiceChannelId, textChannelId, streamUrl, stationName, is247, requester }) {
  if (!client.lavalink) throw new Error('MUSIC_DISABLED');
  const guild = client.guilds.cache.get(guildId);
  const vc = guild?.channels.cache.get(voiceChannelId);
  if (!vc?.isVoiceBased()) throw new Error('NO_VOICE');
  if (!vc.permissionsFor(guild.members.me).has([PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) throw new Error('NO_VOICE_PERMS');

  let player = client.lavalink.getPlayer(guildId);
  if (player && player.voiceChannelId !== voiceChannelId) { await player.destroy('radio-switch').catch(() => {}); player = null; }
  if (!player) {
    player = client.lavalink.createPlayer({ guildId, voiceChannelId, textChannelId, selfDeaf: true, volume: config.music.defaultVolume ?? 70 });
  }
  if (!player.connected) await player.connect();
  const res = await player.search({ query: streamUrl }, requester || client.user);
  if (!res.tracks?.length) throw new Error('STREAM_FAILED');
  player.set('radio', { stationName, streamUrl });
  player.set('radio247', !!is247);
  await player.queue.splice(0, player.queue.tracks.length);
  // Direct afspelen; vervangt een eventueel lopend nummer.
  await player.play({ clientTrack: res.tracks[0] });
  return player;
}

/** Herstelt 24/7-radio na een herstart en controleert periodiek of hij nog speelt. */
async function restoreAll(client) {
  const { Guild } = require('../../database/models');
  const run = async () => {
    const docs = await Guild.find({ 'radio.enabled247': true, guildId: { $in: scheduler.localGuildIds(client) } }).lean();
    for (const d of docs) {
      const player = client.lavalink.getPlayer(d.guildId);
      if (player?.playing && player.queue.current) continue;
      try {
        await start(client, d.guildId, { ...d.radio, is247: true });
        logger.info(`24/7-radio hersteld in ${d.guildId}`);
      } catch (e) {
        logger.debug(`24/7-radio herstellen mislukt in ${d.guildId}:`, e.message);
      }
    }
  };
  await run();
  scheduler.every('radio-watchdog', 2 * 60 * 1000, run);
}

async function stop(client, guildId) {
  await settings.update(guildId, { $set: { 'radio.enabled247': false } });
  const player = client.lavalink?.getPlayer(guildId);
  if (player?.get('radio')) await player.destroy('radio-stop').catch(() => {});
}

module.exports = { search, byUuid, start, restoreAll, stop };
