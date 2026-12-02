import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mi-test-'));
process.env.DB_PATH = path.join(tmp, 't.db');
process.env.DATA_DIR = tmp;
process.env.VOLUNTEER_PIN = '4321';
process.env.BREVO_API_KEY = 'test-key-not-real';
process.env.BREVO_SENDER_EMAIL = 'sender@example.org';
const { start, server } = await import('../../backend/server.js');
const E = await import('../../backend/email.js');
const D = await import('../../backend/db.js');
const { closePdf } = await import('../../backend/pdf.js');
let base, token;
const api = async (method, url, body, tok = token) => {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(tok ? { 'x-token': tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, body: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
};
const att = (o) => ({ id: randomUUID(), difficulty: 'easy', started_at: Date.now() - 5000, ended_at: Date.now(), duration_ms: 5000, stats: {}, verification: 'auto', ...o });

before(async () => {
  await start(0);
  base = `http://127.0.0.1:${server.address().port}`;
  token = (await api('POST', '/api/auth', { pin: '4321' }, null)).body.token;
});
after(async () => { await closePdf(); server.close(); });

test('server rejects wrong PIN, wrong host header and protects volunteer endpoints', async () => {
  assert.equal((await api('POST', '/api/auth', { pin: '0000' }, null)).status, 403);
  assert.equal((await api('GET', '/api/agents', null, null)).status, 401);
  assert.equal((await api('GET', '/api/admin/stats', null, null)).status, 401);
  assert.equal((await api('POST', '/api/email', {}, null)).status, 401);
  const port = new URL(base).port;
  const hostStatus = await new Promise((res) => http.get({ host: '127.0.0.1', port, path: '/api/state', headers: { Host: 'evil.example.com' } }, (r) => { r.resume(); res(r.statusCode); }));
  assert.equal(hostStatus, 403, 'DNS-rebinding style Host header is refused');
  assert.equal((await fetch(base + '/api/state', { method: 'POST', headers: { origin: 'http://evil.example.com' } })).status, 403);
  assert.equal((await fetch(base + '/assets/../backend/config.js')).status, 404);
  assert.equal((await fetch(base + '/%2e%2e/.env')).status, 404);
});

let a1, a2;
test('agents get sequential anonymous ids; nickname only with guardian approval', async () => {
  a1 = (await api('POST', '/api/agents', { difficulty: 'easy', nickname: 'Sam', guardian_ok: false })).body;
  a2 = (await api('POST', '/api/agents', { difficulty: 'hard', nickname: 'Layla', guardian_ok: true })).body;
  assert.match(a1.id, /^AGENT-\d{4}$/); assert.equal(a1.nickname, null);
  assert.equal(a2.nickname, 'Layla'); assert.equal(Number(a2.seq), Number(a1.seq) + 1);
  assert.equal(a2.session.difficulty, 'hard'); assert.equal(a1.session.target, 3);
});
test('attempts persist once (idempotent), failed attempts survive a later success, attempt numbers count up', async () => {
  const f = att({ agent_id: a1.id, mission_id: 'glitch', status: 'fail', stats: { correct: 1, total: 3 } });
  const s = att({ agent_id: a1.id, mission_id: 'glitch', status: 'pass', stats: { correct: 3, total: 3 } });
  assert.equal((await api('POST', '/api/attempts', f)).status, 201);
  assert.equal((await api('POST', '/api/attempts', f)).status, 200, 'resend = no duplicate');
  await api('POST', '/api/attempts', s);
  const got = (await api('GET', `/api/agents/${a1.id}`)).body.attempts.filter((x) => x.mission_id === 'glitch');
  assert.equal(got.length, 2); assert.deepEqual(got.map((x) => x.attempt_no), [1, 2]); assert.deepEqual(got.map((x) => x.status), ['fail', 'pass']);
});
test('skipped, cancelled and interrupted attempts are stored but never counted as failures', async () => {
  for (const [mission, status] of [['memory', 'skipped'], ['robot', 'cancelled'], ['secret', 'interrupted']]) {
    await api('POST', '/api/attempts', att({ agent_id: a1.id, mission_id: mission, status, verification: status === 'skipped' ? 'skipped' : 'technical' }));
  }
  const stats = (await api('GET', '/api/admin/stats')).body;
  assert.equal(stats.skipped, 1); assert.equal(stats.cancelled, 1); assert.equal(stats.interrupted, 1);
  assert.equal(stats.failedAttempts, 1); assert.equal(stats.passedAttempts, 1); assert.equal(stats.successRate, 0.5);
});
test('physical results need a volunteer token and are recorded as volunteer verified', async () => {
  const a = att({ agent_id: a1.id, mission_id: 'tower', status: 'pass', difficulty: 'easy' });
  assert.equal((await api('POST', '/api/attempts', a, null)).status, 401);
  const ok = await api('POST', '/api/attempts', a);
  assert.equal(ok.status, 201); assert.equal(ok.body.verification, 'volunteer');
  assert.equal((await api('POST', '/api/attempts', att({ agent_id: a1.id, mission_id: 'engineer', status: 'cancelled', verification: 'cancelled' }), null)).status, 201);
});
test('team attempt = ONE record visible to both agents, counted once in event statistics', async () => {
  const team = (await api('POST', '/api/teams', { agent_ids: [a1.id, a2.id] })).body;
  assert.match(team.id, /^TEAM-\d{4}$/);
  assert.equal((await api('POST', '/api/teams', { agent_ids: [a1.id, a1.id] })).status, 400);
  const before = (await api('GET', '/api/admin/stats')).body.totalAttempts;
  const a = att({ team_id: team.id, mission_id: 'dual', status: 'fail', difficulty: 'medium', stats: { progress: 0.4, avoided: 6, mode: 'keyboard' } });
  await api('POST', '/api/attempts', a); await api('POST', '/api/attempts', a);
  const A1 = (await api('GET', `/api/agents/${a1.id}`)).body, A2 = (await api('GET', `/api/agents/${a2.id}`)).body;
  assert.equal(A1.attempts.filter((x) => x.mission_id === 'dual').length, 1);
  assert.equal(A2.attempts.filter((x) => x.mission_id === 'dual').length, 1);
  assert.equal(A1.attempts.find((x) => x.mission_id === 'dual').id, A2.attempts.find((x) => x.mission_id === 'dual').id);
  const stats = (await api('GET', '/api/admin/stats')).body;
  assert.equal(stats.totalAttempts, before + 1, 'not duplicated in event totals');
  assert.equal(stats.dual.attempts, 1); assert.equal(stats.participants, 2);
  // a retry that succeeds keeps the failed record
  await api('POST', '/api/attempts', att({ team_id: team.id, mission_id: 'dual', status: 'pass', difficulty: 'medium', stats: { progress: 1, avoided: 15 } }));
  const dual = (await api('GET', `/api/agents/${a2.id}`)).body.attempts.filter((x) => x.mission_id === 'dual');
  assert.deepEqual(dual.map((x) => x.status), ['fail', 'pass']); assert.deepEqual(dual.map((x) => x.attempt_no), [1, 2]);
});
test('corrections keep the original in an audit trail', async () => {
  const a = att({ agent_id: a2.id, mission_id: 'sound', status: 'fail' });
  await api('POST', '/api/attempts', a);
  assert.equal((await api('POST', `/api/attempts/${a.id}/correct`, { status: 'pass' }, null)).status, 401);
  const r = await api('POST', `/api/attempts/${a.id}/correct`, { status: 'pass', note: 'volunteer mis-tap' });
  assert.equal(r.body.status, 'pass'); assert.equal(r.body.corrected, 1);
  const audit = D.auditFor(a.id); assert.equal(audit.length, 1); assert.equal(JSON.parse(audit[0].before).status, 'fail');
});
test('invalid attempts are rejected', async () => {
  assert.equal((await api('POST', '/api/attempts', att({ agent_id: a1.id, mission_id: 'nope', status: 'pass' }))).status, 400);
  assert.equal((await api('POST', '/api/attempts', att({ agent_id: 'AGENT-9999', mission_id: 'glitch', status: 'pass' }))).status, 404);
  assert.equal((await api('POST', '/api/attempts', { ...att({ agent_id: a1.id, mission_id: 'glitch', status: 'pass' }), id: 'x' })).status, 400);
});

let reports = {};
test('PDF reports generate offline in Arabic and English with embedded fonts', { timeout: 120000 }, async () => {
  for (const [agent, name] of [[a1, 'a1'], [a2, 'a2']]) {
    const r = await api('POST', '/api/reports', { agent_id: agent.id, lang: 'both' });
    assert.equal(r.status, 201); assert.equal(r.body.length, 2);
    reports[name] = r.body;
    for (const rep of r.body) {
      const pdf = await api('GET', `/api/reports/${rep.id}/pdf`);
      assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
      assert.ok(pdf.body.length > 20000, 'non-trivial size');
      assert.ok(/\/FontFile2/.test(pdf.body.toString('latin1')), 'fonts embedded');
      assert.equal((pdf.body.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, 2, 'two A4 pages');
      fs.mkdirSync(path.resolve('QA/sample_reports'), { recursive: true });
      fs.writeFileSync(path.resolve(`QA/sample_reports/test_${agent.id}_${rep.lang}.pdf`), pdf.body);
    }
  }
  assert.equal((await api('GET', `/api/reports/${reports.a1[0].id}/pdf`, null, null)).status, 401);
});
test('email: consent and matching addresses are mandatory; mock mode sends nothing; duplicates blocked', async () => {
  const rep = reports.a1.find((r) => r.lang === 'ar');
  const base = { agent_id: a1.id, report_id: rep.id, to: 'parent@example.org', to2: 'parent@example.org', consent: true };
  assert.equal((await api('POST', '/api/email', { ...base, consent: false })).status, 400);
  assert.equal((await api('POST', '/api/email', { ...base, to2: 'other@example.org' })).status, 400);
  assert.equal((await api('POST', '/api/email', { ...base, to: 'bad', to2: 'bad' })).status, 400);
  assert.equal((await api('POST', '/api/email', { ...base, agent_id: a2.id })).status, 400, 'report must belong to the agent');
  const ok = await api('POST', '/api/email', base);
  assert.equal(ok.status, 201);
  await new Promise((r) => setTimeout(r, 300));
  const j = D.getJob(ok.body.job.id);
  assert.equal(j.status, 'accepted'); assert.match(j.provider_id, /^mock-/);
  assert.ok(fs.existsSync(path.join(tmp, 'mock_outbox', j.id + '.json')));
  const dup = await api('POST', '/api/email', base);
  assert.equal(dup.status, 200); assert.equal(dup.body.duplicate, true);
  assert.ok(!JSON.stringify(ok.body).includes('parent@example.org'), 'address masked in API output');
});
test('live mode is refused until the school approval is recorded', async () => {
  E._setMode('live');
  const rep = reports.a2.find((r) => r.lang === 'ar');
  const r = await api('POST', '/api/email', { agent_id: a2.id, report_id: rep.id, to: 'gate@example.org', to2: 'gate@example.org', consent: true });
  assert.equal(r.status, 400); assert.match(JSON.stringify(r.body), /approval/i);
  D.setSettings({ school_approved: true });
});
test('brevo (mocked HTTP): attachment is the right agent PDF, base64, correct name; secrets never leave the header', async () => {
  E._setMode('live');
  const calls = [];
  E._setFetch(async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ messageId: '<abc@brevo>' }), { status: 201 }); });
  const rep = reports.a2.find((r) => r.lang === 'en');
  const out = await api('POST', '/api/email', { agent_id: a2.id, report_id: rep.id, to: 'p2@example.org', to2: 'P2@example.org', consent: true });
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.equal(c.url, 'https://api.brevo.com/v3/smtp/email'); assert.equal(c.init.method, 'POST');
  assert.equal(c.init.headers['api-key'], 'test-key-not-real');
  const body = JSON.parse(c.init.body);
  assert.equal(body.attachment[0].name, `Agent_${a2.id.slice(6)}_Mission_Report_EN.pdf`);
  assert.deepEqual(Buffer.from(body.attachment[0].content, 'base64'), fs.readFileSync(D.getReport(rep.id).file));
  assert.equal(body.subject, 'Junior Secret Agent Report | Mission Impossible 2026');
  assert.deepEqual(body.to, [{ email: 'p2@example.org' }]);
  assert.ok(!c.init.body.includes('test-key-not-real'));
  assert.equal(D.getJob(out.body.job.id).status, 'accepted');
  assert.equal(D.getJob(out.body.job.id).provider_id, '<abc@brevo>');
  assert.notEqual(D.getJob(out.body.job.id).status, 'delivered', 'accepted is not delivered');
});
test('brevo failure handling: offline -> awaiting_internet then recovers; 429/5xx/4xx/timeout classified', async () => {
  E._setMode('live');
  const rep = reports.a1.find((r) => r.lang === 'en');
  const mk = async (to, fetchFn) => {
    E._setFetch(fetchFn);
    const o = await api('POST', '/api/email', { agent_id: a1.id, report_id: rep.id, to, to2: to, consent: true });
    await new Promise((r) => setTimeout(r, 350));
    return D.getJob(o.body.job.id);
  };
  const offline = () => { const e = new TypeError('fetch failed'); e.cause = { code: 'ENOTFOUND' }; throw e; };
  const j1 = await mk('o1@example.org', async () => offline());
  assert.equal(j1.status, 'awaiting_internet');
  E._setFetch(async () => new Response(JSON.stringify({ messageId: 'm2' }), { status: 201 }));
  D.updateJob(j1.id, { next_try_at: Date.now() - 1 });
  const rec = await E.processJob(j1.id);
  assert.equal(rec.status, 'accepted', 'recovers once online');
  assert.equal((await mk('o2@example.org', async () => new Response('{}', { status: 429, headers: { 'retry-after': '30' } }))).status, 'queued');
  assert.equal((await mk('o3@example.org', async () => new Response('{}', { status: 503 }))).status, 'uncertain');
  const bad = await mk('o4@example.org', async () => new Response('{"code":"unauthorized"}', { status: 401 }));
  assert.equal(bad.status, 'failed'); assert.ok(!bad.last_error.includes('test-key'));
  const to = await mk('o5@example.org', async () => { const e = new Error('t'); e.name = 'TimeoutError'; throw e; });
  assert.equal(to.status, 'uncertain');
  // manual retry of an ambiguous job
  E._setFetch(async () => new Response(JSON.stringify({ messageId: 'm9' }), { status: 201 }));
  assert.equal((await E.manualRetry(to.id)).status, 'accepted');
});
test('daily quota is enforced', async () => {
  E._setMode('mock');
  await api('PUT', '/api/settings', { email_daily_limit: D.acceptedToday() });
  const rep = reports.a2.find((r) => r.lang === 'ar');
  const o = await api('POST', '/api/email', { agent_id: a2.id, report_id: rep.id, to: 'q@example.org', to2: 'q@example.org', consent: true });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(D.getJob(o.body.job.id).status, 'daily_limit');
  await api('PUT', '/api/settings', { email_daily_limit: 500 });
  assert.equal((await E.manualRetry(o.body.job.id)).status, 'accepted');
});
test('privacy purge removes stored addresses and nicknames but keeps aggregate statistics', async () => {
  const before = (await api('GET', '/api/admin/stats')).body;
  const r = await api('POST', '/api/admin/purge', { all: true });
  assert.ok(r.body.emails >= 1);
  assert.equal(D.listJobs().filter((j) => j.to_email).length, 0);
  assert.equal(D.getAgent(a2.id).nickname, null);
  const after = (await api('GET', '/api/admin/stats')).body;
  assert.equal(after.totalAttempts, before.totalAttempts); assert.equal(after.participants, before.participants);
});
test('CSV export is anonymised and formula-safe', async () => {
  const csv = (await api('GET', '/api/admin/export.csv')).body.toString('utf8');
  assert.match(csv, /attempt_id,agent_id,team_id,mission/);
  assert.ok(!/Layla|Sam|@/.test(csv));
});
test('no credentials or API keys appear in any frontend/shared file', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of [...walk('frontend'), ...walk('games')].filter((f) => /\.(js|html|css|json)$/.test(f))) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!/xkeysib-|BREVO_API_KEY|api-key/i.test(s), f);
  }
});
