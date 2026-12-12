'use strict';
// Schrijft elke 30 seconden een heartbeat naar MongoDB en leest totalen over alle shards/machines.
// Custom bots schrijven ook een heartbeat (met hun eigen botId), zodat hun servers en leden
// meetellen in het Flash-netwerk.
const { ShardStat } = require('../../database/models');
const config = require('./config');

const BOT = config.customBot?.id || 'flash';

// Eenmalig per proces: oude heartbeats zonder botId weg en de oude unieke index op shardId
// vervangen door (botId, shardId). Heartbeats worden elke 30 seconden opnieuw geschreven.
let migrated = null;
const migrate = () => (migrated ||= ShardStat.deleteMany({ botId: { $exists: false } })
  .then(() => ShardStat.syncIndexes())
  .catch(() => {}));

async function report(client) {
  await migrate();
  const shardId = client.shard?.ids?.[0] ?? 0;
  await ShardStat.updateOne(
    { botId: BOT, shardId },
    {
      $set: {
        machineId: config.sharding?.machineId ?? 0,
        guilds: client.guilds.cache.size,
        members: client.guilds.cache.reduce((a, g) => a + (g.memberCount || 0), 0),
        ping: client.ws.ping,
        memory: process.memoryUsage().rss,
        uptime: client.uptime,
        players: client.lavalink?.players?.size || 0,
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );
}

const sum = (list, k) => list.reduce((a, s) => a + (s[k] || 0), 0);

/**
 * Totalen. shards/memory/players gaan over deze bot. guilds/members: voor Flash het hele netwerk
 * (Flash + alle custom bots), voor een custom bot alleen de eigen cijfers. network = altijd alles.
 */
async function totals() {
  const since = new Date(Date.now() - 2 * 60 * 1000);
  const all = await ShardStat.find({ updatedAt: { $gte: since } }).sort({ shardId: 1 }).lean();
  const own = all.filter((s) => (s.botId || 'flash') === BOT);
  const counted = config.customBot ? own : all;
  return {
    shards: own,
    guilds: sum(counted, 'guilds'),
    members: sum(counted, 'members'),
    memory: sum(own, 'memory'),
    players: sum(own, 'players'),
    network: { guilds: sum(all, 'guilds'), members: sum(all, 'members'), bots: new Set(all.map((s) => s.botId || 'flash')).size },
  };
}

/** Live cijfers per custom bot (botId -> { guilds, members }), voor /owner bots list. */
async function perBot() {
  const since = new Date(Date.now() - 2 * 60 * 1000);
  const out = new Map();
  for (const s of await ShardStat.find({ updatedAt: { $gte: since } }).lean()) {
    const o = out.get(s.botId) || { guilds: 0, members: 0 };
    o.guilds += s.guilds; o.members += s.members;
    out.set(s.botId, o);
  }
  return out;
}

module.exports = { report, totals, perBot, BOT };
