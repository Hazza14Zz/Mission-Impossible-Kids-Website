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
  let reports = [], viewLang = getLang(), choice = getLang(), jobs = [], busy = false, mode = S.emailMode;
  root.innerHTML = `<section class="reportscr"><div class="panel center"><p class="big">${t('rp_generating')}</p></div></section>`;

  async function generate(lang) {   // 'ar' | 'en' | 'both'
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
    const cur = rep(choice === 'both' ? viewLang : choice) || (choice === 'both' ? reports[0] : null);
    root.innerHTML = `
    <section class="reportscr">
      <div class="panel rp-preview">
        <div class="rp-head"><h2>${T('rp_title')} <span class="agent-chip" dir="ltr">${agent.id}</span></h2>
          <div class="seg" id="langsel" role="group" aria-label="${t('rp_langs')}">${[['ar', 'العربية'], ['en', 'English'], ['both', t('rp_both_short')]].map(([k, n]) => `<button data-c="${k}" aria-pressed="${choice === k}">${n}</button>`).join('')}</div></div>
        ${busy ? `<div class="pdfwait">${T('rp_generating')}</div>` : cur ? `<iframe class="pdf" title="report" src="${withToken(`/api/reports/${cur.id}/pdf`)}#toolbar=0&navpanes=0&view=FitH"></iframe>` : `<div class="pdfwait">${T('rp_none')}</div>`}
        <div class="rp-actions">
          ${choice === 'both' ? `<div class="seg rp-sub" id="prevsel">${['ar', 'en'].map((l) => `<button data-l="${l}" aria-pressed="${viewLang === l}">${l === 'ar' ? 'العربية' : 'English'}</button>`).join('')}</div>` : ''}
          <button class="btn small blue" data-gen="${choice}">${T('rp_make')}</button>
          ${(choice === 'both' ? ['ar', 'en'] : [choice]).map((l) => rep(l) ? `<a class="btn small yellow" href="${withToken(`/api/reports/${rep(l).id}/pdf?dl=1`)}" download>⬇ ${T('rp_download')} ${l === 'ar' ? 'العربية' : 'English'}</a>` : '').join('')}
        </div>
      </div>
      <div class="panel rp-mail">
        <h2>${T('em_title')}</h2>
        <div class="callout ${mode === 'live' ? '' : 'warn'}">${T(mode === 'live' ? 'em_live' : 'em_mock')}</div>
        <p class="hint">${T('em_voluntary')}</p>
        <label>${T('em_addr')}<input class="field" id="e1" type="email" dir="ltr" autocomplete="off" placeholder="parent@example.com"></label>
        <label>${T('em_addr2')}<input class="field" id="e2" type="email" dir="ltr" autocomplete="off"></label>
        <p class="hint">${T('em_lang')}: <b>${choice === 'both' ? 'العربية + English' : choice === 'ar' ? 'العربية' : 'English'}</b></p>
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
  const valid = () => { const a = root.querySelector('#e1').value.trim(), b = root.querySelector('#e2').value.trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a) && a.toLowerCase() === b.toLowerCase() && root.querySelector('#consent').checked && (choice === 'both' ? ['ar', 'en'] : [choice]).every((l) => rep(l)); };
  function wire() {
    const upd = () => { root.querySelector('#send').disabled = !valid(); };
    ['#e1', '#e2', '#consent'].forEach((s) => root.querySelector(s).addEventListener('input', upd));
    root.querySelector('#consent').addEventListener('change', upd);
    root.querySelector('#send').onclick = async () => {
      if (!valid() || busy) return; busy = true; root.querySelector('#send').disabled = true;
      try {
        let dup = true;
        for (const l of (choice === 'both' ? ['ar', 'en'] : [choice])) {
          const r = await post('/api/email', { agent_id: agent.id, report_id: rep(l).id, to: root.querySelector('#e1').value.trim(), to2: root.querySelector('#e2').value.trim(), consent: root.querySelector('#consent').checked });
          if (!r.duplicate) dup = false;
        }
        toast(t(dup ? 'em_dup' : 'em_queued'), dup ? '' : 'ok'); root.querySelector('#e1').value = root.querySelector('#e2').value = ''; root.querySelector('#consent').checked = false;
        sc.timeout(loadJobs, 600); sc.timeout(loadJobs, 2500);
      } catch (e) { toast(e.offline ? t('err_offline') : e.message, 'bad'); }
      busy = false; upd();
    };
    root.querySelector('#skip').onclick = () => toast(t('em_skipped'));
    root.querySelector('#priv').onclick = () => modal({ title: T('privacy_title'), body: `<div class="privacy">${T('privacy_body')}</div>`, wide: true, actions: [{ label: 'close', kind: 'yellow', value: true }] });
    root.querySelector('#next').onclick = async () => { await setAgent(null); go(''); };
    root.querySelectorAll('[data-gen]').forEach((b) => (b.onclick = () => generate(b.dataset.gen)));
    root.querySelectorAll('#langsel button').forEach((b) => (b.onclick = async () => { choice = b.dataset.c; if (choice !== 'both') viewLang = choice; paint(); const need = (choice === 'both' ? ['ar', 'en'] : [choice]).filter((l) => !rep(l)); if (need.length) await generate(need.length === 2 ? 'both' : need[0]); root.querySelector(`#langsel [data-c="${choice}"]`)?.focus(); }));
    root.querySelectorAll('#prevsel button').forEach((b) => (b.onclick = () => { viewLang = b.dataset.l; paint(); root.querySelector(`#prevsel [data-l="${viewLang}"]`)?.focus(); }));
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
  if (!rep(choice)) await generate(choice);
  loadJobs(); sc.interval(loadJobs, 4000);
  return {};
}
