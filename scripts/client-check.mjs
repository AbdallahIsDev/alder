#!/usr/bin/env node
// scripts/client-check.mjs <slug> — print every placeholder in a client file.
// A demo client gets warnings and exit 0. A real client gets the same list as
// errors and exit 1. No secrets or customer details are printed.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkClient } from '../lib/client-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const slug = process.argv[2];
if (!slug || !/^(?:samples\/)?[a-z0-9][a-z0-9-]*$/.test(slug)) {
  console.error('client-check: usage: npm run client:check -- <slug|samples/<slug>>');
  process.exit(2);
}
let result;
try { result = checkClient(slug, ROOT); }
catch (e) {
  console.error('client-check: cannot read clients/' + slug + '.json: ' + String(e.message).slice(0, 120));
  process.exit(2);
}
const label = result.demo ? 'WARN' : 'FAIL';
if (result.problems.length === 0) {
  console.log('ok: clients/' + slug + '.json has no demo or placeholder values');
} else {
  console.log('clients/' + slug + '.json — ' + result.problems.length + ' problem(s):');
  for (const p of result.problems) console.log(label + '  ' + p);
}
if (!result.ok) process.exit(1);
