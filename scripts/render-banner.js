// Gebruik: node scripts/render-banner.js assets/banner.png
// Rendert de profielbanner (17:6, Discord-formaat) met Chromium.
const { chromium } = require('playwright');
const OUT = process.argv[2];
const W = 1360, H = 480;
const bolt = (x, y, s, o) => `<path transform="translate(${x} ${y}) scale(${s})" d="M292 56 L132 292 L244 292 L214 456 L380 212 L268 212 Z" fill="#fff" fill-opacity="${o}" stroke="#fff" stroke-opacity="${o}" stroke-width="22" stroke-linejoin="round"/>`;
const html = `<html><head><style>
  body{margin:0}
  .b{width:${W}px;height:${H}px;position:relative;overflow:hidden;
     background:radial-gradient(circle at 70% 40%, #F2BC1B 0%, #E0A800 45%, #B88A00 100%);
     font-family:'DejaVu Sans','Liberation Sans',Arial,sans-serif;color:#fff}
  svg.bg{position:absolute;inset:0}
  .c{position:absolute;right:110px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:36px}
  .t h1{margin:0;font-size:132px;font-weight:800;letter-spacing:-3px;line-height:1}
  .t p{margin:14px 0 0;font-size:34px;font-weight:600;opacity:.92;letter-spacing:.5px}
  .t .d{display:inline-block;width:8px;height:8px;border-radius:50%;background:#fff;opacity:.7;margin:0 14px;vertical-align:middle}
</style></head><body><div class="b">
  <svg class="bg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${bolt(-60, -40, 1.25, 0.07)}${bolt(330, 250, 0.55, 0.06)}${bolt(560, -60, 0.45, 0.05)}${bolt(1180, 300, 0.5, 0.06)}
  </svg>
  <div class="c">
    <svg width="210" height="210" viewBox="0 0 512 512">${bolt(0, 0, 1, 1)}</svg>
    <div class="t"><h1>Flash</h1><p>Moderatie<span class="d"></span>Economie<span class="d"></span>Tickets<span class="d"></span>Muziek</p></div>
  </div>
</div></body></html>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await p.setContent(html);
  await p.locator('.b').screenshot({ path: OUT });
  await b.close();
})();
