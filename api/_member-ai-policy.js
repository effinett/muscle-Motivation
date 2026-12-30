'use strict';

// Owner-approved limits for photo and Coach. Everything is off: no model, price
// or budget has been approved. Turning a feature on is a reviewed code change
// here, never a request field, browser flag or environment variable.
//
// Amounts are integer millionths of a US dollar. Rates are thousandths of that
// per token, so $1 per million tokens is 1000. Copy them from the provider's
// price page and record the date. Give the highest rate that can apply.
const POLICY = Object.freeze({
  enabled: false,
  monthlyMicros: null,        // hard ceiling across every member and both features
  memberMonthlyMicros: null,  // hard ceiling for one member across both features
  quickLogMicros: null,       // worst-case price of one typed Quick Log, counted toward monthlyMicros
  features: Object.freeze({
    photo: Object.freeze({ enabled: false, model: null, maxMicros: null, dailyRequests: null,
      maxOutputTokens: null, timeoutMs: null, effort: null, rates: null }),
    coach: Object.freeze({ enabled: false, model: null, maxMicros: null, dailyRequests: null,
      maxOutputTokens: null, timeoutMs: null, effort: null, rates: null })
  })
});

// Reviewed starting point for a pilot (owner, 2026-12-29). NOT an approval: no
// request reads it, the model and price are still open, and POLICY stays off.
// Simulations and the cost estimate use it. Tests: member-ai.test.js.
const PROPOSED_PILOT = Object.freeze({
  members: 10, minimumAge: 18, monthlyMicros: 25000000,
  daily: Object.freeze({ coach: 10, photo: 3 }),
  // Typed Quick Log keeps its own allowance and is never blocked. Each use this
  // month counts against the ceiling at a fixed worst-case price.
  quickLogDaily: 30
});

// Both features are for adults. An unknown age is treated as not allowed.
const MINIMUM_AGE = 18;
function ageBlock(age) {
  if (Number.isFinite(age) && age >= MINIMUM_AGE) return null;
  return { kind: 'referral', topic: 'age', answer: Number.isFinite(age)
    ? 'This feature is for adults. You can keep using workouts and logging. Plan food and training changes with a parent or guardian and a doctor.'
    : 'Add your age in Profile to use this feature. It is for adults only.' };
}

const positive = n => Number.isSafeInteger(n) && n > 0;
const RATE_DATE = /^\d{4}-\d{2}-\d{2}$/;
// Room for message framing and the instructions a provider adds to enforce an
// output schema. Measure it with the provider's token counter before launch.
const OVERHEAD_TOKENS = 1500;
const PATCH = 28;             // one image token covers at most 28 by 28 pixels

function validRates(rates) {
  return !!rates && positive(rates.input) && positive(rates.output) && RATE_DATE.test(rates.checkedAt || '');
}

// The most a call can cost, or null when it cannot be bounded. A token covers at
// least one byte of UTF-8, so the byte count is a safe ceiling for text.
function worstCaseMicros({ text = '', images = [] }, maxOutputTokens, rates) {
  if (!validRates(rates) || !positive(maxOutputTokens) || typeof text !== 'string') return null;
  let input = OVERHEAD_TOKENS + Buffer.byteLength(text, 'utf8');
  for (const image of images) {
    if (!positive(image?.width) || !positive(image?.height)) return null;
    input += Math.ceil(image.width / PATCH) * Math.ceil(image.height / PATCH);
  }
  return chargeMicros({ inputTokens: input, outputTokens: maxOutputTokens }, rates);
}

function chargeMicros(usage, rates) {
  const { inputTokens, outputTokens } = usage || {};
  if (!validRates(rates) || ![inputTokens, outputTokens].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  const micros = Math.ceil((inputTokens * rates.input + outputTokens * rates.output) / 1000);
  return Number.isSafeInteger(micros) ? micros : null;
}

module.exports = { POLICY, PROPOSED_PILOT, MINIMUM_AGE, ageBlock, OVERHEAD_TOKENS, worstCaseMicros, chargeMicros, validRates };
