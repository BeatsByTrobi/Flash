'use strict';
// Roulerende status van de bot met live tellers (servers, leden, shards, ...).
// Let op: Discord toont geen eigen (custom) emoji's in de status van een bot, alleen gewone
// tekens. Daarom gebruiken we nette tekens zoals ⚡ ✦ ♫ │ die in elk thema goed leesbaar zijn.
const { ActivityType } = require('discord.js');
const config = require('../core/config');
const shardStats = require('../core/shardStats');
const scheduler = require('../core/scheduler');

const DEFAULTS = [
  '⚡ /help │ {servers} servers',
  '✦ Serving {users} members',
  '♫ 24/7 radio │ /radio browse',
  '✦ Level up │ /level rank',
  '✦ {commands} commands │ /help',
  '☁ Weather everywhere │ /search weather',
  '✦ Question of the day │ /community qotd',
  '⚡ Shard {shard}/{shards} │ {ping}ms',
];

const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : n.toLocaleString('en-US'));

async function stats(client) {
  let servers = client.guilds.cache.size;
  let users = client.guilds.cache.reduce((a, g) => a + (g.memberCount || 0), 0);
  let shards = client.shard?.count || 1;
  try {
    const tot = await shardStats.totals();
    if (tot.shards.length) { servers = tot.guilds; users = tot.members; shards = Math.max(shards, tot.shards.length); }
  } catch { /* database even weg: lokale cijfers */ }
  return {
    servers: fmt(servers), users: fmt(users), shards, shard: (client.shard?.ids?.[0] ?? 0) + 1,
    ping: Math.max(0, Math.round(client.ws.ping)), commands: client.commands?.size || 0,
  };
}

function start(client) {
  const list = config.presence?.statuses?.length ? config.presence.statuses : DEFAULTS;
  const status = config.presence?.status || 'online';
  let i = 0;
  const tick = async () => {
    const s = await stats(client);
    const text = list[i++ % list.length].replace(/\{(\w+)\}/g, (m, k) => (s[k] !== undefined ? String(s[k]) : m));
    client.user.setPresence({ activities: [{ name: 'custom', type: ActivityType.Custom, state: text.slice(0, 128) }], status });
  };
  tick();
  scheduler.every('presence', (config.presence?.intervalSeconds || 30) * 1000, tick);
}

module.exports = { start, DEFAULTS };
