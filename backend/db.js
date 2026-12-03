import { DatabaseSync } from 'node:sqlite';
import { randomUUID, createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DATA_DIR } from './config.js';

export const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'mission.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY, seq INTEGER UNIQUE NOT NULL, nickname TEXT, created_at INTEGER NOT NULL, test_data INTEGER DEFAULT 0, volunteer INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id), difficulty TEXT NOT NULL DEFAULT 'medium',
  target INTEGER, status TEXT NOT NULL DEFAULT 'active', started_at INTEGER NOT NULL, ended_at INTEGER);
CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY, seq INTEGER UNIQUE NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS team_members (
  team_id TEXT NOT NULL REFERENCES teams(id), agent_id TEXT NOT NULL REFERENCES agents(id), PRIMARY KEY (team_id, agent_id));
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY, agent_id TEXT REFERENCES agents(id), team_id TEXT REFERENCES teams(id),
  session_id TEXT, mission_id TEXT NOT NULL, difficulty TEXT NOT NULL, started_at INTEGER, ended_at INTEGER,
  duration_ms INTEGER DEFAULT 0, attempt_no INTEGER NOT NULL, stats TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL CHECK (status IN ('pass','fail','skipped','cancelled','interrupted')),
  verification TEXT NOT NULL DEFAULT 'auto', reason TEXT, corrected INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL, CHECK (agent_id IS NOT NULL OR team_id IS NOT NULL));
CREATE INDEX IF NOT EXISTS idx_att_agent ON attempts(agent_id);
CREATE INDEX IF NOT EXISTS idx_att_team ON attempts(team_id);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, attempt_id TEXT NOT NULL, at INTEGER NOT NULL, action TEXT NOT NULL,
  before TEXT, after TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id), lang TEXT NOT NULL, file TEXT NOT NULL,
  sha256 TEXT NOT NULL, created_at INTEGER NOT NULL, summary TEXT);
CREATE TABLE IF NOT EXISTS email_jobs (
  id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id), report_id TEXT NOT NULL REFERENCES reports(id),
  lang TEXT NOT NULL, to_email TEXT, to_hash TEXT NOT NULL, status TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
  last_error TEXT, provider_id TEXT, mode TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  updated_day TEXT, next_try_at INTEGER, consent_at INTEGER NOT NULL);
`);

const now = () => Date.now();
export const day = (t = now()) => new Date(t).toLocaleDateString('en-CA'); // YYYY-MM-DD, local

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
const one = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

// ---------- settings
export const DEFAULT_SETTINGS = {
  event_name_ar: 'يوم الطفل العالمي', event_name_en: "World Children's Day",
  event_date: '2026-12-03', organizer_ar: 'مركز حي المحمدية النموذجي', organizer_en: 'Al-Muhammadiyah Model Neighborhood Center',
  default_missions: 3, disabled: [], sound: true, reduced_motion: false, no_timers: false, high_contrast: false,
  deadzone: 0.2, memory_seconds: { easy: 10, medium: 7, hard: 5 },
  email_daily_limit: 280, email_retention_hours: 24, tower_seconds: { easy: 90, medium: 120, hard: 150 },
  engineer_seconds: 60, school_approved: false, fullscreen: true,
  sender_name: 'العميل الصغير | Mission Impossible', email_live: false, volume: 0.8, default_difficulty: 'easy',
};
export function getSettings() {
  const s = { ...DEFAULT_SETTINGS };
  for (const r of all('SELECT key, value FROM settings')) { try { s[r.key] = JSON.parse(r.value); } catch { /* ignore */ } }
  return s;
}
export function setSettings(patch) {
  const allowed = Object.keys(DEFAULT_SETTINGS);
  tx(() => {
    for (const [k, v] of Object.entries(patch)) {
      if (!allowed.includes(k)) continue;
      run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, JSON.stringify(v));
    }
  });
  return getSettings();
}

// ---------- agents & sessions
export function createAgent({ nickname = null, difficulty = 'medium', target = 3, test = false, volunteer = false } = {}) {
  return tx(() => {
    const seq = (one('SELECT MAX(seq) m FROM agents').m || 0) + 1;
    const id = 'AGENT-' + String(seq).padStart(4, '0');
    run('INSERT INTO agents(id,seq,nickname,created_at,test_data,volunteer) VALUES(?,?,?,?,?,?)', id, seq, nickname, now(), test ? 1 : 0, volunteer ? 1 : 0);
    const sid = randomUUID();
    run('INSERT INTO sessions(id,agent_id,difficulty,target,started_at) VALUES(?,?,?,?,?)', sid, id, difficulty, target, now());
    return getAgent(id);
  });
}
export function getAgent(id) {
  const agent = one('SELECT * FROM agents WHERE id=?', id);
  if (!agent) return null;
  const session = one("SELECT * FROM sessions WHERE agent_id=? ORDER BY started_at DESC LIMIT 1", id);
  return { ...agent, session };
}
export function listAgents() {
  return all(`SELECT a.*, s.status AS session_status, s.difficulty, s.target,
    (SELECT COUNT(*) FROM attempts t WHERE t.agent_id=a.id OR t.team_id IN (SELECT team_id FROM team_members m WHERE m.agent_id=a.id)) AS attempts
    FROM agents a LEFT JOIN sessions s ON s.agent_id=a.id AND s.started_at=(SELECT MAX(started_at) FROM sessions WHERE agent_id=a.id)
    ORDER BY a.seq DESC`).filter((a) => !a.volunteer);
}
export function updateSession(agentId, patch) {
  const s = one('SELECT * FROM sessions WHERE agent_id=? ORDER BY started_at DESC LIMIT 1', agentId);
  if (!s) return null;
  const diff = ['easy', 'medium', 'hard'].includes(patch.difficulty) ? patch.difficulty : s.difficulty;
  const target = patch.target === null ? null : Number.isInteger(patch.target) && patch.target > 0 && patch.target <= 10 ? patch.target : s.target;
  let status = s.status, ended = s.ended_at;
  if (patch.status === 'completed' && s.status !== 'completed') { status = 'completed'; ended = now(); }
  if (patch.status === 'active') { status = 'active'; ended = null; }
  run('UPDATE sessions SET difficulty=?, target=?, status=?, ended_at=? WHERE id=?', diff, target, status, ended, s.id);
  return getAgent(agentId);
}
export function setNickname(agentId, nickname) {
  const n = nickname ? String(nickname).trim().slice(0, 30) : null;
  run('UPDATE agents SET nickname=? WHERE id=?', n || null, agentId);
}

// ---------- teams
export function createTeam(agentIds) {
  const ids = [...new Set(agentIds)];
  if (ids.length !== 2) throw httpErr(400, 'A team needs two different agents');
  for (const id of ids) if (!one('SELECT 1 x FROM agents WHERE id=?', id)) throw httpErr(404, 'Unknown agent ' + id);
  return tx(() => {
    const seq = (one('SELECT MAX(seq) m FROM teams').m || 0) + 1;
    const id = 'TEAM-' + String(seq).padStart(4, '0');
    run('INSERT INTO teams(id,seq,created_at) VALUES(?,?,?)', id, seq, now());
    for (const a of ids) run('INSERT INTO team_members(team_id,agent_id) VALUES(?,?)', id, a);
    return { id, members: ids };
  });
}
export const teamMembers = (teamId) => all('SELECT agent_id FROM team_members WHERE team_id=?', teamId).map((r) => r.agent_id);

// ---------- attempts
export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export const httpErr = (s, m) => new HttpError(s, m);
const STATUSES = ['pass', 'fail', 'skipped', 'cancelled', 'interrupted'];
const VERIFS = ['auto', 'volunteer', 'cancelled', 'skipped', 'technical'];
const MISSIONS = ['reverse', 'glitch', 'secret', 'detective', 'memory', 'robot', 'tower', 'dual', 'engineer', 'sound'];
const REASONS = ['tower_collapsed', 'bridge_load', 'time_expired', 'wrong_answer', 'gave_up', 'technical', 'other', null];

export function recordAttempt(a) {
  if (!a || typeof a !== 'object') throw httpErr(400, 'Bad attempt');
  if (!/^[0-9a-f-]{36}$/.test(a.id || '')) throw httpErr(400, 'Attempt id must be a UUID');
  if (!MISSIONS.includes(a.mission_id)) throw httpErr(400, 'Unknown mission');
  if (!STATUSES.includes(a.status)) throw httpErr(400, 'Bad status');
  if (!['easy', 'medium', 'hard'].includes(a.difficulty)) throw httpErr(400, 'Bad difficulty');
  const verification = VERIFS.includes(a.verification) ? a.verification : 'auto';
  const reason = REASONS.includes(a.reason ?? null) ? (a.reason ?? null) : 'other';
  const stats = JSON.stringify(a.stats && typeof a.stats === 'object' ? a.stats : {});
  if (stats.length > 4000) throw httpErr(400, 'Stats too large');
  const existing = one('SELECT * FROM attempts WHERE id=?', a.id);
  if (existing) return { ...existing, duplicate: true };           // idempotent: no duplicate records
  return tx(() => {
    let agent_id = null, team_id = null, ownerSql, ownerVal;
    if (a.team_id) {
      const members = teamMembers(a.team_id);
      if (members.length !== 2) throw httpErr(400, 'Unknown team');
      team_id = a.team_id; ownerSql = 'team_id=?'; ownerVal = team_id;
    } else {
      if (!one('SELECT 1 x FROM agents WHERE id=?', a.agent_id)) throw httpErr(404, 'Unknown agent');
      agent_id = a.agent_id; ownerSql = 'agent_id=?'; ownerVal = agent_id;
    }
    const no = (one(`SELECT COUNT(*) c FROM attempts WHERE ${ownerSql} AND mission_id=?`, ownerVal, a.mission_id).c) + 1;
    const dur = Math.max(0, Math.min(36e5, Math.round(+a.duration_ms || 0)));
    const sess = agent_id ? one('SELECT id FROM sessions WHERE agent_id=? ORDER BY started_at DESC LIMIT 1', agent_id)?.id : null;
    run(`INSERT INTO attempts(id,agent_id,team_id,session_id,mission_id,difficulty,started_at,ended_at,duration_ms,attempt_no,stats,status,verification,reason,created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      a.id, agent_id, team_id, sess, a.mission_id, a.difficulty, +a.started_at || null, +a.ended_at || now(), dur, no, stats, a.status, verification, reason, now());
    return one('SELECT * FROM attempts WHERE id=?', a.id);
  });
}
export function correctAttempt(id, { status, reason = null, note = '' }) {
  if (!['pass', 'fail', 'skipped', 'cancelled'].includes(status)) throw httpErr(400, 'Bad status');
  return tx(() => {
    const before = one('SELECT * FROM attempts WHERE id=?', id);
    if (!before) throw httpErr(404, 'Unknown attempt');
    const r = REASONS.includes(reason) ? reason : 'other';
    run("UPDATE attempts SET status=?, reason=?, verification='volunteer', corrected=1 WHERE id=?", status, r, id);
    const after = one('SELECT * FROM attempts WHERE id=?', id);
    run('INSERT INTO audit(attempt_id,at,action,before,after,note) VALUES(?,?,?,?,?,?)', id, now(), 'correct',
      JSON.stringify({ status: before.status, reason: before.reason, verification: before.verification }),
      JSON.stringify({ status: after.status, reason: after.reason, verification: after.verification }), String(note || '').slice(0, 120));
    return after;
  });
}
export const auditFor = (id) => all('SELECT * FROM audit WHERE attempt_id=? ORDER BY id', id);
export const allAudit = () => all('SELECT * FROM audit ORDER BY id DESC LIMIT 200');

const parse = (r) => ({ ...r, stats: JSON.parse(r.stats || '{}') });
// All attempts that belong to an agent: own + those of teams they joined (each team attempt is ONE row).
export function attemptsForAgent(agentId) {
  return all(`SELECT * FROM attempts WHERE agent_id=? OR team_id IN (SELECT team_id FROM team_members WHERE agent_id=?) ORDER BY COALESCE(started_at, created_at)`, agentId, agentId).map(parse);
}
export function teamsForAgent(agentId) {
  return all('SELECT t.id FROM teams t JOIN team_members m ON m.team_id=t.id WHERE m.agent_id=?', agentId)
    .map((t) => ({ id: t.id, members: teamMembers(t.id) }));
}
export const allAttempts = () => all('SELECT * FROM attempts ORDER BY created_at').map(parse);

// ---------- reports
export function saveReport({ agent_id, lang, file, sha256, summary }) {
  const id = randomUUID();
  run('INSERT INTO reports(id,agent_id,lang,file,sha256,created_at,summary) VALUES(?,?,?,?,?,?,?)', id, agent_id, lang, file, sha256, now(), JSON.stringify(summary || {}));
  return getReport(id);
}
export const getReport = (id) => one('SELECT * FROM reports WHERE id=?', id);
export const reportsForAgent = (agentId) => all('SELECT id, agent_id, lang, sha256, created_at FROM reports WHERE agent_id=? ORDER BY created_at DESC', agentId);
export const allReports = () => all('SELECT id, agent_id, lang, created_at FROM reports');

// ---------- email jobs
export const hashEmail = (e) => createHash('sha256').update(String(e).trim().toLowerCase()).digest('hex');
export const getJob = (id) => one('SELECT * FROM email_jobs WHERE id=?', id);
export const listJobs = () => all('SELECT * FROM email_jobs ORDER BY created_at DESC LIMIT 300');
export function createJob({ agent_id, report_id, lang, to, mode }) {
  const to_hash = hashEmail(to);
  return tx(() => {
    const dup = one(`SELECT * FROM email_jobs WHERE report_id=? AND to_hash=? AND status NOT IN ('failed','cancelled')`, report_id, to_hash);
    if (dup) return { job: dup, duplicate: true };
    const id = randomUUID();
    run(`INSERT INTO email_jobs(id,agent_id,report_id,lang,to_email,to_hash,status,mode,created_at,updated_at,updated_day,next_try_at,consent_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, agent_id, report_id, lang, to, to_hash, 'queued', mode, now(), now(), day(), now(), now());
    return { job: getJob(id), duplicate: false };
  });
}
export function updateJob(id, patch) {
  const j = getJob(id); if (!j) return null;
  const m = { ...j, ...patch, updated_at: now(), updated_day: day() };
  run('UPDATE email_jobs SET status=?, tries=?, last_error=?, provider_id=?, updated_at=?, updated_day=?, next_try_at=?, to_email=? WHERE id=?',
    m.status, m.tries, m.last_error ?? null, m.provider_id ?? null, m.updated_at, m.updated_day, m.next_try_at ?? null, m.to_email ?? null, id);
  return getJob(id);
}
export function acceptedToday() {
  return one(`SELECT COUNT(*) c FROM email_jobs WHERE status IN ('accepted','delivered') AND updated_day=?`, day()).c;
}

// ---------- privacy
export function purgePersonal({ all: everything = false } = {}) {
  const cutoff = now() - getSettings().email_retention_hours * 36e5;
  return tx(() => {
    const where = everything ? '1=1' : "(status IN ('accepted','delivered','failed','cancelled') AND updated_at < ?)";
    if (everything) run("UPDATE email_jobs SET status='cancelled', last_error='purged' WHERE status IN ('queued','awaiting_internet','daily_limit')");
    const r = everything
      ? run(`UPDATE email_jobs SET to_email=NULL WHERE to_email IS NOT NULL AND status <> 'sending'`)
      : run(`UPDATE email_jobs SET to_email=NULL WHERE to_email IS NOT NULL AND ${where}`, cutoff);
    let nick = 0;
    if (everything) nick = run('UPDATE agents SET nickname=NULL WHERE nickname IS NOT NULL').changes;
    return { emails: Number(r.changes), nicknames: Number(nick) };
  });
}
export function backupTo(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  return file;
}
// Protected event reset: removes every participant record. Settings stay.
export function resetEvent() {
  return tx(() => {
    const counts = {};
    for (const t of ['email_jobs', 'reports', 'audit', 'attempts', 'team_members', 'teams', 'sessions', 'agents']) {
      counts[t] = Number(run(`DELETE FROM ${t}`).changes);
    }
    return counts;
  });
}
export function dashboardRows() {
  return {
    agents: all('SELECT id, created_at FROM agents WHERE volunteer=0'),
    sessions: all('SELECT agent_id, status, difficulty FROM sessions WHERE agent_id IN (SELECT id FROM agents WHERE volunteer=0)'),
    teams: all('SELECT id FROM teams'),
    reports: allReports(),
    emails: all('SELECT id, status, updated_day FROM email_jobs'),
    attempts: allAttempts(),
  };
}
export { all, one, run };
