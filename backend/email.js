// Outgoing report e-mail: local queue + Brevo transactional adapter (+ mock mode that sends nothing).
// Only generated event reports can be sent: the attachment is always read from the report row of the same agent.
import fs from 'node:fs';
import path from 'node:path';
import { EMAIL_MODE, DATA_DIR, brevo } from './config.js';
import { getSecrets } from './secrets.js';
import { getJob, updateJob, getReport, getSettings, acceptedToday, listJobs, createJob, getAgent } from './db.js';

export const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const CONTENT = {
  ar: {
    subject: 'تقرير العميل الصغير | مهمة المستحيل 2026',
    paras: [
      'السلام عليكم ورحمة الله وبركاته،',
      'نسعد بمشاركة طفلكم في ركن «مهمة المستحيل – العميل الصغير» ضمن فعالية يوم الطفل العالمي بمركز حي المحمدية النموذجي.',
      'خاض طفلكم مجموعة من التحديات التفاعلية التي تجمع بين الترفيه والتفكير الإبداعي وحل المشكلات والذكاء الاصطناعي.',
      'نرفق لكم تقرير مشاركته ونتائج المهمات التي خاضها، تقديرًا لجهوده ومشاركته المميزة.',
      'شكرًا لمشاركتكم، ونتمنى لطفلكم مستقبلًا مليئًا بالإبداع والنجاح.',
      'مع أطيب التحيات،<br>فريق مهمة المستحيل – العميل الصغير',
    ],
  },
  en: {
    subject: 'Junior Secret Agent Report | Mission Impossible 2026',
    paras: [
      'Dear Parent or Guardian,',
      "Thank you for your child's participation in Mission Impossible: Kids Edition at the World Children's Day event organized by Al-Muhammadiyah Model Neighborhood Center.",
      'Your child participated in interactive activities designed to encourage creativity, teamwork, problem-solving and artificial intelligence awareness.',
      'Please find their personalized mission report attached as a celebration of their participation and efforts.',
      'Thank you for joining us. We wish your child a future filled with creativity, discovery and success.',
      'Kind regards,<br>Mission Impossible — Kids Edition Team',
    ],
  },
};
export const emailContent = (lang) => CONTENT[lang];
export function renderHtml(lang) {
  const c = CONTENT[lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  return `<!doctype html><html lang="${lang}" dir="${dir}"><body style="font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.8;color:#142539;direction:${dir};text-align:${lang === 'ar' ? 'right' : 'left'}">${c.paras.map((p) => `<p>${p}</p>`).join('')}</body></html>`;
}
export const renderText = (lang) => CONTENT[lang].paras.map((p) => p.replace(/<br>/g, '\n')).join('\n\n');
export const attachmentName = (agentId, lang) => `Agent_${agentId.replace('AGENT-', '')}_Mission_Report_${lang.toUpperCase()}.pdf`;
export const validEmail = (e) => typeof e === 'string' && e.length <= 120 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/.test(e.trim());

// Build the exact request body we send to Brevo (also used by tests to check the attachment).
export function buildBrevoPayload(job, report, pdfBuffer) {
  const b = cfg();
  return {
    sender: { name: b.senderName, email: b.senderEmail },
    to: [{ email: job.to_email }],
    subject: CONTENT[job.lang].subject,
    htmlContent: renderHtml(job.lang),
    textContent: renderText(job.lang),
    attachment: [{ name: attachmentName(job.agent_id, job.lang), content: pdfBuffer.toString('base64') }],
  };
}

const NET_CODES = ['ENOTFOUND', 'ECONNREFUSED', 'ENETUNREACH', 'EAI_AGAIN', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'];
export const netCode = (e) => e?.cause?.code || e?.code || '';

let fetchImpl = (...a) => fetch(...a);          // replaceable in tests
export const _setFetch = (f) => { fetchImpl = f; };
let forcedMode = null;                         // tests only
export const _setMode = (m) => { forcedMode = m; };
// live only when explicitly enabled (env or the volunteer setting); everything else is mock
export const getMode = () => forcedMode ?? (EMAIL_MODE === 'live' || getSettings().email_live === true ? 'live' : 'mock');
// credentials: protected local store first, then environment; the sender name is a volunteer setting
const cfg = () => { const b = brevo(), sec = getSecrets(); return { key: sec.api_key || b.key, senderEmail: sec.sender_email || b.senderEmail, senderName: getSettings().sender_name || b.senderName }; };

const bumpDelay = (tries) => Math.min(5 * 60_000, 15_000 * 2 ** Math.min(tries, 5));
const tomorrow = () => { const d = new Date(); d.setHours(24, 5, 0, 0); return d.getTime(); };

export async function processJob(id) {
  let job = getJob(id);
  if (!job || !['queued', 'awaiting_internet', 'daily_limit'].includes(job.status)) return job;
  if (!job.to_email) return updateJob(id, { status: 'failed', last_error: 'recipient_removed' });
  if (acceptedToday() >= getSettings().email_daily_limit) {
    return updateJob(id, { status: 'daily_limit', next_try_at: tomorrow(), last_error: null });
  }
  const report = getReport(job.report_id);
  if (!report || report.agent_id !== job.agent_id || report.lang !== job.lang) {
    return updateJob(id, { status: 'failed', last_error: 'report_mismatch' });      // never send another agent's report
  }
  let pdf;
  try { pdf = fs.readFileSync(report.file); } catch { return updateJob(id, { status: 'failed', last_error: 'report_file_missing' }); }
  job = updateJob(id, { status: 'sending', tries: job.tries + 1, last_error: null });

  if (getMode() === 'mock') {
    const dir = path.join(DATA_DIR, 'mock_outbox'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({
      note: 'MOCK MODE: nothing was transmitted', subject: CONTENT[job.lang].subject, attachment: attachmentName(job.agent_id, job.lang),
      attachment_bytes: pdf.length, sha256: report.sha256, agent: job.agent_id, at: new Date().toISOString(),
    }, null, 2));
    return updateJob(id, { status: 'accepted', provider_id: 'mock-' + id.slice(0, 8) });
  }
  const b = cfg();
  if (!b.key || !b.senderEmail) return updateJob(id, { status: 'failed', last_error: 'brevo_not_configured' });
  try {
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': b.key, accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify(buildBrevoPayload(job, report, pdf)),
      signal: AbortSignal.timeout(25_000),
    });
    const text = await res.text();
    let body = {}; try { body = JSON.parse(text); } catch { /* non-JSON */ }
    if (res.status === 201 || res.status === 200) return updateJob(id, { status: 'accepted', provider_id: body.messageId || null });
    if (res.status === 429) {
      const ra = Number(res.headers.get('retry-after')) || 60;
      const quota = /daily|quota|limit/i.test(text) && ra > 600;
      return updateJob(id, { status: quota ? 'daily_limit' : 'queued', next_try_at: quota ? tomorrow() : Date.now() + ra * 1000, last_error: 'rate_limited' });
    }
    if (res.status >= 500) return updateJob(id, { status: 'uncertain', last_error: 'provider_' + res.status });
    return updateJob(id, { status: 'failed', last_error: `provider_${res.status}:${String(body.code || '').slice(0, 40)}` });
  } catch (e) {
    if (NET_CODES.includes(netCode(e))) {
      return updateJob(id, { status: 'awaiting_internet', last_error: 'no_connection', next_try_at: Date.now() + bumpDelay(job.tries) });
    }
    return updateJob(id, { status: 'uncertain', last_error: e.name === 'TimeoutError' ? 'timeout' : 'network_' + (netCode(e) || 'unknown') });
  }
}

// Optional verification: ask Brevo whether the message was delivered. Only then do we say "delivered".
export async function checkDelivery(id) {
  const job = getJob(id);
  if (!job || job.status !== 'accepted' || job.mode !== 'live' || !job.provider_id) return job;
  const b = cfg();
  try {
    const res = await fetchImpl(`https://api.brevo.com/v3/smtp/statistics/events?messageId=${encodeURIComponent(job.provider_id)}&event=delivered`, {
      headers: { 'api-key': b.key, accept: 'application/json' }, signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) { const j = await res.json(); if (Array.isArray(j.events) && j.events.length) return updateJob(id, { status: 'delivered' }); }
  } catch { /* offline: leave as accepted */ }
  return getJob(id);
}

export function enqueue({ agent_id, report_id, to, to2, consent }) {
  if (getMode() === 'live' && !getSettings().school_approved) throw Object.assign(new Error('School approval is not recorded in settings'), { status: 400 });
  if (consent !== true) throw Object.assign(new Error('Consent is required'), { status: 400 });
  if (!validEmail(to) || to.trim().toLowerCase() !== String(to2 || '').trim().toLowerCase()) throw Object.assign(new Error('E-mail addresses must be valid and match'), { status: 400 });
  const report = getReport(report_id);
  if (!report || report.agent_id !== agent_id || !getAgent(agent_id)) throw Object.assign(new Error('Report does not belong to this agent'), { status: 400 });
  const r = createJob({ agent_id, report_id, lang: report.lang, to: to.trim(), mode: getMode() });
  if (!r.duplicate) setImmediate(() => processJob(r.job.id).catch(() => {}));
  return r;
}
export function manualRetry(id) {
  const j = getJob(id);
  if (!j || !['uncertain', 'failed', 'awaiting_internet', 'daily_limit', 'queued'].includes(j.status)) return j;
  if (j.status === 'failed' && !j.to_email) return j;
  updateJob(id, { status: 'queued', next_try_at: Date.now(), last_error: null });
  return processJob(id);
}
export const cancelJob = (id) => { const j = getJob(id); return j && !['accepted', 'delivered'].includes(j.status) ? updateJob(id, { status: 'cancelled', to_email: null }) : j; };

let timer = null;
export function startWorker() {
  for (const j of listJobs()) if (j.status === 'sending') updateJob(j.id, { status: 'uncertain', last_error: 'interrupted_by_restart' });
  if (timer) return;
  timer = setInterval(async () => {
    for (const j of listJobs().reverse()) {
      if (['queued', 'awaiting_internet', 'daily_limit'].includes(j.status) && (j.next_try_at || 0) <= Date.now() && j.tries < 8) {
        await processJob(j.id).catch(() => {});
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }, 20_000);
  timer.unref();
}
