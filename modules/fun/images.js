'use strict';
// Beeldbewerking lokaal met Jimp (pure JavaScript). Bewust geen externe API: geen rate limits,
// geen afhankelijkheid van diensten die vaak verdwijnen, en afbeeldingen van gebruikers
// verlaten de bot niet. Zie README voor de afweging.
const { Jimp } = require('jimp');
const http = require('../core/http');

const MAX_INPUT = 8 * 1024 * 1024;
const MAX_SIDE = 1024;

const SHARPEN = [[0, -1, 0], [-1, 5, -1], [0, -1, 0]];
const EMBOSS = [[-2, -1, 0], [-1, 1, 1], [0, 1, 2]];
const EDGE = [[-1, -1, -1], [-1, 8, -1], [-1, -1, -1]];

const EFFECTS = {
  deepfry: (img) => {
    img.contrast(0.9).brightness(1.15).posterize(6);
    img.color([{ apply: 'saturate', params: [100] }, { apply: 'red', params: [40] }]);
    img.convolution({ kernel: SHARPEN }).convolution({ kernel: SHARPEN });
    return { quality: 3 };
  },
  blur: (img) => { img.blur(8); },
  invert: (img) => { img.invert(); },
  greyscale: (img) => { img.greyscale(); },
  sepia: (img) => { img.sepia(); },
  pixelate: (img) => { img.pixelate(Math.max(4, Math.round(Math.min(img.width, img.height) / 40))); },
  jpeg: () => ({ quality: 1 }),
  posterize: (img) => { img.posterize(4); },
  emboss: (img) => { img.convolution({ kernel: EMBOSS }); },
  edges: (img) => { img.greyscale().convolution({ kernel: EDGE }); },
  sharpen: (img) => { img.convolution({ kernel: SHARPEN }); },
  mirror: (img) => { img.flip({ horizontal: true }); },
  flip: (img) => { img.flip({ vertical: true }); },
  rotate: (img) => { img.rotate({ deg: 90 }); },
  fisheye: (img) => { img.fisheye({ radius: 1.6 }); },
  bright: (img) => { img.brightness(1.5); },
  dark: (img) => { img.brightness(0.5); },
  saturate: (img) => { img.color([{ apply: 'saturate', params: [80] }]); },
  hue: (img) => { img.color([{ apply: 'hue', params: [180] }]); },
  wasted: (img) => { img.greyscale().contrast(0.3); },
  // "Magik": vloeibaar vervormd, zoals content-aware scaling. Lokale benadering met golven.
  magik: (img, intensity = 5) => {
    const { width: w, height: h } = img.bitmap;
    const src = Buffer.from(img.bitmap.data);
    const amp = 4 + intensity * 3;
    const f1 = Math.random() * 0.03 + 0.02;
    const f2 = Math.random() * 0.03 + 0.02;
    const p1 = Math.random() * 10;
    const p2 = Math.random() * 10;
    img.scan(0, 0, w, h, function (x, y, idx) {
      const cx = (x - w / 2) / (w / 2);
      const cy = (y - h / 2) / (h / 2);
      const r = Math.sqrt(cx * cx + cy * cy);
      const swirl = (1 - Math.min(1, r)) * intensity * 0.25;
      const a = Math.atan2(cy, cx) + swirl;
      let sx = (Math.cos(a) * r * (w / 2)) + w / 2 + Math.sin(y * f1 + p1) * amp;
      let sy = (Math.sin(a) * r * (h / 2)) + h / 2 + Math.cos(x * f2 + p2) * amp;
      sx = Math.max(0, Math.min(w - 1, Math.round(sx)));
      sy = Math.max(0, Math.min(h - 1, Math.round(sy)));
      const s = (sy * w + sx) * 4;
      this.bitmap.data[idx] = src[s]; this.bitmap.data[idx + 1] = src[s + 1]; this.bitmap.data[idx + 2] = src[s + 2]; this.bitmap.data[idx + 3] = src[s + 3];
    });
    const sw = Math.max(32, Math.round(w * 0.55));
    img.resize({ w: sw, h: Math.max(32, Math.round(h * 0.7)) }).resize({ w, h });
  },
};

/**
 * Probeert eerst de gratis Nekobot-API (deepfry/magik), valt anders terug op de lokale versie.
 * Nekobot draait achter Cloudflare en blokkeert soms datacenter-IP's; dan merk je er niets van.
 */
async function viaApi(url, effect, intensity = 5) {
  const types = { deepfry: 'deepfry', magik: 'magik' };
  if (!types[effect]) return null;
  try {
    const q = new URLSearchParams({ type: types[effect], image: url, ...(effect === 'magik' ? { intensity: String(intensity) } : {}) });
    const res = await http.request(`https://nekobot.xyz/api/imagegen?${q}`, { timeout: 15000 });
    if (!res?.success || !/^https:\/\//.test(res.message)) return null;
    const buffer = await http.buffer(res.message, MAX_INPUT, 15000);
    const ext = /\.(png|jpe?g|gif)(\?|$)/i.exec(res.message)?.[1]?.replace('jpeg', 'jpg') || 'png';
    return { buffer, ext, api: true };
  } catch {
    return null;
  }
}

async function apply(source, effect, { intensity = 5, preferApi = false } = {}) {
  const fn = EFFECTS[effect];
  if (!fn) throw new Error('UNKNOWN_EFFECT');
  if (preferApi && typeof source === 'string') {
    const r = await viaApi(source, effect, intensity);
    if (r) return r;
  }
  const input = Buffer.isBuffer(source) ? source : await http.buffer(source, MAX_INPUT);
  const img = await Jimp.read(input);
  if (img.width > MAX_SIDE || img.height > MAX_SIDE) img.scaleToFit({ w: MAX_SIDE, h: MAX_SIDE });
  const opts = fn(img, intensity) || {};
  if (opts.quality) return { buffer: await img.getBuffer('image/jpeg', { quality: opts.quality }), ext: 'jpg' };
  return { buffer: await img.getBuffer('image/png'), ext: 'png' };
}

module.exports = { apply, EFFECTS: Object.keys(EFFECTS) };
