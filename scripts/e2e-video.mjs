import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const baseURL = process.env.BIDSUTRA_BASE_URL || 'http://127.0.0.1:4173/';
fs.mkdirSync('test-results/videos', { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: 'test-results/videos', size: { width: 1280, height: 720 } }
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));

try {
  const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  assert.ok(response && response.ok(), `App returned HTTP ${response?.status()}`);
  await page.locator('#land h1.hh').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(1200);

  // BidSutra opens on its public landing page. Open the real sign-up flow.
  await page.locator('#land button[data-a="auth"][data-i="up"]').first().click();
  const authPanel = page.locator('#authp');
  await authPanel.waitFor({ state: 'visible', timeout: 10000 });
  const email = authPanel.locator('input[type="email"]');
  const password = authPanel.locator('input[type="password"]');
  await email.waitFor({ state: 'visible', timeout: 10000 });
  await password.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await email.getAttribute('required'), '');
  assert.ok(Number(await password.getAttribute('minlength')) >= 10, 'Password minimum length should be enforced');
  assert.match((await authPanel.locator('h1').innerText()).toLowerCase(), /create your account/);
  assert.deepEqual(errors, [], `Browser JavaScript errors: ${errors.join('; ')}`);

  await page.screenshot({ path: 'test-results/bidsutra-auth-screen.png', fullPage: true });
  console.log('PASS: landing page loads, sign-up opens, email is required, and password minimum length is enforced.');
} finally {
  await context.close();
  await browser.close();
}
