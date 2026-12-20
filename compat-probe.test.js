/* compat-probe.test.js — the PR #218 production compatibility probe (scripts/compat-probe, planning only).
 * Synthetic values only: every key below is a made-up string; nothing here reads a real secret, deploys or
 * makes a network request. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const B = require('./scripts/build-compat-probe.js');

const REF = 'igzvphmhyrdjjvzbxnuh';
const URL_ = 'https://' + REF + '.supabase.co';
const GUARD_SHA = crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'api', '_environment.js'))).digest('hex');
const jwt = (claims) => 'x.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.synthetic-signature';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mm-probe-'));

// A complete synthetic production environment as Vercel would expose it to a staged production deployment.
function prodEnv(patch) {
  const env = { VERCEL_ENV: 'production', SUPABASE_URL: URL_,
    SUPABASE_ANON_KEY: jwt({ ref: REF, role: 'anon' }), SUPABASE_SERVICE_ROLE_KEY: jwt({ ref: REF, role: 'service_role' }),
    STRIPE_SECRET_KEY: 'sk_live_SYNTHETIC', STRIPE_PUBLISHABLE_KEY: 'pk_live_SYNTHETIC', STRIPE_WEBHOOK_SECRET: 'whsec_SYNTHETIC',
    STRIPE_PRICE_MEMBERSHIP: 'price_SYN1', STRIPE_PRICE_GLUTE: 'price_SYN2', STRIPE_PRICE_MUSCLE_GAIN: 'price_SYN3',
    STRIPE_PRICE_FAT_LOSS: 'price_SYN4', ANTHROPIC_API_KEY: 'sk-ant-SYNTHETIC', USDA_API_KEY: 'SYNTHETIC_USDA' };
  for (const [k, v] of Object.entries(patch || {})) { if (v === undefined) delete env[k]; else env[k] = v; }
  return env;
}

// Build once; load the BUILT handler (the exact bytes the owner would deploy) in isolation.
function built() {
  const out = path.join(tmp(), 'probe');
  const manifest = B.build(out, GUARD_SHA);
  const file = path.join(out, 'api', 'mm-compat-probe.js');
  delete require.cache[require.resolve(file)];
  delete require.cache[path.join(out, 'api', '_environment.js')];
  return { out, manifest, probe: require(file) };
}
const P = built();
const guardBytes = () => fs.readFileSync(path.join(P.out, 'api', '_environment.js'));

function call(probe, method, env) {
  const saved = process.env;
  process.env = env;
  const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
  try { probe({ method }, res); } finally { process.env = saved; }
  return res;
}

test('probe: a complete, consistent production environment is PASS, and the response is only "PASS"', () => {
  const r = P.probe.evaluate(prodEnv(), guardBytes());
  assert.deepEqual(r.checks, { guard_identity: true, deployment_identity: true, endpoint_pinned: true, keys_present: true,
    key_claims: true, no_qa_markers: true, guard_decision: true, capabilities: true });
  assert.equal(r.pass, true);
  const res = call(P.probe, 'GET', prodEnv());
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, 'PASS');
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.headers['content-type'], 'text/plain; charset=utf-8');
  // Both Supabase key formats: the newer prefixed keys pass too (they carry no claim to decode).
  assert.equal(P.probe.evaluate(prodEnv({ SUPABASE_ANON_KEY: 'sb_publishable_SYN', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_SYN' }), guardBytes()).pass, true);
  assert.equal(P.probe.evaluate(prodEnv({ SUPABASE_URL: URL_ + '/' }), guardBytes()).pass, true, 'one trailing slash');
  assert.equal(P.probe.evaluate(prodEnv({ MM_ENVIRONMENT: 'production' }), guardBytes()).pass, true);
});

test('probe: every incompatibility is FAIL, with the failing check isolated', () => {
  const cases = {
    deployment_identity: [{ VERCEL_ENV: undefined }, { VERCEL_ENV: 'preview' }, { VERCEL_ENV: 'development' }, { VERCEL_ENV: 'Production' }, { VERCEL_ENV: '' }],
    endpoint_pinned: [{ SUPABASE_URL: undefined }, { SUPABASE_URL: URL_ + ':443' }, { SUPABASE_URL: URL_ + '?' }, { SUPABASE_URL: ' ' + URL_ },
      { SUPABASE_URL: URL_ + '\n' }, { SUPABASE_URL: 'https://' + REF.toUpperCase() + '.supabase.co' }, { SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co' },
      { SUPABASE_URL: 'https://db.musclemotivation.fit' }, { SUPABASE_URL: URL_ + '/rest/v1' }],
    keys_present: P.probe.REQUIRED.map((k) => ({ [k]: undefined }))
      .concat([{ STRIPE_SECRET_KEY: '' }]),
    key_claims: [{ SUPABASE_SERVICE_ROLE_KEY: jwt({ ref: 'abcdefghijklmnopqrst', role: 'service_role' }) },
      { SUPABASE_SERVICE_ROLE_KEY: jwt({ ref: REF, role: 'anon' }) }, { SUPABASE_ANON_KEY: jwt({ ref: REF, role: 'service_role' }) },
      { SUPABASE_ANON_KEY: jwt({ ref: 'abcdefghijklmnopqrst', role: 'anon' }) }, { SUPABASE_SERVICE_ROLE_KEY: 'x.not-json.y' },
      { SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_SYN' }, { SUPABASE_ANON_KEY: 'sb_secret_SYN' }, { SUPABASE_SERVICE_ROLE_KEY: 'svc' },
      { SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_' }],
    no_qa_markers: [{ MM_ENVIRONMENT: 'qa' }, { MM_QA_PROJECT_REF: 'abcdefghijklmnopqrst' }, { MM_ENVIRONMENT: 'staging' }],
  };
  let n = 0;
  for (const [check, patches] of Object.entries(cases)) {
    for (const patch of patches) {
      const r = P.probe.evaluate(prodEnv(patch), guardBytes());
      assert.equal(r.pass, false, check + ' ' + JSON.stringify(patch));
      assert.equal(r.checks[check], false, check + ' ' + JSON.stringify(patch));
      assert.equal(call(P.probe, 'GET', prodEnv(patch)).body, 'FAIL');
      n++;
    }
  }
  assert.ok(n >= 35, n + ' synthetic failure cases');
  // The guard's own decision and capabilities fail together with the identity they depend on.
  const qa = P.probe.evaluate(prodEnv({ MM_ENVIRONMENT: 'qa' }), guardBytes()).checks;
  assert.equal(qa.guard_decision, false);
  assert.equal(qa.capabilities, false);
});

test('probe: the deployed guard must be the reviewed bytes; an unbuilt probe never passes', () => {
  const tampered = Buffer.concat([guardBytes(), Buffer.from('\n')]);
  const r = P.probe.evaluate(prodEnv(), tampered);
  assert.equal(r.checks.guard_identity, false);
  assert.equal(r.pass, false);
  assert.equal(P.probe.evaluate(prodEnv(), null).pass, false, 'unreadable guard');
  // The repository source (placeholder hash) can never pass, even with a perfect environment.
  const raw = path.join(tmp(), 'api');
  fs.mkdirSync(raw);
  fs.copyFileSync(path.join(__dirname, 'scripts', 'compat-probe', 'probe.js'), path.join(raw, 'mm-compat-probe.js'));
  fs.copyFileSync(path.join(__dirname, 'api', '_environment.js'), path.join(raw, '_environment.js'));
  const src = require(path.join(raw, 'mm-compat-probe.js'));
  assert.equal(src.evaluate(prodEnv(), fs.readFileSync(path.join(raw, '_environment.js'))).checks.guard_identity, false);
  assert.equal(call(src, 'GET', prodEnv()).body, 'FAIL');
  // A non-GET request is 405 FAIL and does not evaluate.
  const res = call(P.probe, 'POST', prodEnv());
  assert.equal(res.statusCode, 405);
  assert.equal(res.body, 'FAIL');
});

test('probe: the response never carries a value, and the code makes no network, database, log or write call', () => {
  const env = prodEnv();
  for (const e of [env, prodEnv({ VERCEL_ENV: 'preview' }), prodEnv({ SUPABASE_URL: URL_ + ':443' })]) {
    const body = call(P.probe, 'GET', e).body;
    assert.ok(body === 'PASS' || body === 'FAIL');
    for (const v of Object.values(e)) assert.ok(!body.includes(v) || v.length < 5, 'no value in the response');
  }
  const src = fs.readFileSync(path.join(P.out, 'api', 'mm-compat-probe.js'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const requires = [...code.matchAll(/require\(\s*'([^']+)'\s*\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(requires, ['./_environment.js', 'node:crypto', 'node:fs']);
  assert.doesNotMatch(code, /\bfetch\b|\bnet\b|\bdns\b|child_process|XMLHttpRequest|WebSocket|console\.|process\.stdout|process\.stderr|writeFile|appendFile|createWriteStream|setTimeout|setInterval|allowRoute|\.supabase\.co\/|Set-Cookie/i);
  assert.doesNotMatch(code, /req\.(body|query|headers|url)/, 'reads nothing from the request but its method');
});

test('build: exactly three files, the guard byte-identical, refusals write nothing', () => {
  const files = [];
  const walk = (d, rel) => fs.readdirSync(d, { withFileTypes: true }).forEach((f) => f.isDirectory() ? walk(path.join(d, f.name), rel + f.name + '/') : files.push(rel + f.name));
  walk(P.out, '');
  assert.deepEqual(files.sort(), ['api/_environment.js', 'api/mm-compat-probe.js', 'vercel.json']);
  assert.ok(fs.readFileSync(path.join(P.out, 'api', '_environment.js')).equals(fs.readFileSync(path.join(__dirname, 'api', '_environment.js'))));
  assert.equal(P.manifest['api/_environment.js'], GUARD_SHA);
  assert.equal(fs.readFileSync(path.join(P.out, 'vercel.json'), 'utf8'), B.VERCEL_JSON);
  const vj = JSON.parse(B.VERCEL_JSON);
  assert.deepEqual(Object.keys(vj), ['headers'], 'no redirects, rewrites, crons, functions or build settings');
  assert.ok(fs.readFileSync(path.join(P.out, 'api', 'mm-compat-probe.js'), 'utf8').includes("'" + GUARD_SHA + "'"));
  // Refusals.
  assert.throws(() => B.build(path.join(tmp(), 'x'), '0'.repeat(64)), /not the reviewed guard/);
  assert.throws(() => B.build(path.join(tmp(), 'x'), 'abc'), /64-character/);
  assert.throws(() => B.build(P.out, GUARD_SHA), /new or empty/);
  const fresh = path.join(tmp(), 'y');
  assert.throws(() => B.build(fresh, '0'.repeat(64)));
  assert.equal(fs.existsSync(fresh), false, 'nothing written on refusal');
});

test('probe sources are never part of the website', () => {
  const ignore = fs.readFileSync(path.join(__dirname, '.vercelignore'), 'utf8').split('\n').map((l) => l.trim());
  assert.ok(ignore.includes('scripts/'), 'scripts/ (probe and builder) is excluded from every app deployment');
  assert.ok(!fs.existsSync(path.join(__dirname, 'api', 'mm-compat-probe.js')), 'no probe route in the app');
  assert.ok(!fs.readdirSync(path.join(__dirname, 'api')).some((f) => /probe/i.test(f)));
});

test('the probe is superseded: its command line refuses and writes nothing', () => {
  const out = path.join(tmp(), 'never');
  const r = require('node:child_process').spawnSync(process.execPath, ['scripts/build-compat-probe.js', '--out', out, '--expect-guard-sha256', GUARD_SHA], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /superseded, do not deploy/);
  assert.equal(fs.existsSync(out), false);
});
