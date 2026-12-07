'use strict';
const { Schema, model } = require('mongoose');

const TicketSchema = new Schema({
  guildId: { type: String, required: true },
  channelId: { type: String, required: true, unique: true },
  userId: { type: String, required: true },
  panelId: { type: String, required: true },
  number: { type: Number, required: true },
  subject: { type: String, default: null },
  priority: { type: String, default: null },
  claimedBy: { type: String, default: null },
  open: { type: Boolean, default: true },
  closedBy: { type: String, default: null },
  closeReason: { type: String, default: null },
  closedAt: { type: Date, default: null },
}, { timestamps: true });

TicketSchema.index({ guildId: 1, panelId: 1, open: 1 });
TicketSchema.index({ guildId: 1, userId: 1, open: 1 });

module.exports = model('Ticket', TicketSchema);
