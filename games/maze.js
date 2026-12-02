import { mulberry32, shuffle } from './rng.js';
// Reverse Brain maze. Cells carry walls N,E,S,W. Perfect maze (DFS) plus a few extra openings.
export const MAZE_CONFIG = {
  easy:     { cols: 7,  rows: 5, extra: 4, timeLimit: 0,  seeds: [11, 12, 13] },
  medium:   { cols: 11, rows: 7, extra: 3, timeLimit: 90, seeds: [21, 22, 23] },
  hard:     { cols: 15, rows: 9, extra: 1, timeLimit: 75, seeds: [31, 32, 33] },
  tutorial: { cols: 5,  rows: 3, extra: 3, timeLimit: 0,  seeds: [1] },
};
export const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const OPP = { N: 'S', E: 'W', S: 'N', W: 'E' };

export function buildMaze(cols, rows, seed, extra = 0) {
  const rnd = mulberry32(seed);
  const cells = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ N: true, E: true, S: true, W: true, seen: false })));
  const stack = [[0, 0]];
  cells[0][0].seen = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = shuffle(Object.keys(DIRS), rnd).filter((d) => {
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !cells[ny][nx].seen;
    });
    if (!opts.length) { stack.pop(); continue; }
    const d = opts[0], nx = x + DIRS[d][0], ny = y + DIRS[d][1];
    cells[y][x][d] = false; cells[ny][nx][OPP[d]] = false; cells[ny][nx].seen = true;
    stack.push([nx, ny]);
  }
  for (let i = 0; i < extra; i++) {
    const x = Math.floor(rnd() * (cols - 1)), y = Math.floor(rnd() * rows);
    cells[y][x].E = false; cells[y][x + 1].W = false;
  }
  return { cols, rows, cells, start: [0, 0], exit: [cols - 1, rows - 1] };
}
export function mazeFor(level, idx = 0) {
  const c = MAZE_CONFIG[level];
  return { ...buildMaze(c.cols, c.rows, c.seeds[idx % c.seeds.length], c.extra), level, timeLimit: c.timeLimit };
}
export function solveMaze(m) {
  const key = (x, y) => y * m.cols + x;
  const prev = new Map([[key(...m.start), null]]);
  const q = [m.start];
  while (q.length) {
    const [x, y] = q.shift();
    if (x === m.exit[0] && y === m.exit[1]) {
      const path = []; let k = key(x, y);
      while (k != null) { path.unshift([k % m.cols, Math.floor(k / m.cols)]); k = prev.get(k); }
      return path;
    }
    for (const d of Object.keys(DIRS)) {
      if (m.cells[y][x][d]) continue;
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= m.cols || ny >= m.rows || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), key(x, y)); q.push([nx, ny]);
    }
  }
  return null;
}
// Reversed horizontal controls: key pressed -> direction the agent actually moves.
export const REVERSE_MAP = { left: 'E', right: 'W', up: 'N', down: 'S' };
export function tryMove(m, pos, pressed) {
  const d = REVERSE_MAP[pressed];
  const [x, y] = pos;
  if (m.cells[y][x][d]) return { pos, blocked: true, dir: d };
  return { pos: [x + DIRS[d][0], y + DIRS[d][1]], blocked: false, dir: d };
}
