'use strict';
//   node coach-evaluation/cost.js
// Estimates only. Token counts come from the size of the real prompts, not from a
// provider's counter. No network, no key. Findings: docs/ai-cost-model.md.
const { worstCaseMicros, PROPOSED_PILOT } = require('../api/_member-ai-policy');
const coachFile = require('../api/_coach');
const photoFile = require('../api/_photo-parse');
const quickLog = require('../api/ai-food-parse')._internals;

// Dollars per million tokens, input and output. `more` is extra tokens for the
// same text on newer tokenizers. `think` marks models that also bill hidden
// thinking. Source: platform.claude.com/docs/en/about-claude/pricing.
const CHECKED = '2026-12-29';
const MODELS = {
  'claude-haiku-5-5': { provider: 'Anthropic', input: 0.10, output: 0.50, more: 1.3, think: true },
  'claude-haiku-4-5': { provider: 'Anthropic', input: 1, output: 5, more: 1, think: false },
  'claude-sonnet-5-6': { provider: 'Anthropic', input: 2, output: 10, more: 1.3, think: true },
  'claude-opus-5-6': { provider: 'Anthropic', input: 4, output: 20, more: 1.3, think: true }
};
// Their price pages could not be reached from the build environment. Fill in the
// same fields to compare them. Nothing here guesses a price.
const NOT_CHECKED = ['OpenAI', 'Google Gemini'];

const QUICK_LOG_MODEL = 'claude-haiku-4-5';       // the default in api/ai-food-parse.js
const IMAGE = { width: 1280, height: 960 };       // the largest photo the app sends
const IMAGE_TOKENS = Math.ceil(IMAGE.width / 28) * Math.ceil(IMAGE.height / 28);
const CONTEXT_BYTES = 5700;                       // a full member record plus question, measured
const fixed = (system, schema) => (system + JSON.stringify(schema)).length;
const FEATURES = {
  coach: { text: fixed(coachFile.SYSTEM, coachFile.SCHEMA) + CONTEXT_BYTES, longest: 2000, reply: 90, maxOut: 400 },
  photo: { text: fixed(photoFile.SYSTEM, photoFile.SCHEMA) + 60, longest: 0, image: IMAGE_TOKENS, reply: 150, maxOut: 800 },
  quickLog: { text: fixed(quickLog.SYSTEM_PROMPT, quickLog.PARSE_SCHEMA) + 80, longest: 900, reply: 150, maxOut: 1000 }
};
const THINKING = { usual: 300, max: 1600 };
// Assumed, not measured: uses per active member per 30 days.
const USUAL = { coach: 17, photo: 21, quickLog: 30 };
const DAYS = 31;
const MAXIMUM = { coach: PROPOSED_PILOT.daily.coach * DAYS, photo: PROPOSED_PILOT.daily.photo * DAYS, quickLog: PROPOSED_PILOT.quickLogDaily * DAYS };

// What one use is likely to cost, in millionths of a dollar: about 4 characters a token.
function usual(feature, model) {
  const f = FEATURES[feature], m = MODELS[model];
  const input = f.text / 4 * m.more + (f.image || 0);
  const output = f.reply * m.more + (m.think ? THINKING.usual : 0);
  return Math.ceil(input * m.input + output * m.output);
}
// What the spending guard would reserve: every byte a token, every output token used.
function reserved(feature, model) {
  const f = FEATURES[feature], m = MODELS[model];
  return worstCaseMicros({ text: 'x'.repeat(f.text + f.longest), images: f.image ? [IMAGE] : [] },
    f.maxOut + (m.think ? THINKING.max : 0),
    { input: Math.round(m.input * 1000), output: Math.round(m.output * 1000), checkedAt: CHECKED });
}
// Dollars a month. Quick Log always uses its own live model.
function monthly(members, model, uses, price) {
  const cost = feature => members * uses[feature] * price(feature, feature === 'quickLog' ? QUICK_LOG_MODEL : model) / 1e6;
  const coach = cost('coach'), photo = cost('photo'), quick = cost('quickLog');
  return { coach, photo, quickLog: quick, total: coach + photo + quick };
}

module.exports = { MODELS, NOT_CHECKED, FEATURES, USUAL, MAXIMUM, QUICK_LOG_MODEL, CHECKED, THINKING, usual, reserved, monthly };

if (require.main === module) {
  const usd = n => '$' + (n < 10 ? n.toFixed(2) : Math.round(n).toLocaleString('en-US'));
  const cents = n => (n / 1e4).toFixed(3);
  console.log(`Estimates. Prices read ${CHECKED}. Not checked: ${NOT_CHECKED.join(', ')}.`);
  console.log('\nUS cents per use, usual / reserved');
  for (const model of Object.keys(MODELS)) {
    console.log('  ' + model.padEnd(18), Object.keys(FEATURES).map(f => `${f} ${cents(usual(f, model))} / ${cents(reserved(f, model))}`).join('   '));
  }
  for (const [title, uses, price] of [['Usual month', USUAL, usual], ['Every allowance used up, at the reserved price', MAXIMUM, reserved]]) {
    console.log(`\n${title}: Coach + photo + Quick Log = total`);
    for (const model of Object.keys(MODELS)) for (const n of [10, 100, 1000, 10000]) {
      const c = monthly(n, model, uses, price);
      console.log(`  ${model.padEnd(18)} ${String(n).padStart(6)}  ${usd(c.coach)} + ${usd(c.photo)} + ${usd(c.quickLog)} = ${usd(c.total)}`);
    }
  }
  const q = reserved('quickLog', QUICK_LOG_MODEL);
  console.log(`\nQuick Log counted at ${q} micros: ${Math.floor(PROPOSED_PILOT.monthlyMicros / q)} uses by all accounts fill the $${PROPOSED_PILOT.monthlyMicros / 1e6} pilot ceiling.`);
}
