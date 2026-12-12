'use strict';
// Laadt config.json één keer en past optionele environment-variabelen toe.
// Environment-variabelen hebben voorrang, zodat secrets niet in een bestand hoeven te staan.
const fs = require('node:fs');
const path = require('node:path');

const CONFIG_PATH = process.env.FLASH_CONFIG || path.join(__dirname, '..', '..', 'config.json');

function load() {
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error(`[config] ${CONFIG_PATH} niet gevonden. Kopieer config.example.json naar config.json en vul hem in.`);
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const env = process.env;

  if (env.DISCORD_TOKEN) cfg.token = env.DISCORD_TOKEN;
  if (env.CLIENT_ID) cfg.clientId = env.CLIENT_ID;
  if (env.MONGO_URI) cfg.mongoUri = env.MONGO_URI;
  cfg.sharding = cfg.sharding || {};
  if (env.MACHINE_ID !== undefined) cfg.sharding.machineId = Number(env.MACHINE_ID);
  if (env.TOTAL_MACHINES !== undefined) cfg.sharding.totalMachines = Number(env.TOTAL_MACHINES);
  if (env.TOTAL_SHARDS !== undefined) cfg.sharding.totalShards = env.TOTAL_SHARDS === 'auto' ? 'auto' : Number(env.TOTAL_SHARDS);
  if (env.SPOTIFY_CLIENT_ID) cfg.apis.spotifyClientId = env.SPOTIFY_CLIENT_ID;
  if (env.SPOTIFY_CLIENT_SECRET) cfg.apis.spotifyClientSecret = env.SPOTIFY_CLIENT_SECRET;
  if (env.ROBLOX_OPEN_CLOUD_KEY) cfg.apis.robloxOpenCloudKey = env.ROBLOX_OPEN_CLOUD_KEY;
  if (env.THECATAPI_KEY) cfg.apis.theCatApiKey = env.THECATAPI_KEY;
  if (env.FLASH_SECRET) cfg.customBots = { ...cfg.customBots, secret: env.FLASH_SECRET };
  if (env.LAVALINK_PASSWORD && cfg.music?.nodes?.[0]) cfg.music.nodes[0].authorization = env.LAVALINK_PASSWORD;

  // Custom bot: gestart door de supervisor (modules/custombots/supervisor.js) met eigen token en branding.
  // Draait als één los proces, met eigen icoontjes bij de applicatie (de bot zit niet in de emoji-server).
  if (env.FLASH_BOT) {
    const b = JSON.parse(env.FLASH_BOT);
    cfg.customBot = b;
    if (b.color) cfg.embedColor = b.color;
    if (b.statuses?.length) cfg.presence = { ...cfg.presence, statuses: b.statuses };
    cfg.emojis = { ...cfg.emojis, target: 'application', guildId: null };
    cfg.commands = { ...cfg.commands, devGuildId: '', deployOnStart: true };
    cfg.sharding = { ...cfg.sharding, machineId: 0, totalMachines: 1 };
  }

  // Kleuren als getallen voor Components V2 (accent color).
  const toInt = (hex, fallback) => {
    const n = parseInt(String(hex || '').replace('#', ''), 16);
    return Number.isNaN(n) ? fallback : n;
  };
  cfg.colorInt = {
    primary: toInt(cfg.embedColor, 0x5865f2),
    success: toInt(cfg.colors?.success, 0x57f287),
    error: toInt(cfg.colors?.error, 0xed4245),
    warning: toInt(cfg.colors?.warning, 0xfee75c),
    info: toInt(cfg.colors?.info, 0x5865f2),
  };
  return cfg;
}

module.exports = load();
