// /api/nutrition-write.js — trusted nutrition write boundary (edits, source replacement, new entries).
// DRAFT, behind a flag.
//
// Off unless NUTRITION_WRITE_BOUNDARY === 'on' (unset everywhere today → 404). Requires the pending
// migrations nutrition_food_logs_edit_revision.sql + nutrition_write_boundary_v1.sql, which are NOT
// applied. Design and owner decisions: docs/nutrition-write-boundary-design.md.
//
//   • identity from the bearer token (same getUserFromToken pattern as the other routes) — a client
//     user id is never trusted;
//   • the stored row is read with the service role, filtered to that user;
//   • nutrition-write-core.js plans the edit with the SHARED core and quarantine rules;
//   • public.nutrition_apply_log_edit_v1 locks, re-checks revisions and writes atomically.
// No food payload or personal log content is ever logged.
'use strict';
const { allowRoute } = require('./_environment');

const core = require('../food-core.js');
const quarantine = require('../food-quarantine.js');
const panel = require('./_panel.js');
const { nwPlanEdit, nwPlanInsert } = require('../nutrition-write-core.js');

const LOG_COLUMNS = 'id,servings,calories,protein,carbs,fat,grams,fiber,sugar,source,usda_fdc_id,gtin_upc,' +
  'raw_source_data,food_id,edit_revision,values_modified';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MESSAGES = {
  conflict: 'This entry changed somewhere else. Reload to review the latest version — your changes are still in the form.',
  not_found: 'This entry no longer exists. Your changes are still in the form if you want to log it again.',
  invalid_input: 'Check the highlighted value and try again.',
  name_reserved: 'That name belongs to a database food. Save your version under a different name.',
  refresh_required: 'This version of the app is out of date. Refresh to save food changes.',
  quarantined: 'This food has a data issue. Search for another food.',
  implausible: "This food's nutrition data doesn't add up, so it wasn't saved. Search for another food or enter it manually.",
  retry: "Couldn't save right now. Your changes are still in the form — try again.",
};

const HTTP = { saved: 200, already_saved: 200, conflict: 409, name_reserved: 409, not_found: 404, invalid_input: 422,
  invalid_stored_servings: 422, quarantined: 422, implausible: 422, refresh_required: 426 };

function env() {
  return { url: process.env.SUPABASE_URL, anon: process.env.SUPABASE_ANON_KEY, service: process.env.SUPABASE_SERVICE_ROLE_KEY };
}

async function getUserFromToken(e, token) {
  if (!token) return null;
  try {
    const r = await fetch(`${e.url}/auth/v1/user`, { headers: { apikey: e.anon, Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

function serviceHeaders(e) {
  return { apikey: e.service, Authorization: `Bearer ${e.service}`, 'Content-Type': 'application/json' };
}

// → row | null (not found) ; throws on transport/HTTP failure.
async function readOwnedLog(e, userId, logId) {
  const url = `${e.url}/rest/v1/food_logs?id=eq.${encodeURIComponent(logId)}&user_id=eq.${encodeURIComponent(userId)}` +
    `&select=${LOG_COLUMNS}&limit=1`;
  const r = await fetch(url, { headers: serviceHeaders(e) });
  if (!r.ok) throw Object.assign(new Error('read failed'), { status: r.status });
  const rows = await r.json();
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

function reply(res, result, extra) {
  const status = result.status;
  const body = Object.assign({ status }, extra || {});
  if (result.kind) body.kind = result.kind;
  if (result.field) body.field = result.field;
  if (status !== 'saved') body.message = result.message || MESSAGES[status] || MESSAGES.retry;
  return res.status(HTTP[status] || 503).json(body);
}

module.exports = async (req, res) => {
  // Server-side environment identity (api/_environment.js): refused with 503 outside production
  // unless this deployment is a valid QA environment that may use 'database'.
  if (!allowRoute(res, 'database')) return;
  if (process.env.NUTRITION_WRITE_BOUNDARY !== 'on') return res.status(404).json({ error: 'Not found' });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const e = env();
  if (!e.url || !e.anon || !e.service) {
    console.error('nutrition-write: missing SUPABASE configuration');
    return res.status(503).json({ status: 'unavailable', message: MESSAGES.retry });
  }
  try {
    const auth = req.headers.authorization || '';
    const user = await getUserFromToken(e, auth.startsWith('Bearer ') ? auth.slice(7) : null);
    if (!user || !user.id) return res.status(401).json({ error: 'Not authenticated' });

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.log_id !== 'string' || !UUID_RE.test(body.log_id)) {
      return reply(res, { status: 'invalid_input', field: 'request' });
    }
    const deps = { core, quarantine, panel };
    const insert = body.action === 'insert';
    const plan = insert ? nwPlanInsert(body, deps) : nwPlanEdit(await readOwnedLog(e, user.id, body.log_id), body, deps);
    if (!plan.ok) {
      if (plan.status === 'unavailable') return res.status(503).json({ status: 'unavailable', message: MESSAGES.retry });
      return reply(res, plan);
    }

    const fn = insert ? 'nutrition_insert_log_v1' : 'nutrition_apply_log_edit_v1';
    const r = await fetch(`${e.url}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: serviceHeaders(e),
      body: JSON.stringify(Object.assign({ p_user_id: user.id }, plan.rpc)),
    });
    if (!r.ok) {
      // Deadlock/serialization (40P01/40001) and any other failure: nothing was written; retry is safe.
      let code = null;
      try { code = (await r.json()).code || null; } catch { /* ignore */ }
      console.error('nutrition-write: rpc failed', r.status, code);
      return res.status(503).json({ status: 'unavailable', message: MESSAGES.retry });
    }
    const result = await r.json();
    if (!result || typeof result.status !== 'string' || !(result.status in HTTP)) {
      console.error('nutrition-write: unexpected rpc result');
      return res.status(503).json({ status: 'unavailable', message: MESSAGES.retry });
    }
    if (result.status === 'saved' || result.status === 'already_saved') {
      return reply(res, result, { revision: result.revision, food_revision: result.food_revision || null,
        rules_version: plan.rules_version });
    }
    return reply(res, result);
  } catch (err) {
    console.error('nutrition-write: error', err && err.status ? err.status : 'exception');
    return res.status(503).json({ status: 'unavailable', message: MESSAGES.retry });
  }
};

module.exports._internals = { MESSAGES, HTTP, LOG_COLUMNS };
