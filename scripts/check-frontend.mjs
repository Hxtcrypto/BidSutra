import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)];
assert.ok(scripts.length, 'No inline application script was found in index.html');
const app = scripts.at(-1)[1];
assert.ok(app.trim(), 'The application script is empty');
new Function(app);
console.log('PASS frontend JavaScript syntax');
