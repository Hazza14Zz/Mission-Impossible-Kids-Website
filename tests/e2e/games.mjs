// Plays every digital/physical game through the real UI and checks the recorded attempt through the API.
// usage: node tests/e2e/games.mjs [ar|en] [easy|medium|hard]
import { launch, goto, unlock, URL, PIN } from './lib.mjs';
import fs from 'node:fs';

const lang = process.argv[2] || 'ar', level = process.argv[3] || 'easy';
const { browser, page, errors } = await launch({ lang });
const results = [];
const sleep = (ms) => page.waitForTimeout(ms);
const api = (p) => page.evaluate(async (u) => (await fetch(u)).json(), p);

async function fresh() {
  await goto(page, 'start');
  await page.locator('.lvlcard').nth(['easy', 'medium', 'hard'].indexOf(level)).click();
  await page.locator('.btn.yellow.xl').first().click();
  await sleep(500);
  await page.locator('.modal .btn').first().click();
  await sleep(200);
  return (await page.locator('.agent-chip').first().innerText()).trim();
}
async function open(id) {
  await page.evaluate((i) => (location.hash = '#/mission/' + i), id);
  await sleep(500);
  await page.locator('[data-act="start"]').click();
  await sleep(500);
}
async function resultKind(timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.locator('.resultscr').count()) return (await page.locator('.resultscr').first().getAttribute('class')).includes('win') ? 'win' : 'try';
    await sleep(150);
  }
  return null;
}
async function lastAttempt(agent, mission) {
  const a = await api('/api/agents/' + agent);
  return a.attempts.filter((x) => x.mission_id === mission).pop();
}

// ---- per-game drivers: each returns when its game has been played to the requested outcome
const drivers = {
  async reverse(win) {
    for (let guard = 0; guard < 4; guard++) {
      if (await page.locator('.resultscr').count()) return;
      const path = await page.evaluate(async () => { const { solveMaze } = await import('/games/maze.js'); const g = window.__game; return { p: solveMaze({ ...g.maze }), pos: g.pos }; });
      const moves = []; // convert cell path to key presses (horizontal keys are reversed)
      for (let k = 1; k < path.p.length; k++) {
        const dx = path.p[k][0] - path.p[k - 1][0], dy = path.p[k][1] - path.p[k - 1][1];
        moves.push(dx === 1 ? 'ArrowLeft' : dx === -1 ? 'ArrowRight' : dy === 1 ? 'ArrowDown' : 'ArrowUp');
      }
      if (!win) { await sleep(1500); return 'skip-wait'; }
      for (const m of moves) { await page.keyboard.press(m); await sleep(110); }
      await sleep(600);
    }
  },
  async glitch(win) {
    await page.locator('[data-m="read"]').click();
    for (let n = 0; n < 12; n++) {
      if (await page.locator('.resultscr').count()) return;
      // wait for a fresh question (no feedback classes left from the previous one), then read + click atomically
      const clicked = await page.evaluate(async (w) => {
        const fresh = () => document.querySelector('.ansbtn') && !document.querySelector('.ansbtn.right, .ansbtn.wrong') && !document.querySelector('.gl-fb');
        for (let i = 0; i < 80 && !fresh(); i++) await new Promise((r) => setTimeout(r, 50));
        if (!fresh()) return false;
        const col = getComputedStyle(document.querySelector('.gl-word')).color;
        const btns = [...document.querySelectorAll('.ansbtn')];
        const good = btns.find((b) => getComputedStyle(b).backgroundColor === col) || btns[0];
        (w ? good : btns.find((b) => b !== good)).click();
        return true;
      }, win);
      await sleep(clicked ? 400 : 200);
    }
  },
  async secret(win) {
    const ans = await page.evaluate(() => window.__game.answer);
    const type = async (chars) => { for (const ch of chars) { const k = page.locator(`.key[data-l="${ch}"]`); await (await k.count() ? k.first() : page.locator('.key').first()).click(); } };
    if (win === 'retry') { // two wrong submissions (the game has no fail state by design), then the right one
      const wrong = [...ans].reverse().join('') === ans ? [...ans].map((c, i) => (i ? c : (c === 'ب' ? 'ت' : 'ب'))) : [...ans].reverse();
      for (let r = 0; r < 2; r++) { await type(wrong); await page.locator('#open').click(); await sleep(500); }
    }
    await type([...ans]); await page.locator('#open').click(); await sleep(700);
  },
  async detective(win) {
    for (let n = 0; n < 6; n++) {
      if (await page.locator('.resultscr').count()) return;
      await page.locator('#dimg').waitFor({ timeout: 8000 }).catch(() => {});
      const k = await page.evaluate((w) => { const g = window.__game; const r = g.rounds[g.i]; return r.options.findIndex((o) => !!o.correct === w); }, win);
      await page.locator(`.opt[data-k="${k}"]`).click(); await sleep(200);
      await page.locator('#nextr').click(); await sleep(500);
    }
  },
  async memory(win) {
    for (let n = 0; n < 4; n++) {
      if (await page.locator('.resultscr').count()) return;
      await page.locator('.mem-opts').waitFor({ timeout: 25000 }).catch(() => {});
      if (await page.locator('.resultscr').count()) return;
      const o = await page.evaluate((w) => { const R = window.__game.R; return w ? R.missing : R.options.find((x) => x !== R.missing); }, win);
      await page.locator(`.mem-opts [data-o="${o}"]`).click(); await sleep(1800);
    }
  },
  async robot(win) {
    for (let n = 0; n < 12; n++) {
      if (await page.locator('.resultscr').count()) return;
      const sol = await page.evaluate(() => { const g = window.__game; return g.levels[g.li].solution; });
      const li = await page.evaluate(() => window.__game.li);
      if (!win) { for (let r = 0; r < 7; r++) { await page.locator('.cmd').first().click(); await page.locator('#run').click(); await sleep(2500); await page.locator('#reset').click().catch(() => {}); if (await page.locator('.resultscr').count()) return; } return; }
      await page.locator('#reset').click().catch(() => {});
      for (const c of sol) await page.locator(`.cmd[data-c="${c}"]`).click();
      await page.locator('#run').click();
      for (let w = 0; w < 40; w++) { await sleep(300); if ((await page.evaluate(() => window.__game.li)) !== li || (await page.locator('.resultscr').count())) break; }
    }
  },
  async sound(win) {
    for (let n = 0; n < 6; n++) {
      if (await page.locator('.resultscr').count()) return;
      await page.locator('#made').waitFor({ timeout: 8000 }).catch(() => {});
      await page.locator('#made').click().catch(() => {}); await sleep(1800);
      const o = await page.evaluate((w) => { const g = window.__game; const r = g.rounds[g.i]; return w ? r.target : r.options.find((x) => x !== r.target); }, win);
      await page.locator(`#opts [data-o="${o}"]`).click({ timeout: 8000 }).catch(() => {}); await sleep(1800);
    }
  },
  async physical(win) {
    await page.locator('#startb').click(); await sleep(400);
    if (await page.locator('#op').count()) { for (let k = 0; k < 4; k++) await page.locator('#op').click(); }
    await page.locator(win ? '#pass' : '#fail').click(); await sleep(500);
    await unlock(page); await sleep(500);
    if (!(await page.locator('.resultscr').count())) await page.locator(win ? '#pass' : '#fail').click().catch(() => {});
  },
};
drivers.tower = drivers.physical; drivers.engineer = drivers.physical;

const plan = [['reverse', true], ['glitch', true], ['secret', true], ['detective', true], ['memory', true], ['robot', true], ['sound', true], ['tower', true], ['engineer', true],
  ['glitch', false], ['detective', false], ['secret', 'retry'], ['memory', false], ['robot', false], ['sound', false], ['tower', false], ['engineer', false]];
const only = process.env.MI_ONLY ? process.env.MI_ONLY.split(',') : null;
for (const [id, win] of plan.filter(([i]) => !only || only.includes(i))) {
  const row = { game: id, lang, level, expect: win === false ? 'fail' : 'pass' };
  try {
    const agent = await fresh();
    await open(id);
    if (win === true) { await sleep(1500); await page.screenshot({ path: `QA/screenshots/play_${id}_${lang}_${level}.png` }); }
    await drivers[id](win);
    const kind = await resultKind(win !== false ? 25000 : 30000);
    await sleep(600);
    const att = await lastAttempt(agent, id);
    row.screen = kind; row.recorded = att ? att.status : null; row.verification = att?.verification ?? null; row.ms = att?.duration_ms ?? null;
    row.ok = att && att.status === row.expect && (win === false ? kind === 'try' : kind === 'win');
    if (win === 'retry') { const st = typeof att?.stats === 'string' ? JSON.parse(att.stats) : (att?.stats || {}); row.wrong_tries = st.wrong ?? null; row.ok = row.ok && row.wrong_tries >= 2; }
    await page.screenshot({ path: `QA/screenshots/result_${id}_${win === false ? 'fail' : 'win'}_${lang}_${level}.png` });
  } catch (e) { row.ok = false; row.error = String(e.message).split('\n')[0]; await page.screenshot({ path: `QA/screenshots/ERR_${id}_${win === false ? 'fail' : 'win'}_${lang}_${level}.png` }).catch(() => {}); }
  results.push(row);
  console.log(row.ok ? 'PASS' : 'FAIL', JSON.stringify(row));
}
console.log('browser errors:', errors.length); errors.slice(0, 15).forEach((e) => console.log('  ', e));
fs.mkdirSync('QA/results', { recursive: true });
fs.writeFileSync(`QA/results/games_${lang}_${level}.json`, JSON.stringify({ at: new Date().toISOString(), lang, level, results, browserErrors: errors }, null, 2));
await browser.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
