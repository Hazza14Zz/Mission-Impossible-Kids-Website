import { T, t, A } from '/js/i18n.js';
import { S, applySettingsToDom } from '/js/state.js';
import { get, put } from '/js/api.js';
import { requireVolunteer, toast } from '/js/ui.js';

export default async function settings(root, { sc, go }) {
  if (!(await requireVolunteer())) { go(''); return {}; }
  let s; try { s = await get('/api/settings'); } catch { go(''); return {}; }
  const num = (id, v, min, max) => `<input class="field num" id="${id}" type="number" min="${min}" max="${max}" value="${v}" dir="ltr">`;
  const chk = (id, v, key) => `<label class="chk"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> <span>${T(key)}</span></label>`;
  root.innerHTML = `
  <section class="settingsscr"><div class="panel">
    <h1>${T('se_title')}</h1>
    <div class="se-grid">
      <fieldset><legend>${T('se_event')}</legend>
        <label>${T('se_name_ar')}<input class="field" id="ena" value="${s.event_name_ar}"></label><label>${T('se_name_en')}<input class="field" id="een" value="${s.event_name_en}" dir="ltr"></label>
        <label>${T('se_org_ar')}<input class="field" id="oar" value="${s.organizer_ar}"></label><label>${T('se_org_en')}<input class="field" id="oen" value="${s.organizer_en}" dir="ltr"></label>
        <label>${T('se_date')}<input class="field" id="edt" type="date" value="${s.event_date}" dir="ltr"></label>
        ${chk('appr', s.school_approved, 'se_approved')}
      </fieldset>
      <fieldset><legend>${T('se_play')}</legend>
        <label>${T('how_many')} ${num('dm', s.default_missions, 1, 10)}</label>
        <label>${T('se_mem')} (${T('diff_easy')}/${T('diff_medium')}/${T('diff_hard')}) <span class="trio">${num('m1', s.memory_seconds.easy, 2, 30)}${num('m2', s.memory_seconds.medium, 2, 30)}${num('m3', s.memory_seconds.hard, 2, 30)}</span></label>
        <label>${T('se_tower')} <span class="trio">${num('t1', s.tower_seconds.easy, 30, 600)}${num('t2', s.tower_seconds.medium, 30, 600)}${num('t3', s.tower_seconds.hard, 30, 600)}</span></label>
        <label>${T('se_eng')} ${num('eng', s.engineer_seconds, 20, 300)}</label>
      </fieldset>
      <fieldset><legend>${T('se_access')}</legend>
        ${chk('snd', s.sound, 'se_sound')}${chk('rm', s.reduced_motion, 'se_reduced')}${chk('nt', s.no_timers, 'se_notimers')}${chk('hc', s.high_contrast, 'se_contrast')}
      </fieldset>
      <fieldset><legend>${T('se_email')}</legend>
        <p class="hint">${T('se_email_mode')}: <b>${S.emailMode}</b> — ${T('se_env')}</p>
        <label>${T('se_quota')} ${num('eq', s.email_daily_limit, 1, 300)}</label>
        <label>${T('se_retention')} ${num('er', s.email_retention_hours, 1, 720)}</label>
      </fieldset>
    </div>
    <div class="row"><button class="btn yellow xl" id="save">${T('save')}</button><button class="btn ghost-dark" id="back">${T('back')}</button></div>
  </div></section>`;
  import('/js/i18n.js').then((i) => i.applyI18n(root));
  const v = (id) => root.querySelector('#' + id), n = (id) => Number(v(id).value), c = (id) => v(id).checked;
  v('back').onclick = () => go('volunteer');
  v('save').onclick = async () => {
    try {
      const out = await put('/api/settings', {
        event_name_ar: v('ena').value, event_name_en: v('een').value, organizer_ar: v('oar').value, organizer_en: v('oen').value, event_date: v('edt').value, school_approved: c('appr'),
        default_missions: n('dm'), memory_seconds: { easy: n('m1'), medium: n('m2'), hard: n('m3') }, tower_seconds: { easy: n('t1'), medium: n('t2'), hard: n('t3') }, engineer_seconds: n('eng'),
        sound: c('snd'), reduced_motion: c('rm'), no_timers: c('nt'), high_contrast: c('hc'), email_daily_limit: n('eq'), email_retention_hours: n('er'),
      });
      S.settings = { ...S.settings, ...out }; applySettingsToDom(); toast(t('saved'), 'ok');
    } catch (e) { toast(e.message, 'bad'); }
  };
  return {};
}
