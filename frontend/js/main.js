import { $, scope, uuid } from './util.js';
import { t, T, A, applyI18n, toggleLang, initLang, onLang, getLang } from './i18n.js';
import { S, loadState, restoreAgent, bus, summary, difficulty } from './state.js';
import { api, post } from './api.js';
import { modal, requireVolunteer, toast } from './ui.js';
import { sfx } from './audio.js';
import { startPadNav } from './padnav.js';
import { phones, phoneCount, showPhones, startPhones } from './phone.js';

initLang();
const app = $('#app'), top = $('#topbar');
let current = null;      // { dispose, canLeave, live }
let routeSc = null;

export const routes = {
  '': () => import('/screens/attract.js'),
  start: () => import('/screens/start.js'),
  wheel: () => import('/screens/wheel.js'),
  mission: () => import('/screens/mission.js'),
  session: () => import('/screens/session.js'),
  report: () => import('/screens/report.js'),
  team: () => import('/screens/team.js'),
  controllers: () => import('/screens/controllers.js'),
  volunteer: () => import('/screens/volunteer.js'),
  admin: () => import('/screens/admin.js'),
  settings: () => import('/screens/settings.js'),
  prefs: () => import('/screens/prefs.js'),
};
export async function go(path) {
  if (current && current.canLeave && !(await current.canLeave())) return false;
  const target = '#/' + path.replace(/^#?\/?/, '');
  if (location.hash === target) return render(); // same route: re-render
  location.hash = target; return true;
}
// Back = the screen you came from (falls back to a sensible parent).
const hist = [];
const PARENT = { start: '', wheel: '', mission: 'wheel', team: 'wheel', session: 'wheel', report: 'session', volunteer: '', admin: 'volunteer', settings: 'volunteer', prefs: '', controllers: 'volunteer' };
function goBack() {
  const here = location.hash.replace(/^#\/?/, '');
  while (hist.length && hist[hist.length - 1] === here) hist.pop();
  const prev = hist.pop();
  return go(prev != null ? prev : (PARENT[parse().name] ?? ''));
}
window.go = go;

function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, ...rest] = h.split('/');
  return { name: name || '', params: rest.map(decodeURIComponent), q: h };
}
let renderToken = 0;
async function render() {
  const token = ++renderToken;
  const { name, params } = parse();
  const here = location.hash.replace(/^#\/?/, '');
  if (hist[hist.length - 1] !== here) hist.push(here);
  if (hist.length > 30) hist.shift();
  if (current) { try { current.dispose && current.dispose(); } catch (e) { console.error(e); } current = null; }
  routeSc && routeSc.dispose();
  routeSc = scope();
  const load = routes[name] || routes[''];
  app.className = 'screen-' + (routes[name] ? name : 'attract');
  app.innerHTML = '';
  let mod;
  try { mod = await load(); } catch (e) { console.error(e); app.innerHTML = `<div class="panel center"><h2>${t('err_load')}</h2></div>`; return; }
  if (token !== renderToken) return;
  current = (await mod.default(app, { params, sc: routeSc, go })) || {};
  applyI18n(app);
  renderTop();
  app.focus({ preventScroll: true });
}
window.addEventListener('hashchange', render);

// ---------- top bar
function renderTop() {
  const a = S.agent;
  const sum = a ? summary() : null;
  const target = a?.session?.target;
  const dots = a && target ? Array.from({ length: target }, (_, i) => `<i class="${i < sum.attemptedUnique ? 'on' : ''}"></i>`).join('') : '';
  const { name } = parse();
  top.innerHTML = `
    <button class="brand" data-act="home" ${A('aria-label', 'nav_home')}><img src="/assets/images/logo_wheel_mark.svg" alt=""><b>${T('brand_short')}</b></button>
    <div class="agentbar">${a ? `<span class="agent-chip" dir="ltr">${a.id}</span>${a.nickname ? `<span class="agent-name">${a.nickname.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')}</span>` : ''}<span class="dots" ${target ? '' : 'hidden'} aria-label="${sum.attemptedUnique}/${target}">${dots}</span>${target == null ? `<span class="chip">${T('free_mode')}</span>` : ''}<span class="chip lvl-${difficulty()}">${T('diff_' + difficulty())}</span>` : ''}</div>
    <div class="tools">
      ${name ? `<button class="tbtn navbtn" data-act="back">${getLang() === 'ar' ? '→' : '←'} <b>${T('nav_back')}</b></button>
      <button class="tbtn navbtn home" data-act="home">🏠 <b>${T('home_btn')}</b></button>` : ''}
      ${S.test ? `<span class="testflag">${T('test_mode')}</span>` : ''}
      <button class="tbtn" data-act="lang" ${A('aria-label', 'toggle_lang')}><b>${getLang() === 'ar' ? 'EN' : 'عربي'}</b></button>
      ${phones.info ? `<button class="tbtn phbtn ${phoneCount() ? 'live' : ''}" data-act="phone" ${A('aria-label', 'ph_title')}>📱<b>${phoneCount() || 'QR'}</b></button>` : ''}
      <button class="tbtn" data-act="prefs" ${A('aria-label', 'prefs_title')}>⚙</button>
      <button class="tbtn" data-act="vol" ${A('aria-label', 'volunteer')}>🔒</button>
      <button class="tbtn" data-act="fs" ${A('aria-label', 'fullscreen')}>⛶</button>
    </div>`;
}
top.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  sfx.click();
  if (b.dataset.act === 'lang') toggleLang();
  if (b.dataset.act === 'home') go('');
  if (b.dataset.act === 'back') goBack();
  if (b.dataset.act === 'prefs') go('prefs');
  if (b.dataset.act === 'phone') showPhones();
  if (b.dataset.act === 'vol') { if (await requireVolunteer()) go('volunteer'); }
  if (b.dataset.act === 'fs') toggleFs();
});
export function toggleFs() {
  if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
}
onLang(() => renderTop());
bus.addEventListener('agent', renderTop);
phones.bus.addEventListener('change', renderTop);
window.addEventListener('mi:locked', () => { S.authed = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'F11') { e.preventDefault(); toggleFs(); } });

// ---------- responsive stage: 1rem = 16px at 1280x720, scales with the window (and so with Windows display scaling)
function fit() {
  const w = window.innerWidth, h = window.innerHeight;
  document.documentElement.style.fontSize = Math.max(8, Math.min(w / 80, h / 45)) + 'px';
}
window.addEventListener('resize', fit); fit();

// ---------- recover an attempt that was interrupted by a refresh/crash (never counted as a failure)
async function recoverInterrupted() {
  const raw = localStorage.getItem('mi.inprogress');
  if (!raw) return;
  localStorage.removeItem('mi.inprogress');
  try {
    const p = JSON.parse(raw);
    if (Date.now() - p.started_at < 6 * 36e5) await post('/api/attempts', { ...p, status: 'interrupted', verification: 'technical', reason: 'technical', ended_at: Date.now(), duration_ms: 0 });
  } catch { /* ignore */ }
}

(async function boot() {
  try {
    await loadState(); await restoreAgent(); await recoverInterrupted();
    if (S.agent) await restoreAgent();
  } catch (e) { console.error(e); }
  if (S.settings.fullscreen === false) { /* volunteer opted out of fullscreen prompts */ }
  render();
  startPadNav();
  startPhones();
})();
