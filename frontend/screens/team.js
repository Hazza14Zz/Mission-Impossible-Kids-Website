// Team mission setup: pair this agent with a second agent (or a volunteer) for Dual Control.
import { T, t, A } from '/js/i18n.js';
import { S, setTeam, partnerId, difficulty } from '/js/state.js';
import { get, post } from '/js/api.js';
import { toast, requireVolunteer } from '/js/ui.js';
import { sfx } from '/js/audio.js';

export default function team(root, { params, sc, go }) {
  if (!S.agent) { go('start'); return {}; }
  const next = params[0] ? 'mission/' + params[0] : 'wheel';
  function paint() {
    const p = partnerId();
    root.innerHTML = `
    <section class="teamscr">
      <div class="panel team-main">
        <h1>${T('tm_title')}</h1><p class="big">${T('tm_text')}</p>
        <div class="pair">
          <div class="pcard p1"><span class="pn">1</span><b dir="ltr">${S.agent.id}</b><small>${T('tm_you')}</small></div>
          <div class="plus">+</div>
          <div class="pcard p2 ${p ? '' : 'empty'}"><span class="pn">2</span><b dir="ltr">${p || '—'}</b><small>${T(p ? 'tm_partner' : 'tm_none')}</small></div>
        </div>
        ${p ? `<div class="callout ok">${T('tm_ready')}</div><div class="row"><button class="btn yellow xl" id="go">${T('tm_play')}</button><button class="btn ghost-dark" id="reset">${T('tm_change')}</button></div>`
          : `<div class="tm-forms">
              <div class="tm-form"><h3>${T('tm_existing')}</h3><div class="resume-row"><span class="pfx" dir="ltr">AGENT-</span><input class="field" id="pid" inputmode="numeric" maxlength="4" placeholder="0002" dir="ltr"></div><button class="btn blue" id="join">${T('tm_join')}</button></div>
              <div class="tm-form"><h3>${T('tm_new')}</h3><p class="hint">${T('tm_new_hint')}</p><button class="btn blue" id="newp">${T('tm_create')}</button></div>
              <div class="tm-form"><h3>${T('tm_vol')}</h3><p class="hint">${T('tm_vol_hint')}</p><button class="btn ghost-dark" id="volj">${T('tm_vol_btn')}</button></div>
            </div>`}
      </div>
    </section>`;
    import('/js/i18n.js').then((i) => i.applyI18n(root));
  }
  async function pairWith(id) {
    try {
      const tm = await post('/api/teams', { agent_ids: [S.agent.id, id] });
      setTeam({ id: tm.id, members: tm.members }); sfx.win(); paint();
    } catch (e) { toast(e.message, 'bad'); }
  }
  sc.delegate(root, 'click', '#join', async () => {
    const n = root.querySelector('#pid').value.replace(/\D/g, '').padStart(4, '0'), id = 'AGENT-' + n;
    if (id === S.agent.id) return toast(t('tm_same'), 'bad');
    try { await get('/api/agents/' + id); } catch { return toast(t('agent_not_found'), 'bad'); }
    pairWith(id);
  });
  sc.delegate(root, 'click', '#newp', async () => {
    const a = await post('/api/agents', { difficulty: difficulty(), target: 3 }); toast(t('tm_created', { id: a.id })); pairWith(a.id);
  });
  sc.delegate(root, 'click', '#volj', async () => {
    if (!(await requireVolunteer())) return;
    const a = await post('/api/agents', { difficulty: difficulty(), volunteer: true }); pairWith(a.id);
  });
  sc.delegate(root, 'click', '#go', () => go(next === 'wheel' ? 'mission/dual' : next));
  sc.delegate(root, 'click', '#reset', () => { setTeam(null); paint(); });
  paint();
  return {};
}
