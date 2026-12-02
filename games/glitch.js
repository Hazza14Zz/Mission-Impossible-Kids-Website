import { shuffle } from './rng.js';
// Each ink also has a distinct shape so colour is never the only cue.
export const INKS = {
  red:    { hex: '#DC2626', shape: 'triangle', ar: 'أحمر',   en: 'RED' },
  blue:   { hex: '#2563EB', shape: 'circle',   ar: 'أزرق',   en: 'BLUE' },
  green:  { hex: '#15803D', shape: 'square',   ar: 'أخضر',   en: 'GREEN' },
  purple: { hex: '#7C3AED', shape: 'star',     ar: 'بنفسجي', en: 'PURPLE' },
};
export const GLITCH_CONFIG = {
  easy:   { questions: 3, pass: 2, timer: 0 },
  medium: { questions: 5, pass: 4, timer: 0 },
  hard:   { questions: 8, pass: 6, timer: 6 },
};
const NAMES = Object.keys(INKS);
// word = colour name printed in a different ink; the correct answer is the INK.
export function makeQuestions(level, rnd = Math.random) {
  const pairs = [];
  for (const w of NAMES) for (const i of NAMES) if (w !== i) pairs.push([w, i]);
  return shuffle(pairs, rnd).slice(0, GLITCH_CONFIG[level].questions)
    .map(([word, ink]) => ({ word, ink, answer: ink, options: shuffle(NAMES, rnd) }));
}
export const inkHex = (name) => INKS[name].hex;
export const isCorrect = (q, picked) => picked === q.answer && inkHex(picked) === inkHex(q.ink);
export const passes = (level, correct) => correct >= GLITCH_CONFIG[level].pass;
