// Agent mission history + end of session.
import { T, t, tn, getLang } from '/js/i18n.js';
import { S, summary, refreshAgent } from '/js/state.js';
import { patch } from '/js/api.js';
import { icon } from '/js/icons.js';
import { MISSION_BY_ID } from '/games/missions.js';
import { fmtTime } from '/js/util.js';
import { confetti } from '/js/ui.js';

export default function session(root, { sc, go }) {
  if (!S.agent) { go('start'); return {}; }
  refreshAgent().then(paint).catch(() => paint());
  function paint() {
    const a = S.agent, sum = summary();
    const rows = a.attempts.slice().reverse().map((x) => {
      const m = MISSION_BY_ID[x.mission_id];
      return `<li class="att ${x.status}"><span class="dot" style="background:${m.color}"></span><b>${getLang() === 'ar' ? m.ar : m.en}</b>
        <span class="chip lvl-${x.difficulty}">${T('diff_' + x.difficulty)}</span>
        <span class="st">${T('st_' + x.status)}</span><span class="tm">${['pass', 'fail'].includes(x.status) ? fmtTime(x.duration_ms) : ''}</span><small>#${x.attempt_no}${x.team_id ? ' · ' + t('team_result') : ''}</small></li>`;
    }).join('');
    root.innerHTML = `
    <section class="sessionscr">
      <div class="panel sess-main">
        <div class="sess-head"><h1>${T('ss_title')}</h1><span class="agent-chip big" dir="ltr">${a.id}</span></div>
        <div class="tiles">
          <div class="tile"><b>${sum.attemptedUnique}</b><span>${T('rp_played')}</span></div>
          <div class="tile"><b>${sum.successfulUnique}</b><span>${T('rp_completed')}</span></div>
          <div class="tile"><b>${sum.failedAttempts}</b><span>${T('rp_unsuccessful')}</span></div>
          <div class="tile"><b>${fmtTime(sum.totalMs)}</b><span>${T('rp_time')}</span></div>
        </div>
        <p class="hint">${T('ss_note')}</p>
        ${rows ? `<ul class="attlist">${rows}</ul>` : `<div class="empty">${T('ss_empty')}</div>`}
        <div class="res-btns"><button class="btn blue xl" id="more">${T('ss_more')}</button><button class="btn yellow xl" id="fin">${T('ss_finish')}</button></div>
      </div>
    </section>`;
    import('/js/i18n.js').then((i) => i.applyI18n(root));
  }
  paint();
  sc.delegate(root, 'click', '#more', () => go('wheel'));
  sc.delegate(root, 'click', '#fin', async () => {
    try { await patch('/api/agents/' + S.agent.id, { status: 'completed' }); } catch { /* still go on */ }
    confetti(40); go('report');
  });
  return {};
}
