import { T, t, getLang, tn } from '/js/i18n.js';
import { colorShape } from '/js/art.js';
import { sfx } from '/js/audio.js';
import { wait } from '/js/gamekit.js';
import { INKS, makeQuestions, isCorrect, inkHex, GLITCH_CONFIG, passes } from '/games/glitch.js';

export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const lang = getLang();                     // word language is fixed for this attempt; UI text can still switch
  const cfg = GLITCH_CONFIG[level];
  const qs = makeQuestions(level);
  let mode = null, i = 0, correct = 0, wrong = 0, timeouts = 0, helper = false, locked = false, log = [], qTimer = null;

  function pickMode() {
    root.innerHTML = `<div class="glitch center-col"><h2>${T('gl_mode_title')}</h2>
      <div class="row"><button class="btn yellow xl" data-m="read">${T('gl_mode_read')}</button><button class="btn blue xl" data-m="match">${T('gl_mode_match')}</button></div></div>`;
    root.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { mode = b.dataset.m; sfx.click(); clock.start(); question(); }));
  }
  const word = (name) => INKS[name][lang];
  function question() {
    const q = qs[i]; locked = false;
    qTimer && sc.clear(qTimer); qTimer = null;        // a redraw (Shape helper) must not leave the old countdown running
    const useTimer = cfg.timer && !ctx.noTimers;
    root.innerHTML = `
    <div class="glitch">
      <div class="gl-top"><div class="dots big">${qs.map((_, k) => `<i class="${k < i ? 'on' : k === i ? 'cur' : ''}"></i>`).join('')}</div>
        <button class="chip toggle" id="helper" aria-pressed="${helper}">${T('gl_helper')}</button></div>
      ${useTimer ? `<div class="tbar"><i id="tbar" style="width:100%"></i></div>` : ''}
      <p class="gl-q">${T(mode === 'read' ? 'gl_q_read' : 'gl_q_match')}</p>
      <div class="gl-word" ${mode === 'read' ? `lang="${lang}"` : ''} style="color:${inkHex(q.ink)}">
        ${mode === 'read' ? word(q.word) : colorShape(INKS[q.ink].shape, inkHex(q.ink), 'big-shape')}
        ${helper ? `<span class="helper-shape">${colorShape(INKS[q.ink].shape, '#F8FAFC', 'mini')}</span>` : ''}
      </div>
      <div class="gl-ans">${q.options.map((o) => `<button class="ansbtn" data-o="${o}" style="--ink:${inkHex(o)}">
        ${helper || mode === 'match' ? colorShape(INKS[o].shape, '#F8FAFC', 'mini') : ''}${mode === 'read' ? `<span lang="${lang}">${word(o)}</span>` : ''}</button>`).join('')}</div>
    </div>`;
    root.querySelector('#helper').onclick = () => { if (locked) return; helper = !helper; question_redraw(); };
    root.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => answer(b.dataset.o, b)));
    if (useTimer) {
      const bar = root.querySelector('#tbar'); let t0 = 0, elapsed = 0, last = performance.now();
      qTimer = sc.interval(() => {
        const n = performance.now(); if (!clock.paused) elapsed += n - last; last = n;
        bar.style.width = Math.max(0, 100 - (elapsed / (cfg.timer * 1000)) * 100) + '%';
        if (elapsed >= cfg.timer * 1000 && !locked) { sc.clear(qTimer); answer(null); }
      }, 60);
    }
  }
  function question_redraw() { const keepLocked = locked; question(); }   // re-render the same question with the helper toggled
  async function answer(picked, btn) {
    if (locked || clock.paused) return; locked = true;
    qTimer && sc.clear(qTimer);
    const q = qs[i], ok = picked != null && isCorrect(q, picked);
    if (picked == null) timeouts++;
    ok ? correct++ : wrong++;
    log.push({ word: q.word, ink: q.ink, picked });
    root.querySelectorAll('.ansbtn').forEach((b) => { if (b.dataset.o === q.answer) b.classList.add('right'); else if (b === btn) b.classList.add('wrong'); b.disabled = true; });
    ok ? sfx.good() : sfx.bad();
    const fb = document.createElement('div'); fb.className = 'gl-fb ' + (ok ? 'ok' : 'no'); fb.textContent = ok ? '✓' : picked == null ? '⏱' : '✗';
    root.querySelector('.glitch').appendChild(fb);
    if (!(await wait(ctx, 950))) return;
    if (++i >= qs.length) {
      const pass = passes(level, correct), ms = clock.now();
      ctx.finish({ status: pass ? 'pass' : 'fail', reason: pass ? null : 'wrong_answer', duration_ms: Math.round(ms),
        stats: { correct, wrong, total: qs.length, timeouts, mode, helper, need: cfg.pass, log },
        lines: [t('res_correct', { n: correct, total: qs.length }), t('gl_need', { n: cfg.pass })] });
    } else question();
  }
  pickMode();
  return {};
}
