'use strict';
// Eenvoudige logger met niveaus, kleuren en optioneel een error-webhook.
const config = require('./config');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const COLORS = { debug: '\x1b[90m', info: '\x1b[36m', warn: '\x1b[33m', error: '\x1b[31m' };
const minLevel = LEVELS[config.logging?.level] ?? LEVELS.info;
const prefix = () => {
  const shard = process.env.SHARDS !== undefined ? `shard ${process.env.SHARDS}` : 'manager';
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
  if (level === 'error') webhook(`${prefix()} ${line}`);
}

module.exports = {
  debug: (...a) => log('debug', ...a),
  info: (...a) => log('info', ...a),
  warn: (...a) => log('warn', ...a),
  error: (...a) => log('error', ...a),
};
