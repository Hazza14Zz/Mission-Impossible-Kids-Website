import { T, t } from '/js/i18n.js';
import { art } from '/js/art.js';
import { icon } from '/js/icons.js';
import { sfx } from '/js/audio.js';
import { padNav, fmtTime, lineTime } from '/js/gamekit.js';
import { mazeFor, tryMove, DIRS } from '/games/maze.js';

const tries = {};
export default function mount(root, ctx) {
  const { sc, level, clock } = ctx;
  const idx = (tries[level] = (tries[level] || 0) + 1) - 1;
  let practice = localStorage.getItem('mi.rev.tut') !== '1';
  let maze, pos, walls = 0, moves = 0, done = false, lastMove = 0;

  function build() {
    maze = practice ? mazeFor('tutorial', 0) : mazeFor(level, idx);
    pos = maze.start.slice();
    window.__game = { maze, get pos() { return pos; }, get practice() { return practice; } }; // read-only handle for browser tests
    const cell = Math.min(56 / maze.cols, 25 / maze.rows, 9);   // must fit 1280x720 under the bars
    const cells = [];
    for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
      const c = maze.cells[y][x];
      cells.push(`<i class="mc ${c.N ? 'n' : ''} ${c.E ? 'e' : ''} ${c.S ? 's' : ''} ${c.W ? 'w' : ''}" style="grid-column:${x + 1};grid-row:${y + 1}"></i>`);
    }
    const limit = !practice && maze.timeLimit && !ctx.noTimers ? maze.timeLimit : 0;
    root.innerHTML = `
    <div class="rev" style="--cell:${cell}rem">
      <div class="rev-board-wrap">
        <div class="rev-top">
          ${practice ? `<span class="banner">${T('rev_practice')}</span>` : `<span class="chip">${T('rev_walls')}: <b id="wcount">0</b></span>`}
          ${limit ? `<span class="chip timer" id="timer">${fmtTime(limit * 1000)}</span>` : ''}
          <span class="banner rev-rule">${T('rev_rule')}</span>
          ${practice ? `<button class="btn small ghost-dark" id="skipprac">${T('skip_practice')}</button>` : ''}
        </div>
        <div class="rev-board" dir="ltr" style="grid-template-columns:repeat(${maze.cols},var(--cell));grid-template-rows:repeat(${maze.rows},var(--cell))">
          ${cells.join('')}
          <span class="goal" style="grid-column:${maze.exit[0] + 1};grid-row:${maze.exit[1] + 1}">${icon('flag')}</span>
          <span class="startdot" style="grid-column:1;grid-row:1"></span>
          <div class="agentpiece" id="agentp">${art('agent')}</div>
        </div>
      </div>
      <div class="pad" dir="ltr" aria-label="controls">
        <button class="pbtn up" data-k="up" aria-label="up">▲</button>
        <button class="pbtn left" data-k="left" aria-label="left">◀</button>
        <button class="pbtn right" data-k="right" aria-label="right">▶</button>
        <button class="pbtn down" data-k="down" aria-label="down">▼</button>
      </div>
    </div>`;
    place(false);
    if (limit) {
      const tm = root.querySelector('#timer');
      sc.interval(() => {
        if (done || clock.paused) return;
        const left = limit * 1000 - clock.now();
        tm.textContent = fmtTime(left); tm.classList.toggle('low', left < 10000);
        if (left <= 0) end(false);
      }, 200);
    }
    const sp = root.querySelector('#skipprac'); if (sp) sp.onclick = endPractice;
    root.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(b.dataset.k); }));
  }
  function place(animate = true) {
    const p = root.querySelector('#agentp'); if (!p) return;
    p.style.transform = `translate(calc(${pos[0]} * var(--cell)), calc(${pos[1]} * var(--cell)))`;
  }
  function press(key) {
    if (done || ctx.clock.paused) return;
    const now = performance.now(); if (now - lastMove < 80) return; lastMove = now;
    const r = tryMove(maze, pos, key);
    const p = root.querySelector('#agentp');
    if (r.blocked) {
      if (!practice) { walls++; const w = root.querySelector('#wcount'); if (w) w.textContent = walls; }
      sfx.bump(); p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake');
      return;
    }
    pos = r.pos; moves++; sfx.step(); place();
    if (pos[0] === maze.exit[0] && pos[1] === maze.exit[1]) practice ? endPractice() : end(true);
  }
  function endPractice() {
    localStorage.setItem('mi.rev.tut', '1'); practice = false; sfx.good(); build(); clock.start();
  }
  function end(win) {
    if (done) return; done = true;
    const ms = clock.now();
    ctx.finish({
      status: win ? 'pass' : 'fail', reason: win ? null : 'time_expired', duration_ms: Math.round(ms),
      stats: { walls, moves, level, maze: idx, completed: win },
      lines: [lineTime(ms), t('rev_walls') + ': ' + walls],
    });
  }
  const keymap = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  sc.on(document, 'keydown', (e) => { const k = keymap[e.key]; if (k) { e.preventDefault(); press(k); } });
  padNav(sc, press);
  build();
  if (!practice) clock.start();
  return { destroy() { done = true; } };
}
