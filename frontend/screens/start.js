import { T, A, t } from '/js/i18n.js';
import { S, setAgent, restoreAgent } from '/js/state.js';
import { post, patch } from '/js/api.js';
import { modal, toast, confetti } from '/js/ui.js';
import { sfx } from '/js/audio.js';

export default function start(root, { sc, go }) {
  let level = 'medium', target = S.settings.default_missions ?? 3, busy = false;
  const lv = (k, ages, icon) => `<button class="lvlcard lvl-${k}" data-level="${k}" aria-pressed="false"><b class="lv-i">${icon}</b><span class="lv-n">${T('diff_' + k)}</span><span class="lv-a">${T('ages_' + k)}</span></button>`;
  root.innerHTML = `
  <section class="start">
    <div class="panel start-main">
      <h2>${T('start_title')}</h2>
      <h3>${T('choose_level')}</h3>
      <div class="lvlrow">${lv('easy', '', '★')}${lv('medium', '', '★★')}${lv('hard', '', '★★★')}</div>
      <p class="hint">${T('level_hint')}</p>
      <h3>${T('how_many')}</h3>
      <div class="seg" id="count">
        ${[1, 2, 3, 5].map((n) => `<button data-n="${n}" aria-pressed="false">${n}</button>`).join('')}<button data-n="free" aria-pressed="false">${T('free_mode')}</button>
      </div>
      <div class="nick">
        <h3>${T('nick_toggle')}</h3>
        <div class="nick-body"><div class="nick-row"><input class="field" id="nick" maxlength="30" autocomplete="off" data-osk ${A('placeholder', 'nick_placeholder')}><button type="button" class="btn blue small" id="kbd" ${A('aria-label', 'nick_kbd')}>⌨</button></div>
        <label class="chk"><input type="checkbox" id="guardian"> <span>${T('guardian_ok')}</span></label></div>
      </div>
      <button class="btn yellow xl" id="create">${T('create_agent')}</button>
    </div>
    <aside class="panel start-side">
      <h3>${T('resume_title')}</h3>
      <p class="hint">${T('resume_text')}</p>
      <div class="resume-row"><span class="pfx" dir="ltr">AGENT-</span><input class="field" id="rnum" inputmode="numeric" maxlength="4" placeholder="0001" dir="ltr"></div>
      <button class="btn blue" id="resume">${T('resume_btn')}</button>
    </aside>
  </section>`;
  const paint = () => {
    root.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.level === level));
    root.querySelectorAll('#count button').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.n === 'free' ? target === null : +b.dataset.n === target)));
  };
  paint();
  sc.delegate(root, 'click', '[data-level]', (e, b) => { level = b.dataset.level; sfx.click(); paint(); });
  sc.delegate(root, 'click', '#count button', (e, b) => { target = b.dataset.n === 'free' ? null : +b.dataset.n; sfx.click(); paint(); });
  const g = root.querySelector('#guardian'), nick = root.querySelector('#nick');
  sc.on(root.querySelector('#kbd'), 'click', () => import('/js/osk.js').then((m) => m.openKeyboard(nick)));
  sc.on(nick, 'input', () => { if (nick.value.trim() && !g.checked) g.closest('.chk').classList.add('need'); });
  sc.on(g, 'change', () => g.closest('.chk').classList.remove('need'));
  sc.on(root.querySelector('#create'), 'click', async () => {
    if (busy) return;
    if (nick.value.trim() && !g.checked) { g.closest('.chk').classList.add('need'); g.focus(); return toast(t('nick_need_ok'), 'bad'); }
    busy = true;
    try {
      const a = await post('/api/agents', { difficulty: level, target, nickname: g.checked ? nick.value.trim() : null, guardian_ok: g.checked });
      await setAgent(a.id); sfx.win(); confetti(40);
      await modal({
        title: T('agent_ready'),
        body: `<div class="idbadge" dir="ltr">${a.id}</div><p class="big">${T('agent_ready_text')}</p>`,
        actions: [{ label: 'lets_go', kind: 'yellow', value: true }],
      });
      go('wheel');
    } catch (e) { toast(e.offline ? t('err_offline') : e.message, 'bad'); busy = false; }
  });
  sc.on(root.querySelector('#resume'), 'click', async () => {
    const n = root.querySelector('#rnum').value.replace(/\D/g, '').padStart(4, '0');
    try { await setAgent('AGENT-' + n); if (S.agent.session?.status === 'completed') { await patch('/api/agents/' + S.agent.id, { status: 'active' }); await setAgent(S.agent.id); } go('wheel'); }
    catch { toast(t('agent_not_found'), 'bad'); }
  });
  return {};
}
