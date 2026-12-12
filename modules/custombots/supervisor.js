'use strict';
// Start en stopt custom bots. Draait in het manager-proces (shard.js, alleen machine 0) of in
// index.js zonder sharding. Elke custom bot is een eigen proces (index.js) met eigen token en
// branding via de environment (FLASH_BOT), op dezelfde database als Flash.
//
// Elke checkSeconds wordt de database gelezen: nieuwe of weer actieve bots starten, verwijderde,
// uitgezette of verlopen bots stoppen, en bots waarvan de instellingen veranderd zijn herstarten.
// shortcut: één proces per custom bot zonder sharding (Discord eist sharding vanaf 2500 servers),
// bij zo'n grote custom bot overstappen op een ShardingManager per bot.
const path = require('node:path');
const { fork } = require('node:child_process');
const config = require('../core/config');
const logger = require('../core/logger');
const secret = require('../core/secret');
const { CustomBot } = require('../../database/models');

const INDEX = path.join(__dirname, '..', '..', 'index.js');
const MAX_CRASHES = 5; // na zoveel snelle crashes met dezelfde instellingen: niet meer proberen
const running = new Map(); // clientId -> { child, version, stopping }
const crashes = new Map(); // clientId -> { version, count }

function startBot(b) {
  const version = new Date(b.updatedAt).getTime();
  const c = crashes.get(b.clientId);
  if (c && c.version === version && c.count >= MAX_CRASHES) return;
  let token;
  try { token = secret.decrypt(b.tokenEnc); } catch (e) {
    logger.error(`Custom bot ${b.name}: token ontsleutelen mislukt (${e.message}).`);
    return;
  }
  const env = { ...process.env, DISCORD_TOKEN: token, CLIENT_ID: b.clientId };
  delete env.SHARDING_MANAGER; delete env.SHARDS; delete env.SHARD_COUNT;
  env.FLASH_BOT = JSON.stringify({ id: b.clientId, name: b.name, color: b.color, statuses: b.statuses });
  const child = fork(INDEX, [], { env });
  const entry = { child, version, stopping: false, startedAt: Date.now() };
  running.set(b.clientId, entry);
  logger.info(`Custom bot ${b.name} (${b.clientId}) gestart.`);

  child.on('exit', (code) => {
    if (running.get(b.clientId) === entry) running.delete(b.clientId);
    if (entry.stopping) return;
    // Binnen 2 minuten weer gestopt telt als crash (bijv. ongeldige token of intents uit).
    const quick = Date.now() - entry.startedAt < 120000;
    const prev = crashes.get(b.clientId);
    const count = quick ? (prev?.version === version ? prev.count : 0) + 1 : 0;
    crashes.set(b.clientId, { version, count });
    logger.warn(`Custom bot ${b.name} is gestopt (code ${code}), wordt over max. ${config.customBots?.checkSeconds ?? 30}s herstart.`);
    if (count >= MAX_CRASHES) {
      const msg = `Gestopt na ${count} crashes kort na het starten (code ${code}). Controleer de token en de intents in de Developer Portal; /owner bots edit herstart.`;
      logger.error(`Custom bot ${b.name}: ${msg}`);
      CustomBot.updateOne({ clientId: b.clientId }, { $set: { lastError: msg } }, { timestamps: false }).catch(() => {});
    }
  });
}

function stopBot(id) {
  const r = running.get(id);
  if (!r) return;
  r.stopping = true;
  running.delete(id);
  r.child.kill('SIGTERM');
  setTimeout(() => { if (r.child.exitCode === null) r.child.kill('SIGKILL'); }, 10000).unref();
}

async function tick() {
  const bots = await CustomBot.find({ enabled: true, expiresAt: { $gt: new Date() } }).lean();
  const want = new Map(bots.map((b) => [b.clientId, b]));
  for (const [id, r] of running) {
    const b = want.get(id);
    if (!b || new Date(b.updatedAt).getTime() !== r.version) {
      logger.info(`Custom bot ${id} ${b ? 'herstart (instellingen gewijzigd)' : 'gestopt (verwijderd, uitgezet of verlopen)'}.`);
      stopBot(id);
    }
  }
  for (const b of bots) if (!running.has(b.clientId)) startBot(b);
}

/** Start de supervisor. Verwacht een databaseverbinding (connect() is al aangeroepen). */
function start() {
  if (config.customBots?.enabled === false || config.customBot) return;
  if (!secret.available()) {
    logger.warn('Custom bots staan uit: zet customBots.secret (min. 32 tekens) in config.json of FLASH_SECRET.');
    return;
  }
  const run = () => tick().catch((e) => logger.error('Custom bots controleren mislukt:', e.message));
  run();
  setInterval(run, (config.customBots?.checkSeconds ?? 30) * 1000).unref();
  const stopAll = () => { for (const id of [...running.keys()]) stopBot(id); };
  process.once('SIGTERM', () => { stopAll(); process.exit(0); });
  process.once('SIGINT', () => { stopAll(); process.exit(0); });
  process.once('exit', stopAll);
}

module.exports = { start, running };
