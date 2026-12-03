// Dual Control simulation: deterministic, fixed time step, no rendering and no input devices in here.
// World units: x across the lane (0..W), y forward along the course. The vehicle is one shared rectangle.
// Player 1 supplies `fwd` (-1..1) and ONLY changes speed along y. Player 2 supplies `lat` (-1..1) and ONLY changes x.
export const W = 10;
export const VEH = { w: 1.1, h: 1.9 };
export const DT = 1 / 240;

export const PHYS = {
  easy:   { vmax: 8,  accel: 8,  brake: 22, revMax: 2.5, lat: 6.5, boostV: 3, vc: 0 },
  medium: { vmax: 10, accel: 9,  brake: 24, revMax: 2.5, lat: 7,   boostV: 3, vc: 0 },
  hard:   { vmax: 12, accel: 10, brake: 26, revMax: 2.5, lat: 7.5, boostV: 3, vc: 5.5 },
};
export const DRAG = 2.2;          // coasting deceleration (units/s^2): speed is kept when nobody brakes
export const REVERSE_RANGE = 8;   // the car can back up at most this far behind its best position
export const CATCH_DIST = 2.8;    // security robot catches the car inside this gap
export const CHASER_LEAD = 16;    // robot starts this far behind
export const CHASER_DELAY = 2;    // seconds after GO before the robot starts moving (time for kids to react)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function newState(course) {
  return {
    t: 0, x: W / 2, y: 0, vy: 0, vx: 0, maxY: 0, boostT: 0,
    chaserY: course.chaser ? -CHASER_LEAD : -Infinity,
    status: 'running', cause: null, hit: null, used: new Set(),
  };
}

// Obstacle geometry at time t -> axis-aligned rect {x0,x1,y0,y1} (or null when inactive).
export function rectOf(o, t) {
  if (o.t === 'bar') return { x0: o.x, x1: o.x + o.w, y0: o.y, y1: o.y + o.h };
  if (o.t === 'mover') {
    const cx = (o.x0 + o.x1) / 2 + ((o.x1 - o.x0) / 2) * Math.sin(((t / o.period) + o.phase) * Math.PI * 2);
    return { x0: cx - o.w / 2, x1: cx + o.w / 2, y0: o.y, y1: o.y + o.h };
  }
  if (o.t === 'gate') return gateOn(o, t) ? { x0: 0, x1: W, y0: o.y, y1: o.y + o.h } : null;
  return null;
}
export const gateOn = (g, t) => (((t / g.period) + g.phase) % 1 + 1) % 1 < g.on;
// seconds until the gate next turns on (0 if on now); used for the warning flash only
export function gateWarn(g, t) {
  const f = (((t / g.period) + g.phase) % 1 + 1) % 1;
  if (f < g.on) return 0;
  return (1 - f) * g.period;
}

function hitsObstacle(s, course) {
  const vx0 = s.x - VEH.w / 2, vx1 = s.x + VEH.w / 2, vy0 = s.y - VEH.h / 2, vy1 = s.y + VEH.h / 2;
  for (const o of course.obstacles) {
    if (o.t === 'boost') continue;
    if (o.y > vy1 + 4 || o.y + o.h < vy0 - 4) continue;
    const r = rectOf(o, s.t);
    if (r && vx1 > r.x0 && vx0 < r.x1 && vy1 > r.y0 && vy0 < r.y1) return o;
  }
  return null;
}

// Advance one fixed step. Mutates and returns state. Input values are clamped here as a last line of defence.
export function step(s, course, input, dt = DT) {
  if (s.status !== 'running') return s;
  const P = PHYS[course.level];
  const fwd = clamp(+input.fwd || 0, -1, 1), lat = clamp(+input.lat || 0, -1, 1);
  const boosted = s.boostT > 0;
  const vmax = P.vmax + (boosted ? P.boostV : 0);

  // --- Player 1: speed along y
  if (fwd > 0) s.vy += P.accel * fwd * dt * (s.vy < 0 ? 2.2 : 1);
  else if (fwd < 0) s.vy -= (s.vy > 0 ? P.brake : P.accel * 0.8) * -fwd * dt;
  else if (s.vy > 0) s.vy = Math.max(0, s.vy - DRAG * dt);
  else if (s.vy < 0) s.vy = Math.min(0, s.vy + DRAG * dt);
  s.vy = clamp(s.vy, -P.revMax, vmax);
  if (boosted) s.boostT = Math.max(0, s.boostT - dt);

  // --- Player 2: lateral velocity (snappy, independent of forward speed)
  s.vx += (lat * P.lat - s.vx) * Math.min(1, 16 * dt);

  s.t += dt;
  s.y += s.vy * dt;
  s.x += s.vx * dt;
  if (s.x < VEH.w / 2) { s.x = VEH.w / 2; if (s.vx < 0) s.vx = 0; }
  if (s.x > W - VEH.w / 2) { s.x = W - VEH.w / 2; if (s.vx > 0) s.vx = 0; }
  const floorY = s.maxY - REVERSE_RANGE;
  if (s.y < floorY) { s.y = floorY; if (s.vy < 0) s.vy = 0; }
  if (s.y > s.maxY) s.maxY = s.y;

  // boosters
  for (const o of course.obstacles) {
    if (o.t !== 'boost' || s.used.has(o)) continue;
    if (s.x + VEH.w / 2 > o.x && s.x - VEH.w / 2 < o.x + o.w && s.y + VEH.h / 2 > o.y && s.y - VEH.h / 2 < o.y + o.h) {
      s.used.add(o); s.boostT = 1.4; s.vy = Math.min(s.vy + P.boostV, P.vmax + P.boostV);
    }
  }
  // chaser robot
  if (course.chaser) {
    if (s.t > CHASER_DELAY) s.chaserY += P.vc * dt;
    if (s.y - s.chaserY < CATCH_DIST) { s.status = 'lost'; s.cause = 'caught'; return s; }
  }
  const hit = hitsObstacle(s, course);
  if (hit) { s.status = 'lost'; s.cause = 'collision'; s.hit = { type: hit.t, y: hit.y }; return s; }
  if (s.y >= course.length) { s.status = 'won'; s.cause = 'finish'; return s; }
  if (s.t >= course.timeLimit) { s.status = 'lost'; s.cause = 'timeout'; return s; }
  return s;
}

export function cloneState(s) { return { ...s, used: new Set(s.used) }; }

// Obstacles fully behind the car (counts as "avoided"). Only meaningful for a finished or running state.
export function avoided(s, course) {
  return course.obstacles.filter((o) => o.t !== 'boost' && o.y + o.h < s.y - VEH.h / 2).length;
}
export const progress = (s, course) => clamp(s.maxY / course.length, 0, 1);
