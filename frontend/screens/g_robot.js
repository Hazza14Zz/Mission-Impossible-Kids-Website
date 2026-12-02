import { T, t } from '/js/i18n.js';
import { art } from '/js/art.js';
import { icon } from '/js/icons.js';
import { sfx } from '/js/audio.js';
import { wait } from '/js/gamekit.js';
import { levelsFor, simulate, hintNext, HEAD, ROBOT_CONFIG } from '/games/robot.js';

const ROT = { N: 0, E: 90, S: 180, W: 270 };
const CMD = { F: { k: 'rb_forward', ic: '▲' }, L: { k: 'rb_left', ic: '↶' }, R: { k: 'rb_right', ic: '↷' } };
export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const levels = levelsFor(level);
  let li = 0, prog = [], sel = -1, running = false, failedRuns = 0, totalFailed = 0, hints = 0, solved = 0, commandsUsed = 0, done = false, hintCmd = null;
  // read-only handle used by the automated browser tests
  window.__game = { levels, get li() { return li; } };
  const L = () => levels[li];

  function draw() {
    const lv = L(), n = lv.size, cell = Math.min(30 / n, 6.4);
    const cells = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const obs = lv.obstacles.some(([ox, oy]) => ox === x && oy === y), goal = lv.goal[0] === x && lv.goal[1] === y;
      cells.push(`<i class="rc ${(x + y) % 2 ? 'alt' : ''} ${obs ? 'obs' : ''}" style="grid-column:${x + 1};grid-row:${y + 1}">${obs ? '▦' : ''}${goal ? `<span class="charge">${icon('bolt')}</span>` : ''}</i>`);
    }
    root.innerHTML = `
    <div class="robotg" style="--cell:${cell}rem">
      <div class="rb-left">
        <div class="rb-top"><span class="chip">${T('rb_level', { n: li + 1, total: levels.length })}</span><span class="chip" id="runs">${T('rb_failed_runs')}: <b>${failedRuns}</b></span></div>
        <div class="rb-board" dir="ltr" style="grid-template-columns:repeat(${n},var(--cell));grid-template-rows:repeat(${n},var(--cell))">${cells.join('')}
          <div class="rbot" id="rbot">${art('robot')}<b class="nose">▲</b></div></div>
        <p class="rb-legend">${T('rb_legend')}</p>
      </div>
      <div class="rb-right">
        <div class="rb-cmds" dir="ltr">${Object.entries(CMD).map(([k, c]) => `<button class="cmd ${hintCmd === k ? 'hinted' : ''}" data-c="${k}"><b>${c.ic}</b><span>${T(c.k)}</span></button>`).join('')}</div>
        <div class="rb-prog" id="prog" dir="ltr"></div>
        <div class="rb-btns"><button class="btn green xl" id="run">▶ ${T('rb_run')}</button><button class="btn ghost-dark" id="reset">↺ ${T('rb_reset')}</button><button class="btn ghost-dark" id="hint">${icon('bulb')} ${T('hint')}</button></div>
        <p class="hint" id="msg"></p>
      </div>
    </div>`;
    placeRobot(lv.start[0], lv.start[1], HEAD.indexOf(lv.facing));
    paintProg();
    root.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => add(b.dataset.c)));
    root.querySelector('#run').onclick = run; root.querySelector('#reset').onclick = reset; root.querySelector('#hint').onclick = hint;
  }
  function placeRobot(x, y, h, bump = false) {
    const el = root.querySelector('#rbot'); if (!el) return;
    el.style.transform = `translate(calc(${x} * var(--cell)), calc(${y} * var(--cell)))`;
    el.querySelector('.nose').style.transform = `rotate(${h * 90}deg)`;
    el.classList.toggle('bump', bump);
  }
  function paintProg() {
    const box = root.querySelector('#prog');
    box.innerHTML = prog.length ? prog.map((c, k) => `<span class="chipcmd ${k === sel ? 'sel' : ''}" data-i="${k}"><button class="cc" data-sel="${k}">${CMD[c].ic}</button><button class="mv" data-mv="${k}:-1" aria-label="earlier">‹</button><button class="mv" data-mv="${k}:1" aria-label="later">›</button><button class="rm" data-rm="${k}" aria-label="remove">×</button></span>`).join('') : `<span class="empty">${t('rb_empty')}</span>`;
    box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { if (running) return; prog.splice(+b.dataset.rm, 1); sel = -1; sfx.click(); paintProg(); }));
    box.querySelectorAll('[data-sel]').forEach((b) => (b.onclick = () => { if (running) return; sel = sel === +b.dataset.sel ? -1 : +b.dataset.sel; sfx.click(); paintProg(); }));
    box.querySelectorAll('[data-mv]').forEach((b) => (b.onclick = () => { if (running) return; const [k, d] = b.dataset.mv.split(':').map(Number); const j = k + d; if (j < 0 || j >= prog.length) return; [prog[k], prog[j]] = [prog[j], prog[k]]; sel = j; sfx.click(); paintProg(); }));
  }
  function add(c) {
    if (running || prog.length >= 24) return; sfx.click(); hintCmd = null;
    if (sel >= 0) { prog.splice(sel + 1, 0, c); sel = sel + 1; } else prog.push(c);
    root.querySelectorAll('.cmd').forEach((b) => b.classList.remove('hinted'));
    paintProg();
  }
  function reset() {
    if (running) return; const lv = L(); placeRobot(lv.start[0], lv.start[1], HEAD.indexOf(lv.facing)); prog = []; sel = -1; paintProg(); setMsg('');
  }
  const setMsg = (m) => { const e = root.querySelector('#msg'); if (e) e.textContent = m; };
  function hint() {
    if (running) return; hints++;
    const h = hintNext(L(), prog);
    if (h.keep < prog.length) { prog = prog.slice(0, h.keep); sel = -1; paintProg(); }
    hintCmd = h.next; root.querySelectorAll('.cmd').forEach((b) => b.classList.toggle('hinted', b.dataset.c === hintCmd)); sfx.good();
    setMsg(h.next ? t('rb_hint_next', { c: t(CMD[h.next].k) }) : '');
  }
  async function run() {
    if (running || !prog.length || done) return; running = true; sel = -1; paintProg();
    const lv = L(), r = simulate(lv, prog);
    commandsUsed += prog.length;
    const cmds = root.querySelectorAll('#prog .chipcmd');
    for (let k = 1; k < r.trace.length; k++) {
      const s = r.trace[k];
      cmds.forEach((c, j) => c.classList.toggle('run', j === k - 1));
      placeRobot(s.x, s.y, s.h, s.bump); s.bump ? sfx.bump() : sfx.step();
      if (!(await wait(ctx, 520))) return;
    }
    cmds.forEach((c) => c.classList.remove('run'));
    if (r.reached) {
      solved++; sfx.win(); setMsg(t('rb_arrived'));
      root.querySelector('.charge')?.classList.add('on');
      if (!(await wait(ctx, 1400))) return;
      if (li + 1 >= levels.length) {
        done = true; const ms = clock.now();
        ctx.finish({ status: 'pass', duration_ms: Math.round(ms), stats: { levelsSolved: solved, commands: commandsUsed, failedRuns: totalFailed, hints, tier: level }, lines: [t('rb_commands') + ': ' + commandsUsed, t('rb_failed_runs') + ': ' + totalFailed] });
        return;
      }
      li++; prog = []; failedRuns = 0; hintCmd = null; running = false; draw();
    } else {
      failedRuns++; totalFailed++; sfx.bad(); setMsg(t(r.bumped ? 'rb_bumped' : 'rb_missed'));
      running = false;
      const lv2 = L(); placeRobot(lv2.start[0], lv2.start[1], HEAD.indexOf(lv2.facing));
      const runs = root.querySelector('#runs b'); if (runs) runs.textContent = failedRuns;
      if (failedRuns >= ROBOT_CONFIG.maxFailedRuns) {
        done = true; const ms = clock.now();
        ctx.finish({ status: 'fail', reason: 'gave_up', duration_ms: Math.round(ms), stats: { levelsSolved: solved, commands: commandsUsed, failedRuns: totalFailed, hints, tier: level }, lines: [t('rb_failed_runs') + ': ' + totalFailed] });
      }
    }
  }
  clock.start(); draw();
  return {};
}
