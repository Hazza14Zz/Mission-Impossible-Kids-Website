import { $, esc, sleep } from './util.js';
import { t, T, A, applyI18n } from './i18n.js';
import { post, setToken, hasToken } from './api.js';
import { S } from './state.js';
import { sfx } from './audio.js';

export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind; el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

// Generic modal. actions: [{label (i18n key), kind, value}] -> resolves with value of the pressed action.
export function modal({ title = '', body = '', actions = [{ label: 'ok', kind: 'yellow', value: true }], wide = false, onMount }) {
  return new Promise((resolve) => {
    const layer = $('#layer');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      ${title ? `<h2>${title}</h2>` : ''}<div class="modal-body">${body}</div>
      <div class="modal-actions">${actions.map((a, i) => `<button class="btn ${a.kind || 'ghost-dark'}" data-i="${i}">${T(a.label)}</button>`).join('')}</div></div>`;
    layer.appendChild(wrap);
    const close = (v) => { wrap.remove(); resolve(v); };
    wrap.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) close(actions[+b.dataset.i].value); });
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(null); });
    const first = wrap.querySelector('input, button'); first && first.focus();
    onMount && onMount(wrap, close);
  });
}
// Ask for the volunteer PIN once; resolves true when unlocked.
export async function requireVolunteer() {
  if (hasToken() && S.authed) return true;
  if (hasToken()) { S.authed = true; return true; }
  for (;;) {
    let pinInput;
    const ok = await modal({
      title: T('pin_title'),
      body: `<p>${T('pin_text')}</p><input id="pin" class="field big" type="password" inputmode="numeric" autocomplete="off" maxlength="8" ${A('aria-label', 'pin_title')}><p id="pin-err" class="err" hidden></p>`,
      actions: [{ label: 'cancel', kind: 'ghost-dark', value: false }, { label: 'unlock', kind: 'yellow', value: true }],
      onMount: (w, close) => {
        pinInput = w.querySelector('#pin');
        pinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') w.querySelector('button[data-i="1"]').click(); });
      },
    });
    if (!ok) return false;
    const pin = pinInput.value;
    try {
      const r = await post('/api/auth', { pin });
      setToken(r.token); S.authed = true; sfx.unlock(); return true;
    } catch (e) { toast(e.status === 429 ? t('pin_wait') : t('pin_wrong'), 'bad'); }
  }
}
export function lockVolunteer() { setToken(''); S.authed = false; }

export function confetti(n = 70) {
  if (document.documentElement.classList.contains('reduced')) return;
  const layer = document.createElement('div'); layer.className = 'confetti';
  const colors = ['#FACC15', '#F97316', '#2563EB', '#22C55E', '#EC4899', '#7C3AED'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-delay:${Math.random() * 0.5}s;animation-duration:${1.8 + Math.random() * 1.4}s;--dx:${(Math.random() - 0.5) * 30}vw;width:${0.5 + Math.random() * 0.6}rem;height:${0.8 + Math.random() * 0.9}rem`;
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 3600);
}
export async function countdown(el, n = 3, sc) {
  for (let i = n; i >= 1; i--) { el.textContent = String(i); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); sfx.tick(); await sleep(sc ? 750 : 750); if (sc && sc.dead) return false; }
  el.textContent = t('go'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); sfx.go(); await sleep(450);
  return !(sc && sc.dead);
}
export const diffChip = (d) => `<span class="chip lvl-${d}">${T('diff_' + d)}</span>`;
export { applyI18n, esc };
