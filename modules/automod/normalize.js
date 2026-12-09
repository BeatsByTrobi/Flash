'use strict';
// Normalisatie voor het woordenfilter. Vangt varianten zoals:
//  - hoofdletters/accenten:  "KÚT" -> "kut"
//  - leetspeak:              "k@t", "5ch3ld" -> "kat", "scheld"
//  - tussenliggende tekens:  "k.u.t", "k u t", "k_u_t"
//  - herhaalde letters:      "kuuuuut" -> "kut"
//  - homoglyphs (Cyrillisch): "кut" -> "kut"

const LEET = {
  '@': 'a', '4': 'a', '^': 'a', 'α': 'a', 'а': 'a',
  '8': 'b', 'ß': 'b', 'в': 'b',
  '(': 'c', '<': 'c', '¢': 'c', 'с': 'c',
  '3': 'e', '€': 'e', 'є': 'e', 'е': 'e',
  '6': 'g', '9': 'g',
  '#': 'h', 'н': 'h',
  '1': 'i', '!': 'i', '|': 'i', 'í': 'i', 'і': 'i',
  'к': 'k',
  '£': 'l',
  'м': 'm',
  'п': 'n', 'ñ': 'n',
  '0': 'o', 'ø': 'o', 'о': 'o', 'θ': 'o',
  'р': 'p',
  '5': 's', '$': 's', '§': 's', 'ѕ': 's',
  '7': 't', '+': 't', 'т': 't',
  'μ': 'u', 'ц': 'u', 'υ': 'u',
  'ν': 'v',
  'ш': 'w', 'ω': 'w',
  'х': 'x', '×': 'x',
  'у': 'y', '¥': 'y',
  '2': 'z',
};

/** Basisnormalisatie: lowercase, accenten weg, leetspeak vertalen. Spaties blijven bestaan. */
function base(text) {
  let s = String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  // Discord-markdown en zero-width tekens verwijderen
  s = s.replace(/[​-‏⁠﻿]/g, '');
  let out = '';
  for (const ch of s) out += LEET[ch] ?? ch;
  return out;
}

/** Laat alleen letters over en vouwt herhaalde letters samen. */
function squash(text) {
  return text.replace(/[^\p{L}]/gu, '').replace(/(\p{L})\1+/gu, '$1');
}

/** Normaliseert een filterwoord op dezelfde manier. */
function normalizeWord(word) {
  return squash(base(word));
}

/**
 * Zoekt een verboden woord in de tekst. Retourneert het gevonden woord of null.
 * Strategie (bewust zonder "zit ergens in een ander woord", dat gaf valse meldingen
 * zoals "ass" in "class"):
 *  1. een woord (genormaliseerd) is gelijk aan het filterwoord
 *  2. een woord begint of eindigt met het filterwoord (alleen bij filterwoorden van ≥ 4 letters)
 *  3. losse letters achter elkaar samengevoegd ("k u t", "k.u.t")
 *  4. bijna gelijk (Levenshtein ≤ 1 bij woorden van ≥ 5 letters)
 * Begint een filterwoord met *, dan telt het overal in de tekst ("*kut" vangt ook "rotkut").
 */
function findBadWord(text, words, levenshtein) {
  if (!words?.length || !text) return null;
  const b = base(text);
  const tokens = b.split(/\s+/).map(squash).filter(Boolean);
  // Reeksen van losse letters samenvoegen: "k u t" -> "kut"
  const joined = [];
  let run = '';
  for (const tk of tokens) {
    if (tk.length === 1) run += tk;
    else { if (run.length > 1) joined.push(run); run = ''; }
  }
  if (run.length > 1) joined.push(run);
  const all = [...tokens, ...joined];
  const whole = squash(b);
  for (const raw of words) {
    const anywhere = raw.startsWith('*');
    const w = normalizeWord(raw.replace(/^\*/, ''));
    if (!w) continue;
    if (anywhere && whole.includes(w)) return raw;
    if (all.some((tk) => tk === w)) return raw;
    if (w.length >= 4 && all.some((tk) => tk.startsWith(w) || tk.endsWith(w))) return raw;
    if (w.length >= 5 && levenshtein && all.some((tk) => Math.abs(tk.length - w.length) <= 1 && levenshtein(tk, w) <= 1)) return raw;
  }
  return null;
}

module.exports = { base, squash, normalizeWord, findBadWord };
