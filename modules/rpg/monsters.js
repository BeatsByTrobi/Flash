'use strict';
// Monsters per tier. Namen staan in de locale-bestanden onder monsters.<id>.
const MONSTERS = [
  { id: 'slime', tier: 1, hp: 40, atk: 6, def: 1, xp: 15, coins: [20, 60], drops: [['slime_gel', 0.6]] },
  { id: 'rat', tier: 1, hp: 30, atk: 8, def: 0, xp: 12, coins: [15, 50], drops: [] },
  { id: 'goblin', tier: 2, hp: 70, atk: 12, def: 4, xp: 30, coins: [60, 150], drops: [['monster_fang', 0.35]] },
  { id: 'wolf', tier: 2, hp: 80, atk: 14, def: 3, xp: 35, coins: [50, 140], drops: [['monster_fang', 0.5]] },
  { id: 'skeleton', tier: 3, hp: 120, atk: 20, def: 8, xp: 60, coins: [150, 350], drops: [['monster_fang', 0.3], ['treasure_map', 0.05]] },
  { id: 'orc', tier: 3, hp: 160, atk: 24, def: 10, xp: 80, coins: [200, 450], drops: [['monster_fang', 0.4]] },
  { id: 'troll', tier: 4, hp: 260, atk: 32, def: 15, xp: 140, coins: [400, 900], drops: [['treasure_map', 0.1]] },
  { id: 'dragon', tier: 5, hp: 500, atk: 48, def: 25, xp: 400, coins: [1500, 4000], drops: [['dragon_scale', 0.5], ['treasure_map', 0.2]] },
];

/** Kies een monster passend bij het level van de speler. */
function forLevel(level) {
  const maxTier = Math.min(5, 1 + Math.floor(level / 4));
  const pool = MONSTERS.filter((m) => m.tier <= maxTier && m.tier >= Math.max(1, maxTier - 1));
  return pool[Math.floor(Math.random() * pool.length)];
}

module.exports = { MONSTERS, forLevel };
