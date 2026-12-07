'use strict';
// Automatische partner-/promotieberichten.
const { Schema, model } = require('mongoose');

const PartnerSchema = new Schema({
  guildId: { type: String, required: true },
  name: { type: String, required: true },
  channelId: { type: String, required: true },
  content: { type: String, required: true },
  imageUrl: { type: String, default: null },
  intervalMinutes: { type: Number, required: true },
  nextRunAt: { type: Date, required: true },
  lastMessageId: { type: String, default: null },
  deletePrevious: { type: Boolean, default: false },
  enabled: { type: Boolean, default: true },
}, { timestamps: true });

PartnerSchema.index({ guildId: 1, name: 1 }, { unique: true });
PartnerSchema.index({ enabled: 1, nextRunAt: 1 });

module.exports = model('Partner', PartnerSchema);
