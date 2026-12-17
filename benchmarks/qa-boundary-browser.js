/* Real-browser check of the environment boundary (roadmap 4.5-I, owner round 4). Serves the repository's own
 * pages from local disk under several host names (nothing is fetched from the internet: the supabase-js CDN
 * script is replaced by a recording stub, and every request to a Supabase host is recorded and aborted).
 *
 *   node benchmarks/qa-boundary-browser.js
 *
 * For each audited page (auth, onboarding, Profile, Home, Train, Progress, nutrition, store, calculator) it asserts:
 *   - production host (musclemotivation.fit): the client is created with the production URL and key, no banner;
 *   - unknown hosts (localhost, a Vercel preview, a look-alike): no client, no Supabase request, banner shown
 *     (calculator.html, never modified, loads no app-config.js: no client and no request, and no banner);
 *   - a QA overlay on an unreviewed host: still disabled.
 * Exit 1 on any failure.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const REPO = path.join(__dirname, '..');
const PAGES = ['auth.html', 'onboarding.html', 'profile.html', 'app.html', 'workout.html', 'weight-history.html', 'nutrition.html', 'store.html', 'calculator.html'];
const PROD = 'https://igzvphmhyrdjjvzbxnuh.supabase.co';
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const STUB = `window.supabase = { createClient: function (u, k) { (window.__created = window.__created || []).push([u, k]);
  var none = function () { return Promise.resolve({ data: { session: null, user: null }, error: null }); };
  var q = { select: function () { return q; }, eq: function () { return q; }, order: function () { return q; }, limit: function () { return q; },
    maybeSingle: none, single: none, insert: function () { return q; }, upsert: function () { return q; }, then: function (r) { r({ data: [], error: null }); } };
  return { auth: { getSession: none, getUser: none, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
    signOut: none }, from: function () { return q; }, rpc: none }; } };`;

async function visit(browser, host, page, overlay) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const supabaseHits = [];
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (/\.supabase\.co$/.test(url.hostname)) { supabaseHits.push(url.hostname); return route.abort(); }
    if (url.hostname === 'cdn.jsdelivr.net' && /supabase-js/.test(url.pathname)) return route.fulfill({ contentType: 'application/javascript', body: STUB });
    if (url.hostname !== host) return route.abort();
    if (url.pathname === '/app-config.qa.js' && overlay) return route.fulfill({ contentType: 'application/javascript', body: 'window.MM_QA_CONFIG = ' + JSON.stringify(overlay) + ';' });
    const file = path.join(REPO, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(REPO) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    let body = fs.readFileSync(file);
    // The real page pins the CDN script by SRI hash, which (correctly) rejects the recording stub. Served copy
    // only: the attribute is dropped from the supabase-js tag; the files on disk are untouched.
    if (path.extname(file) === '.html') body = body.toString('utf8').replace(/(<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*")\s+integrity="[^"]*"/, '$1');
    return route.fulfill({ contentType: TYPES[path.extname(file)] || 'application/octet-stream', body });
  });
  const p = await ctx.newPage();
  if (overlay) await p.addInitScript((o) => { window.MM_QA_CONFIG = o; }, overlay);
  await p.goto('https://' + host + '/' + page, { waitUntil: 'load' });
  await p.waitForTimeout(400);
  const out = await p.evaluate(() => ({
    created: window.__created || [],
    env: window.MMAppConfig ? window.MMAppConfig.current().environment : null,
    banner: !!document.getElementById('mm-env-banner'),
    client: typeof supabaseClient !== 'undefined' && supabaseClient !== null,
  }));
  out.supabaseHits = supabaseHits;
  await ctx.close();
  return out;
}

(async () => {
  const browser = await chromium.launch();
  let fail = 0;
  const check = (label, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (ok ? '' : ' — ' + JSON.stringify(detail))); if (!ok) fail++; };
  const overlay = { environment: 'qa', supabaseUrl: 'https://abcdefghijklmnopqrst.supabase.co', supabaseAnonKey: 'sb_publishable_SYNTHETIC_QA',
    analyticsEndpoint: null, paymentsEnabled: false, aiEnabled: false, banner: 'QA PREVIEW · synthetic data only', hosts: ['muscle-motivation-qa.vercel.app'] };
  for (const page of PAGES) {
    const prod = await visit(browser, 'musclemotivation.fit', page);
    check(page + ' on the production host: one client with the production URL, no banner',
      prod.created.length === 1 && prod.created[0][0] === PROD && prod.client && !prod.banner, prod);
    for (const host of ['localhost', 'muscle-motivation-git-feat-x-effinett.vercel.app', 'musclemotivation.fit.evil.example']) {
      const r = await visit(browser, host, page);
      check(page + ' on ' + host + ': no client, no Supabase request' + (page === 'calculator.html' ? '' : ', disabled banner'),
        r.created.length === 0 && !r.client && r.supabaseHits.length === 0 && (page === 'calculator.html' ? r.env === null : r.env === 'disabled' && r.banner), r);
    }
    if (page !== 'calculator.html') {
      const q = await visit(browser, 'muscle-motivation-qa.vercel.app', page, overlay);
      check(page + ' with a QA overlay on an unreviewed host: disabled, nothing connected', q.env === 'disabled' && q.created.length === 0 && q.supabaseHits.length === 0, q);
    }
  }
  await browser.close();
  console.log(fail ? fail + ' check(s) failed' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
