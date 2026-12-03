// Optional sound effects synthesised with WebAudio (no files, no network). Off when settings.sound is false.
let ctx = null, enabled = true;
export const setSoundEnabled = (v) => { enabled = !!v; };
let vmul = 1; export const setVolume = (v) => { vmul = Math.max(0, Math.min(1, v)); };
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
function tone(freq, dur = 0.12, type = 'sine', vol = 0.12, at = 0, slide = 0) {
  if (!enabled) return;
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + at);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, c.currentTime + at + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * vmul), c.currentTime + at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + dur);
  o.connect(g).connect(c.destination); o.start(c.currentTime + at); o.stop(c.currentTime + at + dur + 0.02);
}
export const sfx = {
  click: () => tone(520, 0.06, 'triangle', 0.08),
  tick: () => tone(880, 0.05, 'square', 0.04),
  good: () => { tone(660, 0.1, 'triangle'); tone(880, 0.14, 'triangle', 0.12, 0.09); },
  bad: () => tone(220, 0.22, 'sawtooth', 0.07, 0, -80),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.12, i * 0.1)),
  lose: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.18, 'sine', 0.1, i * 0.12)),
  bump: () => tone(130, 0.08, 'square', 0.06),
  step: () => tone(300 + Math.random() * 60, 0.05, 'triangle', 0.05),
  go: () => tone(988, 0.3, 'square', 0.08),
  boost: () => tone(500, 0.25, 'sawtooth', 0.05, 0, 700),
  spin: () => tone(300 + Math.random() * 400, 0.03, 'square', 0.03),
  unlock: () => { tone(400, 0.1, 'square', 0.06); tone(800, 0.25, 'triangle', 0.1, 0.1); },
};
