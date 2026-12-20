#!/usr/bin/env node
/* scripts/build-compat-probe.js — assemble the PR #218 production compatibility probe (planning artifact).
 *
 *   node scripts/build-compat-probe.js --out <new empty directory> --expect-guard-sha256 <reviewed sha256>
 *
 * Writes EXACTLY three files and nothing else (no package.json, no dependencies, no app pages or routes):
 *   api/_environment.js     byte-for-byte copy of the repository's reviewed guard
 *   api/mm-compat-probe.js  scripts/compat-probe/probe.js with that sha256 baked in
 *   vercel.json             no-store / noindex headers only
 * and prints each file's sha256. It refuses (exit 1, nothing written) when the guard's sha256 is not the one
 * the reviewer passed, or the output directory exists and is not empty. It deploys nothing, reads no secret
 * and makes no network request. Deploying the result is a separate owner action and authorization
 * (docs/security/production-compatibility-probe.md).
 */
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const GUARD = path.join(ROOT, 'api', '_environment.js');
const PROBE = path.join(__dirname, 'compat-probe', 'probe.js');
const PLACEHOLDER = "'__REVIEWED_GUARD_SHA256__'";
const VERCEL_JSON = JSON.stringify({
  headers: [{ source: '/(.*)', headers: [
    { key: 'Cache-Control', value: 'no-store' },
    { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
  ] }],
}, null, 2) + '\n';

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

function build(out, expected) {
  if (typeof out !== 'string' || out === '') throw new Error('--out is required');
  if (!/^[0-9a-f]{64}$/.test(String(expected || ''))) throw new Error('--expect-guard-sha256 must be a 64-character sha256');
  const guard = fs.readFileSync(GUARD);
  if (sha256(guard) !== expected) throw new Error('api/_environment.js is not the reviewed guard (sha256 differs): nothing written');
  const src = fs.readFileSync(PROBE, 'utf8');
  if (src.split(PLACEHOLDER).length !== 2) throw new Error('probe placeholder missing or repeated');
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error('--out must be a new or empty directory');
  const files = {
    'api/_environment.js': guard,
    'api/mm-compat-probe.js': Buffer.from(src.replace(PLACEHOLDER, "'" + expected + "'"), 'utf8'),
    'vercel.json': Buffer.from(VERCEL_JSON, 'utf8'),
  };
  fs.mkdirSync(path.join(out, 'api'), { recursive: true });
  for (const [rel, bytes] of Object.entries(files)) fs.writeFileSync(path.join(out, rel), bytes, { flag: 'wx' });
  return Object.fromEntries(Object.entries(files).map(([rel, bytes]) => [rel, sha256(bytes)]));
}

if (require.main === module) {
  // SUPERSEDED 2026-12-18 (#218 review 7852567252): the command line never builds a deployable probe any more.
  console.error('build-compat-probe: superseded, do not deploy (rejected 2026-12-20; see docs/security/production-compatibility-diagnostic.md)');
  process.exit(1);
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  try {
    const manifest = build(arg('--out'), arg('--expect-guard-sha256'));
    for (const [rel, h] of Object.entries(manifest)) console.log(h + '  ' + rel);
  } catch (e) { console.error('build-compat-probe: ' + e.message); process.exit(1); }
}
module.exports = { build, VERCEL_JSON };
