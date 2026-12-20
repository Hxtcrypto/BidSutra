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
  await page.waitForFunction(() => document.title.includes('BidSutra'), null, { timeout: 20000 });
  await page.getByText('BidSutra', { exact: false }).first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(2500);

  const signup = page.getByRole('button', { name: /sign up|create account/i }).first();
  if (await signup.isVisible().catch(() => false)) {
    await signup.click();
    await page.waitForTimeout(700);
  }
  const email = page.locator('input[type="email"]').first();
  const password = page.locator('input[type="password"]').first();
  await email.waitFor({ state: 'visible', timeout: 10000 });
  await password.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await email.getAttribute('required'), '');
  assert.ok(Number(await password.getAttribute('minlength')) >= 10, 'Password minimum length should be enforced');
  assert.deepEqual(errors, [], `Browser JavaScript errors: ${errors.join('; ')}`);

  await page.screenshot({ path: 'test-results/bidsutra-auth-screen.png', fullPage: true });
  console.log('PASS: BidSutra loads, auth UI renders, signup fields and password validation are present.');
} finally {
  await context.close();
  await browser.close();
}
