import { attach } from './cdp.mjs';
const errors = [];
const page = await attach(process.env.MI_DEBUG_PORT || '9333', { errors });
await page.waitForLoadState(); await page.waitForTimeout(800);
const info = await page.evaluate(async () => ({
  url: location.href, title: document.title, ua: navigator.userAgent.slice(0, 100),
  getGamepads: typeof navigator.getGamepads, pads: Array.from(navigator.getGamepads()).map((p) => p && { id: p.id, src: p.__src }),
  nativeAvailable: !!window.__miNativeAvailable, bridge: typeof window.miNative, secure: isSecureContext,
  appInfo: window.miNative ? await new Promise((r) => window.miNative.appInfo(r)) : null,
}));
console.log(JSON.stringify(info, null, 1)); console.log('errors', errors);
await page.screenshot({ path: 'QA/screenshots/desktop_probe.png' });
await page.close(); process.exit(0);
