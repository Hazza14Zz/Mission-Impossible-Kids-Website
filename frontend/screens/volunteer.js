// Volunteer control panel (PIN protected).
import { T, t, A, getLang } from '/js/i18n.js';
import { S, setAgent, refreshAgent, difficulty } from '/js/state.js';
import { get, post, put, patch } from '/js/api.js';
import { requireVolunteer, lockVolunteer, toast, modal } from '/js/ui.js';
import { MISSIONS, MISSION_BY_ID } from '/games/missions.js';
import { sfx } from '/js/audio.js';

export default async function volunteer(root, { sc, go }) {
  if (!(await requireVolunteer())) { go(''); return {}; }
  let agents = [], jobs = [], quota = null, audit = [];
  const nm = (m) => (getLang() === 'ar' ? m.ar : m.en);

  async function load() {
    try {
      [agents, audit] = await Promise.all([get('/api/agents'), get('/api/audit')]);
      const j = await get('/api/email'); jobs = j.jobs; quota = j.quota;
      if (S.agent) await refreshAgent();
      const st = await get('/api/state'); S.settings = st.settings;
    } catch (e) { if (e.status === 401) { go(''); return; } }
    if (!sc.dead) paint();
  }
  function paint() {
    const a = S.agent, dis = S.settings.disabled || [];
    root.innerHTML = `
    <section class="volscr">
      <div class="vcol">
        <div class="panel"><h2>${T('vp_current')}</h2>
          ${a ? `<div class="agent-chip big" dir="ltr">${a.id}</div>
            <div class="vrow"><span>${T('difficulty')}</span><div class="seg" id="lvl">${['easy', 'medium', 'hard'].map((d) => `<button data-l="${d}" aria-pressed="${a.session.difficulty === d}">${T('diff_' + d)}</button>`).join('')}</div></div>
            <div class="vrow"><span>${T('how_many')}</span><div class="seg" id="cnt">${[1, 2, 3, 5].map((n) => `<button data-n="${n}" aria-pressed="${a.session.target === n}">${n}</button>`).join('')}<button data-n="free" aria-pressed="${a.session.target === null}">${T('free_mode')}</button></div></div>
            <div class="vrow wrap"><button class="btn small blue" data-go="wheel">${T('vp_wheel')}</button><button class="btn small ghost-dark" data-go="team">${T('vp_pair')}</button><button class="btn small ghost-dark" data-go="session">${T('vp_session')}</button><button class="btn small green" data-go="report">${T('vp_report')}</button></div>
            <div class="vrow wrap"><button class="btn small orange" id="reset">${T('vp_reset')}</button></div>`
            : `<p class="hint">${T('vp_noagent')}</p><button class="btn blue" data-go="start">${T('vp_new')}</button>`}
          <div class="vrow wrap"><button class="btn small ghost-dark" data-go="controllers">${T('controller_setup')}</button><button class="btn small ghost-dark" data-go="admin">${T('vp_admin')}</button><button class="btn small ghost-dark" data-go="settings">${T('vp_settings')}</button><button class="btn small ghost-dark" id="lock">${T('vp_lock')}</button></div>
        </div>
        <div class="panel"><h2>${T('vp_avail')}</h2><p class="hint">${T('vp_avail_hint')}</p>
          <ul class="toggles">${MISSIONS.map((m) => `<li><label><input type="checkbox" data-dis="${m.id}" ${dis.includes(m.id) ? '' : 'checked'}><i style="background:${m.color}"></i><span>${nm(m)}</span></label></li>`).join('')}</ul></div>
        ${a ? `<div class="panel"><h2>${T('vp_correct')}</h2><p class="hint">${T('vp_correct_hint')}</p>
          <ul class="corr">${a.attempts.map((x) => `<li><span>${nm(MISSION_BY_ID[x.mission_id])} #${x.attempt_no}</span><select data-cor="${x.id}" class="field">${['pass', 'fail', 'skipped', 'cancelled'].map((s) => `<option value="${s}" ${x.status === s ? 'selected' : ''}>${t('st_' + s)}</option>`).join('')}${x.status === 'interrupted' ? `<option selected value="interrupted">${t('st_interrupted')}</option>` : ''}</select>${x.corrected ? '<b title="corrected">✎</b>' : ''}</li>`).join('') || `<li class="hint">${t('ss_empty')}</li>`}</ul></div>` : ''}
      </div>
      <div class="vcol">
        <div class="panel"><h2>${T('vp_agents')}</h2>
          <div class="tablewrap"><table class="tbl"><thead><tr><th>ID</th><th>${T('vp_status')}</th><th>${T('rp_played')}</th><th></th></tr></thead><tbody>
          ${agents.slice(0, 40).map((x) => `<tr><td dir="ltr">${x.id}</td><td>${T(x.session_status === 'completed' ? 'vp_done' : 'vp_active')}</td><td>${x.attempts}</td><td><button class="btn small ghost-dark" data-res="${x.id}">${T('resume_btn')}</button></td></tr>`).join('') || `<tr><td colspan="4" class="hint">${t('ad_empty')}</td></tr>`}
          </tbody></table></div></div>
        <div class="panel"><h2>${T('vp_email')}</h2>
          <p class="hint">${quota ? T('vp_quota', { n: Math.max(0, quota.limit - quota.acceptedToday), limit: quota.limit }) : ''}</p>
          <div class="tablewrap short"><table class="tbl"><thead><tr><th>${T('vp_status')}</th><th>ID</th><th></th></tr></thead><tbody>
          ${jobs.slice(0, 25).map((j) => `<tr><td>${T('es_' + j.status)}</td><td dir="ltr">${j.agent_id} ${j.lang.toUpperCase()}</td><td>${['uncertain', 'failed', 'awaiting_internet', 'daily_limit', 'queued'].includes(j.status) && j.to_masked ? `<button class="btn small ghost-dark" data-retry="${j.id}">${T('em_retry')}</button><button class="btn small ghost-dark" data-cancel="${j.id}">${T('cancel')}</button>` : j.status === 'accepted' && j.mode === 'live' ? `<button class="btn small ghost-dark" data-check="${j.id}">${T('vp_check')}</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="3" class="hint">${t('vp_noemail')}</td></tr>`}
          </tbody></table></div></div>
        <div class="panel"><h2>${T('vp_audit')}</h2><ul class="auditlist">${audit.slice(0, 8).map((x) => `<li dir="ltr">${new Date(x.at).toLocaleTimeString()} · ${x.attempt_id.slice(0, 8)} · ${JSON.parse(x.before).status} → ${JSON.parse(x.after).status}${x.note ? ' · ' + x.note : ''}</li>`).join('') || `<li class="hint">—</li>`}</ul></div>
      </div>
    </section>`;
    import('/js/i18n.js').then((i) => i.applyI18n(root));
  }
  paint(); load();
  sc.delegate(root, 'click', '[data-go]', (e, b) => go(b.dataset.go));
  sc.delegate(root, 'click', '#lvl button', async (e, b) => { await patch('/api/agents/' + S.agent.id, { difficulty: b.dataset.l }); await refreshAgent(); paint(); });
  sc.delegate(root, 'click', '#cnt button', async (e, b) => { await patch('/api/agents/' + S.agent.id, { target: b.dataset.n === 'free' ? null : +b.dataset.n }); await refreshAgent(); paint(); });
  sc.delegate(root, 'click', '[data-res]', async (e, b) => { const id = b.dataset.res; await setAgent(id); if (S.agent.session.status === 'completed') { await patch('/api/agents/' + id, { status: 'active' }); await setAgent(id); } toast(t('vp_resumed', { id })); paint(); });
  sc.delegate(root, 'click', '#reset', async () => { await setAgent(null); toast(t('vp_reset_done')); go(''); });
  sc.delegate(root, 'click', '#lock', () => { lockVolunteer(); go(''); });
  sc.delegate(root, 'click', '[data-retry]', async (e, b) => { await post(`/api/email/${b.dataset.retry}/retry`).catch((x) => toast(x.message, 'bad')); load(); });
  sc.delegate(root, 'click', '[data-cancel]', async (e, b) => { await post(`/api/email/${b.dataset.cancel}/cancel`); load(); });
  sc.delegate(root, 'click', '[data-check]', async (e, b) => { await post(`/api/email/${b.dataset.check}/check`); load(); });
  sc.on(root, 'change', async (e) => {
    const c = e.target.closest('[data-dis]');
    if (c) {
      const set = new Set(S.settings.disabled || []); c.checked ? set.delete(c.dataset.dis) : set.add(c.dataset.dis);
      const s = await put('/api/settings', { disabled: [...set] }); S.settings.disabled = s.disabled; sfx.click(); return;
    }
    const sel = e.target.closest('[data-cor]');
    if (sel && sel.value !== 'interrupted') {
      const note = await modal({ title: T('vp_correct'), body: `<p>${T('vp_correct_note')}</p><input id="cn" class="field" maxlength="100">`, actions: [{ label: 'cancel', value: null }, { label: 'save', kind: 'yellow', value: true }], onMount: (w, close) => w.querySelector('button[data-i="1"]').addEventListener('click', () => { w.dataset.note = w.querySelector('#cn').value; }) });
      if (!note) { load(); return; }
      try { await post(`/api/attempts/${sel.dataset.cor}/correct`, { status: sel.value, note: document.querySelector('#cn')?.value || 'volunteer correction' }); toast(t('saved'), 'ok'); } catch (err) { toast(err.message, 'bad'); }
      load();
    }
  });
  return {};
}
