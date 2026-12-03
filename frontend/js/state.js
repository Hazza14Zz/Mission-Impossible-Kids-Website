import { get } from './api.js';
import { setSoundEnabled, setVolume } from './audio.js';
import { agentSummary } from '/games/stats.js';

const PK = 'mi.prefs';
export const prefs = { get() { try { return JSON.parse(localStorage.getItem(PK) || '{}'); } catch { return {}; } },
  set(k, v) { const p = prefs.get(); p[k] = v; localStorage.setItem(PK, JSON.stringify(p)); } };
// device preference wins over the event setting when the visitor has chosen one
export const eff = (k) => { const p = prefs.get(); return p[k] !== undefined ? p[k] : S.settings[k]; };
export const S = { settings: {}, agent: null, test: false, emailMode: 'mock', authed: false, team: null };
export const bus = new EventTarget();
const emit = (n) => bus.dispatchEvent(new CustomEvent(n));

export function applySettingsToDom() {
  const r = document.documentElement;
  r.classList.toggle('reduced', !!eff('reduced_motion') || matchMedia('(prefers-reduced-motion: reduce)').matches);
  r.classList.toggle('contrast', !!eff('high_contrast'));
  setSoundEnabled(eff('sound') !== false); setVolume(prefs.get().volume ?? 1);
}
export async function loadState() {
  const st = await get('/api/state');
  S.settings = st.settings; S.test = st.test; S.emailMode = st.emailMode; S.authed = st.authed;
  applySettingsToDom();
  return st;
}
export async function setAgent(id) {
  if (!id) { S.agent = null; S.team = null; localStorage.removeItem('mi.agent'); localStorage.removeItem('mi.team'); emit('agent'); return null; }
  S.agent = await get('/api/agents/' + id);
  localStorage.setItem('mi.agent', id);
  // a team belongs to its two members only: the next child must never inherit the previous child's partner
  if (S.team && !S.team.members.includes(id)) { S.team = null; localStorage.removeItem('mi.team'); }
  emit('agent');
  return S.agent;
}
export async function refreshAgent() { if (S.agent) { S.agent = await get('/api/agents/' + S.agent.id); emit('agent'); } return S.agent; }
export async function restoreAgent() {
  const id = localStorage.getItem('mi.agent');
  if (id) { try { await setAgent(id); } catch { await setAgent(null); } }
  try { S.team = JSON.parse(localStorage.getItem('mi.team') || 'null'); } catch { S.team = null; }
  if (S.team && S.agent && !S.team.members.includes(S.agent.id)) S.team = null;
}
export function setTeam(team) { S.team = team; team ? localStorage.setItem('mi.team', JSON.stringify(team)) : localStorage.removeItem('mi.team'); emit('agent'); }
export const partnerId = () => (S.team && S.agent ? S.team.members.find((m) => m !== S.agent.id) : null);

export const summary = () => agentSummary(S.agent ? S.agent.attempts : []);
// Missions already dealt with this session: played (pass/fail) or skipped. Used so the wheel avoids repeats.
export function doneIds() {
  if (!S.agent) return [];
  return [...new Set(S.agent.attempts.filter((a) => ['pass', 'fail', 'skipped'].includes(a.status)).map((a) => a.mission_id))];
}
export const targetReached = () => { const tg = S.agent?.session?.target; return tg != null && summary().attemptedUnique >= tg; };
export const difficulty = () => S.agent?.session?.difficulty || 'medium';
