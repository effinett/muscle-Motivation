#!/usr/bin/env node
/* scripts/qa-branch.js <qa host> <qa project ref> — the edits that make this checkout the `qa` branch
 * (docs/qa-environment-boundary.md §2): the reviewed host, one script tag a page, and a header rule for that host
 * only. Production's hosts, database, keys and headers are untouched. Never merge the result into main. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const AC = require('../app-config.js');
const [host, ref] = process.argv.slice(2), at = (f) => path.join(__dirname, '..', f);
if (!/^[a-z0-9-]+\.vercel\.app$/.test(host || '') || !/^[a-z0-9]{20}$/.test(ref || '') || ref === AC.PRODUCTION_REF) {
  console.error('usage: node scripts/qa-branch.js <name>.vercel.app <20-character QA project ref>'); process.exit(2);
}
const edit = (f, from, to) => {
  const s = fs.readFileSync(at(f), 'utf8');
  if (s.split(from).length !== 2) throw new Error(f + ': expected exactly one ' + from);
  fs.writeFileSync(at(f), s.replace(from, () => to));
};
edit('app-config.js', 'var QA_HOSTS = Object.freeze([]);', "var QA_HOSTS = Object.freeze(['" + host + "']);");
const TAG = '<script src="app-config.js"></script>';
fs.readdirSync(at('.')).filter((f) => f.endsWith('.html') && fs.readFileSync(at(f), 'utf8').includes(TAG))
  .forEach((f) => edit(f, TAG, '<script src="app-config.qa.js"></script>\n' + TAG));
edit('.vercelignore', '\nscripts/\n', '\nscripts/*\n!scripts/qa-build.js\n!scripts/qa-preflight.js\n!scripts/qa-fixture-accounts.json\n');
const v = JSON.parse(fs.readFileSync(at('vercel.json'), 'utf8'));
const csp = v.headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
v.buildCommand = 'node scripts/qa-build.js';
v.outputDirectory = '.';
v.headers.splice(1, 0, { source: '/(.*)', has: [{ type: 'host', value: host }], headers: [
  { key: 'Content-Security-Policy', value: csp.split(AC.PRODUCTION_REF).join(ref) }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] });
fs.writeFileSync(at('vercel.json'), JSON.stringify(v, null, 2) + '\n');
console.log('Ready for ' + host);
