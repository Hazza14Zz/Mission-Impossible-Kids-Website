import test from 'node:test';
import assert from 'node:assert/strict';
import { MAZE_CONFIG, mazeFor, solveMaze, tryMove, REVERSE_MAP } from '../../games/maze.js';
import { INKS, makeQuestions, isCorrect, inkHex, GLITCH_CONFIG, passes } from '../../games/glitch.js';
import { PUZZLES, encode, decode, ALPHA, hintFor } from '../../games/secret.js';
import { LEVELS, simulate, bfsSolve, hintNext, levelsFor } from '../../games/robot.js';
import { makeRound, MEMORY_CONFIG } from '../../games/memory.js';
import { DETECTIVE_ITEMS, makeDetectiveRounds, DETECTIVE_CONFIG, inHotspot } from '../../games/detective.js';
import { makeSoundRounds, SOUND_CONFIG } from '../../games/sound.js';
import { STEP, segmentAtPointer, finalRotation, eligible, chooseMission } from '../../games/wheel.js';
import { MISSIONS } from '../../games/missions.js';
import { mulberry32 } from '../../games/rng.js';
import fs from 'node:fs';

test('every maze has a valid solution that ends at the exit', () => {
  for (const level of Object.keys(MAZE_CONFIG)) {
    for (let i = 0; i < MAZE_CONFIG[level].seeds.length; i++) {
      const m = mazeFor(level, i);
      const path = solveMaze(m);
      assert.ok(path, `${level}#${i} unsolvable`);
      assert.deepEqual(path[0], m.start);
      assert.deepEqual(path[path.length - 1], m.exit);
    }
  }
});
test('maze controls: horizontal reversed, vertical normal, walls block', () => {
  assert.equal(REVERSE_MAP.left, 'E'); assert.equal(REVERSE_MAP.right, 'W');
  assert.equal(REVERSE_MAP.up, 'N'); assert.equal(REVERSE_MAP.down, 'S');
  const open = { cols: 3, rows: 3, cells: Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => ({ N: false, E: false, S: false, W: false }))) };
  assert.deepEqual(tryMove(open, [1, 1], 'left').pos, [2, 1]);   // LEFT moves RIGHT
  assert.deepEqual(tryMove(open, [1, 1], 'right').pos, [0, 1]);  // RIGHT moves LEFT
  assert.deepEqual(tryMove(open, [1, 1], 'up').pos, [1, 0]);
  assert.deepEqual(tryMove(open, [1, 1], 'down').pos, [1, 2]);
  open.cells[1][1].E = true;
  const r = tryMove(open, [1, 1], 'left');
  assert.ok(r.blocked); assert.deepEqual(r.pos, [1, 1]);
});
test('brain glitch: every question answer equals the actual ink colour and differs from the word', () => {
  for (const level of Object.keys(GLITCH_CONFIG)) {
    for (let n = 0; n < 50; n++) {
      const qs = makeQuestions(level, mulberry32(n));
      assert.equal(qs.length, GLITCH_CONFIG[level].questions);
      for (const q of qs) {
        assert.notEqual(q.word, q.ink);
        assert.ok(q.options.includes(q.answer));
        assert.equal(new Set(q.options.map(inkHex)).size, q.options.length);
        assert.ok(isCorrect(q, q.ink));
        assert.ok(!isCorrect(q, q.word));
        assert.equal(inkHex(q.answer), INKS[q.ink].hex);
      }
    }
  }
  assert.ok(passes('easy', 2) && !passes('easy', 1) && passes('medium', 4) && !passes('medium', 3) && passes('hard', 6) && !passes('hard', 5));
  assert.equal(new Set(Object.values(INKS).map((i) => i.shape)).size, 4);
});
test('secret agent: every puzzle encodes and decodes to its answer in reading order', () => {
  for (const [level, list] of Object.entries(PUZZLES)) for (const p of list) {
    const clues = encode(p);
    assert.equal(clues.length, p.answer.length, p.id);
    assert.equal(decode(p, clues), p.answer, `${level} ${p.id}`);
    for (const ch of p.answer) assert.ok(ALPHA[p.lang].includes(ch), `${p.id} letter ${ch}`);
    if (p.key) for (const ch of p.answer) assert.ok(p.key[ch], `${p.id} key has ${ch}`);
    assert.equal(hintFor(p, []).letter, p.answer[0]);
  }
  const ar = PUZZLES.easy.find((p) => p.id === 'AR-S1');
  assert.equal(ar.answer, 'نجم');
  assert.equal(ar.answer[0], 'ن');           // first letter READ is ن (rightmost on screen)
  const mustHave = ['بطل', 'نجم', 'سلام', 'HERO', 'STAR', 'DREAM'];
  const all = Object.values(PUZZLES).flat().map((p) => p.answer);
  for (const w of mustHave) assert.ok(all.includes(w), w);
});
test('every robot level is solvable and every official solution works', () => {
  for (const l of LEVELS) {
    assert.ok(l.solution && l.solution.length, l.id);
    const r = simulate(l, l.solution);
    assert.ok(r.reached && !r.bumped, `${l.id} official solution fails`);
    const shortest = bfsSolve(l);
    assert.ok(shortest && shortest.length <= l.solution.length, `${l.id} bfs`);
  }
  for (const t of ['easy', 'medium', 'hard']) assert.equal(levelsFor(t).length, 2);
});
test('robot turning, obstacles and borders', () => {
  const lv = { size: 3, start: [1, 1], facing: 'N', goal: [2, 2], obstacles: [[1, 0]] };
  assert.equal(simulate(lv, ['R']).trace.at(-1).h, 1);       // N -> E
  assert.equal(simulate(lv, ['L']).trace.at(-1).h, 3);       // N -> W
  assert.equal(simulate(lv, ['R', 'R']).trace.at(-1).h, 2);  // facing S
  const bump = simulate(lv, ['F']);
  assert.ok(bump.bumped && bump.trace.at(-1).y === 1);       // obstacle cannot be crossed
  assert.ok(simulate(lv, ['L', 'F', 'F']).bumped);           // border
  assert.ok(simulate(lv, ['R', 'F', 'R', 'F']).reached);     // (1,1)->(2,1)->(2,2)
  const h = hintNext(LEVELS[0], ['F', 'L']);
  assert.equal(h.keep, 1);
});
test('memory: missing object is always an answer option and never still visible', () => {
  for (const level of Object.keys(MEMORY_CONFIG)) for (let n = 0; n < 200; n++) {
    const r = makeRound(level, mulberry32(n));
    assert.equal(r.shown.length, MEMORY_CONFIG[level].objects);
    assert.ok(r.options.includes(r.missing));
    assert.ok(!r.remaining.includes(r.missing));
    assert.equal(r.remaining.length, r.shown.length - 1);
    assert.equal(r.options.length, 4);
    assert.equal(new Set(r.options).size, 4);
    assert.equal(r.options.filter((o) => r.remaining.includes(o)).length, 0);
  }
  assert.deepEqual([4, 6, 8], ['easy', 'medium', 'hard'].map((l) => MEMORY_CONFIG[l].objects));
  assert.deepEqual([10, 7, 5], ['easy', 'medium', 'hard'].map((l) => MEMORY_CONFIG[l].seconds));
});
test('ai detective: images exist, exactly one correct option, hotspot inside image', () => {
  assert.equal(DETECTIVE_ITEMS.length, 6);
  for (const it of DETECTIVE_ITEMS) {
    assert.ok(fs.existsSync(new URL('../../assets/images/detective/' + it.file, import.meta.url)), it.file);
    assert.ok(inHotspot(it, it.hotspot[0], it.hotspot[1]));
    assert.ok(!inHotspot(it, 99, 1) || it.id === 'x');
  }
  for (const level of Object.keys(DETECTIVE_CONFIG)) for (let n = 0; n < 40; n++) {
    const rounds = makeDetectiveRounds(level, mulberry32(n));
    assert.equal(new Set(rounds.map((r) => r.id)).size, rounds.length);
    for (const r of rounds) {
      assert.equal(r.options.filter((o) => o.correct).length, 1);
      const item = DETECTIVE_ITEMS.find((i) => i.id === r.id);
      assert.equal(r.options.find((o) => o.correct).en, item.answer.en);
    }
  }
});
test('sound detective: target always among four distinct options, no immediate repeats', () => {
  for (const level of Object.keys(SOUND_CONFIG)) for (let n = 0; n < 100; n++) {
    const rounds = makeSoundRounds(level, mulberry32(n));
    assert.equal(rounds.length, SOUND_CONFIG[level].rounds);
    rounds.forEach((r, i) => {
      assert.ok(r.options.includes(r.target));
      assert.equal(new Set(r.options).size, 4);
      if (i) assert.notEqual(r.target, rounds[i - 1].target);
    });
  }
});
test('wheel: pointer alignment for every segment and rotation jitter', () => {
  assert.equal(MISSIONS.length, 7);
  for (let idx = 0; idx < MISSIONS.length; idx++) for (const j of [0, 0.25, 0.5, 0.75, 1]) for (const cur of [0, 123.4, 999]) {
    const r = finalRotation(cur, idx, 5, j);
    assert.equal(segmentAtPointer(r), idx, `seg ${idx} jitter ${j} from ${cur}`);
    assert.ok(r >= cur + 5 * 360 - 0.01);
  }
  assert.equal(STEP, 360 / 7);
});
test('wheel: eligibility honours disabled, completed and team rules', () => {
  const ids = (o) => eligible(o).map((m) => m.id);
  assert.ok(!ids({}).includes('dual'));                                   // no teammate
  assert.ok(ids({ teammate: true }).includes('dual'));
  assert.ok(ids({ volunteerJoin: true }).includes('dual'));
  assert.ok(!ids({ disabled: ['robot'] }).includes('robot'));
  assert.ok(!ids({ completed: ['memory'] }).includes('memory'));
  assert.ok(ids({ completed: ['memory'], skipCompleted: false }).includes('memory'));
  for (let n = 0; n < 500; n++) {
    const m = chooseMission({ disabled: ['robot', 'tower'], completed: ['glitch'] }, mulberry32(n));
    assert.ok(!['robot', 'tower', 'glitch', 'dual'].includes(m.id));
  }
  const all = MISSIONS.map((m) => m.id);
  assert.equal(chooseMission({ disabled: all }), null);
  assert.ok(chooseMission({ completed: all.filter((i) => i !== 'dual') }));   // all done -> repeats allowed
  const seen = new Set();
  for (let n = 0; n < 2000; n++) seen.add(chooseMission({ teammate: true }, mulberry32(n)).id);
  assert.equal(seen.size, MISSIONS.length);
});
