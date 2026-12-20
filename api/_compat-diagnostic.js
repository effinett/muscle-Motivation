/* api/_compat-diagnostic.js — PRODUCTION COMPATIBILITY DIAGNOSTIC. DIAGNOSTIC ONLY: THIS IS NOT SECURITY ENFORCEMENT.
 *
 * A separate, temporary release based on main as it is before #218 (owner correction round, 2026-12-20). It changes
 * no access decision. No route calls the guard's allowRoute: api/_environment.js is a byte-identical copy of the
 * reviewed #218 guard, present only so this file can ask what that guard WOULD decide in the real production runtime.
 * It is consulted, never obeyed.
 *
 * What it does, once per function instance, from the one hook in api/usda-search.js: it writes ONE log line to the
 * runtime log (read by the owner only). The line holds:
 * - fixed words;
 * - variable NAMES;
 * - pass/fail verdicts;
 * - the deployment's 40-hex commit id;
 * - the sha256 of this file and of the guard copy, and whether the guard matches the reviewed hash.
 * It never holds a value.
 *
 * It never:
 * - makes a network or database request;
 * - reads a request, or touches the response;
 * - sets state outside its own once-flag;
 * - throws.
 *
 * Its verdict is "WOULD_PASS" or "WOULD_FAIL": what #218 would decide. It is never "enforced", and a WOULD_PASS
 * proves configuration compatibility only, not that a credential works.
 *
 * Temporary by construction: #218 carries a test that fails while this file exists, so enforcing #218 cannot be
 * merged on top of it without removing it. Steps: docs/security/production-compatibility-diagnostic.md (on #218).
 */
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// The reviewed #218 guard (PR #218 head 7537bcb, independently reviewed 2026-12-18).
const EXPECTED_GUARD_SHA256 = '8a90454c3d045bc4e03368df9c42cfcee77843ec17b2e1776cb47231c45d0af6';
// Pinned here independently of the guard, so a guard whose pin drifted cannot pass.
const PRODUCTION_REF = 'igzvphmhyrdjjvzbxnuh';
const CAPABILITIES = ['ai', 'database', 'external', 'logs', 'payments'];
// The 12 variables the owner confirmed Production-only (metadata read-back, 2026-12-18). Presence only.
const REQUIRED = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY',
  'STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_MEMBERSHIP', 'STRIPE_PRICE_GLUTE',
  'STRIPE_PRICE_MUSCLE_GAIN', 'STRIPE_PRICE_FAT_LOSS', 'ANTHROPIC_API_KEY', 'USDA_API_KEY'];

const present = (env, k) => typeof env[k] === 'string' && env[k] !== '';
const sha256 = (file) => { try { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); } catch (e) { return 'unreadable'; } };

// A Supabase key whose DECODED claims (unverified) name production with the expected role, or the newer prefixed form.
function keyOk(key, role, prefix) {
  if (typeof key !== 'string' || key === '') return false;
  const parts = key.split('.');
  if (parts.length !== 3) return key.startsWith(prefix) && key.length > prefix.length;
  try { const c = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')); return !!c && c.ref === PRODUCTION_REF && c.role === role; }
  catch (e) { return false; }
}

// evaluate(env, guard, guardSha) → { verdict, checks, missing }. guard: the loaded copy, or null.
function evaluate(env, guard, guardSha) {
  env = env && typeof env === 'object' ? env : {};
  const checks = { guard_identity: guardSha === EXPECTED_GUARD_SHA256 && !!guard };
  checks.deployment_identity = env.VERCEL_ENV === 'production';
  checks.endpoint_pinned = !!guard && typeof guard.exactEndpoint === 'function' && guard.PRODUCTION_REF === PRODUCTION_REF
    && guard.exactEndpoint(env.SUPABASE_URL, PRODUCTION_REF + '.supabase.co');
  const missing = REQUIRED.filter((k) => !present(env, k));
  checks.keys_present = missing.length === 0;
  checks.key_claims = keyOk(env.SUPABASE_SERVICE_ROLE_KEY, 'service_role', 'sb_secret_') && keyOk(env.SUPABASE_ANON_KEY, 'anon', 'sb_publishable_');
  checks.no_qa_markers = (!present(env, 'MM_ENVIRONMENT') || env.MM_ENVIRONMENT === 'production') && !present(env, 'MM_QA_PROJECT_REF');
  checks.guard_decision = !!guard && guard.serverEnvironment(env).name === 'production';
  checks.capabilities = !!guard && Array.isArray(guard.CAPABILITIES.production)
    && guard.CAPABILITIES.production.slice().sort().join(',') === CAPABILITIES.join(',')
    && CAPABILITIES.every((c) => guard.allows(c, env).ok === true);
  const pass = Object.values(checks).every((v) => v === true);
  return { verdict: pass ? 'WOULD_PASS' : 'WOULD_FAIL', checks, missing };
}

// The single line. Only fixed words, variable names, verdicts, a 40-hex commit id and two sha256 values.
function line(env) {
  env = env && typeof env === 'object' ? env : {};
  const guardFile = path.join(__dirname, '_environment.js');
  const guardSha = sha256(guardFile);
  let guard = null;
  try { guard = require('./_environment.js'); } catch (e) { guard = null; }
  const r = evaluate(env, guard, guardSha);
  const v = !present(env, 'VERCEL_ENV') ? 'absent' : (['production', 'preview', 'development'].indexOf(env.VERCEL_ENV) !== -1 ? env.VERCEL_ENV : 'unknown');
  const commit = /^[0-9a-f]{40}$/.test(String(env.VERCEL_GIT_COMMIT_SHA || '')) ? env.VERCEL_GIT_COMMIT_SHA : 'absent';
  return 'compat-diagnostic: DIAGNOSTIC ONLY, NOT ENFORCEMENT verdict=' + r.verdict + ' vercel_env=' + v + ' commit=' + commit
    + ' diagnostic_sha256=' + sha256(__filename) + ' guard_sha256=' + guardSha + ' guard_reviewed=' + (guardSha === EXPECTED_GUARD_SHA256 ? 'match' : 'mismatch')
    + ' checks=' + Object.keys(r.checks).map((k) => k + ':' + (r.checks[k] ? 'pass' : 'fail')).join(',')
    + ' missing=' + (r.missing.join(',') || 'none');
}

let done = false;
// The hook. Never throws, never returns anything a caller could act on, logs at most once per instance.
function reportOnce(env) {
  if (done) return;
  done = true;
  try { console.log(line(env)); } catch (e) { /* diagnostic only: never affects the request */ }
}

module.exports = { reportOnce, line, evaluate, EXPECTED_GUARD_SHA256, REQUIRED };
