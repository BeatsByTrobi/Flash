'use strict';
// Status-monitors voor websites, TCP-poorten en Minecraft-servers.
const { Schema, model } = require('mongoose');

const MonitorSchema = new Schema({
  guildId: { type: String, required: true },
  channelId: { type: String, required: true },
  name: { type: String, required: true },
  type: { type: String, enum: ['http', 'tcp', 'minecraft', 'bedrock'], required: true },
  target: { type: String, required: true },
  intervalSeconds: { type: Number, default: 300 },
  mentionRoleId: { type: String, default: null },
  status: { type: String, enum: ['unknown', 'up', 'down'], default: 'unknown' },
  failCount: { type: Number, default: 0 },
  lastLatency: { type: Number, default: null },
  lastError: { type: String, default: null },
  lastInfo: { type: String, default: null },
  lastCheckAt: { type: Date, default: null },
  lastChangeAt: { type: Date, default: null },
  nextCheckAt: { type: Date, default: () => new Date() },
  totalChecks: { type: Number, default: 0 },
  upChecks: { type: Number, default: 0 },
  enabled: { type: Boolean, default: true },
}, { timestamps: true });

MonitorSchema.index({ guildId: 1, name: 1 }, { unique: true });
MonitorSchema.index({ enabled: 1, nextCheckAt: 1 });

module.exports = model('Monitor', MonitorSchema);
