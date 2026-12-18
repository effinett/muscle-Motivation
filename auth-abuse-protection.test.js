// auth-abuse-protection.test.js — security remediation PR D (audit R-2, R-3, S-4, S-5).
//
// Turnstile tokens reach every Supabase Auth call that Supabase can CAPTCHA-check,
// the password rules and breached-password check are one shared module used by
// sign-up and reset, the CSP allows exactly the Turnstile host it needs, and a
// protected page follows a sign-out that happened in another tab.

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const PasswordPolicy = require('./password-policy.js');

/* ── password-policy.js ────────────────────────────────────────────────── */

test('policy: 10+ characters with lower, upper and a digit; symbol optional', () => {
  assert.strictEqual(PasswordPolicy.error('Abcdefghi1'), null);
  assert.match(PasswordPolicy.error('Abcdefgh1'), /at least 10/);
  assert.match(PasswordPolicy.error('ABCDEFGHI1'), /lowercase/);
  assert.match(PasswordPolicy.error('abcdefghi1'), /uppercase/);
  assert.match(PasswordPolicy.error('Abcdefghij'), /number/);
  assert.deepStrictEqual(PasswordPolicy.checks('Abcdefghi1!'), { len: true, upper: true, lower: true, num: true, sym: true });
  assert.strictEqual(PasswordPolicy.error(undefined), 'Password must be at least 10 characters.');
});

async function sha1Upper(s) {
  const b = await webcrypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return Buffer.from(b).toString('hex').toUpperCase();
}

test('breach check: only the 5-char prefix leaves the device; a real hit blocks', async () => {
  const pw = 'Password123';
  const h = await sha1Upper(pw);
  let url = null; let headers = null;
  const hit = await PasswordPolicy.isPwned(pw, {
    subtle: webcrypto.subtle,
    fetch: async (u, o) => { url = u; headers = o.headers; return { ok: true, text: async () => `${h.slice(5)}:42\nABCDEF:0` }; },
  });
  assert.strictEqual(hit, true);
  assert.strictEqual(url, 'https://api.pwnedpasswords.com/range/' + h.slice(0, 5));
  assert.ok(!url.includes(pw) && !url.includes(h.slice(5)));
  assert.strictEqual(headers['Add-Padding'], 'true');
});

test('breach check fails open: padding, no match, HTTP error, network error, no WebCrypto', async () => {
  const pw = 'Password123';
  const h = await sha1Upper(pw);
  const cases = [
    async () => ({ ok: true, text: async () => `${h.slice(5)}:0` }),
    async () => ({ ok: true, text: async () => 'FFFF:3' }),
    async () => ({ ok: false }),
    async () => { throw new Error('offline'); },
  ];
  for (const f of cases) assert.strictEqual(await PasswordPolicy.isPwned(pw, { subtle: webcrypto.subtle, fetch: f }), false);
  assert.strictEqual(await PasswordPolicy.isPwned(pw, { subtle: null, fetch: async () => { throw new Error('x'); } }), false);
});

test('one copy of the rules: both pages delegate to PasswordPolicy', () => {
  for (const page of ['auth.html', 'reset-password.html']) {
    const s = read(page);
    assert.match(s, /<script src="password-policy\.js"><\/script>/, page);
    assert.match(s, /return PasswordPolicy\.error\(pw\);/, page);
    assert.ok(!/pw\.length < 10/.test(s), page + ' keeps no private copy of the rules');
  }
  assert.ok(!/api\.pwnedpasswords\.com\/range/.test(read('auth.html')), 'auth.html keeps no private breach check');
});

test('reset-password checks breached passwords before changing the password', () => {
  const s = read('reset-password.html');
  const pwned = s.indexOf('await PasswordPolicy.isPwned(pw1)');
  const upd = s.indexOf('auth.updateUser({ password: pw1 })');
  assert.ok(pwned > 0 && upd > pwned);
});

/* ── auth-captcha.js ───────────────────────────────────────────────────── */

function loadCaptcha(siteKey) {
  const src = read('auth-captcha.js').replace("var SITE_KEY = '';", `var SITE_KEY = ${JSON.stringify(siteKey)};`);
  const ctx = { window: {}, globalThis: {} };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  return ctx.AuthCaptcha;
}

test('captcha off (no site key): options pass through unchanged, nothing is loaded', () => {
  const C = require('./auth-captcha.js');
  assert.strictEqual(C.enabled(), false);
  assert.deepStrictEqual(C.authOptions({ redirectTo: 'x' }), { redirectTo: 'x' });
  assert.ok(!('captchaToken' in C.authOptions({})));
});

test('captcha on: no token → null (page asks the person); token → merged; reset clears it', () => {
  const C = loadCaptcha('1x00000000000000000000AA');   // Cloudflare's public test site key
  assert.strictEqual(C.enabled(), true);
  assert.strictEqual(C.authOptions({ a: 1 }), null);
  C._state.token = 'tok';
  assert.deepStrictEqual(JSON.parse(JSON.stringify(C.authOptions({ a: 1 }))), { a: 1, captchaToken: 'tok' });
  C.reset();
  assert.strictEqual(C.authOptions({}), null);
});

test('the shipped site key is public-only; no secret lives in the repo', () => {
  const s = read('auth-captcha.js');
  assert.match(s, /var SITE_KEY = '[^']*';/);
  assert.ok(!/secret\s*[:=]\s*['"][^'"]+/i.test(s), 'no secret value');
  assert.ok(!/TURNSTILE_SECRET|0x4AAAAAAA[\w-]{20,}.*secret/i.test(s));
});

test('every CAPTCHA-checked Supabase call on auth.html sends the token and resets it', () => {
  const s = read('auth.html');
  assert.match(s, /<script src="auth-captcha\.js"><\/script>/);
  assert.match(s, /signInWithPassword\(\{ email, password, options: opts \}\)/);
  assert.match(s, /auth\.signUp\(\{ email, password, options: opts \}\)/);
  assert.match(s, /resetPasswordForEmail\(email, opts\)/);
  assert.match(s, /auth\.resend\(\{ type: 'signup', email, options: opts \}\)/);
  assert.strictEqual((s.match(/const opts = AuthCaptcha\.authOptions\(/g) || []).length, 4);
  assert.strictEqual((s.match(/if \(!opts\)/g) || []).length, 4);
  for (const handler of ['handleLogin', 'handleSignup', 'handleForgot', 'handleResend']) {
    const body = s.split('async function ' + handler + '()')[1].split('\n  }')[0];
    assert.match(body, /AuthCaptcha\.reset\(\)/, handler);
  }
  assert.match(s, /id="captchaBox" hidden/);
});

test('CSP allows Turnstile for scripts and frames only', () => {
  const v = JSON.parse(read('vercel.json'));
  const csp = v.headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
  const dir = (n) => (csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(n + ' ')) || '');
  assert.match(dir('script-src'), /https:\/\/challenges\.cloudflare\.com/);
  assert.match(dir('frame-src'), /https:\/\/challenges\.cloudflare\.com/);
  assert.ok(!/cloudflare/.test(dir('connect-src')) && !/cloudflare/.test(dir('default-src')));
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
});

/* ── supabase.js: sign-out in another tab ──────────────────────────────── */

function loadSupabaseJs(session, hostname) {
  const listeners = [];
  const ctx = {
    console,
    // A production page (supabase.js connects only on a production host or through MMAppConfig).
    location: { hostname: hostname === undefined ? 'musclemotivation.fit' : hostname },
    window: {
      location: { href: '', replace(u) { this.replaced = u; } },
      supabase: { createClient: () => ({ auth: {
        getSession: async () => ({ data: { session }, error: null }),
        onAuthStateChange: (cb) => { listeners.push(cb); return { data: { subscription: {} } }; },
      } }) },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(read('supabase.js') + '\nthis.requireAuth = requireAuth;', ctx);
  return { ctx, listeners };
}

test('requireAuth registers one SIGNED_OUT listener that leaves the protected page', async () => {
  const { ctx, listeners } = loadSupabaseJs({ access_token: 't', user: { id: 'u' } });
  await ctx.requireAuth();
  await ctx.requireAuth();
  assert.strictEqual(listeners.length, 1);
  listeners[0]('TOKEN_REFRESHED');
  assert.strictEqual(ctx.window.location.replaced, undefined);
  listeners[0]('SIGNED_OUT');
  assert.strictEqual(ctx.window.location.replaced, 'auth.html');
});

test('no listener is registered for a visitor without a session', async () => {
  const { ctx, listeners } = loadSupabaseJs(null);
  await assert.rejects(() => ctx.requireAuth());
  assert.strictEqual(listeners.length, 0);
  assert.strictEqual(ctx.window.location.href, 'auth.html');
});

test('without app-config.js, a non-production host gets no client at all (never production)', async () => {
  for (const host of ['', 'localhost', 'muscle-motivation-git-x.vercel.app', 'musclemotivation.fit.evil.example']) {
    const { ctx, listeners } = loadSupabaseJs({ access_token: 't', user: { id: 'u' } }, host);
    assert.strictEqual(vm.runInContext('supabaseClient', ctx), null, host);
    await assert.rejects(() => ctx.requireAuth(), host);
    assert.strictEqual(listeners.length, 0);
  }
  const { ctx } = loadSupabaseJs(null, 'WWW.MuscleMotivation.fit.');
  assert.notStrictEqual(vm.runInContext('supabaseClient', ctx), null, 'the production host, normalized');
});

test('session storage is unchanged: one default client, no custom storage', () => {
  const s = read('supabase.js');
  assert.match(s, /createClient\(SUPABASE_URL, SUPABASE_ANON\);/);
  assert.ok(!/storageKey|storage:|persistSession|flowType/.test(s));
});

test('a stalled response body is aborted after headers arrive', { timeout: 1000 }, async () => {
  const hit = await PasswordPolicy.isPwned('Synthetic1', {
    subtle: webcrypto.subtle, timeoutMs: 10,
    fetch: async (_, { signal }) => ({
      ok: true,
      text: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('timeout')))),
    }),
  });
  assert.strictEqual(hit, false);
});

test('Routine Studio subscribes to cross-tab sign-out', () => {
  const { ctx, listeners } = loadSupabaseJs(null);
  const startup = read('routine-studio.html').match(/^watchSignedOut\(\);$/m);
  assert.ok(startup);
  vm.runInContext(startup[0], ctx);
  listeners[0]('SIGNED_OUT');
  assert.strictEqual(ctx.window.location.replaced, 'auth.html');
});
