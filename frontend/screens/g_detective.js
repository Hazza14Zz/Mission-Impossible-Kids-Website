import { T, t, getLang, tn } from '/js/i18n.js';
import { icon } from '/js/icons.js';
import { sfx } from '/js/audio.js';
import { wait } from '/js/gamekit.js';
import { makeDetectiveRounds, DETECTIVE_ITEMS, DETECTIVE_CONFIG, inHotspot } from '/games/detective.js';

export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const rounds = makeDetectiveRounds(level), cfg = DETECTIVE_CONFIG[level];
  let i = 0, correct = 0, wrong = 0, hints = 0, locked = false, found = false, log = [];
  // read-only handle used by the automated browser tests
  window.__game = { rounds, get i() { return i; } };
  const item = () => DETECTIVE_ITEMS.find((x) => x.id === rounds[i].id);

  function round() {
    const it = item(), r = rounds[i]; locked = false; found = false;
    root.innerHTML = `
    <div class="detective">
      <div class="det-img" id="imgwrap">
        <img src="/assets/images/detective/${it.file}" alt="" draggable="false" id="dimg">
        <div class="lens" id="lens" hidden></div>
        <div class="spot" id="spot" hidden style="left:${it.hotspot[0]}%;top:${it.hotspot[1]}%;width:${it.hotspot[2] * 2}%;height:${it.hotspot[2] * 2}%"></div>
        <div class="det-step">${i + 1}/${rounds.length}</div>
      </div>
      <div class="det-side">
        <h3>${T('det_question')}</h3>
        <p class="hint">${T('det_tap')}</p>
        <div class="det-opts">${r.options.map((o, k) => `<button class="opt" data-k="${k}">${o[getLang()]}</button>`).join('')}</div>
        <button class="btn small ghost-dark" id="hint">${icon('bulb')} ${T('hint')}</button>
        <p class="det-hint" id="hinttxt" hidden></p>
        <p class="edu">${T('det_edu')}</p>
      </div>
    </div>`;
    const wrap = root.querySelector('#imgwrap'), lens = root.querySelector('#lens'), img = root.querySelector('#dimg'), spot = root.querySelector('#spot');
    const pos = (e) => { const b = img.getBoundingClientRect(); return { x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100, b }; };
    wrap.addEventListener('pointermove', (e) => {
      const { x, y, b } = pos(e); if (x < 0 || y < 0 || x > 100 || y > 100) { lens.hidden = true; return; }
      lens.hidden = false; lens.style.left = (e.clientX - b.left) + 'px'; lens.style.top = (e.clientY - b.top) + 'px';
      lens.style.backgroundImage = `url(${img.src})`; lens.style.backgroundSize = `${b.width * 2.4}px ${b.height * 2.4}px`;
      lens.style.backgroundPosition = `${-(x / 100) * b.width * 2.4 + lens.offsetWidth / 2}px ${-(y / 100) * b.height * 2.4 + lens.offsetHeight / 2}px`;
    });
    wrap.addEventListener('pointerleave', () => { lens.hidden = true; });
    wrap.addEventListener('click', (e) => { const { x, y } = pos(e); if (inHotspot(it, x, y)) { found = true; spot.hidden = false; spot.classList.add('found'); sfx.good(); } else sfx.click(); });
    root.querySelector('#hint').onclick = () => { hints++; root.querySelector('#hinttxt').hidden = false; root.querySelector('#hinttxt').textContent = it.hint[getLang()]; spot.hidden = false; sfx.click(); };
    root.querySelectorAll('.opt').forEach((b) => (b.onclick = () => choose(b)));
  }
  async function choose(btn) {
    if (locked || clock.paused) return; locked = true;
    const it = item(), o = rounds[i].options[+btn.dataset.k];
    o.correct ? correct++ : wrong++;
    log.push({ id: it.id, ok: !!o.correct });
    root.querySelectorAll('.opt').forEach((b) => { b.disabled = true; if (rounds[i].options[+b.dataset.k].correct) b.classList.add('right'); });
    if (!o.correct) btn.classList.add('wrong');
    root.querySelector('#spot').hidden = false;
    o.correct ? sfx.good() : sfx.bad();
    const side = root.querySelector('.det-side');
    side.insertAdjacentHTML('beforeend', `<div class="explain ${o.correct ? 'ok' : 'no'}"><b>${T(o.correct ? 'det_right' : 'det_oops')}</b> ${it.why[getLang()]}</div>`);
    side.insertAdjacentHTML('beforeend', `<button class="btn blue" id="nextr">${T(i + 1 >= rounds.length ? 'finish' : 'next')}</button>`);
    root.querySelector('#nextr').onclick = () => {
      if (++i >= rounds.length) {
        const pass = correct >= cfg.pass, ms = clock.now();
        ctx.finish({ status: pass ? 'pass' : 'fail', reason: pass ? null : 'wrong_answer', duration_ms: Math.round(ms), stats: { correct, wrong, total: rounds.length, hints, log },
          lines: [t('res_correct', { n: correct, total: rounds.length }), t('sec_hints') + ': ' + hints], note: t('det_edu') });
      } else round();
    };
  }
  clock.start(); round();
  return {};
}
