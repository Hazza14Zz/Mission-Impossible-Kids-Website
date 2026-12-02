import { MISSIONS } from './missions.js';
// Wheel geometry: segment i occupies [i*step, (i+1)*step) degrees clockwise from the top.
// The pointer sits at the top (0 degrees). Rotating the wheel by +R degrees clockwise moves segment
// angles to (a + R); the segment under the pointer is the one with (a + R) mod 360 covering 0.
export const STEP = 360 / MISSIONS.length;
export const segmentAtPointer = (rotation) => {
  const a = (((-rotation) % 360) + 360) % 360;
  return Math.floor(a / STEP) % MISSIONS.length;
};
// Final rotation (>= current + spins*360) that lands the pointer inside segment `idx`, off the borders.
export function finalRotation(current, idx, spins = 5, jitter = 0.5) {
  const target = idx * STEP + STEP / 2 + (jitter - 0.5) * STEP * 0.6; // stay in the middle 60%
  let r = current - (current % 360) + spins * 360 - target;
  while (r < current + spins * 360 - 0.001) r += 360;
  return r;
}
// Eligible missions for a spin.
export function eligible({ disabled = [], completed = [], teammate = false, volunteerJoin = false, skipCompleted = true }) {
  return MISSIONS.filter((m) => {
    if (disabled.includes(m.id)) return false;
    if (skipCompleted && completed.includes(m.id)) return false;
    if (m.team && !(teammate || volunteerJoin)) return false;
    return true;
  });
}
export function chooseMission(opts, rnd = Math.random) {
  let list = eligible(opts);
  if (!list.length) list = eligible({ ...opts, skipCompleted: false }); // everything done: allow repeats
  if (!list.length) return null;
  return list[Math.floor(rnd() * list.length)];
}
