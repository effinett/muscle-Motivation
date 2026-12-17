/* app-config.test.js — the environment boundary and the QA preflight (roadmap 4.5-I, owner round 3,
 * 2026-12-17). Synthetic values only: no real QA project exists and none is contacted. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const AC = require('./app-config.js');
const PF = require('./scripts/qa-preflight.js');

const QA_URL = 'https://abcdefghijklmnopqrst.supabase.co';   // synthetic 20-char ref
const QA = () => ({ environment: 'qa', supabaseUrl: QA_URL, supabaseAnonKey: 'sb_publishable_SYNTHETIC_QA', analyticsEndpoint: null,
  paymentsEnabled: false, aiEnabled: false, banner: 'QA PREVIEW · synthetic data only' });

test('production defaults are exactly today\'s values in supabase.js, analytics-core.js and vercel.json', () => {
  const sb = fs.readFileSync('supabase.js', 'utf8');
  assert.ok(sb.includes(`: '${AC.PRODUCTION.supabaseUrl}';`), 'supabase.js URL literal');
  assert.ok(sb.includes(`: '${AC.PRODUCTION.supabaseAnonKey}';`), 'supabase.js key literal');
  const an = fs.readFileSync('analytics-core.js', 'utf8');
  assert.ok(an.includes(`var ENDPOINT = '${AC.PRODUCTION.analyticsEndpoint}';`));
  assert.ok(an.includes(`var PUBLISHABLE_KEY = '${AC.PRODUCTION.supabaseAnonKey}';`));
  const csp = fs.readFileSync('vercel.json', 'utf8');
  assert.ok(csp.includes(`connect-src 'self' ${AC.PRODUCTION.supabaseUrl} wss://${AC.PRODUCTION_REF}.supabase.co `));
  assert.equal(AC.PRODUCTION.environment, 'production');
  assert.ok(Object.isFrozen(AC.PRODUCTION) && Object.isFrozen(AC.QA_HOSTS));
  assert.deepEqual([...AC.QA_HOSTS], [], 'no QA host exists until the owner approves one');
});

test('resolve: production hosts are always production, even with a QA overlay present', () => {
  for (const h of AC.PRODUCTION_HOSTS) {
    const r = AC.resolve({ hostname: h, qa: QA() });
    assert.equal(r.config, AC.PRODUCTION);
    assert.equal(r.qaIgnored, true);
    assert.equal(AC.resolve({ hostname: h.toUpperCase() }).config, AC.PRODUCTION);
  }
});

test('resolve: with no overlay every host keeps today\'s behaviour', () => {
  for (const h of ['', 'localhost', 'muscle-motivation-git-feat-x-effinett.vercel.app', 'example.com']) {
    assert.equal(AC.resolve({ hostname: h }).config, AC.PRODUCTION, h);
  }
});

test('resolve: an overlay on an unreviewed host is BLOCKED, never production', () => {
  for (const h of ['muscle-motivation-git-qa-x.vercel.app', 'localhost', 'evil.example']) {
    const r = AC.resolve({ hostname: h, qa: QA() });
    assert.equal(r.config, AC.BLOCKED, h);
    assert.equal(r.config.supabaseUrl, null);
    assert.equal(r.config.analyticsEndpoint, null);
    assert.match(r.problems[0], /not a reviewed QA host/);
  }
});

test('qaProblems: every unsafe overlay is refused', () => {
  assert.deepEqual(AC.qaProblems(QA()), []);
  const bad = {
    'production URL': { supabaseUrl: AC.PRODUCTION.supabaseUrl },
    'production URL in a path': { supabaseUrl: 'https://abcdefghijklmnopqrst.supabase.co.' + AC.PRODUCTION_REF + '.example' },
    'not a URL': { supabaseUrl: 'abcdefghijklmnopqrst.supabase.co' },
    'other host': { supabaseUrl: 'https://qa.example.com' },
    'http supabase': { supabaseUrl: 'http://abcdefghijklmnopqrst.supabase.co' },
    'production key': { supabaseAnonKey: AC.PRODUCTION.supabaseAnonKey },
    'no key': { supabaseAnonKey: '' },
    'analytics on': { analyticsEndpoint: AC.PRODUCTION.analyticsEndpoint },
    'payments on': { paymentsEnabled: true },
    'ai on': { aiEnabled: true },
    'no banner': { banner: '' },
    'banner without synthetic': { banner: 'QA build' },
    'wrong environment': { environment: 'production' }
  };
  for (const [name, patch] of Object.entries(bad)) assert.ok(AC.qaProblems(Object.assign(QA(), patch)).length > 0, name);
  assert.ok(AC.qaProblems(Object.assign(QA(), { extra: 1 })).length > 0, 'extra key');
  for (const v of [null, [], 'qa', 7]) assert.ok(AC.qaProblems(v).length > 0, String(v));
  assert.deepEqual(AC.qaProblems(Object.assign(QA(), { supabaseUrl: 'http://localhost:54321' })), [], 'a local stack is allowed');
});

test('analytics sends nothing in a QA or blocked environment, and production is unchanged', () => {
  const src = fs.readFileSync('analytics-core.js', 'utf8').replace('var MMAnalytics = {', 'var MMAnalytics = { _send: send,');
  for (const [cfg, expect] of [[null, AC.PRODUCTION.analyticsEndpoint], [AC.PRODUCTION, AC.PRODUCTION.analyticsEndpoint],
    [Object.freeze(QA()), null], [AC.BLOCKED, null]]) {
    const calls = [];
    const ctx = { console, fetch: (u, o) => { calls.push({ u, key: o.headers.apikey }); return Promise.resolve(); } };
    ctx.window = ctx; ctx.globalThis = ctx;
    if (cfg) ctx.MMAppConfig = { current: () => cfg };
    vm.createContext(ctx); vm.runInContext(src, ctx);
    const sent = ctx.MMAnalytics._send({ event: 'landing_view' });
    if (expect) { assert.equal(sent, true); assert.equal(calls[0].u, expect); assert.equal(calls[0].key, AC.PRODUCTION.supabaseAnonKey); }
    else { assert.equal(sent, false); assert.equal(calls.length, 0); }
  }
});

test('the banner shows only outside production', () => {
  const doc = () => { const kids = []; return { body: { appendChild: (e) => kids.push(e) }, kids,
    getElementById: (id) => kids.find((k) => k.id === id) || null,
    createElement: () => ({ style: {}, setAttribute() {}, id: '', textContent: '' }) }; };
  const load = (hostname, qa) => {
    const ctx = { console: { warn() {}, error() {} } }; ctx.window = ctx; ctx.location = { hostname }; if (qa) ctx.MM_QA_CONFIG = qa;
    vm.createContext(ctx); vm.runInContext(fs.readFileSync('app-config.js', 'utf8').replace(/typeof module !== 'undefined' && module\.exports/, 'false'), ctx);
    return ctx.MMAppConfig;
  };
  const d1 = doc(); assert.equal(load('musclemotivation.fit', QA()).showBanner(d1), false);
  const d2 = doc(); assert.equal(load('x.vercel.app', QA()).showBanner(d2), true);
  assert.match(d2.kids[0].textContent, /NOTHING IS CONNECTED/);
});

test('no page loads app-config.js or an overlay yet, and no overlay is committed', () => {
  for (const f of fs.readdirSync('.').filter((n) => n.endsWith('.html'))) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!s.includes('app-config'), f);
  }
  assert.equal(fs.existsSync('app-config.qa.js'), false);
});

test('preflight: the server variable list is exactly what api/ reads', () => {
  const vars = new Set();
  for (const f of fs.readdirSync('api').filter((n) => n.endsWith('.js'))) {
    for (const m of fs.readFileSync(path.join('api', f), 'utf8').matchAll(/process\.env\.([A-Z_]+)/g)) vars.add(m[1]);
  }
  assert.deepEqual([...vars].sort(), [...PF.SERVER_VARS].sort());
});

const jwt = (ref) => 'x.' + Buffer.from(JSON.stringify({ ref, role: 'service_role' })).toString('base64url') + '.sig';
const goodEnv = () => ({ MM_ENVIRONMENT: 'qa', SUPABASE_URL: QA_URL, SUPABASE_ANON_KEY: 'sb_publishable_SYNTHETIC_QA',
  SUPABASE_SERVICE_ROLE_KEY: jwt('abcdefghijklmnopqrst'), AI_FOOD_DAILY_LIMIT: '0', SITE_URL: 'https://qa.vercel.app',
  ROUTINE_ADMIN_USER_IDS: '00000000-0000-4000-8000-000000000001', STRIPE_PUBLISHABLE_KEY: 'pk_test_synthetic' });

test('preflight: a clean synthetic QA environment passes; each unsafe value fails with its own check', () => {
  const fails = (env) => PF.checkServerEnv(env).filter((r) => !r.ok).map((r) => r.id);
  assert.deepEqual(fails(goodEnv()), []);
  const cases = {
    'identity.environment': { MM_ENVIRONMENT: 'production' },
    'database.not_production': { SUPABASE_URL: AC.PRODUCTION.supabaseUrl },
    'database.anon_not_production': { SUPABASE_ANON_KEY: AC.PRODUCTION.supabaseAnonKey },
    'database.service_role_scoped': { SUPABASE_SERVICE_ROLE_KEY: jwt(AC.PRODUCTION_REF) },
    'secrets.absent.ANTHROPIC_API_KEY': { ANTHROPIC_API_KEY: 'synthetic' },
    'secrets.absent.USDA_API_KEY': { USDA_API_KEY: 'synthetic' },
    'secrets.absent.STRIPE_SECRET_KEY': { STRIPE_SECRET_KEY: 'sk_test_x' },
    'payments.publishable_test_only': { STRIPE_PUBLISHABLE_KEY: 'pk_live_x' },
    'ai.daily_limit_zero': { AI_FOOD_DAILY_LIMIT: '30' },
    'identity.site_url': { SITE_URL: 'https://musclemotivation.fit' },
    'accounts.synthetic_admins': { ROUTINE_ADMIN_USER_IDS: '9daedcaa-e007-488f-8a4d-17957361b10e' }
  };
  for (const [id, patch] of Object.entries(cases)) assert.ok(fails(Object.assign(goodEnv(), patch)).includes(id), id);
  assert.ok(fails(Object.assign(goodEnv(), { OTHER: 'sk_live_abc' })).includes('payments.no_live_value.OTHER'));
});

test('preflight: the repository holds production defaults; the overlay check ties client to server', () => {
  assert.deepEqual(PF.checkRepository(__dirname).filter((r) => !r.ok), []);
  const blocked = PF.checkOverlay(QA(), 'muscle-motivation-git-qa.vercel.app', goodEnv());
  assert.equal(blocked.find((r) => r.id === 'client.overlay_resolves').ok, false, 'no reviewed QA host exists yet');
  assert.equal(blocked.find((r) => r.id === 'client.same_project_as_server').ok, true);
  assert.equal(blocked.find((r) => r.id === 'client.production_host_ignores_overlay').ok, true);
});

test('preflight CLI: never prints a secret value', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'qa-pf-'));
  const envFile = path.join(dir, 'qa.env');
  const secret = 'sk_live_SYNTHETIC_DO_NOT_PRINT';
  fs.writeFileSync(envFile, Object.entries(Object.assign(goodEnv(), { STRIPE_SECRET_KEY: secret })).map(([k, v]) => k + '=' + v).join('\n'));
  const r = require('node:child_process').spawnSync(process.execPath, ['scripts/qa-preflight.js', '--env-file', envFile], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(r.status, 1);
  assert.ok(!(r.stdout + r.stderr).includes(secret));
  assert.ok(!(r.stdout + r.stderr).includes('SYNTHETIC_QA'));
  assert.match(r.stdout, /FAIL {2}secrets\.absent\.STRIPE_SECRET_KEY/);
});
