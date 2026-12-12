'use strict';
// Mijnen, jagen en zoeken. Mijnen en jagen gebruiken dezelfde zeldzaamheids-roll als vissen;
// zoeken kiest een plek met een eigen geldbereik, vindkansen en risico.
const { ITEMS } = require('./items');

const ORES = Object.fromEntries(Object.entries(ITEMS).filter(([, i]) => i.type === 'ore'));
const GAME = Object.fromEntries(Object.entries(ITEMS).filter(([, i]) => i.type === 'game'));

/** Het gereedschap met de hoogste luck dat de gebruiker heeft voor `use` (mine/hunt), of null. */
function bestTool(profile, use) {
  let best = null;
  for (const [id, n] of profile.inventory || []) {
    const it = ITEMS[id];
    if (n > 0 && it?.use === use && (!best || it.luck > ITEMS[best].luck)) best = id;
  }
  return best;
}

/**
 * Zoekplekken. find: item -> kans om het te vinden. risk: kans dat het misgaat en je geld verliest.
 * Namen en teksten staan in de locale-bestanden onder economy.search.places.<id>.
 */
const PLACES = {
  couch:           { min: 10, max: 120, find: { bait: 0.15 }, risk: 0 },
  car:             { min: 20, max: 200, find: { bait: 0.1, potion_small: 0.05 }, risk: 0 },
  park:            { min: 15, max: 160, find: { potion_small: 0.08 }, risk: 0.05 },
  beach:           { min: 20, max: 220, find: { golden_bait: 0.04, treasure_map: 0.03 }, risk: 0.05 },
  attic:           { min: 30, max: 260, find: { treasure_map: 0.05 }, risk: 0.08 },
  dumpster:        { min: 5, max: 300, find: { slime_gel: 0.2, bait: 0.1 }, risk: 0.15 },
  sewer:           { min: 50, max: 450, find: { monster_fang: 0.15, treasure_map: 0.04 }, risk: 0.25 },
  abandoned_house: { min: 80, max: 600, find: { potion_large: 0.06, treasure_map: 0.08 }, risk: 0.3 },
};

/** Eerste item dat gevonden wordt (of null). Elk item heeft een eigen kans. */
function rollFind(place) {
  for (const [id, chance] of Object.entries(PLACES[place].find)) if (Math.random() < chance) return id;
  return null;
}

module.exports = { ORES, GAME, PLACES, bestTool, rollFind };
