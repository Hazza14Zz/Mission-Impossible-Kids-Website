// Program the Robot. Grid: x to the right, y downward. Headings N,E,S,W. Commands F, L, R.
export const HEAD = ['N', 'E', 'S', 'W'];
export const VEC = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

export const LEVELS = [
  { id: 'E1', tier: 'easy',   size: 4, start: [0, 3], facing: 'N', goal: [0, 0], obstacles: [] },
  { id: 'E2', tier: 'easy',   size: 4, start: [0, 3], facing: 'N', goal: [2, 1], obstacles: [[1, 1]] },
  { id: 'M1', tier: 'medium', size: 5, start: [1, 4], facing: 'N', goal: [2, 2], obstacles: [] },
  { id: 'M2', tier: 'medium', size: 5, start: [0, 4], facing: 'E', goal: [3, 2], obstacles: [[1, 4], [1, 3], [2, 1]] },
  { id: 'H1', tier: 'hard',   size: 5, start: [2, 4], facing: 'N', goal: [2, 0], obstacles: [[2, 2], [3, 1], [1, 0]] },
  { id: 'H2', tier: 'hard',   size: 6, start: [0, 5], facing: 'E', goal: [5, 0], obstacles: [[1, 5], [2, 3], [3, 2], [4, 4], [1, 1], [4, 1]] },
];

export function simulate(level, prog) {
  let [x, y] = level.start, h = HEAD.indexOf(level.facing);
  const trace = [{ x, y, h, cmd: null, bump: false }];
  for (const c of prog) {
    let bump = false;
    if (c === 'L') h = (h + 3) % 4;
    else if (c === 'R') h = (h + 1) % 4;
    else if (c === 'F') {
      const [dx, dy] = VEC[HEAD[h]];
      const nx = x + dx, ny = y + dy;
      const blocked = nx < 0 || ny < 0 || nx >= level.size || ny >= level.size ||
        level.obstacles.some(([ox, oy]) => ox === nx && oy === ny);
      if (blocked) bump = true; else { x = nx; y = ny; }
    }
    trace.push({ x, y, h, cmd: c, bump });
    if (bump) return { trace, reached: false, bumped: true };
    if (x === level.goal[0] && y === level.goal[1]) return { trace, reached: true, bumped: false };
  }
  return { trace, reached: x === level.goal[0] && y === level.goal[1], bumped: false };
}

// Shortest official solution by BFS over (x, y, heading); returns null if unsolvable.
export function bfsSolve(level, maxLen = 40) {
  const key = (x, y, h) => `${x},${y},${h}`;
  const s0 = { x: level.start[0], y: level.start[1], h: HEAD.indexOf(level.facing), p: [] };
  const seen = new Set([key(s0.x, s0.y, s0.h)]);
  const q = [s0];
  while (q.length) {
    const s = q.shift();
    if (s.x === level.goal[0] && s.y === level.goal[1]) return s.p;
    if (s.p.length >= maxLen) continue;
    for (const c of ['F', 'L', 'R']) {
      const r = simulate(level, [...s.p, c]);
      if (r.bumped) continue;
      const t = r.trace[r.trace.length - 1];
      const k = key(t.x, t.y, t.h);
      if (seen.has(k)) continue;
      seen.add(k); q.push({ x: t.x, y: t.y, h: t.h, p: [...s.p, c] });
    }
  }
  return null;
}
// Official solutions: hand-written first, BFS fills the rest. Tests re-verify all of them.
const HAND = {
  E1: ['F', 'F', 'F'],
  M1: ['F', 'F', 'R', 'F'],
  M2: ['L', 'F', 'F', 'R', 'F', 'F', 'F'],
  H1: ['F', 'L', 'F', 'R', 'F', 'F', 'R', 'F', 'L', 'F'],
};
for (const l of LEVELS) l.solution = HAND[l.id] || bfsSolve(l);

export const ROBOT_CONFIG = {
  easy: { ids: ['E1', 'E2'] }, medium: { ids: ['M1', 'M2'] }, hard: { ids: ['H1', 'H2'] },
  maxFailedRuns: 6,
};
export const levelsFor = (tier) => ROBOT_CONFIG[tier].ids.map((id) => LEVELS.find((l) => l.id === id));
export function hintNext(level, prog) {
  let i = 0;
  while (i < prog.length && i < level.solution.length && prog[i] === level.solution[i]) i++;
  return { keep: i, next: level.solution[i] || null };
}
