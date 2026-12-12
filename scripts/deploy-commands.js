'use strict';
// Registreert slash commands bij Discord. Wordt automatisch aangeroepen door shard.js (of index.js zonder sharding) als
// commands.deployOnStart aan staat; deployt alleen als de command-definities veranderd zijn.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { REST, Routes } = require('discord.js');
const config = require('../modules/core/config');
const logger = require('../modules/core/logger');
const { loadCommands, toJSON } = require('../modules/core/commandHandler');

const HASH_FILE = path.join(__dirname, '..', '.cache', config.customBot ? `commands-hash-${config.customBot.id}` : 'commands-hash');

async function deploy({ force = false } = {}) {
  const body = toJSON(loadCommands());
  const hash = crypto.createHash('sha256').update(JSON.stringify(body) + (config.commands?.devGuildId || '')).digest('hex');
  const old = fs.existsSync(HASH_FILE) ? fs.readFileSync(HASH_FILE, 'utf8') : null;
  if (!force && old === hash) {
    logger.info(`Slash commands ongewijzigd (${body.length}), deploy overgeslagen.`);
    return;
  }
  const rest = new REST({ version: '10' }).setToken(config.token);
  const route = config.commands?.devGuildId
    ? Routes.applicationGuildCommands(config.clientId, config.commands.devGuildId)
    : Routes.applicationCommands(config.clientId);
  await rest.put(route, { body });
  fs.mkdirSync(path.dirname(HASH_FILE), { recursive: true });
  fs.writeFileSync(HASH_FILE, hash);
  logger.info(`${body.length} slash commands gedeployed ${config.commands?.devGuildId ? '(dev-guild)' : '(globaal)'}.`);
}

if (require.main === module) {
  deploy({ force: process.argv.includes('--force') }).catch((e) => {
    logger.error('Deploy mislukt:', e);
    process.exit(1);
  });
}

module.exports = { deploy };
