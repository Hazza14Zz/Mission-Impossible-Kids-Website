import { T, A, t, tn, getLang } from '/js/i18n.js';
import { S, summary } from '/js/state.js';
import { art } from '/js/art.js';
import { modal } from '/js/ui.js';
import { sfx } from '/js/audio.js';

import { phones, phoneCount, phoneQrHtml, showPhones } from '/js/phone.js';
import { applyI18n } from '/js/i18n.js';

export default function attract(root, { sc, go }) {
  const resume = S.agent && S.agent.session?.status === 'active';
  const s = S.settings;
  root.innerHTML = `
  <section class="attract">
    <div class="att-art left">${art('agent')}</div>
    <div class="att-art right">${art('robot')}</div>
    <div class="att-center">
      <img class="att-mark spin" src="/assets/images/logo_wheel_mark.svg" alt="">
      <p class="eyebrow-kids">${T('brand_en_line')}</p>
      <h1 class="att-title">${T('title_main')}</h1>
      <h2 class="att-sub">${T('title_sub')}</h2>
      <p class="slogan">${T('slogan')}</p>
      <div class="att-actions">
        <button class="btn yellow xl" data-act="start" autofocus>${T(resume ? 'continue_mission' : 'start_mission')}</button>
        ${resume ? `<button class="btn ghost" data-act="new">${T('new_agent')}</button>` : ''}
      </div>
      <p class="att-event">${T('event_line')}</p>
      <button class="linkbtn" data-act="privacy">${T('privacy_link')}</button>
    </div>
    <button class="phcard" data-act="phone" hidden></button>
  </section>`;
  const card = root.querySelector('.phcard');
  const paintCard = () => {
    card.hidden = !phones.info?.qr;
    if (!card.hidden) { card.innerHTML = `${phoneQrHtml()}<b>${T('ph_card')}</b><span>${phoneCount() ? T('ph_count', { n: phoneCount() }) : ''}</span>`; applyI18n(card); }
  };
  paintCard(); sc.on(phones.bus, 'change', paintCard);
  sc.delegate(root, 'click', '[data-act]', async (e, b) => {
    sfx.click();
    const a = b.dataset.act;
    if (a === 'phone') return showPhones();
    if (a === 'start') go(resume ? 'wheel' : 'start');
    if (a === 'new') go('start');
    if (a === 'privacy') modal({ title: T('privacy_title'), body: `<div class="privacy">${T('privacy_body')}</div>`, wide: true, actions: [{ label: 'close', kind: 'yellow', value: true }] });
  });
  // any key / press starts (attract mode)
  sc.on(document, 'keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { if (document.activeElement?.tagName !== 'BUTTON') go(resume ? 'wheel' : 'start'); } });
  return {};
}
