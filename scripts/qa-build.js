#!/usr/bin/env node
/* scripts/qa-build.js — the build step of the QA website (docs/qa-environment-boundary.md §2). Browser-only QA:
 * the site talks to the QA database with its public key, and holds no server credential of any kind.
 *
 * Runs on Vercel from the `qa` branch. The overlay comes from the QA project's MM_QA_OVERLAY variable (public
 * values only) and is never committed. The build FAILS unless every check passes:
 *   - MM_ENVIRONMENT is "qa", and no variable any API route reads is set, so every route answers 503;
 *   - the repository and overlay checks of scripts/qa-preflight.js, unchanged.
 * Without MM_QA_OVERLAY (the main Vercel project building this branch) it adds nothing: the site stays "not connected". */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const Q = require('./qa-preflight.js');
const ENV = require('../api/_environment.js');
const ROOT = path.join(__dirname, '..');

function checks(env, root) {
  const add = (id, ok, detail) => ({ id, ok: !!ok, detail });
  const out = [add('server.identity', env.MM_ENVIRONMENT === 'qa', 'MM_ENVIRONMENT must be "qa"')];
  Q.SERVER_VARS.concat('MM_QA_PROJECT_REF').filter((k) => k !== 'VERCEL_GIT_COMMIT_SHA')
    .forEach((k) => out.push(add('server.absent.' + k, !env[k], k + ' must not be set: this QA site has no server credentials')));
  ['production', 'preview'].forEach((v) => out.push(add('server.routes_closed.' + v,
    ENV.serverEnvironment(Object.assign({}, env, { VERCEL_ENV: v })).name === 'disabled', 'every API route must refuse')));
  let host = '';
  try { host = Q.strictJson(env.MM_QA_OVERLAY).hosts[0]; } catch (e) { /* reported by checkOverlay */ }
  return out.concat(Q.checkRepository(root), Q.checkOverlay(env.MM_QA_OVERLAY, host, null));
}

function build(env, root) {
  if (!env.MM_QA_OVERLAY) { console.log('No QA overlay: this site stays not connected.'); return 0; }
  const all = checks(env, root), bad = all.filter((r) => !r.ok);
  bad.forEach((r) => console.log('FAIL  ' + r.id + ' — ' + r.detail));
  if (bad.length) { console.log(bad.length + ' check(s) failed. No QA site was built.'); return 1; }
  fs.writeFileSync(path.join(root, 'app-config.qa.js'), Q.overlayScript(env.MM_QA_OVERLAY));
  console.log('QA site ready: all ' + all.length + ' checks passed.');
  return 0;
}
if (require.main === module) {
  process.exitCode = build(process.env, ROOT);
  if (process.env.VERCEL === '1') fs.rmSync(path.join(ROOT, 'scripts'), { recursive: true, force: true });   // not part of the website
}
module.exports = { checks, build };
