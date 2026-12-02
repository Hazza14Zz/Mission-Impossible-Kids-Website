// A receding-horizon planner used ONLY by tests to prove a course can be finished.
// It plays through the same step() function as the real game (the real game is the physics, not the bot).
import { newState, step, cloneState, DT } from './logic.js';
import { mulberry32 } from '../rng.js';

const FWD = [1, 1, 1, 0, -1];
const LAT = [-1, 0, 1];

function rollout(s0, course, seq, segLen, dtPlan) {
  const s = cloneState(s0);
  const n = Math.round(segLen / dtPlan);
  for (const [f, l] of seq) {
    for (let i = 0; i < n; i++) {
      step(s, course, { fwd: f, lat: l }, dtPlan);
      if (s.status !== 'running') return s;
    }
  }
  return s;
}

export function playCourse(course, { seed = 1, samples = 70, segments = 6, segLen = 0.3, decide = 0.1, dtPlan = 1 / 120, maxTime } = {}) {
  const rnd = mulberry32(seed);
  const s = newState(course);
  const trace = [];
  const limit = maxTime || course.timeLimit + 1;
  while (s.status === 'running' && s.t < limit) {
    let best = null, bestScore = -Infinity;
    for (let k = 0; k < samples; k++) {
      const seq = [];
      for (let i = 0; i < segments; i++) seq.push([FWD[Math.floor(rnd() * FWD.length)], LAT[Math.floor(rnd() * LAT.length)]]);
      if (k === 0) for (let i = 0; i < segments; i++) seq[i] = [1, 0];
      const r = rollout(s, course, seq, segLen, dtPlan);
      let score = r.maxY;
      if (r.status === 'lost') score = -1e6 + r.t;       // dying is always worse than surviving
      if (r.status === 'won') score = 1e6 - r.t;
      if (score > bestScore) { bestScore = score; best = seq[0]; }
    }
    const n = Math.round(decide / DT);
    for (let i = 0; i < n && s.status === 'running'; i++) step(s, course, { fwd: best[0], lat: best[1] }, DT);
    trace.push(best);
  }
  return { status: s.status, cause: s.cause, t: s.t, y: s.y, state: s, decisions: trace.length };
}
