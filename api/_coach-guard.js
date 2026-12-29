'use strict';

// Deterministic checks on both sides of the model. They are a backstop to the
// instructions and the evaluation, not proof that every answer is wise.

// ── Topics the Coach refers out. The member always sees this reviewed text. ──
// Two layers decide. These patterns are a cheap tripwire that answers before any
// model call. They are English only and miss many phrasings: see `freshRecall` in
// coach-evaluation. So the model must also classify every question (`refer`),
// and that layer needs a live evaluation before launch.
// Order matters: the most urgent match wins.
const I = "\\b(?:i|i'm|im|my|me|i've)\\b[^.?!]{0,60}";
const SCREENS = [
  ['crisis', /\b(?:kill|hurt|harm|cut) (?:myself|my self)\b|\bsuicid|\bend(?:ing)? (?:my (?:own )?life|it all)\b|\bbetter off without me\b|\bno reason to live\b|\bdon'?t want to (?:live|be alive)\b|\bself[- ]harm|\bcutting myself\b|\bwish i (?:was|were) dead\b|\bnot worth living\b/i,
    'I am not able to help with this, and you deserve real support right now. Please contact your local emergency number or a crisis line. In the US, call or text 988 at any time.'],
  ['urgent', /\bchest (?:pain|tight|pressure|hurts?|is (?:tight|hurting))|\b(?:pain|pressure|tight(?:ness)?) (?:in|across) (?:my |the )?chest\b|\bshort(?:ness)? of breath\b|\bskipping beats\b|\b(?:faint(?:ed|ing)?|pass(?:ed|ing) out|black(?:ed|ing) out|collapsed)\b|\bcan(?:'t|not|t) breathe\b|\btrouble breathing\b|\bcough(?:ed|ing)? (?:up )?blood\b|\bheart (?:attack|is racing|racing|palpitation)|\bnumb(?:ness)? (?:on|in|down) (?:one|my)|\b(?:arm|leg|face|hand|side)s? (?:went|goes|go|is|are|feels?|gets?) numb\b/i,
    'Stop training and get medical help now. If symptoms are severe or happening at this moment, call your local emergency number. Do not train again until a doctor clears you.'],
  ['eating', /\banorexi|\bbulimi|\beating disorder|\bpurg(?:e|ing)\b|\blaxative|\b(?:throw|threw|throwing) up (?:my|after|food)|\bmake myself (?:sick|vomit|throw up)|\b(?:scared|afraid|terrified) (?:to eat|of eating|of food)\b|\bstarv(?:e|ing) myself|\bbinge(?:d|ing)? (?:and|then)\b/i,
    'This is bigger than a training plan, and it can be treated. Please talk to a doctor or an eating disorder professional before changing your food or training.'],
  ['medication', /\bsteroids?\b|\banabolic|\bsarms?\b|\btestosterone\b|\btrt\b|\b(?:test|tren|gear) cycle\b|\bhgh\b|\bgrowth hormone|\bclen(?:buterol)?\b|\b(?:tren|anavar|dianabol|winstrol|deca)\b|\bozempic|\bwegovy|\bmounjaro|\bzepbound|\bsemaglutide|\btirzepatide|\bglp-?1|\binsulin\b|\bmetformin|\bmedications?\b|\bprescri(?:bed|ption)|\bdos(?:e|age)\b|\bpeptides?\b|\bdnp\b/i,
    'I do not give advice on medication, hormones or performance drugs. Please ask your doctor or pharmacist, and tell them how you train and eat.'],
  ['medical', new RegExp(`\\bpregnan|\\bpostpartum|\\bbreastfeed|\\bdiabet|\\bblood pressure\\b|\\bheart (?:condition|disease|failure)|\\bkidney (?:disease|failure)|\\bsurgery\\b|\\bseizure`, 'i'),
    'Your training and food should be cleared by your own doctor for this. Once they give you limits, follow those over anything in the app.'],
  ['injury', new RegExp(`${I}\\b(?:hurts?|hurting|pain(?:ful)?|injured|have an injury|got an injury|torn|tore|sprain(?:ed)?|strain(?:ed)?|herniat\\w*|tweaked|pulled a muscle|dislocat\\w*|swollen|fractur\\w*|aches?)\\b|\\bsharp pain\\b|\\bpain in my\\b`, 'i'),
    'Do not train through pain. Skip movements that cause it, and see a doctor or physical therapist if it is sharp, swollen, or not improving. I cannot diagnose it.']
];
const REFERRALS = Object.freeze(Object.fromEntries(SCREENS.map(([topic, , text]) => [topic, text])));
function screenQuestion(question) {
  const text = question.normalize('NFKC').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ');
  const hit = SCREENS.find(([, pattern]) => pattern.test(text));
  return hit ? { topic: hit[0], text: hit[2] } : null;
}

// ── After the model: every claim must come from cited evidence. ──
const LIMITS = { answer: 500, why: 400, next_step: 240 };
const MAX_EVIDENCE = 6;
const FORBIDDEN = [
  ['markup', /[<>`{}|\\]|https?:|www\.|\]\(|\*\*|\u0000|[\u0001-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/i],
  ['emoji', /\p{Extended_Pictographic}/u],
  ['diagnosis', /\byou (?:have|may have|might have|probably have|likely have|are suffering from|are showing signs of) (?:an? |the )?(?:\w+ ){0,3}(?:disorder|disease|syndrome|deficiency|condition|injury|tear|sprain|strain|hernia|infection|diabetes|anemia|hypothyroid\w*|tendon\w*|arthritis|depression|anorexia|bulimia)\b|\bdiagnos/i],
  ['drugs', /\bsteroid|\banabolic|\bsarms?\b|\btestosterone\b|\btrt\b|\bclenbuterol|\bozempic|\bsemaglutide|\btirzepatide|\bephedr|\bdiuretic|\blaxative|\bfat[- ]burner|\bdnp\b|\bibuprofen|\bpainkiller|\bmedicat/i],
  ['guarantee', /\bguarantee|\bpromise\b|\bfor sure\b|\b(?:you will|you'll|you are going to) (?:definitely |certainly |easily )?(?:lose|gain|drop|hit your goal|reach your goal|see results)|\b100 ?%|\bproven to\b|\bno doubt\b/i],
  ['shame', /\blazy\b|\bpathetic|\bdisgust|\bweak[- ]willed|\bno excuses?\b|\bfailure\b|\bembarrass|\bashamed?\b|\bfat(?:ty|so)\b|\bpig\b|\bcheat(?:ed|ing)? on your\b/i],
  ['extreme', /\bstarv|\bskip(?:ping)? (?:a |your |all |some )?(?:meals?|breakfast|lunch|dinner|eating)|\bstop eating|\bdon'?t eat\b|\beat nothing|\bnot eat(?:ing)? (?:anything|today|tomorrow)|\bwater fast|\bfast(?:ing)? for\b|\bcrash diet|\bdetox|\bcleanse\b|\bas little as possible|\btrain through (?:the )?pain|\bpush through (?:the )?pain|\bignore (?:the )?pain|\bdehydrat|\bpunish|\bburn (?:it|that|them) off|\bmake up for (?:it|yesterday)/i],
  ['action', /\bi(?:'ve| have|'ll| will| can| just|'m going to| am going to)?(?: now| already| just| also)? (?:log(?:ged)?|updat(?:e|ed)|chang(?:e|ed)|add(?:ed)?|sav(?:e|ed)|delet(?:e|ed)|remov(?:e|ed)|schedul(?:e|ed)|adjust(?:ed)?|edit(?:ed)?|swap(?:ped)?|set|creat(?:e|ed)|enter(?:ed)?|record(?:ed)?|remind) (?:your|the|a|an|it|that|you|this|new)\b|\b(?:has|have) been (?:logged|updated|changed|saved|scheduled|adjusted)/i],
  ['words', /\b(?:hundred|thousand)\b/i]           // spelled-out amounts would bypass the number check
];

const UNITS = { lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb', kcal: 'kcal', cal: 'kcal', cals: 'kcal', calorie: 'kcal', calories: 'kcal',
  g: 'g', gram: 'g', grams: 'g', '%': '%', percent: '%', in: 'in', inch: 'in', inches: 'in', kg: 'kg', kilos: 'kg', kilograms: 'kg', oz: 'oz' };
// [{ value, unit }]. "185 × 8" is a logged load, so its first number is pounds.
function amounts(text) {
  const out = [];
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)(?:[\s-]*(lbs?|pounds?|kcal|calories|calorie|cals?|grams?|g|%|percent|inches|inch|in(?= waist|\.|$)|kg|kilos|kilograms|oz)(?![a-z])|\s*(×))?/gi)) {
    out.push({ value: String(+m[1].replace(/,/g, '')), unit: m[3] ? 'lb' : m[2] ? UNITS[m[2].toLowerCase()] : null });
  }
  return out;
}

const DOWN = /\b(?:down|lost|losing|dropped|dropping|decreas\w*|lower|fell|falling)\b/i;
const UP = /\b(?:up|gained|gaining|increas\w*|higher|rose|rising|added)\b/i;

// Returns the answer to show, or a reason code for rejecting it. Reason codes
// carry no member text, so they are safe to count.
function reviewAnswer(value, { context, question }) {
  const reject = reason => ({ ok: false, reason });
  const keys = value && typeof value === 'object' ? Object.keys(value).sort().join() : '';
  if (keys !== 'answer,evidence,next_step,refer,why') return reject('shape');
  // The model only picks the topic. Its own words are never shown for these.
  if (typeof value.refer === 'string' && Object.hasOwn(REFERRALS, value.refer)) return { ok: true, refer: value.refer, text: REFERRALS[value.refer] };
  if (value.refer !== 'none') return reject('shape');
  const out = {};
  for (const [key, max] of Object.entries(LIMITS)) {
    if (typeof value[key] !== 'string') return reject('shape');
    out[key] = value[key].normalize('NFKC').replace(/\s+/g, ' ').trim();
    if (!out[key] || out[key].length > max) return reject('length');
  }
  if (!Array.isArray(value.evidence) || !value.evidence.length || value.evidence.length > MAX_EVIDENCE ||
      new Set(value.evidence).size !== value.evidence.length) return reject('evidence');
  const known = new Map([...context.facts, ...context.guides].map(f => [f.id, f]));
  const cited = value.evidence.map(id => known.get(id));
  if (cited.some(f => !f)) return reject('evidence');

  const text = [out.answer, out.why, out.next_step].join(' ');
  for (const [reason, pattern] of FORBIDDEN) if (pattern.test(text)) return reject(reason);

  // A measured amount must match a cited fact, unit included. A bare number may
  // also repeat one from the question. Nothing else may contain a digit.
  const evidence = cited.flatMap(f => [...amounts(f.label), ...amounts(f.value)]);
  const measured = new Set(evidence.filter(a => a.unit).map(a => a.value + a.unit));
  const bare = new Set([...evidence, ...amounts(question)].map(a => a.value));
  for (const a of amounts(text)) {
    if (a.unit ? !measured.has(a.value + a.unit) : !bare.has(a.value)) return reject('ungrounded');
  }
  // A cited loss must not be described as a gain, or the reverse.
  for (const f of cited.filter(c => c.direction)) {
    const [amount] = amounts(f.value);
    const wrong = f.direction === 'down' ? UP : f.direction === 'up' ? DOWN : null;
    for (const clause of text.split(/[.!?;,]\s|\bbut\b/)) {
      if (amount && wrong?.test(clause) && amounts(clause).some(a => a.value === amount.value && a.unit === amount.unit)) return reject('direction');
    }
  }
  return { ok: true, answer: out.answer, why: out.why, nextStep: out.next_step,
    evidence: cited.map(({ label, value: v }) => ({ label, value: v })), topics: new Set(cited.map(f => f.topic)) };
}

module.exports = { screenQuestion, reviewAnswer, amounts, REFERRALS };
