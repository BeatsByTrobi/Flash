'use strict';
// Heartbeat per shard, zodat statistieken ook over meerdere machines te verzamelen zijn.
const { Schema, model } = require('mongoose');

const ShardStatSchema = new Schema({
  shardId: { type: Number, required: true, unique: true },
  machineId: { type: Number, default: 0 },
  guilds: { type: Number, default: 0 },
  members: { type: Number, default: 0 },
  ping: { type: Number, default: 0 },
  memory: { type: Number, default: 0 },
  uptime: { type: Number, default: 0 },
  players: { type: Number, default: 0 },
  updatedAt: { type: Date, default: () => new Date() },
});

module.exports = model('ShardStat', ShardStatSchema);
