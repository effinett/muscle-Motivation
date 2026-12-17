/* app-config.js — which backend this page talks to (roadmap 4.5-I QA isolation, owner round 3, 2026-12-17).
 *
 * The ONE place an environment is chosen. Production is the default and is byte-for-byte today's
 * configuration (app-config.test.js pins it against supabase.js, analytics-core.js and vercel.json).
 * A QA build adds a reviewed overlay, window.MM_QA_CONFIG, and nothing else changes value.
 *
 * Rules (fail closed, in this order):
 *   1. A production host (PRODUCTION_HOSTS) is ALWAYS production. A QA overlay there is ignored and reported,
 *      never used: a stray QA file cannot point production at another database.
 *   2. With no overlay, every other host keeps today's behaviour (production backend): local files,
 *      localhost and Vercel previews are unchanged by this module.
 *   3. With an overlay, the host must be on QA_HOSTS (empty today: adding one is a reviewed change) and the
 *      overlay must pass qaProblems(). Otherwise the result is BLOCKED: no backend at all, never production.
 *      A QA build that reaches an unexpected host stops instead of talking to customers' data.
 *
 * Pure except current()/showBanner(), which read window/location/document. Browser global MMAppConfig;
 * Node via module.exports.
 */
(function (root) {
  'use strict';

  var PRODUCTION_REF = 'igzvphmhyrdjjvzbxnuh';
  var PRODUCTION_SUPABASE_URL = 'https://' + PRODUCTION_REF + '.supabase.co';
  var PRODUCTION_ANON_KEY = 'sb_publishable_LzaTBAZzmu1EOO6MsTSiFA_2BdMq9j6';
  var PRODUCTION = Object.freeze({
    environment: 'production',
    supabaseUrl: PRODUCTION_SUPABASE_URL,
    supabaseAnonKey: PRODUCTION_ANON_KEY,
    analyticsEndpoint: PRODUCTION_SUPABASE_URL + '/rest/v1/funnel_events',
    paymentsEnabled: true,
    aiEnabled: true,
    banner: null
  });
  var PRODUCTION_HOSTS = Object.freeze(['musclemotivation.fit', 'www.musclemotivation.fit']);
  // Reviewed QA hosts. Empty: no QA environment exists (creating one needs the owner's approval).
  var QA_HOSTS = Object.freeze([]);
  var BLOCKED = Object.freeze({
    environment: 'blocked', supabaseUrl: null, supabaseAnonKey: null, analyticsEndpoint: null,
    paymentsEnabled: false, aiEnabled: false,
    banner: 'QA BUILD ON AN UNREVIEWED HOST OR WITH AN INVALID QA CONFIGURATION. NOTHING IS CONNECTED.'
  });
  var QA_KEYS = ['aiEnabled', 'analyticsEndpoint', 'banner', 'environment', 'paymentsEnabled', 'supabaseAnonKey', 'supabaseUrl'];

  function hostOf(url) {
    var m = /^(https?):\/\/([^/:?#]+)(?::\d+)?(?:[/?#]|$)/i.exec(String(url || ''));
    return m ? { scheme: m[1].toLowerCase(), host: m[2].toLowerCase() } : null;
  }
  function isLocal(host) { return host === 'localhost' || host === '127.0.0.1'; }

  // Every reason a QA overlay is unusable; [] means usable.
  function qaProblems(qa) {
    var out = [];
    if (!qa || typeof qa !== 'object' || Array.isArray(qa)) return ['overlay is not an object'];
    var keys = Object.keys(qa).sort();
    if (keys.join(',') !== QA_KEYS.join(',')) out.push('overlay keys are not exactly ' + QA_KEYS.join(','));
    if (qa.environment !== 'qa') out.push('environment is not "qa"');
    var u = hostOf(qa.supabaseUrl);
    if (!u) out.push('supabaseUrl is not an http(s) URL');
    else {
      if (u.host.indexOf(PRODUCTION_REF) !== -1) out.push('supabaseUrl is the production project');
      if (!(u.scheme === 'https' && /^[a-z0-9]{20}\.supabase\.co$/.test(u.host)) && !(isLocal(u.host))) {
        out.push('supabaseUrl is neither a Supabase project nor a local stack');
      }
    }
    if (typeof qa.supabaseAnonKey !== 'string' || !qa.supabaseAnonKey) out.push('supabaseAnonKey is missing');
    else if (qa.supabaseAnonKey === PRODUCTION_ANON_KEY) out.push('supabaseAnonKey is the production key');
    if (qa.analyticsEndpoint !== null) out.push('analyticsEndpoint must be null (no funnel telemetry from QA)');
    if (qa.paymentsEnabled !== false) out.push('paymentsEnabled must be false');
    if (qa.aiEnabled !== false) out.push('aiEnabled must be false (no paid AI calls from QA)');
    if (typeof qa.banner !== 'string' || !/\bQA\b/.test(qa.banner) || !/synthetic/i.test(qa.banner)) {
      out.push('banner must say QA and synthetic data');
    }
    return out;
  }

  // resolve({ hostname, qa }) → { config, reason, problems, qaIgnored }
  function resolve(input) {
    var host = String((input && input.hostname) || '').toLowerCase();
    var qa = input ? input.qa : undefined;
    var hasQa = qa !== undefined && qa !== null;
    if (PRODUCTION_HOSTS.indexOf(host) !== -1) {
      return { config: PRODUCTION, reason: 'production_host', problems: [], qaIgnored: hasQa };
    }
    if (!hasQa) return { config: PRODUCTION, reason: 'default', problems: [], qaIgnored: false };
    var problems = qaProblems(qa);
    if (QA_HOSTS.indexOf(host) === -1) problems = ['host ' + (host || '(none)') + ' is not a reviewed QA host'].concat(problems);
    if (problems.length) return { config: BLOCKED, reason: 'blocked', problems: problems, qaIgnored: false };
    return { config: Object.freeze(Object.assign({}, qa)), reason: 'qa_host', problems: [], qaIgnored: false };
  }

  var cached = null;
  function current() {
    if (cached) return cached.config;
    var w = typeof window !== 'undefined' ? window : null;
    cached = resolve({ hostname: w && w.location ? w.location.hostname : '', qa: w ? w.MM_QA_CONFIG : undefined });
    if (cached.qaIgnored && typeof console !== 'undefined') console.warn('MMAppConfig: QA overlay ignored on a production host.');
    if (cached.problems.length && typeof console !== 'undefined') console.error('MMAppConfig blocked:', cached.problems.join('; '));
    return cached.config;
  }

  // A fixed, visible marker on every QA (or blocked) page; nothing on production.
  function showBanner(doc) {
    var c = current();
    if (!c.banner || !doc || !doc.body || doc.getElementById('mm-env-banner')) return false;
    var el = doc.createElement('div');
    el.id = 'mm-env-banner';
    el.setAttribute('role', 'status');
    el.textContent = c.banner;
    el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:6px 12px;' +
      'background:#B1121B;color:#FFFFFF;font:700 12px/1.4 Barlow,system-ui,sans-serif;letter-spacing:.08em;' +
      'text-transform:uppercase;text-align:center;pointer-events:none';
    doc.body.appendChild(el);
    return true;
  }

  var api = {
    PRODUCTION: PRODUCTION, PRODUCTION_REF: PRODUCTION_REF, PRODUCTION_HOSTS: PRODUCTION_HOSTS,
    QA_HOSTS: QA_HOSTS, BLOCKED: BLOCKED, QA_KEYS: QA_KEYS,
    qaProblems: qaProblems, resolve: resolve, current: current, showBanner: showBanner, hostOf: hostOf
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.MMAppConfig = api;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { showBanner(document); });
      else showBanner(document);
    }
  }
})(typeof window !== 'undefined' ? window : this);
