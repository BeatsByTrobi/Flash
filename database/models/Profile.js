'use strict';
// Economie- en RPG-profiel per gebruiker per server.
const { Schema, model } = require('mongoose');

const ProfileSchema = new Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  wallet: { type: Number, default: 0, min: 0 },
  bank: { type: Number, default: 0, min: 0 },
  bankLimit: { type: Number, default: 5000 },
  inventory: { type: Map, of: Number, default: {} },
  catches: { type: Map, of: Number, default: {} },
  equipped: {
    rod: { type: String, default: null },
    weapon: { type: String, default: null },
    armor: { type: String, default: null },
  },
  cooldowns: { type: Map, of: Date, default: {} },
  rpg: {
    level: { type: Number, default: 1 },
    xp: { type: Number, default: 0 },
    hp: { type: Number, default: 100 },
    maxHp: { type: Number, default: 100 },
    atk: { type: Number, default: 10 },
    def: { type: Number, default: 5 },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
  },
  stats: {
    fishCaught: { type: Number, default: 0 },
    timesWorked: { type: Number, default: 0 },
    crimes: { type: Number, default: 0 },
    robs: { type: Number, default: 0 },
    gambled: { type: Number, default: 0 },
    counted: { type: Number, default: 0 },
    mined: { type: Number, default: 0 },
    hunted: { type: Number, default: 0 },
    searched: { type: Number, default: 0 },
  },
}, { timestamps: true, minimize: false });

ProfileSchema.index({ guildId: 1, userId: 1 }, { unique: true });
ProfileSchema.index({ guildId: 1, wallet: -1 });
ProfileSchema.index({ guildId: 1, 'rpg.level': -1, 'rpg.xp': -1 });

module.exports = model('Profile', ProfileSchema);
