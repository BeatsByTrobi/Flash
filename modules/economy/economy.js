'use strict';
// Economie-kern: profielen, geld, cooldowns en items. Alle geldmutaties zijn atomair ($inc met
// voorwaarden), zodat dubbel uitgeven via gelijktijdige commands niet kan.
const { Profile } = require('../../database/models');
const config = require('../core/config');
const { ic } = require('../core/emojis');
const { ITEMS, FISH } = require('./items');

// Valuta: een eigen teken uit config, anders het diamant-icoon.
const cur = () => config.economy?.currency || ic('gem');
const fmt = (n, lang) => `${Number(n || 0).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-US')} ${cur()}`;

async function get(guildId, userId) {
  return Profile.findOneAndUpdate(
    { guildId, userId },
    { $setOnInsert: { guildId, userId, wallet: config.economy?.startBalance || 0, bankLimit: config.economy?.bankStartLimit || 5000 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

async function addMoney(guildId, userId, amount, field = 'wallet') {
  await get(guildId, userId);
  return Profile.findOneAndUpdate({ guildId, userId }, { $inc: { [field]: Math.round(amount) } }, { new: true });
}

/** Haalt geld af als er genoeg is. Retourneert het profiel of null. */
async function takeMoney(guildId, userId, amount, field = 'wallet') {
  amount = Math.round(amount);
  await get(guildId, userId);
  return Profile.findOneAndUpdate({ guildId, userId, [field]: { $gte: amount } }, { $inc: { [field]: -amount } }, { new: true });
}

async function addStat(guildId, userId, stat, n = 1) {
  return Profile.updateOne({ guildId, userId }, { $inc: { [`stats.${stat}`]: n } }, { upsert: true });
}

/**
 * Cooldown-check én -zetten in één atomaire stap.
 * Retourneert 0 als de actie mag, anders het tijdstip (ms) waarop het weer kan.
 */
async function useCooldown(guildId, userId, key, seconds) {
  await get(guildId, userId);
  const now = new Date();
  const res = await Profile.findOneAndUpdate(
    { guildId, userId, $or: [{ [`cooldowns.${key}`]: { $exists: false } }, { [`cooldowns.${key}`]: { $lte: now } }] },
    { $set: { [`cooldowns.${key}`]: new Date(now.getTime() + seconds * 1000) } },
    { new: true },
  );
  if (res) return 0;
  const p = await Profile.findOne({ guildId, userId }, { cooldowns: 1 }).lean();
  return new Date(p.cooldowns?.[key]).getTime();
}

async function resetCooldown(guildId, userId, key) {
  return Profile.updateOne({ guildId, userId }, { $unset: { [`cooldowns.${key}`]: '' } });
}

async function addItem(guildId, userId, itemId, qty = 1, field = 'inventory') {
  await get(guildId, userId);
  return Profile.findOneAndUpdate({ guildId, userId }, { $inc: { [`${field}.${itemId}`]: qty } }, { new: true });
}

/** Verwijdert items als er genoeg zijn. Retourneert profiel of null. */
async function takeItem(guildId, userId, itemId, qty = 1, field = 'inventory') {
  const p = await Profile.findOneAndUpdate(
    { guildId, userId, [`${field}.${itemId}`]: { $gte: qty } },
    { $inc: { [`${field}.${itemId}`]: -qty } },
    { new: true },
  );
  if (p && (p[field].get(itemId) || 0) <= 0) {
    await Profile.updateOne({ guildId, userId }, { $unset: { [`${field}.${itemId}`]: '' } });
  }
  return p;
}

const itemName = (t, id) => t(`items.${id}.name`);
const fishName = (t, id) => t(`fish.${id}`);
const hasItem = (p, id) => (p.inventory?.get?.(id) || 0) > 0;

module.exports = { get, addMoney, takeMoney, addStat, useCooldown, resetCooldown, addItem, takeItem, fmt, cur, itemName, fishName, hasItem, ITEMS, FISH };
