import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRounds, REVERSE_CONFIG, OPPOSITE, isCorrect, passes } from '../../games/reverse.js';
import { mulberry32 } from '../../games/rng.js';

test('reverse: every answer is the opposite direction (or the same on a green card)', () => {
  for (const level of ['easy', 'medium', 'hard']) for (let seed = 1; seed < 60; seed++) {
    const rs = makeRounds(level, mulberry32(seed));
    assert.equal(rs.length, REVERSE_CONFIG[level].rounds);
    for (const r of rs) {
      assert.equal(r.answer, r.rule === 'same' ? r.dir : OPPOSITE[r.dir]);
      assert.ok(isCorrect(r, r.answer) && !isCorrect(r, r.rule === 'same' ? OPPOSITE[r.dir] : r.dir));
    }
    for (let k = 1; k < rs.length; k++) assert.notEqual(rs[k].dir, rs[k - 1].dir, 'no direction twice in a row');
  }
});
test('reverse: easy shows arrows only and never switches the rule; hard has both rules, starting with "opposite"', () => {
  for (let seed = 1; seed < 60; seed++) {
    assert.ok(makeRounds('easy', mulberry32(seed)).every((r) => r.show === 'arrow' && r.rule === 'opposite'));
    assert.ok(makeRounds('medium', mulberry32(seed)).every((r) => r.rule === 'opposite'));
    const h = makeRounds('hard', mulberry32(seed));
    assert.equal(h[0].rule, 'opposite'); assert.equal(h[1].rule, 'opposite');
  }
  const anySame = Array.from({ length: 40 }, (_, s) => makeRounds('hard', mulberry32(s + 1))).some((h) => h.some((r) => r.rule === 'same'));
  assert.ok(anySame);
});
test('reverse: pass thresholds', () => {
  assert.ok(passes('easy', 6) && !passes('easy', 5));
  assert.ok(passes('hard', 9) && !passes('hard', 8));
});
