'use strict';
const { Schema, model } = require('mongoose');

const SubmissionSchema = new Schema({
  guildId: { type: String, required: true },
  formId: { type: String, required: true },
  userId: { type: String, required: true },
  answers: { type: [{ question: String, answer: String }], default: [] },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
  reviewerId: { type: String, default: null },
  reason: { type: String, default: null },
  channelId: { type: String, default: null },
  messageId: { type: String, default: null },
}, { timestamps: true });

SubmissionSchema.index({ guildId: 1, formId: 1, userId: 1, status: 1 });

module.exports = model('ApplicationSubmission', SubmissionSchema);
