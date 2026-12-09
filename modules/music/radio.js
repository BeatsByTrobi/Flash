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

// Werelddelen -> ISO-landcodes (voor het landenmenu in /radio browse).
const CONTINENTS = {
  europe: 'AD AL AM AT AX AZ BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GE GG GI GR HR HU IE IM IS IT JE KZ LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM TR UA VA XK',
  northamerica: 'AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI',
  southamerica: 'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',
  asia: 'AE AF BD BH BN BT CN HK ID IL IN IQ IR JO JP KG KH KP KR KW LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TW UZ VN YE',
  africa: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  oceania: 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS',
};
const CONTINENT_OF = {};
for (const [c, codes] of Object.entries(CONTINENTS)) for (const cc of codes.split(' ')) CONTINENT_OF[cc] = c;

/** Alle landen met stations (1 dag in het geheugen). */
async function countries() {
  const list = await http.request(`${base()}/json/countries?hidebroken=true`, { cacheMs: 24 * 60 * 60 * 1000 });
  return list.filter((c) => c.stationcount > 0 && c.iso_3166_1)
    .map((c) => ({ code: c.iso_3166_1.toUpperCase(), name: c.name.replace(/^The /, ''), count: c.stationcount, continent: CONTINENT_OF[c.iso_3166_1.toUpperCase()] || 'other' }));
}

/** Stations in een land, populairste eerst. */
async function byCountry(code, page = 0, per = 25) {
  const params = new URLSearchParams({ order: 'votes', reverse: 'true', hidebroken: 'true', limit: String(per), offset: String(page * per) });
  return http.request(`${base()}/json/stations/bycountrycodeexact/${encodeURIComponent(code)}?${params}`, { cacheMs: 60 * 60 * 1000 });
}

/** De lijst die je meteen ziet in de autocomplete: populair in het eigen land + wereldwijd. */
async function popular(countryCode) {
  const [local, world] = await Promise.all([
    countryCode ? byCountry(countryCode, 0, 15).catch(() => []) : [],
    http.request(`${base()}/json/stations/topvote/30?hidebroken=true`, { cacheMs: 6 * 60 * 60 * 1000 }).catch(() => []),
  ]);
  const seen = new Set();
  return [...local, ...world].filter((st) => st.url_resolved && !seen.has(st.stationuuid) && seen.add(st.stationuuid));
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

/** Zet de radio weer aan in alle servers (van deze shard) waar hij aan hoort te staan. */
async function restoreNow(client) {
  if (!client.lavalink?.nodeManager?.leastUsedNodes().length) return;
  const { Guild } = require('../../database/models');
  const docs = await Guild.find({ 'radio.enabled247': true, guildId: { $in: scheduler.localGuildIds(client) } }).lean();
  for (const d of docs) {
    const player = client.lavalink.getPlayer(d.guildId);
    if (player?.connected && player.playing && player.queue.current) continue;
    try {
      await start(client, d.guildId, { ...d.radio, is247: true });
      logger.info(`24/7-radio hersteld in ${d.guildId} (${d.radio.stationName})`);
    } catch (e) {
      logger.debug(`24/7-radio herstellen mislukt in ${d.guildId}:`, e.message);
      // Kanaal bestaat niet meer: 24/7 uitzetten zodat we het niet eindeloos blijven proberen.
      if (e.message === 'NO_VOICE') await settings.update(d.guildId, { $set: { 'radio.enabled247': false } }).catch(() => {});
    }
  }
}

let watchdog = false;
/** Herstelt de radio na een herstart en controleert elke minuut of hij nog speelt. */
async function restoreAll(client) {
  await restoreNow(client);
  if (watchdog) return;
  watchdog = true;
  scheduler.every('radio-watchdog', 60 * 1000, () => restoreNow(client));
}

async function stop(client, guildId) {
  await settings.update(guildId, { $set: { 'radio.enabled247': false } });
  const player = client.lavalink?.getPlayer(guildId);
  if (player?.get('radio')) await player.destroy('radio-stop').catch(() => {});
}

module.exports = { search, byUuid, start, restoreAll, restoreNow, stop, countries, byCountry, popular, CONTINENTS };
