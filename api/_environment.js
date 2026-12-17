/* api/_environment.js — which environment this deployment is, decided on the server from its own
 * variables (roadmap 4.5-I QA isolation, owner round 4, 2026-12-17). Independent of the browser's
 * app-config.js: a page cannot talk a route into QA or production.
 *
 *   production  VERCEL_ENV is "production", or absent (today's runtime; see below) and MM_ENVIRONMENT
 *               is unset or "production". Every route behaves exactly as before.
 *   qa          MM_ENVIRONMENT is "qa" on a NON-production deployment, and the database variables point
 *               at a project that is not production. Database routes run; payments, paid AI and external
 *               APIs are refused (503) whatever keys happen to be set.
 *   disabled    anything else: a Preview or Development deployment without a valid QA identity (for
 *               example one that inherited production variables), a QA label on a production
 *               deployment, an unknown MM_ENVIRONMENT, or a QA identity whose database is production.
 *               Every guarded route answers 503 before reading a secret.
 *
 * VERCEL_ENV absent: the repository holds no evidence that Vercel exposes system variables to these
 * functions in production, so an absent value is treated as production (unchanged) rather than risk an
 * outage. STRICT_UNSET flips that to fail closed once the owner has confirmed the variable is exposed.
 * Never logs a value; reasons name variables only.
 */
'use strict';

const PRODUCTION_REF = 'igzvphmhyrdjjvzbxnuh';
const STRICT_UNSET = false;
// What each environment may do. A route names the one capability it needs.
const CAPABILITIES = Object.freeze({
  production: Object.freeze(['database', 'payments', 'ai', 'external', 'logs']),
  qa: Object.freeze(['database', 'logs']),
  disabled: Object.freeze([]),
});

function supabaseHost(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && !u.username && !u.password && !u.port ? u.hostname.toLowerCase() : null;
  } catch (e) { return null; }
}

function jwtRef(key) {
  const parts = String(key || '').split('.');
  if (parts.length !== 3) return null;
  try { return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).ref || null; } catch (e) { return null; }
}

// serverEnvironment(env) → { name: 'production' | 'qa' | 'disabled', reason }
function serverEnvironment(env) {
  env = env || {};
  const vercel = env.VERCEL_ENV == null ? '' : String(env.VERCEL_ENV);
  const mm = env.MM_ENVIRONMENT == null ? '' : String(env.MM_ENVIRONMENT);
  if (mm !== '' && mm !== 'qa' && mm !== 'production') return { name: 'disabled', reason: 'MM_ENVIRONMENT is not "qa" or "production"' };
  if (vercel !== '' && vercel !== 'production' && vercel !== 'preview' && vercel !== 'development') {
    return { name: 'disabled', reason: 'VERCEL_ENV is unknown' };
  }
  if (mm === 'qa') {
    if (vercel === 'production') return { name: 'disabled', reason: 'MM_ENVIRONMENT=qa on a production deployment' };
    const host = supabaseHost(env.SUPABASE_URL);
    if (!host || !/^[a-z0-9]{20}\.supabase\.co$/.test(host)) return { name: 'disabled', reason: 'SUPABASE_URL is not a Supabase project URL' };
    if (host.indexOf(PRODUCTION_REF) !== -1) return { name: 'disabled', reason: 'SUPABASE_URL is the production project' };
    const ref = jwtRef(env.SUPABASE_SERVICE_ROLE_KEY);
    if (ref === PRODUCTION_REF || (ref !== null && !host.startsWith(ref + '.'))) {
      return { name: 'disabled', reason: 'SUPABASE_SERVICE_ROLE_KEY does not belong to SUPABASE_URL' };
    }
    return { name: 'qa', reason: 'MM_ENVIRONMENT=qa with a non-production project' };
  }
  if (vercel === 'preview' || vercel === 'development') {
    return { name: 'disabled', reason: 'VERCEL_ENV=' + vercel + ' without MM_ENVIRONMENT=qa' };
  }
  if (mm === 'production' && vercel === '') return { name: STRICT_UNSET ? 'disabled' : 'production', reason: 'VERCEL_ENV absent' };
  if (vercel === '') return { name: STRICT_UNSET ? 'disabled' : 'production', reason: 'VERCEL_ENV absent' };
  return { name: 'production', reason: 'VERCEL_ENV=production' };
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

module.exports = { PRODUCTION_REF, STRICT_UNSET, CAPABILITIES, serverEnvironment, allows, allowRoute, jwtRef, supabaseHost };
