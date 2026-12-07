'use strict';
// Dierenafbeeldingen en memes via gratis publieke API's. Zie README voor onderbouwing.
const http = require('../core/http');
const config = require('../core/config');

const PROVIDERS = {
  dog: async () => {
    if (config.apis?.theDogApiKey) {
      const r = await http.request('https://api.thedogapi.com/v1/images/search', { headers: { 'x-api-key': config.apis.theDogApiKey } });
      return { image: r[0]?.url };
    }
    const r = await http.request('https://dog.ceo/api/breeds/image/random');
    return { image: r.message };
  },
  cat: async () => {
    const headers = config.apis?.theCatApiKey ? { 'x-api-key': config.apis.theCatApiKey } : {};
    const r = await http.request('https://api.thecatapi.com/v1/images/search', { headers });
    return { image: r[0]?.url };
  },
  fox: async () => ({ image: (await http.request('https://randomfox.ca/floof/')).image }),
  duck: async () => ({ image: (await http.request('https://random-d.uk/api/v2/random')).url }),
};

// Overige dieren via Some Random API (geeft ook een weetje terug).
for (const a of ['panda', 'red_panda', 'koala', 'bird', 'raccoon', 'kangaroo', 'whale']) {
  PROVIDERS[a] = async () => {
    const r = await http.request(`${config.apis?.someRandomApiBase || 'https://some-random-api.com'}/animal/${a}`);
    return { image: r.image, fact: r.fact };
  };
}

async function animal(type) {
  const fn = PROVIDERS[type];
  if (!fn) throw new Error('UNKNOWN_ANIMAL');
  return fn();
}

/** Random meme; NSFW- en spoiler-posts worden overgeslagen. */
async function meme(subreddit) {
  const subs = config.apis?.memeSubreddits?.length ? config.apis.memeSubreddits : ['memes'];
  const sub = subreddit && subs.includes(subreddit) ? subreddit : subs[Math.floor(Math.random() * subs.length)];
  const r = await http.request(`https://meme-api.com/gimme/${encodeURIComponent(sub)}/10`);
  const memes = (r.memes || []).filter((m) => !m.nsfw && !m.spoiler && /\.(png|jpe?g|gif|webp)$/i.test(m.url));
  if (!memes.length) throw new Error('NO_MEME');
  return memes[Math.floor(Math.random() * memes.length)];
}

module.exports = { animal, meme, ANIMALS: Object.keys(PROVIDERS) };
