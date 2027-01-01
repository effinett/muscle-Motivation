#!/usr/bin/env node
/* scripts/qa-preflight.js — executable checklist before ANY isolated QA session (roadmap 4.5-I,
 * owner round 3, 2026-12-17). Read-only: it reads the repository and an env file the owner supplies,
 * changes nothing, calls nothing, and never prints a secret value (only variable names and verdicts).
 *
 *   node scripts/qa-preflight.js --env-file <path> --overlay-json <app-config.qa.json> [--overlay-script <app-config.qa.js>] --host <qa host>
 *   node scripts/qa-preflight.js --emit-overlay --overlay-json <app-config.qa.json>   # prints the only accepted app-config.qa.js
 *
 * Exit 0 only when every check passes. The env file is KEY=VALUE lines (the QA project's Preview
 * scope, exported by the owner). Checks are grouped: identity, database, server secrets, payments,
 * paid/external APIs, client overlay, repository state. Each failure names what to fix.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const AC = require('../app-config.js');
const ENV = require('../api/_environment.js');

// Variables the api/ routes read (re-derived by app-config.test.js from api/*.js, so a new one cannot be missed).
const SERVER_VARS = ['MM_FOLLOW_SECRET','MM_POSTAL_ADDRESS','MM_RATE_SECRET','MM_LEAD_ADMINS','MM_FROM','MM_GROWTH_MAIL','RESEND_API_KEY', 'AI_FOOD_DAILY_LIMIT', 'AI_FOOD_MODEL', 'ANTHROPIC_API_KEY', 'NUTRITION_WRITE_BOUNDARY',
  'ROUTINE_ADMIN_USER_IDS', 'SITE_URL', 'STRIPE_PRICE_FAT_LOSS', 'STRIPE_PRICE_GLUTE', 'STRIPE_PRICE_MEMBERSHIP',
  'STRIPE_PRICE_MUSCLE_GAIN', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
  'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_URL', 'USDA_API_KEY', 'VERCEL_GIT_COMMIT_SHA'];
// Must be ABSENT in QA: their presence alone lets a route spend money or reach a paid/external service.
const MUST_BE_ABSENT = ['MM_FOLLOW_SECRET','RESEND_API_KEY','MM_GROWTH_MAIL', 'ANTHROPIC_API_KEY', 'USDA_API_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_FAT_LOSS', 'STRIPE_PRICE_GLUTE', 'STRIPE_PRICE_MEMBERSHIP', 'STRIPE_PRICE_MUSCLE_GAIN'];
// QA accounts are never recognised by their shape: a UUID that looks synthetic proves nothing. Only ids the
// owner listed in scripts/qa-fixture-accounts.json (reviewed, synthetic, created in the QA project) count.
const FIXTURE_FILE = path.join(__dirname, 'qa-fixture-accounts.json');
// Read by api/_environment.js (the server's own identity check), not through process.env.<NAME>.
const ENVIRONMENT_VARS = ['MM_ENVIRONMENT', 'MM_QA_PROJECT_REF', 'VERCEL_ENV'];

// parseEnv(text) → { env, problems }. KEY=VALUE lines (optionally `export KEY=VALUE`), '#' comments and
// blank lines. Anything else is a problem, never skipped: a duplicate key, a malformed line, an unbalanced
// quote. Values are never echoed.
function parseEnv(text) {
  const env = {}, problems = [];
  String(text).replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!m) { problems.push('line ' + (i + 1) + ' is not KEY=VALUE'); return; }
    let v = m[2].trim();
    const q = v.charAt(0);
    if (q === '"' || q === "'") {
      if (v.length < 2 || v.charAt(v.length - 1) !== q) { problems.push(m[1] + ' has an unbalanced quote'); return; }
      v = v.slice(1, -1);
    }
    if (Object.prototype.hasOwnProperty.call(env, m[1])) { problems.push(m[1] + ' is defined more than once'); return; }
    env[m[1]] = v;
  });
  return { env, problems };
}

// strictJson(text) → value. Standard JSON, plus: no duplicate key in any object, no BOM, nothing after the
// value. Throws with a reason. Never evaluates anything.
function strictJson(text) {
  const s = String(text);
  let i = 0;
  const fail = (why) => { throw new Error(why + ' at offset ' + i); };
  const ws = () => { while (i < s.length && ' \t\n\r'.indexOf(s[i]) !== -1) i++; };
  function value() {
    ws();
    const c = s[i];
    if (c === '{') {
      i++; const obj = {}; const seen = new Set(); ws();
      if (s[i] === '}') { i++; return obj; }
      for (;;) {
        ws(); if (s[i] !== '"') fail('expected a key');
        const k = str();
        if (seen.has(k)) fail('duplicate key ' + JSON.stringify(k));
        seen.add(k); ws();
        if (s[i] !== ':') fail('expected ":"');
        i++; obj[k] = value(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return obj; }
        fail('expected "," or "}"');
      }
    }
    if (c === '[') {
      i++; const arr = []; ws();
      if (s[i] === ']') { i++; return arr; }
      for (;;) {
        arr.push(value()); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return arr; }
        fail('expected "," or "]"');
      }
    }
    if (c === '"') return str();
    const m = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(s.slice(i));
    if (!m) fail('unexpected character');
    i += m[0].length;
    return JSON.parse(m[0]);
  }
  function str() {
    const m = /^"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/.exec(s.slice(i));
    if (!m) fail('bad string');
    i += m[0].length;
    return JSON.parse(m[0]);
  }
  if (s.charCodeAt(0) === 0xFEFF) fail('byte-order mark');
  const v = value(); ws();
  if (i !== s.length) fail('trailing content');
  return v;
}

// The ONLY accepted form of app-config.qa.js: this exact wrapper around the reviewed JSON.
function overlayScript(jsonText) {
  return '/* Generated by scripts/qa-preflight.js --emit-overlay from app-config.qa.json. Do not edit. */\n' +
    'window.MM_QA_CONFIG = ' + JSON.stringify(strictJson(jsonText)) + ';\n';
}

function approvedFixtures(file) {
  try {
    const v = strictJson(fs.readFileSync(file || FIXTURE_FILE, 'utf8'));
    return Array.isArray(v.accounts) ? v.accounts.filter((a) => a && typeof a.id === 'string').map((a) => a.id) : [];
  } catch (e) { return null; }
}

// The `ref` claim DECODED from a Supabase JWT-format key, or null (never logged). Unverified: the
// signature is not checked, so this catches a key from the wrong project, never a forged one.
function decodedJwtRef(key) {
  const parts = String(key || '').split('.');
  if (parts.length !== 3) return null;
  try { return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).ref || null; } catch (e) { return null; }
}

// checkServerEnv(env) → [{ id, ok, detail }]
function checkServerEnv(env, fixtures) {
  const out = [];
  const add = (id, ok, detail) => out.push({ id, ok: !!ok, detail });
  const has = (k) => typeof env[k] === 'string' && env[k] !== '';
  add('identity.environment', env.MM_ENVIRONMENT === 'qa', 'MM_ENVIRONMENT must be "qa"');
  add('identity.qa_project_ref', /^[a-z0-9]{20}$/.test(env.MM_QA_PROJECT_REF || '') && env.MM_QA_PROJECT_REF !== AC.PRODUCTION_REF,
    'MM_QA_PROJECT_REF must name the QA project (20 lower-case characters, never production)');
  add('identity.vercel_env_not_overridden', !has('VERCEL_ENV'), 'VERCEL_ENV is a Vercel system variable: never set it by hand');
  // The routes decide their environment themselves (api/_environment.js): on a Preview deployment these
  // variables must make them QA, and on a production deployment they must make them refuse to run.
  add('identity.server_resolves_qa', ENV.serverEnvironment(Object.assign({}, env, { VERCEL_ENV: 'preview' })).name === 'qa',
    'api/_environment.js must resolve these variables to "qa" on a Preview deployment');
  add('identity.server_refuses_production', ENV.serverEnvironment(Object.assign({}, env, { VERCEL_ENV: 'production' })).name === 'disabled',
    'a QA identity must never run as a production deployment');
  const u = AC.hostOf(env.SUPABASE_URL);
  add('database.url', !!u && u.scheme === 'https' && /^[a-z0-9]{20}\.supabase\.co$/.test(u.host), 'SUPABASE_URL must be a Supabase project URL');
  add('database.not_production', !!u && u.host.indexOf(AC.PRODUCTION_REF) === -1, 'SUPABASE_URL must not be the production project');
  add('database.anon_not_production', has('SUPABASE_ANON_KEY') && env.SUPABASE_ANON_KEY !== AC.PRODUCTION.supabaseAnonKey,
    'SUPABASE_ANON_KEY must be the QA project key');
  const ref = decodedJwtRef(env.SUPABASE_SERVICE_ROLE_KEY);   // decoded claim, unverified
  add('database.service_role_scoped', has('SUPABASE_SERVICE_ROLE_KEY') && ref !== null && ref !== AC.PRODUCTION_REF &&
    ref === env.MM_QA_PROJECT_REF && !!u && u.host === ref + '.supabase.co',
    'the decoded (unverified) ref claim of SUPABASE_SERVICE_ROLE_KEY must name the QA project in MM_QA_PROJECT_REF (a key with no readable claim is refused)');
  add('database.url_matches_ref', ENV.exactEndpoint(env.SUPABASE_URL, /^[a-z0-9]{20}$/.test(env.MM_QA_PROJECT_REF || '') ? env.MM_QA_PROJECT_REF + '.supabase.co' : ''),
    'SUPABASE_URL must be exactly https://<MM_QA_PROJECT_REF>.supabase.co (optional trailing /; no port, case change, query or whitespace)');
  for (const k of MUST_BE_ABSENT) add('secrets.absent.' + k, !has(k), k + ' must not be set in QA (payments / paid or external API)');
  add('payments.publishable_test_only', !has('STRIPE_PUBLISHABLE_KEY') || env.STRIPE_PUBLISHABLE_KEY.startsWith('pk_test_'),
    'STRIPE_PUBLISHABLE_KEY, if set, must be a pk_test_ key');
  for (const k of Object.keys(env)) {
    if (/^(sk|rk|pk)_live_/.test(env[k]) || /^whsec_/.test(env[k])) add('payments.no_live_value.' + k, false, k + ' holds a live Stripe value');
  }
  add('ai.daily_limit_zero', env.AI_FOOD_DAILY_LIMIT === '0', 'AI_FOOD_DAILY_LIMIT must be "0" (route fails closed before any model call)');
  const site = AC.hostOf(env.SITE_URL);
  add('identity.site_url', !has('SITE_URL') || (!!site && AC.PRODUCTION_HOSTS.indexOf(site.host) === -1),
    'SITE_URL must not be the production site');
  const admins = has('ROUTINE_ADMIN_USER_IDS') ? env.ROUTINE_ADMIN_USER_IDS.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const approved = fixtures === undefined ? approvedFixtures() : fixtures;
  add('accounts.fixture_list_readable', Array.isArray(approved), 'scripts/qa-fixture-accounts.json must be valid JSON with an "accounts" list');
  add('accounts.admins_are_approved_fixtures', Array.isArray(approved) && admins.every((id) => approved.indexOf(id) !== -1),
    'ROUTINE_ADMIN_USER_IDS may list only owner-approved QA fixture accounts (a synthetic-looking UUID is not proof)');
  return out;
}

// checkOverlay(jsonText, host, env, scriptText) → results for the client overlay on the QA host. The overlay is
// data: parsed strictly, never executed. scriptText, when given, must be exactly overlayScript(jsonText).
function checkOverlay(jsonText, host, env, scriptText) {
  const out = [];
  let qa = null;
  try { qa = strictJson(jsonText); out.push({ id: 'client.overlay_json', ok: true, detail: '' }); }
  catch (e) { out.push({ id: 'client.overlay_json', ok: false, detail: 'app-config.qa.json: ' + e.message }); return out; }
  const r = AC.resolve({ hostname: host, qa });
  out.push({ id: 'client.overlay_resolves', ok: r.reason === 'qa_host', detail: r.problems.join('; ') || 'resolves to the QA environment' });
  out.push({ id: 'client.host_exact', ok: AC.normalHost(host) === host && !!host, detail: '--host must be the exact lower-case QA host name' });
  if (env && env.SUPABASE_URL) out.push({ id: 'client.same_project_as_server', ok: !!qa && qa.supabaseUrl === env.SUPABASE_URL,
    detail: 'the overlay and the server must use the same QA project' });
  out.push({ id: 'client.production_host_ignores_overlay', ok: AC.PRODUCTION_HOSTS.every((h) => AC.resolve({ hostname: h, qa }).config === AC.PRODUCTION),
    detail: 'a production host must never use the overlay' });
  if (scriptText !== undefined) {
    let expected = null;
    try { expected = overlayScript(jsonText); } catch (e) { expected = null; }
    out.push({ id: 'client.overlay_script_generated', ok: expected !== null && scriptText === expected,
      detail: 'app-config.qa.js must be exactly the generated wrapper (regenerate with --emit-overlay)' });
  }
  return out;
}

// checkRepository(repo) → the production defaults are intact on the commit being previewed.
function checkRepository(repo) {
  const read = (f) => fs.readFileSync(path.join(repo, f), 'utf8');
  const out = [];
  const csp = JSON.parse(read('vercel.json')).headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy');
  const connect = (/connect-src ([^;]*)/.exec(csp ? csp.value : '') || [])[1] || '';
  out.push({ id: 'repo.csp_production_only', ok: connect.split(/\s+/).filter((s) => /supabase\.co/.test(s)).every((s) => s.indexOf(AC.PRODUCTION_REF) !== -1),
    detail: 'the shared CSP must name only the production Supabase host (QA uses a host-scoped header rule)' });
  out.push({ id: 'repo.no_overlay_committed', ok: !fs.existsSync(path.join(repo, 'app-config.qa.js')) && !fs.existsSync(path.join(repo, 'app-config.qa.json')),
    detail: 'app-config.qa.js / .json must never be committed; they are supplied only to the QA build' });
  const unguarded = fs.readdirSync(repo).filter((f) => f.endsWith('.html') && f !== 'calculator.html').filter((f) => {
    const html = read(f), sb = html.indexOf('<script src="supabase.js"></script>');
    return sb !== -1 && !(html.indexOf('<script src="app-config.js"></script>') !== -1 && html.indexOf('<script src="app-config.js"></script>') < sb);
  });
  out.push({ id: 'repo.pages_use_boundary', ok: unguarded.length === 0,
    detail: 'every page that loads supabase.js must load app-config.js first: ' + unguarded.join(', ') });
  out.push({ id: 'repo.qa_hosts_reviewed', ok: AC.QA_HOSTS.every((h) => AC.PRODUCTION_HOSTS.indexOf(h) === -1 && /\.vercel\.app$/.test(h)),
    detail: 'QA_HOSTS may list only reviewed *.vercel.app hosts, never a production host' });
  return out;
}

function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i === -1 ? null : argv[i + 1]; };
  const repo = path.join(__dirname, '..');
  if (argv.includes('--emit-overlay')) {
    const f = arg('--overlay-json');
    if (!f) { console.error('usage: node scripts/qa-preflight.js --emit-overlay --overlay-json <app-config.qa.json>'); return 2; }
    try { process.stdout.write(overlayScript(fs.readFileSync(f, 'utf8'))); return 0; }
    catch (e) { console.error('app-config.qa.json: ' + e.message); return 1; }
  }
  const envFile = arg('--env-file');
  if (!envFile) { console.error('usage: node scripts/qa-preflight.js --env-file <path> --overlay-json <file> [--overlay-script <file>] --host <qa host>'); return 2; }
  const parsed = parseEnv(fs.readFileSync(envFile, 'utf8'));
  let results = parsed.problems.map((p) => ({ id: 'env_file.format', ok: false, detail: p }));
  results = results.concat(checkServerEnv(parsed.env)).concat(checkRepository(repo));
  const jsonFile = arg('--overlay-json');
  if (jsonFile) {
    const scriptFile = arg('--overlay-script');
    results = results.concat(checkOverlay(fs.readFileSync(jsonFile, 'utf8'), arg('--host') || '', parsed.env,
      scriptFile ? fs.readFileSync(scriptFile, 'utf8') : undefined));
  } else results.push({ id: 'client.overlay_supplied', ok: false, detail: 'pass --overlay-json and --host' });
  for (const r of results) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.id + (r.ok ? '' : ' — ' + r.detail));
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? failed + ' check(s) failed: do not start a QA session.' : 'All ' + results.length + ' checks passed.');
  return failed ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { SERVER_VARS, ENVIRONMENT_VARS, MUST_BE_ABSENT, FIXTURE_FILE, parseEnv, strictJson, overlayScript, approvedFixtures, decodedJwtRef,
  checkServerEnv, checkOverlay, checkRepository, main };
