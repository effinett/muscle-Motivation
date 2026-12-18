/* api/_environment.js — which environment this deployment is, decided on the server from its own
 * variables (roadmap 4.5-I QA isolation, owner round 4 and corrections, 2026-12-17). Independent of the
 * browser's app-config.js: a page cannot talk a route into QA or production.
 *
 * Every state needs EXPLICIT deployment identity. Absent or malformed metadata never means production.
 *
 *   production  VERCEL_ENV is exactly "production" (the explicit deployment identity Vercel sets),
 *               MM_ENVIRONMENT is unset or "production", MM_QA_PROJECT_REF is unset, SUPABASE_URL, when
 *               configured, is exactly the verified production endpoint (PRODUCTION_URL, the same URL the
 *               live app's public config uses), character for character with at most one trailing "/"
 *               (any other host, project, port — :443 included — case, whitespace or shape is refused), and a
 *               JWT-format service-role key's decoded `ref` claim names production. Every route behaves as
 *               before.
 *   qa          VERCEL_ENV is "preview" or "development", MM_ENVIRONMENT is "qa", and the QA credential
 *               identity is complete and consistent:
 *                 - MM_QA_PROJECT_REF is a non-production project ref;
 *                 - SUPABASE_URL is exactly that project;
 *                 - the service-role key's decoded `ref` claim (and the anon key's, if it is a JWT) names
 *                   that project;
 *                 - no production-only secret is present (an unsafe overlay of production variables);
 *                 - SITE_URL is not the production site.
 *               Database routes run. Payments, paid AI and external APIs are refused (503).
 *   disabled    anything else:
 *                 - VERCEL_ENV absent, empty or unknown;
 *                 - a Preview or Development deployment without a complete QA identity (for example one
 *                   that inherited production variables);
 *                 - a QA label on production, or production metadata with non-production credentials;
 *                 - a missing, unknown or mismatched QA credential identity, or a production endpoint or
 *                   secret in a QA deployment.
 *               Every guarded route answers 503 before reading a secret.
 *
 * Decoded claims are NOT cryptographic verification. decodedJwtRef reads a JWT's payload without checking
 * its signature (this module holds no signing secret and never should): it catches a key pasted from the
 * wrong project, never a forged one. A forged key gains nothing here: Supabase verifies every key against
 * the configured host when it is used, and the host itself is pinned (production) or matched to
 * MM_QA_PROJECT_REF (QA). Non-JWT keys (sb_secret_…) carry no claim: production leaves them to that
 * host check; QA refuses them, because its identity must be readable.
 *
 * Rollout: this changes nothing until it is merged. Merging needs the owner to verify that the
 * production runtime really receives VERCEL_ENV=production. The steps are in
 * docs/security/environment-identity-rollout.md. Never logs a value; reasons name variables only.
 */
'use strict';

const PRODUCTION_REF = 'igzvphmhyrdjjvzbxnuh';
const PRODUCTION_HOST = PRODUCTION_REF + '.supabase.co';
// The ONE production database endpoint a production deployment may be configured with.
const PRODUCTION_URL = 'https://' + PRODUCTION_HOST;
const PRODUCTION_SITES = ['musclemotivation.fit', 'www.musclemotivation.fit'];
const REF = /^[a-z0-9]{20}$/;
// Present in a QA deployment only when production variables leaked into it: refuse to run at all.
const PRODUCTION_ONLY = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_MEMBERSHIP', 'STRIPE_PRICE_GLUTE',
  'STRIPE_PRICE_MUSCLE_GAIN', 'STRIPE_PRICE_FAT_LOSS', 'ANTHROPIC_API_KEY', 'USDA_API_KEY'];
// What each environment may do. A route names the one capability it needs.
const CAPABILITIES = Object.freeze({
  production: Object.freeze(['database', 'payments', 'ai', 'external', 'logs']),
  qa: Object.freeze(['database', 'logs']),
  disabled: Object.freeze([]),
});

// Exact endpoint match: the configured value must be the string "https://<host>", optionally with ONE
// trailing "/". No parsing, so nothing is normalized away: an explicit port (even the default :443), letter
// case, surrounding or embedded whitespace, a query, a fragment, a path, a backslash, a dot segment or a
// percent-encoded host is a different value and is refused (owner review 2026-12-18).
function exactEndpoint(raw, host) {
  if (typeof raw !== 'string' || typeof host !== 'string' || host === '') return false;
  const want = 'https://' + host;
  return raw === want || raw === want + '/';
}

function supabaseHost(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && (u.pathname === '/' || u.pathname === '')
      && !u.search && !u.hash ? u.hostname.toLowerCase() : null;
  } catch (e) { return null; }
}

// The `ref` claim decoded from a JWT-format key's payload, or null. UNVERIFIED: the signature is not
// checked (see the header). A consistency check against misconfiguration, never proof of origin.
function decodedJwtRef(key) {
  const parts = String(key || '').split('.');
  if (parts.length !== 3) return null;
  try {
    const ref = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).ref;
    return typeof ref === 'string' && REF.test(ref) ? ref : null;
  } catch (e) { return null; }
}

function siteHost(url) {
  try { return new URL(String(url)).hostname.toLowerCase().replace(/\.$/, ''); } catch (e) { return null; }
}

const set = (env, k) => env[k] != null && String(env[k]) !== '';
// A JWT-shaped key carries its project; a key of another shape (sb_secret_…, sb_publishable_…) does not.
const jwtShaped = (key) => String(key || '').split('.').length === 3;

// serverEnvironment(env) → { name: 'production' | 'qa' | 'disabled', reason }
function serverEnvironment(env) {
  env = env || {};
  const vercel = env.VERCEL_ENV == null ? '' : String(env.VERCEL_ENV);
  const mm = env.MM_ENVIRONMENT == null ? '' : String(env.MM_ENVIRONMENT);
  if (mm !== '' && mm !== 'qa' && mm !== 'production') return { name: 'disabled', reason: 'MM_ENVIRONMENT is not "qa" or "production"' };
  if (vercel === '') return { name: 'disabled', reason: 'VERCEL_ENV absent: deployment identity unknown' };
  if (vercel !== 'production' && vercel !== 'preview' && vercel !== 'development') {
    return { name: 'disabled', reason: 'VERCEL_ENV is unknown' };
  }
  const host = supabaseHost(env.SUPABASE_URL);
  const serviceRef = decodedJwtRef(env.SUPABASE_SERVICE_ROLE_KEY);   // decoded claim, unverified
  if (vercel === 'production') {
    if (mm === 'qa') return { name: 'disabled', reason: 'MM_ENVIRONMENT=qa on a production deployment' };
    // The database endpoint is pinned: a configured SUPABASE_URL must be exactly the verified production
    // endpoint. Another project, a custom or arbitrary HTTPS host, a path, port or malformed value is never
    // production. (Unset is left to the route's own configuration check: it reaches no database at all.)
    if (set(env, 'SUPABASE_URL') && !exactEndpoint(env.SUPABASE_URL, PRODUCTION_HOST)) {
      return { name: 'disabled', reason: 'VERCEL_ENV=production but SUPABASE_URL is not the verified production endpoint' };
    }
    if (jwtShaped(env.SUPABASE_SERVICE_ROLE_KEY) && serviceRef !== PRODUCTION_REF) {
      return { name: 'disabled', reason: 'VERCEL_ENV=production but the decoded ref claim of SUPABASE_SERVICE_ROLE_KEY is not production (claim only, unverified)' };
    }
    if (set(env, 'MM_QA_PROJECT_REF')) return { name: 'disabled', reason: 'MM_QA_PROJECT_REF set on a production deployment' };
    return { name: 'production', reason: 'VERCEL_ENV=production with the pinned production endpoint' };
  }
  if (mm !== 'qa') return { name: 'disabled', reason: 'VERCEL_ENV=' + vercel + ' without MM_ENVIRONMENT=qa' };
  // QA: the credential identity must be explicit, complete and consistent.
  const qaRef = env.MM_QA_PROJECT_REF == null ? '' : String(env.MM_QA_PROJECT_REF);
  if (!REF.test(qaRef)) return { name: 'disabled', reason: 'MM_QA_PROJECT_REF is missing or not a project ref' };
  if (qaRef === PRODUCTION_REF) return { name: 'disabled', reason: 'MM_QA_PROJECT_REF is the production project' };
  if (!host || !/^[a-z0-9]{20}\.supabase\.co$/.test(host)) return { name: 'disabled', reason: 'SUPABASE_URL is not a Supabase project URL' };
  if (host.indexOf(PRODUCTION_REF) !== -1) return { name: 'disabled', reason: 'SUPABASE_URL is the production project' };
  if (host !== qaRef + '.supabase.co') return { name: 'disabled', reason: 'SUPABASE_URL does not match MM_QA_PROJECT_REF' };
  if (!exactEndpoint(env.SUPABASE_URL, qaRef + '.supabase.co')) {
    return { name: 'disabled', reason: 'SUPABASE_URL is not exactly https://<MM_QA_PROJECT_REF>.supabase.co (optional trailing /)' };
  }
  if (serviceRef === null) return { name: 'disabled', reason: 'SUPABASE_SERVICE_ROLE_KEY is missing or has no readable ref claim' };
  if (serviceRef !== qaRef) return { name: 'disabled', reason: 'the decoded ref claim of SUPABASE_SERVICE_ROLE_KEY is not MM_QA_PROJECT_REF' };
  if (jwtShaped(env.SUPABASE_ANON_KEY) && decodedJwtRef(env.SUPABASE_ANON_KEY) !== qaRef) {
    return { name: 'disabled', reason: 'the decoded ref claim of SUPABASE_ANON_KEY is not MM_QA_PROJECT_REF' };
  }
  for (const k of PRODUCTION_ONLY) if (set(env, k)) return { name: 'disabled', reason: k + ' is set in a QA deployment (unsafe overlay)' };
  if (set(env, 'SITE_URL') && PRODUCTION_SITES.indexOf(siteHost(env.SITE_URL)) !== -1) {
    return { name: 'disabled', reason: 'SITE_URL is the production site in a QA deployment' };
  }
  return { name: 'qa', reason: 'MM_ENVIRONMENT=qa with a consistent non-production identity (host matched, key claims decoded, not cryptographically verified)' };
}

function allows(capability, env) {
  const e = serverEnvironment(env);
  return { ok: CAPABILITIES[e.name].indexOf(capability) !== -1, environment: e.name, reason: e.reason };
}

let logged = false;
// The first line of every guarded route. true → continue; false → a 503 was sent.
function allowRoute(res, capability, env) {
  const a = allows(capability, env || process.env);
  if (a.ok) return true;
  if (!logged) { logged = true; console.error('environment guard: ' + a.environment + ' (' + a.reason + '); "' + capability + '" refused'); }
  res.setHeader('Cache-Control', 'no-store');
  res.status(503).json({ error: a.environment === 'qa' ? 'Not available in the QA environment.' : 'This deployment is not connected.' });
  return false;
}

module.exports = { PRODUCTION_REF, PRODUCTION_URL, PRODUCTION_ONLY, CAPABILITIES, serverEnvironment, allows, allowRoute, decodedJwtRef, supabaseHost, exactEndpoint };
