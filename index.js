'use strict';
// Eén shard-proces. Wordt gestart door shard.js (ShardingManager), of los met `npm run start:single`.
const fs = require('node:fs');
const path = require('node:path');
const { Client, GatewayIntentBits, Partials, Options } = require('discord.js');
const config = require('./modules/core/config');
const logger = require('./modules/core/logger');
const { connect } = require('./database/connect');
const { loadCommands } = require('./modules/core/commandHandler');
const componentRouter = require('./modules/core/componentRouter');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // privileged: aanzetten in de Developer Portal
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildExpressions,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent, // privileged: nodig voor automod, counting en logs
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember, Partials.User, Partials.Reaction],
  allowedMentions: { parse: [], repliedUser: false },
  // Beperk caches zodat geheugen per shard voorspelbaar blijft.
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 200,
    ReactionManager: 0,
    PresenceManager: 0,
    GuildStickerManager: 0,
    GuildScheduledEventManager: 0,
  }),
  sweepers: {
    ...Options.DefaultSweeperSettings,
    messages: { interval: 3600, lifetime: 6 * 3600 },
  },
});

client.commands = loadCommands();
componentRouter.loadAll(client.commands);
logger.info(`${client.commands.size} commands geladen uit ${new Set(client.commands.map((c) => c.category)).size} categorieën.`);

// Events laden uit /events
const EVENTS_DIR = path.join(__dirname, 'events');
for (const file of fs.readdirSync(EVENTS_DIR).filter((f) => f.endsWith('.js'))) {
  const event = require(path.join(EVENTS_DIR, file));
  const run = async (...args) => {
    try { await event.execute(client, ...args); } catch (e) { logger.error(`Fout in event ${event.name}:`, e); }
  };
  if (event.once) client.once(event.name, run); else client.on(event.name, run);
}

// Muziek (Lavalink) alleen als het aan staat.
if (config.music?.enabled) require('./modules/music/lavalink').setup(client);

process.on('unhandledRejection', (e) => logger.error('Unhandled rejection:', e));
process.on('uncaughtException', (e) => logger.error('Uncaught exception:', e));

(async () => {
  // Zonder ShardingManager (direct `node index.js`) deployen we hier de commands;
  // onder shard.js doet de manager dat al één keer voor alle shards.
  if (!process.env.SHARDING_MANAGER) {
    if (config.commands?.deployOnStart) {
      await require('./scripts/deploy-commands').deploy()
        .catch((e) => logger.error('Automatisch deployen van commands mislukt:', e?.rawError?.message || e.message));
    }
    // Onder shard.js doet de manager dit al; hier zelf de icoontjes klaarzetten.
    // Maximaal 20 seconden wachten; daarna start de bot gewoon en loopt de sync op de achtergrond door.
    const sync = require('./modules/core/emojiSync').sync().then(() => require('./modules/core/emojis').reload());
    await Promise.race([sync, new Promise((r) => setTimeout(r, 20000))]);
    require('./modules/core/emojis').reload();
  }
  // Database pas na commands en icoontjes: die hebben hem niet nodig. connect() blijft opnieuw
  // proberen tot het lukt, dus de bot logt pas in als de database bereikbaar is.
  await connect();
  // Zonder shard.js start dit proces zelf de custom bots (een custom bot zelf nooit).
  if (!process.env.SHARDING_MANAGER && !config.customBot) require('./modules/custombots/supervisor').start();
  await client.login(config.token);
})().catch((e) => {
  logger.error('Opstarten mislukt:', e);
  process.exit(1);
});

module.exports = client;
