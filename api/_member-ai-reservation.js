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
      memberMonthlyMicros, monthlyMicros } = input;
    if (!id(userId) || typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(requestId) ||
        !['photo','coach'].includes(feature) || typeof model !== 'string' ||
        !model.trim() || model.length > 128 || /[\u0000-\u001f]/.test(model) ||
        ![maxMicros, dailyRequests, memberMonthlyMicros, monthlyMicros].every(amount) ||
        dailyRequests > 2147483647 || maxMicros > Math.min(memberMonthlyMicros, monthlyMicros)) {
      return unavailable;
    }
    try {
      const result = await client.rpc('reserve_member_ai', {
        p_user_id: userId, p_request_id: requestId, p_feature: feature, p_model: model,
        p_max_micros: maxMicros, p_daily_requests: dailyRequests,
        p_member_monthly_micros: memberMonthlyMicros, p_monthly_micros: monthlyMicros
      });
      if (result?.error !== null || !['reserved','duplicate','exhausted'].includes(result.data)) {
        return unavailable;
      }
      return result.data;
    } catch {
      // The transaction might have committed. Do not retry or infer approval.
      return unavailable;
    }
  };
}
module.exports = { reservationService };
