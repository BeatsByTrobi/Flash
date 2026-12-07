'use strict';
// Controle zonder Discord-verbinding:
//  1. alle commands laden en hun JSON valideren (namen, lengtes, limieten)
//  2. alle gebruikte vertaalsleutels t('...') zoeken en controleren of ze in elke taal bestaan
const fs = require('node:fs');
const path = require('node:path');
const { loadCommands, toJSON } = require('../modules/core/commandHandler');
const i18n = require('../modules/core/i18n');

let errors = 0;
const fail = (msg) => { errors++; console.error('✗', msg); };

// 1. Commands
const commands = loadCommands();
const json = toJSON(commands);
const NAME = /^[-_\p{Ll}\p{N}\p{sc=Deva}\p{sc=Thai}]{1,32}$/u;
const walk = (node, where) => {
  if (!NAME.test(node.name)) fail(`${where}: ongeldige naam "${node.name}"`);
  if (!node.description || node.description.length > 100) fail(`${where}: beschrijving ontbreekt of > 100`);
  for (const [l, d] of Object.entries(node.description_localizations || {})) if (d.length > 100) fail(`${where}: ${l} beschrijving > 100`);
  if ((node.options || []).length > 25) fail(`${where}: > 25 opties`);
  for (const c of node.choices || []) if (String(c.name).length > 100) fail(`${where}: choice > 100`);
  if ((node.choices || []).length > 25) fail(`${where}: > 25 choices`);
  for (const o of node.options || []) walk(o, `${where} ${o.name}`);
};
const names = new Set();
for (const c of json) {
  if (names.has(c.name)) fail(`dubbele command-naam ${c.name}`);
  names.add(c.name);
  walk(c, `/${c.name}`);
}
console.log(`✓ ${json.length} commands geladen (${new Set(commands.map((c) => c.category)).size} categorieën)`);

// 2. Vertaalsleutels
const ROOT = path.join(__dirname, '..');
const files = [];
const collect = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'locales', 'scripts'].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) collect(full);
    else if (e.name.endsWith('.js')) files.push(full);
  }
};
collect(ROOT);
const keys = new Set();
const RE = /\b(?:t|lt|ctx\.t)\(\s*'([a-zA-Z0-9_.]+)'/g;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  let m;
  while ((m = RE.exec(src))) keys.add(m[1]);
}
const resolve = (obj, key) => key.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : undefined), obj);
const missing = {};
for (const [code, data] of i18n.locales) {
  for (const k of keys) if (resolve(data, k) === undefined) (missing[code] ||= []).push(k);
}
for (const [code, list] of Object.entries(missing)) fail(`${code}: ${list.length} ontbrekende sleutels:\n   ${list.sort().join('\n   ')}`);
console.log(`✓ ${keys.size} statische vertaalsleutels gecontroleerd in ${i18n.locales.size} talen`);

if (errors) { console.error(`\n${errors} probleem/problemen gevonden.`); process.exit(1); }
console.log('Alles in orde.');
