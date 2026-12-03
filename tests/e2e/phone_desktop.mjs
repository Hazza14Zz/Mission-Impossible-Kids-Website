// Phone-as-controller, end to end: real desktop app + the real phone page in headless Chromium with a phone viewport.
// SIMULATED phone (no physical handset). Usage: start the app with MI_DEBUG_PORT=9333 --data-dir D, then
//   MI_CDP_PORT=9333 node tests/e2e/phone_desktop.mjs D [ar|en]
import { launch, unlock } from './lib.mjs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../backend/pdf.js';
import fs from 'node:fs';

const dir = process.argv[2], lang = process.argv[3] || 'ar';
delete process.env.MI_PDF_SERVICE;
const { page, errors } = await launch({ lang });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = []; const check = (name, ok, extra = {}) => { rows.push({ name, ok: !!ok, ...extra }); console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(extra).slice(0, 160)); };
await page.cdp('Network.enable'); await page.cdp('Network.clearBrowserCache');
await page.evaluate(() => { ['mi.ctrl', 'mi.team', 'mi.agent', 'mi.prefs'].forEach((k) => localStorage.removeItem(k)); location.hash = '#/'; location.reload(); });
await sleep(2500);
await page.evaluate(() => window.miNative.phoneReset()); await sleep(1200);     // start with no held player places
const info = await page.evaluate(() => new Promise((res) => window.miNative.phoneInfo((s) => res(JSON.parse(s)))));
check('desktop app offers a phone URL and QR', info?.url && info.qr.startsWith('data:image/png'), { url: info?.url?.replace(/k=.*/, 'k=…') });
check('QR card on the start screen', (await page.locator('.phcard .qr').count()) === 1);
await page.screenshot({ path: `QA/screenshots/phone_home_${lang}.png` });
await page.locator('#topbar [data-act="phone"]').click(); await sleep(600);
check('QR window opens from the top bar', (await page.locator('.phsheet .qr.big').count()) === 1);
await page.screenshot({ path: `QA/screenshots/phone_sheet_${lang}.png` });
await page.locator('.modal .btn.yellow').click(); await sleep(400);

const browser = await chromium.launch({ executablePath: chromePath(), headless: true });
const base = `http://127.0.0.1:${info.port}/?k=${new URL(info.url).searchParams.get('k')}`;
const phone = async () => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base); await p.waitForSelector('#status.on', { timeout: 5000 });
  return { ctx, p, errs };
};
const mid = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };
const tap = async (ph, sel, ms = 150) => { const [x, y] = await mid(ph.p, sel); await ph.p.mouse.move(x, y); await ph.p.mouse.down(); await sleep(ms); await ph.p.mouse.up(); await sleep(350); };
const B = (i) => `button[data-b="${i}"]`, D = (i) => `#dpad [data-d="${i}"]`;
const pads = () => page.evaluate(() => [...navigator.getGamepads()].filter(Boolean).map((g) => ({ i: g.index, id: g.id, ax: [...g.axes], down: g.buttons.map((b, i) => (b.pressed ? i : -1)).filter((i) => i >= 0) })));
const hash = () => page.evaluate(() => location.hash);

const p1 = await phone(); await sleep(900);
check('phone joins as player 1', (await p1.p.locator('#player').innerText()) === 'P1' && (await pads()).length === 1, { pads: await pads() });
await p1.p.screenshot({ path: 'QA/screenshots/phone_pad.png' });
check('app shows the connected phone', (await page.locator('#topbar .phbtn.live').count()) === 1);
let [x, y] = await mid(p1.p, B(0)); await p1.p.mouse.move(x, y); await p1.p.mouse.down(); await sleep(300);
const held = await pads(); await p1.p.mouse.up(); await sleep(300);
check('cross button reaches the game and releases', held[0]?.down.includes(0) && !(await pads())[0].down.length, { held: held[0]?.down });
const [sx, sy, box] = await mid(p1.p, '.stick[data-s="0"]'); await p1.p.mouse.move(sx, sy); await p1.p.mouse.down(); await p1.p.mouse.move(sx, sy - box.height); await sleep(300);
const st = await pads(); await p1.p.mouse.up(); await sleep(300);
check('left stick reaches the game and recentres', st[0]?.ax[1] < -0.9 && Math.abs((await pads())[0].ax[1]) < 0.01, { ax: st[0]?.ax });

// menus with the phone only
// fresh screen (the checks above already moved the focus); this also proves pads are re-sent after a page reload
await page.evaluate(() => { document.querySelectorAll('.modal-wrap').forEach((m) => m.remove()); location.hash = '#/'; location.reload(); }); await sleep(2800);
await tap(p1, B(0)); if ((await hash()) === '#/' || (await hash()) === '') await tap(p1, B(0));
await sleep(600); check('phone navigates from the start screen', (await hash()) === '#/start', { h: await hash() });
const before = await hash(); await tap(p1, B(1)); await sleep(500); check('circle goes back', before === '#/start' && (await hash()) !== '#/start', { before, after: await hash() });

// Reverse Brain with the phone D-pad
await page.evaluate(() => { location.hash = '#/start'; }); await sleep(900);
await page.locator('#create').click(); await sleep(900); await page.locator('.modal .btn').last().click(); await sleep(500);
await page.evaluate(() => { location.hash = '#/mission/reverse'; }); await sleep(900);
await page.locator('[data-act="start"]').click(); await sleep(1500);
const map = { up: 12, down: 13, left: 14, right: 15 };
let answered = 0;
for (let n = 0; n < 4; n++) {
  const q = await page.evaluate(() => { const g = window.__game; return g && !g.locked ? g.rounds[g.i].answer : null; });
  if (!q) { await sleep(500); continue; }
  await tap(p1, D(map[q]), 150); answered++; await sleep(900);
}
const dots = await page.evaluate(() => window.__game?.i);
check('Reverse Brain answered with the phone D-pad', answered >= 3 && dots >= 3, { answered, round: dots });

// opening the QR window mid-mission pauses; closing and resuming works
await page.locator('#topbar [data-act="phone"]').click(); await sleep(600);
check('QR window during a mission pauses the game', (await page.locator('#pause-ov:not([hidden])').count()) === 1 && (await page.locator('.phsheet').count()) === 1);
await page.locator('.modal .btn.yellow').click(); await sleep(300); await page.locator('[data-g="resume"]').click(); await sleep(500);

// drop and rejoin
const url1 = p1.p.url();
await p1.p.goto('about:blank'); await sleep(1500);
check('QR card pops up when the phone drops', (await page.locator('#phonedrop .qr').count()) === 1);
await page.screenshot({ path: `QA/screenshots/phone_drop_${lang}.png` });
await p1.p.goto(url1); await p1.p.waitForSelector('#status.on'); await sleep(1500);
check('same phone rejoins as player 1 and the card goes away', (await p1.p.locator('#player').innerText()) === 'P1' && (await page.locator('#phonedrop').count()) === 0);

// two phones drive Dual Control
const p2 = await phone(); await sleep(900);
check('second phone is player 2', (await p2.p.locator('#player').innerText()) === 'P2' && (await pads()).length === 2);
await page.evaluate(() => { localStorage.removeItem('mi.team'); location.hash = '#/team/dual'; }); await sleep(1500);
await page.locator('#volj').click(); await sleep(500); await unlock(page); await sleep(700);
await page.locator('#go').click(); await sleep(700);
await page.locator('[data-act="start"]').click(); await page.locator('#dgo').waitFor({ timeout: 10000 }); await sleep(900);
const dual = () => page.evaluate(() => ({ ph: window.__dual?.phase, inp: window.__dual?.input, ctrl: localStorage.getItem('mi.ctrl') }));
check('both phones are assigned to Dual Control by themselves', /Phone Controller 1/.test((await dual()).ctrl) && /Phone Controller 2/.test((await dual()).ctrl), await dual());
await tap(p1, B(0));
for (let i = 0; i < 60 && (await dual()).ph !== 'running'; i++) await sleep(200);
check('A on a phone starts Dual Control', (await dual()).ph === 'running', { ph: (await dual()).ph });
const drag = async (ph, dx, dy) => { const [x, y, b] = await mid(ph.p, '.stick[data-s="0"]'); await ph.p.mouse.move(x, y); await ph.p.mouse.down(); await ph.p.mouse.move(x + dx * b.width, y + dy * b.height); };
await drag(p1, 0, -1); await drag(p2, 1, 0); await sleep(500);
const drive = await dual(); await p1.p.mouse.up(); await p2.p.mouse.up();
check('phone 1 drives speed, phone 2 steers', drive.inp?.fwd > 0.9 && drive.inp?.lat > 0.9, { inp: drive.inp });
const url2 = p2.p.url(); await p2.p.goto('about:blank'); await sleep(1500);
check('Dual Control pauses with a QR when a phone drops', (await dual()).ph === 'disconnected' && (await page.locator('.qr.indrop').count()) === 1, { ph: (await dual()).ph });
await page.screenshot({ path: `QA/screenshots/phone_dualdrop_${lang}.png` });
await p2.p.goto(url2); await p2.p.waitForSelector('#status.on'); await sleep(1200);
await tap(p1, B(0)); await tap(p2, B(0));
for (let i = 0; i < 60 && !['running', 'countdown'].includes((await dual()).ph); i++) await sleep(200);
check('rejoined phone resumes the run', ['running', 'countdown'].includes((await dual()).ph), { ph: (await dual()).ph });
rows.push({ name: 'errors', ok: !errors.length && !p1.errs.length && !p2.errs.length });
console.log('browser errors:', errors.length, p1.errs.length, p2.errs.length, errors.slice(0, 3));
fs.writeFileSync(`QA/results/phone_desktop_${lang}.json`, JSON.stringify(rows, null, 1));
await browser.close(); process.exit(0);
