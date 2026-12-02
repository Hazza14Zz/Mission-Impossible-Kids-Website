import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomInt } from 'node:crypto';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Minimal .env loader (no dependency). Real environment variables win.
function loadEnv() {
  const files = [path.join(ROOT, '.env')];
  if (process.env.DATA_DIR) files.push(path.join(process.env.DATA_DIR, '.env'));
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}
loadEnv();

export const PORT = Number(process.env.PORT || 4173);
export const HOST = '127.0.0.1'; // loopback only, never exposed on the network
export const EMAIL_MODE = (process.env.EMAIL_MODE || 'mock').toLowerCase() === 'live' ? 'live' : 'mock';
export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
fs.mkdirSync(path.join(DATA_DIR, 'reports'), { recursive: true });

// Volunteer PIN: from .env, otherwise generated once and stored in data/VOLUNTEER_PIN.txt
export function getPin() {
  if (process.env.VOLUNTEER_PIN && /^\d{4,8}$/.test(process.env.VOLUNTEER_PIN)) return process.env.VOLUNTEER_PIN;
  const f = path.join(DATA_DIR, 'VOLUNTEER_PIN.txt');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  const pin = String(randomInt(1000, 10000));
  fs.writeFileSync(f, pin + '\n');
  return pin;
}
export const brevo = () => ({
  key: process.env.BREVO_API_KEY || '',
  senderEmail: process.env.BREVO_SENDER_EMAIL || '',
  senderName: process.env.BREVO_SENDER_NAME || 'Mission Impossible',
});
