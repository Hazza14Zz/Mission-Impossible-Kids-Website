// Static integrity checks for the browser code: every import resolves to a real export, and every i18n key exists in both languages.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && files.push(p); } })(path.join(ROOT, 'frontend'));

const toFile = (from, spec) => {
  if (spec.startsWith('/js/') || spec.startsWith('/screens/')) return path.join(ROOT, 'frontend', spec);
  if (spec.startsWith('/games/')) return path.join(ROOT, spec.slice(1));
  if (spec.startsWith('.')) return path.join(path.dirname(from), spec);
  return null;
};
const exportsOf = (f) => {
  const s = fs.readFileSync(f, 'utf8'), e = new Set();
  for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class)\s+([\w$]+)/g)) e.add(m[1]);
  for (const m of s.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(',').forEach((x) => e.add(x.trim().split(/\s+as\s+/).pop()));
  if (/export\s+default/.test(s)) e.add('default');
  return e;
};

test('every static import resolves to an existing file and export', () => {
  const problems = [];
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*'([^']+)'/g)) {
      const file = toFile(f, m[3]); if (!file) continue;
      if (!fs.existsSync(file)) { problems.push(`${path.relative(ROOT, f)}: missing file ${m[3]}`); continue; }
      const ex = exportsOf(file);
      if (m[2]) for (const n of m[2].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!ex.has(n)) problems.push(`${path.relative(ROOT, f)}: ${n} not exported by ${m[3]}`);
      if (m[1] && !ex.has('default')) problems.push(`${path.relative(ROOT, f)}: ${m[3]} has no default export`);
    }
  }
  assert.deepEqual(problems, []);
});

test('every i18n key used by the UI exists in Arabic and English', async () => {
  const { STRINGS } = await import(pathToFileURL(path.join(ROOT, 'frontend/js/strings.js')).href);
  const used = new Set();
  for (const f of files) {
    if (f.endsWith('strings.js')) continue;
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/\b[TtA]\(\s*'([a-z0-9_]+)'/g)) used.add(m[1]);
    for (const m of s.matchAll(/data-i18n(?:-[a-z]+)?="([a-z0-9_]+)"/g)) used.add(m[1]);
    for (const m of s.matchAll(/label:\s*'([a-z0-9_]+)'/g)) if (STRINGS[m[1]] || /^[a-z]+_/.test(m[1])) used.add(m[1]);
  }
  // dynamic keys such as t('diff_' + level): check the prefix has at least the expected members
  const prefixes = { diff_: ['easy', 'medium', 'hard'], ages_: ['easy', 'medium', 'hard'], st_: ['pass', 'fail', 'skipped', 'cancelled', 'interrupted'], es_: ['queued', 'sending', 'accepted', 'delivered', 'failed', 'awaiting_internet', 'daily_limit', 'uncertain', 'cancelled'],
    ver_: ['auto', 'volunteer', 'cancelled', 'skipped', 'technical'], reason_: ['tower_collapsed', 'bridge_load', 'time_expired', 'wrong_answer', 'gave_up', 'technical', 'other'],
    m_: ['reverse', 'glitch', 'secret', 'detective', 'memory', 'robot', 'tower', 'dual', 'engineer', 'sound'].flatMap((i) => [`${i}_tag`, `${i}_s1`, `${i}_s2`, `${i}_s3`]) };
  for (const [p, rest] of Object.entries(prefixes)) { used.delete(p); for (const r of rest) used.add(p + r); }
  used.delete('placeholder'); used.delete('sec'); used.delete('key'); used.delete('title');
  const missing = [...used].filter((k) => !STRINGS[k] || !STRINGS[k].ar || !STRINGS[k].en);
  assert.deepEqual(missing, []);
  for (const [k, v] of Object.entries(STRINGS)) {
    const ph = (x) => (x.match(/\{\w+\}/g) || []).sort().join();
    assert.equal(ph(v.ar), ph(v.en), `placeholders differ in ${k}`);
  }
});
