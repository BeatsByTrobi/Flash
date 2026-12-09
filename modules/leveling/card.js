'use strict';
// Rank-kaart in de huisstijl (geel #FFC400 op donker), getekend met @napi-rs/canvas.
// Fonts staan in assets/fonts (Poppins, SIL Open Font License).
const path = require('node:path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const http = require('../core/http');
const config = require('../core/config');

const FONT_DIR = path.join(__dirname, '..', '..', 'assets', 'fonts');
let fontsLoaded = false;
function fonts() {
  if (fontsLoaded) return;
  GlobalFonts.registerFromPath(path.join(FONT_DIR, 'Poppins_400Regular.ttf'), 'Poppins');
  GlobalFonts.registerFromPath(path.join(FONT_DIR, 'Poppins_600SemiBold.ttf'), 'Poppins SemiBold');
  GlobalFonts.registerFromPath(path.join(FONT_DIR, 'Poppins_800ExtraBold.ttf'), 'Poppins ExtraBold');
  fontsLoaded = true;
}

const W = 1000;
const H = 300;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Bliksemschicht (zelfde vorm als het logo) als watermerk. */
function bolt(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x + 0.58 * s, y);
  ctx.lineTo(x + 0.12 * s, y + 0.58 * s);
  ctx.lineTo(x + 0.45 * s, y + 0.58 * s);
  ctx.lineTo(x + 0.36 * s, y + s);
  ctx.lineTo(x + 0.88 * s, y + 0.38 * s);
  ctx.lineTo(x + 0.54 * s, y + 0.38 * s);
  ctx.closePath();
}

const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : n.toLocaleString('en-US'));

function fitText(ctx, text, max, font, start) {
  let size = start;
  do { ctx.font = `${size}px "${font}"`; size -= 2; } while (ctx.measureText(text).width > max && size > 18);
  let out = text;
  while (ctx.measureText(out).width > max && out.length > 3) out = `${out.slice(0, -2)}…`;
  return out;
}

/**
 * @param {object} o
 * @param {string} o.username
 * @param {string} o.avatarUrl
 * @param {number} o.level
 * @param {number} o.rank
 * @param {number} o.current XP binnen dit level
 * @param {number} o.needed XP nodig voor het volgende level
 * @param {number} o.total totale XP
 * @param {string} [o.color] accentkleur (#hex)
 * @param {{rank:string, level:string, xp:string}} o.labels
 */
async function render(o) {
  fonts();
  const accent = o.color || config.embedColor || '#FFC400';
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Achtergrond: donkere kaart met een zachte gele gloed links.
  roundRect(ctx, 0, 0, W, H, 32);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#16171b';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(150, 150, 10, 150, 150, 420);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, `${accent}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = accent;
  bolt(ctx, W - 300, -40, 380);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Gele rand links.
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 10, H);
  ctx.restore();

  // Avatar met gele ring.
  const ax = 150; const ay = H / 2; const ar = 92;
  ctx.beginPath();
  ctx.arc(ax, ay, ar + 8, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ax, ay, ar + 3, 0, Math.PI * 2);
  ctx.fillStyle = '#16171b';
  ctx.fill();
  try {
    const buf = await http.buffer(o.avatarUrl, 4 * 1024 * 1024, 8000);
    const img = await loadImage(buf);
    ctx.save();
    ctx.beginPath();
    ctx.arc(ax, ay, ar, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, ax - ar, ay - ar, ar * 2, ar * 2);
    ctx.restore();
  } catch {
    ctx.beginPath();
    ctx.arc(ax, ay, ar, 0, Math.PI * 2);
    ctx.fillStyle = '#2b2d31';
    ctx.fill();
  }

  // Rank en level rechtsboven.
  const right = W - 50;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.font = '64px "Poppins ExtraBold"';
  ctx.fillStyle = accent;
  const lvl = String(o.level);
  ctx.fillText(lvl, right, 100);
  let x = right - ctx.measureText(lvl).width - 10;
  ctx.font = '24px "Poppins SemiBold"';
  ctx.fillStyle = '#b5bac1';
  ctx.fillText(o.labels.level.toUpperCase(), x, 100);
  x -= ctx.measureText(o.labels.level.toUpperCase()).width + 30;
  ctx.font = '64px "Poppins ExtraBold"';
  ctx.fillStyle = '#ffffff';
  const rk = `#${o.rank}`;
  ctx.fillText(rk, x, 100);
  x -= ctx.measureText(rk).width + 10;
  ctx.font = '24px "Poppins SemiBold"';
  ctx.fillStyle = '#b5bac1';
  ctx.fillText(o.labels.rank.toUpperCase(), x, 100);
  const statsLeft = x - ctx.measureText(o.labels.rank.toUpperCase()).width;

  // Naam.
  ctx.textAlign = 'left';
  const nameX = 290;
  const name = fitText(ctx, o.username, Math.max(200, statsLeft - nameX - 30), 'Poppins SemiBold', 44);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name, nameX, 175);

  // XP-tekst.
  ctx.textAlign = 'right';
  ctx.font = '26px "Poppins SemiBold"';
  ctx.fillStyle = '#ffffff';
  const xpText = `${compact(o.current)}`;
  const rest = ` / ${compact(o.needed)} ${o.labels.xp}`;
  ctx.fillStyle = '#b5bac1';
  ctx.fillText(rest, right, 175);
  ctx.fillStyle = accent;
  ctx.fillText(xpText, right - ctx.measureText(rest).width, 175);

  // Voortgangsbalk.
  const bx = nameX; const by = 200; const bw = right - nameX; const bh = 36;
  roundRect(ctx, bx, by, bw, bh, bh / 2);
  ctx.fillStyle = '#2b2d31';
  ctx.fill();
  const pct = Math.max(0, Math.min(1, o.needed ? o.current / o.needed : 0));
  if (pct > 0) {
    const fw = Math.max(bh, bw * pct);
    roundRect(ctx, bx, by, fw, bh, bh / 2);
    const grad = ctx.createLinearGradient(bx, 0, bx + fw, 0);
    grad.addColorStop(0, accent);
    grad.addColorStop(1, '#FFD84D');
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // Totaal onderaan.
  ctx.textAlign = 'left';
  ctx.font = '20px "Poppins"';
  ctx.fillStyle = '#80848e';
  ctx.fillText(`${compact(o.total)} ${o.labels.xp} ${o.labels.total || 'total'}${o.extra ? `  ·  ${o.extra}` : ''}`, nameX, 270);

  return canvas.encode('png');
}

module.exports = { render };
