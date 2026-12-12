'use strict';
// Icoontjes: alle emoji's die de bot zelf gebruikt lopen via deze module.
// Na het synchroniseren (zie emojiSync.js) staan de eigen witte icoontjes in .cache/emojis.json
// als `<:fl_naam:id>`. Zolang dat (nog) niet gelukt is, valt alles terug op een gewone emoji,
// zodat de bot altijd blijft werken.
const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');

// Elke custom bot heeft eigen (applicatie-)emoji's en dus een eigen cachebestand.
const CACHE_FILE = path.join(__dirname, '..', '..', '.cache', config.customBot ? `emojis-${config.customBot.id}.json` : 'emojis.json');
const ASSET_DIR = path.join(__dirname, '..', '..', 'assets', 'emojis');

/** Alle icoontjes met hun terugval-emoji. De sleutel is ook de bestandsnaam in assets/emojis. */
const FALLBACK = {
  tick: '✅', cross: '❌', warn: '⚠️', info: 'ℹ️', gear: '⚙️', gavel: '🔨', shield: '🛡️', scroll: '📜',
  clipboard: '📋', user: '👤', bot: '🤖', crown: '👑', hashtag: '#️⃣', role: '🤍', link: '🔗', lock: '🔒',
  music: '🎵', headphones: '🎧', mic: '🎙️', video: '📹', image: '🖼️', support: '🛟', mail: '✉️', pin: '📌',
  trophy: '🏆', star: '⭐', sparkles: '✨', eye: '👁️', search: '🔍', archive: '🗃️', folder: '📁', film: '🎬',
  next: '▶️', prev: '◀️', up: '⬆️', down: '⬇️', card: '💳', gift: '🎁', gem: '💎', list: '📝',
  compass: '🧭', water: '🌊', code: '💻', game: '🎮', dot: '⚪', grey: '⚫', green: '🟢', yellow: '🟡',
  red: '🔴', purple: '🟣',
  // Extra set (Lucide-lijnicoontjes en merk-logo's van Simple Icons, wit gerenderd).
  level: '📈', rank: '🏅', cloud: '☁️', sun: '☀️', rain: '🌧️', snow: '❄️', thermo: '🌡️', wind: '💨',
  globe: '🌍', radio: '📻', question: '❓', fire: '🔥', wand: '🪄', package: '📦', book: '📖', calendar: '📅',
  clock: '🕒', bell: '🔔', server: '🖥️', wave: '👋', rocket: '🚀', chat: '💬', brush: '🖌️', home: '🏠',
  mappin: '📍', drop: '💧', language: '🌐', bolt: '⚡', plus: '➕', pencil: '✏️', chart: '📊', door: '🚪',
  storm: '⛈️', fog: '🌫️', partly: '⛅', moon: '🌙', gauge: '⏱️', sunrise: '🌅', sunset: '🌇', users: '👥',
  github: '🐙', twitter: '🐦', npm: '📦', wiki: '📚', google: '🔎', pypi: '🐍', anime: '🎌',
};

let map = null;

function load() {
  map = {};
  if (config.emojis?.enabled === false) return map;
  try { map = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')).emojis || {}; } catch { /* nog niet gesynchroniseerd */ }
  return map;
}

/** Geeft het icoon voor een sleutel, bijv. ic('tick') -> '<:fl_tick:123>' of '✅'. */
function ic(key) {
  if (!map) load();
  return map[key] || FALLBACK[key] || '';
}

/** Vervangt {ic:naam}-tokens in een tekst (gebruikt door i18n). */
function replaceTokens(str) {
  return typeof str === 'string' && str.includes('{ic:') ? str.replace(/\{ic:(\w+)\}/g, (m, k) => ic(k) || m) : str;
}

/** Reageert met een icoon; valt terug op de gewone emoji als de eigen emoji niet mag of niet bestaat. */
async function react(message, key) {
  const custom = ic(key);
  try {
    await message.react(custom);
  } catch {
    if (custom !== FALLBACK[key]) await message.react(FALLBACK[key]).catch(() => {});
  }
}

/** Een aan/uit-icoon. */
const onoff = (v) => ic(v ? 'green' : 'red');

module.exports = { ic, react, onoff, replaceTokens, reload: load, FALLBACK, CACHE_FILE, ASSET_DIR, KEYS: Object.keys(FALLBACK) };
