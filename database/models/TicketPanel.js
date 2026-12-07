'use strict';
const { Schema, model } = require('mongoose');

const TicketPanelSchema = new Schema({
  guildId: { type: String, required: true },
  panelId: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String, default: null },
  emoji: { type: String, default: null },
  categoryId: { type: String, default: null },
  staffRoleIds: { type: [String], default: [] },
  showBusyness: { type: Boolean, default: false },
  priorityEnabled: { type: Boolean, default: false },
  welcomeMessage: { type: String, default: null },
}, { timestamps: true });

TicketPanelSchema.index({ guildId: 1, panelId: 1 }, { unique: true });

module.exports = model('TicketPanel', TicketPanelSchema);
