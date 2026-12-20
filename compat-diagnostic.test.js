/* compat-diagnostic.test.js — the production compatibility DIAGNOSTIC (api/_compat-diagnostic.js). Synthetic values only.
 * It is diagnostic-only: it changes no access decision, makes no network or database call, never puts a value in its
 * line, and binds its evidence to the commit and to the reviewed #218 guard hash. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const D = require('./api/_compat-diagnostic.js');

const SECRET = 'zz-synthetic-secret-zz';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (claims) => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(claims) + '.c2lnbmF0dXJl';
function good() {
  const env = { VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_SHA: 'b'.repeat(40) };
  for (const k of D.REQUIRED) env[k] = SECRET + k;
  env.SUPABASE_URL = 'https://igzvphmhyrdjjvzbxnuh.supabase.co';
  env.SUPABASE_SERVICE_ROLE_KEY = jwt({ ref: 'igzvphmhyrdjjvzbxnuh', role: 'service_role', x: SECRET });
  env.SUPABASE_ANON_KEY = jwt({ ref: 'igzvphmhyrdjjvzbxnuh', role: 'anon', x: SECRET });
  return env;
}

test('the guard copy is byte-identical to the reviewed #218 guard, and the diagnostic pins that hash', () => {
  const h = crypto.createHash('sha256').update(fs.readFileSync('api/_environment.js')).digest('hex');
  assert.equal(h, '8a90454c3d045bc4e03368df9c42cfcee77843ec17b2e1776cb47231c45d0af6');
  assert.equal(D.EXPECTED_GUARD_SHA256, h);
});

test('WOULD_PASS only for a fully compatible production runtime; every failure is isolated to its check', () => {
  const line = D.line(good());
  assert.match(line, /^compat-diagnostic: DIAGNOSTIC ONLY, NOT ENFORCEMENT verdict=WOULD_PASS vercel_env=production commit=b{40} diagnostic_sha256=[0-9a-f]{64} guard_sha256=8a90454c[0-9a-f]{56} guard_reviewed=match /);
  assert.match(line, / missing=none$/);
  const fails = {
    deployment_identity: [{ VERCEL_ENV: 'preview' }, { VERCEL_ENV: '' }, { VERCEL_ENV: 'Production' }],
    endpoint_pinned: [{ SUPABASE_URL: 'https://igzvphmhyrdjjvzbxnuh.supabase.co:443' }, { SUPABASE_URL: 'https://IGZVPHMHYRDJJVZBXNUH.supabase.co' }, { SUPABASE_URL: 'https://example.supabase.co' }],
    keys_present: [{ STRIPE_WEBHOOK_SECRET: '' }],
    key_claims: [{ SUPABASE_SERVICE_ROLE_KEY: jwt({ ref: 'abcdefghijklmnopqrst', role: 'service_role' }) }, { SUPABASE_ANON_KEY: jwt({ ref: 'igzvphmhyrdjjvzbxnuh', role: 'service_role' }) }],
    no_qa_markers: [{ MM_ENVIRONMENT: 'qa' }, { MM_QA_PROJECT_REF: 'abcdefghijklmnopqrst' }],
  };
  for (const [check, patches] of Object.entries(fails)) {
    for (const patch of patches) {
      const env = Object.assign(good(), patch);
      const r = D.evaluate(env, require('./api/_environment.js'), D.EXPECTED_GUARD_SHA256);
      assert.equal(r.verdict, 'WOULD_FAIL', check + ' ' + JSON.stringify(patch));
      assert.equal(r.checks[check], false, check + ' ' + JSON.stringify(patch));
      const l = D.line(env);
      assert.match(l, /verdict=WOULD_FAIL/);
      for (const v of Object.values(patch).concat([SECRET, 'supabase.co', 'abcdefghijklmnopqrst'])) if (v && v.length > 3 && v !== 'preview') assert.ok(!l.includes(v), check + ': no value echoed');
    }
  }
  // A different guard is never accepted, even when it would decide "production".
  assert.equal(D.evaluate(good(), require('./api/_environment.js'), '0'.repeat(64)).checks.guard_identity, false);
  assert.equal(D.evaluate(good(), null, D.EXPECTED_GUARD_SHA256).verdict, 'WOULD_FAIL');
  assert.match(D.line(Object.assign(good(), { VERCEL_ENV: 'x"; y', VERCEL_GIT_COMMIT_SHA: 'nope' })), /vercel_env=unknown commit=absent /);
});

test('reportOnce logs at most once, never throws, and returns nothing a caller could act on', () => {
  const logs = []; const saved = console.log; console.log = (s) => logs.push(s);
  try {
    delete require.cache[require.resolve('./api/_compat-diagnostic.js')];
    const fresh = require('./api/_compat-diagnostic.js');
    for (const env of [null, undefined, 42, 'x', { VERCEL_ENV: {} }, good()]) assert.equal(fresh.reportOnce(env), undefined);
  } finally { console.log = saved; delete require.cache[require.resolve('./api/_compat-diagnostic.js')]; }
  assert.equal(logs.length, 1);
  assert.match(logs[0], /DIAGNOSTIC ONLY, NOT ENFORCEMENT/);
});

test('diagnostic only: no access decision, no network or database call, one hook, nothing else changed', () => {
  const src = fs.readFileSync('api/_compat-diagnostic.js', 'utf8');
  const requires = [...src.matchAll(/require\('([^']+)'\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(requires, ['./_environment.js', 'node:crypto', 'node:fs', 'node:path']);
  assert.ok(!/\bfetch\(|https?\.request|createClient|supabase-js|[^r]\.from\('|\bres\.|\breq\./.test(src), 'no network, database, request or response use');
  const guard = fs.readFileSync('api/_environment.js', 'utf8');
  assert.ok(!/require\(/.test(guard), 'the guard copy requires nothing');
  // No route obeys the guard: nothing but the diagnostic loads it, and allowRoute is never called.
  for (const f of fs.readdirSync('api').filter((n) => n.endsWith('.js') && n !== '_environment.js' && n !== '_compat-diagnostic.js')) {
    const s = fs.readFileSync('api/' + f, 'utf8');
    assert.ok(!/_environment|allowRoute/.test(s), f + ' must not use the guard in the diagnostic release');
    const hooks = (s.match(/_compat-diagnostic/g) || []).length;
    assert.equal(hooks, f === 'usda-search.js' ? 2 : 0, f + ' hook count');
  }
  const us = fs.readFileSync('api/usda-search.js', 'utf8');
  assert.match(us, /module\.exports = async \(req, res\) => \{\n  \/\/ Production compatibility DIAGNOSTIC ONLY, not enforcement: [^\n]*\n  try \{ require\('\.\/_compat-diagnostic\.js'\)\.reportOnce\(process\.env\); \} catch \(e\) \{ \/\* never affects the request \*\/ \}\n  if \(req\.method !== 'GET'\) \{/);
  // Served as a function helper only (leading underscore), never as a route, and nothing new is excluded or added.
  assert.ok(!fs.existsSync('api/compat-diagnostic.js'));
});

test('the hook leaves usda-search behaviour unchanged even when the diagnostic fails', async () => {
  const handler = require('./api/usda-search.js');
  const mk = () => ({ headers: {}, statusCode: 0, body: null, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } });
  const a = mk(); await handler({ method: 'POST', query: {}, headers: {} }, a);
  const D2 = require('./api/_compat-diagnostic.js'); const saved = D2.reportOnce;
  D2.reportOnce = () => { throw new Error('boom'); };
  try { const b = mk(); await handler({ method: 'POST', query: {}, headers: {} }, b); assert.deepEqual([b.statusCode, b.body, b.headers], [a.statusCode, a.body, a.headers]); }
  finally { D2.reportOnce = saved; }
  assert.equal(a.statusCode, 405);
});
