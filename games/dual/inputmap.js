// Maps raw devices to the two independent axes. This is the ONLY place that decides who controls what:
//   Player 1 (controller 1, or W/S)         -> fwd  (vertical only)
//   Player 2 (controller 2, or Left/Right)  -> lat  (horizontal only)
// Nothing from controller 1's horizontal stick or controller 2's vertical stick ever reaches the game.
// Standard Gamepad mapping: axes[0]=LX axes[1]=LY, buttons 12/13 = dpad up/down, 14/15 = dpad left/right,
// 6/7 = left/right trigger (L2/R2). Unknown pads fall back to axes[0]/axes[1] and are never assumed by model.

export const DEFAULT_CAL = { deadzone: 0.2 };

// Per-axis dead zone with rescale so output ramps from 0 at the edge of the zone (no jump, no drift).
export function applyDeadzone(v, dz) {
  const a = Math.abs(v);
  if (!Number.isFinite(v) || a <= dz) return 0;
  return Math.sign(v) * Math.min(1, (a - dz) / (1 - dz));
}
const btn = (p, i) => (p && p.buttons && p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5) ? 1 : 0);
const trig = (p, i) => (p && p.buttons && p.buttons[i] ? p.buttons[i].value || 0 : 0);
const strongest = (...vals) => vals.reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0);

// Raw stick value from a pad (stick up = negative y on the Gamepad API).
export function padVertical(pad, cal) {
  if (!pad) return 0;
  const stick = -applyDeadzone(pad.axes ? pad.axes[1] : 0, cal.deadzone);
  const dpad = btn(pad, 12) - btn(pad, 13);
  const trigger = trig(pad, 7) - trig(pad, 6); // R2 = go, L2 = back
  return strongest(stick, dpad, trigger);
}
export function padHorizontal(pad, cal) {
  if (!pad) return 0;
  const stick = applyDeadzone(pad.axes ? pad.axes[0] : 0, cal.deadzone);
  const dpad = btn(pad, 15) - btn(pad, 14);
  return strongest(stick, dpad);
}
// kb: { w, s, left, right } booleans.
export function mapInputs({ pad1 = null, pad2 = null, kb = {}, cal = DEFAULT_CAL, useKeyboard = true }) {
  const kfwd = useKeyboard ? (kb.w ? 1 : 0) - (kb.s ? 1 : 0) : 0;
  const klat = useKeyboard ? (kb.right ? 1 : 0) - (kb.left ? 1 : 0) : 0;
  const fwd = strongest(padVertical(pad1, cal), kfwd);
  const lat = strongest(padHorizontal(pad2, cal), klat);
  return { fwd: Math.max(-1, Math.min(1, fwd)), lat: Math.max(-1, Math.min(1, lat)) };
}
// Which pad index pressed a button since the previous snapshot? (used by "press a button to confirm")
export function newlyPressed(prev, now) {
  const found = [];
  for (let i = 0; i < now.length; i++) {
    const p = now[i];
    if (!p) continue;
    const before = prev[i];
    const was = before ? before.buttons.some((b) => b.pressed || b.value > 0.5) : false;
    const is = p.buttons.some((b) => b.pressed || b.value > 0.5);
    if (is && !was) found.push(i);
  }
  return found;
}
// Snapshot raw Gamepad objects into plain data (the live objects mutate in Chromium).
export function snapshotPads(list) {
  return Array.from(list || []).map((p) => p && p.connected !== false
    ? { index: p.index, id: p.id, axes: Array.from(p.axes), buttons: Array.from(p.buttons, (b) => ({ pressed: !!b.pressed, value: b.value })) }
    : null);
}
