import { launch, goto, newAgent } from './lib.mjs';
const lang = process.argv[2] || 'ar';
const { browser, page, errors } = await launch({ lang });
await newAgent(page); await page.locator('.modal .btn').first().click(); await page.waitForTimeout(300);
const ids = ['reverse','glitch','secret','detective','memory','robot','tower','dual','engineer','sound'];
for (const id of ids) {
  await page.goto(`http://127.0.0.1:4173/#/mission/${id}`); await page.waitForTimeout(500);
  const hash = await page.evaluate(() => location.hash);
  await page.screenshot({ path: `QA/screenshots/dev_brief_${id}_${lang}.png` });
  console.log(id, hash, errors.length);
}
console.log(errors);
await browser.close();
