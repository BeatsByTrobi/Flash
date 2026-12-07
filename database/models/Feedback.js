'use strict';
// Suggesties en bugreports.
const { Schema, model } = require('mongoose');

const FeedbackSchema = new Schema({
  guildId: { type: String, required: true },
  type: { type: String, enum: ['suggestion', 'bug'], required: true },
  number: { type: Number, required: true },
  userId: { type: String, required: true },
  title: { type: String, default: null },
  content: { type: String, required: true },
  extra: { type: String, default: null },
  status: { type: String, default: 'open' },
  reason: { type: String, default: null },
  reviewerId: { type: String, default: null },
  upvotes: { type: [String], default: [] },
  downvotes: { type: [String], default: [] },
  channelId: { type: String, default: null },
  messageId: { type: String, default: null },
}, { timestamps: true });

FeedbackSchema.index({ guildId: 1, number: 1 }, { unique: true });

module.exports = model('Feedback', FeedbackSchema);
