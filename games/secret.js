import { shuffle } from './rng.js';
// Secret Agent puzzles. Logical order = reading order (index 0 is the first letter read).
export const ALPHA = {
  en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
  ar: ['ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'],
};
const SHAPES_EN = { S: 'circle', T: 'triangle', A: 'square', R: 'star', U: 'heart', N: 'diamond', E: 'moon', O: 'cloud' };
const SYMS_EN = { H: 'rocket', E: 'key', R: 'eye', O: 'bulb', M: 'flag', N: 'lock', A: 'robot', S: 'magnifier' };
const SHAPES_AR = { 'ن': 'triangle', 'ج': 'heart', 'م': 'circle', 'ش': 'diamond', 'س': 'square', 'ب': 'moon', 'ر': 'cloud', 'ل': 'star' };
const SYMS_AR = { 'ب': 'lock', 'ط': 'rocket', 'ل': 'key', 'ق': 'eye', 'م': 'bulb', 'ر': 'flag', 'ن': 'robot', 'س': 'magnifier' };
export const PUZZLES = {
  easy: [
    { id: 'EN-S1', lang: 'en', method: 'shapes', key: SHAPES_EN, answer: 'STAR' },
    { id: 'EN-S2', lang: 'en', method: 'shapes', key: SHAPES_EN, answer: 'SUN' },
    { id: 'AR-S1', lang: 'ar', method: 'shapes', key: SHAPES_AR, answer: 'نجم' },
    { id: 'AR-S2', lang: 'ar', method: 'shapes', key: SHAPES_AR, answer: 'شمس' },
  ],
  medium: [
    { id: 'EN-Y1', lang: 'en', method: 'symbols', key: SYMS_EN, answer: 'HERO' },
    { id: 'EN-N1', lang: 'en', method: 'numbers', answer: 'TEAM' },
    { id: 'AR-Y1', lang: 'ar', method: 'symbols', key: SYMS_AR, answer: 'بطل' },
    { id: 'AR-N1', lang: 'ar', method: 'numbers', answer: 'سلام' },
  ],
  hard: [
    { id: 'EN-L1', lang: 'en', method: 'shift', answer: 'DREAM' },
    { id: 'EN-N2', lang: 'en', method: 'numbers', answer: 'PEACE' },
    { id: 'AR-L1', lang: 'ar', method: 'shift', answer: 'حلم' },
    { id: 'AR-N2', lang: 'ar', method: 'numbers', answer: 'فريق' },
  ],
};
// Encode the answer into one clue per letter, in logical (reading) order.
export function encode(p) {
  const A = ALPHA[p.lang];
  return p.answer.split('').map((ch) => {
    if (p.method === 'shapes' || p.method === 'symbols') return { type: 'icon', value: p.key[ch] };
    const idx = A.indexOf(ch);
    if (p.method === 'numbers') return { type: 'num', value: idx + 1 };
    if (p.method === 'shift') return { type: 'letter', value: A[(idx + 1) % A.length] };
    throw new Error('bad method');
  });
}
export function reference(p) {
  if (p.method === 'shapes' || p.method === 'symbols') return Object.entries(p.key).map(([letter, icon]) => ({ icon, letter }));
  return null;
}
// Independent decoder (inverse of encode) used by tests.
export function decode(p, clues) {
  const A = ALPHA[p.lang];
  return clues.map((c) => {
    if (c.type === 'icon') return Object.entries(p.key).find(([, v]) => v === c.value)[0];
    if (c.type === 'num') return A[c.value - 1];
    return A[(A.indexOf(c.value) - 1 + A.length) % A.length];
  }).join('');
}
export function pickPuzzle(level, lang, rnd = Math.random) {
  return shuffle(PUZZLES[level].filter((p) => p.lang === lang), rnd)[0];
}
export function hintFor(p, entered) {
  for (let i = 0; i < p.answer.length; i++) if (entered[i] !== p.answer[i]) return { index: i, letter: p.answer[i] };
  return null;
}
