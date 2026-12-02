// Controller assignment storage + helpers (Gamepad API). Pads are identified by browser index AND id string;
// nothing here assumes a particular controller model.
import { snapshotPads } from '/games/dual/inputmap.js';

const KEY = 'mi.ctrl';
export const defaultCtrl = () => ({ p1: null, p2: null, deadzone: 0.2 });
export function loadCtrl() {
  try { return { ...defaultCtrl(), ...(JSON.parse(localStorage.getItem(KEY) || '{}')) }; } catch { return defaultCtrl(); }
}
export const saveCtrl = (c) => localStorage.setItem(KEY, JSON.stringify(c));
export const readPads = () => (navigator.getGamepads ? snapshotPads(navigator.getGamepads()) : []);
export const connectedPads = () => readPads().filter(Boolean);
export const shortId = (id = '') => id.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim().slice(0, 34) || 'Controller';
// Resolve an assignment {index,id} to a live snapshot, or null when missing (disconnected).
export function resolve(snaps, slot) {
  if (!slot) return null;
  const p = snaps[slot.index];
  return p && p.id === slot.id ? p : null;
}
// After a reconnect the browser may hand out a different index: find the pad with the same id that is not used by the other slot.
export function readopt(ctrl, snaps) {
  let changed = false;
  for (const k of ['p1', 'p2']) {
    const s = ctrl[k]; if (!s || resolve(snaps, s)) continue;
    const other = ctrl[k === 'p1' ? 'p2' : 'p1'];
    const cand = snaps.find((p) => p && p.id === s.id && !(other && other.index === p.index && other.id === p.id && resolve(snaps, other)));
    if (cand) { ctrl[k] = { index: cand.index, id: cand.id }; changed = true; }
  }
  return changed;
}

// Before a run: any slot without a LIVE pad takes the next connected pad nobody uses; a slot whose pad is gone and
// cannot be replaced falls back to the keyboard, so the game never blocks on a stale assignment from earlier.
export function autoAssign(ctrl, snaps) {
  let changed = false;
  const taken = () => ['p1', 'p2'].map((k) => resolve(snaps, ctrl[k])).filter(Boolean).map((p) => p.index);
  for (const k of ['p1', 'p2']) {
    if (resolve(snaps, ctrl[k])) continue;
    const free = snaps.filter(Boolean).find((p) => !taken().includes(p.index));
    if (free) { ctrl[k] = { index: free.index, id: free.id }; changed = true; }
    else if (ctrl[k]) { ctrl[k] = null; changed = true; }
  }
  return changed;
}
