import { attach } from './cdp.mjs';
const errors = [];
const page = await attach('9333', { errors });
await page.setViewportSize({ width: 1280, height: 720 });
await page.goto('http://127.0.0.1:4173/#/start'); await page.waitForTimeout(600);
await page.locator('.lvlcard').nth(0).click();
await page.locator('.btn.yellow.xl').first().click(); await page.waitForTimeout(600);
await page.locator('.modal .btn').first().click(); await page.waitForTimeout(300);
await page.evaluate(() => (location.hash = '#/mission/glitch')); await page.waitForTimeout(500);
await page.locator('[data-act="start"]').click(); await page.waitForTimeout(500);
await page.locator('[data-m="read"]').click(); await page.waitForTimeout(500);
const dump = () => page.evaluate(() => {
  const w = document.querySelector('.gl-word');
  return { word: w?.innerText, color: w && getComputedStyle(w).color, btns: [...document.querySelectorAll('.ansbtn')].map((b) => ({ t: b.innerText.trim(), o: b.dataset.o, bg: getComputedStyle(b).backgroundColor, ink: b.getAttribute('style') })) };
});
console.log(JSON.stringify(await dump(), null, 1));
await page.screenshot({ path: 'QA/screenshots/dbg_glitch.png' });
for (let q = 0; q < 3; q++) {
  const d = await dump();
  if (!d.btns.length) { console.log('no buttons; result?', await page.locator('.resultscr').count()); break; }
  const idx = d.btns.findIndex((b) => b.bg === d.color);
  console.log('q', q, 'word', d.word, 'ink', d.color, '-> click idx', idx, d.btns[idx]?.o);
  await page.locator('.ansbtn').nth(idx).click();
  await page.waitForTimeout(150);
  console.log('  feedback:', await page.evaluate(() => document.querySelector('.gl-fb')?.className + ' ' + document.querySelector('.gl-fb')?.innerText + ' | right=' + [...document.querySelectorAll('.ansbtn.right')].map(b=>b.dataset.o) + ' wrong=' + [...document.querySelectorAll('.ansbtn.wrong')].map(b=>b.dataset.o)));
  await page.waitForTimeout(1200);
}
console.log('result:', await page.evaluate(() => document.querySelector('.resultscr')?.className), await page.evaluate(() => document.querySelector('.reslines')?.innerText));
process.exit(0);
