/* scripts/compat-probe/probe.js — SUPERSEDED 2026-12-18, DO NOT DEPLOY (#218 review 7852567252; see docs/security/environment-identity-rollout.md). Kept as review history only.
 *
 * NOT part of the website: scripts/ is excluded by .vercelignore, and this file is never under /api in the
 * repository. scripts/build-compat-probe.js copies it, with the byte-identical reviewed api/_environment.js, into
 * a separate three-file directory that the OWNER may deploy once, as a staged production deployment with no
 * domain (docs/security/production-compatibility-probe.md). Nothing here runs until that separate authorization.
 *
 * What it answers, and only that: "PASS" or "FAIL" (text/plain, no-store). PASS needs every check true:
 *   guard_identity      the deployed _environment.js is byte-for-byte the reviewed file (sha256 baked in at build)
 *   deployment_identity the runtime's VERCEL_ENV is exactly "production"
 *   endpoint_pinned     SUPABASE_URL is exactly the pinned production URL (optional trailing "/" only)
 *   keys_present        every Production-only variable recorded on 2026-12-17 is present (presence only)
 *   key_claims          JWT-format keys' DECODED claims name production (ref) and the right role; sb_ keys have
 *                       the right prefix. Decoded, not verified: this is not signature or credential validation
 *   no_qa_markers       MM_ENVIRONMENT unset or "production"; MM_QA_PROJECT_REF unset
 *   guard_decision      the reviewed guard resolves this runtime to "production"
 *   capabilities        production's capability list is exactly the five, and the guard allows each one
 *
 * It never: makes a network request or database call, logs, writes, sets a cookie, reads a request body, or puts
 * any value (or even which check failed) in the response. A PASS proves configuration compatibility with the
 * guard, not that any credential works or that the app functions.
 */
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const guard = require('./_environment.js');

// Replaced by the build script with the reviewed guard's sha256. Left as-is, guard_identity always fails.
const EXPECTED_GUARD_SHA256 = '__REVIEWED_GUARD_SHA256__';
// Pinned independently of the guard, so a guard whose pin drifted cannot pass.
const PRODUCTION_REF = 'igzvphmhyrdjjvzbxnuh';
const PRODUCTION_URL = 'https://' + PRODUCTION_REF + '.supabase.co';
const CAPABILITIES = ['ai', 'database', 'external', 'logs', 'payments'];
// The 12 variables the owner confirmed Production-only on 2026-12-17 (#221 comment, metadata read-back).
const REQUIRED = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY',
  'STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_MEMBERSHIP', 'STRIPE_PRICE_GLUTE',
  'STRIPE_PRICE_MUSCLE_GAIN', 'STRIPE_PRICE_FAT_LOSS', 'ANTHROPIC_API_KEY', 'USDA_API_KEY'];

const present = (env, k) => typeof env[k] === 'string' && env[k] !== '';

// The decoded payload of a JWT-format key, or null. UNVERIFIED: the signature is never checked.
function decodedClaims(key) {
  const parts = String(key).split('.');
  if (parts.length !== 3) return null;
  try { const c = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')); return c && typeof c === 'object' ? c : null; }
  catch (e) { return null; }
}

// A Supabase key is either JWT-format (legacy) with the expected decoded ref and role, or the newer prefixed
// format. Anything else is unrecognized and fails.
function keyClaimsOk(key, role, prefix) {
  if (typeof key !== 'string' || key === '') return false;
  if (key.split('.').length === 3) {
    const c = decodedClaims(key);
    return !!c && guard.decodedJwtRef(key) === PRODUCTION_REF && c.ref === PRODUCTION_REF && c.role === role;
  }
  return key.startsWith(prefix) && key.length > prefix.length;
}

// evaluate(env, guardSource) → { pass, checks }. guardSource: the deployed guard's bytes (read from disk at runtime).
function evaluate(env, guardSource) {
  env = env || {};
  const checks = {};
  checks.guard_identity = Buffer.isBuffer(guardSource) && /^[0-9a-f]{64}$/.test(EXPECTED_GUARD_SHA256)
    && crypto.createHash('sha256').update(guardSource).digest('hex') === EXPECTED_GUARD_SHA256;
  checks.deployment_identity = env.VERCEL_ENV === 'production';
  checks.endpoint_pinned = guard.PRODUCTION_URL === PRODUCTION_URL && typeof guard.exactEndpoint === 'function'
    && guard.exactEndpoint(env.SUPABASE_URL, PRODUCTION_REF + '.supabase.co');
  checks.keys_present = REQUIRED.every((k) => present(env, k));
  checks.key_claims = keyClaimsOk(env.SUPABASE_SERVICE_ROLE_KEY, 'service_role', 'sb_secret_')
    && keyClaimsOk(env.SUPABASE_ANON_KEY, 'anon', 'sb_publishable_');
  checks.no_qa_markers = (!present(env, 'MM_ENVIRONMENT') || env.MM_ENVIRONMENT === 'production') && !present(env, 'MM_QA_PROJECT_REF');
  checks.guard_decision = guard.serverEnvironment(env).name === 'production';
  const caps = guard.CAPABILITIES && guard.CAPABILITIES.production;
  checks.capabilities = Array.isArray(caps) && caps.slice().sort().join(',') === CAPABILITIES.join(',')
    && CAPABILITIES.every((c) => guard.allows(c, env).ok === true);
  const pass = Object.keys(checks).length === 8 && Object.values(checks).every((v) => v === true);
  return { pass, checks };
}

function readGuard() {
  try { return fs.readFileSync(require.resolve('./_environment.js')); } catch (e) { return null; }
}

module.exports = function handler(req, res) {
  let pass = false;
  if (req && req.method === 'GET') {
    try { pass = evaluate(process.env, readGuard()).pass === true; } catch (e) { pass = false; }
  }
  res.statusCode = req && req.method === 'GET' ? 200 : 405;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.end(pass ? 'PASS' : 'FAIL');
};
module.exports.evaluate = evaluate;
module.exports.REQUIRED = REQUIRED;
