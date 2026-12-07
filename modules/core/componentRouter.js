'use strict';
// Router voor knoppen, select menus en modals. Custom-ID's hebben het formaat "prefix:arg1:arg2".
// Handlers komen uit commands (export "components") en uit modules/**/handlers.js.
const fs = require('node:fs');
const path = require('node:path');
const logger = require('./logger');
const ui = require('./ui');
const { buildContext, safeReply } = require('./commandHandler');

const handlers = new Map();

function register(prefix, fn) {
  if (handlers.has(prefix)) logger.warn(`Component-prefix "${prefix}" wordt overschreven.`);
  handlers.set(prefix, fn);
}

function loadAll(commands) {
  handlers.clear();
  for (const cmd of commands.values()) {
    for (const [prefix, fn] of Object.entries(cmd.components || {})) register(prefix, fn);
  }
  const modulesDir = path.join(__dirname, '..');
  for (const dir of fs.readdirSync(modulesDir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const file = path.join(modulesDir, dir.name, 'handlers.js');
    if (!fs.existsSync(file)) continue;
    const mod = require(file);
    for (const [prefix, fn] of Object.entries(mod.components || {})) register(prefix, fn);
  }
  logger.debug(`${handlers.size} component-handlers geladen`);
}

async function handle(interaction) {
  const [prefix, ...args] = interaction.customId.split(':');
  const fn = handlers.get(prefix);
  if (!fn) return; // bijv. collectors die zelf luisteren
  const ctx = await buildContext(interaction);
  try {
    await fn(interaction, ctx, args);
  } catch (e) {
    logger.error(`Fout in component "${interaction.customId}":`, e);
    await safeReply(interaction, ui.error(ctx.t('errors.generic'), { ephemeral: true }));
  }
}

module.exports = { register, loadAll, handle, handlers };
