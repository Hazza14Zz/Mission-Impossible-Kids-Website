// Helpers shared by game screens.
import { t } from './i18n.js';
import { fmtTime } from './util.js';
import { padOwners } from './padnav.js';
export { fmtTime };

// Edge-triggered directional input from any connected gamepad (d-pad or left stick), with slow repeat.
export function padNav(sc, onDir, { repeatMs = 220, threshold = 0.6 } = {}) {
  let held = null, since = 0;
  padOwners.n++; sc.onDispose(() => { padOwners.n--; });
  return sc.raf((now) => {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    let dir = null;
    for (const p of pads) {
      const b = (i) => p.buttons[i] && p.buttons[i].pressed;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (b(12) || ay < -threshold) dir = 'up'; else if (b(13) || ay > threshold) dir = 'down';
      else if (b(14) || ax < -threshold) dir = 'left'; else if (b(15) || ax > threshold) dir = 'right';
      if (dir) break;
    }
    if (dir && (dir !== held || now - since > repeatMs)) { held = dir; since = now; onDir(dir); }
    if (!dir) held = null;
  });
}
export const shuffled = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
export const lineTime = (ms) => t('res_time') + ': ' + Math.round(ms / 1000) + ' ' + t('sec');
// pausable delay: resolves after ms of *unpaused* clock time or when the scope dies (resolves false)
export function wait(ctx, ms) {
  return new Promise((resolve) => {
    let elapsed = 0, last = performance.now();
    const id = ctx.sc.interval(() => {
      const n = performance.now();
      if (!ctx.clock.paused) elapsed += n - last;
      last = n;
      if (elapsed >= ms) { ctx.sc.clear(id); resolve(true); }
    }, 50);
    ctx.sc.onDispose(() => resolve(false));
  });
}
