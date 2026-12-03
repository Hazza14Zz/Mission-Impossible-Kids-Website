// Injected by the desktop shell into every page of the app (main world), after qwebchannel.js.
// 1) Exposes the narrow native bridge as window.miNative (fullscreen, data folder, version, quit).
// 2) Merges native XInput controllers (pushed from Python) into navigator.getGamepads(), in the standard layout,
//    so games/dual/inputmap.js works unchanged. XInput slots keep their physical index 0-3; any other browser-reported
//    pads (generic DirectInput devices) are appended from index 4. Browser copies of XInput pads are hidden to avoid duplicates.
(() => {
  if (window.__miNativeInit) return;
  window.__miNativeInit = true;
  let native = [];
  window.__miPush = (arr) => { native = Array.isArray(arr) ? arr : []; };
  window.__miNativePads = () => native.length;
  const orig = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
  const isX = (id = '') => /xinput|xbox/i.test(id);
  const clone = (p, index, src) => ({
    id: p.id, index, connected: true, mapping: p.mapping || 'standard', timestamp: performance.now(), __src: src,
    axes: Array.from(p.axes), buttons: Array.from(p.buttons, (b) => ({ pressed: !!b.pressed, value: +b.value || 0, touched: !!b.touched })),
  });
  navigator.getGamepads = function () {
    const out = [null, null, null, null];
    for (const p of native) if (p.index >= 0 && p.index < 4) out[p.index] = clone(p, p.index, 'native');
    let raw = [];
    try { raw = Array.from(orig() || []); } catch { /* ignore */ }
    for (const p of raw) {
      if (!p || !p.connected) continue;
      if (isX(p.id) && native.some((n) => isX(n.id))) continue;          // native adapter already reports this device
      out.push(clone(p, out.length, 'browser'));
    }
    return out;
  };
  if (window.QWebChannel && window.qt && qt.webChannelTransport) {
    new QWebChannel(qt.webChannelTransport, (ch) => {
      window.miNative = ch.objects.native;
      window.dispatchEvent(new Event('mi-native-ready'));
    });
  }
})();
