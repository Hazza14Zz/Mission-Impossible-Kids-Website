import { launch, goto, unlock } from './lib.mjs';
const { browser, page, errors } = await launch({});
for (const r of ['', 'start', 'wheel', 'controllers', 'volunteer', 'admin', 'settings']) {
  await goto(page, r); await unlock(page); await page.waitForTimeout(500);
  const txt = (await page.locator('#app').innerText()).replace(/\s+/g, ' ').slice(0, 90);
  console.log(JSON.stringify(r), '->', await page.evaluate(() => location.hash), '|', txt);
}
console.log('ERRORS', errors.length); errors.slice(0, 25).forEach((e) => console.log(' ', e));
await browser.close();
