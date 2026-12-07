'use strict';
// Spotify levert geen audio. We halen alleen metadata (titel + artiest) op en zoeken die
// daarna op YouTube via Lavalink.
//  1. Spotify Web API (client credentials) als er sleutels zijn ingesteld.
//  2. Anders/bij falen: de openbare embed-pagina (zelfde gegevens die de Spotify-embedplayer toont).
const http = require('../core/http');
const config = require('../core/config');
const logger = require('../core/logger');

const URL_RE = /open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|playlist)\/([A-Za-z0-9]{22})/;

function parse(url) {
  const m = String(url).match(URL_RE);
  return m ? { type: m[1], id: m[2] } : null;
}

let token = null;
let tokenExp = 0;
async function getToken() {
  if (token && Date.now() < tokenExp) return token;
  const { spotifyClientId: id, spotifyClientSecret: secret } = config.apis || {};
  if (!id || !secret) return null;
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Spotify token ${res.status}`);
  const data = await res.json();
  token = data.access_token;
  tokenExp = Date.now() + (data.expires_in - 60) * 1000;
  return token;
}

async function viaApi({ type, id }, limit) {
  const tk = await getToken();
  if (!tk) return null;
  const headers = { Authorization: `Bearer ${tk}` };
  const base = 'https://api.spotify.com/v1';
  if (type === 'track') {
    const t = await http.request(`${base}/tracks/${id}`, { headers });
    return { name: t.name, tracks: [{ title: t.name, author: t.artists.map((a) => a.name).join(', '), duration: t.duration_ms }] };
  }
  const meta = await http.request(`${base}/${type}s/${id}`, { headers });
  let items = (type === 'album' ? meta.tracks.items : meta.tracks.items.map((i) => i.track)).filter(Boolean);
  let next = meta.tracks.next;
  while (next && items.length < limit) {
    const page = await http.request(next, { headers });
    items = items.concat(type === 'album' ? page.items : page.items.map((i) => i.track)).filter(Boolean);
    next = page.next;
  }
  return { name: meta.name, tracks: items.slice(0, limit).map((t) => ({ title: t.name, author: t.artists.map((a) => a.name).join(', '), duration: t.duration_ms })) };
}

async function viaEmbed({ type, id }, limit) {
  const html = await http.request(`https://open.spotify.com/embed/${type}/${id}`, { json: false, headers: { Accept: 'text/html' } });
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]+?)<\/script>/);
  if (!m) throw new Error('SPOTIFY_EMBED_PARSE');
  const entity = JSON.parse(m[1])?.props?.pageProps?.state?.data?.entity;
  if (!entity) throw new Error('SPOTIFY_EMBED_PARSE');
  if (type === 'track') {
    return { name: entity.name || entity.title, tracks: [{ title: entity.name || entity.title, author: (entity.artists || []).map((a) => a.name).join(', ') || entity.subtitle || '', duration: entity.duration }] };
  }
  return {
    name: entity.name || entity.title,
    tracks: (entity.trackList || []).slice(0, limit).map((t) => ({ title: t.title, author: t.subtitle || '', duration: t.duration })),
  };
}

/** Retourneert { name, tracks: [{title, author, duration}] } of null. */
async function resolve(url, limit = 100) {
  const ref = parse(url);
  if (!ref) return null;
  try {
    const api = await viaApi(ref, limit);
    if (api?.tracks?.length) return api;
  } catch (e) {
    logger.debug('Spotify Web API faalde, val terug op embed:', e.message);
  }
  return viaEmbed(ref, limit);
}

module.exports = { parse, resolve };
