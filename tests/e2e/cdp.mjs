// Minimal Playwright-like page driver over raw Chrome DevTools Protocol, for Qt WebEngine (which Playwright cannot attach to).
// Implements only what the e2e tests use: evaluate, locator(click/count/fill/innerText/getAttribute/waitFor/nth/first/last),
// keyboard.press, goto, screenshot, waitForTimeout, setViewportSize. Real mouse/keyboard events go through Input.dispatch*.
import fs from 'node:fs';

const KEYS = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13, Escape: 27, Backspace: 8, ' ': 32, F11: 122, w: 87, s: 83, W: 87, S: 83 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function attach(port, { errors = [] } = {}) {
  let targets = [];
  for (let i = 0; i < 60; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch { /* app still starting */ }
    await sleep(500);
  }
  const t = targets.find((x) => x.type === 'page' && x.url.startsWith('http://127.0.0.1')) || targets.find((x) => x.type === 'page');
  if (!t) throw new Error('no page target on debug port ' + port);
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('cdp connect failed')); });
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const { res, rej } = pending.get(d.id); pending.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); return; }
    if (d.method === 'Runtime.exceptionThrown') errors.push('pageerror: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console: ' + d.params.args.map((a) => a.value ?? a.description).join(' '));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push('log: ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); await send('Log.clear'); errors.length = 0;
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});   // window focus is not needed for tests (a blurred window auto-pauses games)

  const evalRaw = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const page = {
    cdp: send,
    async evaluate(fn, arg) { return evalRaw(typeof fn === 'function' ? `(${fn.toString()})(${JSON.stringify(arg === undefined ? null : arg)})` : fn); },
    waitForTimeout: sleep,
    async goto(url) { await send('Page.navigate', { url }); await sleep(500); await page.waitForLoadState(); },
    async waitForLoadState() { for (let i = 0; i < 100; i++) { if ((await evalRaw('document.readyState')) === 'complete') return; await sleep(100); } },
    async setViewportSize({ width, height }) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); },
    async screenshot({ path } = {}) { const r = await send('Page.captureScreenshot', { format: 'png' }); if (path) fs.writeFileSync(path, Buffer.from(r.data, 'base64')); return Buffer.from(r.data, 'base64'); },
    keyboard: {
      async press(key) {
        const code = KEYS[key] || key.toUpperCase().charCodeAt(0);
        const base = { key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code };
        await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
      },
      async down(key) { const code = KEYS[key] || key.toUpperCase().charCodeAt(0); await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: code }); },
      async up(key) { const code = KEYS[key] || key.toUpperCase().charCodeAt(0); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code }); },
    },
    locator(sel, idx = null) { return makeLocator(sel, idx); },
    async close() { ws.close(); },
  };
  const pick = (sel, idx) => `(()=>{const l=[...document.querySelectorAll(${JSON.stringify(sel)})];return ${idx === null ? 'l[0]' : idx < 0 ? 'l[l.length+' + idx + ']' : 'l[' + idx + ']'}})()`;
  function makeLocator(sel, idx) {
    const L = {
      nth: (i) => makeLocator(sel, i), first: () => makeLocator(sel, 0), last: () => makeLocator(sel, -1),
      locator: (s2) => makeLocator(`${sel} ${s2}`),
      async count() { return evalRaw(`document.querySelectorAll(${JSON.stringify(sel)}).length`); },
      async waitFor({ timeout = 30000 } = {}) { const t0 = Date.now(); while (Date.now() - t0 < timeout) { if (await evalRaw(`!!${pick(sel, idx)}`)) return; await sleep(100); } throw new Error('waitFor timeout: ' + sel); },
      async innerText() { await L.waitFor({ timeout: 5000 }); return evalRaw(`${pick(sel, idx)}.innerText`); },
      async getAttribute(n) { await L.waitFor({ timeout: 5000 }); return evalRaw(`${pick(sel, idx)}.getAttribute(${JSON.stringify(n)})`); },
      async click({ timeout = 30000 } = {}) {
        const t0 = Date.now(); let pos = null;
        while (Date.now() - t0 < timeout) {
          pos = await evalRaw(`(()=>{const e=${pick(sel, idx)};if(!e||e.disabled)return null;e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();if(r.width<1||r.height<1)return null;return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
          if (pos) break; await sleep(100);
        }
        if (!pos) throw new Error('click timeout: ' + sel + (idx === null ? '' : `[${idx}]`));
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: pos.x, y: pos.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
      },
      async fill(text) {
        await L.waitFor({ timeout: 5000 });
        await evalRaw(`(()=>{const e=${pick(sel, idx)};e.focus();e.select&&e.select()})()`);
        await send('Input.insertText', { text });
      },
    };
    return L;
  }
  page.mouse = {
    async click(x, y) { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); },
    async move(x, y) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); },
  };
  return page;
}
