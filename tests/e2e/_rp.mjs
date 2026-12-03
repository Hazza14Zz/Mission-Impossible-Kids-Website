import { launch } from './lib.mjs';
const { page, errors } = await launch({ lang: 'ar' });
const sleep = (ms) => page.waitForTimeout(ms);
await page.cdp('Network.enable'); await page.cdp('Network.clearBrowserCache'); await page.evaluate(() => location.reload()); await sleep(2500);
await page.evaluate(async (pin) => {
  const r = await fetch('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin }) });
  const api = await import('/js/api.js'); api.setToken((await r.json()).token);
  const st = await import('/js/state.js'); await st.setAgent('AGENT-0016'); st.S.authed = true;
  location.hash = '#/report';
}, process.env.MI_PIN);
await sleep(5000);
await page.screenshot({ path: 'QA/screenshots/report_choice_ar.png' });
for (const c of ['en', 'both']) { await page.locator(`#langsel [data-c="${c}"]`).click(); await sleep(5000); await page.screenshot({ path: `QA/screenshots/report_choice_${c}.png` }); }
console.log(await page.evaluate(() => [...document.querySelectorAll('.rp-actions a')].map((a) => a.textContent.trim()).join(' | ')), JSON.stringify(errors));
process.exit(0);
