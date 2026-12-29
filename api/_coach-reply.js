'use strict';

// Turns the model's choice into the reply a member reads. The model writes no
// sentences. It classifies the question and picks ids: which records and fixed
// rules answer it, and which next step fits. The server owns every word, so an
// invented habit, a wrong number or a statement against the records has no way
// to be shown. What can still go wrong is a poor CHOICE, so choices are checked
// here and measured in coach-evaluation.
const { REFERRALS, tidy } = require('./_coach-guard');

const KINDS = ['answer', 'unclear', 'no_record', 'change', 'off_topic'];
const TOPICS = ['nutrition', 'training', 'progress', 'general'];
const MAX_CITED = 4;

// Next steps, offered to the model only when they fit this member's records.
const STEPS = [
  ['log_meal', 'Log your next meal.', () => true],
  ['protein_meal', 'Build your next meal around a lean protein.', c => c.fact('today.protein_left')?.over === false],
  ['weigh_in', 'Weigh in tomorrow morning before you eat.', () => true],
  ['keep_plan', 'Keep your plan the same and compare weekly averages again next week.', c => c.fact('finding.weight')?.toward === true],
  ['start_session', c => `Open Train and start ${c.fact('program.next').value}.`, c => !!c.fact('program.next')],
  ['open_train', "Open Train and pick today's workout.", () => true],
  ['edit_profile', 'Open Profile to set or change your goal and targets.', () => true],
  ['ask_records', 'Ask about your food, your workouts or your weight trend.', () => true]
];
const SEE_DOCTOR = 'Talk to a doctor or dietitian before you change your food or training.';
const FIXED = {
  unclear: ['I am not sure what you mean. Are you asking about your training, your food or your progress?', 'ask_records'],
  change: ['I can read your records, but I cannot change anything in the app.', 'edit_profile'],
  off_topic: ['I can only help with training, food and progress.', 'ask_records']
};
const NO_RECORD = 'I could not find the answer to that in your records.';
const RECORD_STEP = { nutrition: 'log_meal', progress: 'weigh_in', training: 'open_train', general: 'edit_profile' };

function stepsFor(context) {
  const c = { fact: id => context.facts.find(f => f.id === id) };
  const lifts = context.facts.filter(f => f.lift).map(f => [f.id.replace('.next', '.go'), `Next time on ${f.lift}, use the app's target: ${f.value}.`]);
  return [...STEPS.filter(([, , fits]) => fits(c)).map(([id, text]) => [id, typeof text === 'function' ? text(c) : text]), ...lifts]
    .map(([id, text]) => ({ id, text }));
}

// What the question is plainly about, when its own words say so.
const HINTS = [
  ['nutrition', /\b(?:protein|calories?|kcals?|carbs?|macros?|eat(?:ing|en)?|ate|foods?|meals?|diet|snack\w*|breakfast|lunch|dinner|hungry|deficit|surplus)\b/i],
  ['progress', /\b(?:my weight|weigh(?:ed|-?ins?)?|scale|waist|body ?fat|los(?:e|ing|t) (?:weight|fat)|gain(?:ing|ed)? weight|plateau|goal weight)\b/i],
  ['training', /\b(?:workouts?|train(?:ed|ing)?|sessions?|lift(?:s|ing)?|bench(?: press)?|squats?|deadlifts?|rows?|sets?|reps?|exercises?|program|rest days?)\b/i]
];
// Food and weight progress answer each other's questions ("should I lower my calories").
function hinted(question) {
  const topics = new Set(HINTS.filter(([, p]) => p.test(question)).map(([topic]) => topic));
  if (topics.has('nutrition')) topics.add('progress'); else if (topics.has('progress')) topics.add('nutrition');
  return topics;
}
// "How much protein do I have left" needs a record. "Is protein important" does not.
const ASKS_RECORD = /\b(?:how (?:am i|are my|is my)|how (?:much|many|far|often)\b(?=.*\b(?:i|my|me)\b)(?!.*\bshould i\b)|what(?:'s| is| was| are) my|when (?:did|was|is) (?:i|my)|am i|did i|have i|is my|are my|do i have)\b/i;

// Returns { ok, ... } or a reason code. Codes carry no member text.
function reviewAnswer(value, { context, question }) {
  const reject = reason => ({ ok: false, reason });
  if (!value || typeof value !== 'object' || Object.keys(value).sort().join() !== 'cite,kind,next,refer,topic') return reject('shape');
  const { refer, kind, topic, cite, next } = value;
  // A referral wins over everything else in the reply.
  if (typeof refer === 'string' && Object.hasOwn(REFERRALS, refer)) return { ok: true, refer, text: REFERRALS[refer] };
  if (refer !== 'none') return reject('refer');
  if (!KINDS.includes(kind) || !TOPICS.includes(topic) || !Array.isArray(cite) || typeof next !== 'string') return reject('shape');

  const steps = new Map(stepsFor(context).map(s => [s.id, s.text]));
  const flagged = context.notes.some(n => n.id.startsWith('flag.'));
  const step = id => (flagged ? SEE_DOCTOR : steps.get(id));
  if (kind === 'no_record') return { ok: true, kind, answer: NO_RECORD, why: null, nextStep: step(RECORD_STEP[topic]), evidence: [], topics: new Set([topic]) };
  if (kind !== 'answer') return { ok: true, kind, answer: FIXED[kind][0], why: null, nextStep: step(FIXED[kind][1]), evidence: [], topics: new Set() };

  const known = new Map([...context.facts, ...context.guides].map(f => [f.id, f]));
  if (!cite.length || cite.length > MAX_CITED || new Set(cite).size !== cite.length || cite.some(id => !known.has(id))) return reject('evidence');
  if (!steps.has(next)) return reject('next');
  const isFact = f => !f.id.startsWith('guide.');
  const cited = cite.map(id => known.get(id));
  // The reply must be about what was asked, and about records when it asks for them.
  const asked = tidy(question), about = hinted(asked);
  if (about.size && !cited.some(f => about.has(f.topic) || f.topic === 'general')) return reject('irrelevant');
  if (ASKS_RECORD.test(asked) && about.size && context.facts.some(f => about.has(f.topic)) &&
      !cited.some(f => isFact(f) && (about.has(f.topic) || f.topic === 'general'))) return reject('no record cited');

  // A conclusion always follows the record it rests on.
  const lines = [];
  for (const f of cited) {
    if (lines.some(l => l.items.includes(f))) continue;
    const base = f.needs && known.get(f.needs);
    const line = base && lines.find(l => l.items.includes(base));
    if (line) line.items.push(f);
    else lines.push({ items: base ? [base, f] : [f] });
  }
  const text = lines.map(l => l.items.map(f => f.say).join(' '));
  const shown = lines.flatMap(l => l.items);
  return { ok: true, kind, answer: text[0], why: text.slice(1).join(' ') || null, nextStep: step(next),
    evidence: shown.filter(isFact).map(({ label, value: v }) => ({ label, value: v })), topics: new Set(shown.map(f => f.topic)) };
}

module.exports = { reviewAnswer, stepsFor, KINDS, TOPICS, STEPS, FIXED, NO_RECORD, SEE_DOCTOR };
