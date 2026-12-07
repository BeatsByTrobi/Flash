'use strict';
const { Schema, model } = require('mongoose');

const ApplicationFormSchema = new Schema({
  guildId: { type: String, required: true },
  formId: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String, default: null },
  questions: { type: [String], default: [] },
  roleId: { type: String, default: null },
  logChannelId: { type: String, default: null },
  open: { type: Boolean, default: true },
}, { timestamps: true });

ApplicationFormSchema.index({ guildId: 1, formId: 1 }, { unique: true });

module.exports = model('ApplicationForm', ApplicationFormSchema);
