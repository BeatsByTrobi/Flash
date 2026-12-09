'use strict';
// Zoekmachines en databronnen. Allemaal gratis en zonder API-sleutel:
//  - DuckDuckGo Instant Answer API (voor /search google: Google zelf heeft geen gratis API)
//  - npm registry, GitHub REST (60 verzoeken/uur zonder token), FxTwitter (X-profielen)
//  - Wikipedia REST, Urban Dictionary, Free Dictionary API, Jikan (MyAnimeList), PyPI
const http = require('../core/http');

const enc = encodeURIComponent;
const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '-');
const clean = (s, max = 1000) => {
  s = String(s || '').replace(/\r/g, '').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};
const unix = (d) => (d ? `<t:${Math.floor(new Date(d).getTime() / 1000)}:R>` : '-');

async function google(q) {
  const res = await http.request(`https://api.duckduckgo.com/?q=${enc(q)}&format=json&no_html=1&skip_disambig=1&t=flashbot`, { cacheMs: 30 * 60 * 1000 });
  const topics = [];
  for (const r of res.RelatedTopics || []) {
    if (r.Topics) topics.push(...r.Topics); else topics.push(r);
  }
  return {
    heading: res.Heading || q,
    abstract: res.AbstractText || res.Answer || res.Definition || '',
    source: res.AbstractSource,
    url: res.AbstractURL || res.DefinitionURL,
    image: res.Image ? (res.Image.startsWith('http') ? res.Image : `https://duckduckgo.com${res.Image}`) : null,
    related: topics.filter((r) => r.FirstURL && r.Text).slice(0, 6).map((r) => ({ text: r.Text, url: r.FirstURL })),
  };
}

async function npm(q) {
  const s = await http.request(`https://registry.npmjs.org/-/v1/search?text=${enc(q)}&size=6`, { cacheMs: 10 * 60 * 1000 });
  const list = (s.objects || []).map((o) => o.package);
  if (!list.length) return null;
  const exact = list.find((p) => p.name === q.toLowerCase()) || list[0];
  const downloads = await http.request(`https://api.npmjs.org/downloads/point/last-week/${enc(exact.name)}`, { cacheMs: 60 * 60 * 1000 }).catch(() => null);
  return { pkg: exact, downloads: downloads?.downloads, others: list.filter((p) => p !== exact).slice(0, 4) };
}

async function githubRepo(q) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (/^[\w.-]+\/[\w.-]+$/.test(q)) {
    const repo = await http.request(`https://api.github.com/repos/${q}`, { headers, cacheMs: 10 * 60 * 1000 }).catch(() => null);
    if (repo) return { repo, others: [] };
  }
  const s = await http.request(`https://api.github.com/search/repositories?q=${enc(q)}&per_page=5`, { headers, cacheMs: 10 * 60 * 1000 });
  if (!s.items?.length) return null;
  return { repo: s.items[0], others: s.items.slice(1, 5) };
}

async function githubUser(q) {
  return http.request(`https://api.github.com/users/${enc(q.replace(/^@/, ''))}`, { headers: { Accept: 'application/vnd.github+json' }, cacheMs: 10 * 60 * 1000 }).catch(() => null);
}

async function twitter(q) {
  const name = q.replace(/^@/, '').replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//, '').split(/[/?]/)[0];
  if (!/^\w{1,15}$/.test(name)) return null;
  // FxTwitter geeft soms een losse 404 terwijl het profiel wel bestaat: één keer opnieuw proberen.
  for (let i = 0; i < 3; i++) {
    const res = await http.request(`https://api.fxtwitter.com/2/profile/${enc(name)}`, { cacheMs: 10 * 60 * 1000 }).catch(() => null);
    if (res?.user) return res.user;
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}

async function wikipedia(q, lang = 'en') {
  const host = `https://${['nl', 'en', 'de', 'fr', 'es'].includes(lang) ? lang : 'en'}.wikipedia.org`;
  const os = await http.request(`${host}/w/api.php?action=opensearch&search=${enc(q)}&limit=1&namespace=0&format=json`, { cacheMs: 30 * 60 * 1000 });
  const title = os?.[1]?.[0];
  if (!title) return null;
  return http.request(`${host}/api/rest_v1/page/summary/${enc(title.replace(/ /g, '_'))}`, { cacheMs: 30 * 60 * 1000 });
}

async function urban(q) {
  const res = await http.request(`https://api.urbandictionary.com/v0/define?term=${enc(q)}`, { cacheMs: 30 * 60 * 1000 });
  const list = (res.list || []).sort((a, b) => (b.thumbs_up - b.thumbs_down) - (a.thumbs_up - a.thumbs_down));
  return list[0] || null;
}

async function define(q) {
  const res = await http.request(`https://api.dictionaryapi.dev/api/v2/entries/en/${enc(q)}`, { cacheMs: 60 * 60 * 1000 }).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
  return Array.isArray(res) ? res[0] : null;
}

async function anime(q) {
  const res = await http.request(`https://api.jikan.moe/v4/anime?q=${enc(q)}&limit=1&sfw=true`, { cacheMs: 30 * 60 * 1000, timeout: 12000 });
  return res.data?.[0] || null;
}

async function pypi(q) {
  return http.request(`https://pypi.org/pypi/${enc(q.trim())}/json`, { cacheMs: 30 * 60 * 1000 }).catch(() => null);
}

/** Snelle suggesties voor autocomplete (moet binnen 3 seconden antwoorden). */
async function suggest(kind, q, lang) {
  if (!q || q.length < 2) return [];
  try {
    if (kind === 'npm') {
      const s = await http.request(`https://registry.npmjs.org/-/v1/search?text=${enc(q)}&size=10`, { timeout: 2000, cacheMs: 10 * 60 * 1000 });
      return s.objects.map((o) => ({ name: `${o.package.name} · ${clean(o.package.description, 60)}`.slice(0, 100), value: o.package.name.slice(0, 100) }));
    }
    if (kind === 'wikipedia') {
      const host = `https://${['nl', 'en', 'de', 'fr', 'es'].includes(lang) ? lang : 'en'}.wikipedia.org`;
      const os = await http.request(`${host}/w/api.php?action=opensearch&search=${enc(q)}&limit=10&namespace=0&format=json`, { timeout: 2000, cacheMs: 10 * 60 * 1000 });
      return (os[1] || []).map((tl) => ({ name: tl.slice(0, 100), value: tl.slice(0, 100) }));
    }
    if (kind === 'google' || kind === 'github') {
      return [{ name: q.slice(0, 100), value: q.slice(0, 100) }];
    }
  } catch { /* te traag of offline: geen suggesties */ }
  return [];
}

module.exports = { google, npm, githubRepo, githubUser, twitter, wikipedia, urban, define, anime, pypi, suggest, num, clean, unix };
