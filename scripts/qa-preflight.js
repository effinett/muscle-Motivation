#!/usr/bin/env node
/* scripts/qa-preflight.js — executable checklist before ANY isolated QA session (roadmap 4.5-I,
 * owner round 3, 2026-12-17). Read-only: it reads the repository and an env file the owner supplies,
 * changes nothing, calls nothing, and never prints a secret value (only variable names and verdicts).
 *
 *   node scripts/qa-preflight.js --env-file <path> [--overlay <app-config.qa.js>] [--host <qa hostname>]
 *
 * Exit 0 only when every check passes. The env file is KEY=VALUE lines (the QA project's Preview
 * scope, exported by the owner). Checks are grouped: identity, database, server secrets, payments,
 * paid/external APIs, client overlay, repository state. Each failure names what to fix.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const AC = require('../app-config.js');

// Variables the api/ routes read (re-derived by app-config.test.js from api/*.js, so a new one cannot be missed).
const SERVER_VARS = ['AI_FOOD_DAILY_LIMIT', 'AI_FOOD_MODEL', 'ANTHROPIC_API_KEY', 'NUTRITION_WRITE_BOUNDARY',
  'ROUTINE_ADMIN_USER_IDS', 'SITE_URL', 'STRIPE_PRICE_FAT_LOSS', 'STRIPE_PRICE_GLUTE', 'STRIPE_PRICE_MEMBERSHIP',
  'STRIPE_PRICE_MUSCLE_GAIN', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
  'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_URL', 'USDA_API_KEY', 'VERCEL_GIT_COMMIT_SHA'];
// Must be ABSENT in QA: their presence alone lets a route spend money or reach a paid/external service.
const MUST_BE_ABSENT = ['ANTHROPIC_API_KEY', 'USDA_API_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_FAT_LOSS', 'STRIPE_PRICE_GLUTE', 'STRIPE_PRICE_MEMBERSHIP', 'STRIPE_PRICE_MUSCLE_GAIN'];
const SYNTHETIC_UUID = /^0{8}-0{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/;   // QA accounts are 00000000-0000-4xxx-8xxx-…

function parseEnv(text) {
  const env = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    env[line.slice(0, i).trim()] = v;
  }
  return env;
}

// The `ref` claim of a Supabase JWT-format key, or null (never logged).
function jwtRef(key) {
  const parts = String(key || '').split('.');
  if (parts.length !== 3) return null;
  try { return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).ref || null; } catch (e) { return null; }
}

// checkServerEnv(env) → [{ id, ok, detail }]
function checkServerEnv(env) {
  const out = [];
  const add = (id, ok, detail) => out.push({ id, ok: !!ok, detail });
  const has = (k) => typeof env[k] === 'string' && env[k] !== '';
  add('identity.environment', env.MM_ENVIRONMENT === 'qa', 'MM_ENVIRONMENT must be "qa"');
  const u = AC.hostOf(env.SUPABASE_URL);
  add('database.url', !!u && u.scheme === 'https' && /^[a-z0-9]{20}\.supabase\.co$/.test(u.host), 'SUPABASE_URL must be a Supabase project URL');
  add('database.not_production', !!u && u.host.indexOf(AC.PRODUCTION_REF) === -1, 'SUPABASE_URL must not be the production project');
  add('database.anon_not_production', has('SUPABASE_ANON_KEY') && env.SUPABASE_ANON_KEY !== AC.PRODUCTION.supabaseAnonKey,
    'SUPABASE_ANON_KEY must be the QA project key');
  const ref = jwtRef(env.SUPABASE_SERVICE_ROLE_KEY);
  add('database.service_role_scoped', has('SUPABASE_SERVICE_ROLE_KEY') && ref !== AC.PRODUCTION_REF &&
    (ref === null || (u && u.host.startsWith(ref + '.'))),
    'SUPABASE_SERVICE_ROLE_KEY must belong to the QA project (never production)');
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
  add('accounts.synthetic_admins', admins.every((id) => SYNTHETIC_UUID.test(id)), 'ROUTINE_ADMIN_USER_IDS must list synthetic QA accounts only');
  return out;
}

// checkOverlay(qa, host) → results for the client overlay window.MM_QA_CONFIG on the QA host.
function checkOverlay(qa, host, env) {
  const r = AC.resolve({ hostname: host, qa });
  const out = [{ id: 'client.overlay_resolves', ok: r.reason === 'qa_host', detail: r.problems.join('; ') || 'resolves to the QA environment' }];
  if (env && env.SUPABASE_URL) out.push({ id: 'client.same_project_as_server', ok: !!qa && qa.supabaseUrl === env.SUPABASE_URL,
    detail: 'the overlay and the server must use the same QA project' });
  out.push({ id: 'client.production_host_ignores_overlay', ok: AC.PRODUCTION_HOSTS.every((h) => AC.resolve({ hostname: h, qa }).config === AC.PRODUCTION),
    detail: 'a production host must never use the overlay' });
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
  out.push({ id: 'repo.no_overlay_committed', ok: !fs.existsSync(path.join(repo, 'app-config.qa.js')),
    detail: 'app-config.qa.js must never be committed; it is supplied only to the QA build' });
  out.push({ id: 'repo.qa_hosts_reviewed', ok: AC.QA_HOSTS.every((h) => AC.PRODUCTION_HOSTS.indexOf(h) === -1 && /\.vercel\.app$/.test(h)),
    detail: 'QA_HOSTS may list only reviewed *.vercel.app hosts, never a production host' });
  return out;
}

function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i === -1 ? null : argv[i + 1]; };
  const repo = path.join(__dirname, '..');
  const envFile = arg('--env-file');
  if (!envFile) { console.error('usage: node scripts/qa-preflight.js --env-file <path> [--overlay <file>] [--host <qa host>]'); return 2; }
  const env = parseEnv(fs.readFileSync(envFile, 'utf8'));
  let results = checkServerEnv(env).concat(checkRepository(repo));
  const overlayFile = arg('--overlay');
  if (overlayFile) {
    const ctx = { window: {} };
    require('node:vm').runInNewContext(fs.readFileSync(overlayFile, 'utf8'), ctx);
    results = results.concat(checkOverlay(ctx.window.MM_QA_CONFIG, arg('--host') || '', env));
  } else results.push({ id: 'client.overlay_supplied', ok: false, detail: 'pass --overlay and --host' });
  for (const r of results) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.id + (r.ok ? '' : ' — ' + r.detail));
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? failed + ' check(s) failed: do not start a QA session.' : 'All ' + results.length + ' checks passed.');
  return failed ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { SERVER_VARS, MUST_BE_ABSENT, parseEnv, jwtRef, checkServerEnv, checkOverlay, checkRepository, main };
