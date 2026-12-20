/* app-config.test.js — the environment boundary (browser and server) and the QA preflight (roadmap 4.5-I,
 * owner rounds 3 and 4, 2026-12-17). Synthetic values only: no real QA project exists and none is contacted. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const AC = require('./app-config.js');
const ENV = require('./api/_environment.js');
const PF = require('./scripts/qa-preflight.js');

const QA_HOST = 'muscle-motivation-qa.vercel.app';           // a synthetic QA host (not reviewed: QA_HOSTS is empty)
const QA_URL = 'https://abcdefghijklmnopqrst.supabase.co';   // synthetic 20-char ref
const QA = () => ({ environment: 'qa', supabaseUrl: QA_URL, supabaseAnonKey: 'sb_publishable_SYNTHETIC_QA', analyticsEndpoint: null,
  paymentsEnabled: false, aiEnabled: false, banner: 'QA PREVIEW · synthetic data only', hosts: [QA_HOST] });
// A copy of the module with one reviewed QA host, as a QA branch would have it.
function withQaHost(host) {
  const src = fs.readFileSync('app-config.js', 'utf8').replace('var QA_HOSTS = Object.freeze([]);', 'var QA_HOSTS = Object.freeze([' + JSON.stringify(host) + ']);');
  const m = { exports: {} };
  vm.runInNewContext(src, { module: m, URL, console });
  return m.exports;
}

test('production defaults are exactly today\'s values in app-config.js, supabase.js, analytics-core.js and vercel.json', () => {
  const sb = fs.readFileSync('supabase.js', 'utf8');
  assert.ok(sb.includes(`supabaseUrl: '${AC.PRODUCTION.supabaseUrl}'`), 'supabase.js URL literal');
  assert.ok(sb.includes(`supabaseAnonKey: '${AC.PRODUCTION.supabaseAnonKey}'`), 'supabase.js key literal');
  assert.ok(sb.includes(`if (host === '${AC.PRODUCTION_HOSTS[0]}' || host === '${AC.PRODUCTION_HOSTS[1]}') {`), 'supabase.js production hosts');
  const an = fs.readFileSync('analytics-core.js', 'utf8');
  assert.ok(an.includes(`var ENDPOINT = '${AC.PRODUCTION.analyticsEndpoint}';`));
  assert.ok(an.includes(`var PUBLISHABLE_KEY = '${AC.PRODUCTION.supabaseAnonKey}';`));
  assert.ok(an.includes(`var PRODUCTION_HOSTS = ${JSON.stringify([...AC.PRODUCTION_HOSTS]).replace(/"/g, "'").replace(',', ', ')};`));
  const csp = fs.readFileSync('vercel.json', 'utf8');
  assert.ok(csp.includes(`connect-src 'self' ${AC.PRODUCTION.supabaseUrl} wss://${AC.PRODUCTION_REF}.supabase.co `));
  assert.equal(AC.PRODUCTION.environment, 'production');
  assert.ok(Object.isFrozen(AC.PRODUCTION) && Object.isFrozen(AC.QA_HOSTS) && Object.isFrozen(AC.DISABLED));
  assert.deepEqual([...AC.QA_HOSTS], [], 'no QA host exists until the owner approves one');
  assert.equal(ENV.PRODUCTION_REF, AC.PRODUCTION_REF);
  // No other file carries the production key or creates a client of its own.
  const own = new Set(['app-config.js', 'supabase.js', 'analytics-core.js']);
  for (const f of fs.readdirSync('.').filter((n) => /\.(js|html)$/.test(n) && !/\.test\.js$/.test(n) && !own.has(n))) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!s.includes(AC.PRODUCTION.supabaseAnonKey), f + ' holds the production key');
    assert.ok(!/supabase\.createClient\(/.test(s), f + ' creates its own client');
  }
});

test('resolve: production hosts are always production, even with a QA overlay present', () => {
  for (const h of AC.PRODUCTION_HOSTS) {
    for (const v of [h, h.toUpperCase(), h + '.']) {
      const r = AC.resolve({ hostname: v, qa: QA() });
      assert.equal(r.config, AC.PRODUCTION, v);
      assert.equal(r.qaIgnored, true);
      assert.equal(AC.resolve({ hostname: v }).config, AC.PRODUCTION);
    }
  }
});

test('resolve: every non-production host without a valid overlay is DISABLED, never production', () => {
  const hosts = ['', 'localhost', '127.0.0.1', 'muscle-motivation-git-feat-x-effinett.vercel.app', 'example.com',
    'musclemotivation.fit.evil.example', 'evilmusclemotivation.fit', 'www.musclemotivation.fit.vercel.app', 'xn--musclemotivation-xyz.fit',
    'musclemotivation.fit:443', 'musclemotivation.fit/x', 'muscle motivation.fit', 'musclemotivation.fit..', null, undefined, 7];
  for (const h of hosts) {
    const r = AC.resolve({ hostname: h });
    assert.equal(r.config, AC.DISABLED, String(h));
    assert.equal(r.config.environment, 'disabled');
    for (const k of ['supabaseUrl', 'supabaseAnonKey', 'analyticsEndpoint']) assert.equal(r.config[k], null);
    assert.equal(r.config.paymentsEnabled, false);
    assert.equal(r.config.aiEnabled, false);
  }
});

test('resolve: an overlay is used only on a reviewed QA host that it names itself', () => {
  for (const h of [QA_HOST, 'localhost', 'evil.example']) {
    const r = AC.resolve({ hostname: h, qa: QA() });
    assert.equal(r.config, AC.DISABLED, h + ': QA_HOSTS is empty');
    assert.match(r.problems[0], /not a reviewed QA host/);
  }
  const Q = withQaHost(QA_HOST);
  const ok = Q.resolve({ hostname: QA_HOST, qa: QA() });
  assert.equal(ok.reason, 'qa_host');
  assert.equal(ok.config.environment, 'qa');
  assert.equal(ok.config.supabaseUrl, QA_URL);
  assert.ok(Object.isFrozen(ok.config) && Object.isFrozen(ok.config.hosts));
  // Mismatched: a reviewed host, but the overlay was made for another host.
  const other = Q.resolve({ hostname: QA_HOST, qa: Object.assign(QA(), { hosts: ['muscle-motivation-qa2.vercel.app'] }) });
  assert.equal(other.reason, 'invalid_qa');
  assert.match(other.problems[0], /the overlay is for/);
  // Partial or invalid overlay on the reviewed host: disabled, never production.
  for (const patch of [{ supabaseAnonKey: '' }, { aiEnabled: true }, { hosts: [] }, { environment: 'production' }]) {
    assert.equal(Q.resolve({ hostname: QA_HOST, qa: Object.assign(QA(), patch) }).config.environment, 'disabled', JSON.stringify(patch));
  }
  const partial = QA(); delete partial.banner;
  assert.equal(Q.resolve({ hostname: QA_HOST, qa: partial }).config.environment, 'disabled');
  // The resolved config is a copy: later changes to the overlay object cannot redirect the page.
  const live = QA(); const r = Q.resolve({ hostname: QA_HOST, qa: live }); live.supabaseUrl = AC.PRODUCTION.supabaseUrl;
  assert.equal(r.config.supabaseUrl, QA_URL);
});

test('qaProblems: every unsafe overlay is refused', () => {
  assert.deepEqual(AC.qaProblems(QA()), []);
  const bad = {
    'production URL': { supabaseUrl: AC.PRODUCTION.supabaseUrl },
    'production URL in a longer host': { supabaseUrl: 'https://abcdefghijklmnopqrst.supabase.co.' + AC.PRODUCTION_REF + '.example' },
    'credentials in the URL': { supabaseUrl: 'https://' + AC.PRODUCTION_REF + '.supabase.co@abcdefghijklmnopqrst.supabase.co' },
    'a port': { supabaseUrl: 'https://abcdefghijklmnopqrst.supabase.co:8443' },
    'backslash trick': { supabaseUrl: 'https:\\\\abcdefghijklmnopqrst.supabase.co' },
    'not a URL': { supabaseUrl: 'abcdefghijklmnopqrst.supabase.co' },
    'other host': { supabaseUrl: 'https://qa.example.com' },
    'http supabase': { supabaseUrl: 'http://abcdefghijklmnopqrst.supabase.co' },
    'production key': { supabaseAnonKey: AC.PRODUCTION.supabaseAnonKey },
    'no key': { supabaseAnonKey: '' },
    'analytics on': { analyticsEndpoint: AC.PRODUCTION.analyticsEndpoint },
    'payments on': { paymentsEnabled: true },
    'payments truthy': { paymentsEnabled: 0 },
    'ai on': { aiEnabled: true },
    'no banner': { banner: '' },
    'banner without synthetic': { banner: 'QA build' },
    'wrong environment': { environment: 'production' },
    'no hosts': { hosts: [] },
    'hosts not a list': { hosts: QA_HOST },
    'a production host listed': { hosts: [QA_HOST, 'musclemotivation.fit'] },
    'an upper-case host': { hosts: [QA_HOST.toUpperCase()] },
    'a host with a path': { hosts: [QA_HOST + '/x'] }
  };
  for (const [name, patch] of Object.entries(bad)) assert.ok(AC.qaProblems(Object.assign(QA(), patch)).length > 0, name);
  assert.ok(AC.qaProblems(Object.assign(QA(), { extra: 1 })).length > 0, 'extra key');
  for (const v of [null, [], 'qa', 7]) assert.ok(AC.qaProblems(v).length > 0, String(v));
  assert.deepEqual(AC.qaProblems(Object.assign(QA(), { supabaseUrl: 'http://localhost' })), [], 'a local stack is allowed');
});

test('analytics sends nothing outside production, and production is unchanged', () => {
  const src = fs.readFileSync('analytics-core.js', 'utf8').replace('var MMAnalytics = {', 'var MMAnalytics = { _send: send,');
  const cases = [[null, 'musclemotivation.fit', AC.PRODUCTION.analyticsEndpoint], [null, 'www.musclemotivation.fit', AC.PRODUCTION.analyticsEndpoint],
    [null, 'localhost', null], [null, 'x.vercel.app', null], [null, '', null],
    [AC.PRODUCTION, 'musclemotivation.fit', AC.PRODUCTION.analyticsEndpoint], [Object.freeze(QA()), QA_HOST, null], [AC.DISABLED, 'x', null]];
  for (const [cfg, hostname, expect] of cases) {
    const calls = [];
    const ctx = { console, location: { hostname }, fetch: (u, o) => { calls.push({ u, key: o.headers.apikey }); return Promise.resolve(); } };
    ctx.window = ctx; ctx.globalThis = ctx;
    if (cfg) ctx.MMAppConfig = { current: () => cfg };
    vm.createContext(ctx); vm.runInContext(src, ctx);
    const sent = ctx.MMAnalytics._send({ event: 'landing_view' });
    if (expect) { assert.equal(sent, true); assert.equal(calls[0].u, expect); assert.equal(calls[0].key, AC.PRODUCTION.supabaseAnonKey); }
    else { assert.equal(sent, false, hostname); assert.equal(calls.length, 0); }
  }
});

test('the banner shows only outside production', () => {
  const doc = () => { const kids = []; return { body: { appendChild: (e) => kids.push(e) }, kids,
    getElementById: (id) => kids.find((k) => k.id === id) || null,
    createElement: () => ({ style: {}, setAttribute() {}, id: '', textContent: '' }) }; };
  const load = (hostname, qa) => {
    const ctx = { console: { warn() {}, error() {} }, URL }; ctx.window = ctx; ctx.location = { hostname }; if (qa) ctx.MM_QA_CONFIG = qa;
    vm.createContext(ctx); vm.runInContext(fs.readFileSync('app-config.js', 'utf8').replace(/typeof module !== 'undefined' && module\.exports/, 'false'), ctx);
    return ctx.MMAppConfig;
  };
  const d1 = doc(); assert.equal(load('musclemotivation.fit', QA()).showBanner(d1), false);
  const d2 = doc(); assert.equal(load('x.vercel.app', QA()).showBanner(d2), true);
  assert.match(d2.kids[0].textContent, /NOT CONNECTED/);
  const d3 = doc(); assert.equal(load('localhost').showBanner(d3), true, 'no overlay at all: disabled and labelled');
});

test('every page that can be changed loads app-config.js before supabase.js; calculator.html is untouched', () => {
  let n = 0;
  for (const f of fs.readdirSync('.').filter((x) => x.endsWith('.html'))) {
    const s = fs.readFileSync(f, 'utf8');
    const sb = s.indexOf('<script src="supabase.js"></script>');
    if (f === 'calculator.html') { assert.ok(!s.includes('app-config'), 'calculator.html is never modified (AGENTS.md §3)'); continue; }
    if (sb === -1) { assert.ok(!s.includes('app-config'), f); continue; }
    const ac = s.indexOf('<script src="app-config.js"></script>');
    assert.ok(ac !== -1 && ac < sb, f + ' loads app-config.js before supabase.js');
    assert.ok(!s.includes('app-config.qa'), f + ' must not reference a QA overlay on main');
    n++;
  }
  assert.equal(n, 18);
  assert.equal(fs.existsSync('app-config.qa.js'), false);
  assert.equal(fs.existsSync('app-config.qa.json'), false);
});

/* ── The server's own identity (api/_environment.js) ───────────────────── */

const jwt = (ref) => 'x.' + Buffer.from(JSON.stringify({ ref, role: 'service_role' })).toString('base64url') + '.sig';

const PROD = () => ({ VERCEL_ENV: 'production', SUPABASE_URL: AC.PRODUCTION.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: jwt(AC.PRODUCTION_REF), STRIPE_SECRET_KEY: 'sk_live_x' });

// Owner correction 2026-12-18: the production endpoint is pinned, and fixtures never widen it.
test('server: production accepts only the verified production endpoint, never an arbitrary HTTPS host', () => {
  assert.equal(ENV.PRODUCTION_URL, AC.PRODUCTION.supabaseUrl, 'the server pin is the URL the live app already uses');
  assert.equal(ENV.PRODUCTION_URL, 'https://' + AC.PRODUCTION_REF + '.supabase.co');
  for (const url of ['https://example.supabase.co', 'https://db.test', 'https://sb.test', 'https://api.example.com',
    'https://db.musclemotivation.fit', 'https://' + AC.PRODUCTION_REF + '.supabase.co.attacker.test',
    'https://' + AC.PRODUCTION_REF + '.supabase.in', 'https://x' + AC.PRODUCTION_REF + '.supabase.co',
    'https://' + AC.PRODUCTION_REF.slice(1) + '.supabase.co', 'http://' + AC.PRODUCTION_REF + '.supabase.co',
    'https://user@' + AC.PRODUCTION_REF + '.supabase.co', AC.PRODUCTION.supabaseUrl + '?x=1', AC.PRODUCTION.supabaseUrl + '#x', ' ']) {
    const e = ENV.serverEnvironment(Object.assign(PROD(), { SUPABASE_URL: url }));
    assert.equal(e.name, 'disabled', url);
    assert.match(e.reason, /not the verified production endpoint/, url);
  }
});

// Owner review 2026-12-18: the pin is the exact string, with at most one trailing "/". A URL parser normalizes
// many spellings to the same host (an explicit :443, letter case, whitespace, "?", "#", "/.", "\\", "%76"…); every
// one of those is a different configured value and is refused, in production and in QA alike.
test('server: the pinned endpoint is matched exactly — only an optional trailing slash, no URL normalization', () => {
  const P = AC.PRODUCTION.supabaseUrl, H = AC.PRODUCTION_REF + '.supabase.co';
  assert.equal(P, 'https://' + H);
  for (const ok of [P, P + '/']) assert.equal(ENV.serverEnvironment(Object.assign(PROD(), { SUPABASE_URL: ok })).name, 'production', ok);
  const variants = [
    P + ':443', P + ':443/', P + ':0443', P + ':', P + ':8443',                       // ports, the default one included
    'HTTPS://' + H, 'https://' + H.toUpperCase(), 'Https://' + H, 'https://' + H.replace('i', 'I'),  // case
    ' ' + P, P + ' ', P + '\n', P + '\t', P + '\r\n', '\t' + P, P.replace('://', ':// '),          // whitespace and controls
    P + '?', P + '#', P + '/?', P + '/#', P + '//', P + '/.', P + '/./', P + '/..', P + '/rest/v1',  // query, fragment, path
    'https:\\\\' + H, 'https:/' + H, 'https:' + H, 'https:///' + H, P.replace('//', '\\\\'),         // slashes
    'https://' + H + '.', 'https://' + H.replace('v', '%76'), 'https://www.' + H, 'https://' + H + '@evil.test',
    'https://user@' + H, 'https://:@' + H, 'wss://' + H, 'http://' + H, '//' + H, H,
    P + '\u0000', '\ufeff' + P, P.replace('.', '\u3002'), P + '\u200b',                     // invisible and lookalike characters
  ];
  for (const url of variants) {
    const e = ENV.serverEnvironment(Object.assign(PROD(), { SUPABASE_URL: url }));
    assert.equal(e.name, 'disabled', JSON.stringify(url));
    assert.match(e.reason, /not the verified production endpoint/, JSON.stringify(url));
  }
  // The rule itself, independent of the environment.
  assert.equal(ENV.exactEndpoint(P, H), true);
  assert.equal(ENV.exactEndpoint(P + '/', H), true);
  assert.equal(ENV.exactEndpoint(P + ':443', H), false);
  for (const bad of [undefined, null, 1, {}, [P]]) assert.equal(ENV.exactEndpoint(bad, H), false, String(bad));
  assert.equal(ENV.exactEndpoint(P, ''), false);
  // QA follows the same exact rule for its own project.
  const qaOk = { VERCEL_ENV: 'preview', MM_ENVIRONMENT: 'qa', MM_QA_PROJECT_REF: 'abcdefghijklmnopqrst', SUPABASE_URL: QA_URL,
    SUPABASE_SERVICE_ROLE_KEY: jwt('abcdefghijklmnopqrst') };
  assert.equal(ENV.serverEnvironment(qaOk).name, 'qa');
  assert.equal(ENV.serverEnvironment(Object.assign({}, qaOk, { SUPABASE_URL: QA_URL + '/' })).name, 'qa');
  for (const url of [QA_URL + ':443', QA_URL.toUpperCase().replace('HTTPS', 'https'), QA_URL + '?', QA_URL + '#', ' ' + QA_URL, QA_URL + '\n', QA_URL + '/.']) {
    assert.equal(ENV.serverEnvironment(Object.assign({}, qaOk, { SUPABASE_URL: url })).name, 'disabled', JSON.stringify(url));
  }
});

test('server: decoded key claims are a consistency check, never cryptographic verification', () => {
  // The guard reads a JWT's ref claim WITHOUT checking its signature, so it refuses a key pasted from the
  // wrong project, but a forged claim is not detected here: Supabase verifies the key against the pinned host.
  assert.equal(ENV.decodedJwtRef(jwt(AC.PRODUCTION_REF)), AC.PRODUCTION_REF);
  assert.equal(ENV.decodedJwtRef('x.' + Buffer.from(JSON.stringify({ ref: AC.PRODUCTION_REF })).toString('base64url') + '.not-a-signature'), AC.PRODUCTION_REF,
    'the signature is not read: a decoded claim is not proof of origin');
  assert.equal(ENV.decodedJwtRef('sb_secret_x'), null, 'a non-JWT key carries no claim');
  assert.equal(ENV.jwtRef, undefined, 'no helper whose name suggests verification');
  // Production does not rely on the claim for its endpoint: a production-claim key with another host is refused.
  assert.equal(ENV.serverEnvironment(Object.assign(PROD(), { SUPABASE_URL: 'https://api.example.com' })).name, 'disabled');
  const reasons = [ENV.serverEnvironment(Object.assign(PROD(), { SUPABASE_SERVICE_ROLE_KEY: jwt('abcdefghijklmnopqrst') })).reason];
  assert.ok(reasons.every((r) => /decoded ref claim/.test(r) && /unverified/.test(r)), reasons.join(' | '));
  assert.doesNotMatch(require('fs').readFileSync(require('path').join(__dirname, 'api/_environment.js'), 'utf8'), /provabl/i, 'no wording that claims proof');
});

test('server: production needs explicit identity; absent or malformed metadata is never production', () => {
  const prodVars = PROD();
  assert.equal(ENV.serverEnvironment(prodVars).name, 'production');
  assert.equal(ENV.serverEnvironment(Object.assign(prodVars, { MM_ENVIRONMENT: 'production' })).name, 'production');
  assert.equal(ENV.serverEnvironment(Object.assign(PROD(), { SUPABASE_URL: AC.PRODUCTION.supabaseUrl + '/' })).name, 'production', 'a trailing slash is the same URL');
  assert.equal(ENV.serverEnvironment(Object.assign(PROD(), { SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' })).name, 'production', 'a non-JWT key cannot be read, the URL decides');
  // Owner correction 2026-12-17: no production fallback from absent or malformed metadata.
  for (const patch of [{ VERCEL_ENV: undefined }, { VERCEL_ENV: '' }, { VERCEL_ENV: null }, { VERCEL_ENV: 'Production' }, { VERCEL_ENV: 'production ' },
    { VERCEL_ENV: 'staging' }, { MM_ENVIRONMENT: 'prod' }, { MM_ENVIRONMENT: 'qa' }]) {
    const env = Object.assign(PROD(), patch);
    if (patch.VERCEL_ENV === undefined && 'VERCEL_ENV' in patch) delete env.VERCEL_ENV;
    assert.equal(ENV.serverEnvironment(env).name, 'disabled', JSON.stringify(patch));
  }
  assert.equal(ENV.serverEnvironment({}).name, 'disabled', 'no metadata at all');
  assert.equal(ENV.allows('payments', {}).ok, false);
  // Production metadata with credentials that are not production's: never production.
  for (const patch of [{ SUPABASE_URL: QA_URL }, { SUPABASE_URL: 'https://zzzzzzzzzzzzzzzzzzzz.supabase.co' },
    { SUPABASE_URL: AC.PRODUCTION.supabaseUrl + '/rest' }, { SUPABASE_URL: AC.PRODUCTION.supabaseUrl + ':8443' }, { SUPABASE_URL: 'not a url' },
    { SUPABASE_SERVICE_ROLE_KEY: jwt('abcdefghijklmnopqrst') }, { SUPABASE_SERVICE_ROLE_KEY: 'eyJ.garbage.sig' },
    { MM_QA_PROJECT_REF: 'abcdefghijklmnopqrst' }]) {
    assert.equal(ENV.serverEnvironment(Object.assign(PROD(), patch)).name, 'disabled', JSON.stringify(patch));
  }
  assert.equal(ENV.STRICT_UNSET, undefined, 'the absent-means-production switch is gone');
  // No SUPABASE_URL at all: still production, and the route's own configuration check answers (as before).
  const noUrl = PROD(); delete noUrl.SUPABASE_URL;
  assert.equal(ENV.serverEnvironment(noUrl).name, 'production');
  for (const v of ['preview', 'development']) {
    const e = ENV.serverEnvironment(Object.assign(PROD(), { VERCEL_ENV: v }));
    assert.equal(e.name, 'disabled', v + ' with inherited production variables');
  }
  for (const env of [{ VERCEL_ENV: 'staging' }, { MM_ENVIRONMENT: 'QA' }, { MM_ENVIRONMENT: 'prod' },
    { VERCEL_ENV: 'production', MM_ENVIRONMENT: 'qa', SUPABASE_URL: QA_URL }]) {
    assert.equal(ENV.serverEnvironment(env).name, 'disabled', JSON.stringify(env));
  }
});

test('server: a QA identity must be explicit, complete and non-production, and may never pay, call paid AI or external APIs', () => {
  const qa = { VERCEL_ENV: 'preview', MM_ENVIRONMENT: 'qa', MM_QA_PROJECT_REF: 'abcdefghijklmnopqrst', SUPABASE_URL: QA_URL,
    SUPABASE_SERVICE_ROLE_KEY: jwt('abcdefghijklmnopqrst'), SUPABASE_ANON_KEY: 'sb_publishable_SYNTHETIC_QA' };
  assert.equal(ENV.serverEnvironment(qa).name, 'qa');
  assert.equal(ENV.serverEnvironment(Object.assign({}, qa, { VERCEL_ENV: 'development' })).name, 'qa');
  assert.equal(ENV.serverEnvironment(Object.assign({}, qa, { SUPABASE_ANON_KEY: jwt('abcdefghijklmnopqrst') })).name, 'qa');
  const cases = {
    // missing or unknown deployment / credential identity
    'VERCEL_ENV absent': { VERCEL_ENV: '' }, 'MM_QA_PROJECT_REF missing': { MM_QA_PROJECT_REF: '' },
    'MM_QA_PROJECT_REF malformed': { MM_QA_PROJECT_REF: 'ABCDEFGHIJKLMNOPQRST' }, 'MM_QA_PROJECT_REF is production': { MM_QA_PROJECT_REF: AC.PRODUCTION_REF },
    'service key missing': { SUPABASE_SERVICE_ROLE_KEY: '' }, 'service key not readable': { SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' },
    'service key garbage JWT': { SUPABASE_SERVICE_ROLE_KEY: 'a.b.c' },
    // mismatched identity
    'service key of another project': { SUPABASE_SERVICE_ROLE_KEY: jwt('zzzzzzzzzzzzzzzzzzzz') },
    'URL of another project': { SUPABASE_URL: 'https://zzzzzzzzzzzzzzzzzzzz.supabase.co' },
    'anon key of another project': { SUPABASE_ANON_KEY: jwt('zzzzzzzzzzzzzzzzzzzz') },
    // production endpoints
    'URL is production': { SUPABASE_URL: AC.PRODUCTION.supabaseUrl }, 'service key is production': { SUPABASE_SERVICE_ROLE_KEY: jwt(AC.PRODUCTION_REF) },
    'anon key is production': { SUPABASE_ANON_KEY: jwt(AC.PRODUCTION_REF) },
    'URL smuggles production': { SUPABASE_URL: 'https://' + AC.PRODUCTION_REF + '.supabase.co@' + QA_URL.slice(8) },
    'URL with a port': { SUPABASE_URL: QA_URL + ':8443' }, 'URL over http': { SUPABASE_URL: 'http://abcdefghijklmnopqrst.supabase.co' },
    'URL with a path': { SUPABASE_URL: QA_URL + '/rest/v1' }, 'URL empty': { SUPABASE_URL: '' },
    'SITE_URL is production': { SITE_URL: 'https://www.musclemotivation.fit/' },
  };
  // unsafe overlays: any production-only secret in a QA deployment
  for (const k of ENV.PRODUCTION_ONLY) cases[k + ' present'] = { [k]: 'synthetic' };
  for (const [why, patch] of Object.entries(cases)) {
    assert.equal(ENV.serverEnvironment(Object.assign({}, qa, patch)).name, 'disabled', why);
  }
  for (const cap of ['payments', 'ai', 'external']) assert.equal(ENV.allows(cap, qa).ok, false, cap);
  for (const cap of ['database', 'logs']) assert.equal(ENV.allows(cap, qa).ok, true, cap);
  for (const cap of ['database', 'payments', 'ai', 'external', 'logs']) assert.equal(ENV.allows(cap, PROD()).ok, true, 'production: ' + cap);
});

test('server: every route checks its environment first, with the right capability', () => {
  const expected = { 'ai-food-parse': 'ai', 'client-error': 'logs', 'create-checkout-session': 'payments', 'customer-portal': 'payments',
    'nutrition-write': 'database', 'program-guide': 'database', 'routine-admin': 'database', 'stripe-webhook': 'payments',
    'usda-barcode': 'external', 'usda-food': 'external', 'usda-search': 'external' };
  const routes = fs.readdirSync('api').filter((f) => f.endsWith('.js') && !f.startsWith('_')).map((f) => f.slice(0, -3));
  assert.deepEqual(routes.sort(), Object.keys(expected).sort(), 'a new route must be added here with its capability');
  for (const r of routes) {
    const s = fs.readFileSync(path.join('api', r + '.js'), 'utf8');
    const open = /(?:module\.exports = async (?:function handler)?\(req, res\)(?: =>)? \{|const handler = async \(req, res\) => \{)\n/.exec(s);
    assert.ok(open, r);
    const first = s.slice(open.index + open[0].length).split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('//'));
    assert.equal(first, "if (!allowRoute(res, '" + expected[r] + "')) return;", r + ' guards first');
    assert.match(s, /^const \{ allowRoute \} = require\('\.\/_environment'\);$/m, r);
  }
});

test('server: a disabled deployment answers 503 before the route reads anything', async () => {
  const saved = Object.assign({}, process.env);
  try {
    process.env.VERCEL_ENV = 'preview';
    delete process.env.MM_ENVIRONMENT;
    for (const r of ['create-checkout-session', 'ai-food-parse', 'usda-search', 'nutrition-write']) {
      delete require.cache[require.resolve('./api/' + r + '.js')];
      const handler = require('./api/' + r + '.js');
      const res = { headers: {}, statusCode: 0, body: null, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
      let touched = false;
      const req = new Proxy({ method: 'POST', headers: {} }, { get(t, k) { if (k !== 'method') touched = touched || k === 'body'; return t[k]; } });
      await handler(req, res);
      assert.equal(res.statusCode, 503, r);
      assert.equal(touched, false, r + ' read the request body');
      assert.equal(res.headers['Cache-Control'], 'no-store');
      assert.ok(!JSON.stringify(res.body).includes('preview'), 'no environment detail in the response');
    }
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
    for (const r of ['create-checkout-session', 'ai-food-parse', 'usda-search', 'nutrition-write']) delete require.cache[require.resolve('./api/' + r + '.js')];
  }
});

/* ── The preflight ──────────────────────────────────────────────────────── */

test('preflight: the server variable list is exactly what api/ reads', () => {
  const vars = new Set();
  for (const f of fs.readdirSync('api').filter((n) => n.endsWith('.js'))) {
    for (const m of fs.readFileSync(path.join('api', f), 'utf8').matchAll(/process\.env\.([A-Z_]+)/g)) vars.add(m[1]);
    for (const m of fs.readFileSync(path.join('api', f), 'utf8').matchAll(/\benv\.([A-Z_]+)/g)) vars.add(m[1]);
  }
  assert.deepEqual([...vars].sort(), [...PF.SERVER_VARS, ...PF.ENVIRONMENT_VARS].sort());
});

const FIX = ['0f000000-0000-4000-8000-0000000000a1'];
const goodEnv = () => ({ MM_ENVIRONMENT: 'qa', MM_QA_PROJECT_REF: 'abcdefghijklmnopqrst', SUPABASE_URL: QA_URL, SUPABASE_ANON_KEY: 'sb_publishable_SYNTHETIC_QA',
  SUPABASE_SERVICE_ROLE_KEY: jwt('abcdefghijklmnopqrst'), AI_FOOD_DAILY_LIMIT: '0', SITE_URL: 'https://' + QA_HOST,
  ROUTINE_ADMIN_USER_IDS: FIX[0], STRIPE_PUBLISHABLE_KEY: 'pk_test_synthetic' });

test('preflight: a clean synthetic QA environment passes; each unsafe value fails with its own check', () => {
  const fails = (env, fixtures) => PF.checkServerEnv(env, fixtures === undefined ? FIX : fixtures).filter((r) => !r.ok).map((r) => r.id);
  assert.deepEqual(fails(goodEnv()), []);
  const cases = {
    'identity.environment': { MM_ENVIRONMENT: 'production' },
    'identity.server_resolves_qa': { SUPABASE_URL: AC.PRODUCTION.supabaseUrl },
    'database.not_production': { SUPABASE_URL: AC.PRODUCTION.supabaseUrl },
    'database.anon_not_production': { SUPABASE_ANON_KEY: AC.PRODUCTION.supabaseAnonKey },
    'database.service_role_scoped': { SUPABASE_SERVICE_ROLE_KEY: jwt(AC.PRODUCTION_REF) },
    'identity.qa_project_ref': { MM_QA_PROJECT_REF: '' },
    'identity.vercel_env_not_overridden': { VERCEL_ENV: 'preview' },
    'database.url_matches_ref': { MM_QA_PROJECT_REF: 'zzzzzzzzzzzzzzzzzzzz' },
    'secrets.absent.ANTHROPIC_API_KEY': { ANTHROPIC_API_KEY: 'synthetic' },
    'secrets.absent.USDA_API_KEY': { USDA_API_KEY: 'synthetic' },
    'secrets.absent.STRIPE_SECRET_KEY': { STRIPE_SECRET_KEY: 'sk_test_x' },
    'payments.publishable_test_only': { STRIPE_PUBLISHABLE_KEY: 'pk_live_x' },
    'ai.daily_limit_zero': { AI_FOOD_DAILY_LIMIT: '30' },
    'identity.site_url': { SITE_URL: 'https://musclemotivation.fit' }
  };
  for (const [id, patch] of Object.entries(cases)) assert.ok(fails(Object.assign(goodEnv(), patch)).includes(id), id);
  assert.ok(fails(Object.assign(goodEnv(), { OTHER: 'sk_live_abc' })).includes('payments.no_live_value.OTHER'));
  // The exact rule (owner review 2026-12-18): an explicit :443 or any other spelling of the QA URL fails preflight.
  for (const url of [QA_URL + ':443', QA_URL + '?', ' ' + QA_URL, QA_URL.toUpperCase().replace('HTTPS', 'https')]) {
    assert.ok(fails(Object.assign(goodEnv(), { SUPABASE_URL: url })).includes('database.url_matches_ref'), JSON.stringify(url));
  }
  assert.deepEqual(fails(Object.assign(goodEnv(), { SUPABASE_URL: QA_URL + '/' })), [], 'one trailing slash is the same URL');
  // A synthetic-looking UUID is not proof: only owner-approved fixture ids pass.
  assert.ok(fails(Object.assign(goodEnv(), { ROUTINE_ADMIN_USER_IDS: '00000000-0000-4000-8000-000000000001' })).includes('accounts.admins_are_approved_fixtures'));
  assert.ok(fails(goodEnv(), []).includes('accounts.admins_are_approved_fixtures'), 'nobody is approved yet');
  assert.ok(fails(goodEnv(), null).includes('accounts.fixture_list_readable'));
  assert.deepEqual(PF.approvedFixtures(), [], 'the committed list is empty until the owner approves QA accounts');
});

test('preflight: env files are parsed strictly (duplicates, malformed lines and quotes are failures, never skipped)', () => {
  assert.deepEqual(PF.parseEnv('A=1\nexport B="two"\n# c\n\nC=\'3\'\n'), { env: { A: '1', B: 'two', C: '3' }, problems: [] });
  assert.deepEqual(PF.parseEnv('A=1\nA=2').problems, ['A is defined more than once']);
  assert.equal(PF.parseEnv('A=1\nA=2').env.A, '1', 'the first value is kept; the duplicate is reported');
  assert.deepEqual(PF.parseEnv('just a line').problems, ['line 1 is not KEY=VALUE']);
  assert.deepEqual(PF.parseEnv('A="unbalanced').problems, ['A has an unbalanced quote']);
  assert.deepEqual(PF.parseEnv('1A=x\n-B=y').problems.length, 2);
  assert.deepEqual(PF.parseEnv('\uFEFFA=1').env, { A: '1' });
});

test('preflight: the overlay is data — strict JSON, no duplicate keys, an exact generated wrapper, never executed', () => {
  const json = JSON.stringify(QA());
  assert.deepEqual(PF.strictJson(json), QA());
  for (const bad of ['{"environment":"qa","environment":"production"}', '{"a":1} {"b":2}', '{"a":1,}', "{'a':1}", '{"a":1} // x',
    '\uFEFF{}', 'window.MM_QA_CONFIG = {}', '{"a":NaN}', '{"a":"\u0001"}', '[1,2', '']) {
    assert.throws(() => PF.strictJson(bad), bad);
  }
  const script = PF.overlayScript(json);
  assert.match(script, /^\/\* Generated by scripts\/qa-preflight\.js --emit-overlay/);
  assert.ok(script.endsWith('window.MM_QA_CONFIG = ' + json + ';\n'));
  const env = goodEnv();
  const ok = (r) => r.filter((x) => !x.ok).map((x) => x.id);
  assert.deepEqual(ok(PF.checkOverlay(json, QA_HOST, env, script)), ['client.overlay_resolves'], 'only the unreviewed host fails');
  assert.ok(ok(PF.checkOverlay(json, QA_HOST, env, script + 'fetch("//evil")')).includes('client.overlay_script_generated'));
  assert.ok(ok(PF.checkOverlay(json, QA_HOST, env, script.replace(QA_URL, AC.PRODUCTION.supabaseUrl))).includes('client.overlay_script_generated'));
  assert.deepEqual(ok(PF.checkOverlay('{"environment":"qa","environment":"qa"}', QA_HOST, env)), ['client.overlay_json']);
  assert.ok(ok(PF.checkOverlay(json, QA_HOST.toUpperCase(), env)).includes('client.host_exact'));
  assert.ok(ok(PF.checkOverlay(JSON.stringify(Object.assign(QA(), { supabaseUrl: 'https://zzzzzzzzzzzzzzzzzzzz.supabase.co' })), QA_HOST, env)).includes('client.same_project_as_server'));
  // The source never runs the overlay.
  assert.doesNotMatch(fs.readFileSync('scripts/qa-preflight.js', 'utf8'), /\bvm\b|\beval\(|new Function|require\(\s*overlay/);
});

test('preflight: the repository holds production defaults and every page uses the boundary', () => {
  assert.deepEqual(PF.checkRepository(__dirname).filter((r) => !r.ok), []);
});

test('preflight CLI: never prints a secret value', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'qa-pf-'));
  const envFile = path.join(dir, 'qa.env');
  const secret = 'sk_live_SYNTHETIC_DO_NOT_PRINT';
  fs.writeFileSync(envFile, Object.entries(Object.assign(goodEnv(), { STRIPE_SECRET_KEY: secret })).map(([k, v]) => k + '=' + v).join('\n') + '\nSTRIPE_SECRET_KEY=' + secret + '2');
  const jsonFile = path.join(dir, 'app-config.qa.json');
  fs.writeFileSync(jsonFile, JSON.stringify(QA()));
  const r = require('node:child_process').spawnSync(process.execPath, ['scripts/qa-preflight.js', '--env-file', envFile, '--overlay-json', jsonFile, '--host', QA_HOST], { encoding: 'utf8' });
  const emit = require('node:child_process').spawnSync(process.execPath, ['scripts/qa-preflight.js', '--emit-overlay', '--overlay-json', jsonFile], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(r.status, 1);
  assert.ok(!(r.stdout + r.stderr).includes(secret));
  assert.ok(!(r.stdout + r.stderr).includes('SYNTHETIC_QA'));
  assert.match(r.stdout, /FAIL {2}secrets\.absent\.STRIPE_SECRET_KEY/);
  assert.match(r.stdout, /FAIL {2}env_file\.format — STRIPE_SECRET_KEY is defined more than once/);
  assert.equal(emit.status, 0);
  assert.equal(emit.stdout, PF.overlayScript(JSON.stringify(QA())));
});

test('enforcement never coexists with the production compatibility diagnostic', () => {
  // The diagnostic (docs/security/production-compatibility-diagnostic.md) was a separate, temporary,
  // observational release (PR #222). This enforcing release replaces it: neither the diagnostic module, its
  // tests nor its hook may remain anywhere, and the guard stays the reviewed byte-for-byte copy.
  assert.equal(fs.existsSync('api/_compat-diagnostic.js'), false, 'remove api/_compat-diagnostic.js');
  assert.equal(fs.existsSync('compat-diagnostic.test.js'), false, 'remove compat-diagnostic.test.js');
  const sources = fs.readdirSync('api').filter((f) => f.endsWith('.js')).map((f) => 'api/' + f)
    .concat(fs.readdirSync('.').filter((f) => /\.(js|html)$/.test(f)));
  for (const f of sources) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/_compat-diagnostic|reportOnce\(|DIAGNOSTIC ONLY, NOT ENFORCEMENT/.test(src) || f === 'app-config.test.js', f + ' still carries the diagnostic');
  }
  const sha = require('node:crypto').createHash('sha256').update(fs.readFileSync('api/_environment.js')).digest('hex');
  assert.equal(sha, '8a90454c3d045bc4e03368df9c42cfcee77843ec17b2e1776cb47231c45d0af6', 'the reviewed guard changed');
});
