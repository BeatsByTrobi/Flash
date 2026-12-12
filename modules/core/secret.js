'use strict';
// Versleuteling van gevoelige waarden in de database (tokens van custom bots) met AES-256-GCM.
// De sleutel komt uit config.customBots.secret of de environment-variabele FLASH_SECRET.
// Kwijt = alle opgeslagen tokens onbruikbaar, dus bewaar hem goed.
const crypto = require('node:crypto');
const config = require('./config');

function key() {
  const s = config.customBots?.secret;
  if (!s || s.length < 32) return null;
  return crypto.createHash('sha256').update(s).digest();
}

const available = () => !!key();

function encrypt(text) {
  const k = key();
  if (!k) throw new Error('customBots.secret (of FLASH_SECRET) ontbreekt of is korter dan 32 tekens.');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join(':');
}

function decrypt(blob) {
  const k = key();
  if (!k) throw new Error('customBots.secret (of FLASH_SECRET) ontbreekt.');
  const [iv, tag, data] = String(blob).split(':').map((p) => Buffer.from(p, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', k, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}

module.exports = { encrypt, decrypt, available };
