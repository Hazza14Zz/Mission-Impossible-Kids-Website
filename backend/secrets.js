// Credentials store kept OUTSIDE the app and outside git: %LOCALAPPDATA%\MissionImpossible\secrets.json.
// The API key is encrypted with Windows DPAPI (current Windows user only) through PowerShell's SecureString.
// The plain key is never returned by any API, never logged, and only lives in this process's memory.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DATA_DIR } from './config.js';

const FILE = path.join(DATA_DIR, 'secrets.json');
const PS = ['-NoProfile', '-NonInteractive', '-Command'];
const run = (script, input) => {
  const r = spawnSync('powershell.exe', [...PS, script], { input, encoding: 'utf8', windowsHide: true, timeout: 20000 });
  if (r.status !== 0) throw new Error('secure storage unavailable');
  return r.stdout.trim();
};
const protect = (plain) => run('$s=[Console]::In.ReadToEnd().Trim(); ConvertTo-SecureString $s -AsPlainText -Force | ConvertFrom-SecureString', plain);
const unprotect = (hex) => run('$h=[Console]::In.ReadToEnd().Trim(); $s=ConvertTo-SecureString $h; [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))', hex);

let cache = null;
function load() {
  if (cache) return cache;
  cache = { api_key: '', sender_email: '' };
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    cache.sender_email = typeof j.sender_email === 'string' ? j.sender_email : '';
    if (j.api_key_enc) cache.api_key = unprotect(j.api_key_enc);
  } catch { /* none saved, or not decryptable on this Windows account */ }
  return cache;
}
export const getSecrets = () => ({ ...load() });
export function saveSecrets({ api_key, sender_email } = {}) {
  const cur = load();
  let enc = null;
  try { enc = JSON.parse(fs.readFileSync(FILE, 'utf8')).api_key_enc || null; } catch { /* first save */ }
  if (typeof api_key === 'string' && api_key.trim()) {
    if (api_key.length > 400 || /\s/.test(api_key.trim())) throw Object.assign(new Error('Invalid API key format'), { status: 400 });
    enc = protect(api_key.trim()); cur.api_key = api_key.trim();
  }
  if (typeof sender_email === 'string') {
    const e = sender_email.trim();
    if (e && !/^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/.test(e)) throw Object.assign(new Error('Invalid sender e-mail'), { status: 400 });
    cur.sender_email = e;
  }
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify({ api_key_enc: enc, sender_email: cur.sender_email }), { mode: 0o600 });
  return secretStatus();
}
export function clearSecrets() { cache = { api_key: '', sender_email: '' }; fs.rmSync(FILE, { force: true }); return secretStatus(); }
export const secretStatus = () => { const s = load(); return { api_key_saved: !!s.api_key, sender_email: s.sender_email ? s.sender_email.replace(/^(.{2}).*(@.*)$/, '$1***$2') : '' }; };
