'use strict';
// Vissen: kiest een vangst op basis van zeldzaamheid, beïnvloed door hengel en aas.
// roll() werkt ook voor andere buit met een `rarity` (ertsen, wild): geef dan een eigen pool mee.
const { FISH, RARITIES, ITEMS } = require('./items');

function roll(luck = 0, pool = FISH) {
  // Luck verschuift gewicht van junk/common naar zeldzamere vissen.
  const present = new Set(Object.values(pool).map((f) => f.rarity));
  const weights = Object.entries(RARITIES).filter(([r]) => present.has(r)).map(([r, d]) => {
    let w = d.weight;
    if (r === 'junk') w *= Math.max(0.2, 1 - luck * 1.5);
    else if (r === 'common') w *= Math.max(0.4, 1 - luck);
    else if (r !== 'uncommon') w *= 1 + luck * 3;
    return [r, w];
  });
  const total = weights.reduce((a, [, w]) => a + w, 0);
  let x = Math.random() * total;
  let rarity = weights[0][0];
  for (const [r, w] of weights) { if ((x -= w) <= 0) { rarity = r; break; } }
  const options = Object.entries(pool).filter(([, f]) => f.rarity === rarity);
  const [id, fish] = options[Math.floor(Math.random() * options.length)];
  // emoji is een niet-enumerable getter en gaat bij spreaden verloren: expliciet meegeven.
  return { id, ...fish, emoji: fish.emoji, rarityData: RARITIES[rarity] };
}

function luckFor(profile, useBait) {
  const rod = ITEMS[profile.equipped?.rod]?.luck || 0;
  const bait = useBait ? ITEMS[useBait]?.luck || 0 : 0;
  return rod + bait;
}

module.exports = { roll, luckFor };
