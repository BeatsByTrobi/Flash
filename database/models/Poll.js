'use strict';
const { Schema, model } = require('mongoose');

const PollSchema = new Schema({
  guildId: { type: String, required: true },
  channelId: { type: String, required: true },
  messageId: { type: String, default: null },
  creatorId: { type: String, required: true },
  question: { type: String, required: true },
  options: { type: [{ label: String, votes: { type: [String], default: [] } }], default: [] },
  multiple: { type: Boolean, default: false },
  anonymous: { type: Boolean, default: false },
  endsAt: { type: Date, default: null },
  ended: { type: Boolean, default: false },
}, { timestamps: true });

PollSchema.index({ ended: 1, endsAt: 1, guildId: 1 });

module.exports = model('Poll', PollSchema);
