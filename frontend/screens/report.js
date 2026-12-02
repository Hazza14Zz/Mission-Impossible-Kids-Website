// Personalised PDF report, parent consent and e-mail delivery (volunteer-operated).
import { T, t, A, getLang } from '/js/i18n.js';
import { S, setAgent } from '/js/state.js';
import { get, post, withToken } from '/js/api.js';
import { requireVolunteer, toast, modal } from '/js/ui.js';
import { sfx } from '/js/audio.js';

export default async function report(root, { sc, go }) {
  if (!S.agent) { go('start'); return {}; }
  if (!(await requireVolunteer())) { go('session'); return {}; }
  const agent = S.agent;
  let reports = [], viewLang = getLang(), jobs = [], busy = false, mode = S.emailMode;
  root.innerHTML = `<section class="reportscr"><div class="panel center"><p class="big">${t('rp_generating')}</p></div></section>`;

  async function generate(lang) {
    busy = true; paint();
    try { const r = await post('/api/reports', { agent_id: agent.id, lang }); reports = [...reports.filter((x) => !r.some((n) => n.lang === x.lang)), ...r]; sfx.good(); }
    catch (e) { toast(e.offline ? t('err_offline') : e.message, 'bad'); }
    busy = false; paint();
  }
  async function loadJobs() {
    try { const j = await get('/api/email'); mode = j.mode; jobs = j.jobs.filter((x) => x.agent_id === agent.id); S.quota = j.quota; if (!sc.dead) paintJobs(); } catch { /* offline ok */ }
  }
  const rep = (lang) => reports.find((r) => r.lang === lang);
  function paint() {
    const cur = rep(viewLang) || reports[0];
    root.innerHTML = `
    <section class="reportscr">
      <div class="panel rp-preview">
        <div class="rp-head"><h2>${T('rp_title')} <span class="agent-chip" dir="ltr">${agent.id}</span></h2>
          <div class="seg" id="langsel">${['ar', 'en'].map((l) => `<button data-l="${l}" aria-pressed="${(cur ? cur.lang : viewLang) === l}">${l === 'ar' ? 'العربية' : 'English'}</button>`).join('')}</div></div>
        ${busy ? `<div class="pdfwait">${T('rp_generating')}</div>` : cur ? `<iframe class="pdf" title="report" src="${withToken(`/api/reports/${cur.id}/pdf`)}#toolbar=0&navpanes=0&view=FitH"></iframe>` : `<div class="pdfwait">${T('rp_none')}</div>`}
        <div class="rp-actions">
          <button class="btn small blue" data-gen="${viewLang}">${T('rp_make')} (${viewLang === 'ar' ? 'AR' : 'EN'})</button>
          <button class="btn small ghost-dark" data-gen="both">${T('rp_both')}</button>
          ${cur ? `<a class="btn small yellow" href="${withToken(`/api/reports/${cur.id}/pdf?dl=1`)}" download>⬇ ${T('rp_download')}</a>` : ''}
        </div>
      </div>
      <div class="panel rp-mail">
        <h2>${T('em_title')}</h2>
        <div class="callout ${mode === 'live' ? '' : 'warn'}">${T(mode === 'live' ? 'em_live' : 'em_mock')}</div>
        <p class="hint">${T('em_voluntary')}</p>
        <label>${T('em_addr')}<input class="field" id="e1" type="email" dir="ltr" autocomplete="off" placeholder="parent@example.com"></label>
        <label>${T('em_addr2')}<input class="field" id="e2" type="email" dir="ltr" autocomplete="off"></label>
        <label>${T('em_lang')}<select class="field" id="elang">${reports.map((r) => `<option value="${r.id}" ${cur && r.id === cur.id ? 'selected' : ''}>${r.lang === 'ar' ? 'العربية' : 'English'}</option>`).join('')}</select></label>
        <label class="chk"><input type="checkbox" id="consent"> <span>${T('em_consent')}</span></label>
        <button class="linkbtn" id="priv">${T('privacy_link')}</button>
        <div class="row"><button class="btn green" id="send" disabled>✉ ${T('em_send')}</button><button class="btn ghost-dark" id="skip">${T('em_skip')}</button></div>
        <div id="jobs" class="jobs"></div>
        <button class="btn yellow xl" id="next">${T('rp_next_agent')}</button>
      </div>
    </section>`;
    import('/js/i18n.js').then((i) => i.applyI18n(root));
    wire(); paintJobs();
  }
  const valid = () => { const a = root.querySelector('#e1').value.trim(), b = root.querySelector('#e2').value.trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a) && a.toLowerCase() === b.toLowerCase() && root.querySelector('#consent').checked && reports.length > 0; };
  function wire() {
    const upd = () => { root.querySelector('#send').disabled = !valid(); };
    ['#e1', '#e2', '#consent'].forEach((s) => root.querySelector(s).addEventListener('input', upd));
    root.querySelector('#consent').addEventListener('change', upd);
    root.querySelector('#send').onclick = async () => {
      if (!valid() || busy) return; busy = true; root.querySelector('#send').disabled = true;
      try {
        const r = await post('/api/email', { agent_id: agent.id, report_id: root.querySelector('#elang').value, to: root.querySelector('#e1').value.trim(), to2: root.querySelector('#e2').value.trim(), consent: root.querySelector('#consent').checked });
        toast(t(r.duplicate ? 'em_dup' : 'em_queued'), r.duplicate ? '' : 'ok'); root.querySelector('#e1').value = root.querySelector('#e2').value = ''; root.querySelector('#consent').checked = false;
        sc.timeout(loadJobs, 600); sc.timeout(loadJobs, 2500);
      } catch (e) { toast(e.offline ? t('err_offline') : e.message, 'bad'); }
      busy = false; upd();
    };
    root.querySelector('#skip').onclick = () => toast(t('em_skipped'));
    root.querySelector('#priv').onclick = () => modal({ title: T('privacy_title'), body: `<div class="privacy">${T('privacy_body')}</div>`, wide: true, actions: [{ label: 'close', kind: 'yellow', value: true }] });
    root.querySelector('#next').onclick = async () => { await setAgent(null); go(''); };
    root.querySelectorAll('[data-gen]').forEach((b) => (b.onclick = () => generate(b.dataset.gen)));
    root.querySelectorAll('#langsel button').forEach((b) => (b.onclick = () => { viewLang = b.dataset.l; paint(); if (!rep(viewLang)) generate(viewLang); }));
  }
  function paintJobs() {
    const box = root.querySelector('#jobs'); if (!box) return;
    box.innerHTML = jobs.length ? jobs.map((j) => `<div class="job ${j.status}"><b>${T('es_' + j.status)}</b><small>${j.lang.toUpperCase()} · ${j.to_masked || ''}</small>
      ${['uncertain', 'failed', 'awaiting_internet', 'daily_limit'].includes(j.status) && j.to_masked ? `<button class="btn small ghost-dark" data-retry="${j.id}">${T('em_retry')}</button>` : ''}</div>`).join('') : '';
    box.querySelectorAll('[data-retry]').forEach((b) => (b.onclick = async () => { try { await post(`/api/email/${b.dataset.retry}/retry`); } catch (e) { toast(e.message, 'bad'); } loadJobs(); }));
    import('/js/i18n.js').then((i) => i.applyI18n(box));
  }
  // generate automatically at the end of the session (offline), then show preview
  try { reports = await get(`/api/agents/${agent.id}/reports`); } catch { /* none */ }
  paint();
  if (!rep(viewLang)) await generate(viewLang);
  loadJobs(); sc.interval(loadJobs, 4000);
  return {};
}
