'use strict';
// Uploadt de witte icoontjes uit assets/emojis naar Discord en schrijft de ID's naar
// .cache/emojis.json. Draait vóór het starten van de shards (shard.js / index.js) en
// alleen via de REST-API, dus er is geen gateway-verbinding voor nodig.
//
// Doel (config.emojis.target):
//  - "guild": de emoji's komen in de server config.emojis.guildId. De bot moet in die server
//    zitten en het recht "Expressies maken/beheren" hebben. Zonder boost is er plek voor 50.
//  - "application": de emoji's horen bij de bot zelf (max. 2000) en werken in elke server.
// Is er in de server te weinig plek, dan valt de sync automatisch terug op "application".
const fs = require('node:fs');
const path = require('node:path');
const { REST, Routes } = require('discord.js');
const config = require('./config');
const logger = require('./logger');
const { KEYS, CACHE_FILE, ASSET_DIR } = require('./emojis');

const GUILD_LIMIT = { 0: 50, 1: 100, 2: 150, 3: 250 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function listExisting(rest, target, guildId) {
  if (target === 'guild') return rest.get(Routes.guildEmojis(guildId));
  const res = await rest.get(Routes.applicationEmojis(config.clientId));
  return res.items || [];
}

async function upload(rest, target, guildId, name, file) {
  const image = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
  const route = target === 'guild' ? Routes.guildEmojis(guildId) : Routes.applicationEmojis(config.clientId);
  return rest.post(route, { body: { name, image } });
}

/**
 * Synchroniseert alle icoontjes. Bestaande emoji's (op naam) worden hergebruikt,
 * alleen ontbrekende worden geüpload. Fouten stoppen de bot nooit.
 * Met upload:false wordt alleen gelezen (gebruikt door machines met machineId > 0).
 */
async function sync({ force = false, upload: allowUpload = true } = {}) {
  const cfg = config.emojis || {};
  if (cfg.enabled === false) return null;
  const prefix = cfg.prefix || 'fl_';
  // Bij een rate limit niet wachten (dat kan bij emoji-uploads een uur duren en zou de start
  // blokkeren), maar meteen stoppen; de rest volgt bij een volgende start.
  const rest = new REST({ version: '10', rejectOnRateLimit: () => true }).setToken(config.token);
  let target = cfg.target === 'application' || !cfg.guildId ? 'application' : 'guild';
  const guildId = cfg.guildId;

  try {
    const assets = KEYS.filter((k) => fs.existsSync(path.join(ASSET_DIR, `${k}.png`)));
    let existing = await listExisting(rest, target, guildId);
    let byName = new Map(existing.map((e) => [e.name, e]));
    let missing = assets.filter((k) => force || !byName.has(prefix + k));

    if (!allowUpload) missing = [];
    if (target === 'guild' && missing.length) {
      const guild = await rest.get(Routes.guild(guildId));
      const limit = GUILD_LIMIT[guild.premium_tier] ?? 50;
      const used = existing.filter((e) => !e.animated).length;
      if (used + missing.length > limit) {
        logger.warn(`Emoji's: in server ${guildId} is nog plek voor ${limit - used}, er zijn er ${missing.length} nodig. Ik gebruik application-emoji's (werken in elke server).`);
        target = 'application';
        existing = await listExisting(rest, target);
        byName = new Map(existing.map((e) => [e.name, e]));
        missing = assets.filter((k) => force || !byName.has(prefix + k));
      }
    }

    let stopped = false;
    if (missing.length) logger.info(`Emoji's: ${missing.length} icoontje(s) uploaden naar ${target === 'guild' ? `server ${guildId}` : 'de applicatie'}…`);
    for (const key of missing) {
      if (stopped) break;
      try {
        const old = byName.get(prefix + key);
        if (old && force) {
          await rest.delete(target === 'guild' ? Routes.guildEmoji(guildId, old.id) : Routes.applicationEmoji(config.clientId, old.id)).catch(() => {});
        }
        const created = await upload(rest, target, guildId, prefix + key, path.join(ASSET_DIR, `${key}.png`));
        byName.set(created.name, created);
        await sleep(400); // emoji-uploads hebben een strenge rate limit
      } catch (e) {
        if (String(e?.name).startsWith('RateLimitError') || e?.retryAfter !== undefined) {
          stopped = true;
          logger.warn(`Emoji's: limiet van Discord bereikt, de overige icoontjes volgen bij een volgende start (over ~${Math.ceil((e.retryAfter || 0) / 60000)} min).`);
        } else {
          logger.warn(`Emoji "${key}" uploaden mislukt: ${e?.rawError?.message || e.message}`);
        }
      }
    }

    const emojis = {};
    for (const key of assets) {
      const e = byName.get(prefix + key);
      if (e) emojis[key] = `<${e.animated ? 'a' : ''}:${e.name}:${e.id}>`;
    }
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify({ target, guildId: target === 'guild' ? guildId : null, emojis }, null, 2));
    logger.info(`Emoji's: ${Object.keys(emojis).length}/${assets.length} icoontjes klaar (${target}).`);
    return emojis;
  } catch (e) {
    logger.warn(`Emoji's synchroniseren mislukt, de bot gebruikt gewone emoji's: ${e?.rawError?.message || e.message}`);
    return null;
  }
}

module.exports = { sync };
