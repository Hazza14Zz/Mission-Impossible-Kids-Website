// Event administration dashboard. Every number comes from the local database; empty installs show honest empty states.
import { T, t, getLang } from '/js/i18n.js';
import { S } from '/js/state.js';
import { get, post, withToken } from '/js/api.js';
import { requireVolunteer, toast, modal } from '/js/ui.js';
import { MISSIONS, MISSION_BY_ID } from '/games/missions.js';
import { fmtTime } from '/js/util.js';
import { rate } from '/games/stats.js';

export default async function admin(root, { sc, go }) {
  if (!(await requireVolunteer())) { go(''); return {}; }
  let st = null, agents = [], f = { mission: '', difficulty: '' };
  const nm = (m) => (getLang() === 'ar' ? m.ar : m.en);
  const pct = (v) => (v == null ? '—' : Math.round(v * 100) + '%');
  async function load() {
    try {
      const q = new URLSearchParams(f).toString();
      [st, agents] = await Promise.all([get('/api/admin/stats?' + q), get('/api/admin/agents')]);
    } catch (e) { if (e.status === 401) return go(''); toast(e.message, 'bad'); }
    paint();
  }
  function paint() {
    if (!st) { root.innerHTML = ''; return; }
    const empty = st.participants === 0 && st.totalAttempts === 0;
    const tile = (k, v, sub = '') => `<div class="tile"><b>${v}</b><span>${T(k)}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
    root.innerHTML = `
    <section class="adminscr">
      ${S.test ? `<div class="callout warn">${T('test_banner')}</div>` : ''}
      <div class="ad-head"><h1>${T('ad_title')}</h1>
        <div class="filters"><select id="fm" class="field"><option value="">${t('ad_all_missions')}</option>${MISSIONS.map((m) => `<option value="${m.id}" ${f.mission === m.id ? 'selected' : ''}>${nm(m)}</option>`).join('')}</select>
        <select id="fd" class="field"><option value="">${t('ad_all_levels')}</option>${['easy', 'medium', 'hard'].map((d) => `<option value="${d}" ${f.difficulty === d ? 'selected' : ''}>${t('diff_' + d)}</option>`).join('')}</select></div></div>
      ${empty ? `<div class="empty big">${T('ad_empty')}</div>` : ''}
      <div class="tiles wide">
        ${tile('ad_participants', st.participants)}${tile('ad_active', st.activeSessions)}${tile('ad_completed', st.completedSessions)}
        ${tile('ad_attempts', st.totalAttempts)}${tile('ad_passed', st.passedAttempts, pct(st.successRate))}${tile('ad_failed', st.failedAttempts)}
        ${tile('ad_skipped', st.skipped, `${t('st_cancelled')}: ${st.cancelled} · ${t('st_interrupted')}: ${st.interrupted}`)}${tile('ad_avg', st.avgActivityMs == null ? '—' : fmtTime(st.avgActivityMs))}
        ${tile('ad_team', st.teamAttempts)}${tile('ad_dual', `${st.dual.passed}/${st.dual.attempts}`, `${t('ad_dual_note')}`)}${tile('ad_reports', st.reports)}
        ${tile('ad_email_q', st.emailQueued)}${tile('ad_email_acc', st.emailAccepted)}${tile('ad_email_del', st.emailDelivered)}${tile('ad_email_fail', st.emailFailed)}${tile('ad_email_left', st.emailRemaining, `${st.quota.acceptedToday}/${st.quota.limit}`)}
      </div>
      <div class="ad-cols">
        <div class="panel"><h2>${T('ad_by_mission')}</h2><table class="tbl"><thead><tr><th>${T('mission')}</th><th>${T('st_pass')}</th><th>${T('st_fail')}</th><th>${T('ad_rate')}</th></tr></thead><tbody>
          ${MISSIONS.map((m) => { const x = st.perMission[m.id] || { pass: 0, fail: 0 }; return `<tr><td><i class="dotm" style="background:${m.color}"></i>${nm(m)}</td><td>${x.pass}</td><td>${x.fail}</td><td>${pct(rate(x.pass, x.fail))}</td></tr>`; }).join('')}</tbody></table>
          <p class="hint">${T('ad_rate_note')}</p></div>
        <div class="panel"><h2>${T('ad_records')}</h2><div class="tablewrap"><table class="tbl"><thead><tr><th>ID</th><th>${T('rp_played')}</th><th>${T('rp_completed')}</th><th>${T('rp_unsuccessful')}</th><th>${T('rp_time')}</th></tr></thead><tbody>
          ${agents.map((a) => `<tr><td dir="ltr">${a.id}</td><td>${a.summary.attemptedUnique}</td><td>${a.summary.successfulUnique}</td><td>${a.summary.failedAttempts}</td><td>${fmtTime(a.summary.totalMs)}</td></tr>`).join('') || `<tr><td colspan="5" class="hint">${t('ad_empty')}</td></tr>`}</tbody></table></div></div>
      </div>
      <div class="ad-foot panel"><h2>${T('ad_export')}</h2><div class="row">
        <a class="btn blue" href="${withToken('/api/admin/export.csv')}" download>⬇ ${T('ad_csv')}</a>
        <a class="btn blue" href="${withToken('/api/admin/event-report.pdf?lang=ar')}" target="_blank" rel="noopener">PDF — العربية</a>
        <a class="btn blue" href="${withToken('/api/admin/event-report.pdf?lang=en')}" target="_blank" rel="noopener">PDF — English</a>
        <button class="btn orange" id="purge">${T('ad_purge')}</button></div><p class="hint">${T('ad_purge_hint')}</p></div>
    </section>`;
    import('/js/i18n.js').then((i) => i.applyI18n(root));
  }
  sc.on(root, 'change', (e) => { if (e.target.id === 'fm') f.mission = e.target.value; if (e.target.id === 'fd') f.difficulty = e.target.value; if (['fm', 'fd'].includes(e.target.id)) load(); });
  sc.delegate(root, 'click', '#purge', async () => {
    const ok = await modal({ title: T('ad_purge'), body: `<p>${T('ad_purge_confirm')}</p>`, actions: [{ label: 'cancel', value: false }, { label: 'ad_purge', kind: 'orange', value: true }] });
    if (!ok) return;
    const r = await post('/api/admin/purge', { all: true }); toast(t('ad_purged', { n: r.emails })); load();
  });
  load();
  return {};
}
