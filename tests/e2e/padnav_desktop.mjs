// Controller menu navigation + Home/Back + Dual Control auto-assign (no manual controller setup), over the
// desktop app's native pad path (window.__miPush). SIMULATED pads, not physical hardware.
// usage: MI_CDP_PORT=9333 MI_PIN=xxxx node tests/e2e/padnav_desktop.mjs [ar|en]
import { launch, unlock } from './lib.mjs';
import fs from 'node:fs';

const lang = process.argv[2] || 'ar';
const { page, errors } = await launch({ lang });
const sleep = (ms) => page.waitForTimeout(ms);
const rows = []; const check = (name, ok, extra = {}) => { rows.push({ name, ok: !!ok, ...extra }); console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(extra)); };
const ID = 'Xbox Controller (XInput STANDARD GAMEPAD) [native]';
const pad = (index, ax = [0, 0], btn = -1) => ({ index, connected: true, id: ID, mapping: 'standard', axes: [ax[0], ax[1], 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === btn, value: i === btn ? 1 : 0 })) });
const push = (arr) => page.evaluate((a) => window.__miPush(a), arr);
const tap = async (btn) => { await push([pad(0, [0, 0], btn), pad(1)]); await sleep(120); await push([pad(0), pad(1)]); await sleep(250); };
const hash = () => page.evaluate(() => location.hash);
const focused = () => page.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.dataset.act || a.dataset.pick || a.className || a.tagName) : null; });

await page.cdp('Network.enable'); await page.cdp('Network.clearBrowserCache');
await page.evaluate(() => { localStorage.removeItem('mi.ctrl'); localStorage.removeItem('mi.team'); location.hash = '#/'; location.reload(); });
await sleep(1500); await push([pad(0), pad(1)]);

// 1. attract -> start with the pad only
await tap(0); const f1 = await focused(); await tap(0); await sleep(600);
check('A on the home screen focuses then presses the main button', (await hash()) !== '#/' && (await hash()) !== '', { focused: f1, hash: await hash() });
check('labelled Home and Back buttons in the top bar', (await page.locator('#topbar [data-act="home"].navbtn').count()) === 1 && (await page.locator('#topbar [data-act="back"]').count()) === 1);
await page.screenshot({ path: `QA/screenshots/padnav_start_${lang}.png` });

// 2. D-pad moves focus between buttons
await tap(0); const a = await focused(); await tap(13); const b = await focused(); await tap(15); const c = await focused();
check('D-pad moves the focus', a !== b || b !== c, { a, b, c });

// 3. B = back
const before = await hash(); await tap(1); await sleep(600);
check('B goes back a screen', (await hash()) !== before, { before, after: await hash() });

// 4. Home button works from inside a mission (with confirmation)
await page.locator('.lvlcard').first().click().catch(() => {});
await page.evaluate(() => (location.hash = '#/start')); await sleep(600);
await page.locator('.lvlcard').nth(0).click(); await page.locator('.btn.yellow.xl').first().click(); await sleep(500);
await page.locator('.modal .btn').first().click(); await sleep(300);
await page.evaluate(() => (location.hash = '#/mission/memory')); await sleep(600);
await page.locator('[data-act="start"]').click(); await sleep(800);
check('in-game Home button present', (await page.locator('.gamebar [data-g="home"]').count()) === 1);
await page.screenshot({ path: `QA/screenshots/padnav_ingame_${lang}.png` });
await page.locator('.gamebar [data-g="home"]').click(); await sleep(500);
await page.locator('.modal .btn').last().click(); await sleep(800);
check('Home from a game returns to the home screen', ['#/', ''].includes(await hash()), { hash: await hash() });

// 5. Dual Control with two UNASSIGNED pads: auto-assigned, A starts
await page.evaluate(() => { localStorage.removeItem('mi.ctrl'); location.hash = '#/team/dual'; }); await sleep(900);
await push([pad(0), pad(1)]);
await page.locator('#volj').click(); await sleep(300); await unlock(page); await sleep(500);
await page.locator('#go').click(); await sleep(600);
await page.locator('[data-act="start"]').click(); await page.locator('#dgo').waitFor({ timeout: 10000 }); await sleep(600);
const ctrl = await page.evaluate(() => JSON.parse(localStorage.getItem('mi.ctrl') || '{}'));
check('two connected pads are auto-assigned (no setup screen needed)', ctrl.p1 && ctrl.p2 && ctrl.p1.index !== ctrl.p2.index, ctrl);
check('no "controller missing" warning', !(await page.locator('.warn').count()));
await page.screenshot({ path: `QA/screenshots/padnav_dualsetup_${lang}.png` });
await tap(0); await sleep(300);
const ph = await page.evaluate(() => window.__dual?.phase);
check('pressing A on a pad starts Dual Control', ['countdown', 'running'].includes(ph), { ph });
await sleep(4000);
await push([pad(0, [0, -1]), pad(1, [1, 0])]); await sleep(300);
const inp = await page.evaluate(() => window.__dual.input);
check('auto-assigned pads drive the car (P1 speed, P2 steer)', inp.fwd > 0.9 && inp.lat > 0.9, inp);
const focusBefore = await focused(); await push([pad(0, [0, 0], 13), pad(1)]); await sleep(300);
check('menu navigation is off while driving', (await focused()) === focusBefore);
await push([pad(0), pad(1)]);

console.log('browser errors:', errors.length); errors.slice(0, 8).forEach((e) => console.log('  ', e));
fs.mkdirSync('QA/results', { recursive: true });
fs.writeFileSync(`QA/results/padnav_desktop_${lang}.json`, JSON.stringify({ at: new Date().toISOString(), note: 'simulated pads via native bridge', lang, rows, browserErrors: errors }, null, 2));
process.exit(rows.every((r) => r.ok) && !errors.length ? 0 : 1);
