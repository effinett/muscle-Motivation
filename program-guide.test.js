// program-guide.test.js — security remediation PR B (audit A-3, owner decision D2).
//
// The complete guide for the three standalone Program pages must never be part of
// a public response. It is served only by /api/program-guide after the server
// verifies the session and judges the purchase with the shared entitlement rule.
// No network: Supabase auth and REST are stubbed at global.fetch.

'use strict';
// These route tests model a production deployment: Vercel sets VERCEL_ENV, and api/_environment.js
// refuses every route without it (no production fallback from absent metadata).
process.env.VERCEL_ENV = 'production';
// Its database endpoint is the pinned production URL (any other host is refused in production). Every
// request is answered by a stub: an unstubbed fetch throws, so no test can reach a real server.
const PRODUCTION_URL = require('./api/_environment.js').PRODUCTION_URL;
global.fetch = async (url) => { throw new Error('unstubbed network request in a test: ' + url); };
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const ROUTE_PATH = path.join(ROOT, 'api', 'program-guide.js');
const PAGES = {
  muscle_gain: 'program-muscle-gain.html',
  fat_loss_blueprint: 'program-fat-loss.html',
  glute_builder: 'program-glute-builder.html',
};
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ── stubs ─────────────────────────────────────────────────────────────── */

function makeRes() {
  const res = { statusCode: null, body: null, headers: {} };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
}

const state = {};
function reset(over) {
  Object.assign(state, {
    users: { good: 'user-1', other: 'user-2' },
    programs: {
      muscle_gain: { slug: 'muscle_gain', included_with_membership: true, status: 'published' },
      fat_loss_blueprint: { slug: 'fat_loss_blueprint', included_with_membership: true, status: 'published' },
      glute_builder: { slug: 'glute_builder', included_with_membership: true, status: 'published' },
    },
    purchases: { 'user-1': [], 'user-2': [] },
    restFails: false,
    purchaseQueries: [],
  }, over || {});
}

function installFetch() {
  global.fetch = async (url, opts) => {
    const u = String(url);
    opts = opts || {};
    if (u.includes('/auth/v1/user')) {
      const token = (opts.headers.Authorization || '').replace('Bearer ', '');
      const id = state.users[token];
      return id ? { ok: true, json: async () => ({ id }) } : { ok: false, status: 401 };
    }
    assert.strictEqual(opts.headers.Authorization, 'Bearer service', 'REST reads use the service role');
    if (state.restFails) return { ok: false, status: 500 };
    if (u.includes('/rest/v1/programs?')) {
      const slug = decodeURIComponent(u.match(/slug=eq\.([^&]+)/)[1]);
      return { ok: true, json: async () => (state.programs[slug] ? [state.programs[slug]] : []) };
    }
    if (u.includes('/rest/v1/purchases?')) {
      const uid = decodeURIComponent(u.match(/user_id=eq\.([^&]+)/)[1]);
      state.purchaseQueries.push(uid);
      return { ok: true, json: async () => state.purchases[uid] || [] };
    }
    throw new Error('unexpected fetch ' + u);
  };
}

function route() {
  process.env.SUPABASE_URL = PRODUCTION_URL;
  process.env.SUPABASE_ANON_KEY = 'anon';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
  delete require.cache[require.resolve(ROUTE_PATH)];
  return require(ROUTE_PATH);
}

async function call(opts) {
  const r = route();
  const res = makeRes();
  await r({
    method: opts.method || 'GET',
    query: { slug: ('slug' in opts) ? opts.slug : 'muscle_gain', ...(opts.query || {}) },
    headers: opts.token === undefined ? { authorization: 'Bearer good' }
      : (opts.token ? { authorization: 'Bearer ' + opts.token } : {}),
  }, res);
  return res;
}

const buy = (product, status) => ({ product, status });

/* ── route: request guards ─────────────────────────────────────────────── */

test('non-GET → 405', async () => {
  reset(); installFetch();
  const res = await call({ method: 'POST' });
  assert.strictEqual(res.statusCode, 405);
  assert.strictEqual(res.headers.Allow, 'GET');
});

test('missing configuration → 500, never content', async () => {
  reset(); installFetch();
  const r = route(); delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete require.cache[require.resolve(ROUTE_PATH)];
  const res = makeRes();
  await require(ROUTE_PATH)({ method: 'GET', query: { slug: 'muscle_gain' }, headers: { authorization: 'Bearer good' } }, res);
  assert.strictEqual(res.statusCode, 500);
  assert.ok(!res.body.main);
  void r;
});

test('unknown slug → 404 before any lookup', async () => {
  reset(); installFetch();
  for (const slug of ['home_strength', '../etc/passwd', '__proto__', 'constructor', '']) {
    const res = await call({ slug });
    assert.strictEqual(res.statusCode, 404, slug);
  }
});

test('signed-out or invalid token → 401', async () => {
  reset(); installFetch();
  assert.strictEqual((await call({ token: null })).statusCode, 401);
  assert.strictEqual((await call({ token: 'forged' })).statusCode, 401);
});

test('a client-supplied user id is ignored: purchases are read for the verified user only', async () => {
  reset({ purchases: { 'user-1': [], 'user-2': [buy('muscle_gain', 'active')] } }); installFetch();
  const res = await call({ query: { user_id: 'user-2', uid: 'user-2' } });
  assert.strictEqual(res.statusCode, 403);
  assert.deepStrictEqual(state.purchaseQueries, ['user-1']);
});

test('read failure fails closed with a retryable 503', async () => {
  reset({ restFails: true }); installFetch();
  const res = await call({});
  assert.strictEqual(res.statusCode, 503);
  assert.ok(!res.body.main);
});

/* ── route: entitlement matrix (shared entitlement-core rule) ──────────── */

const MATRIX = [
  ['standalone active', [buy('muscle_gain', 'active')], 200, 'standalone'],
  ['standalone past_due', [buy('muscle_gain', 'past_due')], 200, 'standalone'],
  ['standalone refunded', [buy('muscle_gain', 'refunded')], 403],
  ['standalone canceled', [buy('muscle_gain', 'canceled')], 403],
  ['standalone unknown status', [buy('muscle_gain', 'pending')], 403],
  ['a different Program only', [buy('glute_builder', 'active')], 403],
  ['membership active', [buy('ai_membership', 'active')], 200, 'membership'],
  ['membership past_due (dunning window)', [buy('ai_membership', 'past_due')], 200, 'membership'],
  ['membership canceled', [buy('ai_membership', 'canceled')], 403],
  ['membership refunded', [buy('ai_membership', 'refunded')], 403],
  ['refunded Program + active membership', [buy('muscle_gain', 'refunded'), buy('ai_membership', 'active')], 200, 'membership'],
  ['owned Program + canceled membership', [buy('muscle_gain', 'active'), buy('ai_membership', 'canceled')], 200, 'standalone'],
  ['no purchases', [], 403],
];

for (const [name, rows, status, source] of MATRIX) {
  test('entitlement: ' + name + ' → ' + status, async () => {
    reset({ purchases: { 'user-1': rows } }); installFetch();
    const res = await call({});
    assert.strictEqual(res.statusCode, status);
    if (status === 200) {
      assert.strictEqual(res.body.source, source);
      assert.ok(res.body.main.length > 1000 && res.body.intro.length > 500);
    } else {
      assert.ok(!('main' in res.body) && !('intro' in res.body), 'no content on denial');
    }
  });
}

test('membership grants only a Program that is included AND published (mirrors RLS)', async () => {
  for (const [prog, expected] of [
    [{ slug: 'muscle_gain', included_with_membership: false, status: 'published' }, 403],
    [{ slug: 'muscle_gain', included_with_membership: true, status: 'draft' }, 403],
    [{ slug: 'muscle_gain', included_with_membership: true, status: 'published' }, 200],
  ]) {
    reset({ purchases: { 'user-1': [buy('ai_membership', 'active')] } });
    state.programs.muscle_gain = prog; installFetch();
    assert.strictEqual((await call({})).statusCode, expected, JSON.stringify(prog));
  }
});

test('a standalone owner keeps access even if the Program is withdrawn from sale', async () => {
  reset({ purchases: { 'user-1': [buy('muscle_gain', 'active')] } });
  state.programs.muscle_gain = { slug: 'muscle_gain', included_with_membership: false, status: 'archived' };
  installFetch();
  assert.strictEqual((await call({})).statusCode, 200);
});

test('every response is private and uncacheable', async () => {
  reset({ purchases: { 'user-1': [buy('muscle_gain', 'active')] } }); installFetch();
  for (const res of [await call({}), await call({ token: null }), await call({ slug: 'nope' })]) {
    assert.match(res.headers['Cache-Control'], /private/);
    assert.match(res.headers['Cache-Control'], /no-store/);
    assert.strictEqual(res.headers.Vary, 'Authorization');
  }
});

test('each slug returns its own guide', async () => {
  for (const slug of Object.keys(PAGES)) {
    reset({ purchases: { 'user-1': [buy(slug, 'active')] } }); installFetch();
    const res = await call({ slug });
    assert.strictEqual(res.statusCode, 200, slug);
    assert.strictEqual(res.body.slug, slug);
    assert.strictEqual(res.body.main, require('./api/_program-guide-' + slug + '.js').main);
  }
});

/* ── public artifacts: the complete programming is gone ───────────────── */

// Distinctive lines from the moved guides: every workout-table row and every
// phase description. None may appear in any file the site deploys publicly.
function guideFingerprints() {
  const out = [];
  for (const slug of Object.keys(PAGES)) {
    const g = require('./api/_program-guide-' + slug + '.js');
    (g.intro + g.main).split('\n').map((l) => l.trim())
      .filter((l) => /<tr><td>|class="ph-desc"|<td class="ex">/.test(l) && l.length > 40)
      .forEach((l) => out.push(l));
  }
  return out;
}

function publicFiles() {
  const ignored = read('.vercelignore').split('\n').map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#')).map((l) => l.replace(/\/$/, ''));
  const out = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = dir ? dir + '/' + e.name : e.name;
      if (e.name === '.git' || e.name === 'node_modules') continue;
      if (ignored.some((i) => rel === i || rel.startsWith(i + '/'))) continue;
      if (rel === 'api' || rel.startsWith('api/')) continue;   // functions, not static assets
      if (e.isDirectory()) walk(rel);
      else if (/\.(html|js|json|css|txt|xml|webmanifest|md)$/.test(e.name) && !/\.test\.js$/.test(e.name)) out.push(rel);
    }
  })('');
  return out;
}

test('no public file contains the moved guide content', () => {
  const prints = guideFingerprints();
  assert.ok(prints.length > 60, 'fingerprints found: ' + prints.length);
  const files = publicFiles();
  assert.ok(files.includes('program-muscle-gain.html') && files.includes('program-guide.js'));
  for (const f of files) {
    const s = read(f);
    for (const p of prints) assert.ok(!s.includes(p), f + ' still contains: ' + p.slice(0, 80));
  }
});

test('the three pages carry no prescription tables or guide sections', () => {
  for (const [slug, page] of Object.entries(PAGES)) {
    const s = read(page);
    assert.ok(!/\d\s*×\s*\d/.test(s), page + ' has a sets×reps prescription');
    assert.ok(!/<table class="workout">/.test(s), page + ' has a workout table');
    for (const h of ['Training Templates', 'Progression Model', 'Tracking &amp; Check-ins', 'Tracking & Check-ins', 'Swaps</div>']) {
      assert.ok(!s.includes('section-label">' + h), page + ' still has section ' + h);
    }
    assert.match(s, /id="programGuideIntro"/);
    assert.match(s, /id="programGuideMain"/);
    const ent = s.indexOf('<script src="entitlement-core.js">');
    const pg = s.indexOf('<script src="program-guide.js">');
    assert.ok(ent > 0 && pg > ent, page + ' loads program-guide.js after entitlement-core.js');
    assert.match(s, /loadProgramGuide\(\);\s+\/\/ server re-checks entitlement/);
    assert.ok(!s.includes('_program-guide-'), page + ' must not reference the server-only modules');
    void slug;
  }
});

test('the locked state, hero, schedule and Start Workout flow are kept', () => {
  for (const page of Object.values(PAGES)) {
    const s = read(page);
    for (const id of ['lockedState', 'authGate', 'programContent', 'schedSummary', 'schedPreview', 'stickyCta', 'startTodayBtn']) {
      assert.match(s, new RegExp('id="' + id + '"'), page + ' lost #' + id);
    }
    assert.match(s, /class="hero"/);
    assert.match(s, /checkout\.html\?product=/);
    assert.match(s, /resolveProgramAccess\(/);
  }
});

test('development material with complete programming is never deployed', () => {
  const lines = read('.vercelignore').split('\n').map((l) => l.trim());
  for (const entry of ['supabase/', '.claude/', 'docs/', 'benchmarks/', 'nutrition-evaluation/', 'coach-evaluation/', 'scripts/', '*.test.js', 'AGENTS.md', 'CLAUDE.md']) {
    assert.ok(lines.includes(entry), '.vercelignore must exclude ' + entry);
  }
  // Nothing the site serves or runs may depend on an excluded path.
  const deployed = publicFiles().concat(fs.readdirSync(path.join(ROOT, 'api')).map((f) => 'api/' + f));
  for (const f of deployed.filter((x) => /\.(js|html)$/.test(x))) {
    const s = read(f);
    assert.ok(!/require\(['"]\.\.?\/(docs|benchmarks|nutrition-evaluation|coach-evaluation|scripts)\//.test(s), f + ' requires an excluded path');
    assert.ok(!/(src|href)="\/?(docs|benchmarks|nutrition-evaluation|coach-evaluation|scripts)\//.test(s), f + ' links an excluded path');
    assert.ok(!/importScripts\([^)]*(docs|benchmarks)\//.test(s), f + ' imports an excluded path');
  }
});

test('the guide modules are reachable only through the route', () => {
  const clientJs = publicFiles().filter((f) => /\.(js|html)$/.test(f));
  for (const f of clientJs) assert.ok(!read(f).includes('_program-guide-'), f);
  for (const slug of Object.keys(PAGES)) {
    const g = require('./api/_program-guide-' + slug + '.js');
    assert.strictEqual(g.slug, slug);
    assert.ok(!/<script/i.test(g.intro + g.main), 'guide content carries no script');
    assert.ok(!/\son\w+="/i.test(g.intro + g.main), 'guide content carries no inline handlers');
  }
});

/* ── client loader ─────────────────────────────────────────────────────── */

const ProgramGuide = require('./program-guide.js');

function fakeEl() {
  const el = { innerHTML: '', textContent: '', children: [] };
  el.appendChild = (c) => { el.children.push(c); return c; };
  el.ownerDocument = {
    createElement: (tag) => {
      const c = { tag, className: '', textContent: '', href: '', type: '', listeners: {} };
      c.addEventListener = (ev, fn) => { c.listeners[ev] = fn; };
      return c;
    },
  };
  return el;
}

function client(fetchImpl, token) {
  const intro = fakeEl(); const main = fakeEl(); let retries = 0; const calls = [];
  const p = ProgramGuide.load({
    slug: 'muscle_gain',
    getToken: async () => (token === undefined ? 'tok' : token),
    fetch: async (u, o) => { calls.push({ u, o }); return fetchImpl(u, o); },
    introEl: intro, mainEl: main, onRetry: () => { retries++; },
  });
  return p.then((r) => ({ r, intro, main, calls, retries: () => retries }));
}

test('client: success places both parts and sends the bearer token', async () => {
  const { r, intro, main, calls } = await client(async () => ({
    status: 200, json: async () => ({ slug: 'muscle_gain', intro: '<p>i</p>', main: '<p>m</p>' }),
  }));
  assert.deepStrictEqual(r, { ok: true });
  assert.strictEqual(intro.innerHTML, '<p>i</p>');
  assert.strictEqual(main.innerHTML, '<p>m</p>');
  assert.strictEqual(calls[0].u, '/api/program-guide?slug=muscle_gain');
  assert.strictEqual(calls[0].o.headers.Authorization, 'Bearer tok');
  assert.strictEqual(calls[0].o.cache, 'no-store');
});

test('client: 403 shows the ownership message with no retry and no content', async () => {
  const { r, main, intro } = await client(async () => ({ status: 403, json: async () => ({}) }));
  assert.strictEqual(r.reason, 'not_entitled');
  assert.strictEqual(intro.innerHTML, '');
  assert.strictEqual(main.children.length, 1);
  assert.match(main.children[0].textContent, /owners of this program/);
});

test('client: 401 offers sign-in; no token makes no request', async () => {
  const a = await client(async () => ({ status: 401 }));
  assert.strictEqual(a.r.reason, 'no_session');
  assert.strictEqual(a.main.children[1].href, 'auth.html');
  const b = await client(async () => { throw new Error('must not fetch'); }, null);
  assert.strictEqual(b.r.reason, 'no_session');
  assert.strictEqual(b.calls.length, 0);
});

test('client: network error, 5xx or a malformed body offer a retry', async () => {
  for (const impl of [
    async () => { throw new Error('offline'); },
    async () => ({ status: 503, json: async () => ({}) }),
    async () => ({ status: 200, json: async () => ({ slug: 'glute_builder', intro: '', main: '' }) }),
    async () => ({ status: 200, json: async () => { throw new Error('bad json'); } }),
  ]) {
    const { r, main, retries } = await client(impl);
    assert.strictEqual(r.reason, 'retry');
    const btn = main.children.find((c) => c.tag === 'button');
    assert.ok(btn, 'retry button');
    btn.listeners.click(); assert.strictEqual(retries(), 1);
  }
});

test('Auth outages are retryable and never return content', async () => {
  for (const response of [null, { ok: false, status: 503 }, { ok: false, status: 429 }]) {
    let calls = 0;
    global.fetch = async () => {
      calls++;
      if (!response) throw new Error('offline');
      return response;
    };
    const res = await call({});
    assert.strictEqual(res.statusCode, 503);
    assert.strictEqual(calls, 1);
    assert.ok(!res.body.main);
  }
});
