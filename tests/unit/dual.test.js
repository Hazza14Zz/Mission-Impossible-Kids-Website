import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, step, DT, PHYS, W, VEH, avoided, REVERSE_RANGE, gateOn } from '../../games/dual/logic.js';
import { COURSES, fairnessReport } from '../../games/dual/courses.js';
import { playCourse } from '../../games/dual/bot.js';
import { mapInputs, applyDeadzone, newlyPressed, snapshotPads } from '../../games/dual/inputmap.js';

const empty = (level = 'medium') => ({ level, length: 500, timeLimit: 999, obstacles: [], chaser: false });
const run = (s, c, inp, secs) => { for (let i = 0; i < secs / DT; i++) step(s, c, inp, DT); return s; };

test('player 1 axis (fwd) cannot move the car sideways; player 2 axis (lat) cannot move it forward', () => {
  const c = empty(); let s = newState(c);
  run(s, c, { fwd: 1, lat: 0 }, 2);
  assert.ok(s.y > 5); assert.equal(s.x, W / 2); assert.equal(s.vx, 0);
  s = newState(c);
  run(s, c, { fwd: 0, lat: 1 }, 0.5);
  assert.ok(s.x > W / 2 + 1); assert.equal(s.y, 0); assert.equal(s.vy, 0);
  s = newState(c);
  run(s, c, { fwd: 0, lat: -1 }, 0.5);
  assert.ok(s.x < W / 2 - 1); assert.equal(s.y, 0);
});
test('both axes work at the same time, lateral is responsive at low speed', () => {
  const c = empty(); const s = newState(c);
  run(s, c, { fwd: 1, lat: 1 }, 0.6);
  assert.ok(s.y > 1 && s.x > W / 2 + 1);
  const slow = newState(c); slow.vy = 0.3;
  run(slow, c, { fwd: 0, lat: 1 }, 0.15);
  assert.ok(slow.x - W / 2 > 0.4, 'lateral should react within 150 ms even when nearly stopped');
});
test('acceleration, braking, coasting, reverse and reverse limit', () => {
  const c = empty('hard'); const s = newState(c);
  run(s, c, { fwd: 1, lat: 0 }, 3);
  assert.ok(Math.abs(s.vy - PHYS.hard.vmax) < 1e-6, 'reaches top speed');
  const v0 = s.vy; run(s, c, { fwd: 0, lat: 0 }, 0.5);
  assert.ok(s.vy < v0 && s.vy > v0 - 2, 'coasting keeps most speed');
  run(s, c, { fwd: -1, lat: 0 }, 0.4);
  assert.ok(s.vy < v0 - 5, 'braking is strong');
  run(s, c, { fwd: -1, lat: 0 }, 3);
  assert.ok(s.vy < 0 && s.vy >= -PHYS.hard.revMax - 1e-9, 'then reverses, limited speed');
  run(s, c, { fwd: -1, lat: 0 }, 20);
  assert.ok(s.y >= s.maxY - REVERSE_RANGE - 1e-6, 'reverse range limited');
});
test('inputs are clamped (garbage cannot make the car teleport)', () => {
  const c = empty(); const s = newState(c);
  run(s, c, { fwd: 50, lat: NaN }, 1);
  assert.ok(s.vy <= PHYS.medium.vmax); assert.equal(s.x, W / 2);
});
test('side walls block but do not kill', () => {
  const c = empty(); const s = newState(c);
  run(s, c, { fwd: 0, lat: 1 }, 3);
  assert.equal(s.status, 'running'); assert.ok(Math.abs(s.x - (W - VEH.w / 2)) < 1e-9);
});
test('collision at maximum speed is detected, ends the attempt exactly once, no tunnelling', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    const c = { level, length: 500, timeLimit: 999, chaser: false, obstacles: [{ t: 'bar', x: 0, y: 60, w: W, h: 1.2 }] };
    const s = newState(c);
    let loseEvents = 0, prev = s.status;
    for (let i = 0; i < 30 / DT; i++) {
      step(s, c, { fwd: 1, lat: 0 }, DT);
      if (prev === 'running' && s.status === 'lost') loseEvents++;
      prev = s.status;
    }
    assert.equal(loseEvents, 1, level);
    assert.equal(s.cause, 'collision');
    assert.ok(s.y < 60 + 0.2 && s.y > 60 - VEH.h, `stopped at the barrier (${s.y})`);
    const y = s.y; step(s, c, { fwd: 1, lat: 0 }, DT);
    assert.equal(s.y, y, 'no movement after the attempt ended');
  }
});
test('thin barrier (0.4) is still hit at boosted top speed', () => {
  const c = { level: 'hard', length: 500, timeLimit: 999, chaser: false, obstacles: [{ t: 'boost', x: 0, y: 5, w: W, h: 2 }, { t: 'bar', x: 0, y: 70, w: W, h: 0.4 }] };
  const s = newState(c); run(s, c, { fwd: 1, lat: 0 }, 30);
  assert.equal(s.status, 'lost');
});
test('finish, timeout and chaser end the attempt correctly', () => {
  let c = { ...empty('easy'), length: 20 }; let s = newState(c);
  run(s, c, { fwd: 1, lat: 0 }, 6); assert.equal(s.status, 'won');
  c = { ...empty('easy'), timeLimit: 1 }; s = newState(c);
  run(s, c, { fwd: 0, lat: 0 }, 2); assert.equal(s.status, 'lost'); assert.equal(s.cause, 'timeout');
  c = { ...empty('hard'), chaser: true }; s = newState(c);
  run(s, c, { fwd: 0, lat: 0 }, 6); assert.equal(s.status, 'lost'); assert.equal(s.cause, 'caught');
});
test('gates are only dangerous while on, and follow their schedule', () => {
  const g = { t: 'gate', y: 10, h: 1.2, period: 3, on: 0.3, phase: 0 };
  const c = { level: 'easy', length: 100, timeLimit: 99, chaser: false, obstacles: [g] };
  assert.ok(gateOn(g, 0.5) && !gateOn(g, 1.5));
  const s = newState(c); s.y = 9; s.maxY = 9; s.t = 1.2;               // gate off in [0.9, 3)
  s.vy = 6; for (let i = 0; i < 0.5 / DT; i++) step(s, c, { fwd: 0.5, lat: 0 }, DT);
  assert.equal(s.status, 'running');
  const s2 = newState(c); s2.y = 9; s2.maxY = 9; s2.t = 0.1; s2.vy = 6; run(s2, c, { fwd: 0, lat: 0 }, 0.5);
  assert.equal(s2.status, 'lost');
});
test('booster raises speed once', () => {
  const c = { level: 'medium', length: 300, timeLimit: 99, chaser: false, obstacles: [{ t: 'boost', x: 3, y: 10, w: 4, h: 2 }] };
  const s = newState(c);
  for (let i = 0; i < 6 / DT && s.used.size === 0; i++) step(s, c, { fwd: 1, lat: 0 }, DT);
  assert.equal(s.used.size, 1);
  run(s, c, { fwd: 1, lat: 0 }, 0.3);
  assert.ok(s.vy > PHYS.medium.vmax, 'boosted above normal top speed');
  run(s, c, { fwd: 1, lat: 0 }, 3);
  assert.ok(s.vy <= PHYS.medium.vmax + 1e-9 && s.used.size === 1, 'boost ends, pad used once');
});
test('courses satisfy fairness rules (openings, spacing, off windows, lead-in)', () => {
  const lim = { easy: { gap: 3.5, sp: 14 }, medium: { gap: 4, sp: 15 }, hard: { gap: 3.6, sp: 17 } };
  for (const [level, c] of Object.entries(COURSES)) {
    const f = fairnessReport(c);
    assert.ok(f.minGap >= lim[level].gap, `${level} minGap ${f.minGap}`);
    assert.ok(f.minSpacing >= lim[level].sp, `${level} spacing ${f.minSpacing}`);
    assert.ok(f.minOffWindow >= 1.6, `${level} gate off window ${f.minOffWindow}`);
    assert.ok(f.firstObstacleY >= 25, 'lead-in so nothing appears on the car');
    assert.ok(c.length - f.lastObstacleY >= 14);
    assert.equal(c.chaser, level === 'hard');
    assert.equal(c.timeLimit, { easy: 30, medium: 45, hard: 60 }[level]);
  }
});
for (const level of ['easy', 'medium', 'hard']) {
  test(`course ${level} is solvable (planner finishes inside the time limit)`, { timeout: 240000 }, () => {
    const c = COURSES[level];
    let best = null;
    for (const seed of [1, 2, 3]) {
      const r = playCourse(c, { seed });
      if (r.status === 'won') { best = r; break; }
    }
    assert.ok(best, `${level}: no winning run`);
    assert.ok(best.t < c.timeLimit * 0.95, `${level}: finished at ${best.t.toFixed(1)}s of ${c.timeLimit}s`);
    assert.ok(avoided(best.state, c) >= c.obstacles.filter((o) => o.t !== 'boost').length - 1);
    console.log(`  ${level}: won in ${best.t.toFixed(1)}s of ${c.timeLimit}s`);
  });
}

// ---------------- input separation ----------------
const pad = (axes = [0, 0, 0, 0], pressed = []) => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });
test('controller 1 drives fwd only; controller 2 drives lat only (no cross-over)', () => {
  const p1 = pad([1, -1]), p2 = pad([-1, 1]);              // p1: stick full right + up. p2: full left + down
  const r = mapInputs({ pad1: p1, pad2: p2, useKeyboard: false });
  assert.equal(r.fwd, 1);        // up on pad 1 = forward
  assert.equal(r.lat, -1);       // left on pad 2 = left (pad 1's right is ignored, pad 2's down is ignored)
  assert.deepEqual(mapInputs({ pad1: pad([1, 0]), pad2: pad([0, 1]), useKeyboard: false }), { fwd: 0, lat: 0 });
  assert.deepEqual(mapInputs({ pad1: pad([0, 0], [14, 15]), pad2: pad([0, 0], [12, 13]), useKeyboard: false }), { fwd: 0, lat: 0 });
  assert.equal(mapInputs({ pad1: pad([0, 0], [12]), useKeyboard: false }).fwd, 1);
  assert.equal(mapInputs({ pad1: pad([0, 0], [13]), useKeyboard: false }).fwd, -1);
  assert.equal(mapInputs({ pad2: pad([0, 0], [15]), useKeyboard: false }).lat, 1);
  assert.equal(mapInputs({ pad2: pad([0, 0], [14]), useKeyboard: false }).lat, -1);
});
test('dead zone removes stick drift and rescales smoothly', () => {
  assert.equal(applyDeadzone(0.19, 0.2), 0); assert.equal(applyDeadzone(-0.2, 0.2), 0);
  assert.equal(applyDeadzone(1, 0.2), 1); assert.ok(applyDeadzone(0.3, 0.2) > 0 && applyDeadzone(0.3, 0.2) < 0.2);
  assert.deepEqual(mapInputs({ pad1: pad([0.12, -0.15]), pad2: pad([0.1, 0.18]), useKeyboard: false }), { fwd: 0, lat: 0 });
  assert.deepEqual(mapInputs({ pad1: pad([0, -0.3]), cal: { deadzone: 0.4 }, useKeyboard: false }), { fwd: 0, lat: 0 });
});
test('keyboard fallback: W/S = player 1, arrows = player 2; keyboard + controller together', () => {
  assert.deepEqual(mapInputs({ kb: { w: true } }), { fwd: 1, lat: 0 });
  assert.deepEqual(mapInputs({ kb: { s: true } }), { fwd: -1, lat: 0 });
  assert.deepEqual(mapInputs({ kb: { left: true } }), { fwd: 0, lat: -1 });
  assert.deepEqual(mapInputs({ kb: { right: true } }), { fwd: 0, lat: 1 });
  assert.deepEqual(mapInputs({ kb: { w: true, right: true } }), { fwd: 1, lat: 1 });
  assert.deepEqual(mapInputs({ kb: { w: true, s: true, left: true, right: true } }), { fwd: 0, lat: 0 });
  assert.deepEqual(mapInputs({ pad2: pad([-1, 0]), kb: { w: true } }), { fwd: 1, lat: -1 });   // P1 on keyboard, P2 on pad
  assert.deepEqual(mapInputs({ pad1: pad([0, -1]), kb: { right: true } }), { fwd: 1, lat: 1 }); // P1 on pad, P2 on keyboard
});
test('newlyPressed identifies the pad index (distinct even for identical models)', () => {
  const a = { index: 0, id: 'X', axes: [0, 0], buttons: [{ pressed: false, value: 0 }] };
  const b = { index: 1, id: 'X', axes: [0, 0], buttons: [{ pressed: false, value: 0 }] };
  const bp = { ...b, buttons: [{ pressed: true, value: 1 }] };
  assert.deepEqual(newlyPressed([a, b], [a, bp]), [1]);
  assert.deepEqual(newlyPressed([a, bp], [a, bp]), []);
  assert.deepEqual(snapshotPads([null, { index: 1, id: 'X', connected: true, axes: [0], buttons: [{ pressed: true, value: 1 }] }])[0], null);
});
