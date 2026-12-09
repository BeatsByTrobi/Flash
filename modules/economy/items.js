'use strict';
// Itemcatalogus. Elk item heeft een `icon` (sleutel uit modules/core/emojis.js);
// `emoji` is een getter die het juiste icoontje teruggeeft.
// Namen en beschrijvingen staan in de locale-bestanden onder items.<id>.
// type: rod | bait | weapon | armor | consumable | tool | collectible
const ITEMS = {
  // Hengels: luck verhoogt de kans op zeldzame vissen
  rod_basic:     { type: 'rod', price: 500, icon: 'water', luck: 0 },
  rod_carbon:    { type: 'rod', price: 3000, icon: 'water', luck: 0.15 },
  rod_pro:       { type: 'rod', price: 12000, icon: 'water', luck: 0.35 },
  rod_legendary: { type: 'rod', price: 50000, icon: 'crown', luck: 0.7, level: 10 },
  bait:          { type: 'bait', price: 25, icon: 'pin', luck: 0.1 },
  golden_bait:   { type: 'bait', price: 400, icon: 'sparkles', luck: 0.4 },

  // RPG-uitrusting
  sword_wood:    { type: 'weapon', price: 800, icon: 'warn', atk: 5 },
  sword_iron:    { type: 'weapon', price: 4000, icon: 'warn', atk: 12, level: 5 },
  sword_diamond: { type: 'weapon', price: 20000, icon: 'gem', atk: 25, level: 12 },
  armor_leather: { type: 'armor', price: 700, icon: 'shield', def: 4 },
  armor_iron:    { type: 'armor', price: 3500, icon: 'shield', def: 10, level: 5 },
  armor_diamond: { type: 'armor', price: 18000, icon: 'shield', def: 20, level: 12 },

  // Verbruiksartikelen
  potion_small:  { type: 'consumable', price: 150, icon: 'role', heal: 40 },
  potion_large:  { type: 'consumable', price: 450, icon: 'role', heal: 120 },
  padlock:       { type: 'consumable', price: 1500, icon: 'lock' }, // beschermt één keer tegen /eco rob
  bank_note:     { type: 'consumable', price: 2500, icon: 'card', bank: 2500 }, // verhoogt banklimiet
  lucky_charm:   { type: 'tool', price: 7500, icon: 'star' }, // + kans bij crime en gokken

  // Alleen te vinden (niet koopbaar)
  treasure_map:  { type: 'collectible', price: 0, sell: 1500, icon: 'compass' },
  monster_fang:  { type: 'collectible', price: 0, sell: 120, icon: 'archive' },
  slime_gel:     { type: 'collectible', price: 0, sell: 40, icon: 'green' },
  dragon_scale:  { type: 'collectible', price: 0, sell: 5000, icon: 'gem' },
};

// Vissen met zeldzaamheid. weight = basiskans (relatief).
const RARITIES = {
  junk:      { weight: 18, color: 0x95a5a6, icon: 'grey' },
  common:    { weight: 45, color: 0xbdc3c7, icon: 'dot' },
  uncommon:  { weight: 22, color: 0x2ecc71, icon: 'green' },
  rare:      { weight: 10, color: 0x3498db, icon: 'yellow' },
  epic:      { weight: 4, color: 0x9b59b6, icon: 'purple' },
  legendary: { weight: 0.9, color: 0xf1c40f, icon: 'star' },
  mythic:    { weight: 0.1, color: 0xe74c3c, icon: 'sparkles' },
};

const FISH = {
  old_boot:      { rarity: 'junk', price: 2, icon: 'archive' },
  seaweed:       { rarity: 'junk', price: 3, icon: 'archive' },
  tin_can:       { rarity: 'junk', price: 4, icon: 'archive' },
  herring:       { rarity: 'common', price: 15, icon: 'water' },
  perch:         { rarity: 'common', price: 18, icon: 'water' },
  carp:          { rarity: 'common', price: 22, icon: 'water' },
  trout:         { rarity: 'uncommon', price: 45, icon: 'water' },
  salmon:        { rarity: 'uncommon', price: 60, icon: 'water' },
  pike:          { rarity: 'uncommon', price: 70, icon: 'water' },
  tuna:          { rarity: 'rare', price: 160, icon: 'water' },
  swordfish:     { rarity: 'rare', price: 220, icon: 'water' },
  pufferfish:    { rarity: 'rare', price: 190, icon: 'water' },
  octopus:       { rarity: 'epic', price: 600, icon: 'water' },
  shark:         { rarity: 'epic', price: 850, icon: 'water' },
  golden_koi:    { rarity: 'legendary', price: 3500, icon: 'water' },
  whale:         { rarity: 'legendary', price: 5000, icon: 'water' },
  kraken:        { rarity: 'mythic', price: 25000, icon: 'water' },
};

// `emoji` als getter, zodat bestaande code (`item.emoji`) automatisch het icoontje gebruikt.
const { ic } = require('../core/emojis');
for (const obj of [...Object.values(ITEMS), ...Object.values(FISH), ...Object.values(RARITIES)]) {
  Object.defineProperty(obj, 'emoji', { get: () => ic(obj.icon), enumerable: false });
}

module.exports = { ITEMS, FISH, RARITIES };
