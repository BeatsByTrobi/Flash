'use strict';
// Cache voor serverinstellingen. Een server leeft altijd op precies één shard,
// dus een cache per shard is consistent zolang alle writes via update() lopen.
const { Guild } = require('../../database/models');
const config = require('./config');
const i18n = require('./i18n');
const logger = require('./logger');

const cache = new Map(); // guildId -> { doc, at }
const TTL = 5 * 60 * 1000;

async function get(guildId) {
  const hit = cache.get(guildId);
  if (hit && Date.now() - hit.at < TTL) return hit.doc;
  try {
    const doc = await Guild.findOneAndUpdate(
      { guildId },
      { $setOnInsert: { guildId } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    cache.set(guildId, { doc, at: Date.now() });
    return doc;
  } catch (e) {
    // Database even onbereikbaar: oude instellingen gebruiken (of de standaard), zodat
    // berichten en commands gewoon doorwerken. Over 30 seconden opnieuw proberen.
    if (hit) { hit.at = Date.now() - TTL + 30000; return hit.doc; }
    logger.warn(`Instellingen voor ${guildId} niet geladen (database onbereikbaar), standaard gebruikt: ${e.message}`);
    const doc = new Guild({ guildId }).toObject();
    cache.set(guildId, { doc, at: Date.now() - TTL + 30000 });
    return doc;
  }
}

/** Atomaire update + cache verversen. `update` is een MongoDB update-object. */
async function update(guildId, update, filterExtra = {}) {
  const doc = await Guild.findOneAndUpdate({ guildId, ...filterExtra }, update, {
    upsert: Object.keys(filterExtra).length === 0,
    new: true,
    setDefaultsOnInsert: true,
  }).lean();
  if (doc) cache.set(guildId, { doc, at: Date.now() });
  return doc;
}

function invalidate(guildId) {
  cache.delete(guildId);
}

async function language(guildId) {
  if (!guildId) return i18n.DEFAULT;
  const doc = await get(guildId);
  return doc.language && i18n.locales.has(doc.language) ? doc.language : config.defaultLanguage || i18n.DEFAULT;
}

async function translator(guildId) {
  return i18n.bind(await language(guildId));
}

module.exports = { get, update, invalidate, language, translator };
