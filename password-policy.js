/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Password policy (browser side)  ·  security remediation PR D
 *
 * ONE copy of the rules shown on sign-up (auth.html) and reset
 * (reset-password.html), which previously each kept their own. These checks
 * are for clear, early feedback only: the SAME minimum (10 characters, lower,
 * upper, digit) must also be set in Supabase Auth so a direct API call cannot
 * skip them (audit R-3). Supabase then answers `weak_password`, which
 * auth-flow.js words for the user.
 *
 * The breached-password check uses the Have I Been Pwned k-anonymity range API:
 * the password is SHA-1 hashed in the browser and only the first 5 hex
 * characters leave the device. It FAILS OPEN (timeout, error, no WebCrypto) so
 * it can never block a legitimate change. Supabase's server-side leaked-password
 * protection needs the Pro plan; this is the no-cost alternative (owner D7).
 *
 * Browser: <script src="password-policy.js"> exposes `PasswordPolicy`.
 * Node: module.exports (fetch and crypto are injectable for tests).
 * ──────────────────────────────────────────────────────────────────────── */

(function (root) {
  'use strict';

  var MIN_LENGTH = 10;

  function checks(pw) {
    pw = typeof pw === 'string' ? pw : '';
    return {
      len: pw.length >= MIN_LENGTH,
      upper: /[A-Z]/.test(pw),
      lower: /[a-z]/.test(pw),
      num: /[0-9]/.test(pw),
      sym: /[^A-Za-z0-9]/.test(pw),   // encouraged, never required
    };
  }

  // A user-friendly error string, or null when acceptable.
  function error(pw) {
    var c = checks(pw);
    if (!c.len) return 'Password must be at least ' + MIN_LENGTH + ' characters.';
    if (!c.lower) return 'Password must include a lowercase letter.';
    if (!c.upper) return 'Password must include an uppercase letter.';
    if (!c.num) return 'Password must include a number.';
    return null;
  }

  // True only on a CONFIRMED breach match; false on any failure (fails open).
  async function isPwned(pw, deps) {
    deps = deps || {};
    var f = deps.fetch || (typeof fetch === 'function' ? fetch : null);
    var subtle = deps.subtle || (root.crypto && root.crypto.subtle) || null;
    try {
      if (!f || !subtle) return false;
      var buf = await subtle.digest('SHA-1', new TextEncoder().encode(pw));
      var hash = Array.from(new Uint8Array(buf))
        .map(function (b) { return b.toString(16).padStart(2, '0'); }).join('').toUpperCase();
      var prefix = hash.slice(0, 5), suffix = hash.slice(5);
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, deps.timeoutMs || 2500) : null;
      var res = await f('https://api.pwnedpasswords.com/range/' + prefix, {
        signal: ctrl ? ctrl.signal : undefined,
        headers: { 'Add-Padding': 'true' },   // padded response hides the real match count
      });
      if (timer) clearTimeout(timer);
      if (!res || !res.ok) return false;
      var lines = (await res.text()).split('\n');
      for (var i = 0; i < lines.length; i++) {
        var parts = lines[i].split(':');
        if ((parts[0] || '').trim().toUpperCase() === suffix) {
          // Padding entries carry a count of 0; a real breach hit is > 0.
          return parseInt((parts[1] || '0').trim(), 10) > 0;
        }
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  var PasswordPolicy = { MIN_LENGTH: MIN_LENGTH, checks: checks, error: error, isPwned: isPwned,
    BREACHED: 'That password has appeared in a known data breach. Please choose a different one.' };
  root.PasswordPolicy = PasswordPolicy;
  if (typeof module !== 'undefined' && module.exports) module.exports = PasswordPolicy;
})(typeof window !== 'undefined' ? window : globalThis);
