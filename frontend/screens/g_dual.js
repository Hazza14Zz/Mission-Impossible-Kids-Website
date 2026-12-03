// Dual Control: two players share ONE vehicle. Player 1 = forward/back, Player 2 = left/right.
// Simulation lives in /games/dual/logic.js (fixed time step); this file does rendering, devices and flow.
import { T, t } from '/js/i18n.js';
import { sfx } from '/js/audio.js';
import { icon } from '/js/icons.js';
import { loadCtrl, saveCtrl, readPads, resolve, readopt, shortId, autoAssign } from '/js/pads.js';
import { mapInputs, newlyPressed, applyDeadzone } from '/games/dual/inputmap.js';
import { newState, step, DT, W, VEH, PHYS, rectOf, gateOn, gateWarn, avoided, progress, CATCH_DIST } from '/games/dual/logic.js';
import { courseFor } from '/games/dual/courses.js';

const VIEW_UNITS = 20, CAR_AT = 0.8;
const FAILS = ['boxes', 'ticket', 'dizzy'];

export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const course = courseFor(level), P = PHYS[level];
  const ctrl = loadCtrl();
  const reduced = document.documentElement.classList.contains('reduced');
  let phase = 'setup';              // setup | countdown | running | disconnected | ending | done
  let S = newState(course), kb = {}, snaps = [], prevSnaps = [], inp = { fwd: 0, lat: 0 };
  let acc = 0, lastT = 0, frames = 0, fpsSum = 0, fpsN = 0, ending = null, endT = 0, lostSlots = [], neutralFor = 0, lastDt = 0.016, gateLock = false, confirmNeeded = {};
  const lines = Array.from({ length: 26 }, (_, i) => ({ x: Math.random(), y: Math.random(), l: 0.4 + Math.random() * 0.8 }));
  const debug = { fps: 0, course, state: S, get phase() { return phase; }, get input() { return inp; }, frames: 0, ctrl };
  window.__dual = debug;

  // ------------------------------------------------------------ devices
  const slotInfo = () => ctrl && ['p1', 'p2'].map((k) => ({ k, assigned: !!ctrl[k], live: ctrl[k] ? resolve(snaps, ctrl[k]) : null }));
  const modeName = () => { const a = !!ctrl.p1, b = !!ctrl.p2; return a && b ? 'controllers' : a || b ? 'mixed' : 'keyboard'; };
  const devLabel = (k) => (ctrl[k] ? `${icon('play')} ${shortId(ctrl[k].id)}` : `⌨ ${k === 'p1' ? 'W / S' : '◀ ▶'}`);
  function poll() {
    prevSnaps = snaps; snaps = readPads();
    if (readopt(ctrl, snaps)) saveCtrl(ctrl);
    const dz = ctrl.deadzone ?? 0.2;
    const p1 = resolve(snaps, ctrl.p1), p2 = resolve(snaps, ctrl.p2);
    inp = mapInputs({ pad1: p1, pad2: p2, kb: { w: kb.w, s: kb.s, left: kb.left, right: kb.right }, cal: { deadzone: dz } });
    return { p1, p2 };
  }
  const keymap = { KeyW: 'w', KeyS: 's', ArrowLeft: 'left', ArrowRight: 'right' };
  sc.on(document, 'keydown', (e) => { const k = keymap[e.code]; if (k) { kb[k] = true; e.preventDefault(); } if ((e.code === 'Space' || e.code === 'Enter') && phase === 'setup') begin(); });
  sc.on(document, 'keyup', (e) => { const k = keymap[e.code]; if (k) { kb[k] = false; e.preventDefault(); } });
  sc.on(window, 'blur', () => { kb = {}; });
  sc.on(window, 'gamepadconnected', () => { if (phase === 'disconnected') overlayDisc(); });

  // ------------------------------------------------------------ layout
  root.innerHTML = `
  <div class="dual" id="dual">
    <canvas id="cv"></canvas>
    <div class="dhud top">
      <div class="prog"><i id="progfill"></i><span class="car-ic" id="progcar">🏎</span><span class="flag-ic">${icon('flag')}</span></div>
      <div class="dtimer" id="dtimer">${Math.round(course.timeLimit)}</div>
    </div>
    <div class="dhud left"><div class="pl p1"><b>${T('dc_p1')}</b><span class="axis v"><i id="b1"></i></span><small>${T('dc_p1_role')}</small><em id="d1"></em></div></div>
    <div class="dhud right"><div class="pl p2"><b>${T('dc_p2')}</b><span class="axis h"><i id="b2"></i></span><small>${T('dc_p2_role')}</small><em id="d2"></em></div></div>
    <div class="dhud info"><span class="chip" id="avoid">${T('dc_avoided')}: <b>0</b></span><span class="chip" id="spd"></span></div>
    <div class="dcenter" id="dcenter"></div>
  </div>`;
  const cv = root.querySelector('#cv'), g = cv.getContext('2d');
  const el = (id) => root.querySelector(id);
  let cw = 0, ch = 0, dpr = 1;
  function resize() {
    const r = root.querySelector('#dual').getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cw = Math.max(320, Math.round(r.width)); ch = Math.max(240, Math.round(r.height));
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  }
  resize(); sc.on(window, 'resize', resize);
  const sprite = makeCarSprite();

  // ------------------------------------------------------------ flow
  let shown = null;
  const simCourse = ctx.noTimers ? { ...course, timeLimit: Infinity } : course;   // "no timers" really means no time limit
  const center = (html) => { if (html === shown && el('#dcenter').innerHTML) return; shown = html; el('#dcenter').innerHTML = html; el('#dcenter').hidden = !html; import('/js/i18n.js').then((i) => i.applyI18n(el('#dcenter'))); };
  function setup() {
    phase = 'setup'; poll();
    const miss = ['p1', 'p2'].filter((k) => ctrl[k] && !resolve(snaps, ctrl[k]));
    center(`<div class="dsetup"><h2>${T('dc_ready')}</h2>
      <div class="dev"><div class="devcard p1"><b>${T('dc_p1')}</b><span>${T('dc_p1_role')}</span><em>${devLabel('p1')}</em></div>
      <div class="devcard p2"><b>${T('dc_p2')}</b><span>${T('dc_p2_role')}</span><em>${devLabel('p2')}</em></div></div>
      ${miss.length ? `<p class="warn">${T('dc_missing')}</p>` : ''}
      <p class="hint">${T('dc_together')}</p>
      <p class="hint padhint">🎮 ${T('dc_press_a')}</p>
      <div class="row"><button class="btn yellow xl" id="dgo">${T('start')}</button><button class="btn ghost" id="dctl">${T('controller_setup')}</button></div></div>`);
    el('#dgo').onclick = begin; el('#dctl').onclick = () => ctx.go('controllers/dual');
  }
  async function begin() {
    if (phase !== 'setup') return; phase = 'countdown';
    poll(); lostSlots = ['p1', 'p2'].filter((k) => ctrl[k] && !resolve(snaps, ctrl[k]));
    if (lostSlots.length) { phase = 'setup'; return setup(); }
    S = newState(course); debug.state = S; acc = 0;
    for (const n of [3, 2, 1]) { center(`<div class="count pop">${n}</div>`); sfx.tick(); await new Promise((r) => sc.timeout(r, 700)); if (sc.dead) return; }
    center(`<div class="count go pop">${t('go')}</div>`); sfx.go(); clock.start(); phase = 'running'; lastT = performance.now();
    sc.timeout(() => phase === 'running' && center(''), 600);
  }

  // ------------------------------------------------------------ disconnect / reconnect (never a failure)
  function overlayDisc() {
    const names = lostSlots.map((k) => t(k === 'p1' ? 'dc_p1' : 'dc_p2')).join(' + ');
    center(`<div class="dsetup"><h2>⏸ ${T('dc_disc')}</h2><p class="big">${names}</p><p>${T('dc_reconnect')}</p><div class="row"><button class="btn ghost" id="dcancel">${T('exit')} (B / ○)</button></div></div>`);
    el('#dcancel').onclick = () => ctx.go('wheel');
  }
  function checkDisc() {
    const lost = ['p1', 'p2'].filter((k) => ctrl[k] && !resolve(snaps, ctrl[k]));
    if (lost.length && phase === 'running') { lostSlots = lost; phase = 'disconnected'; clock.pause(); confirmNeeded = {}; sfx.bad(); overlayDisc(); }
    else if (phase === 'disconnected') {
      lostSlots = lost;
      if (lost.length) {
        overlayDisc();
        if (snaps.some((p, i) => p && p.buttons[1]?.pressed && !prevSnaps[i]?.buttons?.[1]?.pressed)) return ctx.go('wheel');
      } else {
        // reconnected: each returned controller must press a button, then sticks must rest at neutral for 0.5s
        const pressed = newlyPressed(prevSnaps, snaps);
        for (const k of ['p1', 'p2']) if (ctrl[k] && pressed.includes(ctrl[k].index)) confirmNeeded[k] = true;
        const need = ['p1', 'p2'].filter((k) => ctrl[k]);
        const confirmed = need.every((k) => confirmNeeded[k]);
        center(`<div class="dsetup"><h2>✔ ${T('dc_back')}</h2><p class="big">${need.map((k) => `${t(k === 'p1' ? 'dc_p1' : 'dc_p2')} ${confirmNeeded[k] ? '✓' : '…'}`).join('   ')}</p><p>${T(confirmed ? 'dc_release' : 'dc_press')}</p></div>`);
        if (confirmed) {
          const neutral = Math.abs(inp.fwd) < 0.01 && Math.abs(inp.lat) < 0.01;
          neutralFor = neutral ? neutralFor + lastDt : 0;           // seconds, not frames (same on 30 and 144 Hz)
          if (neutralFor >= 0.5) { neutralFor = 0; phase = 'countdown'; resumeAfter(); }
        }
      }
    }
  }
  async function resumeAfter() {
    for (const n of [3, 2, 1]) { center(`<div class="count pop">${n}</div>`); await new Promise((r) => sc.timeout(r, 600)); if (sc.dead) return; }
    center(''); clock.resume(); lastT = performance.now(); acc = 0; phase = 'running';
  }

  // ------------------------------------------------------------ main loop
  let stopLoop = null;
  function frame(now) {
    const dtReal = Math.min(0.05, (now - (frame.last || now)) / 1000 || 0.016); frame.last = now; lastDt = dtReal;
    frames++; debug.frames = frames;
    if (dtReal > 0) { fpsSum += 1 / dtReal; fpsN++; debug.fps = Math.round(fpsSum / fpsN); if (fpsN > 240) { fpsSum = fpsSum / fpsN * 60; fpsN = 60; } }
    const { p1, p2 } = poll();
    if (phase === 'setup') {
      if (autoAssign(ctrl, snaps)) { saveCtrl(ctrl); setup(); }
      // any pad: A or Start begins the run
      const hit = snaps.some((p, i) => p && [0, 9].some((b) => p.buttons[b]?.pressed && !prevSnaps[i]?.buttons?.[b]?.pressed));
      if (hit && !document.activeElement?.matches('#dcenter button:not(#dgo)')) begin();
    }
    if (phase === 'running' || phase === 'disconnected') checkDisc();
    if (clock.paused && phase === 'running') { render(now); return; }
    if (phase === 'running') {
      acc += dtReal; let n = 0;
      while (acc >= DT && n < 14 && S.status === 'running') { step(S, simCourse, inp, DT); acc -= DT; n++; }
      if (acc > DT * 14) acc = 0;
      if (S.status !== 'running') conclude();
    }
    if (phase === 'ending') { endT += dtReal; }
    render(now);
    hud();
  }
  function conclude() {
    phase = 'ending'; endT = 0;
    ending = S.status === 'won' ? 'win' : FAILS[Math.floor(Math.random() * FAILS.length)];
    S.status === 'won' ? sfx.win() : sfx.lose();
    const ms = clock.now();
    const stats = { progress: +progress(S, course).toFixed(3), avoided: avoided(S, course), obstacles: course.obstacles.filter((o) => o.t !== 'boost').length, mode: modeName(), cause: S.cause, level, fps: debug.fps };
    sc.timeout(() => {
      phase = 'done';
      ctx.finish({ status: S.status === 'won' ? 'pass' : 'fail', reason: S.status === 'won' ? null : S.cause === 'timeout' ? 'time_expired' : 'other', duration_ms: Math.round(ms), stats,
        lines: [t('dc_progress') + ': ' + Math.round(stats.progress * 100) + '%', t('dc_avoided') + ': ' + stats.avoided + ' / ' + stats.obstacles] });
    }, S.status === 'won' ? 2200 : 2600);
  }
  function hud() {
    el('#progfill').style.width = (progress(S, course) * 100) + '%'; el('#progcar').style.insetInlineStart = `calc(${progress(S, course) * 100}% - 0.7rem)`;
    const left = Math.max(0, course.timeLimit - S.t); const tm = el('#dtimer'); tm.textContent = ctx.noTimers ? '∞' : Math.ceil(left); tm.classList.toggle('low', left < 8 && !ctx.noTimers);
    el('#b1').style.setProperty('--v', inp.fwd.toFixed(2)); el('#b2').style.setProperty('--v', inp.lat.toFixed(2));
    el('#avoid').lastElementChild.textContent = avoided(S, course);
    el('#spd').textContent = Math.round(Math.max(0, S.vy) * 12) + ' km/h';
    el('#d1').innerHTML = devLabel('p1'); el('#d2').innerHTML = devLabel('p2');
    el('.dhud.left .pl').classList.toggle('active', Math.abs(inp.fwd) > 0.05); el('.dhud.right .pl').classList.toggle('active', Math.abs(inp.lat) > 0.05);
  }

  // ------------------------------------------------------------ rendering
  function render(now) {
    const s = ch / VIEW_UNITS, laneW = W * s, lx = (cw - laneW) / 2;
    const carY = ch * CAR_AT;
    const wy = (y) => carY - (y - S.y) * s, wx = (x) => lx + x * s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // backdrop + side walls
    g.fillStyle = '#0B1829'; g.fillRect(0, 0, cw, ch);
    // side lab panels (scroll with the world)
    const panelH = 9 * s, off = ((S.y * s) % panelH + panelH) % panelH;
    for (let y = -panelH; y < ch + panelH; y += panelH) {
      const yy = y + off;
      g.fillStyle = '#122338'; g.fillRect(0, yy, lx - 14, panelH - 10); g.fillRect(lx + laneW + 14, yy, cw - lx - laneW - 14, panelH - 10);
      g.fillStyle = '#1D3552'; g.fillRect(8, yy + 8, Math.max(0, lx - 40), 10); g.fillRect(lx + laneW + 32, yy + 8, Math.max(0, cw - lx - laneW - 40), 10);
      g.fillStyle = '#2563EB'; g.fillRect(14, yy + panelH * 0.5, 12, 12); g.fillStyle = '#FACC15'; g.fillRect(cw - 26, yy + panelH * 0.35, 12, 12);
    }
    // floor
    g.fillStyle = '#1E3550'; g.fillRect(lx, 0, laneW, ch);
    const tile = 4 * s, toff = ((S.y * s) % tile + tile) % tile;
    g.strokeStyle = 'rgba(248,250,252,.09)'; g.lineWidth = 2; g.beginPath();
    for (let y = -tile; y < ch + tile; y += tile) { g.moveTo(lx, y + toff); g.lineTo(lx + laneW, y + toff); }
    for (let k = 1; k < 5; k++) { g.moveTo(lx + (laneW * k) / 5, 0); g.lineTo(lx + (laneW * k) / 5, ch); }
    g.stroke();
    // lane edge strips with hazard stripes
    for (const x of [lx - 12, lx + laneW]) {
      g.fillStyle = '#FACC15'; g.fillRect(x, 0, 12, ch);
      g.fillStyle = '#142539'; const st = 28, so = ((S.y * s) % st + st) % st;
      for (let y = -st; y < ch + st; y += st) g.fillRect(x, y + so, 12, st / 2);
    }
    // finish line
    const fy = wy(course.length);
    if (fy > -40 && fy < ch + 40) {
      const sq = laneW / 10;
      for (let k = 0; k < 10; k++) for (let r = 0; r < 2; r++) { g.fillStyle = (k + r) % 2 ? '#F8FAFC' : '#142539'; g.fillRect(lx + k * sq, fy - sq * (r + 1) + 0, sq, sq); }
      g.fillStyle = '#22C55E'; g.font = `700 ${s * 1.1}px "Baloo 2", sans-serif`; g.textAlign = 'center'; g.fillText(t('dc_finish'), lx + laneW / 2, fy - sq * 2 - 8);
    }
    // obstacles
    const T0 = S.t;
    for (const o of course.obstacles) {
      if (o.y > S.y + VIEW_UNITS * 0.9 + 2 || o.y + o.h < S.y - VIEW_UNITS * 0.3) continue;
      if (o.t === 'bar') drawBar(wx(o.x), wy(o.y + o.h), o.w * s, o.h * s, s);
      else if (o.t === 'mover') { const r = rectOf(o, T0); drawMover(wx(r.x0), wy(r.y1), (r.x1 - r.x0) * s, o.h * s, s, now); }
      else if (o.t === 'gate') drawGate(o, lx, laneW, wy(o.y + o.h), o.h * s, s, now);
      else if (o.t === 'boost') drawBoost(wx(o.x), wy(o.y + o.h), o.w * s, o.h * s, S.used.has(o), now);
    }
    // chaser robot
    if (course.chaser) {
      const cy = wy(S.chaserY);
      if (cy < ch + 120) drawChaser(wx(Math.max(1.5, Math.min(W - 1.5, S.x))), cy, s, now);
      const gap = S.y - S.chaserY;
      if (gap < 11 && phase === 'running') { g.fillStyle = 'rgba(249,115,22,.85)'; g.font = `700 ${s * 0.9}px "Baloo 2", sans-serif`; g.textAlign = 'center'; g.fillText('▼ ' + t('dc_robot'), cw / 2, ch - 10); }
    }
    // speed lines (outside + inside the lane)
    if (!reduced && S.vy > 3) {
      g.strokeStyle = 'rgba(248,250,252,.35)'; g.lineWidth = 2; g.beginPath();
      for (const l of lines) {
        l.y = (l.y + (S.vy * (frame.dt || 0.016)) / 18) % 1;
        const x = l.x * cw, y = l.y * ch, len = l.l * Math.min(S.vy, 18) * 3.2;
        g.moveTo(x, y); g.lineTo(x, y + len);
      }
      g.stroke();
    }
    // vehicle
    drawCar(wx(S.x), carY, s, now);
    if (phase === 'ending') drawEnding(wx(S.x), carY, s, now);
    if (reduced) return;
  }
  const hazard = (x, y, w, h, base) => {
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, Math.min(8, h / 3)); g.clip();
    g.fillStyle = base; g.fillRect(x, y, w, h);
    g.fillStyle = '#142539'; const st = h * 0.9;
    for (let k = -2; k < w / st + 2; k++) { g.beginPath(); g.moveTo(x + k * st * 1.6, y + h); g.lineTo(x + k * st * 1.6 + st * 0.8, y + h); g.lineTo(x + k * st * 1.6 + st * 0.8 + h, y); g.lineTo(x + k * st * 1.6 + h, y); g.closePath(); g.fill(); }
    g.restore(); g.strokeStyle = '#0B1829'; g.lineWidth = 3; g.beginPath(); g.roundRect(x, y, w, h, Math.min(8, h / 3)); g.stroke();
  };
  function drawBar(x, y, w, h) { hazard(x, y, w, h, '#F97316'); g.fillStyle = '#FACC15'; g.fillRect(x + 4, y + 3, 6, 6); g.fillRect(x + w - 10, y + 3, 6, 6); }
  function drawMover(x, y, w, h, s, now) {
    hazard(x, y, w, h, '#FACC15'); g.fillStyle = '#142539'; g.font = `700 ${h * 0.9}px sans-serif`; g.textAlign = 'center'; g.fillText('⇄', x + w / 2, y + h * 0.82);
  }
  function drawGate(o, lx, laneW, y, h, s, now) {
    const on = gateOn(o, S.t), warn = !on && gateWarn(o, S.t) < 0.7;
    g.fillStyle = '#142539'; g.fillRect(lx - 12, y, 12, h); g.fillRect(lx + laneW, y, 12, h);
    g.fillStyle = on ? '#EF4444' : warn ? '#F97316' : '#22C55E'; g.beginPath(); g.arc(lx - 6, y + h / 2, 5, 0, 7); g.arc(lx + laneW + 6, y + h / 2, 5, 0, 7); g.fill();
    if (on) {
      g.fillStyle = 'rgba(239,68,68,.28)'; g.fillRect(lx, y - 4, laneW, h + 8);
      g.strokeStyle = '#FDE2E2'; g.lineWidth = Math.max(4, h * 0.35); g.beginPath(); g.moveTo(lx, y + h / 2);
      const zig = reduced ? 0 : 4; for (let x = 0; x <= laneW; x += 24) g.lineTo(lx + x, y + h / 2 + ((x / 24) % 2 ? zig : -zig)); g.stroke();
      g.strokeStyle = '#EF4444'; g.lineWidth = Math.max(2, h * 0.15); g.stroke();
    } else {
      g.strokeStyle = warn ? 'rgba(249,115,22,.85)' : 'rgba(34,197,94,.5)'; g.lineWidth = 2; g.setLineDash(warn ? [6, 8] : [3, 12]); g.beginPath(); g.moveTo(lx, y + h / 2); g.lineTo(lx + laneW, y + h / 2); g.stroke(); g.setLineDash([]);
      if (warn) { g.fillStyle = '#F97316'; g.font = `700 ${h * 1.2}px "Baloo 2", sans-serif`; g.textAlign = 'center'; g.fillText('!', lx + laneW / 2, y - 6); }
    }
  }
  function drawBoost(x, y, w, h, used, now) {
    g.fillStyle = used ? '#3F5877' : '#15803D'; g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill();
    g.strokeStyle = used ? '#6B8199' : '#BBF7D0'; g.lineWidth = 4;
    for (let k = 0; k < 3; k++) { const yy = y + h - 10 - k * (h / 3.2); g.beginPath(); g.moveTo(x + w * 0.3, yy); g.lineTo(x + w / 2, yy - h * 0.18); g.lineTo(x + w * 0.7, yy); g.stroke(); }
  }
  function drawChaser(x, y, s, now) {
    g.save(); g.translate(x, y); const r = s * 1.15, wob = reduced ? 0 : Math.sin(now / 120) * 3;
    g.fillStyle = '#3B82F6'; g.beginPath(); g.roundRect(-r, -r * 0.9 + wob, r * 2, r * 1.8, 12); g.fill(); g.strokeStyle = '#142539'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#F8FAFC'; g.beginPath(); g.arc(-r * 0.42, -r * 0.1 + wob, r * 0.28, 0, 7); g.arc(r * 0.42, -r * 0.1 + wob, r * 0.28, 0, 7); g.fill();
    g.fillStyle = '#142539'; g.beginPath(); g.arc(-r * 0.42, -r * 0.1 + wob, r * 0.12, 0, 7); g.arc(r * 0.42, -r * 0.1 + wob, r * 0.12, 0, 7); g.fill();
    g.fillStyle = Math.floor(now / 400) % 2 ? '#EF4444' : '#FACC15'; g.beginPath(); g.arc(0, -r * 1.05 + wob, r * 0.22, 0, 7); g.fill();
    g.restore();
  }
  function makeCarSprite() {
    const c = document.createElement('canvas'); c.width = 120; c.height = 210; const k = c.getContext('2d');
    k.translate(60, 105); k.lineWidth = 6; k.strokeStyle = '#142539'; k.lineJoin = 'round';
    k.fillStyle = '#142539'; for (const [x, y] of [[-46, -52], [46, -52], [-46, 48], [46, 48]]) { k.beginPath(); k.roundRect(x - 11, y - 20, 22, 40, 7); k.fill(); }
    k.fillStyle = '#FACC15'; k.beginPath(); k.roundRect(-38, -92, 76, 184, 30); k.fill(); k.stroke();
    k.fillStyle = '#F97316'; k.fillRect(-4, -92, 8, 184);
    k.fillStyle = '#BFE3FF'; k.beginPath(); k.roundRect(-27, -46, 54, 82, 18); k.fill(); k.stroke();
    for (const [x, c1] of [[-12, '#2563EB'], [12, '#F97316']]) { k.fillStyle = '#FCD9B6'; k.beginPath(); k.arc(x, -10, 12, 0, 7); k.fill(); k.lineWidth = 4; k.stroke(); k.fillStyle = c1; k.beginPath(); k.arc(x, -14, 12, Math.PI, 0); k.fill(); k.stroke(); }
    k.fillStyle = '#F8FAFC'; k.beginPath(); k.arc(-22, -88, 7, 0, 7); k.arc(22, -88, 7, 0, 7); k.fill();
    return c;
  }
  function drawCar(x, y, s, now) {
    const sw = VEH.w * s * 1.35, sh = VEH.h * s * 1.12;
    g.save(); g.translate(x, y); const tilt = Math.max(-0.22, Math.min(0.22, S.vx / (P.lat * 4.5)));
    // flame
    if (S.vy > 0.5 && phase !== 'ending') { const fl = Math.min(1, S.vy / P.vmax) * sh * 0.5 * (reduced ? 1 : 0.85 + 0.15 * Math.sin(now / 50)); g.fillStyle = S.boostT > 0 ? '#22C55E' : '#F97316'; g.beginPath(); g.moveTo(-sw * 0.22, sh * 0.5); g.lineTo(0, sh * 0.5 + fl); g.lineTo(sw * 0.22, sh * 0.5); g.fill(); }
    g.rotate(tilt + (phase === 'ending' && ending !== 'win' && ending === 'boxes' ? endT * 14 : 0));
    g.drawImage(sprite, -sw / 2, -sh / 2, sw, sh);
    g.restore();
  }
  function drawEnding(x, y, s, now) {
    g.save(); g.textAlign = 'center';
    if (ending === 'win') {
      g.fillStyle = '#22C55E'; g.font = `800 ${s * 3}px "Baloo 2", sans-serif`; g.fillText(t('dc_finish') + '!', cw / 2, ch * 0.35);
    } else if (ending === 'boxes') {
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + endT * 3, d = Math.min(1, endT * 2) * s * 3; g.fillStyle = '#D6A36B'; g.strokeStyle = '#8A5A2B'; g.lineWidth = 3; g.fillRect(x + Math.cos(a) * d - s * 0.6, y + Math.sin(a) * d * 0.7 - s * 0.6, s * 1.2, s * 1.2); g.strokeRect(x + Math.cos(a) * d - s * 0.6, y + Math.sin(a) * d * 0.7 - s * 0.6, s * 1.2, s * 1.2); }
      g.font = `800 ${s * 1.7}px "Baloo 2", sans-serif`; g.fillStyle = '#FACC15'; g.fillText(t('dc_fail_boxes'), cw / 2, ch * 0.3);
    } else if (ending === 'ticket') {
      const k = Math.min(1, endT * 1.4); g.fillStyle = '#3B82F6'; g.beginPath(); g.roundRect(x - s * 3.2 + k * s * 1.6, y - s * 1.4, s * 1.6, s * 1.8, 10); g.fill();
      g.fillStyle = '#F8FAFC'; g.strokeStyle = '#142539'; g.lineWidth = 3; g.fillRect(x - s * 0.5, y - s * 1.1, s * 1.1, s * 1.4); g.strokeRect(x - s * 0.5, y - s * 1.1, s * 1.1, s * 1.4);
      g.fillStyle = '#142539'; g.font = `800 ${s * 0.9}px "Baloo 2", sans-serif`; g.fillText('P', x + s * 0.05, y - s * 0.2);
      g.font = `800 ${s * 1.7}px "Baloo 2", sans-serif`; g.fillStyle = '#FACC15'; g.fillText(t('dc_fail_ticket'), cw / 2, ch * 0.3);
    } else {
      for (let k = 0; k < 4; k++) { const a = endT * 4 + (k * Math.PI) / 2; g.fillStyle = '#FACC15'; g.font = `${s * 1.1}px sans-serif`; g.fillText('★', x + Math.cos(a) * s * 1.6, y - s * 1.9 + Math.sin(a) * s * 0.5); }
      g.font = `800 ${s * 1.7}px "Baloo 2", sans-serif`; g.fillStyle = '#FACC15'; g.fillText(t('dc_fail_dizzy'), cw / 2, ch * 0.3);
    }
    g.restore();
  }

  // frame loop via the scope (cancelled automatically on restart/exit)
  stopLoop = sc.raf((now) => { frame.dt = Math.min(0.05, (now - (frame.prev || now)) / 1000); frame.prev = now; frame(now); });
  sc.onDispose(() => { delete window.__dual; });
  setup();
  return {
    autoPause: true,
    hasStarted() { return phase !== 'setup'; },
    pause() { kb = {}; },
    resume() { lastT = performance.now(); acc = 0; },
    destroy() { phase = 'done'; },
  };
}
