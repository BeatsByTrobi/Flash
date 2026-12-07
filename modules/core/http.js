'use strict';
// Kleine HTTP-helper met timeout, nette fouten en een kort geheugen-cache.
const config = require('./config');

const cache = new Map();

class HttpError extends Error {
  constructor(status, url, body) {
    super(`HTTP ${status} bij ${url}`);
    this.status = status;
    this.body = body;
  }
}

async function request(url, { method = 'GET', headers = {}, body, timeout = 10000, json = true, cacheMs = 0, raw = false } = {}) {
  const key = cacheMs ? `${method}:${url}:${body ? JSON.stringify(body) : ''}` : null;
  if (key) {
    const hit = cache.get(key);
    if (hit && hit.exp > Date.now()) return hit.value;
  }
  const res = await fetch(url, {
    method,
    headers: {
      'User-Agent': config.apis?.userAgent || 'FlashDiscordBot/1.0',
      Accept: json ? 'application/json' : '*/*',
      ...(body && typeof body === 'object' && !(body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body && typeof body === 'object' && !(body instanceof Buffer) ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(timeout),
  });
  if (raw) return res;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new HttpError(res.status, url, text.slice(0, 300));
  }
  const value = json ? await res.json() : await res.text();
  if (key) {
    cache.set(key, { value, exp: Date.now() + cacheMs });
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
  }
  return value;
}

/** Download een bestand als Buffer, met maximale grootte. */
async function buffer(url, maxBytes = 8 * 1024 * 1024, timeout = 15000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': config.apis?.userAgent || 'FlashDiscordBot/1.0' } });
  if (!res.ok) throw new HttpError(res.status, url);
  const len = Number(res.headers.get('content-length') || 0);
  if (len > maxBytes) throw new Error('FILE_TOO_LARGE');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error('FILE_TOO_LARGE');
  return buf;
}

module.exports = { request, buffer, HttpError, json: (u, o) => request(u, o) };
