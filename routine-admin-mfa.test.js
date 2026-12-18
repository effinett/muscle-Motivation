// routine-admin-mfa.test.js — security remediation PR C (audit A-4 / M-1, owner decision D4).
//
// Every Routine Studio action requires: a valid Supabase session (verified server-side),
// an allowlisted author id (server-only env), AND an aal2 session (authenticator-app
// two-step verification completed in this session). Nothing the browser controls —
// body fields, headers, storage — can satisfy the aal2 check, because the claim is
// read only from the token Supabase Auth has just validated.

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

const ROUTE = path.join(__dirname, 'api', 'routine-admin.js');
const AdminMfa = require('./admin-mfa.js');
const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (claims) => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(claims) + '.sig';

const AUTHOR = 'aaaaaaaa-0000-0000-0000-000000000001';
const MEMBER = 'bbbbbbbb-0000-0000-0000-000000000002';

const TOKENS = {
  author_aal1: jwt({ sub: AUTHOR, aal: 'aal1', role: 'authenticated' }),
  author_phone: jwt({ sub: AUTHOR, aal: 'aal2', amr: [{ method: 'mfa/phone' }] }),
  author_aal2: jwt({ sub: AUTHOR, aal: 'aal2', amr: [{ method: 'totp' }], role: 'authenticated' }),
  member_aal2: jwt({ sub: MEMBER, aal: 'aal2', role: 'authenticated' }),
  member_aal1: jwt({ sub: MEMBER, aal: 'aal1', role: 'authenticated' }),
  author_noaal: jwt({ sub: AUTHOR, role: 'authenticated' }),
  // Valid for AUTHOR per Supabase (stubbed) but the payload names someone else.
  author_subswap: jwt({ sub: MEMBER, aal: 'aal2', amr: [{ method: 'totp' }] }),
  not_a_jwt: 'opaque-token-value',
};
// What Supabase Auth says each token belongs to (stub of /auth/v1/user).
const OWNER = {
  [TOKENS.author_aal1]: AUTHOR, [TOKENS.author_aal2]: AUTHOR, [TOKENS.member_aal2]: MEMBER,
  [TOKENS.member_aal1]: MEMBER, [TOKENS.author_noaal]: AUTHOR, [TOKENS.author_phone]: AUTHOR, [TOKENS.author_subswap]: AUTHOR,
  [TOKENS.not_a_jwt]: AUTHOR,
};

let restCalls = 0;
function install() {
  restCalls = 0;
  global.fetch = async (url, opts) => {
    const u = String(url);
    if (u.endsWith('/auth/v1/user')) {
      const t = (opts.headers.Authorization || '').replace('Bearer ', '');
      return OWNER[t] ? { ok: true, json: async () => ({ id: OWNER[t] }) } : { ok: false };
    }
    restCalls++;
    return { ok: true, status: 200, text: async () => '[]' };
  };
  process.env.SUPABASE_URL = PRODUCTION_URL;
  process.env.SUPABASE_ANON_KEY = 'anon';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
  process.env.ROUTINE_ADMIN_USER_IDS = AUTHOR;
  delete require.cache[require.resolve(ROUTE)];
  return require(ROUTE);
}

function res() {
  const r = { statusCode: null, body: null, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
}

async function call(token, body, extraHeaders) {
  const handler = install();
  const r = res();
  await handler({
    method: 'POST',
    headers: Object.assign(token ? { authorization: 'Bearer ' + token } : {}, extraHeaders || {}),
    body: Object.assign({ action: 'list' }, body || {}),
  }, r);
  return r;
}

test('author with aal2 → allowed (reaches the data layer)', async () => {
  const r = await call(TOKENS.author_aal2);
  assert.strictEqual(r.statusCode, 200);
  assert.ok(restCalls > 0);
});

test('author with aal1 → 403 mfa_required, no data touched, for every action', async () => {
  for (const action of ['list', 'get', 'create', 'update', 'publish', 'unpublish', 'assign', 'unassign', 'assignments']) {
    const r = await call(TOKENS.author_aal1, { action, id: 'x', name: 'n' });
    assert.strictEqual(r.statusCode, 403, action);
    assert.strictEqual(r.body.code, 'mfa_required', action);
    assert.strictEqual(restCalls, 0, action + ' must not reach the database');
  }
});

test('missing aal claim or a non-JWT token fails closed', async () => {
  for (const t of [TOKENS.author_noaal, TOKENS.author_phone, TOKENS.not_a_jwt]) {
    const r = await call(t);
    assert.strictEqual(r.statusCode, 403);
    assert.strictEqual(r.body.code, 'mfa_required');
    assert.strictEqual(restCalls, 0);
  }
});

test('the token payload must name the user Supabase verified', async () => {
  const r = await call(TOKENS.author_subswap);
  assert.strictEqual(r.statusCode, 403);
  assert.strictEqual(r.body.code, 'mfa_required');
});

test('client-controlled values cannot satisfy aal2', async () => {
  const r = await call(TOKENS.author_aal1, { aal: 'aal2', claims: { aal: 'aal2' } },
    { 'x-aal': 'aal2', 'x-mfa': 'true' });
  assert.strictEqual(r.statusCode, 403);
  assert.strictEqual(r.body.code, 'mfa_required');
});

test('non-authors get the same plain 403 with or without MFA (nothing revealed)', async () => {
  for (const t of [TOKENS.member_aal1, TOKENS.member_aal2]) {
    const r = await call(t);
    assert.strictEqual(r.statusCode, 403);
    assert.deepStrictEqual(r.body, { error: 'Not authorized' });
    assert.strictEqual(restCalls, 0);
  }
});

test('signed out or forged token → 401', async () => {
  assert.strictEqual((await call(null)).statusCode, 401);
  assert.strictEqual((await call(jwt({ sub: AUTHOR, aal: 'aal2' }) + 'x')).statusCode, 401);
});

test('allowlist still fails closed when unset, even with aal2', async () => {
  const handler = install();
  delete process.env.ROUTINE_ADMIN_USER_IDS;
  const r = res();
  await handler({ method: 'POST', headers: { authorization: 'Bearer ' + TOKENS.author_aal2 }, body: { action: 'list' } }, r);
  assert.strictEqual(r.statusCode, 403);
  assert.deepStrictEqual(r.body, { error: 'Not authorized' });
});

test('claims are read only after Supabase Auth validates the token', () => {
  const src = read('api/routine-admin.js');
  const verify = src.indexOf('const user = await getUserFromToken(token);');
  const allow = src.indexOf('if (!isPlatformAuthor(user.id))', verify);
  const aal = src.indexOf('if (!hasAal2(verifiedTokenClaims(token), user.id))', allow);
  assert.ok(verify > 0 && allow > verify && aal > allow, 'verify → allowlist → aal2');
});

/* ── admin-mfa.js ──────────────────────────────────────────────────────── */

test('plan: a verified authenticator is challenged', () => {
  const p = AdminMfa.plan({ totp: [{ id: 'f1', factor_type: 'totp', status: 'verified' }], all: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] });
  assert.deepStrictEqual(p, { mode: 'challenge', factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] });
});

test('plan: no verified factor → enroll, clearing abandoned unverified TOTP enrolments', () => {
  const p = AdminMfa.plan({ totp: [], all: [{ id: 'u1', factor_type: 'totp', status: 'unverified' }, { id: 'p1', factor_type: 'phone', status: 'unverified' }] });
  assert.deepStrictEqual(p, { mode: 'enroll', staleIds: ['u1'] });
  assert.deepStrictEqual(AdminMfa.plan(null), { mode: 'enroll', staleIds: [] });
});

test('isMfaRequired only on the server\'s explicit answer', () => {
  assert.ok(AdminMfa.isMfaRequired({ status: 403, body: { code: 'mfa_required' } }));
  assert.ok(!AdminMfa.isMfaRequired({ status: 403, body: { error: 'Not authorized' } }));
  assert.ok(!AdminMfa.isMfaRequired({ status: 200, body: { code: 'mfa_required' } }));
});

test('codes must be exactly six digits', () => {
  assert.ok(AdminMfa.validCode('123456'));
  assert.ok(AdminMfa.validCode(' 123456 '));
  for (const c of ['12345', '1234567', 'abcdef', '', null]) assert.ok(!AdminMfa.validCode(c), String(c));
});

/* ── routine-studio.html wiring ────────────────────────────────────────── */

test('studio shows MFA only on the server\'s mfa_required answer and verifies via Supabase', () => {
  const s = read('routine-studio.html');
  assert.match(s, /<script src="admin-mfa\.js"><\/script>/);
  assert.match(s, /if \(AdminMfa\.isMfaRequired\(probe\)\) \{ await startMfa\(\); return; \}/);
  assert.match(s, /mfa\.challengeAndVerify\(\{ factorId: factorId, code: code \}\)/);
  assert.match(s, /mfa\.enroll\(\{ factorType: 'totp'/);
  assert.match(s, /id="mfaBackupBtn"/, 'a backup authenticator can be added (lock-out protection)');
  assert.ok(!/localStorage|sessionStorage/.test(s), 'no MFA state in browser storage');
  assert.ok(!/aal2/.test(s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '')),
    'the page never decides aal2 itself');
});

test('a returning author can choose the second authenticator', async () => {
  const elements = {};
  const picker = { replaceChildren() {}, add(option) { this.value ||= option.value; } };
  const factors = ['first', 'backup'].map(id => ({ id, factor_type: 'totp', status: 'verified' }));
  let request;
  const ctx = {
    document: { getElementById: id => id === 'mfaFactor' ? picker : (elements[id] ||= {}) },
    Option: function (label, value) { this.value = value; },
    window: { addEventListener() {} }, AdminMfa, watchSignedOut() {},
    supabaseClient: { auth: { mfa: {
      listFactors: async () => ({ data: { all: factors, totp: factors } }),
      challengeAndVerify: async input => { request = input; return { error: true }; },
    } } },
  };
  require('node:vm').runInNewContext(read('routine-studio.html').split('<script>').pop().split('</script>')[0], ctx);
  await ctx.startMfa();
  assert.strictEqual(elements.mfaChoose.hidden, false);
  picker.value = 'backup';
  elements.mfaCode.value = '123456';
  await ctx.mfaSubmit();
  assert.strictEqual(request.factorId, 'backup');
});
