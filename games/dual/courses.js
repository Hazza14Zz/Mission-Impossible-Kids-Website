// Predefined Dual Control courses. Hand-authored sequences, no random generation, so each one
// can be verified once by tests/unit/dual.test.js (bot solvability + fairness rules).
import { W } from './logic.js';

const bar = (x, y, w, h = 1.4) => ({ t: 'bar', x, y, w, h });
// A wall across the lane with one opening (gap centre c, width g).
const wall = (y, c, g) => [bar(0, y, c - g / 2), bar(c + g / 2, y, W - (c + g / 2))];
const mover = (y, x0, x1, w, period, phase = 0) => ({ t: 'mover', x0, x1, w, y, h: 1.4, period, phase });
const gate = (y, period, on, phase = 0) => ({ t: 'gate', y, h: 1.2, period, on, phase });
const boost = (y, x = 3.5, w = 3) => ({ t: 'boost', x, y, w, h: 2.2 });

function easy() {
  const o = [];
  const gaps = [5, 2.8, 7.2, 4.2, 6.6];
  gaps.forEach((c, i) => o.push(...wall(30 + i * 16, c, 5.5)));
  o.push(bar(3.7, 110, 2.6));                       // centre post: go around either side
  o.push(mover(126, 2.8, 7.2, 2, 5.5));             // slow sweeper
  o.push(...wall(142, 5, 6));
  return { level: 'easy', length: 165, timeLimit: 30, obstacles: o, chaser: false };
}

function medium() {
  const o = [];
  let y = 30; const S = 17;
  const seq = [
    () => wall(y, 5, 4.6), () => wall(y, 2.8, 4.2), () => mover(y, 3, 7, 2.2, 3.8),
    () => gate(y, 3.4, 0.28), () => wall(y, 7.2, 4.2), () => boost(y), () => gate(y, 3.4, 0.28, 0.4),
    () => mover(y, 2.5, 7.5, 2.2, 3.4, 0.25), () => wall(y, 3, 4.2), () => wall(y, 7, 4.2),
    () => gate(y, 3.2, 0.3, 0.2), () => mover(y, 2.5, 7.5, 2.2, 3.2), () => wall(y, 5, 4.4),
    () => boost(y, 5, 3), () => wall(y, 2.6, 4.2), () => wall(y, 7.4, 4.2), () => mover(y, 3, 7, 2.2, 3, 0.5),
  ];
  for (const f of seq) { const r = f(); Array.isArray(r) ? o.push(...r) : o.push(r); y += S; }
  return { level: 'medium', length: y + 14, timeLimit: 45, obstacles: o, chaser: false };
}

function hard() {
  const o = [];
  let y = 34; const S = 19;
  const seq = [
    () => wall(y, 5, 4), () => wall(y, 2.6, 3.8), () => wall(y, 7.4, 3.8), () => mover(y, 3, 7, 2.2, 3.2),
    () => gate(y, 3, 0.32), () => boost(y), () => wall(y, 3, 3.8), () => gate(y, 3, 0.34, 0.3),
    () => mover(y, 2.5, 7.5, 2.2, 2.8, 0.2), () => wall(y, 7, 3.8), () => wall(y, 3, 3.8), () => wall(y, 6.6, 3.8),
    () => gate(y, 2.8, 0.34, 0.6), () => mover(y, 2.5, 7.5, 2.2, 2.6), () => boost(y, 5, 3), () => wall(y, 2.8, 3.8),
    () => wall(y, 7.2, 3.8), () => gate(y, 2.8, 0.34), () => mover(y, 2.5, 7.5, 2.2, 2.6, 0.5), () => wall(y, 5, 3.8),
    () => wall(y, 2.6, 3.8), () => wall(y, 7.4, 3.8), () => gate(y, 2.6, 0.36, 0.1), () => mover(y, 3, 7, 2.2, 2.4, 0.3),
  ];
  for (const f of seq) { const r = f(); Array.isArray(r) ? o.push(...r) : o.push(r); y += S; }
  return { level: 'hard', length: y + 14, timeLimit: 60, obstacles: o, chaser: true };
}

export const COURSES = { easy: easy(), medium: medium(), hard: hard() };
export const courseFor = (level) => COURSES[level];

// Rules every course must satisfy (checked by tests): smallest opening, spacing, finish after last obstacle.
export function fairnessReport(course) {
  const walls = course.obstacles.filter((o) => o.t === 'bar');
  const ys = [...new Set(course.obstacles.filter((o) => o.t !== 'boost').map((o) => o.y))].sort((a, b) => a - b);
  let minSpacing = Infinity;
  for (let i = 1; i < ys.length; i++) minSpacing = Math.min(minSpacing, ys[i] - ys[i - 1]);
  // opening of each wall row
  const rows = new Map();
  for (const b of walls) (rows.get(b.y) || rows.set(b.y, []).get(b.y)).push(b);
  let minGap = Infinity;
  for (const [, bs] of rows) {
    const sorted = bs.slice().sort((a, b) => a.x - b.x);
    let cursor = 0;
    for (const b of sorted) { minGap = Math.min(minGap, b.x - cursor > 0.01 ? b.x - cursor : Infinity); cursor = Math.max(cursor, b.x + b.w); }
    if (W - cursor > 0.01) minGap = Math.min(minGap, W - cursor);
  }
  const gates = course.obstacles.filter((o) => o.t === 'gate');
  const minOffWindow = gates.length ? Math.min(...gates.map((g) => g.period * (1 - g.on))) : Infinity;
  const first = ys[0], last = ys[ys.length - 1];
  return { minSpacing, minGap, minOffWindow, firstObstacleY: first, lastObstacleY: last };
}
