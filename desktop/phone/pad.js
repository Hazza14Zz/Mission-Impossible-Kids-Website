// Phone controller: sends a standard-layout gamepad state {a:[LX,LY,RX,RY], b:[17 values]} over a WebSocket.
(() => {
  const q = new URLSearchParams(location.search), key = q.get('k') || '';
  let client = null;
  try { client = localStorage.getItem('mi.pad.id'); } catch { /* private mode */ }
  if (!client) {
    client = Array.from({ length: 20 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    try { localStorage.setItem('mi.pad.id', client); } catch { /* keep for this page */ }
  }
  const axes = [0, 0, 0, 0], buttons = new Array(17).fill(0), $ = (id) => document.getElementById(id);
  let ws = null, retry = null, stopped = false, lastReply = 0;

  const status = (ok, text) => { $('status').textContent = text; $('status').className = ok ? 'on' : 'off'; };
  function send(hb) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ a: axes, b: buttons, hb: hb ? 1 : 0 })); }
  function block(msg) { stopped = true; $('blockmsg').innerHTML = msg; $('block').hidden = false; }
  function connect() {
    clearTimeout(retry);
    if (stopped) return;
    if (ws) { ws.onclose = null; ws.close(); }
    status(false, 'جارٍ الاتصال · Connecting');
    ws = new WebSocket(`ws://${location.host}/ws?k=${encodeURIComponent(key)}&c=${client}`);
    lastReply = Date.now();
    ws.onmessage = (e) => {
      lastReply = Date.now();
      const m = JSON.parse(e.data);
      if (m.t === 'joined') { $('player').textContent = 'P' + m.player; status(true, 'متصل · Connected'); send(true); }
      else if (m.t === 'badkey') block('الرابط قديم. امسح رمز QR من جديد.<br>This link is old. Scan the QR code again.');
      else if (m.t === 'kicked') block('تم فصل الهاتف. امسح رمز QR من جديد.<br>Disconnected. Scan the QR code again.');
      else if (m.t === 'full') status(false, 'كل الأماكن مشغولة · All places taken');
    };
    ws.onclose = () => { status(false, 'انقطع الاتصال · Reconnecting'); retry = setTimeout(connect, 1000); };
  }
  let beat = 0;
  setInterval(() => {
    beat = (beat + 1) % 4;
    send(beat === 0);
    if (ws && ws.readyState === 1 && Date.now() - lastReply > 4000) connect();   // silently dead link (Wi-Fi changed)
  }, 250);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) connect(); else { release(); send(); } });
  addEventListener('online', connect);

  // ---- inputs. A tap is held at least 90 ms so the game's frame loop can never miss it.
  const since = [], timers = [];
  function set(i, v) {
    clearTimeout(timers[i]);
    if (v) { if (!buttons[i]) { since[i] = performance.now(); navigator.vibrate && navigator.vibrate(12); } buttons[i] = 1; send(); return; }
    const wait = 90 - (performance.now() - (since[i] || 0));
    const off = () => { buttons[i] = 0; send(); };
    if (wait > 0) timers[i] = setTimeout(off, wait); else off();
  }
  const resets = [];
  function release() { resets.forEach((f) => f()); axes.fill(0); buttons.fill(0); }

  function track(el, start, move, end) {
    let id = null;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch { /* synthetic */ } start(e); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    const up = (e) => { if (e && e.pointerId !== id) return; if (id === null) return; id = null; end(); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => el.addEventListener(n, up));
    resets.push(() => { id = null; end(); });
  }
  document.querySelectorAll('button[data-b]').forEach((b) => {
    const i = +b.dataset.b;
    track(b, () => { b.classList.add('on'); set(i, true); }, () => {}, () => { if (b.classList.contains('on')) { b.classList.remove('on'); set(i, false); } });
  });
  // D-pad: one surface, so a thumb can slide between directions (diagonals press two)
  const dpad = $('dpad'), arms = [...dpad.querySelectorAll('[data-d]')];
  const held = new Set();
  function steer(want) {
    arms.forEach((a) => { const i = +a.dataset.d, on = want.has(i); a.classList.toggle('on', on); if (on !== held.has(i)) { on ? held.add(i) : held.delete(i); set(i, on); } });
  }
  function dir(e) {
    const r = dpad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    const want = new Set();
    if (Math.hypot(x, y) > 0.18) {
      const deg = Math.atan2(y, x) * 180 / Math.PI;           // 0 = right, 90 = down
      if (Math.abs(deg) < 67.5) want.add(15);
      if (Math.abs(deg) > 112.5) want.add(14);
      if (deg > 22.5 && deg < 157.5) want.add(13);
      if (deg < -22.5 && deg > -157.5) want.add(12);
    }
    steer(want);
  }
  track(dpad, dir, dir, () => steer(new Set()));
  document.querySelectorAll('.stick').forEach((s) => {
    const base = +s.dataset.s, knob = s.querySelector('i');
    const move = (e) => {
      const r = s.getBoundingClientRect(), rad = r.width / 2;
      let x = (e.clientX - r.left - rad) / (rad * 0.75), y = (e.clientY - r.top - rad) / (rad * 0.75);
      const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      axes[base] = +x.toFixed(3); axes[base + 1] = +y.toFixed(3);
      knob.style.transform = `translate(${x * 45}%, ${y * 45}%)`; send();
    };
    track(s, (e) => { s.classList.add('on'); move(e); }, move, () => { s.classList.remove('on'); axes[base] = axes[base + 1] = 0; knob.style.transform = ''; send(); });
  });
  $('full').addEventListener('click', () => {
    const d = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen(); else d.requestFullscreen && d.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  });
  ['contextmenu', 'gesturestart', 'dblclick'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));
  connect();
})();
