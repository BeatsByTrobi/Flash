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
 * Strategie:
 *  1. per token (gesplitst op witruimte), genormaliseerd: bevat het woord?
 *  2. hele bericht zonder spaties/tekens (vangt "k u t" en "k.u.t")
 *  3. tokens die bijna gelijk zijn (Levenshtein ≤ 1 bij woorden van ≥ 5 letters)
 */
function findBadWord(text, words, levenshtein) {
  if (!words?.length || !text) return null;
  const b = base(text);
  const tokens = b.split(/\s+/).map(squash).filter(Boolean);
  const whole = squash(b);
  for (const raw of words) {
    const w = normalizeWord(raw);
    if (!w) continue;
    if (tokens.some((tk) => tk.includes(w))) return raw;
    if (w.length >= 3 && whole.includes(w)) return raw;
    if (w.length >= 5 && levenshtein && tokens.some((tk) => Math.abs(tk.length - w.length) <= 1 && levenshtein(tk, w) <= 1)) return raw;
  }
  return null;
}

module.exports = { base, squash, normalizeWord, findBadWord };
