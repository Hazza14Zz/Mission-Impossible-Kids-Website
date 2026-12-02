// Saving attempts: written to the server immediately; if the server is unreachable they wait in a local outbox.
import { post } from './api.js';
import { uuid } from './util.js';
import { S, refreshAgent } from './state.js';

const KEY = 'mi.pending';
const pending = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const savePending = (l) => localStorage.setItem(KEY, JSON.stringify(l));

export async function flushPending() {
  const list = pending(); if (!list.length) return 0;
  const left = [];
  for (const a of list) {
    try { await post('/api/attempts', a); } catch (e) { if (!e.status || e.status >= 500) left.push(a); else if (e.status === 401) left.push(a); }
  }
  savePending(left);
  return list.length - left.length;
}
export async function recordAttempt(a) {
  try {
    const r = await post('/api/attempts', a);
    await flushPending();
    await refreshAgent();
    return r;
  } catch (e) {
    if (!e.status || e.status >= 500 || e.status === 401) { savePending([...pending(), a]); }
    throw e;
  }
}
export const pendingCount = () => pending().length;
export const beginAttempt = (missionId, difficulty) => {
  const owner = missionId === 'dual' ? { team_id: S.team.id } : { agent_id: S.agent.id };
  const a = { id: uuid(), ...owner, mission_id: missionId, difficulty, started_at: Date.now() };
  localStorage.setItem('mi.inprogress', JSON.stringify(a));
  return a;
};
export const endAttempt = () => localStorage.removeItem('mi.inprogress');
