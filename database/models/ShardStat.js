'use strict';
// Heartbeat per shard, zodat statistieken ook over meerdere machines te verzamelen zijn.
const { Schema, model } = require('mongoose');

const ShardStatSchema = new Schema({
  botId: { type: String, default: 'flash' }, // 'flash' of het ID van een custom bot
  shardId: { type: Number, required: true },
  machineId: { type: Number, default: 0 },
  guilds: { type: Number, default: 0 },
  members: { type: Number, default: 0 },
  ping: { type: Number, default: 0 },
  memory: { type: Number, default: 0 },
  uptime: { type: Number, default: 0 },
  players: { type: Number, default: 0 },
  updatedAt: { type: Date, default: () => new Date() },
});

ShardStatSchema.index({ botId: 1, shardId: 1 }, { unique: true });

module.exports = model('ShardStat', ShardStatSchema);
