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
  // Exercise the same PDF.js version and extraction rules used by the real upload flow.
  const pdfCheck = await page.evaluate(async () => {
    const response = await fetch('/fixtures/synthetic-msme-tender.pdf');
    if (!response.ok) throw new Error('Synthetic PDF fixture could not be loaded: ' + response.status);
    const bytes = new Uint8Array(await response.arrayBuffer());
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const doc = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, enableScripting: false }).promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.map(item => item.str + (item.hasEOL ? '\\n' : ' ')).join('').replace(/[ \\t]+/g, ' ').trim());
    }
    const requirements = extract(pages, 'browser-e2e');
    return { pageCount: doc.numPages, pages, requirements };
  });
  assert.equal(pdfCheck.pageCount, 2, 'PDF.js should read both synthetic tender pages');
  const allPdfText = pdfCheck.pages.join(' ');
  console.log('PDF.js extracted text:', JSON.stringify(allPdfText));
  for (const clause of ['Udyam registration', 'INR 25 lakh', 'EMD', 'ISO 9001', 'two similar completed supply orders', 'manufacturer']) {
    assert.ok(allPdfText.toLowerCase().includes(clause.toLowerCase()), `PDF.js did not extract expected clause: ${clause}`);
  }
  assert.ok(pdfCheck.requirements.length >= 5, 'BidSutra should identify multiple requirements from the PDF');
  assert.ok(pdfCheck.requirements.every(r => r.page === 1 || r.page === 2), 'Every extracted requirement must retain its source page number');
  assert.ok(pdfCheck.requirements.some(r => r.cat === 'financial' && r.page === 1), 'Turnover clause should be classified and page-linked');
  console.log(`PASS: PDF.js read ${pdfCheck.pageCount} pages and BidSutra extracted ${pdfCheck.requirements.length} page-linked requirements.`);

  assert.deepEqual(errors, [], `Browser JavaScript errors: ${errors.join('; ')}`);

  await page.screenshot({ path: 'test-results/bidsutra-auth-screen.png', fullPage: true });
  console.log('PASS: landing page loads, sign-up opens, email is required, and password minimum length is enforced.');
} finally {
  await context.close();
  await browser.close();
}
