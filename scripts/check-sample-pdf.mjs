import fs from 'node:fs';
import assert from 'node:assert/strict';

const file = new URL('../fixtures/synthetic-msme-tender.pdf', import.meta.url);
const pdf = fs.readFileSync(file);
const raw = pdf.toString('latin1');
assert.match(raw.slice(0, 8), /^%PDF-1[.][34]$/, 'Fixture must be a supported PDF 1.3 or 1.4 document');
assert.match(raw, /\/Type \/Pages/, 'Fixture must contain a page tree');
assert.match(raw, /\/Count 2/, 'Fixture must contain two pages');
assert.match(raw, /SYNTHETIC TEST DOCUMENT - NOT A REAL TENDER/, 'Fixture must be clearly marked as synthetic');
for (const clause of [
  'Udyam registration',
  'INR 25 lakh',
  'EMD',
  '90 days',
  '15 January 2027',
  'ISO 9001',
  'two similar completed supply orders',
  'manufacturer',
]) {
  assert.ok(raw.includes(clause), `Missing test clause: ${clause}`);
}
assert.match(raw, /startxref\n\d+\n%%EOF/, 'PDF must have a cross-reference table and EOF marker');
console.log('PASS synthetic tender PDF fixture: 2 pages and all expected test clauses');
