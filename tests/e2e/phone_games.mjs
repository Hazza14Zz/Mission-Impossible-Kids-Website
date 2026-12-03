// Every screen-based mission with ONLY a simulated phone: start it, move the focus with the D-pad and press cross.
//   MI_URL=... MI_CDP_PORT=9333 node tests/e2e/phone_games.mjs <dataDir>
import { launch } from './lib.mjs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../backend/pdf.js';

delete process.env.MI_PDF_SERVICE;
const { page, errors } = await launch({ lang: 'ar' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.cdp('Network.enable'); await page.cdp('Network.clearBrowserCache');
await page.evaluate(() => { ['mi.ctrl', 'mi.team', 'mi.agent', 'mi.prefs'].forEach((k) => localStorage.removeItem(k)); location.hash = '#/'; location.reload(); });
await sleep(2500);
await page.evaluate(() => window.miNative.phoneReset()); await sleep(900);
const info = await page.evaluate(() => new Promise((res) => window.miNative.phoneInfo((s) => res(JSON.parse(s)))));
const browser = await chromium.launch({ executablePath: chromePath(), headless: true });
const p = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true })).newPage();
await p.goto(`http://127.0.0.1:${info.port}/?k=${new URL(info.url).searchParams.get('k')}`); await p.waitForSelector('#status.on');
const tap = async (sel) => { const b = await p.locator(sel).boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await sleep(130); await p.mouse.up(); await sleep(320); };
const A = 'button[data-b="0"]', D = (i) => `#dpad [data-d="${i}"]`;
const where = () => page.evaluate(() => { const a = document.activeElement; return { inGame: !!a?.closest('#app') && !a.closest('.gamebar'), el: (a?.className || a?.tagName || '').toString().slice(0, 30) + ' ' + (a?.innerText || '').slice(0, 12) }; });
await page.evaluate(() => { location.hash = '#/start'; }); await sleep(900);
await page.locator('#create').click(); await sleep(900); await page.locator('.modal .btn').last().click(); await sleep(500);
let bad = 0;
for (const id of ['glitch', 'secret', 'detective', 'memory', 'robot', 'sound']) {
  await page.evaluate((m) => { document.querySelectorAll('.modal-wrap').forEach((x) => x.remove()); location.hash = '#/mission/' + m; }, id); await sleep(1000);
  await tap(A); await tap(A); await sleep(3500);                    // focus "start", press it
  const started = (await page.locator('.gamebar').count()) > 0 && (await page.locator('[data-act="start"]').count()) === 0;
  if (id === 'memory') await sleep(9000);                           // memorise phase
  await tap(A);                                                     // first press lights up a control inside the game
  const first = await where(); await tap(D(13)); await tap(D(15)); const moved = await where();
  const before = await page.evaluate(() => document.querySelector('#app').innerHTML.length + '|' + document.querySelector('#app').innerHTML);
  await tap(A); await sleep(500);
  const changed = (await page.evaluate(() => document.querySelector('#app').innerHTML.length + '|' + document.querySelector('#app').innerHTML)) !== before;
  const ok = started && first.inGame; if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', id, JSON.stringify({ started, first: first.el, moved: moved.el, aChangedScreen: changed }));
}
console.log('browser errors:', errors.length, errors.slice(0, 3), 'failed:', bad);
await browser.close(); process.exit(0);
