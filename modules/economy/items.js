'use strict';
// Itemcatalogus. Namen en beschrijvingen staan in de locale-bestanden onder items.<id>.
// type: rod | bait | weapon | armor | consumable | tool | collectible
const ITEMS = {
  // Hengels: luck verhoogt de kans op zeldzame vissen
  rod_basic:     { type: 'rod', price: 500, emoji: '🎣', luck: 0 },
  rod_carbon:    { type: 'rod', price: 3000, emoji: '🎣', luck: 0.15 },
  rod_pro:       { type: 'rod', price: 12000, emoji: '🎣', luck: 0.35 },
  rod_legendary: { type: 'rod', price: 50000, emoji: '🔱', luck: 0.7, level: 10 },
  bait:          { type: 'bait', price: 25, emoji: '🪱', luck: 0.1 },
  golden_bait:   { type: 'bait', price: 400, emoji: '✨', luck: 0.4 },

  // RPG-uitrusting
  sword_wood:    { type: 'weapon', price: 800, emoji: '🗡️', atk: 5 },
  sword_iron:    { type: 'weapon', price: 4000, emoji: '⚔️', atk: 12, level: 5 },
  sword_diamond: { type: 'weapon', price: 20000, emoji: '💎', atk: 25, level: 12 },
  armor_leather: { type: 'armor', price: 700, emoji: '🥋', def: 4 },
  armor_iron:    { type: 'armor', price: 3500, emoji: '🛡️', def: 10, level: 5 },
  armor_diamond: { type: 'armor', price: 18000, emoji: '💠', def: 20, level: 12 },

  // Verbruiksartikelen
  potion_small:  { type: 'consumable', price: 150, emoji: '🧪', heal: 40 },
  potion_large:  { type: 'consumable', price: 450, emoji: '⚗️', heal: 120 },
  padlock:       { type: 'consumable', price: 1500, emoji: '🔒' }, // beschermt één keer tegen /rob
  bank_note:     { type: 'consumable', price: 2500, emoji: '📜', bank: 2500 }, // verhoogt banklimiet
  lucky_charm:   { type: 'tool', price: 7500, emoji: '🍀' }, // + kans bij crime en gokken

  // Alleen te vinden (niet koopbaar)
  treasure_map:  { type: 'collectible', price: 0, sell: 1500, emoji: '🗺️' },
  monster_fang:  { type: 'collectible', price: 0, sell: 120, emoji: '🦷' },
  slime_gel:     { type: 'collectible', price: 0, sell: 40, emoji: '🟢' },
  dragon_scale:  { type: 'collectible', price: 0, sell: 5000, emoji: '🐉' },
};

// Vissen met zeldzaamheid. weight = basiskans (relatief).
const RARITIES = {
  junk:      { weight: 18, color: 0x95a5a6, emoji: '🗑️' },
  common:    { weight: 45, color: 0xbdc3c7, emoji: '⚪' },
  uncommon:  { weight: 22, color: 0x2ecc71, emoji: '🟢' },
  rare:      { weight: 10, color: 0x3498db, emoji: '🔵' },
  epic:      { weight: 4, color: 0x9b59b6, emoji: '🟣' },
  legendary: { weight: 0.9, color: 0xf1c40f, emoji: '🟡' },
  mythic:    { weight: 0.1, color: 0xe74c3c, emoji: '🔴' },
};

const FISH = {
  old_boot:      { rarity: 'junk', price: 2, emoji: '🥾' },
  seaweed:       { rarity: 'junk', price: 3, emoji: '🌿' },
  tin_can:       { rarity: 'junk', price: 4, emoji: '🥫' },
  herring:       { rarity: 'common', price: 15, emoji: '🐟' },
  perch:         { rarity: 'common', price: 18, emoji: '🐟' },
  carp:          { rarity: 'common', price: 22, emoji: '🐟' },
  trout:         { rarity: 'uncommon', price: 45, emoji: '🐠' },
  salmon:        { rarity: 'uncommon', price: 60, emoji: '🐠' },
  pike:          { rarity: 'uncommon', price: 70, emoji: '🐠' },
  tuna:          { rarity: 'rare', price: 160, emoji: '🐡' },
  swordfish:     { rarity: 'rare', price: 220, emoji: '🐡' },
  pufferfish:    { rarity: 'rare', price: 190, emoji: '🐡' },
  octopus:       { rarity: 'epic', price: 600, emoji: '🐙' },
  shark:         { rarity: 'epic', price: 850, emoji: '🦈' },
  golden_koi:    { rarity: 'legendary', price: 3500, emoji: '🎏' },
  whale:         { rarity: 'legendary', price: 5000, emoji: '🐋' },
  kraken:        { rarity: 'mythic', price: 25000, emoji: '🦑' },
};

module.exports = { ITEMS, FISH, RARITIES };
