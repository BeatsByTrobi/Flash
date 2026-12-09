'use strict';
// Taalsysteem: laadt alle bestanden uit /locales. Een nieuwe taal = een nieuw JSON-bestand,
// zonder codewijzigingen. Sleutels met punten ("mod.ban.success") worden opgezocht.
const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');
const { replaceTokens } = require('./emojis');

const LOCALE_DIR = path.join(__dirname, '..', '..', 'locales');
const locales = new Map();

for (const file of fs.readdirSync(LOCALE_DIR).filter((f) => f.endsWith('.json'))) {
  const code = path.basename(file, '.json');
  locales.set(code, JSON.parse(fs.readFileSync(path.join(LOCALE_DIR, file), 'utf8')));
}

const DEFAULT = locales.has(config.defaultLanguage) ? config.defaultLanguage : 'nl';

function resolve(obj, key) {
  return key.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : undefined), obj);
}

function format(str, vars) {
  str = replaceTokens(str); // {ic:naam} -> eigen icoontje
  if (!vars) return str;
  return str.replace(/\{([\w.]+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

/** Vertaal een sleutel. Valt terug op de standaardtaal en daarna op de sleutel zelf. */
function t(lang, key, vars) {
  let value = resolve(locales.get(lang), key);
  if (value === undefined) value = resolve(locales.get(DEFAULT), key);
  if (value === undefined) value = resolve(locales.get('en'), key);
  if (value === undefined) return key;
  if (Array.isArray(value)) value = value[Math.floor(Math.random() * value.length)];
  if (typeof value !== 'string') return value;
  return format(value, vars);
}

/** Geeft de ruwe waarde (bijv. een array of object) terug. */
function raw(lang, key) {
  const v = resolve(locales.get(lang), key);
  return v !== undefined ? v : resolve(locales.get(DEFAULT), key);
}

function available() {
  return [...locales.entries()].map(([code, data]) => ({ code, name: data._meta?.name || code, discordLocales: data._meta?.discordLocales || [] }));
}

/** Een gebonden vertaalfunctie voor één taal. */
function bind(lang) {
  const fn = (key, vars) => t(lang, key, vars);
  fn.lang = lang;
  fn.raw = (key) => raw(lang, key);
  return fn;
}

module.exports = { t, raw, bind, available, format, DEFAULT, locales };
