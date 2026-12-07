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
};

async function apply(source, effect) {
  const fn = EFFECTS[effect];
  if (!fn) throw new Error('UNKNOWN_EFFECT');
  const input = Buffer.isBuffer(source) ? source : await http.buffer(source, MAX_INPUT);
  const img = await Jimp.read(input);
  if (img.width > MAX_SIDE || img.height > MAX_SIDE) img.scaleToFit({ w: MAX_SIDE, h: MAX_SIDE });
  const opts = fn(img) || {};
  if (opts.quality) return { buffer: await img.getBuffer('image/jpeg', { quality: opts.quality }), ext: 'jpg' };
  return { buffer: await img.getBuffer('image/png'), ext: 'png' };
}

module.exports = { apply, EFFECTS: Object.keys(EFFECTS) };
