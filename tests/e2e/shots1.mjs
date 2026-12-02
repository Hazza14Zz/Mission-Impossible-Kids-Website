import { launch, goto, newAgent } from './lib.mjs';
const { browser, page, errors } = await launch({});
await newAgent(page); await page.locator('.modal .btn').first().click(); await page.waitForTimeout(800);
console.log(await page.evaluate(() => location.hash));
await page.screenshot({ path: 'QA/screenshots/dev_wheel_ar.png' });
console.log(errors);
await browser.close();
