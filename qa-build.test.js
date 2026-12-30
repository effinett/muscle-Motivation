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

const REF = 'qaqaqaqaqaqaqaqaqaqa', HOST = 'muscle-motivation-qa.vercel.app';
const overlay = (o) => JSON.stringify(Object.assign({ environment: 'qa', supabaseUrl: 'https://' + REF + '.supabase.co', supabaseAnonKey: 'sb_publishable_example',
  analyticsEndpoint: null, paymentsEnabled: false, aiEnabled: false, banner: 'QA PREVIEW · synthetic data only', hosts: [HOST] }, o));
const git = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter((f) => /^(api|scripts)\/|^[^/]+\.(html|js|json)$|^\.vercelignore$/.test(f) && !/\.test\.js$/.test(f));
function site(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-build-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  git.filter((f) => fs.existsSync(f)).forEach((f) => { fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true }); fs.copyFileSync(f, path.join(dir, f)); });
  execFileSync(process.execPath, [path.join(dir, 'scripts/qa-branch.js'), HOST, REF]);
  return dir;
}
const build = (dir, env) => { try { execFileSync(process.execPath, [path.join(dir, 'scripts/qa-build.js')], { env, stdio: 'pipe' }); return fs.existsSync(path.join(dir, 'app-config.qa.js')) ? 'qa' : 'not connected'; }
  catch (e) { return 'failed'; } };

test('QA site: builds only with a complete, credential-free QA setup', { skip: AC.QA_HOSTS.length > 0 && 'this is the qa branch' }, (t) => {
  const dir = site(t), good = { MM_ENVIRONMENT: 'qa', MM_QA_OVERLAY: overlay() };
  assert.equal(build(dir, {}), 'not connected');
  assert.equal(build(dir, { MM_QA_OVERLAY: overlay() }), 'failed', 'identity missing');
  for (const k of ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_URL', 'STRIPE_SECRET_KEY', 'ANTHROPIC_API_KEY', 'USDA_API_KEY']) {
    assert.equal(build(dir, { ...good, [k]: 'x' }), 'failed', k);
  }
  assert.equal(build(dir, { ...good, MM_QA_OVERLAY: overlay({ supabaseUrl: AC.PRODUCTION.supabaseUrl }) }), 'failed', 'production database');
  assert.equal(build(dir, { ...good, MM_QA_OVERLAY: overlay({ hosts: ['www.musclemotivation.fit'] }) }), 'failed', 'production host');
  assert.equal(build(dir, { ...good, MM_QA_OVERLAY: overlay({ hosts: ['other.vercel.app'] }) }), 'failed', 'unreviewed host');
  assert.equal(build(dir, good), 'qa');
  const v = JSON.parse(fs.readFileSync(path.join(dir, 'vercel.json'))), now = JSON.parse(fs.readFileSync('vercel.json'));
  assert.deepEqual(v.headers.filter((h) => !h.has), now.headers, 'headers everywhere else are unchanged');
  assert.ok(!JSON.stringify(v.headers.filter((h) => h.has)).includes(AC.PRODUCTION_REF));
  assert.deepEqual(fs.readFileSync(path.join(dir, 'calculator.html')), fs.readFileSync('calculator.html'));
});

test('QA database: only synthetic people, and it refuses a database in use', () => {
  const { files, TESTERS } = require('./scripts/qa-seed.js'), f = files();
  assert.match(f['01-structure.sql'], /^DO \$guard\$[\s\S]{0,200}auth\.users[\s\S]{0,80}RAISE EXCEPTION/);
  assert.match(f['02-catalog.sql'], /^DO \$guard\$[\s\S]{0,300}RAISE EXCEPTION/);
  assert.ok(TESTERS.every((e) => e.endsWith('@example.invalid')));
  const mails = (f['02-catalog.sql'] + f['05-tester.sql']).match(/[\w.+-]+@[\w.-]+/g);
  assert.ok(mails.every((m) => m.endsWith('@example.invalid')));
});
