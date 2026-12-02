// Bilingual strings. Arabic is the default. Static text uses <span data-i18n="key"> so a language switch
// updates the page in place without re-rendering (and without disturbing a running game).
import { STRINGS } from './strings.js';
import { esc } from './util.js';

let lang = localStorage.getItem('mi.lang') === 'en' ? 'en' : 'ar';
export const getLang = () => lang;
const listeners = new Set();
export const onLang = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function t(key, vars) {
  const e = STRINGS[key];
  let s = e ? (e[lang] ?? e.en) : key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}
// Static text node that re-translates itself on language switch.
export const T = (key, vars) => `<span data-i18n="${key}"${vars ? ` data-vars='${esc(JSON.stringify(vars))}'` : ''}>${esc(t(key, vars))}</span>`;
export const A = (attr, key) => `${attr}="${esc(t(key))}" data-i18n-attr="${attr}:${key}"`;

export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    let vars; if (el.dataset.vars) { try { vars = JSON.parse(el.dataset.vars); } catch { /* ignore */ } }
    el.textContent = t(el.dataset.i18n, vars);
  });
  root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    for (const pair of el.dataset.i18nAttr.split(';')) { const [a, k] = pair.split(':'); el.setAttribute(a, t(k)); }
  });
}
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'ar';
  localStorage.setItem('mi.lang', lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  applyI18n(document);
  listeners.forEach((f) => f(lang));
}
export const toggleLang = () => setLang(lang === 'ar' ? 'en' : 'ar');
export const tn = (obj) => (obj ? obj[lang] ?? obj.en : '');          // pick {ar,en} object
export function initLang() { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; }
// Digits: Arabic UI uses Western digits so numbers match controllers, timers and reports.
export const num = (n) => String(n);
