// auth-flow.test.js — security remediation PR A (audit findings X-1, R-4, S-3).
//
// Pins the rules that make mandatory email confirmation safe to switch on:
// sign-up never confirms whether an address exists, an unconfirmed sign-in
// leads to a resend path, an expired link explains itself, and a password
// reset evicts every other session.

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const AuthFlow = require('./auth-flow.js');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');

/* ── signupOutcome ─────────────────────────────────────────────────────── */

test('a session means signed in (Confirm email OFF, new address)', () => {
  const r = AuthFlow.signupOutcome({ data: { session: { access_token: 'x' }, user: {} }, error: null });
  assert.strictEqual(r.kind, 'signed_in');
});

test('no session means check email (Confirm email ON)', () => {
  const r = AuthFlow.signupOutcome({ data: { session: null, user: { id: 'u' } }, error: null });
  assert.strictEqual(r.kind, 'check_email');
  assert.strictEqual(r.message, AuthFlow.NEUTRAL_SIGNUP);
});

test('an existing address reads exactly like a new one (no enumeration)', () => {
  const byCode = AuthFlow.signupOutcome({ data: {}, error: { code: 'user_already_exists', message: 'User already registered' } });
  const byMsg = AuthFlow.signupOutcome({ data: {}, error: { message: 'User already registered' } });
  const fresh = AuthFlow.signupOutcome({ data: { session: null, user: {} }, error: null });
  for (const r of [byCode, byMsg]) {
    assert.strictEqual(r.kind, fresh.kind);
    assert.strictEqual(r.message, fresh.message);
  }
  assert.ok(!/already registered|already exists/i.test(AuthFlow.NEUTRAL_SIGNUP));
});

test('real errors stay errors with friendly wording', () => {
  const r = AuthFlow.signupOutcome({ data: {}, error: { code: 'weak_password', message: 'raw' } });
  assert.strictEqual(r.kind, 'error');
  assert.match(r.message, /stronger password/);
});

/* ── message / needsConfirmation ───────────────────────────────────────── */

test('login errors never distinguish unknown email from wrong password', () => {
  assert.strictEqual(AuthFlow.message({ code: 'invalid_credentials' }, 'login'), 'Email or password is incorrect.');
  assert.strictEqual(AuthFlow.message({ message: 'Invalid login credentials' }, 'login'), 'Email or password is incorrect.');
});

test('unconfirmed sign-in is detected by code and by legacy message', () => {
  assert.ok(AuthFlow.needsConfirmation({ code: 'email_not_confirmed' }));
  assert.ok(AuthFlow.needsConfirmation({ message: 'Email not confirmed' }));
  assert.ok(!AuthFlow.needsConfirmation({ code: 'invalid_credentials' }));
  assert.ok(!AuthFlow.needsConfirmation(null));
});

test('rate-limit and captcha errors are explained; unknown errors get a context fallback', () => {
  assert.match(AuthFlow.message({ code: 'over_email_send_rate_limit' }, 'resend'), /Too many emails/);
  assert.match(AuthFlow.message({ code: 'over_request_rate_limit' }, 'login'), /Too many attempts/);
  assert.match(AuthFlow.message({ code: 'captcha_failed' }, 'signup'), /human/);
  assert.match(AuthFlow.message({ code: 'something_new' }, 'reset'), /Could not update password/);
  assert.match(AuthFlow.message(undefined, 'login'), /Sign-in failed/);
});

/* ── parseRedirectError ────────────────────────────────────────────────── */

test('an expired confirmation link is recognised in the fragment or the query', () => {
  const h = AuthFlow.parseRedirectError('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired', '');
  assert.deepStrictEqual(h, { code: 'otp_expired', expiredLink: true });
  const q = AuthFlow.parseRedirectError('', '?error=access_denied&error_code=otp_expired');
  assert.strictEqual(q.expiredLink, true);
});

test('a normal return URL carries no error', () => {
  assert.strictEqual(AuthFlow.parseRedirectError('#access_token=abc&type=signup', ''), null);
  assert.strictEqual(AuthFlow.parseRedirectError('', ''), null);
  assert.strictEqual(AuthFlow.parseRedirectError(undefined, undefined), null);
  assert.strictEqual(AuthFlow.parseRedirectError('#%E0%A4%A', ''), null); // malformed → ignored
});

/* ── auth.html wiring ──────────────────────────────────────────────────── */

const AUTH = read('auth.html');

test('auth.html loads AuthFlow after supabase.js and before its inline script', () => {
  const sb = AUTH.indexOf('<script src="supabase.js">');
  const af = AUTH.indexOf('<script src="auth-flow.js">');
  assert.ok(sb > 0 && af > sb, 'auth-flow.js follows supabase.js');
  assert.ok(AUTH.indexOf('function handleSignup', af) > af, 'and precedes the handlers');
});

test('sign-up and resend return to auth.html and use the neutral outcome', () => {
  assert.match(AUTH, /emailRedirectTo:\s*confirmRedirectUrl\(\)/);
  assert.match(AUTH, /origin \+ '\/auth\.html'/);
  assert.match(AUTH, /AuthFlow\.signupOutcome\(result\)/);
  assert.match(AUTH, /auth\.resend\(\{\s*type: 'signup'/);
  assert.ok(!/showMsg\(e\.message/.test(AUTH), 'raw Supabase messages are never shown on auth.html');
});

test('an unconfirmed sign-in opens the resend panel', () => {
  assert.match(AUTH, /AuthFlow\.needsConfirmation\(e\)/);
  assert.match(AUTH, /id="verifyPanel"/);
  assert.match(AUTH, /id="resendBtn"/);
});

test('a confirmation in another tab continues sign-up in this tab', () => {
  assert.match(AUTH, /onAuthStateChange\(function \(event, session\)/);
  assert.match(AUTH, /event !== 'SIGNED_IN' \|\| !verifyPending/);
  assert.match(AUTH, /setTimeout\(function \(\) \{\s*getSession\(\)/, 'no Supabase call inside the callback');
});

test('an expired link is read before supabase-js consumes the URL', () => {
  const capture = AUTH.indexOf('var AUTH_RETURN_HASH = window.location.hash');
  const load = AUTH.indexOf("window.addEventListener('load'");
  assert.ok(capture > 0 && capture < load);
  assert.match(AUTH, /AuthFlow\.parseRedirectError\(AUTH_RETURN_HASH, AUTH_RETURN_SEARCH\)/);
});

test('Google OAuth is unchanged', () => {
  assert.match(AUTH, /provider: 'google'/);
  assert.match(AUTH, /redirectTo: window\.location\.origin \+ '\/onboarding\.html'/);
});

/* ── reset-password.html ───────────────────────────────────────────────── */

const RESET = read('reset-password.html');

test('a password reset signs out every other session after the update succeeds', () => {
  const upd = RESET.indexOf("auth.updateUser({ password: pw1 })");
  const thr = RESET.indexOf('if (res.error) throw res.error;', upd);
  const rev = RESET.indexOf("signOut({ scope: 'others' })", thr);
  assert.ok(upd > 0 && thr > upd && rev > thr, 'revocation runs only after a successful update');
  assert.ok(!/signOut\(\{ scope: 'global' \}\)/.test(RESET), 'never signs out the current session');
});

// Run the real handlers with isolated tab storage and no network.
function authPage(html, auth) {
  const vm = require('node:vm');
  const fields = new Map();
  const storage = new Map();
  const redirects = [];
  const user = { id: 'current' };
  function field(id) {
    if (!fields.has(id)) {
      fields.set(id, {
        style: {}, value: '', classList: { toggle() {} },
        checkValidity: () => true, focus() {}
      });
    }
    return fields.get(id);
  }
  const tab = vm.createContext({
    sessionStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    },
    location: { origin: 'https://example.invalid', replace: url => redirects.push(url) },
    document: { getElementById: field, querySelector: field, addEventListener() {} },
    addEventListener() {},
    setTimeout: callback => callback(),
    getSession: async () => ({ user }),
    getProfile: async () => ({ onboarding_complete: true }),
    supabaseClient: { auth }
  });
  tab.window = tab;
  vm.runInContext(read('onboarding-draft.js'), tab);
  vm.runInContext(read('auth-flow.js'), tab);
  vm.runInContext(read('auth-captcha.js'), tab);
  vm.runInContext(read('password-policy.js'), tab);
  tab.PasswordPolicy.isPwned = async () => false;
  vm.runInContext(html.split('<script>').pop().split('</script>')[0], tab);
  return { tab, field, redirects };
}

test('reset warns on sign-out failure and retries only the sign-out', async () => {
  let updates = 0;
  let attempts = 0;
  const { tab, field, redirects } = authPage(RESET, {
    updateUser: async () => {
      updates++;
      return { data: { user: { id: 'current' } } };
    },
    signOut: async ({ scope }) => {
      assert.equal(scope, 'others');
      attempts++;
      if (attempts === 1) return { error: { message: 'failed' } };
      if (attempts === 2) throw new Error('offline');
      return { error: null };
    }
  });
  field('newPassword').value = field('confirmPassword').value = 'Synthetic123';
  await tab.handleReset();
  assert.match(field('resetMsg').textContent, /other devices may still be signed in/i);
  assert.equal(field('retrySignOut').style.display, 'block');
  await tab.finishReset();
  assert.deepEqual(redirects, []);
  await Promise.all([tab.finishReset(), tab.finishReset()]);
  assert.equal(updates, 1);
  assert.equal(attempts, 3);
  assert.deepEqual(redirects, ['app.html']);
});

test('a retry cannot sign out devices for a different account', async () => {
  let attempts = 0;
  const { tab, field, redirects } = authPage(RESET, {
    updateUser: async () => ({ data: { user: { id: 'current' } } }),
    signOut: async () => { attempts++; throw new Error('offline'); }
  });
  field('newPassword').value = field('confirmPassword').value = 'Synthetic123';
  await tab.handleReset();
  tab.getSession = async () => ({ user: { id: 'another' } });
  await tab.finishReset();
  assert.equal(attempts, 1);
  assert.deepEqual(redirects, []);
  assert.match(field('resetMsg').textContent, /session ended or changed/);
});

test('resend reports delivery failures and keeps account responses neutral', async () => {
  const auth = { resend: async () => { throw new Error('offline'); } };
  const { tab, field } = authPage(AUTH, auth);
  tab.showVerify('Check email', 'pending@example.invalid');
  await tab.handleResend();
  assert.match(field('authMsg').textContent, /Couldn.t send/);
  assert.equal(field('resendBtn').disabled, false);
  auth.resend = async () => ({ error: { code: 'unexpected_failure' } });
  await tab.handleResend();
  assert.match(field('authMsg').className, /error/);
  for (const error of [{ code: 'user_not_found' }, null]) {
    auth.resend = async () => ({ error });
    await tab.handleResend();
    assert.equal(field('verifyCopy').textContent, AuthFlow.RESEND_SENT);
    assert.equal(field('authMsg').className, 'msg');
  }
});

test('correcting an address preserves answers only after an accepted signup', async () => {
  const auth = { signUp: async () => ({ error: { code: 'weak_password' } }) };
  const { tab, field } = authPage(AUTH, auth);
  const original = 'first@example.invalid';
  const corrected = 'corrected@example.invalid';
  const drafts = tab.OnboardingDraft;
  drafts.saveDraft({ age: 35 }, 1, Date.now());
  tab.showVerify('Check email', original);
  assert.equal(field('verifyEmail').readOnly, true);
  tab.correctSignupEmail();
  field('signupName').value = 'Example';
  field('signupPassword').value = 'Synthetic123';
  field('signupEmail').value = corrected;
  await tab.handleSignup();
  assert.equal(drafts.pendingConfirmation(Date.now()), original);
  auth.signUp = async () => ({ data: { session: null } });
  await tab.handleSignup();
  assert.equal(tab.verifyPending, corrected);
  assert.equal(drafts.pendingConfirmation(Date.now()), corrected);
  assert.equal(drafts.loadDraft(Date.now(), original), null);
  assert.equal(drafts.loadDraft(Date.now(), corrected).answers.age, 35);
});

test('pending answers are visible only to the intended email', () => {
  const drafts = require('./onboarding-draft.js');
  const map = new Map();
  global.sessionStorage = {
    getItem: key => map.get(key) || null, setItem: (key, value) => map.set(key, value),
    removeItem: key => map.delete(key),
  };
  try {
    drafts.saveDraft({ age: 35 }, 1, 100);
    drafts.bindConfirmation('First@example.com');
    drafts.bindConfirmation('other@example.com');
    assert.strictEqual(drafts.pendingConfirmation(101), 'first@example.com');
    assert.strictEqual(drafts.pendingConfirmation(101 + drafts.DRAFT_TTL_MS), null);
    assert.strictEqual(drafts.loadDraft(101, 'other@example.com'), null);
    assert.strictEqual(drafts.loadDraft(101), null);
    assert.strictEqual(drafts.loadDraft(101, 'first@example.com').answers.age, 35);
  } finally { delete global.sessionStorage; }
});

test('resend requires a fresh CAPTCHA after both failure and success', async () => {
  const tokens = [];
  const { tab, field } = authPage(AUTH, {
    resend: async ({ options }) => {
      tokens.push(options.captchaToken);
      if (tokens.length === 1) throw new Error('offline');
      return { error: null };
    }
  });
  let token = 'first';
  tab.AuthCaptcha.authOptions = opts => token ? { ...opts, captchaToken: token } : null;
  tab.AuthCaptcha.reset = () => { token = null; };
  tab.showVerify('Check email', 'pending@example.invalid');
  await tab.handleResend();
  assert.match(field('authMsg').textContent, /Couldn.t send/);
  await tab.handleResend();
  assert.equal(field('authMsg').textContent, tab.AuthCaptcha.NEEDED);
  token = 'second';
  await tab.handleResend();
  assert.equal(token, null);
  assert.deepEqual(tokens, ['first', 'second']);
  assert.equal(field('verifyCopy').textContent, AuthFlow.RESEND_SENT);
});
