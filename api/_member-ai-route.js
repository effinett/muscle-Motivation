'use strict';

// HTTP handler for photo and Coach. NOT DEPLOYED: Vercel does not publish files
// in api/ whose names start with an underscore, and the shipped policy is off.
// One handler serves both features because a deployed file uses one of the
// hosting plan's limited functions. See docs/coach-v1-foundation.md.
const { allowRoute } = require('./_environment');
const { runMemberAI } = require('./_member-ai');
const { POLICY } = require('./_member-ai-policy');
const { reservationService, settlementService } = require('./_member-ai-reservation');
const { providerCall } = require('./_member-ai-provider');
const { photoAdapter } = require('./_photo-parse');
const { coachAdapter } = require('./_coach');
const { FAILED } = require('./_coach-guard');
const { coachReader, ageReader } = require('./_coach-data');

const FIELDS = { photo: ['feature', 'image', 'requestId'], coach: ['feature', 'question', 'requestId', 'today'] };
const MAX_BODY = 2100000;    // a 1.5 MB photo as base64, plus its envelope
const TIMEOUT_MS = 8000;
const ERRORS = {
  400: 'That request could not be read.', 401: 'Not authenticated', 403: 'This is not available on your account.',
  405: 'Method not allowed', 409: 'This request was already sent.', 413: 'That photo is too large.',
  429: 'You have reached the current limit. You can still log and train as normal.',
  502: 'No answer right now. You can still log and train as normal.', 503: 'Not available right now. Try again later.'
};

// Server-owned dependencies. The service role is used for three things only:
// the purchase check, the invitation check and the spending functions. Member records are never read with it.
function buildServices({ url, anonKey, serviceKey, fetch, client, alert }) {
  const service = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const timed = () => AbortSignal.timeout(TIMEOUT_MS);
  const rpcClient = { async rpc(name, params) {
    const r = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', signal: timed(),
      headers: { ...service, 'Content-Type': 'application/json' }, body: JSON.stringify(params) });
    if (!r.ok) return { data: null, error: { status: r.status } };
    return { data: await r.json(), error: null };
  } };
  const call = providerCall(client);
  return {
    async verifyBearer(token) {
      const r = await fetch(`${url}/auth/v1/user`, { signal: timed(), headers: { apikey: anonKey, Authorization: `Bearer ${token}` } });
      if (r.status === 401 || r.status === 403) return null;
      if (!r.ok) throw new Error('auth ' + r.status);
      return r.json();
    },
    async purchasesFor(userId) {
      const r = await fetch(`${url}/rest/v1/purchases?user_id=eq.${encodeURIComponent(userId)}&select=user_id,product,status`,
        { signal: timed(), headers: service });
      if (!r.ok) throw new Error('purchases ' + r.status);
      return r.json();
    },
    async invited(userId) {
      const r = await fetch(`${url}/rest/v1/member_ai_pilot?user_id=eq.${encodeURIComponent(userId)}&select=user_id`, { signal: timed(), headers: service });
      if (!r.ok) throw new Error('pilot ' + r.status);
      const rows = await r.json();
      return Array.isArray(rows) && rows.length === 1 && rows[0].user_id === userId;
    },
    reserveOnce: reservationService(rpcClient),
    settle: settlementService(rpcClient),
    alert,
    adapters: {
      photo: photoAdapter({ call, readAge: ageReader({ url, anonKey, fetch }) }),
      coach: coachAdapter({ call, read: coachReader({ url, anonKey, fetch }), onReject: reason => alert('coach answer rejected: ' + reason) })
    }
  };
}

function createHandler({ policy = POLICY, services, allow = allowRoute }) {
  return async function handler(req, res) {
    if (!allow(res, 'ai')) return;
    const send = (status, body) => {
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.setHeader('Vary', 'Authorization');
      return res.status(status).json(body);
    };
    const fail = (status, extra) => send(status, { error: ERRORS[status] || ERRORS[503], ...extra });
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return fail(405); }
    if (policy?.enabled !== true) return fail(503);
    if (!/^application\/json\b/i.test(req.headers?.['content-type'] || '')) return fail(400);
    if (+(req.headers['content-length'] || 0) > MAX_BODY) return fail(413);
    const body = req.body;
    const fields = body && typeof body === 'object' && Object.hasOwn(FIELDS, body.feature) ? FIELDS[body.feature] : null;
    // Exact fields only. A model, price, limit or account id is never accepted.
    if (!fields || Object.keys(body).sort().join() !== fields.join()) return fail(400);
    try {
      const { feature, requestId, ...input } = body;
      const result = await runMemberAI({ feature, requestId, authorization: req.headers.authorization }, policy, services(), input);
      if (result.status === 200) return send(200, { proposal: result.proposal });
      // A Coach question that ends unanswered always carries the safety text.
      const fallback = result.fallback || (feature === 'coach' && result.status >= 429 ? FAILED : null);
      return fail(result.status, fallback ? { fallback } : undefined);
    } catch {
      return fail(503);      // never log the request: it can hold a photo or a health question
    }
  };
}

module.exports = { createHandler, buildServices };
