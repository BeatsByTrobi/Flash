'use strict';
// Schrijft elke 30 seconden een heartbeat naar MongoDB en leest totalen over alle shards/machines.
const { ShardStat } = require('../../database/models');
const config = require('./config');

async function report(client) {
  const shardId = client.shard?.ids?.[0] ?? 0;
  await ShardStat.updateOne(
    { shardId },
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

async function totals() {
  const since = new Date(Date.now() - 2 * 60 * 1000);
  const stats = await ShardStat.find({ updatedAt: { $gte: since } }).sort({ shardId: 1 }).lean();
  return {
    shards: stats,
    guilds: stats.reduce((a, s) => a + s.guilds, 0),
    members: stats.reduce((a, s) => a + s.members, 0),
    memory: stats.reduce((a, s) => a + s.memory, 0),
    players: stats.reduce((a, s) => a + s.players, 0),
  };
}

module.exports = { report, totals };
