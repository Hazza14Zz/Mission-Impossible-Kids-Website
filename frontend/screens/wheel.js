import { T, A, t, tn, getLang } from '/js/i18n.js';
import { S, doneIds, summary, targetReached, partnerId } from '/js/state.js';
import { icon, ICONS } from '/js/icons.js';
import { requireVolunteer, toast, confetti } from '/js/ui.js';
import { sfx } from '/js/audio.js';
import { MISSIONS, MISSION_BY_ID } from '/games/missions.js';
import { STEP, segmentAtPointer, finalRotation, chooseMission, eligible } from '/games/wheel.js';

const R = 190, CX = 200, CY = 200;
const pt = (deg, r) => { const a = (deg * Math.PI) / 180; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; };
function wheelSvg(unavail) {
  const segs = MISSIONS.map((m, i) => {
    const a0 = i * STEP, a1 = (i + 1) * STEP;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R);
    const [ix, iy] = pt(a0 + STEP / 2, R * 0.68);
    const off = unavail.has(m.id);
    return `<g class="seg ${off ? 'off' : ''}" data-id="${m.id}">
      <path d="M${CX} ${CY}L${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z" fill="${m.color}" stroke="#142539" stroke-width="3"/>
      ${off ? `<path d="M${CX} ${CY}L${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z" fill="url(#hatch)"/>` : ''}
      <g transform="translate(${ix.toFixed(1)} ${iy.toFixed(1)}) rotate(${(a0 + STEP / 2).toFixed(1)}) translate(-17 -17) scale(1.42)" color="#fff" stroke="#fff" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${ICONS[m.icon] || ''}</g>
    </g>`;
  }).join('');
  return `<svg class="wheel-svg" viewBox="0 0 400 400" aria-hidden="true">
    <defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="rgba(20,37,57,.55)"/><rect width="3" height="8" fill="rgba(248,250,252,.35)"/></pattern></defs>
    <circle cx="200" cy="200" r="197" fill="#142539"/>
    <g id="rotor">${segs}<circle cx="200" cy="200" r="50" fill="#F8FAFC" stroke="#142539" stroke-width="4"/><image href="/assets/images/logo_wheel_mark.svg" x="162" y="162" width="76" height="76"/></g>
  </svg>`;
}

export default function wheel(root, { sc, go }) {
  if (!S.agent) { go('start'); return {}; }
  let spinning = false, rotation = 0, picked = null;
  const unavailSet = () => new Set(MISSIONS.filter((m) => !eligible({ disabled: S.settings.disabled, completed: [], teammate: !!partnerId(), volunteerJoin: true, skipCompleted: false }).includes(m)).map((m) => m.id));

  function paint() {
    const sum = summary(), tg = S.agent.session.target;
    const reached = targetReached();
    root.innerHTML = `
    <section class="wheelscr">
      <div class="wheel-wrap"><div class="pointer"></div>${wheelSvg(unavailSet())}</div>
      <div class="panel wheel-side">
        <div class="wheel-status">${tg ? T('mission_progress', { n: Math.min(sum.attemptedUnique + 1, tg), total: tg }) : T('free_mode')}</div>
        ${reached ? `<div class="callout ok">${T('target_reached')}</div>` : ''}
        <div id="picked" class="picked" aria-live="polite">${picked ? pickedHtml(picked) : `<p class="hint">${T('spin_hint')}</p>`}</div>
        <div class="wheel-btns">
          <button class="btn yellow xl" id="spin" ${spinning ? 'disabled' : ''}>${T('spin')}</button>
          <button class="btn ghost-dark" id="direct">${T('choose_direct')}</button>
          <button class="btn ${reached ? 'green' : 'ghost-dark'}" id="finish">${T('finish_report')}</button>
        </div>
        <ul class="mlist">${MISSIONS.map((m) => `<li class="${doneIds().includes(m.id) ? 'done' : ''} ${unavailSet().has(m.id) ? 'off' : ''}"><i style="background:${m.color}"></i><span>${tn(m)}</span>${doneIds().includes(m.id) ? '<b>✓</b>' : ''}</li>`).join('')}</ul>
      </div>
    </section>`;
    applyAll();
  }
  const tn = (m) => (getLang() === 'ar' ? m.ar : m.en);
  const kindKey = (m) => (m.team ? 'kind_team' : 'kind_' + m.kind);
  function pickedHtml(m) {
    return `<div class="pick-card" style="--c:${m.color}"><span class="pick-ic">${icon(m.icon)}</span><div><b class="pick-n">${tn(m)}</b><span class="chip">${T(kindKey(m))}</span></div></div>
    <button class="btn blue xl" id="brief">${T('see_briefing')}</button>`;
  }
  function applyAll() { import('/js/i18n.js').then((m) => m.applyI18n(root)); }
  paint();

  async function spin(forceId) {
    if (spinning) return; spinning = true;
    root.querySelector('#spin') && (root.querySelector('#spin').disabled = true);
    const join = true; // landing on a team mission opens the pairing screen
    const m = forceId ? MISSION_BY_ID[forceId] : chooseMission({ disabled: S.settings.disabled, completed: doneIds(), teammate: !!partnerId(), volunteerJoin: join });
    if (!m) { toast(t('no_missions'), 'bad'); spinning = false; paint(); return; }
    const idx = MISSIONS.findIndex((x) => x.id === m.id);
    const from = rotation, to = finalRotation(rotation, idx, 5, Math.random());
    const dur = document.documentElement.classList.contains('reduced') ? 600 : 4600;
    const t0 = performance.now(); let lastSeg = -1;
    const rotor = () => root.querySelector('#rotor');
    await new Promise((resolve) => {
      const stop = sc.raf((now) => {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3.4);
        rotation = from + (to - from) * e;
        const r = rotor(); if (r) r.setAttribute('transform', `rotate(${rotation.toFixed(2)} 200 200)`);
        const seg = segmentAtPointer(rotation); if (seg !== lastSeg) { lastSeg = seg; sfx.spin(); }
        if (p >= 1) { stop(); resolve(); }
      });
    });
    if (sc.dead) return;
    picked = m; spinning = false; sfx.win(); confetti(30);
    const keep = rotation; paint();
    const r = root.querySelector('#rotor'); r && r.setAttribute('transform', `rotate(${keep.toFixed(2)} 200 200)`);
    r && r.querySelectorAll('.seg').forEach((g) => g.classList.toggle('hit', g.dataset.id === m.id));
  }
  sc.delegate(root, 'click', '#spin', () => spin());
  sc.delegate(root, 'click', '#brief', () => go('mission/' + picked.id));
  sc.delegate(root, 'click', '#finish', () => go('session'));
  sc.delegate(root, 'click', '#direct', async () => {
    if (spinning) return;
    if (!(await requireVolunteer())) return;
    const { modal } = await import('/js/ui.js');
    const unav = unavailSet();
    const res = await modal({
      title: T('choose_direct'), wide: true,
      body: `<div class="mgrid">${MISSIONS.map((m) => `<button class="mtile ${doneIds().includes(m.id) ? 'done' : ''}" style="--c:${m.color}" data-pick="${m.id}" ${unav.has(m.id) ? 'disabled' : ''}>${icon(m.icon)}<b>${tn(m)}</b><small>${T(kindKey(m))}${doneIds().includes(m.id) ? ' ✓' : ''}</small></button>`).join('')}</div>`,
      actions: [{ label: 'cancel', kind: 'ghost-dark', value: null }],
      onMount: (w, close) => w.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) close(b.dataset.pick); }),
    });
    if (res) { picked = MISSION_BY_ID[res]; const idx = MISSIONS.findIndex((x) => x.id === res); rotation = finalRotation(rotation, idx, 0, 0.5); paint(); const r = root.querySelector('#rotor'); r.setAttribute('transform', `rotate(${rotation} 200 200)`); r.querySelectorAll('.seg').forEach((g) => g.classList.toggle('hit', g.dataset.id === res)); }
  });
  // expose for tests
  window.__wheel = { get rotation() { return rotation; }, get picked() { return picked && picked.id; }, spin };
  return { dispose() { delete window.__wheel; } };
}
