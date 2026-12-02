// Physical challenges (Impossible Tower, Mini Engineer). The website runs the timer and instructions;
// a volunteer confirms the real-world result. Nothing here pretends to detect the physical outcome.
import { T, t, getLang } from '/js/i18n.js';
import { icon } from '/js/icons.js';
import { sfx } from '/js/audio.js';
import { fmtTime } from '/js/gamekit.js';

const cupRow = (n, y, x0, w) => Array.from({ length: n }, (_, k) => `<path d="M${x0 + k * w + 3} ${y}h${w - 6}l-4 22h${-(w - 14)}z" fill="${['#EC4899', '#2563EB', '#FACC15', '#22C55E'][(k + y) % 4]}" stroke="#142539" stroke-width="2.4" stroke-linejoin="round"/>`).join('');
function pyramid(rows, anim) {
  const w = 36, W = rows * w + 10;
  const parts = [];
  for (let r = 0; r < rows; r++) {
    const n = rows - r, y = 12 + r * 26, x0 = 5 + (r * w) / 2;
    parts.push(`<g class="prow ${anim ? 'anim' : ''}" style="--d:${(rows - 1 - r) * 0.9}s">${cupRow(n, y, x0, w)}</g>`);
  }
  return `<svg viewBox="0 0 ${W} ${rows * 26 + 20}" class="pyr" aria-hidden="true">${parts.join('')}</svg>`;
}
const bridge = (kind) => ({
  flat: `<svg viewBox="0 0 120 70"><path d="M10 40h28v22H10zM82 40h28v22H82z" fill="#EC4899" stroke="#142539" stroke-width="2.4"/><path d="M26 34h68v5H26z" fill="#F8FAFC" stroke="#142539" stroke-width="2.4"/></svg>`,
  fold: `<svg viewBox="0 0 120 70"><path d="M10 40h28v22H10zM82 40h28v22H82z" fill="#EC4899" stroke="#142539" stroke-width="2.4"/><path d="M24 36l6-10 6 10 6-10 6 10 6-10 6 10 6-10 6 10 6-10 6 10" fill="none" stroke="#142539" stroke-width="3" stroke-linejoin="round"/><path d="M24 36h72" stroke="#F8FAFC" stroke-width="5"/></svg>`,
  tube: `<svg viewBox="0 0 120 70"><path d="M10 40h28v22H10zM82 40h28v22H82z" fill="#EC4899" stroke="#142539" stroke-width="2.4"/><rect x="24" y="26" width="72" height="14" rx="7" fill="#F8FAFC" stroke="#142539" stroke-width="2.4"/><circle cx="96" cy="33" r="5" fill="#E2E8F0" stroke="#142539" stroke-width="2"/></svg>`,
}[kind]);
const REQUIRED = { easy: 2, medium: 4, hard: 6 };

export default function mount(root, ctx) {
  const { sc, level, clock, id } = ctx;
  const tower = id === 'tower';
  const total = tower ? (ctx.settings.tower_seconds?.[level] ?? { easy: 90, medium: 120, hard: 150 }[level]) : (ctx.settings.engineer_seconds ?? 60);
  const rows = level === 'easy' ? 3 : 4;
  const required = REQUIRED[level];
  let phase = 'ready', left = total * 1000, last = 0, running = false, retries = 0, locked = false, phaseHard = 'build', objects = required, hintShown = false, solutionShown = false, stable = 0;

  function ui() {
    root.innerHTML = `
    <div class="physical">
      <div class="ph-left">
        <h3>${T(tower ? 'tw_goal_' + level : 'en_goal')}</h3>
        <div class="ph-visual">${tower ? pyramid(rows, phase === 'ready' || phase === 'running') : `<div class="bridges"><figure>${bridge('flat')}<figcaption>${T('en_ex_flat')}</figcaption></figure><figure>${bridge('fold')}<figcaption>${T('en_ex_fold')}</figcaption></figure><figure>${bridge('tube')}<figcaption>${T('en_ex_tube')}</figcaption></figure></div>`}</div>
        <ul class="mats"><li>${icon('tools')} ${T(tower ? 'tw_mats' : 'en_mats')}</li>${tower ? '' : `<li>${icon('target')} ${T('en_need', { n: required })}</li>`}</ul>
        ${tower && level === 'hard' ? `<div class="phases"><span class="chip ${phaseHard === 'build' ? 'cur' : ''}">1 ${T('tw_phase_build')}</span><span class="chip ${phaseHard === 'stable' ? 'cur' : ''}">2 ${T('tw_phase_stable')}</span><span class="chip ${phaseHard === 'dismantle' ? 'cur' : ''}">3 ${T('tw_phase_dismantle')}</span></div>` : ''}
        ${!tower ? `<div class="en-help"><button class="btn small ghost-dark" id="hintb">${icon('bulb')} ${T('hint')}</button><p id="hinttxt" class="hint" ${hintShown ? '' : 'hidden'}>${T('en_hint')}</p></div>` : ''}
      </div>
      <div class="ph-center">
        <div class="bigclock ${left < 10000 && running ? 'low' : ''} ${phase === 'timeup' ? 'up' : ''}" id="clock">${phase === 'timeup' ? T('ph_timeup') : fmtTime(left)}</div>
        ${stable ? `<div class="stable">${T('ph_stable')} <b>${stable}</b></div>` : ''}
        <div class="ph-btns">
          <button class="btn yellow xl" id="startb" ${phase === 'ready' ? '' : 'disabled'}>▶ ${T('ph_start')}</button>
          <button class="btn ghost-dark" id="pauseb" ${phase === 'running' || phase === 'paused' ? '' : 'disabled'}>${T(phase === 'paused' ? 'resume' : 'ph_pause_timer')}</button>
        </div>
        ${solutionShown ? `<div class="solution"><b>${T('en_solution')}</b>${bridge('fold')}<p>${T('en_solution_text')}</p></div>` : ''}
      </div>
      <div class="ph-vol panel-dark">
        <h3>${icon('shield')} ${T('ph_volunteer')}</h3>
        <p class="hint">${T('ph_vol_note')}</p>
        ${tower ? `<div class="vrow"><button class="btn small ghost" id="stab" ${phase === 'running' || phase === 'paused' || phase === 'timeup' ? '' : 'disabled'}>${T('ph_stab_btn')}</button>${level === 'hard' ? `<button class="btn small ghost" id="nextphase">${T('ph_next_phase')}</button>` : ''}</div>` : `<label class="vrow">${T('en_supported')} <span class="stepper"><button id="om">−</button><b id="ov">${objects}</b><button id="op">+</button></span></label>`}
        <div class="vrow"><button class="btn green" id="pass">✓ ${T('ph_passed')}</button>
          <select id="reason" class="field" aria-label="${t('ph_reason')}"><option value="">${t('ph_reason')}</option>${(tower ? ['tower_collapsed', 'time_expired', 'other'] : ['bridge_load', 'time_expired', 'other']).map((r) => `<option value="${r}">${t('reason_' + r)}</option>`).join('')}</select>
          <button class="btn orange" id="fail">✗ ${T('ph_failed')}</button></div>
        <div class="vrow"><button class="btn small ghost" id="retry">↺ ${T('ph_retry')}</button><button class="btn small ghost" id="skip">${T('ph_skip')}</button><button class="btn small ghost" id="cancel">${T('ph_cancel')}</button></div>
        <p class="ver">${T('ph_verif')}: <b>${T('ver_volunteer')}</b></p>
      </div>
    </div>`;
    wire();
  }
  const clockEl = () => root.querySelector('#clock');
  function wire() {
    const q = (s) => root.querySelector(s);
    q('#startb').onclick = start;
    q('#pauseb').onclick = () => { if (phase === 'running') { phase = 'paused'; running = false; } else if (phase === 'paused') { phase = 'running'; running = true; last = performance.now(); } sfx.click(); ui(); };
    q('#pass').onclick = () => conclude('pass');
    q('#fail').onclick = () => conclude('fail');
    q('#retry').onclick = () => guard(async () => { retries++; phase = 'ready'; running = false; left = total * 1000; phaseHard = 'build'; stable = 0; locked = false; ui(); });
    q('#skip').onclick = () => guard(() => { ctx.finish({ status: 'skipped', verification: 'skipped', stats: { retries } }); });
    q('#cancel').onclick = () => guard(() => { ctx.finish({ status: 'cancelled', verification: 'cancelled', stats: { retries } }); });
    if (tower) {
      q('#stab').onclick = () => { if (stable) return; stable = 3; ui(); const id = sc.interval(() => { stable--; sfx.tick(); if (stable <= 0) { sc.clear(id); stable = 0; sfx.good(); phaseHard = level === 'hard' ? 'dismantle' : phaseHard; } ui(); }, 1000); };
      const np = q('#nextphase'); if (np) np.onclick = () => { phaseHard = phaseHard === 'build' ? 'stable' : phaseHard === 'stable' ? 'dismantle' : 'dismantle'; ui(); };
    } else {
      q('#om').onclick = () => { objects = Math.max(0, objects - 1); q('#ov').textContent = objects; };
      q('#op').onclick = () => { objects = Math.min(12, objects + 1); q('#ov').textContent = objects; };
      q('#hintb').onclick = () => { hintShown = true; q('#hinttxt').hidden = false; sfx.good(); };
    }
  }
  function start() { phase = 'running'; running = true; last = performance.now(); sfx.go(); clock.start(); ui(); }
  // volunteer actions require the PIN once (the result must come from a volunteer, not from a tap by a child)
  async function guard(fn) {
    if (locked) return;
    if (!(await ctx.requireVolunteer())) return;
    locked = true; await fn(); if (!ctx.sc.dead) locked = false;
  }
  function conclude(status) {
    guard(async () => {
      const reason = root.querySelector('#reason').value || null;
      const stats = tower ? { level, retries, seconds_used: Math.round(clock.now() / 1000), dismantle: level === 'hard' } : { level, retries, objects, required, seconds_used: Math.round(clock.now() / 1000) };
      if (status === 'pass' && !tower && objects < required) { status = 'fail'; }       // fewer objects than required cannot pass
      locked = true;
      ctx.finish({ status, reason: status === 'fail' ? (reason || (phase === 'timeup' ? 'time_expired' : tower ? 'tower_collapsed' : 'bridge_load')) : null, verification: 'volunteer', stats, duration_ms: Math.round(clock.now()),
        lines: tower ? [t('ph_verif') + ': ' + t('ver_volunteer')] : [t('en_supported') + ': ' + objects + ' / ' + required, t('ph_verif') + ': ' + t('ver_volunteer')],
        note: tower ? '' : t('en_solution') + ': ' + t('en_solution_text') });
    });
  }
  // countdown loop (pausable via the shell pause, the timer pause, and window blur)
  sc.interval(() => {
    if (!running || clock.paused) { last = performance.now(); return; }
    const n = performance.now(); left -= n - last; last = n;
    if (left <= 0) { left = 0; running = false; phase = 'timeup'; sfx.lose(); ui(); return; }
    const el = clockEl(); if (el) { el.textContent = fmtTime(left); el.classList.toggle('low', left < 10000); }
  }, 200);
  ui();
  return { autoPause: true, hasStarted: () => phase !== 'ready' || retries > 0 };
}
