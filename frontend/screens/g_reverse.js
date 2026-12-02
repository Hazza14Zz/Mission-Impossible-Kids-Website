// Reverse Brain — "do the opposite" (see games/reverse.js). Works with touch/mouse, keyboard arrows and any gamepad.
import { T, t, getLang } from '/js/i18n.js';
import { sfx } from '/js/audio.js';
import { padNav, wait } from '/js/gamekit.js';
import { makeRounds, isCorrect, passes, REVERSE_CONFIG, DIR_WORDS, ARROWS } from '/games/reverse.js';

export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const cfg = REVERSE_CONFIG[level], rounds = makeRounds(level), lang = getLang();
  let i = 0, correct = 0, wrong = 0, timeouts = 0, locked = true, qTimer = null;
  const log = [];
  window.__game = { rounds, get i() { return i; }, get locked() { return locked; } };   // read-only handle for browser tests

  function round() {
    const r = rounds[i]; locked = false;
    const useTimer = cfg.timer && !ctx.noTimers;
    root.innerHTML = `
    <div class="rv">
      <div class="dots big">${rounds.map((_, k) => `<i class="${k < i ? 'on' : k === i ? 'cur' : ''}"></i>`).join('')}</div>
      ${useTimer ? '<div class="tbar"><i id="tbar" style="width:100%"></i></div>' : ''}
      <p class="rv-q ${r.rule}">${T(r.rule === 'same' ? 'rv_q_same' : 'rv_q_opp')}</p>
      <div class="rv-main">
        <div class="rv-card ${r.rule}" dir="ltr">${r.show === 'arrow' ? `<span class="rv-arrow">${ARROWS[r.dir]}</span>` : `<span class="rv-word" lang="${lang}">${DIR_WORDS[r.dir][lang]}</span>`}</div>
        <div class="pad rv-pad" dir="ltr" aria-label="controls">
          <button class="pbtn up" data-k="up" aria-label="up">▲</button>
          <button class="pbtn left" data-k="left" aria-label="left">◀</button>
          <button class="pbtn right" data-k="right" aria-label="right">▶</button>
          <button class="pbtn down" data-k="down" aria-label="down">▼</button>
        </div>
      </div>
      ${cfg.switchRule ? `<p class="rv-legend"><b class="opposite">■ ${T('rv_blue')}</b> <b class="same">■ ${T('rv_green')}</b></p>` : ''}
    </div>`;
    root.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); answer(b.dataset.k); }));
    if (useTimer) {
      const bar = root.querySelector('#tbar'); let elapsed = 0, last = performance.now();
      qTimer = sc.interval(() => {
        const n = performance.now(); if (!clock.paused) elapsed += n - last; last = n;
        bar.style.width = Math.max(0, 100 - (elapsed / (cfg.timer * 1000)) * 100) + '%';
        if (elapsed >= cfg.timer * 1000 && !locked) answer(null);
      }, 60);
    }
  }
  async function answer(picked) {
    if (locked || clock.paused) return; locked = true;
    if (qTimer) { sc.clear(qTimer); qTimer = null; }
    const r = rounds[i], ok = picked != null && isCorrect(r, picked);
    if (picked == null) timeouts++;
    if (ok) correct++; else wrong++;
    log.push({ dir: r.dir, rule: r.rule, picked });
    root.querySelectorAll('.pbtn').forEach((b) => { if (b.dataset.k === r.answer) b.classList.add('is-ok'); else if (b.dataset.k === picked) b.classList.add('is-bad'); });
    if (ok) sfx.good(); else sfx.bad();
    const fb = document.createElement('div'); fb.className = 'gl-fb ' + (ok ? 'ok' : 'no'); fb.textContent = ok ? '✓' : picked == null ? '⏱' : '✗';
    root.querySelector('.rv').appendChild(fb);
    if (!(await wait(ctx, ok ? 700 : 1300))) return;
    if (++i >= rounds.length) {
      const pass = passes(level, correct), ms = clock.now();
      ctx.finish({ status: pass ? 'pass' : 'fail', reason: pass ? null : 'wrong_answer', duration_ms: Math.round(ms),
        stats: { correct, wrong, total: rounds.length, timeouts, need: cfg.pass, level, log },
        lines: [t('res_correct', { n: correct, total: rounds.length }), t('gl_need', { n: cfg.pass })] });
    } else round();
  }
  const keymap = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  sc.on(document, 'keydown', (e) => { const k = keymap[e.key]; if (k) { e.preventDefault(); if (!e.repeat) answer(k); } });
  padNav(sc, (dir) => answer(dir), { repeatMs: 100000 });   // one answer per D-pad press, no auto-repeat
  clock.start(); round();
  return {};
}
