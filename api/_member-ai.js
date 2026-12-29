'use strict';
// Draft server dependency for photo and Coach. No public route or default
// transport. The caller must first pass allowRoute(res, 'ai'). Only inject
// server-owned policy and services, never a client body or client-side flags.
const { entHasQualifyingMembership } = require('../entitlement-core');
const { worstCaseMicros, chargeMicros, validRates } = require('./_member-ai-policy');

const FEATURES = ['photo', 'coach'];
const MAX_TIMEOUT_MS = 60000;
const positive = n => Number.isSafeInteger(n) && n > 0;

async function verifyMember(authorization, services) {
  if (typeof authorization !== 'string' || !/^Bearer \S+$/.test(authorization)) return { status: 401 };
  try {
    const user = await services.verifyBearer(authorization.slice(7));
    if (typeof user?.id !== 'string' || !user.id.trim()) return { status: 401 };
    const rows = await services.purchasesFor(user.id);
    if (!Array.isArray(rows) || rows.some(row => row?.user_id !== user.id)) return { status: 503 };
    if (!entHasQualifyingMembership(rows)) return { status: 403 };
    return { status: 200, user: { id: user.id } };
  } catch { return { status: 503 }; }
}

// The paid features are invite-only. Checked before any member record is read, and
// again inside the reservation transaction. The table limits the number of places.
async function verifyInvited(authorization, services) {
  const member = await verifyMember(authorization, services);
  if (member.status !== 200) return member;
  try { return await services.invited(member.user.id) === true ? member : { status: 403 }; } catch { return { status: 503 }; }
}

// Fails closed on any missing switch, model, price, budget or limit.
function limitFor(feature, policy) {
  const limit = policy?.features?.[feature];
  const ok = policy?.enabled === true && limit?.enabled === true &&
    positive(policy.monthlyMicros) && positive(policy.memberMonthlyMicros) && positive(policy.quickLogMicros) &&
    positive(limit.maxMicros) && positive(limit.dailyRequests) && positive(limit.maxOutputTokens) &&
    positive(limit.timeoutMs) && limit.timeoutMs <= MAX_TIMEOUT_MS && validRates(limit.rates) &&
    typeof limit.model === 'string' && !!limit.model.trim() &&
    limit.maxMicros <= Math.min(policy.monthlyMicros, policy.memberMonthlyMicros);
  return ok ? limit : null;
}
const validRequestId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{16,80}$/.test(id);

// Checks that need no network. Returns { status } to refuse, or { limit }.
function screen({ feature, requestId } = {}, policy) {
  if (!FEATURES.includes(feature)) return { status: 403 };
  const limit = limitFor(feature, policy);
  if (!limit) return { status: 503 };
  if (!validRequestId(requestId)) return { status: 400 };
  return { limit };
}

async function reserve({ feature, requestId }, userId, limit, policy, services) {
  try {
    // A single durable transaction must claim this request and reserve the
    // upper bound across both features before any provider call. A replay
    // never grants a second call. Unknown outcomes keep the reservation.
    const result = await services.reserveOnce({
      userId, feature, requestId, model: limit.model,
      maxMicros: limit.maxMicros, dailyRequests: limit.dailyRequests,
      memberMonthlyMicros: policy.memberMonthlyMicros, monthlyMicros: policy.monthlyMicros,
      quickLogMicros: policy.quickLogMicros
    });
    if (result === 'exhausted') return { status: 429 };
    if (result === 'not_invited') return { status: 403 };
    if (result === 'duplicate') return { status: 409 };
    if (result !== 'reserved') return { status: 503 };
    return { status: 200, userId, model: limit.model, requestId };
  } catch {
    return { status: 503 };
  }
}

async function authorize(request, policy, services) {
  const { status, limit } = screen(request, policy);
  if (!limit) return { status };
  const member = await verifyInvited(request.authorization, services);
  if (member.status !== 200) return member;
  return reserve(request, member.user.id, limit, policy, services);
}

// Offline integration seam. No endpoint, credential or transport is configured.
//
// An adapter supplies, in the order used:
//   prepare(input)          local size and format checks only, no I/O. Required.
//   load(owner, prepared)   optional. Reads the verified member's own context.
//                           Returns { payload } for the model, or { proposal } to
//                           answer without spending anything. May add { fallback },
//                           shown if the model fails, and { context } for review.
//   cost(payload)           { text, images } exactly as sent, to bound the price.
//   invoke(model, payload, { signal, maxOutputTokens, effort })   One attempt.
//   usage(raw)              { inputTokens, outputTokens } or null if not reported.
//   review(raw, context)    the only thing that leaves. Null rejects the output.
//
// A provider gets only the selected model and feature input. Never forward the
// request, purchase rows, bearer, or arbitrary fields from the provider response.
async function runMemberAI(request, policy, services, input) {
  const { status, limit } = screen(request, policy);
  if (!limit) return { status };
  const adapter = services?.adapters?.[request.feature];
  if (['prepare', 'cost', 'invoke', 'usage', 'review'].some(k => typeof adapter?.[k] !== 'function')) {
    return { status: 503 };
  }
  let prepared;
  try { prepared = adapter.prepare(input); } catch { return { status: 400 }; }
  if (prepared == null || typeof prepared.then === 'function') return { status: 400 };

  const member = await verifyInvited(request.authorization, services);
  if (member.status !== 200) return member;

  let ready = { payload: prepared };
  if (typeof adapter.load === 'function') {
    try {
      ready = await adapter.load({ userId: member.user.id, authorization: request.authorization }, prepared);
    } catch { return { status: 503 }; }
    if (ready?.proposal != null) return { status: 200, proposal: ready.proposal };
    if (ready?.payload == null) return { status: 503 };
  }

  // A price above the approved maximum is refused before anything is reserved.
  let bound = null;
  try { bound = worstCaseMicros(adapter.cost(ready.payload), limit.maxOutputTokens, limit.rates); } catch { /* unbounded */ }
  if (bound === null || bound > limit.maxMicros) return { status: 503 };

  const grant = await reserve(request, member.user.id, limit, policy, services);
  if (grant.status !== 200) return grant;

  const failed = ready.fallback == null ? { status: 502 } : { status: 502, fallback: ready.fallback };
  const abort = new AbortController();
  let timer, raw;
  try {
    // Never retry an ambiguous provider outcome. Leave the reservation intact.
    raw = await Promise.race([
      adapter.invoke(grant.model, ready.payload,
        { signal: abort.signal, maxOutputTokens: limit.maxOutputTokens, effort: limit.effort ?? null }),
      new Promise((_, reject) => { timer = setTimeout(() => { reject(new Error('timeout')); abort.abort(); }, limit.timeoutMs); })
    ]);
  } catch { return failed; } finally { clearTimeout(timer); }

  // Settle what the provider says it used, even if the answer is then rejected.
  await settle(adapter, raw, grant, limit, services);
  try {
    const proposal = await adapter.review(raw, ready.context);
    return proposal == null ? failed : { status: 200, proposal };
  } catch { return failed; }
}

// Never fails the request: without a settlement the full reservation stands.
async function settle(adapter, raw, grant, limit, services) {
  if (typeof services.settle !== 'function') return;
  try {
    const usage = adapter.usage(raw);
    const chargedMicros = chargeMicros(usage, limit.rates);
    if (chargedMicros === null) return;
    const result = await services.settle({ userId: grant.userId, requestId: grant.requestId,
      inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, chargedMicros });
    // An overrun means the approved price bound is wrong. No member data here.
    if (result === 'overrun' || result === 'unavailable') services.alert?.('member-ai settlement: ' + result);
  } catch { /* reservation stands */ }
}

module.exports = { authorize, verifyMember, runMemberAI, validRequestId };
