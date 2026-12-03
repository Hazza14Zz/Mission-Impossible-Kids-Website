import { T, t, getLang } from '/js/i18n.js';
import { art } from '/js/art.js';
import { icon } from '/js/icons.js';
import { sfx } from '/js/audio.js';
import { wait } from '/js/gamekit.js';
import { makeSoundRounds, SOUND_CONFIG, SOUND_NAMES, SOUND_ACTION } from '/games/sound.js';

export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const rounds = makeSoundRounds(level), cfg = SOUND_CONFIG[level];
  let i = 0, correct = 0, wrong = 0, confirmed = 0, visual = false, ready = false, locked = false, log = [];
  // read-only handle used by the automated browser tests
  window.__game = { rounds, get i() { return i; } };
  const lang = () => getLang();

  function round() {
    const r = rounds[i]; ready = false; locked = false;
    root.innerHTML = `
    <div class="sounddet">
      <div class="sd-top"><div class="dots big">${rounds.map((_, k) => `<i class="${k < i ? 'on' : k === i ? 'cur' : ''}"></i>`).join('')}</div>
        <button class="chip toggle" id="vis" aria-pressed="${visual}">${T('sd_visual')}</button></div>
      <div class="sd-main">
        <div class="sd-listen ${visual ? 'visual' : ''}" id="listen"><div class="waves"><i></i><i></i><i></i></div><div class="ear">${icon('sound')}</div>
          <p id="lmsg">${T(visual ? 'sd_watch' : 'sd_listen')}</p></div>
        <div class="sd-opts" id="opts">${r.options.map((o) => `<button class="opt art-opt" data-o="${o}" disabled>${art(o)}<span data-n="${o}">${SOUND_NAMES[o][lang()]}</span></button>`).join('')}</div>
      </div>
      <div class="sd-vol">
        <b>${T('sd_volunteer')}</b>
        <button class="btn small ghost-dark" id="reveal">${icon('eye')} ${T('sd_hold')}</button>
        <span class="secret-line" id="secret" hidden></span>
        <button class="btn small green" id="made">✓ ${T('sd_made')}</button>
      </div>
    </div>`;
    const sec = root.querySelector('#secret'), rev = root.querySelector('#reveal');
    const show = () => { sec.hidden = false; sec.textContent = SOUND_ACTION[r.target][lang()]; }, hide = () => { sec.hidden = true; sec.textContent = ''; };
    rev.addEventListener('pointerdown', show); ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((e) => rev.addEventListener(e, hide));
    // a controller's A arrives as a plain click (detail 0): show the secret for a few seconds
    let revT = null; rev.addEventListener('click', (e) => { if (e.detail === 0) { show(); sc.clear(revT); revT = sc.timeout(hide, 3000); } });
    rev.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') show(); }); rev.addEventListener('keyup', hide);
    root.querySelector('#vis').onclick = () => { visual = !visual; const l = root.querySelector('#listen'); l.classList.toggle('visual', visual); root.querySelector('#vis').setAttribute('aria-pressed', visual); root.querySelector('#lmsg').textContent = t(visual ? 'sd_watch' : 'sd_listen'); };
    root.querySelector('#made').onclick = () => {
      if (ready) return; ready = true; confirmed++; sfx.good(); hide();
      root.querySelectorAll('.opt').forEach((b) => (b.disabled = false));
      root.querySelector('#listen').classList.add('go'); root.querySelector('#lmsg').textContent = t('sd_pick');
      root.querySelector('#made').disabled = true;
    };
    root.querySelectorAll('.opt').forEach((b) => (b.onclick = () => pick(b, r)));
  }
  async function pick(btn, r) {
    if (!ready || locked || clock.paused) return; locked = true;
    const ok = btn.dataset.o === r.target; ok ? correct++ : wrong++; log.push({ target: r.target, picked: btn.dataset.o });
    root.querySelectorAll('.opt').forEach((b) => { b.disabled = true; if (b.dataset.o === r.target) b.classList.add('right'); });
    if (!ok) btn.classList.add('wrong'); ok ? sfx.good() : sfx.bad();
    if (!(await wait(ctx, 1400))) return;
    if (++i >= rounds.length) {
      const pass = correct >= cfg.pass, ms = clock.now();
      ctx.finish({ status: pass ? 'pass' : 'fail', reason: pass ? null : 'wrong_answer', duration_ms: Math.round(ms), stats: { correct, wrong, total: rounds.length, confirmed, visualSupport: visual, log }, lines: [t('res_correct', { n: correct, total: rounds.length })] });
    } else round();
  }
  clock.start(); round();
  return {};
}
