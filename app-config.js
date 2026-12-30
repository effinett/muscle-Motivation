/* app-config.js — which backend this page talks to (roadmap 4.5-I QA isolation; owner rounds 3 and 4, 2026-12-17).
 *
 * The ONE place a browser page chooses an environment. Three explicit states:
 *
 *   production  the host is a production host (PRODUCTION_HOSTS). Exactly today's configuration
 *               (app-config.test.js pins it against supabase.js, analytics-core.js and vercel.json). A QA
 *               overlay found there is ignored and reported, never used.
 *   qa          the host is a reviewed QA host (QA_HOSTS, empty today) AND a QA overlay is loaded, passes
 *               qaProblems(), and names this exact host in its own `hosts`. Payments, paid AI and funnel
 *               analytics are off by construction.
 *   disabled    everything else: an unknown host (localhost, a Vercel preview, a copy of the site), a
 *               missing, malformed or mismatched overlay. NOTHING is connected and a banner says so. A
 *               non-production host never falls back to production (owner round 4).
 *
 * The overlay is data: window.MM_QA_CONFIG, generated mechanically from app-config.qa.json by
 * scripts/qa-preflight.js, which verifies the JSON (no duplicate keys) and the wrapper byte-for-byte
 * without executing it. It is never committed.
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
  var QA_HOSTS = Object.freeze(['muscle-motivation-qa.vercel.app']);
  var DISABLED = Object.freeze({
    environment: 'disabled', supabaseUrl: null, supabaseAnonKey: null, analyticsEndpoint: null,
    paymentsEnabled: false, aiEnabled: false,
    banner: 'NOT CONNECTED: THIS HOST IS NOT PRODUCTION AND HAS NO VALID QA CONFIGURATION. NOTHING IS SAVED OR SENT.'
  });
  var QA_KEYS = ['aiEnabled', 'analyticsEndpoint', 'banner', 'environment', 'hosts', 'paymentsEnabled', 'supabaseAnonKey', 'supabaseUrl'];
  var HOST_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

  // A page hostname, normalized (lower case, one trailing dot removed), or null when it is not a plain DNS name.
  function normalHost(h) {
    var s = String(h == null ? '' : h).toLowerCase();
    if (s.charAt(s.length - 1) === '.') s = s.slice(0, -1);
    return HOST_RE.test(s) ? s : null;
  }

  // { scheme, host } of an http(s) URL with no credentials and no port, else null.
  function hostOf(url) {
    var s = String(url || '');
    if (typeof URL === 'function') {
      try {
        var u = new URL(s);
        if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password || u.port) return null;
        if (s.slice(0, u.protocol.length + 2).toLowerCase() !== u.protocol + '//') return null;
        return { scheme: u.protocol.slice(0, -1), host: u.hostname.toLowerCase() };
      } catch (e) { return null; }
    }
    var m = /^(https?):\/\/([a-z0-9.-]+)(?:[/?#]|$)/i.exec(s);
    return m ? { scheme: m[1].toLowerCase(), host: m[2].toLowerCase() } : null;
  }
  function isLocal(host) { return host === 'localhost' || host === '127.0.0.1'; }

  // Every reason a QA overlay is unusable on its own; [] means structurally usable.
  function qaProblems(qa) {
    var out = [];
    if (!qa || typeof qa !== 'object' || Array.isArray(qa)) return ['overlay is not an object'];
    var keys = Object.keys(qa).sort();
    if (keys.join(',') !== QA_KEYS.join(',')) out.push('overlay keys are not exactly ' + QA_KEYS.join(','));
    if (qa.environment !== 'qa') out.push('environment is not "qa"');
    var u = hostOf(qa.supabaseUrl);
    if (!u) out.push('supabaseUrl is not a plain http(s) URL');
    else {
      if (u.host.indexOf(PRODUCTION_REF) !== -1) out.push('supabaseUrl is the production project');
      if (!(u.scheme === 'https' && /^[a-z0-9]{20}\.supabase\.co$/.test(u.host)) && !isLocal(u.host)) {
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
    if (!Array.isArray(qa.hosts) || qa.hosts.length < 1) out.push('hosts must list the QA host(s) this overlay is for');
    else qa.hosts.forEach(function (h) {
      var n = normalHost(h);
      if (n === null || n !== h) out.push('hosts entry ' + JSON.stringify(h) + ' is not a lower-case host name');
      else if (PRODUCTION_HOSTS.indexOf(n) !== -1) out.push('hosts lists a production host');
    });
    return out;
  }

  function disabled(reason, problems) { return { config: DISABLED, reason: reason, problems: problems, qaIgnored: false }; }

  // resolve({ hostname, qa }) → { config, reason, problems, qaIgnored }
  function resolve(input) {
    var host = normalHost(input && input.hostname);
    var qa = input ? input.qa : undefined;
    var hasQa = qa !== undefined && qa !== null;
    if (host !== null && PRODUCTION_HOSTS.indexOf(host) !== -1) {
      return { config: PRODUCTION, reason: 'production_host', problems: [], qaIgnored: hasQa };
    }
    var shown = host === null ? '(not a host name)' : host;
    if (!hasQa) return disabled('unknown_host', ['host ' + shown + ' is not a production host and no QA overlay is loaded']);
    var problems = qaProblems(qa);
    if (host === null || QA_HOSTS.indexOf(host) === -1) problems = ['host ' + shown + ' is not a reviewed QA host'].concat(problems);
    else if (Array.isArray(qa.hosts) && qa.hosts.indexOf(host) === -1) problems = ['the overlay is for ' + qa.hosts.join(', ') + ', not ' + host].concat(problems);
    if (problems.length) return disabled('invalid_qa', problems);
    var copy = {};
    QA_KEYS.forEach(function (k) { copy[k] = k === 'hosts' ? Object.freeze(qa.hosts.slice()) : qa[k]; });
    return { config: Object.freeze(copy), reason: 'qa_host', problems: [], qaIgnored: false };
  }

  var cached = null;
  function current() {
    if (cached) return cached.config;
    var w = typeof window !== 'undefined' ? window : null;
    cached = resolve({ hostname: w && w.location ? w.location.hostname : '', qa: w ? w.MM_QA_CONFIG : undefined });
    if (cached.qaIgnored && typeof console !== 'undefined') console.warn('MMAppConfig: QA overlay ignored on a production host.');
    if (cached.problems.length && typeof console !== 'undefined') console.error('MMAppConfig disabled:', cached.problems.join('; '));
    return cached.config;
  }

  // A fixed, visible marker on every QA or disabled page; nothing on production.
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
    QA_HOSTS: QA_HOSTS, DISABLED: DISABLED, QA_KEYS: QA_KEYS,
    qaProblems: qaProblems, resolve: resolve, current: current, showBanner: showBanner, hostOf: hostOf, normalHost: normalHost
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
