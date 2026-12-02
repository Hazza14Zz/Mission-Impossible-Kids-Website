// Backend features added for the desktop app: protected credentials, backup, protected reset, sender name, data-dir layout.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mi-desk-'));
process.env.DATA_DIR = tmp;                       // no DB_PATH: the database must default into DATA_DIR
process.env.VOLUNTEER_PIN = '2468';
delete process.env.BREVO_API_KEY; delete process.env.EMAIL_MODE;
const { start, server } = await import('../../backend/server.js');
const E = await import('../../backend/email.js');
const D = await import('../../backend/db.js');
let base, token;
const api = async (method, url, body, tok = token) => {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(tok ? { 'x-token': tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, body: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
};
before(async () => { await start(0); base = `http://127.0.0.1:${server.address().port}`; token = (await api('POST', '/api/auth', { pin: '2468' }, null)).body.token; });
after(() => { server.close(); });

test('database and reports live under DATA_DIR (not in the application folder)', () => {
  assert.equal(D.DB_PATH, path.join(tmp, 'mission.db'));
  assert.ok(fs.existsSync(path.join(tmp, 'mission.db')));
});

test('clean production database: zero participants, zero e-mail jobs, mock mode', async () => {
  const st = (await api('GET', '/api/admin/stats')).body;
  assert.equal(st.participants, 0); assert.equal(st.totalAttempts, 0); assert.equal(st.emailQueued, 0);
  assert.equal(E.getMode(), 'mock');
});

test('credentials are stored encrypted, never returned, and require the volunteer token', async () => {
  assert.equal((await api('PUT', '/api/secrets', { api_key: 'xkeysib-FAKE-test-value' }, null)).status, 401);
  const out = await api('PUT', '/api/secrets', { api_key: 'xkeysib-FAKE-test-value', sender_email: 'sender@example.org' });
  assert.equal(out.status, 200); assert.equal(out.body.api_key_saved, true);
  assert.ok(!JSON.stringify(out.body).includes('FAKE'));
  const raw = fs.readFileSync(path.join(tmp, 'secrets.json'), 'utf8');
  assert.ok(!raw.includes('FAKE'), 'key is not stored as plain text');
  const get = await api('GET', '/api/secrets');
  assert.ok(!JSON.stringify(get.body).includes('FAKE')); assert.match(get.body.sender_email, /\*\*\*/);
  assert.equal((await api('PUT', '/api/secrets', { sender_email: 'not-an-email' })).status, 400);
  assert.equal((await api('PUT', '/api/secrets', { api_key: 'has space inside' })).status, 400);
  assert.equal((await api('DELETE', '/api/secrets')).body.api_key_saved, false);
  assert.ok(!fs.existsSync(path.join(tmp, 'secrets.json')));
});

test('sender name is configurable and defaults to the preferred bilingual name; live stays off by default', async () => {
  const s = (await api('GET', '/api/settings')).body;
  assert.equal(s.sender_name, 'العميل الصغير | Mission Impossible'); assert.equal(s.email_live, false);
  await api('PUT', '/api/settings', { sender_name: 'Test Sender' });
  const job = { to_email: 'p@example.org', lang: 'en', agent_id: 'AGENT-0001' };
  assert.equal(E.buildBrevoPayload(job, {}, Buffer.from('x')).sender.name, 'Test Sender');
  await api('PUT', '/api/settings', { sender_name: 'العميل الصغير | Mission Impossible' });
});

test('backup creates a readable copy; reset needs the confirmation word, backs up first and removes participants only', async () => {
  const a = (await api('POST', '/api/agents', { difficulty: 'easy', target: 3 })).body;
  await api('POST', '/api/attempts', { id: randomUUID(), agent_id: a.id, mission_id: 'reverse', difficulty: 'easy', started_at: Date.now() - 4000, ended_at: Date.now(), duration_ms: 4000, stats: {}, status: 'pass', verification: 'auto' });
  assert.equal((await api('GET', '/api/admin/stats')).body.totalAttempts, 1);
  const bk = (await api('POST', '/api/admin/backup')).body.file;
  assert.ok(fs.statSync(bk).size > 1000);
  assert.equal((await api('POST', '/api/admin/reset', { confirm: 'yes' })).status, 400);
  assert.equal((await api('POST', '/api/admin/reset', { confirm: 'RESET' }, null)).status, 401);
  const r = (await api('POST', '/api/admin/reset', { confirm: 'RESET' })).body;
  assert.equal(r.reset, true); assert.ok(fs.existsSync(r.backup));
  const st = (await api('GET', '/api/admin/stats')).body;
  assert.equal(st.participants, 0); assert.equal(st.totalAttempts, 0);
  const { DatabaseSync } = await import('node:sqlite');
  const old = new DatabaseSync(r.backup);
  assert.equal(old.prepare('SELECT COUNT(*) c FROM attempts').get().c, 1, 'the pre-reset backup still has the data');
  old.close();
  assert.equal((await api('GET', '/api/settings')).body.sender_name, 'العميل الصغير | Mission Impossible', 'settings survive reset');
});
