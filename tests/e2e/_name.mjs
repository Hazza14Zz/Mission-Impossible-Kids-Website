import { launch } from './lib.mjs';
const { page, errors } = await launch({ lang: 'ar' });
const sleep = (ms) => page.waitForTimeout(ms);
const ID = 'Xbox Controller (XInput STANDARD GAMEPAD) [native]';
const pad = (index, btn = -1) => ({ index, connected: true, id: ID, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === btn, value: i === btn ? 1 : 0 })) });
const tap = async (btn) => { await page.evaluate((a) => window.__miPush(a), [pad(0, btn)]); await sleep(120); await page.evaluate((a) => window.__miPush(a), [pad(0)]); await sleep(300); };
await page.cdp('Network.enable'); await page.cdp('Network.clearBrowserCache');
await page.evaluate(() => { localStorage.removeItem('mi.agent'); location.hash = '#/start'; location.reload(); }); await sleep(2500);
await page.evaluate((a) => window.__miPush(a), [pad(0)]);
// controller: walk the focus with the D-pad until the name field is focused, then A
let hit = false;
for (let i = 0; i < 14 && !hit; i++) { await tap(13); hit = await page.evaluate(() => document.activeElement.id === 'nick'); }
console.log('pad reached the name field:', hit);
await tap(0);
console.log('field focused after A:', await page.evaluate(() => document.activeElement.id));
// real typing (key events): Arabic + English letters
for (const ch of 'سلطان Ali') await page.cdp('Input.insertText', { text: ch });
console.log('typed value:', await page.evaluate(() => document.getElementById('nick').value));
await page.evaluate(() => { document.getElementById('nick').value = ''; });
await page.locator('#nick').click(); await sleep(200);
await page.cdp('Input.insertText', { text: 'سلطان الأحمد' });
await page.locator('#guardian').click(); await page.locator('#create').click(); await sleep(1200);
await page.locator('.modal .btn').last().click(); await sleep(800);
console.log(await page.evaluate(() => document.querySelector('#topbar .agentbar').innerText.replace(/\n/g, ' ')), JSON.stringify(errors));
process.exit(0);
