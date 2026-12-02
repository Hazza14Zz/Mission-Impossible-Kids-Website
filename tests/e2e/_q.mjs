import { attach } from './cdp.mjs';
const page = await attach('9333');
console.log(await page.evaluate(() => JSON.stringify({ push: typeof window.__miPush, init: window.__miNativeInit === true, gg: navigator.getGamepads.toString().slice(0, 40) })));
process.exit(0);
