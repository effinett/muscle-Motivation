/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Auth Flow Rules  ·  security remediation (PR A)
 *
 * The decisions behind the sign-in, sign-up, resend and reset screens, kept
 * out of the pages so they can be tested offline:
 *
 *   • what a sign-up result means (signed in now, or "check your email");
 *   • which message a Supabase Auth error becomes — worded so the screen never
 *     confirms whether an email address already has an account;
 *   • how an expired or already-used email link reports itself on return.
 *
 * Why this matters: with "Confirm email" ON, Supabase returns an obfuscated
 * user (no session, no error) for an address that already exists, and with it
 * OFF it returns `user_already_exists`. Both must read the same on screen, or
 * the sign-up form becomes an account-lookup tool (audit finding R-4).
 *
 * PURE: no DOM, no fetch, no Supabase, no storage, no clock.
 * Browser: <script src="auth-flow.js"> exposes `AuthFlow`. Node: module.exports.
 * ──────────────────────────────────────────────────────────────────────── */

(function (root) {
  'use strict';

  // One neutral sentence used everywhere a reply could otherwise reveal
  // whether an address is registered.
  var NEUTRAL_SIGNUP =
    'If this email is new to Muscle Motivation, we\'ve sent a link to confirm it. ' +
    'Already have an account? Sign in or reset your password instead.';

  var MESSAGES = {
    invalid_credentials: 'Email or password is incorrect.',
    email_not_confirmed: 'Confirm your email before signing in. We can send you a new link.',
    weak_password: 'Choose a stronger password: at least 10 characters with an uppercase letter, a lowercase letter and a number.',
    same_password: 'Choose a password you haven\'t used on this account before.',
    over_email_send_rate_limit: 'Too many emails were requested. Wait a few minutes and try again.',
    over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.',
    captcha_failed: 'We couldn\'t confirm you\'re human. Complete the check and try again.',
    email_address_invalid: 'Enter a valid email address.',
    validation_failed: 'Check your details and try again.',
    signup_disabled: 'New accounts can\'t be created right now.',
    session_expired: 'Your session expired. Sign in again.',
  };

  // Error codes whose honest wording would confirm an account exists. They
  // are folded into the neutral sign-up outcome instead of shown as errors.
  var ENUMERATING_CODES = ['user_already_exists', 'email_exists'];

  // Codes Supabase returns on a magic, confirmation or recovery link that is
  // expired, already used or otherwise invalid.
  var EXPIRED_LINK_CODES = ['otp_expired', 'otp_disabled', 'flow_state_expired', 'flow_state_not_found', 'bad_code_verifier'];

  function errorCode(error) {
    if (!error || typeof error !== 'object') return null;
    if (typeof error.code === 'string' && error.code) return error.code;
    // Older shapes carry only a message; map the ones we rely on.
    var m = typeof error.message === 'string' ? error.message.toLowerCase() : '';
    if (m.indexOf('invalid login credentials') >= 0) return 'invalid_credentials';
    if (m.indexOf('email not confirmed') >= 0) return 'email_not_confirmed';
    if (m.indexOf('user already registered') >= 0) return 'user_already_exists';
    if (m.indexOf('rate limit') >= 0) return 'over_request_rate_limit';
    if (m.indexOf('captcha') >= 0) return 'captcha_failed';
    return null;
  }

  /**
   * What a signUp() result means for the screen.
   *   'signed_in'   — a session exists (Confirm email OFF and a new address).
   *   'check_email' — no session, or an "already registered" error: show the
   *                   same neutral "check your email" panel either way.
   *   'error'       — a real, non-enumerating error (message attached).
   */
  function signupOutcome(result) {
    var data = result && result.data;
    var error = result && result.error;
    if (error) {
      var code = errorCode(error);
      if (ENUMERATING_CODES.indexOf(code) >= 0) return { kind: 'check_email', message: NEUTRAL_SIGNUP };
      return { kind: 'error', code: code, message: message(error, 'signup') };
    }
    if (data && data.session) return { kind: 'signed_in' };
    return { kind: 'check_email', message: NEUTRAL_SIGNUP };
  }

  /** User-facing wording for an Auth error in a given screen context. */
  function message(error, context) {
    var code = errorCode(error);
    if (ENUMERATING_CODES.indexOf(code) >= 0) return NEUTRAL_SIGNUP;
    if (code && MESSAGES[code]) return MESSAGES[code];
    if (context === 'login') return 'Sign-in failed. Please try again.';
    if (context === 'signup') return 'Sign-up failed. Please try again.';
    if (context === 'resend' || context === 'forgot') return 'Couldn\'t send the email. Please try again.';
    if (context === 'reset') return 'Could not update password. Try the reset link again.';
    return 'Something went wrong. Please try again.';
  }

  /** True when sign-in failed only because the email is not yet confirmed. */
  function needsConfirmation(error) {
    return errorCode(error) === 'email_not_confirmed';
  }

  /**
   * Parse an error Supabase appended to a redirect URL (fragment or query),
   * e.g. "#error=access_denied&error_code=otp_expired&error_description=...".
   * Returns null when the URL carries no auth error.
   */
  function parseRedirectError(hash, search) {
    function read(str) {
      if (typeof str !== 'string' || !str) return null;
      var s = str.charAt(0) === '#' || str.charAt(0) === '?' ? str.slice(1) : str;
      var out = {};
      s.split('&').forEach(function (pair) {
        if (!pair) return;
        var i = pair.indexOf('=');
        var k = i < 0 ? pair : pair.slice(0, i);
        var v = i < 0 ? '' : pair.slice(i + 1);
        try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { /* malformed → skip */ }
      });
      return out;
    }
    var params = [read(hash), read(search)];
    for (var i = 0; i < params.length; i++) {
      var p = params[i];
      if (p && (p.error || p.error_code)) {
        var code = p.error_code || p.error;
        return {
          code: code,
          expiredLink: EXPIRED_LINK_CODES.indexOf(code) >= 0 || p.error === 'access_denied',
        };
      }
    }
    return null;
  }

  var AuthFlow = {
    NEUTRAL_SIGNUP: NEUTRAL_SIGNUP,
    RESEND_SENT: 'If that email is waiting for confirmation, a new link is on its way. Check your inbox and spam.',
    EXPIRED_LINK: 'That link has expired or was already used. Enter your email and we\'ll send a new one.',
    errorCode: errorCode,
    signupOutcome: signupOutcome,
    message: message,
    needsConfirmation: needsConfirmation,
    parseRedirectError: parseRedirectError,
  };

  root.AuthFlow = AuthFlow;
  if (typeof module !== 'undefined' && module.exports) module.exports = AuthFlow;
})(typeof window !== 'undefined' ? window : globalThis);
