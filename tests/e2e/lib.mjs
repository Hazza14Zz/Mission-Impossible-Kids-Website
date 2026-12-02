// Shared helpers for browser tests (playwright-core + locally installed Chromium).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { chromePath } from '../../backend/pdf.js';

export const URL = process.env.MI_URL || 'http://127.0.0.1:4173';
export const PIN = () => process.env.MI_PIN || fs.readFileSync(path.resolve('data', 'VOLUNTEER_PIN.txt'), 'utf8').trim();

export async function launch({ width = 1280, height = 720, lang = 'ar', pads = false } = {}) {
  // MI_CDP_PORT: drive the real desktop app (Qt WebEngine) instead of a standalone Chromium
  if (process.env.MI_CDP_PORT) {
    const { attach } = await import('./cdp.mjs');
    const errors = [];
    const page = await attach(process.env.MI_CDP_PORT, { errors });
    await page.setViewportSize({ width, height });
    await page.evaluate((l) => { try { localStorage.setItem('mi.lang', l); } catch {} }, lang);
    await page.goto(`${URL}/#/`);
    return { browser: { close: async () => {} }, ctx: null, page, errors };
  }
  const browser = await chromium.launch({ executablePath: chromePath(), headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width, height }, locale: lang === 'ar' ? 'ar-SA' : 'en-US' });
  await ctx.addInitScript((l) => { try { if (!localStorage.getItem('mi.lang')) localStorage.setItem('mi.lang', l); } catch {} }, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  return { browser, ctx, page, errors };
}
export const goto = async (page, hash = '') => { await page.goto(`${URL}/#/${hash}`); await page.waitForTimeout(350); };
export async function unlock(page) {
  const input = page.locator('.modal input');
  if (await input.count()) { await input.first().fill(PIN()); await page.locator('.modal .btn.yellow, .modal button').last().click(); await page.waitForTimeout(300); }
}
export async function newAgent(page, { level = 'easy' } = {}) {
  await goto(page, 'start');
  await page.locator(`.lvlcard`).nth(['easy', 'medium', 'hard'].indexOf(level)).click();
  await page.locator('#create, .btn.yellow.xl').first().click();
  await page.waitForTimeout(500);
}
