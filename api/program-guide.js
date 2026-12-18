// /api/program-guide.js — paid Program guide content, entitlement-checked on the server.
//
// Security remediation PR B (audit A-3, owner decision D2): the complete guide for the three
// standalone Program pages used to ship in each page's static HTML, hidden only by client-side
// JavaScript, so anyone could read it with view-source or curl. The guide now lives in
// api/_program-guide-<slug>.js (bundled into this function, never served as a public asset)
// and is returned ONLY after:
//
//   1. the caller's Supabase bearer token is verified server-side (/auth/v1/user) — the same
//      getUserFromToken pattern as every other route; a client-supplied user id is never trusted;
//   2. the caller's purchases and the Program's catalog row are read with the service role and
//      judged by the SHARED entitlement rule (entitlement-core.js resolveProgramAccess) — the
//      one rule every page already uses, so this route cannot drift from the app:
//        standalone purchase  → active | past_due grants; refunded | canceled | anything else denies
//        membership           → ai_membership active | past_due, and only for a Program that is
//                               included_with_membership AND published (mirrors the database's
//                               program_workouts / program_routines RLS)
//
// FAILS CLOSED: any read failure is a 503 (retryable), never a grant. Responses are
// private and uncacheable. GET only. No guide text is ever logged.

'use strict';
const { allowRoute } = require('./_environment');

const { resolveProgramAccess } = require('../entitlement-core.js');

// Static requires so the bundler includes exactly these files and nothing else.
const GUIDES = {
  muscle_gain: () => require('./_program-guide-muscle_gain.js'),
  fat_loss_blueprint: () => require('./_program-guide-fat_loss_blueprint.js'),
  glute_builder: () => require('./_program-guide-glute_builder.js'),
};

function env() {
  return {
    url: process.env.SUPABASE_URL,
    anon: process.env.SUPABASE_ANON_KEY,
    service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

async function getUserFromToken(e, token) {
  if (!token) return null;
  const r = await fetch(`${e.url}/auth/v1/user`, {
    headers: { apikey: e.anon, Authorization: `Bearer ${token}` },
  });
  if (r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw new Error(`auth ${r.status}`);
  const user = await r.json();
  if (!user || !user.id) throw new Error('Invalid auth response');
  return user;
}

async function svcGet(e, path) {
  const r = await fetch(`${e.url}/rest/v1/${path}`, {
    headers: { apikey: e.service, Authorization: `Bearer ${e.service}` },
  });
  if (!r.ok) throw new Error(`rest ${r.status}`);
  return r.json();
}

// The membership branch is honoured only for a published Program, exactly as the
// RLS policies on program_workouts / program_routines require. A standalone
// purchase is honoured whatever the Program's catalog status (ownership survives
// a Program being withdrawn from sale).
function catalogForEntitlement(row) {
  return {
    slug: row.slug,
    included_with_membership: row.included_with_membership === true && row.status === 'published',
  };
}

function send(res, status, body) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Vary', 'Authorization');
  return res.status(status).json(body);
}

module.exports = async function handler(req, res) {
  // Server-side environment identity (api/_environment.js): refused with 503 outside production
  // unless this deployment is a valid QA environment that may use 'database'.
  if (!allowRoute(res, 'database')) return;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(res, 405, { error: 'Method not allowed' });
  }
  const e = env();
  if (!e.url || !e.anon || !e.service) {
    console.error('program-guide: missing Supabase configuration');
    return send(res, 500, { error: 'Server not configured' });
  }

  const slug = req.query && typeof req.query.slug === 'string' ? req.query.slug : '';
  if (!Object.prototype.hasOwnProperty.call(GUIDES, slug)) {
    return send(res, 404, { error: 'Unknown program' });
  }

  const auth = (req.headers && req.headers.authorization) || '';
  let user;
  try {
    user = await getUserFromToken(e, auth.startsWith('Bearer ') ? auth.slice(7) : null);
  } catch {
    return send(res, 503, { error: 'Try again in a moment.' });
  }
  if (!user || !user.id) return send(res, 401, { error: 'Not authenticated' });

  let program;
  let purchases;
  try {
    const rows = await svcGet(e, `programs?slug=eq.${encodeURIComponent(slug)}` +
      '&select=slug,included_with_membership,status&limit=1');
    program = Array.isArray(rows) ? rows[0] : null;
    purchases = await svcGet(e, `purchases?user_id=eq.${encodeURIComponent(user.id)}` +
      '&select=product,status');
  } catch (err) {
    console.error('program-guide: entitlement read failed', err && err.message);
    return send(res, 503, { error: 'Try again in a moment.' });
  }
  if (!program) return send(res, 404, { error: 'Unknown program' });

  const verdict = resolveProgramAccess(catalogForEntitlement(program), purchases);
  if (!verdict.allowed) {
    return send(res, 403, { error: 'Not entitled', reason: verdict.reason });
  }

  const guide = GUIDES[slug]();
  return send(res, 200, { slug, source: verdict.source, intro: guide.intro, main: guide.main });
};

module.exports.GUIDE_SLUGS = Object.keys(GUIDES);
module.exports.catalogForEntitlement = catalogForEntitlement;
