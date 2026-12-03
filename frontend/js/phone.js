// "Play with your phone": QR code that is always reachable (top bar, start screen, settings) and pops up by itself when
// a phone drops. The data comes from the desktop shell (miNative.phoneInfo + 'mi-phones'); nothing shows without it.
import { T, t, applyI18n } from './i18n.js';
import { modal } from './ui.js';

export const phones = { info: null, bus: new EventTarget() };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const phoneCount = () => phones.info?.players.filter((p) => p.connected).length || 0;
export const phoneQrHtml = (cls = '') => (phones.info?.qr ? `<img class="qr ${cls}" src="${phones.info.qr}" alt="QR">` : '');

const chips = () => (phones.info?.players.length ? phones.info.players.map((p) => `<span class="phchip ${p.connected ? 'on' : 'off'}">📱 P${p.player} · ${T(p.connected ? 'ph_on' : 'ph_off')}</span>`).join('') : `<span class="phchip">${T('ph_none')}</span>`);
const sheet = () => (phones.info?.url
  ? `<div class="phsheet">${phoneQrHtml('big')}<div class="phtext"><p class="big">${T('ph_scan')}</p><p class="phurl" dir="ltr">${esc(phones.info.url)}</p>
     <div class="phchips">${chips()}</div><ul><li>${T('ph_tip_wifi')}</li><li>${T('ph_tip_fw')}</li><li>${T('ph_tip_hotspot')}</li></ul></div></div>`
  : `<p class="big">${T('ph_nonet')}</p>`);

let openSheet = null;
export async function showPhones() {
  if (!phones.info || openSheet) return;
  const pause = document.querySelector('#pause-ov[hidden]') && document.querySelector('.gamebar [data-g="pause"]');
  if (pause) pause.click();                                   // never let a mission run on behind the QR window
  const draw = () => { if (openSheet) { openSheet.innerHTML = sheet(); applyI18n(openSheet); } };
  phones.bus.addEventListener('change', draw);
  const r = await modal({
    title: T('ph_title'), wide: true, body: sheet(), onMount: (w) => { openSheet = w.querySelector('.modal-body'); },
    actions: [{ label: 'close', kind: 'yellow', value: true }, { label: 'ph_reset', kind: 'ghost-dark', value: 'reset' }],
  });
  phones.bus.removeEventListener('change', draw); openSheet = null;
  if (r === 'reset') { lost.clear(); window.miNative?.phoneReset(); }
}

// ---------- a phone that was playing drops: show the QR in a corner until it is back (or dismissed)
const was = new Set(), lost = new Set();
function dropCard() {
  let c = document.getElementById('phonedrop');
  if (!lost.size || !phones.info?.qr) return c?.remove();
  if (!c) { c = document.createElement('div'); c.id = 'phonedrop'; document.body.appendChild(c); c.addEventListener('click', (e) => { if (e.target.closest('button')) { lost.clear(); dropCard(); } }); }
  const sig = [...lost].join() + phones.info.url;
  if (c.dataset.sig === sig) return;
  c.dataset.sig = sig;
  c.innerHTML = `${phoneQrHtml()}<div><b>${T('ph_lost')} <span dir="ltr">${[...lost].map((n) => 'P' + n).join(' ')}</span></b><small>${T('ph_rescan')}</small></div><button type="button" tabindex="-1" aria-label="close">✕</button>`;
  applyI18n(c);
}
let last = '';
function receive(info) {
  const s = JSON.stringify(info); if (s === last) return; last = s;
  phones.info = info;
  const now = new Set((info?.players || []).filter((p) => p.connected).map((p) => p.player));
  for (const n of was) if (!now.has(n)) lost.add(n);
  for (const n of now) { lost.delete(n); was.add(n); }
  for (const n of [...lost]) if (!info?.players.some((p) => p.player === n)) lost.delete(n);   // gone for good: stop nagging
  if (!info?.players.length) { was.clear(); }
  else for (const n of [...was]) if (!now.has(n)) was.delete(n);
  dropCard();
  phones.bus.dispatchEvent(new Event('change'));
}
export function startPhones() {
  window.addEventListener('mi-phones', (e) => receive(e.detail));
  const ask = () => window.miNative?.phoneInfo?.((s) => receive(JSON.parse(s)));
  if (window.miNative) ask(); else window.addEventListener('mi-native-ready', ask);
}
