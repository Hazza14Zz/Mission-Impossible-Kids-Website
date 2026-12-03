// "My settings": device preferences, no PIN, fully usable with a controller (buttons only, no sliders/typing).
import { T, t, getLang, toggleLang } from '/js/i18n.js';
import { S, prefs, eff, applySettingsToDom } from '/js/state.js';
import { sfx } from '/js/audio.js';
import { requireVolunteer } from '/js/ui.js';
import { toggleFs } from '/js/main.js';
import { phones, showPhones } from '/js/phone.js';

export default function mount(root, { sc, go }) {
  const draw = () => {
    const p = prefs.get(), vol = Math.round((p.volume ?? 1) * 100), spd = p.padSpeed || 'normal';
    const sw = (k, label, on) => `<div class="pf-row"><span>${T(label)}</span><button class="btn pf-t ${on ? 'green' : 'ghost-dark'}" data-sw="${k}" aria-pressed="${on}">${T(on ? 'pf_on' : 'pf_off')}</button></div>`;
    root.innerHTML = `<section class="prefsscr"><div class="panel">
      <h1>⚙ ${T('prefs_title')}</h1>
      <div class="pf-grid">
        <div class="pf-row"><span>${T('pf_lang')}</span><button class="btn pf-t" data-a="lang">${getLang() === 'ar' ? 'English' : 'العربية'}</button></div>
        ${sw('sound', 'pf_sound', eff('sound') !== false)}
        <div class="pf-row"><span>${T('pf_volume')}</span><span class="pf-step"><button class="btn ghost-dark" data-a="vdn" aria-label="-">−</button><b dir="ltr">${vol}%</b><button class="btn ghost-dark" data-a="vup" aria-label="+">+</button><button class="btn ghost-dark" data-a="vtest">🔊</button></span></div>
        ${sw('reduced_motion', 'pf_motion', !!eff('reduced_motion'))}
        ${sw('high_contrast', 'pf_contrast', !!eff('high_contrast'))}
        ${sw('no_timers', 'pf_timers', !!eff('no_timers'))}
        <div class="pf-row"><span>${T('pf_padspeed')}</span><span class="pf-step">${['slow', 'normal', 'fast'].map((k) => `<button class="btn ${spd === k ? 'yellow' : 'ghost-dark'}" data-speed="${k}">${T({ slow: 'pf_slow', normal: 'pf_normal', fast: 'pf_fast' }[k])}</button>`).join('')}</span></div>
        <div class="pf-row"><span>${T('pf_fs')}</span><button class="btn pf-t" data-a="fs">⛶</button></div>
        ${phones.info ? `<div class="pf-row"><span>${T('ph_title')}</span><button class="btn pf-t" data-a="phone">📱</button></div>` : ''}
        <div class="pf-row"><span>${T('pf_pads')}</span><button class="btn pf-t" data-a="pads">🎮</button></div>
      </div>
      <p class="hint">${T('pf_hint')}</p>
      <div class="row"><button class="btn yellow xl" data-a="done">${T('back')}</button><button class="btn ghost-dark" data-a="event">🔒 ${T('pf_event')}</button><button class="btn ghost-dark" data-a="reset">${T('pf_reset')}</button></div>
    </div></section>`;
  };
  // keep the same button focused after a redraw so the controller does not lose its place
  const keep = (sel) => { draw(); const e = root.querySelector(sel); if (e) e.focus(); };
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, p = prefs.get();
    if (d.sw) { const cur = d.sw === 'sound' ? eff('sound') !== false : !!eff(d.sw); prefs.set(d.sw, !cur); applySettingsToDom(); return keep(`[data-sw="${d.sw}"]`); }
    if (d.speed) { prefs.set('padSpeed', d.speed); return keep(`[data-speed="${d.speed}"]`); }
    if (d.a === 'vdn' || d.a === 'vup') { const v = Math.max(0, Math.min(1, Math.round(((p.volume ?? 1) + (d.a === 'vup' ? 0.1 : -0.1)) * 10) / 10)); prefs.set('volume', v); applySettingsToDom(); sfx.good(); return keep(`[data-a="${d.a}"]`); }
    if (d.a === 'vtest') return sfx.win();
    if (d.a === 'lang') return toggleLang();
    if (d.a === 'fs') return toggleFs();
    if (d.a === 'phone') return showPhones();
    if (d.a === 'pads') return go('controllers');
    if (d.a === 'done') return go('');
    if (d.a === 'event') { if (await requireVolunteer()) go('settings'); return; }
    if (d.a === 'reset') { localStorage.removeItem('mi.prefs'); applySettingsToDom(); return keep('[data-a="reset"]'); }
  });
  draw();
  return {};
}
