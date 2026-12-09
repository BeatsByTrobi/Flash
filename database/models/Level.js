'use strict';
// XP en level per gebruiker per server (leveling-systeem).
const { Schema, model } = require('mongoose');

const LevelSchema = new Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  xp: { type: Number, default: 0, min: 0 }, // totaal verdiende XP
  level: { type: Number, default: 0 },
  messages: { type: Number, default: 0 },
  voiceMinutes: { type: Number, default: 0 },
  lastXpAt: { type: Date, default: null },
}, { timestamps: true });

LevelSchema.index({ guildId: 1, userId: 1 }, { unique: true });
LevelSchema.index({ guildId: 1, xp: -1 });

module.exports = model('Level', LevelSchema);
