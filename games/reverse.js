// Reverse Brain: "do the opposite". A direction is shown (arrow, or a word on medium/hard); the child presses the
// OPPOSITE direction. On hard the card colour switches the rule: BLUE card = opposite, GREEN card = same direction.
// This trains inhibition (stop the automatic answer) and, on hard, rule switching. Pure logic, shared with the tests.
export const DIRS4 = ['up', 'down', 'left', 'right'];
export const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
export const DIR_WORDS = { up: { ar: 'فوق', en: 'UP' }, down: { ar: 'تحت', en: 'DOWN' }, left: { ar: 'يسار', en: 'LEFT' }, right: { ar: 'يمين', en: 'RIGHT' } };
export const ARROWS = { up: '▲', down: '▼', left: '◀', right: '▶' };
export const REVERSE_CONFIG = {
  easy:   { rounds: 8,  pass: 6, timer: 0,   words: false, switchRule: false },
  medium: { rounds: 10, pass: 8, timer: 4,   words: true,  switchRule: false },
  hard:   { rounds: 12, pass: 9, timer: 3.5, words: true,  switchRule: true },
};
export function makeRounds(level, rnd = Math.random) {
  const c = REVERSE_CONFIG[level]; const out = []; let prev = null;
  for (let i = 0; i < c.rounds; i++) {
    let dir; do { dir = DIRS4[Math.floor(rnd() * 4)]; } while (dir === prev); prev = dir;
    const show = c.words && rnd() < 0.5 ? 'word' : 'arrow';
    const rule = c.switchRule && i >= 2 && rnd() < 0.35 ? 'same' : 'opposite';   // first two rounds always "opposite"
    out.push({ dir, show, rule, answer: rule === 'same' ? dir : OPPOSITE[dir] });
  }
  return out;
}
export const isCorrect = (r, picked) => picked === r.answer;
export const passes = (level, correct) => correct >= REVERSE_CONFIG[level].pass;
