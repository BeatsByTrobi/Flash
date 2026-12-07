'use strict';
// Landcodes (ISO 3166-1 alpha-2) voor Guess the Flag. Afbeeldingen komen van flagcdn.com,
// landnamen worden lokaal via Intl.DisplayNames vertaald (geen API nodig).
const CODES = 'ad ae af ag al am ao ar at au az ba bb bd be bf bg bh bi bj bn bo br bs bt bw by bz ca cd cf cg ch ci cl cm cn co cr cu cv cy cz de dj dk dm do dz ec ee eg er es et fi fj fm fr ga gb gd ge gh gm gn gq gr gt gw gy hn hr ht hu id ie il in iq ir is it jm jo jp ke kg kh ki km kn kp kr kw kz la lb lc li lk lr ls lt lu lv ly ma mc md me mg mh mk ml mm mn mr mt mu mv mw mx my mz na ne ng ni nl no np nr nz om pa pe pg ph pk pl pt pw py qa ro rs ru rw sa sb sc sd se sg si sk sl sm sn so sr ss st sv sy sz td tg th tj tl tm tn to tr tt tv tw tz ua ug us uy uz va vc ve vn vu ws ye za zm zw'.split(' ');

const nameCache = new Map();
function names(lang) {
  if (!nameCache.has(lang)) {
    let dn;
    try { dn = new Intl.DisplayNames([lang], { type: 'region' }); } catch { dn = new Intl.DisplayNames(['en'], { type: 'region' }); }
    nameCache.set(lang, dn);
  }
  return nameCache.get(lang);
}

const name = (code, lang) => names(lang).of(code.toUpperCase()) || code.toUpperCase();
const image = (code) => `https://flagcdn.com/w640/${code}.png`;
const random = () => CODES[Math.floor(Math.random() * CODES.length)];

/** Alle geldige antwoorden: naam in de servertaal en in het Engels, genormaliseerd. */
function answers(code, lang) {
  const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  return [...new Set([name(code, lang), name(code, 'en')].map(norm))];
}

module.exports = { CODES, name, image, random, answers };
