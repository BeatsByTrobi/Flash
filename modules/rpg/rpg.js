'use strict';
// RPG-light: XP/levels, stats inclusief uitrusting en een simpele gevechtsformule.
const { Profile } = require('../../database/models');
const { ITEMS } = require('../economy/items');
const { randInt } = require('../core/utils');

const xpForLevel = (level) => Math.floor(100 * Math.pow(level, 1.5));

/** Effectieve stats (basis + uitrusting). */
function stats(p) {
  const w = ITEMS[p.equipped?.weapon];
  const a = ITEMS[p.equipped?.armor];
  return {
    level: p.rpg.level,
    hp: p.rpg.hp,
    maxHp: p.rpg.maxHp,
    atk: p.rpg.atk + (w?.atk || 0),
    def: p.rpg.def + (a?.def || 0),
  };
}

/** Schade = atk ± 20% minus helft van def, minimaal 1. 10% kans op kritiek (x1.8). */
function damage(atk, def) {
  const base = Math.round(atk * (0.8 + Math.random() * 0.4) - def / 2);
  const crit = Math.random() < 0.1;
  return { dmg: Math.max(1, crit ? Math.round(base * 1.8) : base), crit };
}

/** Voegt XP toe en verwerkt level-ups. Retourneert { profile, levels }. */
async function addXp(guildId, userId, amount) {
  const p = await Profile.findOne({ guildId, userId });
  p.rpg.xp += amount;
  let levels = 0;
  while (p.rpg.xp >= xpForLevel(p.rpg.level)) {
    p.rpg.xp -= xpForLevel(p.rpg.level);
    p.rpg.level += 1;
    p.rpg.maxHp += 10;
    p.rpg.atk += 2;
    p.rpg.def += 1;
    p.rpg.hp = p.rpg.maxHp; // volledig genezen bij level-up
    levels += 1;
  }
  await p.save();
  return { profile: p, levels };
}

async function setHp(guildId, userId, hp) {
  const p = await Profile.findOne({ guildId, userId });
  p.rpg.hp = Math.max(0, Math.min(p.rpg.maxHp, Math.round(hp)));
  await p.save();
  return p;
}

const coins = ([min, max]) => randInt(min, max);

module.exports = { xpForLevel, stats, damage, addXp, setHp, coins };
