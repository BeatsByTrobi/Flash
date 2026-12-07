'use strict';
// Vissen: kiest een vangst op basis van zeldzaamheid, beïnvloed door hengel en aas.
const { FISH, RARITIES, ITEMS } = require('./items');

function roll(luck = 0) {
  // Luck verschuift gewicht van junk/common naar zeldzamere vissen.
  const weights = Object.entries(RARITIES).map(([r, d]) => {
    let w = d.weight;
    if (r === 'junk') w *= Math.max(0.2, 1 - luck * 1.5);
    else if (r === 'common') w *= Math.max(0.4, 1 - luck);
    else if (r !== 'uncommon') w *= 1 + luck * 3;
    return [r, w];
  });
  const total = weights.reduce((a, [, w]) => a + w, 0);
  let x = Math.random() * total;
  let rarity = 'common';
  for (const [r, w] of weights) { if ((x -= w) <= 0) { rarity = r; break; } }
  const pool = Object.entries(FISH).filter(([, f]) => f.rarity === rarity);
  const [id, fish] = pool[Math.floor(Math.random() * pool.length)];
  return { id, ...fish, rarityData: RARITIES[rarity] };
}

function luckFor(profile, useBait) {
  const rod = ITEMS[profile.equipped?.rod]?.luck || 0;
  const bait = useBait ? ITEMS[useBait]?.luck || 0 : 0;
  return rod + bait;
}

module.exports = { roll, luckFor };
