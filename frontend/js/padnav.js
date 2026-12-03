// Controller menu navigation for EVERY screen: D-pad / left stick moves the focus between buttons,
// A (button 0) presses the focused button, B (button 1) goes back / closes a dialog, Start (9) = A.
// Works with any pad the browser (or the native XInput adapter) reports; standard and non-standard mappings.
// It switches itself off while a game reads the pad directly (Dual Control driving, games using gamekit.padNav).
const SEL = 'button:not([disabled]), a[href], input:not([disabled]), select, [tabindex]:not([tabindex="-1"]), .lvlcard';
import { prefs } from '/js/state.js';
const REPEAT = { slow: 420, normal: 260, fast: 130 };
let prevBtn = {}, held = null, since = 0;
export const padOwners = { n: 0 };   // incremented by games that read directions themselves

function visible(e) {
  const r = e.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(e);
  return s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden]');
}
function scopeRoot() {
  const m = [...document.querySelectorAll('.modal, .pause-ov:not([hidden])')].filter(visible);
  return m[m.length - 1] || document;
}
const items = () => [...scopeRoot().querySelectorAll(SEL)].filter(visible);
function primary(list) {
  const body = list.filter((e) => !e.closest('.gamebar, #topbar'));   // never start on Home/Exit
  return body.find((e) => e.matches('.btn.yellow, .btn.green')) || body.find((e) => e.closest('#app')) || body[0] || list[0];
}
function cur(list) { const a = document.activeElement; return list.includes(a) ? a : null; }
function focus(e) { if (!e) return; document.documentElement.classList.add('padmode'); e.focus({ preventScroll: false }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }

function move(dir) {
  const list = items(); const c = cur(list);
  if (!c) return focus(primary(list));
  const a = c.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestS = Infinity;
  for (const e of list) {
    if (e === c) continue;
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, dx = x - ax, dy = y - ay;
    // "ahead" is measured edge to edge, so a button in the next row/column is reachable even when it is offset sideways
    const vert = dir === 'up' || dir === 'down';
    const gap = dir === 'up' ? a.top - r.bottom : dir === 'down' ? r.top - a.bottom : dir === 'left' ? a.left - r.right : r.left - a.right;
    const centreAhead = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
    if (centreAhead <= 4 || (gap < -Math.min(a.width, a.height) * 0.6 && !c.contains(e) && !e.contains(c))) continue;
    const side = vert ? Math.abs(dx) : Math.abs(dy);
    const overlap = vert ? Math.min(a.right, r.right) - Math.max(a.left, r.left) : Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top);
    const s = Math.max(0, gap) + side * (overlap > 0 ? 0.35 : 1.0);
    if (s < bestS) { bestS = s; best = e; }
  }
  if (best) focus(best);
}
function press() {
  const list = items(); const c = cur(list);
  if (!c) return focus(primary(list));
  if (c.matches('input[data-osk]')) return import('/js/osk.js').then((m) => m.openKeyboard(c));   // no physical keyboard on a pad
  if (c.matches('input[type=text], input:not([type]), input[type=number]')) return c.focus();
  c.click();
}
function back() {
  const sc = scopeRoot();
  if (sc !== document) {
    if (sc.matches('.pause-ov')) return sc.querySelector('[data-g="resume"]')?.click();
    return document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) ||
      sc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }
  const b = [...document.querySelectorAll('#app [data-act="back"], #topbar [data-act="back"]')].find(visible);
  b && b.click();
}
function suspended() {
  if (scopeRoot() !== document) return false;                       // a dialog on top is always pad-driven
  const h = location.hash;
  if (/^#\/controllers/.test(h)) return true;                       // that screen listens to raw button presses itself
  const d = window.__dual;
  if (d && /dual/.test(h) && ['countdown', 'running', 'disconnected', 'ending'].includes(d.phase)) return true;
  return padOwners.n > 0;
}
function loop(now) {
  requestAnimationFrame(loop);
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  let dir = null; const edges = new Set();
  for (const p of pads) {
    const b = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5));
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    if (!dir) {
      // stick: pick the stronger axis so diagonals still move
      if (Math.abs(ax) > 0.5 && Math.abs(ay) > 0.5) { if (Math.abs(ay) >= Math.abs(ax)) { dir = ay < 0 ? 'up' : 'down'; } else { dir = ax < 0 ? 'left' : 'right'; } }
      else if (b(12) || ay < -0.6) dir = 'up'; else if (b(13) || ay > 0.6) dir = 'down';
      else if (b(14) || ax < -0.6) dir = 'left'; else if (b(15) || ax > 0.6) dir = 'right';
    }
    const was = prevBtn[p.index] || [];
    const nowB = [0, 1, 9].map(b);
    [0, 1, 9].forEach((k, i) => { if (nowB[i] && !was[i]) edges.add(k); });
    prevBtn[p.index] = nowB;
  }
  if (suspended()) { held = dir; return; }
  if (dir && (dir !== held || now - since > REPEAT[(prefs.get().padSpeed) || 'normal'])) { since = now; move(dir); }
  held = dir;
  if (edges.has(0) || edges.has(9)) press();
  else if (edges.has(1)) back();
}
// a new screen starts with nothing focused, so the first A press lights up that screen's main button
let lastHash = location.hash;
addEventListener('hashchange', () => { if (location.hash !== lastHash) { lastHash = location.hash; const a = document.activeElement; if (a && a !== document.body && a.closest('#topbar')) a.blur(); } });
export function startPadNav() {
  addEventListener('mousemove', () => document.documentElement.classList.remove('padmode'), { passive: true });
  requestAnimationFrame(loop);
}
