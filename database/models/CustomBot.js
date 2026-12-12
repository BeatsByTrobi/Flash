'use strict';
// Custom bots: eigen token en branding, draaien op de Flash-code en tellen mee in het Flash-netwerk.
const { Schema, model } = require('mongoose');

const CustomBotSchema = new Schema({
  clientId: { type: String, required: true, unique: true }, // ID van de bot-gebruiker (= applicatie)
  name: { type: String, required: true },
  ownerId: { type: String, required: true }, // klant
  tokenEnc: { type: String, required: true }, // versleuteld, zie modules/core/secret.js
  color: { type: String, default: null }, // accentkleur, bijv. #FF0066
  statuses: { type: [String], default: [] }, // eigen statusregels (leeg = standaard)
  enabled: { type: Boolean, default: true },
  expiresAt: { type: Date, required: true }, // einde abonnement
  lastError: { type: String, default: null },
  createdBy: { type: String, default: null },
}, { timestamps: true });

module.exports = model('CustomBot', CustomBotSchema);
