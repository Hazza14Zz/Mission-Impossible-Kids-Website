import { T, t, getLang } from '/js/i18n.js';
import { art } from '/js/art.js';
import { icon } from '/js/icons.js';
import { sfx } from '/js/audio.js';
import { wait } from '/js/gamekit.js';
import { confetti } from '/js/ui.js';
import { pickPuzzle, encode, reference, ALPHA, hintFor } from '/games/secret.js';

const GAP = { shapes: 'sec_rule_shapes', symbols: 'sec_rule_symbols', numbers: 'sec_rule_numbers', shift: 'sec_rule_shift' };
export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const lang = getLang();                       // puzzle language is fixed for this attempt
  const p = pickPuzzle(level, lang);
  const clues = encode(p), ref = reference(p), alpha = ALPHA[p.lang];
  const rtl = p.lang === 'ar';
  // read-only handle used by the automated browser tests
  window.__game = { answer: p.answer, puzzle: p };
  let entered = Array(p.answer.length).fill(''), cursor = 0, wrong = 0, hints = 0, submits = 0, done = false, hintIdx = -1;

  const clueHtml = (c) => c.type === 'icon' ? `<span class="clue">${art(c.value)}</span>` : `<span class="clue txt">${c.value}</span>`;
  const refHtml = ref ? `<div class="refkey">${ref.map((r) => `<span class="refitem"><span class="clue sm">${art(r.icon)}</span><b lang="${p.lang}">${r.letter}</b></span>`).join('')}</div>`
    : `<div class="refrule">${T(GAP[p.method])}<div class="strip" lang="${p.lang}" dir="${rtl ? 'rtl' : 'ltr'}">${alpha.map((l, k) => `<span><small>${k + 1}</small>${l}</span>`).join('')}</div></div>`;
  root.innerHTML = `
  <div class="secret">
    <div class="sec-left">
      <div class="safe" id="safe"><div class="safe-door"><div class="dial"><i></i></div><div class="handle"></div></div><div class="badge-reveal" id="reveal">${art('star')}</div></div>
      <div class="pw" id="pw" dir="${rtl ? 'rtl' : 'ltr'}" lang="${p.lang}">${entered.map((_, k) => `<span class="slot" data-k="${k}"></span>`).join('')}</div>
      <div class="pw-actions">
        <button class="btn small ghost-dark" id="back">⌫ ${T('delete')}</button>
        <button class="btn small ghost-dark" id="hint">${icon('bulb')} ${T('hint')}</button>
        <button class="btn yellow" id="open">${icon('lock')} ${T('sec_open')}</button>
      </div>
    </div>
    <div class="sec-right">
      <div class="msgbox" dir="${rtl ? 'rtl' : 'ltr'}"><p class="lbl">${T('sec_message')}</p><div class="clues">${clues.map(clueHtml).join('')}</div></div>
      ${refHtml}
      <div class="keys" dir="${rtl ? 'rtl' : 'ltr'}" lang="${p.lang}">${alpha.map((l) => `<button class="key" data-l="${l}">${l}</button>`).join('')}</div>
    </div>
  </div>`;
  const pw = root.querySelector('#pw');
  function paint() {
    pw.querySelectorAll('.slot').forEach((s, k) => { s.textContent = entered[k] || ''; s.classList.toggle('cur', k === cursor && !done); s.classList.toggle('hinted', k === hintIdx); });
  }
  paint();
  function put(l) { if (done || clock.paused) return; if (cursor >= entered.length) return; entered[cursor] = l; cursor = Math.min(entered.length, cursor + 1); sfx.click(); hintIdx = -1; paint(); }
  function del() { if (done) return; cursor = Math.max(0, entered[cursor] ? cursor : cursor - 1); entered[cursor] = ''; paint(); }
  root.querySelectorAll('.key').forEach((k) => (k.onclick = () => put(k.dataset.l)));
  root.querySelector('#back').onclick = del;
  root.querySelector('#hint').onclick = () => {
    if (done) return; const h = hintFor(p, entered); if (!h) return;
    hints++; entered[h.index] = h.letter; hintIdx = h.index; cursor = entered.findIndex((x) => !x); if (cursor < 0) cursor = entered.length; sfx.good(); paint();
  };
  root.querySelector('#open').onclick = async () => {
    if (done || clock.paused) return;
    if (entered.some((x) => !x)) { pw.classList.add('shake'); setTimeout(() => pw.classList.remove('shake'), 400); return; }
    submits++;
    const guess = entered.join('');                       // logical (reading) order; Arabic is shown right-to-left by dir=rtl
    if (guess === p.answer) {
      done = true; sfx.unlock(); root.querySelector('#safe').classList.add('open'); confetti(40);
      const ms = clock.now();
      if (!(await wait(ctx, 1900))) return;
      ctx.finish({ status: 'pass', duration_ms: Math.round(ms), stats: { solved: true, wrong, hints, submits, puzzle: p.id, method: p.method, lang: p.lang }, lines: [t('sec_wrong') + ': ' + wrong, t('sec_hints') + ': ' + hints] });
    } else {
      wrong++; sfx.bad(); pw.classList.add('shake'); setTimeout(() => pw.classList.remove('shake'), 400);
      entered = Array(p.answer.length).fill(''); cursor = 0; hintIdx = -1; paint();
    }
  };
  return {};
}
