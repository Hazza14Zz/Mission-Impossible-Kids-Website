// On-screen keyboard (Arabic + English) for text fields, usable with touch, mouse and a game controller
// (the menu navigation in padnav.js moves between the keys; A presses, B closes).
import { T, t, getLang } from '/js/i18n.js';
import { modal } from '/js/ui.js';
import { sfx } from '/js/audio.js';

const AR = ['ضصثقفغعهخحج', 'شسيبلاتنمك', 'ئءؤرىةوزظدذ', 'طأإآ'];
const EN = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export async function openKeyboard(input) {
  let lang = input.dataset.osk === 'en' ? 'en' : getLang(), shift = !input.value;   // capital letter at the start of a name
  const max = input.maxLength > 0 ? input.maxLength : 40;
  const cap = (c) => (lang === 'en' && shift ? c.toUpperCase() : c);
  const keys = () => (lang === 'ar' ? AR : EN).map((row) => `<div class="osk-row">${[...row].map((c) => `<button type="button" class="osk-k" data-ch="${cap(c)}">${cap(c)}</button>`).join('')}</div>`).join('');
  const body = () => `<div class="osk" dir="ltr">
      <div class="osk-text" id="osk-text" dir="auto">${esc(input.value) || '&nbsp;'}</div>
      ${keys()}
      <div class="osk-row">
        <button type="button" class="osk-k wide" data-a="lang">${lang === 'ar' ? 'English' : 'العربية'}</button>
        ${lang === 'en' ? `<button type="button" class="osk-k wide ${shift ? 'on' : ''}" data-a="shift">⇧</button>` : ''}
        <button type="button" class="osk-k space" data-ch=" ">${t('osk_space')}</button>
        <button type="button" class="osk-k wide" data-a="back">⌫</button>
        <button type="button" class="osk-k wide" data-a="clear">✕</button>
      </div></div>`;
  await modal({
    title: T('osk_title'), wide: true, body: body(), actions: [{ label: 'osk_done', kind: 'yellow', value: true }],
    onMount: (wrap) => {
      const box = wrap.querySelector('.modal-body');
      const sync = () => { input.dispatchEvent(new Event('input', { bubbles: true })); wrap.querySelector('#osk-text').innerHTML = esc(input.value) || '&nbsp;'; };
      const redraw = (focusSel) => { box.innerHTML = body(); const e = focusSel && box.querySelector(focusSel); e && e.focus(); };
      box.addEventListener('click', (e) => {
        const b = e.target.closest('.osk-k'); if (!b) return; sfx.click();
        if (b.dataset.ch != null) {
          if (input.value.length < max) { input.value += b.dataset.ch; if (shift && lang === 'en') shift = false; sync(); if (lang === 'en' && !shift && b.dataset.ch === ' ') shift = true; redraw(`[data-ch="${b.dataset.ch === ' ' ? ' ' : b.dataset.ch.toLowerCase()}"],[data-ch="${b.dataset.ch}"]`); }
        } else if (b.dataset.a === 'back') { input.value = [...input.value].slice(0, -1).join(''); sync(); if (!input.value && lang === 'en') shift = true; redraw('[data-a="back"]'); }
        else if (b.dataset.a === 'clear') { input.value = ''; shift = lang === 'en'; sync(); redraw('[data-a="clear"]'); }
        else if (b.dataset.a === 'lang') { lang = lang === 'ar' ? 'en' : 'ar'; shift = lang === 'en' && !input.value; redraw('[data-a="lang"]'); }
        else if (b.dataset.a === 'shift') { shift = !shift; redraw('[data-a="shift"]'); }
      });
    },
  });
  input.focus({ preventScroll: true });
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
