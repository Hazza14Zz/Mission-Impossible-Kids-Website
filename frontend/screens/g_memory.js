import { T, t, getLang } from '/js/i18n.js';
import { art } from '/js/art.js';
import { sfx } from '/js/audio.js';
import { wait } from '/js/gamekit.js';
import { makeRound, MEMORY_CONFIG, MEMORY_NAMES } from '/games/memory.js';

export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const cfg = MEMORY_CONFIG[level];
  const secs = Math.max(2, Math.min(30, +ctx.settings.memory_seconds?.[level] || cfg.seconds));
  let r = 0, correct = 0, wrong = 0, locked = false, log = [];
  const cell = (o, extra = '') => `<div class="mem-obj ${extra}" data-o="${o}">${art(o)}<small>${MEMORY_NAMES[o][getLang()]}</small></div>`;
  const grid = (cols, items) => `<div class="mem-grid" style="--cols:${cols}">${items}</div>`;
  const cols = (n) => (n <= 4 ? 4 : n <= 6 ? 3 : 4);

  async function round() {
    const R = makeRound(level, Math.random, { seconds: secs });
    locked = false; window.__game = { R };
    const frame = (inner, msg, extra = '') => { root.innerHTML = `<div class="memory"><div class="mem-top"><div class="dots big">${Array.from({ length: cfg.rounds }, (_, k) => `<i class="${k < r ? 'on' : k === r ? 'cur' : ''}"></i>`).join('')}</div><span class="banner" id="mmsg">${msg}</span><span class="bigcount" id="bc"></span></div>${inner}</div>`; };
    // 1) memorize
    frame(grid(cols(R.shown.length), R.shown.map((o) => cell(o)).join('')), T('mem_look'));
    const bc = () => root.querySelector('#bc');
    for (let s = R.seconds; s > 0; s--) { if (bc()) bc().textContent = s; sfx.tick(); if (!(await wait(ctx, 1000))) return; }
    // 2) hide
    frame(grid(cols(R.shown.length), R.shown.map(() => `<div class="mem-obj hidden"><i>?</i></div>`).join('')), T('mem_hidden'));
    if (!(await wait(ctx, 1400))) return;
    // 3) one disappears, others come back in the same places
    const same = R.shown.map((o) => (o === R.missing ? `<div class="mem-obj gone"><i>?</i></div>` : cell(o))).join('');
    frame(grid(cols(R.shown.length), same) + `<div class="mem-ask"><h3>${T('mem_what')}</h3><div class="mem-opts">${R.options.map((o) => `<button class="opt art-opt" data-o="${o}">${art(o)}<span>${MEMORY_NAMES[o][getLang()]}</span></button>`).join('')}</div></div>`, T('mem_gone'));
    root.querySelectorAll('.opt').forEach((b) => (b.onclick = () => pick(b, R)));
  }
  async function pick(btn, R) {
    if (locked || clock.paused) return; locked = true;
    const ok = btn.dataset.o === R.missing; ok ? correct++ : wrong++; log.push({ missing: R.missing, picked: btn.dataset.o });
    root.querySelectorAll('.opt').forEach((b) => { b.disabled = true; if (b.dataset.o === R.missing) b.classList.add('right'); });
    if (!ok) btn.classList.add('wrong');
    const gone = root.querySelector('.mem-obj.gone'); if (gone) { gone.innerHTML = art(R.missing); gone.classList.add('reveal'); }
    ok ? sfx.good() : sfx.bad();
    if (!(await wait(ctx, 1500))) return;
    if (++r >= cfg.rounds) {
      const pass = correct >= cfg.pass, ms = clock.now();
      ctx.finish({ status: pass ? 'pass' : 'fail', reason: pass ? null : 'wrong_answer', duration_ms: Math.round(ms), stats: { correct, wrong, total: cfg.rounds, objects: cfg.objects, seconds: secs, log }, lines: [t('res_correct', { n: correct, total: cfg.rounds })] });
    } else round();
  }
  clock.start(); round();
  return {};
}
