/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Cloudflare Turnstile for Supabase Auth  ·  security PR D
 *
 * Supabase Auth verifies a CAPTCHA token on sign-up, password sign-in,
 * password-reset requests, resend, OTP and magic links when "Enable CAPTCHA
 * protection" is ON (Authentication → Attack Protection). Because the check is
 * on Supabase's server, a script calling the Auth API directly needs a valid
 * Turnstile token too — the protection cannot be skipped by leaving this page.
 *
 * SITE_KEY is PUBLIC by design (it is in every page that shows the widget).
 * The SECRET key lives only in the Supabase dashboard — never here, never in
 * Vercel, never in chat. Empty SITE_KEY = feature off: no script is loaded,
 * no token is sent, behaviour is exactly as before. Deploy the key FIRST, then
 * switch Supabase CAPTCHA on (the reverse order rejects every sign-in).
 *
 * Browser: <script src="auth-captcha.js"> exposes `AuthCaptcha`.
 * ──────────────────────────────────────────────────────────────────────── */

(function (root) {
  'use strict';

  // ← Owner: paste the Turnstile SITE key here (public). Leave '' to keep CAPTCHA off.
  var SITE_KEY = '';

  var SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var state = { token: null, widgetId: null, loading: null };

  function enabled() { return typeof SITE_KEY === 'string' && SITE_KEY.length > 0; }

  // Merge the current token into a supabase-js options object (pure).
  function withToken(options, token) {
    var out = {};
    var k;
    if (options) for (k in options) if (Object.prototype.hasOwnProperty.call(options, k)) out[k] = options[k];
    if (token) out.captchaToken = token;
    return out;
  }

  function loadScript(doc) {
    if (state.loading) return state.loading;
    state.loading = new Promise(function (resolve, reject) {
      if (root.turnstile) return resolve(root.turnstile);
      var s = doc.createElement('script');
      s.src = SCRIPT; s.async = true; s.defer = true;
      s.onload = function () { resolve(root.turnstile); };
      s.onerror = function () { state.loading = null; reject(new Error('turnstile load failed')); };
      doc.head.appendChild(s);
    });
    return state.loading;
  }

  // Render the widget into `el`. Resolves when the script is ready. No-op when off.
  async function mount(el) {
    if (!enabled() || !el) return false;
    var ts = await loadScript(el.ownerDocument || document);
    el.hidden = false;
    el.style.display = 'flex';
    state.widgetId = ts.render(el, {
      sitekey: SITE_KEY,
      action: 'auth',
      theme: 'dark',
      callback: function (t) { state.token = t; },
      'expired-callback': function () { state.token = null; },
      'error-callback': function () { state.token = null; },
    });
    return true;
  }

  // Options for an Auth call. Off → options unchanged. On without a token →
  // null, so the page asks the person to finish the check instead of sending a
  // request Supabase would reject.
  function authOptions(options) {
    if (!enabled()) return withToken(options, null);
    if (!state.token) return null;
    return withToken(options, state.token);
  }

  // Turnstile tokens are single-use: reset after every Auth call.
  function reset() {
    state.token = null;
    try { if (root.turnstile && state.widgetId != null) root.turnstile.reset(state.widgetId); } catch (e) { /* best-effort */ }
  }

  var AuthCaptcha = {
    enabled: enabled, withToken: withToken, mount: mount, authOptions: authOptions, reset: reset,
    NEEDED: 'Complete the security check, then try again.',
    _state: state, _script: SCRIPT,
  };
  root.AuthCaptcha = AuthCaptcha;
  if (typeof module !== 'undefined' && module.exports) module.exports = AuthCaptcha;
})(typeof window !== 'undefined' ? window : globalThis);
