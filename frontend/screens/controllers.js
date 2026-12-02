// Controller connection & calibration for Dual Control (Gamepad API; keyboard fallback shown too).
import { T, t, A } from '/js/i18n.js';
import { loadCtrl, saveCtrl, readPads, resolve, shortId, readopt } from '/js/pads.js';
import { mapInputs, newlyPressed, applyDeadzone } from '/games/dual/inputmap.js';
import { toast } from '/js/ui.js';
import { sfx } from '/js/audio.js';

export default function controllers(root, { params, sc, go }) {
  const next = params[0] ? 'mission/' + params[0] : 'wheel';
  const ctrl = loadCtrl();
  let listening = null, snaps = [], prev = [], kb = {};
  root.innerHTML = `
  <section class="ctrlscr">
    <div class="ctl-head"><h1>${T('ct_title')}</h1><p>${T('ct_sub')}</p></div>
    <div class="ctl-players">
      ${['p1', 'p2'].map((k) => `<div class="panel pcard ${k}" id="card-${k}">
        <h2><span class="pn">${k === 'p1' ? '1' : '2'}</span> ${T(k === 'p1' ? 'dc_p1' : 'dc_p2')}</h2>
        <p class="role">${T(k === 'p1' ? 'dc_p1_role' : 'dc_p2_role')}</p>
        <div class="status" id="st-${k}"></div>
        <div class="meter ${k === 'p1' ? 'v' : 'h'}"><i id="m-${k}"></i></div>
        <div class="row"><button class="btn ${k === 'p1' ? 'blue' : 'orange'}" data-assign="${k}"></button><button class="btn small ghost-dark" data-clear="${k}">${T('ct_clear')}</button></div>
      </div>`).join('')}
    </div>
    <div class="ctl-bottom">
      <div class="panel"><h3>${T('ct_detected')}</h3><div id="list" class="padlist"></div><p class="hint" id="nopad">${T('ct_none')}</p></div>
      <div class="panel"><h3>${T('ct_dead')}</h3>
        <div class="dz"><div class="stickbox" id="stickbox"><i class="ring" id="ring"></i><i class="raw" id="raw"></i><i class="flt" id="flt"></i></div>
          <div><input type="range" id="dz" min="5" max="50" step="1" ${A('aria-label', 'ct_dead')}><b id="dzv"></b><p class="hint">${T('ct_dead_hint')}</p></div></div>
        <div class="kbbox"><b>${T('ct_kb')}</b><span class="kbkeys"><kbd data-k="w">W</kbd><kbd data-k="s">S</kbd><span> / </span><kbd data-k="left">◀</kbd><kbd data-k="right">▶</kbd></span></div>
      </div>
    </div>
    <div class="ctl-foot"><button class="btn ghost-dark" id="swap">⇄ ${T('ct_swap')}</button><button class="btn yellow xl" id="done">${T('ct_done')}</button></div>
  </section>`;
  const q = (s) => root.querySelector(s);
  const dz = q('#dz'); dz.value = Math.round((ctrl.deadzone ?? 0.2) * 100);
  const syncDz = () => { ctrl.deadzone = dz.value / 100; q('#dzv').textContent = ctrl.deadzone.toFixed(2); saveCtrl(ctrl); };
  sc.on(dz, 'input', syncDz); syncDz();

  const keymap = { KeyW: 'w', KeyS: 's', ArrowLeft: 'left', ArrowRight: 'right' };
  sc.on(document, 'keydown', (e) => { const k = keymap[e.code]; if (k) { kb[k] = true; e.preventDefault(); } });
  sc.on(document, 'keyup', (e) => { const k = keymap[e.code]; if (k) kb[k] = false; });

  sc.delegate(root, 'click', '[data-assign]', (e, b) => { listening = listening === b.dataset.assign ? null : b.dataset.assign; sfx.click(); });
  sc.delegate(root, 'click', '[data-clear]', (e, b) => { ctrl[b.dataset.clear] = null; saveCtrl(ctrl); sfx.click(); });
  q('#swap').onclick = () => { [ctrl.p1, ctrl.p2] = [ctrl.p2, ctrl.p1]; saveCtrl(ctrl); sfx.click(); };
  q('#done').onclick = () => { saveCtrl(ctrl); go(next); };
  sc.on(window, 'gamepadconnected', () => sfx.good());
  sc.on(window, 'gamepaddisconnected', () => sfx.bad());

  sc.raf(() => {
    prev = snaps; snaps = readPads();
    if (readopt(ctrl, snaps)) saveCtrl(ctrl);
    const pressed = newlyPressed(prev, snaps);
    if (listening && pressed.length) {
      const other = ctrl[listening === 'p1' ? 'p2' : 'p1'];
      const idx = pressed.find((i) => !(other && other.index === i));
      if (idx != null) { ctrl[listening] = { index: idx, id: snaps[idx].id }; saveCtrl(ctrl); listening = null; sfx.good(); }
      else { toast(t('ct_taken'), 'bad'); }
    }
    const live = { p1: resolve(snaps, ctrl.p1), p2: resolve(snaps, ctrl.p2) };
    const inp = mapInputs({ pad1: live.p1, pad2: live.p2, kb, cal: { deadzone: ctrl.deadzone } });
    for (const k of ['p1', 'p2']) {
      const slot = ctrl[k], pad = live[k];
      q('#st-' + k).innerHTML = slot ? (pad ? `<span class="ok">● ${T('ct_connected')}</span> <small>${shortId(slot.id)} (#${slot.index})</small>` : `<span class="bad">○ ${T('ct_missing')}</span> <small>${shortId(slot.id)}</small>`) : `<span class="muted">${T(k === 'p1' ? 'ct_kb_p1' : 'ct_kb_p2')}</span>`;
      const b = root.querySelector(`[data-assign="${k}"]`); b.textContent = listening === k ? t('ct_press') : t(slot ? 'ct_reassign' : 'ct_assign'); b.classList.toggle('listening', listening === k);
      q('#m-' + k).style.setProperty('--v', (k === 'p1' ? inp.fwd : inp.lat).toFixed(2));
      q('#card-' + k).classList.toggle('on', Math.abs(k === 'p1' ? inp.fwd : inp.lat) > 0.05);
    }
    // detected list
    const pads = snaps.filter(Boolean);
    q('#nopad').hidden = pads.length > 0;
    q('#list').innerHTML = pads.map((p) => {
      const as = ctrl.p1 && ctrl.p1.index === p.index ? '1' : ctrl.p2 && ctrl.p2.index === p.index ? '2' : '';
      return `<div class="padrow ${as ? 'as' + as : ''}"><b>#${p.index}</b><span>${shortId(p.id)}</span><span class="axes" dir="ltr">${p.axes.slice(0, 4).map((a) => `<em><i style="--v:${a.toFixed(2)}"></i></em>`).join('')}</span><small dir="ltr">${p.axes.slice(0, 2).map((a) => a.toFixed(2)).join(' / ')}</small>${as ? `<span class="badge">${t('ct_player')} ${as}</span>` : ''}</div>`;
    }).join('');
    // dead-zone visual: first assigned (or first detected) pad
    const ref = live.p1 || live.p2 || pads[0];
    const ax = ref ? ref.axes[0] || 0 : 0, ay = ref ? ref.axes[1] || 0 : 0;
    q('#raw').style.transform = `translate(${ax * 45}px, ${ay * 45}px)`;
    q('#flt').style.transform = `translate(${applyDeadzone(ax, ctrl.deadzone) * 45}px, ${applyDeadzone(ay, ctrl.deadzone) * 45}px)`;
    q('#ring').style.width = q('#ring').style.height = (ctrl.deadzone * 90) + 'px';
    root.querySelectorAll('.kbkeys kbd').forEach((k) => k.classList.toggle('on', !!kb[k.dataset.k]));
  });
  return {};
}
