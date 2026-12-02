// Offline PDF generation with a local Chromium (via playwright-core). No network needed.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ROOT, DATA_DIR } from './config.js';

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const pw = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  const cands = [];
  if (fs.existsSync(pw)) {
    for (const d of fs.readdirSync(pw).filter((x) => /^chromium-\d+$/.test(x)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))) {
      cands.push(path.join(pw, d, 'chrome-win64', 'chrome.exe'));
    }
  }
  cands.push('C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe');
  return cands.find((c) => fs.existsSync(c));
}
export const chromePath = () => (process.env.MI_PDF_SERVICE ? 'qt-webengine' : findChrome());

let browserP = null;
async function browser() {
  if (!browserP) {
    const exe = findChrome();
    if (!exe) throw new Error('No Chromium/Chrome/Edge found for PDF generation');
    const { chromium } = await import('playwright-core');
    browserP = chromium.launch({ executablePath: exe, headless: true, args: ['--allow-file-access-from-files'] });
    browserP.catch(() => { browserP = null; });
  }
  return browserP;
}
export async function closePdf() { if (browserP) { const b = await browserP.catch(() => null); browserP = null; await b?.close(); } }

export const BASE = pathToFileURL(ROOT).href.replace(/\/$/, ''); // file:///C:/.../Mission_Impossible_Website

export async function htmlToPdf(html, outFile) {
  const tmp = path.join(os.tmpdir(), `mi_report_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  if (process.env.MI_PDF_SERVICE) {          // desktop app: the Qt WebEngine host renders the PDF (no external browser needed)
    try {
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      const r = await fetch(process.env.MI_PDF_SERVICE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ html_file: tmp, out_file: outFile }), signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error('pdf service failed: ' + r.status);
      const buf = fs.readFileSync(outFile);
      return { file: outFile, sha256: createHash('sha256').update(buf).digest('hex'), bytes: buf.length };
    } finally { fs.rmSync(tmp, { force: true }); }
  }
  const b = await browser();
  const ctx = await b.newContext();
  const page = await ctx.newPage();
  try {
    await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const buf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, buf);
    return { file: outFile, sha256: createHash('sha256').update(buf).digest('hex'), bytes: buf.length };
  } finally { await ctx.close(); fs.rmSync(tmp, { force: true }); }
}
export const reportPath = (agentId, lang, stamp = Date.now()) => path.join(DATA_DIR, 'reports', `${agentId}_${lang}_${stamp}.pdf`);
