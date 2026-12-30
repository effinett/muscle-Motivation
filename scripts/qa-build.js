#!/usr/bin/env node
/* scripts/qa-build.js <empty folder> — builds the QA website (docs/qa-environment-boundary.md §2) for Cloudflare Pages.
 * Browser-only QA: the site talks to the QA database with its public key and holds no server credential of any kind.
 *
 * The overlay comes from the MM_QA_OVERLAY variable (public values only) and is never committed. Nothing is written
 * unless every check passes: MM_ENVIRONMENT is "qa", no variable an API route reads is set, and the repository and
 * overlay checks of scripts/qa-preflight.js.
 * Not part of the site: api/ (its addresses answer 503), checkout.html and every Stripe address, tests, docs, scripts. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const Q = require('./qa-preflight.js');
const AC = require('../app-config.js');
const ROOT = path.join(__dirname, '..');
const LEFT_OUT = ['checkout.html', 'robots.txt', 'sitemap.xml'];
// The three scripts that decide by host: they name the live database and use it on the live hosts only.
const NAMES_PRODUCTION = ['app-config.js', 'supabase.js', 'analytics-core.js'];
const PRECONNECT = (ref) => '<link rel="preconnect" href="https://' + ref + '.supabase.co" crossorigin>';
const SITE = (f) => (/^[^/]+\.(html|js|css|png|ico|webmanifest)$/.test(f) || /^icons\//.test(f)) && !/\.test\.js$/.test(f) && !LEFT_OUT.includes(f);

function checks(env, root) {
  const add = (id, ok, detail) => ({ id, ok: !!ok, detail });
  const out = [add('server.identity', env.MM_ENVIRONMENT === 'qa', 'MM_ENVIRONMENT must be "qa"')];
  Q.SERVER_VARS.forEach((k) => out.push(add('server.absent.' + k, !env[k], k + ' must not be set: this QA site has no server credentials')));
  let host = '';
  try { host = Q.strictJson(env.MM_QA_OVERLAY).hosts[0]; } catch (e) { /* reported by checkOverlay */ }
  return out.concat(Q.checkRepository(root), Q.checkOverlay(env.MM_QA_OVERLAY || '', host, null));
}

// The live site's own headers, for the QA database instead of the live one, without Stripe, hidden from search engines.
function headerRules(root, ref) {
  const rules = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).headers.map((r) => ({ source: r.source,
    headers: r.headers.map((h) => [h.key, h.key !== 'Content-Security-Policy' ? h.value
      : h.value.split(AC.PRODUCTION_REF).join(ref).replace(/ https:\/\/[a-z0-9.*-]*stripe\.com/g, '')]) }));
  rules[0].headers.push(['X-Robots-Tag', 'noindex, nofollow']);
  return rules;
}

/* Cloudflare Pages redirects /page.html to /page and answers unknown addresses with the home page. The app's
 * navigation reads ".html" addresses, so this serves every file at its own address, as the live site does. */
function worker(files, rules) {
  return `const FILES = new Set(${JSON.stringify(files.map((f) => '/' + f))});
const RULES = ${JSON.stringify(rules)};
export default { async fetch(request, env) {
  const url = new URL(request.url), path = url.pathname === '/' ? '/index.html' : url.pathname;
  let res;
  if (path.startsWith('/api/')) res = new Response('{"error":"Not available in QA."}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  else if (request.method !== 'GET' && request.method !== 'HEAD') res = new Response('Method not allowed', { status: 405 });
  else if (!FILES.has(path)) res = new Response('Not found', { status: 404 });
  else {
    const file = new URL(path === '/index.html' ? '/' : path.replace(/\\.html$/, ''), url);
    res = await env.ASSETS.fetch(new Request(file, request));
  }
  const headers = new Headers(res.headers);
  for (const r of RULES) if (r.source === '/(.*)' || r.source === path) for (const [k, v] of r.headers) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
} };
`;
}

function build(env, root, out) {
  const all = checks(env, root), bad = all.filter((r) => !r.ok);
  bad.forEach((r) => console.log('FAIL  ' + r.id + ' — ' + r.detail));
  if (bad.length) { console.log(bad.length + ' check(s) failed. No QA site was built.'); return 1; }
  if (fs.existsSync(out) && fs.readdirSync(out).length) { console.log(out + ' is not empty. No QA site was built.'); return 1; }
  const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(SITE);
  const ref = new URL(Q.strictJson(env.MM_QA_OVERLAY).supabaseUrl).hostname.split('.')[0];
  // Pages open an early connection to their database (preconnect): here it must be the QA one, never the live one.
  // The QA strip gets its own row (qa-banner.css), on the pages that show it.
  const page = (f) => { const s = fs.readFileSync(path.join(root, f), 'utf8').split(PRECONNECT(AC.PRODUCTION_REF)).join(PRECONNECT(ref));
    return s.includes('app-config.qa.js') ? s.replace('</head>', () => '<link rel="stylesheet" href="qa-banner.css">\n</head>') : s; };
  const text = (f) => (/\.html$/.test(f) ? page(f) : fs.readFileSync(path.join(root, f), 'utf8'));
  const named = files.filter((f) => !NAMES_PRODUCTION.includes(f) && text(f).includes(AC.PRODUCTION_REF));
  if (named.length) { console.log('FAIL  these files name the live database: ' + named.join(', ') + '. No QA site was built.'); return 1; }
  files.forEach((f) => { const to = path.join(out, f); fs.mkdirSync(path.dirname(to), { recursive: true });
    if (/\.html$/.test(f)) fs.writeFileSync(to, page(f)); else fs.copyFileSync(path.join(root, f), to); });
  fs.writeFileSync(path.join(out, 'app-config.qa.js'), Q.overlayScript(env.MM_QA_OVERLAY));
  fs.writeFileSync(path.join(out, '_worker.js'), worker(files.concat('app-config.qa.js'), headerRules(root, ref)));
  console.log('QA site ready: all ' + all.length + ' checks passed, ' + (files.length + 2) + ' files.');
  return 0;
}
if (require.main === module) {
  if (!process.argv[2]) { console.error('usage: node scripts/qa-build.js <empty folder>'); process.exitCode = 2; }
  else process.exitCode = build(process.env, ROOT, path.resolve(process.argv[2]));
}
module.exports = { checks, build };
