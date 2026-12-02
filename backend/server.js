import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PORT, HOST, ROOT, DATA_DIR, getPin, EMAIL_MODE } from './config.js';
import { saveSecrets, clearSecrets, secretStatus } from './secrets.js';
import * as D from './db.js';
import * as E from './email.js';
import { htmlToPdf, reportPath, BASE, chromePath, closePdf } from './pdf.js';
import { agentReportHtml, eventReportHtml } from './reportHtml.js';
import { eventStats, agentSummary } from '../games/stats.js';
import { MISSIONS } from '../games/missions.js';

const TEST_MODE = process.env.TEST_MODE === '1';
const PIN = getPin();
const tokens = new Map();                       // token -> expiry
let failedPins = 0, lockUntil = 0;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const STATIC = [['/assets/', 'assets'], ['/games/', 'games'], ['/css/', 'frontend/css'], ['/js/', 'frontend/js'], ['/screens/', 'frontend/screens']];
const SEC = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; media-src 'self' blob:; frame-src 'self' blob:; object-src 'self' blob:; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store',
};

const send = (res, status, body, headers = {}) => {
  const isObj = body !== null && typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { ...SEC, ...(isObj ? { 'Content-Type': 'application/json' } : {}), ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
};
const readBody = (req) => new Promise((resolve, reject) => {
  let n = 0; const chunks = [];
  req.on('data', (c) => { n += c.length; if (n > 64 * 1024) { reject(new D.HttpError(413, 'Body too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new D.HttpError(400, 'Invalid JSON')); } });
  req.on('error', reject);
});
const authed = (req, url) => {
  const t = req.headers['x-token'] || url.searchParams.get('t');
  const exp = t && tokens.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { tokens.delete(t); return false; }
  return true;
};
const need = (req, url) => { if (!authed(req, url)) throw new D.HttpError(401, 'Volunteer PIN required'); };
const okHost = (h = '') => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h);

export function publicSettings(s) {
  return { event_name_ar: s.event_name_ar, event_name_en: s.event_name_en, event_date: s.event_date, organizer_ar: s.organizer_ar, organizer_en: s.organizer_en,
    default_missions: s.default_missions, disabled: s.disabled, sound: s.sound, reduced_motion: s.reduced_motion, no_timers: s.no_timers, high_contrast: s.high_contrast,
    deadzone: s.deadzone, memory_seconds: s.memory_seconds, tower_seconds: s.tower_seconds, engineer_seconds: s.engineer_seconds, school_approved: s.school_approved, fullscreen: s.fullscreen, volume: s.volume, default_difficulty: s.default_difficulty };
}
const eventInfo = () => { const s = D.getSettings(); return { ...s, event_ts: Date.parse(s.event_date + 'T12:00:00') || Date.now() }; };

function buildStats(filter = {}) {
  const rows = D.dashboardRows();
  let attempts = rows.attempts;
  if (filter.mission) attempts = attempts.filter((a) => a.mission_id === filter.mission);
  if (filter.difficulty) attempts = attempts.filter((a) => a.difficulty === filter.difficulty);
  const s = D.getSettings();
  const st = eventStats({ ...rows, attempts, dailyLimit: s.email_daily_limit, today: D.day() });
  // average activity per participant: a team attempt counts for BOTH members' own activity time
  const per = {};
  for (const a of attempts.filter((x) => x.status === 'pass' || x.status === 'fail')) {
    const owners = (a.team_id ? D.teamMembers(a.team_id) : [a.agent_id]).filter((o) => !D.one('SELECT volunteer v FROM agents WHERE id=?', o)?.v);
    for (const o of owners) per[o] = (per[o] || 0) + (a.duration_ms || 0);
  }
  const v = Object.values(per);
  st.avgActivityMs = v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : null;
  st.quota = { limit: s.email_daily_limit, acceptedToday: D.acceptedToday() };
  return st;
}

async function makeReports(agentId, langs) {
  const agent = D.getAgent(agentId);
  if (!agent) throw new D.HttpError(404, 'Unknown agent');
  const attempts = D.attemptsForAgent(agentId);
  const out = [];
  for (const lang of langs) {
    const html = agentReportHtml({ lang, agent, attempts, base: BASE, event: eventInfo() });
    const f = await htmlToPdf(html, reportPath(agentId, lang));
    const sum = agentSummary(attempts);
    out.push(D.saveReport({ agent_id: agentId, lang, file: f.file, sha256: f.sha256, summary: { attempted: sum.attemptedUnique, successful: sum.successfulUnique, attempts: sum.totalAttempts } }));
  }
  return out;
}
const pubReport = (r) => r && ({ id: r.id, agent_id: r.agent_id, lang: r.lang, sha256: r.sha256, created_at: r.created_at });
const pubJob = (j) => ({ id: j.id, agent_id: j.agent_id, report_id: j.report_id, lang: j.lang, status: j.status, tries: j.tries, last_error: j.last_error, mode: j.mode, created_at: j.created_at, updated_at: j.updated_at,
  to_masked: j.to_email ? j.to_email.replace(/^(.).*(@.*)$/, '$1***$2') : null, next_try_at: j.next_try_at });

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

async function api(req, res, url) {
  const m = req.method, p = url.pathname;
  let b = null; const body = async () => (b ??= await readBody(req));
  let r;

  if (m === 'GET' && p === '/api/state') {
    const s = D.getSettings();
    return send(res, 200, { settings: publicSettings(s), test: TEST_MODE, emailMode: E.getMode(), authed: authed(req, url), missions: MISSIONS.map((x) => x.id) });
  }
  if (m === 'POST' && p === '/api/auth') {
    if (Date.now() < lockUntil) throw new D.HttpError(429, 'Too many attempts. Wait a moment.');
    const { pin = '' } = await body();
    const a = Buffer.from(String(pin).padEnd(16)), c = Buffer.from(PIN.padEnd(16));
    if (a.length === c.length && timingSafeEqual(a, c) && String(pin) === PIN) {
      failedPins = 0; const t = randomBytes(24).toString('hex'); tokens.set(t, Date.now() + 12 * 36e5);
      return send(res, 200, { token: t });
    }
    if (++failedPins >= 5) { lockUntil = Date.now() + 30_000; failedPins = 0; }
    throw new D.HttpError(403, 'Wrong PIN');
  }
  if (m === 'POST' && p === '/api/agents') {
    const x = await body();
    const diff = ['easy', 'medium', 'hard'].includes(x.difficulty) ? x.difficulty : 'medium';
    const target = x.target === null ? null : [1, 2, 3, 5].includes(x.target) ? x.target : D.getSettings().default_missions;
    const nick = x.guardian_ok === true && x.nickname ? String(x.nickname).trim().slice(0, 24) : null;
    if (x.volunteer === true) need(req, url);                   // a volunteer standing in as a team partner
    return send(res, 201, D.createAgent({ nickname: x.volunteer === true ? null : nick, difficulty: diff, target: x.volunteer === true ? null : target, test: TEST_MODE, volunteer: x.volunteer === true }));
  }
  if (m === 'GET' && p === '/api/agents') { need(req, url); return send(res, 200, D.listAgents()); }
  r = p.match(/^\/api\/agents\/(AGENT-\d{4})$/);
  if (r) {
    if (m === 'GET') {
      const a = D.getAgent(r[1]); if (!a) throw new D.HttpError(404, 'Unknown agent');
      return send(res, 200, { ...a, attempts: D.attemptsForAgent(r[1]), teams: D.teamsForAgent(r[1]) });
    }
    if (m === 'PATCH') {
      const x = await body();
      if (x.nickname !== undefined) { need(req, url); D.setNickname(r[1], x.guardian_ok === true ? x.nickname : null); }
      return send(res, 200, D.updateSession(r[1], x));
    }
  }
  if (m === 'POST' && p === '/api/teams') { const x = await body(); return send(res, 201, D.createTeam(x.agent_ids || [])); }
  if (m === 'POST' && p === '/api/attempts') {
    const x = await body();
    const physical = ['tower', 'engineer'].includes(x.mission_id);
    if (physical && ['pass', 'fail'].includes(x.status)) { need(req, url); x.verification = 'volunteer'; }   // physical results need a volunteer
    else if (x.verification === 'volunteer' && ['pass', 'fail'].includes(x.status)) need(req, url);
    const out = D.recordAttempt(x);
    return send(res, out.duplicate ? 200 : 201, { ...out, stats: typeof out.stats === 'string' ? JSON.parse(out.stats) : out.stats });
  }
  r = p.match(/^\/api\/attempts\/([0-9a-f-]{36})\/correct$/);
  if (m === 'POST' && r) { need(req, url); const x = await body(); return send(res, 200, D.correctAttempt(r[1], x)); }
  if (m === 'GET' && p === '/api/audit') { need(req, url); return send(res, 200, D.allAudit()); }

  // ---- reports
  if (m === 'POST' && p === '/api/reports') {
    need(req, url); const x = await body();
    if (!/^AGENT-\d{4}$/.test(x.agent_id || '')) throw new D.HttpError(400, 'Bad agent');
    const langs = x.lang === 'both' ? ['ar', 'en'] : [x.lang === 'en' ? 'en' : 'ar'];
    return send(res, 201, (await makeReports(x.agent_id, langs)).map(pubReport));
  }
  r = p.match(/^\/api\/reports\/([0-9a-f-]{36})\/pdf$/);
  if (m === 'GET' && r) {
    need(req, url); const rep = D.getReport(r[1]); if (!rep) throw new D.HttpError(404, 'No such report');
    const buf = fs.readFileSync(rep.file);
    return send(res, 200, buf, { 'Content-Type': 'application/pdf', 'Content-Disposition': `${url.searchParams.get('dl') ? 'attachment' : 'inline'}; filename="${E.attachmentName(rep.agent_id, rep.lang)}"` });
  }
  r = p.match(/^\/api\/agents\/(AGENT-\d{4})\/reports$/);
  if (m === 'GET' && r) { need(req, url); return send(res, 200, D.reportsForAgent(r[1]).map(pubReport)); }

  // ---- email
  if (m === 'POST' && p === '/api/email') {
    need(req, url); const x = await body();
    const out = E.enqueue({ agent_id: x.agent_id, report_id: x.report_id, to: x.to, to2: x.to2, consent: x.consent });
    return send(res, out.duplicate ? 200 : 201, { duplicate: out.duplicate, job: pubJob(out.job) });
  }
  if (m === 'GET' && p === '/api/email') {
    need(req, url); const s = D.getSettings();
    return send(res, 200, { jobs: D.listJobs().map(pubJob), quota: { limit: s.email_daily_limit, acceptedToday: D.acceptedToday() }, mode: E.getMode() });
  }
  r = p.match(/^\/api\/email\/([0-9a-f-]{36})\/(retry|cancel|check)$/);
  if (m === 'POST' && r) {
    need(req, url);
    const j = r[2] === 'retry' ? await E.manualRetry(r[1]) : r[2] === 'cancel' ? E.cancelJob(r[1]) : await E.checkDelivery(r[1]);
    return send(res, 200, j ? pubJob(j) : null);
  }

  // ---- settings & admin
  if (m === 'GET' && p === '/api/settings') { need(req, url); return send(res, 200, D.getSettings()); }
  if (m === 'PUT' && p === '/api/settings') { need(req, url); return send(res, 200, D.setSettings(await body())); }
  if (m === 'GET' && p === '/api/admin/stats') {
    need(req, url);
    return send(res, 200, buildStats({ mission: url.searchParams.get('mission') || '', difficulty: url.searchParams.get('difficulty') || '' }));
  }
  if (m === 'GET' && p === '/api/admin/agents') {
    need(req, url);
    return send(res, 200, D.listAgents().map((a) => ({ id: a.id, nickname: a.nickname, created_at: a.created_at, session_status: a.session_status, difficulty: a.difficulty, summary: (({ missions, ...rest }) => ({ ...rest, missions: missions.map((x) => ({ mission_id: x.mission_id, attempts: x.attempts, success: x.success })) }))(agentSummary(D.attemptsForAgent(a.id))) })));
  }
  if (m === 'GET' && p === '/api/admin/export.csv') {
    need(req, url);
    const rows = D.allAttempts();
    const head = 'attempt_id,agent_id,team_id,mission,difficulty,status,verification,reason,duration_s,attempt_no,started_at,corrected';
    const lines = rows.map((a) => [a.id, a.agent_id || '', a.team_id || '', a.mission_id, a.difficulty, a.status, a.verification, a.reason || '', Math.round((a.duration_ms || 0) / 100) / 10, a.attempt_no, a.started_at ? new Date(a.started_at).toISOString() : '', a.corrected].map(csvCell).join(','));
    return send(res, 200, '﻿' + [head, ...lines].join('\r\n'), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="mission_attempts_anonymized.csv"' });
  }
  if (m === 'GET' && p === '/api/admin/event-report.pdf') {
    need(req, url);
    const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'ar';
    const html = eventReportHtml({ lang, stats: buildStats(), base: BASE, event: eventInfo(), test: TEST_MODE });
    const f = await htmlToPdf(html, path.join(DATA_DIR, 'reports', `EVENT_${lang}.pdf`));
    return send(res, 200, fs.readFileSync(f.file), { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="Mission_Impossible_Event_Report_${lang.toUpperCase()}.pdf"` });
  }
  if (m === 'POST' && p === '/api/admin/purge') {
    need(req, url); const x = await body();
    const out = D.purgePersonal({ all: x.all === true });
    if (x.all === true) {
      let files = 0;
      for (const rep of D.all('SELECT id, file FROM reports')) { try { fs.rmSync(rep.file, { force: true }); files++; } catch { /* ignore */ } }
      fs.rmSync(path.join(DATA_DIR, 'mock_outbox'), { recursive: true, force: true });
      out.pdfs = files;
    }
    return send(res, 200, out);
  }
  if (m === 'GET' && p === '/api/secrets') { need(req, url); return send(res, 200, { ...secretStatus(), mode: E.getMode(), data_dir: DATA_DIR }); }
  if (m === 'PUT' && p === '/api/secrets') { need(req, url); const x = await body(); return send(res, 200, saveSecrets({ api_key: x.api_key, sender_email: x.sender_email })); }
  if (m === 'DELETE' && p === '/api/secrets') { need(req, url); return send(res, 200, clearSecrets()); }
  if (m === 'POST' && p === '/api/admin/backup') {
    need(req, url);
    const f = D.backupTo(path.join(DATA_DIR, 'backups', `mission_${new Date().toISOString().replace(/[:.]/g, '-')}.db`));
    return send(res, 200, { file: f });
  }
  if (m === 'POST' && p === '/api/admin/export-reports') {
    need(req, url);
    const dir = path.join(DATA_DIR, 'exports', `reports_${new Date().toISOString().replace(/[:.]/g, '-')}`);
    fs.mkdirSync(dir, { recursive: true });
    let n = 0;
    for (const rep of D.all('SELECT file FROM reports')) { try { fs.copyFileSync(rep.file, path.join(dir, path.basename(rep.file))); n++; } catch { /* missing file */ } }
    return send(res, 200, { dir, files: n });
  }
  if (m === 'POST' && p === '/api/admin/reset') {
    need(req, url); const x = await body();
    if (x.confirm !== 'RESET') throw new D.HttpError(400, 'Type RESET to confirm');
    const backup = D.backupTo(path.join(DATA_DIR, 'backups', `before_reset_${new Date().toISOString().replace(/[:.]/g, '-')}.db`));
    const files = D.all('SELECT file FROM reports');
    const counts = D.resetEvent();
    for (const rep of files) { try { fs.rmSync(rep.file, { force: true }); } catch { /* ignore */ } }
    fs.rmSync(path.join(DATA_DIR, 'mock_outbox'), { recursive: true, force: true });
    return send(res, 200, { reset: true, backup, counts });
  }
  if (m === 'GET' && p === '/api/health') return send(res, 200, { ok: true, chrome: !!chromePath(), emailMode: E.getMode() });
  throw new D.HttpError(404, 'Not found');
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/' || p === '/index.html') p = '/__index';
  let file = null;
  if (p === '/__index') file = path.join(ROOT, 'frontend', 'index.html');
  else for (const [prefix, dir] of STATIC) if (p.startsWith(prefix)) { file = path.join(ROOT, dir, p.slice(prefix.length)); break; }
  if (!file) return send(res, 404, 'Not found');
  const norm = path.normalize(file);
  if (!STATIC.some(([, d]) => norm.startsWith(path.join(ROOT, d) + path.sep)) && !norm.endsWith(path.join('frontend', 'index.html'))) return send(res, 403, 'Forbidden');
  if (!fs.existsSync(norm) || !fs.statSync(norm).isFile()) return send(res, 404, 'Not found');
  const ext = path.extname(norm).toLowerCase();
  if (!MIME[ext]) return send(res, 403, 'Forbidden');
  return send(res, 200, fs.readFileSync(norm), { 'Content-Type': MIME[ext], 'Cache-Control': ext === '.html' ? 'no-store' : 'max-age=3600' });
}

export const server = http.createServer(async (req, res) => {
  try {
    if (!okHost(req.headers.host)) return send(res, 403, 'Bad host');
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const o = req.headers.origin;
      if (o && new URL(o).host !== req.headers.host) return send(res, 403, { error: 'Bad origin' });
    }
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return serveStatic(req, res, url);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error('[error]', e.message);
    send(res, status, { error: status === 500 ? 'Server error' : e.message });
  }
});

export function start(port = PORT) {
  return new Promise((resolve) => {
    E.startWorker();
    D.purgePersonal();
    setInterval(() => D.purgePersonal(), 3_600_000).unref();
    server.listen(port, HOST, () => resolve(server));
  });
}
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  start().then(() => {
    console.log('\n  Mission Impossible - Kids Edition');
    console.log(`  http://localhost:${PORT}   (loopback only)`);
    console.log(`  Volunteer PIN: ${PIN}`);
    console.log(`  Email mode: ${EMAIL_MODE}${TEST_MODE ? '   TEST DATA MODE' : ''}\n`);
  });
  process.on('SIGINT', async () => { await closePdf(); process.exit(0); });
}
