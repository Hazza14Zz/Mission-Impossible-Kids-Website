// Spin wheel with the 7 booth missions + "choose a mission" button (no PIN). MI_URL=... MI_CDP_PORT=9333 node tests/e2e/wheel7_desktop.mjs [ar|en]
import { launch } from './lib.mjs';
const lang = process.argv[2] || 'ar';
const { page, errors } = await launch({ lang });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (n, ok, x = {}) => console.log(ok ? 'PASS' : 'FAIL', n, JSON.stringify(x).slice(0, 160));
await page.cdp('Network.enable'); await page.cdp('Network.clearBrowserCache');
await page.evaluate(() => { ['mi.ctrl', 'mi.team', 'mi.agent'].forEach((k) => localStorage.removeItem(k)); location.hash = '#/start'; location.reload(); }); await sleep(2500);
await page.locator('#create').click(); await sleep(900); await page.locator('.modal .btn').last().click(); await sleep(900);
const segs = await page.evaluate(() => [...document.querySelectorAll('.seg')].map((g) => g.dataset.id));
check('wheel is the main screen with 7 segments, removed games gone', segs.length === 7 && !segs.some((s) => ['tower', 'engineer', 'sound'].includes(s)), { h: await page.evaluate(() => location.hash), segs });
await page.screenshot({ path: `QA/screenshots/wheel7_${lang}.png` });
const landed = [];
for (let i = 0; i < 4; i++) {
  await page.evaluate(() => window.__wheel.spin()); await sleep(300);
  const under = await page.evaluate(async () => { const { segmentAtPointer } = await import('/games/wheel.js'); const { MISSIONS } = await import('/games/missions.js'); return MISSIONS[segmentAtPointer(window.__wheel.rotation)].id; });
  landed.push([await page.evaluate(() => window.__wheel.picked), under]);
}
check('spins land the pointer on the picked mission', landed.every(([p, u]) => p && p === u), { landed });
await page.screenshot({ path: `QA/screenshots/wheel7_spun_${lang}.png` });
await page.locator('#direct').click(); await sleep(700);
const tiles = await page.evaluate(() => [...document.querySelectorAll('.modal [data-pick]')].map((b) => b.dataset.pick));
check('"choose a mission" opens the list straight away (no PIN)', tiles.length === 7 && !(await page.locator('.modal input[type=password], .modal #pin').count()), { tiles });
await page.screenshot({ path: `QA/screenshots/wheel7_choose_${lang}.png` });
await page.locator('.modal [data-pick="memory"]').click(); await sleep(700);
check('choosing sets the wheel to that mission', (await page.evaluate(() => window.__wheel.picked)) === 'memory');
await page.locator('#brief').click(); await sleep(800);
check('then the mission opens', (await page.evaluate(() => location.hash)) === '#/mission/memory');
console.log('browser errors:', errors.length, errors.slice(0, 2)); process.exit(0);
