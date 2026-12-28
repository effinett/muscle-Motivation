'use strict';
// Draft server dependency for photo and Coach. No public route or default
// transport. The caller must first pass allowRoute(res, 'ai'). Only inject
// server-owned policy and services, never a client body or client-side flags.
const { entHasQualifyingMembership } = require('../entitlement-core');

const positive = n => Number.isSafeInteger(n) && n > 0;
async function authorize({ feature, authorization, requestId }, policy, services) {
  if (feature !== 'photo' && feature !== 'coach') return { status: 403 };
  const limit = policy?.features?.[feature];
  if (!positive(policy?.monthlyMicros) || !positive(policy?.memberMonthlyMicros) ||
      !positive(limit?.maxMicros) || !positive(limit?.dailyRequests) ||
      typeof limit.model !== 'string' || !limit.model.trim() ||
      limit.maxMicros > Math.min(policy.monthlyMicros, policy.memberMonthlyMicros)) {
    return { status: 503 };
  }
  if (typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(requestId)) return { status: 400 };
  if (typeof authorization !== 'string' || !/^Bearer \S+$/.test(authorization)) return { status: 401 };
  try {
    const user = await services.verifyBearer(authorization.slice(7));
    if (typeof user?.id !== 'string' || !user.id.trim()) return { status: 401 };
    const rows = await services.purchasesFor(user.id);
    if (!Array.isArray(rows) || rows.some(row => row?.user_id !== user.id)) return { status: 503 };
    if (!entHasQualifyingMembership(rows)) return { status: 403 };
    // A single durable transaction must claim this request and reserve the
    // upper bound across both features before any provider call. A replay
    // never grants a second call. Unknown outcomes keep the reservation.
    const result = await services.reserveOnce({
      userId: user.id, feature, requestId, model: limit.model,
      maxMicros: limit.maxMicros, dailyRequests: limit.dailyRequests,
      memberMonthlyMicros: policy.memberMonthlyMicros, monthlyMicros: policy.monthlyMicros
    });
    if (result === 'exhausted') return { status: 429 };
    if (result === 'duplicate') return { status: 409 };
    if (result !== 'reserved') return { status: 503 };
    return { status: 200, userId: user.id, model: limit.model, requestId };
  } catch {
    return { status: 503 };
  }
}
module.exports = { authorize };
