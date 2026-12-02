import { shuffle } from './rng.js';
// Super Memory. Objects are drawn as SVG art (frontend/js/art.js) keyed by id.
export const MEMORY_POOL = ['ball', 'book', 'car', 'cup', 'apple', 'rocket', 'fish', 'key', 'cap', 'banana', 'umbrella', 'star'];
export const MEMORY_NAMES = {
  ball: { ar: 'كرة', en: 'ball' }, book: { ar: 'كتاب', en: 'book' }, car: { ar: 'سيارة', en: 'car' },
  cup: { ar: 'كوب', en: 'cup' }, apple: { ar: 'تفاحة', en: 'apple' }, rocket: { ar: 'صاروخ', en: 'rocket' },
  fish: { ar: 'سمكة', en: 'fish' }, key: { ar: 'مفتاح', en: 'key' }, cap: { ar: 'قبعة', en: 'cap' },
  banana: { ar: 'موزة', en: 'banana' }, umbrella: { ar: 'مظلة', en: 'umbrella' }, star: { ar: 'نجمة', en: 'star' },
};
// Initial balance values; the volunteer can override through settings (memory_seconds_*).
export const MEMORY_CONFIG = {
  easy:   { objects: 4, seconds: 10, rounds: 3, pass: 2 },
  medium: { objects: 6, seconds: 7,  rounds: 3, pass: 2 },
  hard:   { objects: 8, seconds: 5,  rounds: 3, pass: 2 },
};
export function makeRound(level, rnd = Math.random, overrides = {}) {
  const cfg = { ...MEMORY_CONFIG[level], ...overrides };
  const shown = shuffle(MEMORY_POOL, rnd).slice(0, cfg.objects);
  const missing = shown[Math.floor(rnd() * shown.length)];
  const remaining = shown.filter((o) => o !== missing);
  const others = MEMORY_POOL.filter((o) => !shown.includes(o));
  const options = shuffle([missing, ...shuffle(others, rnd).slice(0, 3)], rnd);
  return { shown, missing, remaining, options, seconds: cfg.seconds };
}
