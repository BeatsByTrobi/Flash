'use strict';
// Eenvoudige logger met niveaus, kleuren en optioneel een error-webhook.
const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');

// Logs gaan ook naar logs/bot.log (handig op hosts waar je de console niet kunt teruglezen).
// Boven 2 MB wordt het bestand hernoemd naar bot.old.log.
const LOG_FILE = config.logging?.file === false ? null : path.join(__dirname, '..', '..', 'logs', 'bot.log');
function toFile(text) {
  if (!LOG_FILE) return;
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 2 * 1024 * 1024) fs.renameSync(LOG_FILE, LOG_FILE.replace('.log', '.old.log'));
    fs.appendFileSync(LOG_FILE, text + '\n');
  } catch { /* nooit crashen op logging */ }
}

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const COLORS = { debug: '\x1b[90m', info: '\x1b[36m', warn: '\x1b[33m', error: '\x1b[31m' };
const minLevel = LEVELS[config.logging?.level] ?? LEVELS.info;
const prefix = () => {
  const shard = config.customBot ? `bot ${config.customBot.name}` : process.env.SHARDS !== undefined ? `shard ${process.env.SHARDS}` : 'manager';
  return `${new Date().toISOString()} [${shard}]`;
};

let lastWebhook = 0;
async function webhook(text) {
  const url = config.logging?.errorWebhookUrl;
  if (!url) return;
  // Max één melding per 5 seconden om rate limits te voorkomen.
  if (Date.now() - lastWebhook < 5000) return;
  lastWebhook = Date.now();
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: '```\n' + text.slice(0, 1900) + '\n```', allowed_mentions: { parse: [] } }),
    });
  } catch { /* nooit crashen op logging */ }
}

function log(level, ...args) {
  if (LEVELS[level] < minLevel) return;
  const line = args.map((a) => (a instanceof Error ? a.stack : typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
  const out = `${COLORS[level]}${prefix()} ${level.toUpperCase()}\x1b[0m ${line}`;
  (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)(out);
  toFile(`${prefix()} ${level.toUpperCase()} ${line}`);
  if (level === 'error') webhook(`${prefix()} ${line}`);
}

module.exports = {
  debug: (...a) => log('debug', ...a),
  info: (...a) => log('info', ...a),
  warn: (...a) => log('warn', ...a),
  error: (...a) => log('error', ...a),
};
