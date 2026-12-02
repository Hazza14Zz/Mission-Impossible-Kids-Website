import { attach } from './cdp.mjs';
const page = await attach('9333', { errors: [] });
await page.setViewportSize({ width: 1366, height: 768 });
const shots = [['start','#/start'],['wheel','#/wheel'],['controllers','#/controllers'],['mission','#/mission/glitch'],['settings','#/settings']];
for (const [n,h] of shots) { await page.evaluate((h)=>{location.hash=h}, h); await page.waitForTimeout(900); await page.screenshot({ path: `QA/screenshots/look_${n}.png` }); console.log(n, await page.evaluate(()=>[...document.querySelectorAll('header button, header a, .topbar button, .topbar a, nav button')].map(b=>b.innerText.trim()||b.title||b.getAttribute('aria-label')).join(' | '))); }
process.exit(0);
