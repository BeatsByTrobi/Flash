'use strict';
// Algemene hulpfuncties: tijdsduur, formattering, hiërarchie-checks, ID's.
const { PermissionFlagsBits } = require('discord.js');
const crypto = require('node:crypto');

const UNITS = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };

/** "1h30m" / "10m" / "2d" -> milliseconden. Geeft null bij ongeldige invoer. */
function parseDuration(input) {
  if (!input) return null;
  const str = String(input).toLowerCase().replace(/\s+/g, '');
  if (/^\d+$/.test(str)) return Number(str) * 60000; // alleen getal = minuten
  const re = /(\d+)(w|d|h|m|s)/g;
  let total = 0;
  let matched = '';
  let m;
  while ((m = re.exec(str))) {
    total += Number(m[1]) * UNITS[m[2]];
    matched += m[0];
  }
  return matched.length === str.length && total > 0 ? total : null;
}

function formatDuration(ms, t) {
  if (!ms || ms < 0) ms = 0;
  const parts = [];
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (d) parts.push(`${d}${t ? t('time.d') : 'd'}`);
  if (h) parts.push(`${h}${t ? t('time.h') : 'h'}`);
  if (m) parts.push(`${m}${t ? t('time.m') : 'm'}`);
  if (s || !parts.length) parts.push(`${s}${t ? t('time.s') : 's'}`);
  return parts.join(' ');
}

const ts = (date, style = 'R') => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;
const num = (n, lang = 'nl') => Number(n || 0).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-US');
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shortId = (len = 6) => crypto.randomBytes(8).toString('base64url').replace(/[-_]/g, '').slice(0, len).toLowerCase();
const escapeMd = (s) => String(s ?? '').replace(/([\\*_~`|>#\[\]()-])/g, '\\$1');
const chunk = (arr, size) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function bar(value, max, size = 12) {
  const ratio = max ? Math.max(0, Math.min(1, value / max)) : 0;
  const filled = Math.round(ratio * size);
  return '█'.repeat(filled) + '░'.repeat(size - filled);
}

/**
 * Controleert of `moderator` (en de bot) `target` mogen modereren.
 * Retourneert null als het mag, anders een locale-sleutel met de reden.
 */
function checkHierarchy(guild, moderator, target) {
  if (!target) return null;
  if (target.id === moderator.id) return 'errors.self';
  if (target.id === guild.ownerId) return 'errors.owner';
  if (target.id === guild.client.user.id) return 'errors.bot_self';
  const me = guild.members.me;
  if (moderator.id !== guild.ownerId && target.roles.highest.position >= moderator.roles.highest.position) return 'errors.hierarchy_user';
  if (target.roles.highest.position >= me.roles.highest.position) return 'errors.hierarchy_bot';
  return null;
}

function isStaff(member) {
  return member?.permissions?.has(PermissionFlagsBits.ManageGuild) || member?.permissions?.has(PermissionFlagsBits.Administrator);
}

/** Levenshtein-afstand (voor automod en raadspellen). */
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Simpele concurrency-limiter. */
async function mapLimit(items, limit, fn) {
  const results = [];
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      try { results[idx] = await fn(items[idx], idx); } catch (e) { results[idx] = e; }
    }
  });
  await Promise.all(workers);
  return results;
}

/** Per-sleutel lock, zodat berichten in bijv. een counting-kanaal op volgorde verwerkt worden. */
const locks = new Map();
function withLock(key, fn) {
  const prev = locks.get(key) || Promise.resolve();
  const next = prev.then(fn, fn);
  const tail = next.catch(() => {});
  locks.set(key, tail);
  tail.then(() => { if (locks.get(key) === tail) locks.delete(key); });
  return next;
}

module.exports = {
  parseDuration, formatDuration, ts, num, randInt, pick, shortId, escapeMd, chunk, sleep, bar,
  checkHierarchy, isStaff, levenshtein, mapLimit, withLock,
};
