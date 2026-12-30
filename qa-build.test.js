'use strict';
// The QA site's build step (scripts/qa-build.js) and database seed (scripts/qa-seed.js): they can never produce a
// site that reaches production, holds a server credential, or skips a preflight check.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const AC = require('./app-config.js');

const REF = 'qaqaqaqaqaqaqaqaqaqa', HOST = 'muscle-motivation-qa.pages.dev';
const overlay = (o) => JSON.stringify(Object.assign({ environment: 'qa', supabaseUrl: 'https://' + REF + '.supabase.co', supabaseAnonKey: 'sb_publishable_example',
  analyticsEndpoint: null, paymentsEnabled: false, aiEnabled: false, banner: 'QA PREVIEW · synthetic data only', hosts: [HOST] }, o));
const git = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter((f) => /^(api|scripts|icons)\/|^[^/]+\.(html|js|json|css|png|ico|webmanifest)$/.test(f) && !/\.test\.js$/.test(f));
function site(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-build-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  git.filter((f) => fs.existsSync(f)).forEach((f) => { fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true }); fs.copyFileSync(f, path.join(dir, f)); });
  execFileSync(process.execPath, [path.join(dir, 'scripts/qa-branch.js'), HOST, REF]);
  execFileSync('git', ['init', '-q'], { cwd: dir }); execFileSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}
let n = 0;
const build = (dir, env) => { const out = path.join(dir, '.git', 'out' + (++n));
  try { execFileSync(process.execPath, [path.join(dir, 'scripts/qa-build.js'), out], { env: { PATH: process.env.PATH, ...env }, stdio: 'pipe' }); return out; }
  catch (e) { assert.ok(!fs.existsSync(out), 'a refused build writes nothing'); return 'failed'; } };

test('QA site: builds only with a complete, credential-free QA setup', { skip: AC.QA_HOSTS.length > 0 && 'this is the qa branch' }, async (t) => {
  const dir = site(t), good = { MM_ENVIRONMENT: 'qa', MM_QA_OVERLAY: overlay() };
  assert.equal(build(dir, {}), 'failed');
  assert.equal(build(dir, { MM_ENVIRONMENT: 'qa' }), 'failed', 'no overlay');
  assert.equal(build(dir, { MM_QA_OVERLAY: overlay() }), 'failed', 'identity missing');
  for (const k of ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_URL', 'STRIPE_SECRET_KEY', 'ANTHROPIC_API_KEY', 'USDA_API_KEY']) {
    assert.equal(build(dir, { ...good, [k]: 'x' }), 'failed', k);
  }
  assert.equal(build(dir, { ...good, MM_QA_OVERLAY: overlay({ supabaseUrl: AC.PRODUCTION.supabaseUrl }) }), 'failed', 'production database');
  assert.equal(build(dir, { ...good, MM_QA_OVERLAY: overlay({ hosts: ['www.musclemotivation.fit'] }) }), 'failed', 'production host');
  assert.equal(build(dir, { ...good, MM_QA_OVERLAY: overlay({ hosts: ['other.pages.dev'] }) }), 'failed', 'unreviewed host');
  const out = build(dir, good), has = (f) => fs.existsSync(path.join(out, f));
  assert.ok(has('workout.html') && has('app-config.qa.js') && has('_worker.js'));
  assert.ok(!['api', 'docs', 'scripts', 'supabase', 'checkout.html', 'package.json', 'app-config.test.js'].some(has));
  assert.deepEqual(fs.readFileSync(path.join(out, 'calculator.html')), fs.readFileSync('calculator.html'));

  const names = fs.readdirSync(out).filter((f) => /\.(html|js|css|webmanifest)$/.test(f) && fs.readFileSync(path.join(out, f), 'utf8').includes(AC.PRODUCTION_REF));
  assert.deepEqual(names.sort(), ['analytics-core.js', 'app-config.js', 'supabase.js'], 'no page names the live database, not even to connect early');
  assert.ok(fs.readFileSync(path.join(out, 'workout.html'), 'utf8').includes('<link rel="preconnect" href="https://' + REF + '.supabase.co" crossorigin>'));
  fs.appendFileSync(path.join(dir, 'app.html'), '<!-- ' + AC.PRODUCTION.supabaseUrl + ' -->');
  assert.equal(build(dir, good), 'failed', 'a page that names the live database');

  // The worker, over a stand-in that behaves as Cloudflare Pages does with .html addresses.
  fs.copyFileSync(path.join(out, '_worker.js'), path.join(out, 'w.mjs'));
  const w = (await import(path.join(out, 'w.mjs'))).default, asked = [];
  const env = { ASSETS: { fetch: async (r) => { const p = new URL(r.url).pathname; asked.push(p); return /\.html$/.test(p) ? new Response(null, { status: 308 }) : new Response('file ' + p); } } };
  const get = (p, o) => w.fetch(new Request('https://' + HOST + p, o), env);
  const page = await get('/workout.html?program=muscle_gain');
  assert.deepEqual([page.status, await page.text()], [200, 'file /workout']);
  const csp = page.headers.get('content-security-policy');
  assert.ok(csp.includes(REF) && !csp.includes(AC.PRODUCTION_REF) && !/stripe/.test(csp) && /frame-ancestors 'none'/.test(csp));
  assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(await (await get('/')).text(), 'file /');
  assert.match((await get('/manifest.webmanifest')).headers.get('content-type'), /^application\/manifest\+json/);
  const before = asked.length;
  assert.deepEqual([(await get('/api/checkout', { method: 'POST' })).status, (await get('/checkout.html')).status, (await get('/_worker.js')).status, (await get('/nothing')).status], [503, 404, 404, 404]);
  assert.equal(asked.length, before, 'none of those reached a file');
});

test('QA database: only synthetic people, and it refuses a database in use', () => {
  const { files, TESTERS } = require('./scripts/qa-seed.js'), f = files();
  assert.match(f['01-structure.sql'], /^DO \$guard\$[\s\S]{0,200}auth\.users[\s\S]{0,80}RAISE EXCEPTION/);
  assert.match(f['02-catalog.sql'], /^DO \$guard\$[\s\S]{0,300}RAISE EXCEPTION/);
  assert.ok(TESTERS.every((e) => e.endsWith('@example.invalid')));
  const mails = (f['02-catalog.sql'] + f['05-tester.sql']).match(/[\w.+-]+@[\w.-]+/g);
  assert.ok(mails.every((m) => m.endsWith('@example.invalid')));
});
