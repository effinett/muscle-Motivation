'use strict';

// Internal adapter for the server-owned reserveOnce dependency. No default
// connection. Pass only an environment-checked server RPC client. The caller
// supplies verified account identity and server policy after membership checks.
function reservationService(client) {
  const unavailable = 'unavailable';
  const amount = value => Number.isSafeInteger(value) && value > 0;
  const id = value => typeof value === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
  return async function reserveOnce(input) {
    if (!input || typeof client?.rpc !== 'function') return unavailable;
    const { userId, requestId, feature, model, maxMicros, dailyRequests,
      memberMonthlyMicros, monthlyMicros, quickLogMicros } = input;
    if (!id(userId) || typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(requestId) ||
        !['photo','coach'].includes(feature) || typeof model !== 'string' ||
        !model.trim() || model.length > 128 || /[\u0000-\u001f]/.test(model) ||
        ![maxMicros, dailyRequests, memberMonthlyMicros, monthlyMicros, quickLogMicros].every(amount) ||
        dailyRequests > 2147483647 || maxMicros > Math.min(memberMonthlyMicros, monthlyMicros)) {
      return unavailable;
    }
    try {
      const result = await client.rpc('reserve_member_ai', {
        p_user_id: userId, p_request_id: requestId, p_feature: feature, p_model: model,
        p_max_micros: maxMicros, p_daily_requests: dailyRequests,
        p_member_monthly_micros: memberMonthlyMicros, p_monthly_micros: monthlyMicros,
        p_quick_log_micros: quickLogMicros
      });
      if (result?.error !== null || !['reserved','duplicate','exhausted','not_invited'].includes(result.data)) {
        return unavailable;
      }
      return result.data;
    } catch {
      // The transaction might have committed. Do not retry or infer approval.
      return unavailable;
    }
  };
}
// Records what the provider reported. Never call it after an unknown outcome:
// without a trusted usage report the full reservation must stand. A failure
// here also leaves the full reservation, so the error is always on the safe side.
function settlementService(client) {
  const count = value => Number.isSafeInteger(value) && value >= 0;
  return async function settle({ userId, requestId, inputTokens, outputTokens, chargedMicros } = {}) {
    if (typeof client?.rpc !== 'function' || typeof userId !== 'string' || typeof requestId !== 'string' ||
        ![inputTokens, outputTokens, chargedMicros].every(count)) return 'unavailable';
    try {
      const result = await client.rpc('settle_member_ai', {
        p_user_id: userId, p_request_id: requestId, p_input_tokens: inputTokens,
        p_output_tokens: outputTokens, p_charged_micros: chargedMicros
      });
      if (result?.error !== null || !['settled','already','overrun','missing'].includes(result.data)) {
        return 'unavailable';
      }
      return result.data;
    } catch { return 'unavailable'; }
  };
}
module.exports = { reservationService, settlementService };
