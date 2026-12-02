import { shuffle } from './rng.js';
export const SOUND_ITEMS = ['keys', 'paper', 'cup', 'pencil', 'zipper', 'book'];
export const SOUND_NAMES = {
  keys: { ar: 'مفاتيح', en: 'keys' }, paper: { ar: 'ورقة', en: 'paper' }, cup: { ar: 'كوب', en: 'cup' },
  pencil: { ar: 'قلم', en: 'pencil' }, zipper: { ar: 'سحّاب', en: 'zipper' }, book: { ar: 'كتاب', en: 'book' },
};
export const SOUND_ACTION = {
  keys: { ar: 'خشخش المفاتيح', en: 'Shake the keys' }, paper: { ar: 'جعّد الورقة', en: 'Crumple the paper' },
  cup: { ar: 'انقر على الكوب', en: 'Tap the cup' }, pencil: { ar: 'اطرق بالقلم على الطاولة', en: 'Tap the pencil on the table' },
  zipper: { ar: 'افتح السحّاب', en: 'Open the zipper' }, book: { ar: 'قلّب صفحات الكتاب', en: 'Turn the book pages' },
};
export const SOUND_CONFIG = { easy: { rounds: 3, pass: 2 }, medium: { rounds: 4, pass: 3 }, hard: { rounds: 5, pass: 4 } };
// Each round: the target is chosen without immediate repeats; four illustrated options always include it.
export function makeSoundRounds(level, rnd = Math.random) {
  const n = SOUND_CONFIG[level].rounds;
  const order = [];
  while (order.length < n) for (const s of shuffle(SOUND_ITEMS, rnd)) if (order.length < n && order[order.length - 1] !== s) order.push(s);
  return order.map((target) => ({
    target,
    options: shuffle([target, ...shuffle(SOUND_ITEMS.filter((s) => s !== target), rnd).slice(0, 3)], rnd),
  }));
}
