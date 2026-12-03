// Checks for the 3 Dec review fixes (simulated native pads through window.__miPush).
//   MI_URL=... MI_CDP_PORT=9333 MI_PIN=... node tests/e2e/review_fixes.mjs
import { launch, unlock } from './lib.mjs';
const { page, errors } = await launch({ lang: 'ar' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (n, ok, x = {}) => console.log(ok ? 'PASS' : 'FAIL', n, JSON.stringify(x).slice(0, 140));
const ID = 'Xbox Controller (XInput STANDARD GAMEPAD) [native]';
const pad = (index, btn = -1) => ({ index, connected: true, id: ID, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === btn, value: i === btn ? 1 : 0 })) });
const push = (a) => page.evaluate((x) => window.__miPush(x), a);
await page.cdp('Network.enable'); await page.cdp('Network.clearBrowserCache');
await page.evaluate(() => { ['mi.ctrl', 'mi.team', 'mi.agent'].forEach((k) => localStorage.removeItem(k)); location.hash = '#/start'; location.reload(); }); await sleep(2500);
await page.locator('#create').click(); await sleep(900); await page.locator('.modal .btn').last().click(); await sleep(500);

// Dual: disconnect -> B on the remaining pad leaves
await page.evaluate(() => { localStorage.removeItem('mi.team'); location.hash = '#/team/dual'; }); await sleep(1500);
await push([pad(0), pad(1)]);
await page.locator('#volj').click(); await sleep(400); await unlock(page); await sleep(600);
await page.locator('#go').click(); await sleep(600);
await page.locator('[data-act="start"]').click(); await page.locator('#dgo').waitFor({ timeout: 10000 }); await sleep(500);
const ph = () => page.evaluate(() => window.__dual?.phase);
await push([pad(0, 0), pad(1)]); await sleep(150); await push([pad(0), pad(1)]);
for (let i = 0; i < 50 && (await ph()) !== 'running'; i++) await sleep(100);
check('A starts the run', (await ph()) === 'running');
await push([pad(0)]); await sleep(400);
const html1 = await page.evaluate(() => document.querySelector('#dcenter').innerHTML); await sleep(300);
const html2 = await page.evaluate(() => document.querySelector('#dcenter').innerHTML);
const btn = await page.evaluate(() => { const b = document.querySelector('#dcancel'); window.__keep = b; return !!b; }); await sleep(300);
check('disconnect overlay shown and not rebuilt every frame', (await ph()) === 'disconnected' && html1 === html2 && (await page.evaluate(() => window.__keep === document.querySelector('#dcancel'))), { btn });
await push([pad(0, 1)]); await sleep(300); await push([pad(0)]); await sleep(700);
const after = await page.evaluate(() => ({ h: location.hash, ph: window.__dual?.phase, modal: document.querySelector('.modal')?.innerText?.slice(0, 80), center: document.querySelector('#dcenter')?.innerText?.slice(0, 60) }));
check('B on the working pad asks "leave the mission?"', !!after.modal, after);
await push([pad(0, 0)]); await sleep(200); await push([pad(0)]); await sleep(300);       // A: focus the dialog's main button
const f = await page.evaluate(() => document.activeElement?.innerText);
await push([pad(0, 0)]); await sleep(200); await push([pad(0)]); await sleep(900);
check('the dialog is answered with the pad', !(await page.locator('.modal').count()), { focused: f, h: await page.evaluate(() => location.hash) });

// Glitch hard: toggling the helper must not leave an old countdown running
await page.evaluate(() => { document.querySelectorAll('.modal-wrap').forEach((m) => m.remove()); location.hash = '#/mission/glitch'; }); await sleep(1000);
const lv = await page.evaluate(() => window.__level || null);
await page.locator('[data-act="start"]').click(); await sleep(1200);
await page.locator('[data-m="read"]').click(); await sleep(600);
const hasTimer = (await page.locator('#tbar').count()) > 0;
await page.locator('#helper').click(); await sleep(100); await page.locator('#helper').click(); await sleep(100); await page.locator('#helper').click();
const before = await page.evaluate(() => document.querySelectorAll('.dots i.on').length);
await page.locator('.ansbtn').first().click(); await sleep(1300);
await sleep(1500);
const fb = await page.locator('.gl-fb').count();
check('Glitch: after helper toggles + answer, next question is not auto-failed', fb === 0, { hasTimer, before, fbOnNext: fb, lv });
console.log('browser errors:', errors.length, errors.slice(0, 2));
process.exit(0);
