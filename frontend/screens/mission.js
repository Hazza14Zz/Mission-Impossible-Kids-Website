// Mission shell: briefing -> game -> result. Every game is a module exporting default mount(root, ctx).
import { T, A, t, getLang } from '/js/i18n.js';
import { S, eff, difficulty, summary, targetReached, refreshAgent } from '/js/state.js';
import { patch } from '/js/api.js';
import { icon } from '/js/icons.js';
import { scope } from '/js/util.js';
import { modal, toast, confetti, requireVolunteer } from '/js/ui.js';
import { sfx } from '/js/audio.js';
import { art } from '/js/art.js';
import { recordAttempt, beginAttempt, endAttempt } from '/js/record.js';
import { MISSION_BY_ID } from '/games/missions.js';

const STEP_ICONS = {
  reverse: ['arrow', 'mirror', 'flag'], glitch: ['eye', 'glitch', 'check'], secret: ['cipher', 'lock', 'badge'],
  detective: ['image', 'detective', 'check'], memory: ['memory', 'eye', 'target'], robot: ['clipboard', 'robot', 'bolt'],
  tower: ['tools', 'tower', 'clock'], dual: ['team', 'bolt', 'flag'], engineer: ['tools', 'bridge', 'clock'], sound: ['sound', 'eye', 'check'],
};
const PHYSICAL = ['tower', 'engineer'];
const MODULES = {
  reverse: () => import('/screens/g_reverse.js'), glitch: () => import('/screens/g_glitch.js'), secret: () => import('/screens/g_secret.js'),
  detective: () => import('/screens/g_detective.js'), memory: () => import('/screens/g_memory.js'), robot: () => import('/screens/g_robot.js'),
  tower: () => import('/screens/g_physical.js'), engineer: () => import('/screens/g_physical.js'), sound: () => import('/screens/g_sound.js'),
  dual: () => import('/screens/g_dual.js'),
};
const REASONS = { reverse: 'time_expired', glitch: 'wrong_answer' };

export default function mission(root, { params, sc, go }) {
  const id = params[0], m = MISSION_BY_ID[id];
  if (!m) { go('wheel'); return {}; }
  if (!S.agent) { go('start'); return {}; }
  if (m.team && !S.team) { go('team/' + id); return {}; }
  let level = difficulty(), phase = 'brief', gameSc = null, game = null, attempt = null, finished = false, visitTries = 0, exiting = false;
  const clock = makeClock();
  const name = () => (getLang() === 'ar' ? m.ar : m.en);
  const started = () => (game && game.hasStarted ? game.hasStarted() : true);   // leaving before the real start records nothing
  const discard = () => { finished = true; game?.destroy?.(); gameSc && gameSc.dispose(); endAttempt(); attempt = null; };

  // ---------------------------------------------------------------- briefing
  function brief() {
    phase = 'brief'; endAttempt();
    const ic = STEP_ICONS[id];
    root.innerHTML = `
    <section class="brief" style="--c:${m.color}">
      <div class="brief-art"><div class="disc">${icon(m.icon)}</div><span class="chip">${T(m.team ? 'kind_team' : 'kind_' + m.kind)}</span></div>
      <div class="panel brief-main">
        <h1>${name()}</h1>
        <p class="tagline">${T('m_' + id + '_tag')}</p>
        <ol class="steps">${[1, 2, 3].map((n, i) => `<li style="--d:${i * 1.2}s"><span class="si">${icon(ic[i])}</span><span>${T('m_' + id + '_s' + n)}</span></li>`).join('')}</ol>
        ${m.team ? `<div class="callout">${T('dual_brief_note')} <button class="linkbtn" data-act="ctrl">${T('controller_setup')}</button></div>` : ''}
        <div class="lvlsel"><span class="lbl">${T('difficulty')}</span><div class="seg" id="lvl">${['easy', 'medium', 'hard'].map((d) => `<button data-l="${d}" aria-pressed="${d === level}">${T('diff_' + d)}</button>`).join('')}</div></div>
        <div class="brief-btns">
          <button class="btn yellow xl" data-act="start">${T('start')}</button>
          <button class="btn ghost-dark" data-act="skip">${T('skip_mission')}</button>
          <button class="btn ghost-dark" data-act="back">${T('back_wheel')}</button>
        </div>
      </div>
    </section>`;
    import('/js/i18n.js').then((i) => i.applyI18n(root));
  }
  sc.delegate(root, 'click', '#lvl button', async (e, b) => {
    level = b.dataset.l; sfx.click();
    root.querySelectorAll('#lvl button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.l === level));
    try { await patch('/api/agents/' + S.agent.id, { difficulty: level }); await refreshAgent(); } catch { /* keep local */ }
  });
  sc.delegate(root, 'click', '[data-act]', async (e, b) => {
    const a = b.dataset.act; sfx.click();
    if (phase === 'brief') {
      if (a === 'start') play();
      if (a === 'back') go('wheel');
      if (a === 'ctrl') go('controllers/' + id);
      if (a === 'skip') {
        if (!(await requireVolunteer())) return;
        await save({ status: 'skipped', verification: 'skipped', stats: {}, duration_ms: 0 }, true);
        go('wheel');
      }
    }
  });

  // ---------------------------------------------------------------- clock (pausable)
  function makeClock() {
    const c = { acc: 0, t0: 0, running: false, paused: false,
      start() { c.acc = 0; c.t0 = performance.now(); c.running = true; c.paused = false; },
      now() { return c.acc + (c.running && !c.paused ? performance.now() - c.t0 : 0); },
      pause() { if (c.running && !c.paused) { c.acc += performance.now() - c.t0; c.paused = true; } },
      resume() { if (c.running && c.paused) { c.t0 = performance.now(); c.paused = false; } },
      stop() { const v = c.now(); c.running = false; return v; } };
    return c;
  }

  // ---------------------------------------------------------------- play
  async function play() {
    phase = 'play'; finished = false; exiting = false;
    gameSc && gameSc.dispose(); gameSc = scope();
    attempt = beginAttempt(id, level);
    visitTries++;
    root.innerHTML = `
    <section class="playscr" style="--c:${m.color}">
      <div class="gamebar">
        <button class="btn small yellow" data-g="home">🏠 ${T('home_btn')}</button>
        <button class="btn small ghost-dark" data-g="exit">${T('exit')}</button>
        <button class="btn small ghost-dark" data-g="restart">${T('restart')}</button>
        <button class="btn small ghost-dark" data-g="pause" id="pausebtn">${T('pause')}</button>
        <span class="gname">${name()}</span>
      </div>
      <div class="gamearea" id="gamearea"></div>
      <div class="pause-ov" id="pause-ov" hidden><div class="panel center"><h2>${T('paused')}</h2><button class="btn yellow xl" data-g="resume">${T('resume')}</button></div></div>
    </section>`;
    import('/js/i18n.js').then((i) => i.applyI18n(root));
    clock.start();
    const ctx = {
      sc: gameSc, level, settings: S.settings, clock, id, mission: m,
      noTimers: !!eff('no_timers'), agentId: S.agent.id, team: S.team,
      finish: (r) => finish(r), requireVolunteer, toast, go, lang: getLang,
    };
    try {
      const mod = await MODULES[id]();
      if (gameSc.dead) return;
      game = await mod.default(root.querySelector('#gamearea'), ctx) || {};
      import('/js/i18n.js').then((i) => i.applyI18n(root));
    } catch (e) { console.error(e); toast(t('err_load'), 'bad'); phase = 'brief'; brief(); }
  }
  const pauseOv = () => root.querySelector('#pause-ov');
  function pause() { if (phase !== 'play' || finished) return; clock.pause(); game?.pause?.(); const o = pauseOv(); o && (o.hidden = false); }
  function resume() { clock.resume(); game?.resume?.(); const o = pauseOv(); o && (o.hidden = true); }
  sc.delegate(root, 'click', '[data-g]', async (e, b) => {
    sfx.click();
    const g = b.dataset.g;
    if (g === 'pause') pause();
    if (g === 'resume') resume();
    if (g === 'restart') { if (!finished) { gameSc.dispose(); endAttempt(); play(); } }
    if (g === 'home') { if (!finished) pause(); if (await confirmExit()) { exiting = true; if (!finished) { started() ? await finish({ status: 'cancelled', verification: 'cancelled', stats: {} }, true) : discard(); } go(''); } else resume(); }
    if (g === 'exit') { if (!finished) pause(); if (await confirmExit()) { exiting = true; if (!finished) { started() ? await finish({ status: 'cancelled', verification: 'cancelled', stats: {} }, true) : discard(); } go('wheel'); } else resume(); }
  });
  // pause automatically when the window loses focus (a child alt-tabbing, a popup, a controller dialog)
  sc.on(window, 'blur', () => { if (phase === 'play' && game && game.autoPause !== false) pause(); });
  sc.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
  async function confirmExit() {
    return modal({ title: T('exit_title'), body: `<p>${T('exit_text')}</p>`, actions: [{ label: 'keep_playing', kind: 'yellow', value: false }, { label: 'exit', kind: 'ghost-dark', value: true }] });
  }

  // ---------------------------------------------------------------- finish + save
  async function save(r, silent) {
    const dur = r.duration_ms ?? Math.round(clock.stop());
    const body = { ...(attempt || beginAttempt(id, level)), ended_at: Date.now(), duration_ms: dur, stats: r.stats || {}, status: r.status, verification: r.verification || 'auto', reason: r.reason || null };
    if (r.status === 'skipped' && !attempt) body.started_at = Date.now();
    try { await recordAttempt(body); }
    catch (e) { if (!silent) toast(e.offline ? t('saved_locally') : e.message, e.offline ? '' : 'bad'); }
    endAttempt(); attempt = null;
  }
  async function finish(r, silent = false) {
    if (finished) return; finished = true;
    game?.destroy?.(); gameSc && gameSc.dispose();
    const dur = Math.round(clock.stop());
    r = { ...r, duration_ms: r.duration_ms ?? dur };
    await save(r, silent);
    if (silent || sc.dead) return;
    result(r);
  }

  // ---------------------------------------------------------------- result
  function result(r) {
    phase = 'result';
    const ok = r.status === 'pass';
    const reached = targetReached();
    const lines = (r.lines || []).map((l) => `<li>${l}</li>`).join('');
    root.innerHTML = `
    <section class="resultscr ${ok ? 'win' : 'try'}" style="--c:${m.color}">
      <div class="res-art ${ok ? 'cheer' : 'dizzy'}">${ok ? art('agent') : art('robot')}${ok ? '' : '<div class="stars">✦ ✧ ✦</div>'}</div>
      <div class="panel res-main">
        <h1>${T(ok ? 'res_win' : 'res_try')}</h1>
        <p class="big">${T(ok ? 'res_win_text' : 'res_try_text')}</p>
        ${r.note ? `<p class="note">${r.note}</p>` : ''}
        ${lines ? `<ul class="reslines">${lines}</ul>` : ''}
        <div class="res-meta">${S.team && m.team ? `<span class="chip">${T('team_result')}</span>` : ''}<span class="chip">${T('ver_' + (r.verification || 'auto'))}</span><span class="chip">${T('attempt_n', { n: visitTries })}</span></div>
        ${reached ? `<div class="callout ok">${T('target_reached')}</div>` : ''}
        <div class="res-btns">
          ${r.status === 'pass' || r.status === 'fail' ? `<button class="btn yellow xl" data-r="retry">${T('try_again')}</button>` : ''}
          <button class="btn blue xl" data-r="next">${T('next_mission')}</button>
          <button class="btn ${reached ? 'green' : 'ghost-dark'} xl" data-r="report">${T('finish_report')}</button>
          <button class="btn ghost-dark xl" data-r="home">🏠 ${T('home_btn')}</button>
        </div>
      </div>
    </section>`;
    import('/js/i18n.js').then((i) => i.applyI18n(root));
    if (ok) { sfx.win(); confetti(); } else sfx.lose();
  }
  sc.delegate(root, 'click', '[data-r]', (e, b) => {
    const a = b.dataset.r; sfx.click();
    if (a === 'retry') play();
    if (a === 'next') go('wheel');
    if (a === 'report') go('session');
    if (a === 'home') go('');
  });

  brief();
  return {
    // Leaving mid-game by any route other than Exit is a technical interruption, never a failure.
    dispose() { if (phase === 'play' && !finished && !exiting && attempt && !started()) { endAttempt(); } else if (phase === 'play' && !finished && !exiting && attempt) { const a = { ...attempt, ended_at: Date.now(), duration_ms: Math.round(clock.stop()), stats: {}, status: 'interrupted', verification: 'technical', reason: 'technical' }; recordAttempt(a).catch(() => {}); endAttempt(); } gameSc && gameSc.dispose(); },
    async canLeave() { if (phase !== 'play' || finished) return true; pause(); const ok = await confirmExit(); if (ok) { exiting = true; started() ? await finish({ status: 'cancelled', verification: 'cancelled', stats: {} }, true) : discard(); } else resume(); return ok; },
  };
}
