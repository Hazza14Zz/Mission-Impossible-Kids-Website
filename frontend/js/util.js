// Small shared utilities: scope (leak-proof timers/listeners), DOM helpers, formatting, ids.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const fmtTime = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A scope owns every timer, animation frame and listener created by one screen/game and releases them all.
export function scope() {
  const timers = new Set(), ints = new Set(), rafs = new Set(), offs = [];
  let dead = false;
  const sc = {
    get dead() { return dead; },
    timeout(fn, ms) { const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms); timers.add(id); return id; },
    interval(fn, ms) { const id = setInterval(() => { if (!dead) fn(); }, ms); ints.add(id); return id; },
    clear(id) { clearTimeout(id); clearInterval(id); timers.delete(id); ints.delete(id); },
    raf(fn) { // self-rescheduling frame loop; returns stop()
      let id = 0, on = true;
      const tick = (t) => { if (!on || dead) return; fn(t); id = requestAnimationFrame(tick); rafs.add(id); };
      id = requestAnimationFrame(tick); rafs.add(id);
      return () => { on = false; cancelAnimationFrame(id); };
    },
    on(target, ev, fn, opts) { target.addEventListener(ev, fn, opts); offs.push(() => target.removeEventListener(ev, fn, opts)); },
    delegate(root, ev, sel, fn) { sc.on(root, ev, (e) => { const el = e.target.closest(sel); if (el && root.contains(el)) fn(e, el); }); },
    onDispose(fn) { offs.push(fn); },
    sub(fn = null) { const s = scope(); offs.push(() => s.dispose()); return s; },
    dispose() {
      if (dead) return; dead = true;
      timers.forEach(clearTimeout); ints.forEach(clearInterval); rafs.forEach(cancelAnimationFrame);
      timers.clear(); ints.clear(); rafs.clear();
      offs.splice(0).forEach((f) => { try { f(); } catch { /* ignore */ } });
    },
  };
  return sc;
}
// Debug counters used by tests to prove nothing leaks between games.
export const live = { scopes: 0 };
