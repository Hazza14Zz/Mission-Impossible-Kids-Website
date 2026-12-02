// Dual Control acceptance test through the REAL native-pad path of the desktop app:
//   window.__miPush([...]) (what the Python XInput adapter pushes) -> navigator.getGamepads polyfill -> inputmap -> game.
// usage: MI_CDP_PORT=9333 node tests/e2e/dual_desktop.mjs [ar|en] [easy|medium|hard]
import { launch, goto, unlock } from './lib.mjs';
import fs from 'node:fs';

const lang = process.argv[2] || 'ar', level = process.argv[3] || 'easy';
const { page, errors } = await launch({ lang });
const sleep = (ms) => page.waitForTimeout(ms);
const rows = []; const check = (name, ok, extra = {}) => { rows.push({ name, ok: !!ok, ...extra }); console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(extra)); };
const api = (p) => page.evaluate(async (u) => (await fetch(u)).json(), p);

const ID = 'Xbox Controller (XInput STANDARD GAMEPAD) [native]';
const pad = (index, ax = [0, 0], btn = -1) => ({ index, connected: true, id: ID, mapping: 'standard', axes: [ax[0], ax[1], 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === btn, value: i === btn ? 1 : 0 })) });
const push = (arr) => page.evaluate((a) => window.__miPush(a), arr);

async function newAgent() {
  await goto(page, 'start');
  await page.locator('.lvlcard').nth(['easy', 'medium', 'hard'].indexOf(level)).click();
  await page.locator('.btn.yellow.xl').first().click(); await sleep(500);
  const id = (await page.locator('.modal .idbadge').innerText()).trim();
  await page.locator('.modal .btn').first().click(); await sleep(200);
  return id;
}
async function toDualSetup(a1, assign = true, partnerId = null) {
  await page.evaluate((c) => localStorage.setItem('mi.ctrl', JSON.stringify(c)), assign ? { p1: { index: 0, id: ID }, p2: { index: 1, id: ID }, deadzone: 0.2 } : { p1: null, p2: null, deadzone: 0.2 });
  await page.evaluate(() => { localStorage.removeItem('mi.team'); location.hash = '#/team/dual'; location.reload(); }); await sleep(1500); await push([pad(0), pad(1)]);
  if (partnerId) { await page.locator('#pid').fill(partnerId.replace('AGENT-', '')); await page.locator('#join').click(); }
  else { await page.locator('#volj').click(); await sleep(300); await unlock(page); }
  await sleep(600);
  await page.locator('#go').click(); await sleep(600);
  await page.locator('[data-act="start"]').click(); await page.locator('#dgo').waitFor({ timeout: 10000 }); await sleep(500);
}
const phase = () => page.evaluate(() => window.__dual?.phase);
async function waitPhase(p, ms = 20000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await phase()) === p) return true; await sleep(100); } return false; }

// in-page autopilot: same planner as tests (games/dual/bot.js) but closed-loop on the live game state, feeding native pad axes
const AUTOPILOT = `async (cfg) => {
  const { cloneState, step, DT } = await import('/games/dual/logic.js');
  const FWD = [1, 1, 1, 0, -1], LAT = [-1, 0, 1];
  const ID = cfg.id, mk = (i, ax) => ({ index: i, connected: true, id: ID, mapping: 'standard', axes: [ax[0], ax[1], 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) });
  const course = window.__dual.course;
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const t0 = performance.now();
  while (performance.now() - t0 < cfg.maxMs) {
    const s = window.__dual.state;
    if (window.__dual.phase === 'done' || s.status !== 'running' && window.__dual.phase !== 'running') break;
    if (window.__dual.phase === 'running' && s.status === 'running') {
      let best = [1, 0], bestScore = -Infinity;
      for (let k = 0; k < 45; k++) {
        const seq = []; for (let i = 0; i < 5; i++) seq.push(k === 0 ? [1, 0] : [FWD[Math.floor(rnd() * 5)], LAT[Math.floor(rnd() * 3)]]);
        const c = cloneState(s); let alive = true;
        for (const [f, l] of seq) { for (let i = 0; i < 36 && alive; i++) { step(c, course, { fwd: f, lat: l }, 1 / 120); if (c.status !== 'running') alive = false; } if (!alive) break; }
        let score = c.maxY; if (c.status === 'lost') score = -1e6 + c.t; if (c.status === 'won') score = 1e6 - c.t;
        if (score > bestScore) { bestScore = score; best = seq[0]; }
      }
      window.__miPush([mk(0, [0, -best[0]]), mk(1, [best[1], 0])]);
    } else window.__miPush([mk(0, [0, 0]), mk(1, [0, 0])]);
    await new Promise((r) => setTimeout(r, 70));
  }
  window.__miPush([mk(0, [0, 0]), mk(1, [0, 0])]);
  return { status: window.__dual.state.status, cause: window.__dual.state.cause, t: window.__dual.state.t };
}`;

// ---------- 1. win with two native controllers (autopilot) + shared team result
const partner1 = await newAgent();                // a real second agent (the "partner")
const a1 = await newAgent();
await push([pad(0), pad(1)]);
await toDualSetup(a1, true, partner1);
check('setup screen shows both controllers assigned', (await page.locator('.devcard').count()) === 2 && !(await page.locator('.warn').count()));
await page.locator('#dgo').click();
check('countdown then running', await waitPhase('running', 8000));
const t0 = Date.now();
const res = await page.evaluate(`(${AUTOPILOT})(${JSON.stringify({ id: ID, maxMs: 90000 })})`);
const fps = await page.evaluate(() => window.__dual.fps);
check(`autopilot over native pads finished the ${level} course`, res.status === 'won', { ...res, fps, realSeconds: Math.round((Date.now() - t0) / 1000) });
await sleep(2500);
const kind = (await page.locator('.resultscr').count()) ? (await page.locator('.resultscr').first().getAttribute('class')) : 'none';
check('success screen shown', /win/.test(kind), { kind });
const A1 = await api('/api/agents/' + a1);
const dualAtt = A1.attempts.filter((x) => x.mission_id === 'dual');
check('attempt recorded as pass, team-linked', dualAtt.length === 1 && dualAtt[0].status === 'pass' && !!dualAtt[0].team_id, { n: dualAtt.length, status: dualAtt[0]?.status, team: !!dualAtt[0]?.team_id });
const teamId = dualAtt[0]?.team_id;
const P1 = await api('/api/agents/' + partner1);
const pAtt = P1.attempts.filter((x) => x.mission_id === 'dual');
check('partner agent sees the SAME shared team attempt', pAtt.length === 1 && pAtt[0].id === dualAtt[0].id && pAtt[0].team_id === teamId, { partner: partner1, same: pAtt[0]?.id === dualAtt[0].id });
const stTok = await page.evaluate(() => sessionStorage.getItem('mi.token'));
const st = await page.evaluate(async (tk) => (await fetch('/api/admin/stats', { headers: { 'x-token': tk } })).json(), stTok);
check('team result is counted once in event statistics', st.teamAttempts >= 1 && st.dual.attempts >= 1, { teamAttempts: st.teamAttempts, dual: st.dual });
await page.screenshot({ path: `QA/screenshots/desktop_dual_win_${lang}_${level}.png` });

// ---------- 2. fail path + immediate retry (hold forward, no steering -> crash)
const a2 = await newAgent(); await push([pad(0), pad(1)]); await toDualSetup(a2);
await page.locator('#dgo').click(); await waitPhase('running', 8000);
await push([pad(0, [0, -1]), pad(1, [0, 0])]);                       // P1 full forward, P2 does nothing
let lost = false; for (let i = 0; i < 400 && !lost; i++) { await sleep(100); lost = (await page.evaluate(() => window.__dual.state.status)) === 'lost'; }
check('driving straight without steering loses (cooperation required)', lost, { cause: await page.evaluate(() => window.__dual.state.cause) });
await sleep(4000); await page.screenshot({ path: `QA/screenshots/desktop_dual_fail_${lang}_${level}.png` });
const tryKind = (await page.locator('.resultscr').count()) ? await page.locator('.resultscr').first().getAttribute('class') : 'none';
check('funny failure screen shown (not a dead end)', /try/.test(tryKind), { tryKind });
check('immediate retry button present', (await page.locator('[data-r="retry"]').count()) === 1);
await push([pad(0), pad(1)]);

// ---------- 3. disconnect pauses, reconnect needs a button press + neutral, then resumes
const a3 = await newAgent(); await push([pad(0), pad(1)]); await toDualSetup(a3);
await page.locator('#dgo').click(); await waitPhase('running', 8000); await sleep(800);
const y1 = await page.evaluate(() => window.__dual.state.y);
await push([pad(0, [0, -1])]);                                       // controller 2 unplugged
check('disconnect pauses the game (never a failure)', await waitPhase('disconnected', 4000));
const yPaused = await page.evaluate(() => window.__dual.state.y); await sleep(1500);
const yLater = await page.evaluate(() => window.__dual.state.y);
check('vehicle does not move while paused', Math.abs(yLater - yPaused) < 1e-6, { yPaused, yLater });
check('state is still "running" in the simulation (not lost)', (await page.evaluate(() => window.__dual.state.status)) === 'running');
await push([pad(0), pad(1)]); await sleep(400);
check('reconnected pads alone do not resume (button press required)', (await phase()) === 'disconnected');
await push([pad(0, [0, 0], 0), pad(1, [0, 0], 0)]); await sleep(200); await push([pad(0), pad(1)]);
check('after button press + neutral sticks the game resumes via countdown', await waitPhase('running', 8000));
const yR = await page.evaluate(() => window.__dual.state.y);
check('progress preserved across the pause', yR >= yPaused - 1e-6, { yPaused, yR });

// ---------- 4. axis separation: P1 horizontal and P2 vertical must do nothing
await push([pad(0, [1, 0]), pad(1, [0, -1])]); await sleep(300);
const inp = await page.evaluate(() => window.__dual.input);
check('P1 horizontal stick and P2 vertical stick are ignored', inp.fwd === 0 && inp.lat === 0, inp);
await push([pad(0, [0, -1]), pad(1, [1, 0])]); await sleep(300);
const inp2 = await page.evaluate(() => window.__dual.input);
check('P1 vertical drives speed, P2 horizontal drives steering', inp2.fwd > 0.9 && inp2.lat > 0.9, inp2);
await push([pad(0, [0, -0.1]), pad(1, [0.12, 0])]); await sleep(200);
const inp3 = await page.evaluate(() => window.__dual.input);
check('stick drift inside the dead zone is ignored', inp3.fwd === 0 && inp3.lat === 0, inp3);

console.log('browser errors:', errors.length); errors.slice(0, 8).forEach((e) => console.log('  ', e));
fs.mkdirSync('QA/results', { recursive: true });
fs.writeFileSync(`QA/results/dual_desktop_${lang}_${level}.json`, JSON.stringify({ at: new Date().toISOString(), lang, level, rows, browserErrors: errors }, null, 2));
process.exit(rows.every((r) => r.ok) && !errors.length ? 0 : 1);
