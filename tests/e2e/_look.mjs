// Screenshot every page of the running desktop app (debug port 9333). Volunteer pages unlock with MI_PIN.
import { attach } from './cdp.mjs';
import { unlock } from './lib.mjs';
const page = await attach('9333', { errors: [] });
await page.setViewportSize({ width: 1366, height: 768 });
const shot = async (n, h, before) => { await page.evaluate((h) => { location.hash = h; }, h); await page.waitForTimeout(1000); if (before) await before(); await page.screenshot({ path: `QA/screenshots/look_${n}.png` }); console.log('shot', n); };
await shot('home', '#/');
await shot('start', '#/start');
await shot('wheel', '#/wheel');
await shot('brief', '#/mission/detective');
await shot('team', '#/team/dual');
await shot('session', '#/session');
await shot('report', '#/report');
await shot('volunteer', '#/volunteer', async () => { if (await page.locator('.modal input').count()) { await unlock(page); await page.waitForTimeout(800); } });
await shot('admin', '#/admin', async () => { if (await page.locator('.modal input').count()) { await unlock(page); await page.waitForTimeout(800); } });
await shot('settings', '#/settings', async () => { if (await page.locator('.modal input').count()) { await unlock(page); await page.waitForTimeout(800); } });
await shot('controllers', '#/controllers');
process.exit(0);
