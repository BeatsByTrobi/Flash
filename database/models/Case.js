'use strict';
// Moderatiezaken (ban, kick, timeout, warn, ...). Waarschuwingen zijn cases van type 'warn'.
const { Schema, model } = require('mongoose');

const CaseSchema = new Schema({
  guildId: { type: String, required: true },
  caseId: { type: Number, required: true },
  type: { type: String, required: true },
  userId: { type: String, required: true },
  moderatorId: { type: String, required: true },
  reason: { type: String, default: null },
  duration: { type: Number, default: null },
  active: { type: Boolean, default: true },
}, { timestamps: true });

CaseSchema.index({ guildId: 1, caseId: 1 }, { unique: true });
CaseSchema.index({ guildId: 1, userId: 1, type: 1 });

module.exports = model('Case', CaseSchema);
