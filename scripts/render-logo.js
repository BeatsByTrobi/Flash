// Gebruik: node scripts/render-logo.js '#E0A800' assets/logo.png
// Rendert het logo (SVG) naar een scherpe 512x512 PNG met Chromium.
const { chromium } = require('playwright');
const BG = process.argv[2], OUT = process.argv[3];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${BG}"/>
  <path d="M292 56 L132 292 L244 292 L214 456 L380 212 L268 212 Z"
        fill="#ffffff" stroke="#ffffff" stroke-width="22" stroke-linejoin="round"/>
</svg>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
  await p.setContent(`<html><body style="margin:0">${svg}</body></html>`);
  await p.locator('svg').screenshot({ path: OUT, omitBackground: false });
  await b.close();
})();
