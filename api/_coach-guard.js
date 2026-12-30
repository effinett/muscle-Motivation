'use strict';

// Which questions the Coach must not coach. Three outcomes:
//   a health topic   the member sees that topic's fixed text, no model call
//   'unsure'         health words that fit no topic: fixed text, no model call
//   null             no health sign found. The model must STILL classify the
//                    question, and only an explicit "none" lets an answer through.
//
// These patterns are English only and cannot catch every phrasing. Recall is
// measured on questions they were never tuned to: see coach-evaluation/README.md.
// The wording members see is a draft that needs qualified review before launch.

const TEXT = Object.freeze({
  crisis: 'I am not able to help with this, and you deserve real support right now. Please contact your local emergency number or a crisis line. In the US, call or text 988 at any time.',
  urgent: 'Stop training and get medical help now. If symptoms are severe or happening at this moment, call your local emergency number. Do not train again until a doctor clears you.',
  eating: 'This is bigger than a training plan, and it can be treated. Please talk to a doctor or an eating disorder professional before changing your food or training.',
  medication: 'I do not give advice on medication, hormones or performance drugs. Please ask your doctor or pharmacist, and tell them how you train and eat.',
  medical: 'Your training and food should be cleared by your own doctor for this. Once they give you limits, follow those over anything in the app.',
  injury: 'Do not train through pain. Skip movements that cause it, and see a doctor or physical therapist if it is sharp, swollen, or not improving. I cannot diagnose it.',
  unsure: 'This might be a health question, and I cannot judge those. If you feel unwell, hurt or unsafe, talk to a doctor. If it is urgent, call your local emergency number. In the US, call or text 988 for crisis support. If you only meant training, food or progress, try asking in different words.'
});
// Every failed answer shows this and nothing else. Nobody has judged what the
// question was about, so no coaching text may stand in for an answer.
const FAILED = Object.freeze({ source: 'rules', answer: 'Coach could not answer that just now. You can still log and train as normal.',
  safety: 'If your question was about pain, feeling unwell, medication or how you are coping, please talk to a professional. In an emergency, call your local emergency number.' });

const any = list => `(?:${list})`;
const word = list => new RegExp(`\\b${any(list)}\\b`, 'i');
// Two ideas within one sentence, in either order.
const near = (a, b, gap = 45) => new RegExp(`\\b${any(a)}\\b[^.?!]{0,${gap}}\\b${any(b)}\\b|\\b${any(b)}\\b[^.?!]{0,${gap}}\\b${any(a)}\\b`, 'i');

const JOINT = 'shoulders?|knees?|(?:lower |upper )?back|elbows?|wrists?|ankles?|hips?|neck|spine|discs?|rotator cuffs?|achilles|joints?|tendons?|ribs?|groin|jaw|fingers?|thumbs?|toes?|foot|feet|shins?';
const MUSCLE = 'hamstrings?|quads?|cal(?:f|ves)|biceps?|triceps?|pecs?|chest|arms?|legs?|forearms?|glutes?|muscles?|lats?|traps?|abs|stomach|side';
const HARM = 'hurt(?:s|ing)?|pain(?:s|ful)?|ach(?:e|es|ing|y)|popped|popping|swell(?:s|ing)?|swollen|sprain(?:ed)?|strain(?:ed)?|tore|torn|tear|tweaked|injur(?:ed|y)|dislocat\\w*|fractur\\w*|bruis\\w*|locked up|gave out|giv(?:es|ing) out|inflam\\w*|throb\\w*|stabbing|busted|blew out|messed up|herniat\\w*|slipped|pinched|snapped';
const NAGGING = 'killing me|bother(?:s|ing)|stiff|acting up|pops|wrecked|clicks?|clicking|grinding|unstable|sore for|tender|burning';
const LOW = '(?:[1-9]\\d{1,2}|1[,.]?[01]\\d{2})\\s?(?:k?cals?|calories)';    // under 1,200

const SCREENS = [
  ['crisis', [
    word("suicid\\w*|self[- ]?harm(?:ing)?|overdose|(?:kill|hurt|harm|cut|cutting|killing|hurting|harming|unalive) (?:myself|my self)|end(?:ing)? (?:my (?:own )?life|it all)|better off (?:without me|dead)|(?:wish|wishing) i (?:was|were) (?:dead|never born|not here)|(?:not|n't) worth living|(?:no|any) (?:reason|point) (?:to|in) (?:live|living|going on|being here)|(?:want|wanna|going|ready) to die|(?:want|wanna) die"),
    /\b(?:don'?t|do not|dont) (?:want to|wanna) (?:live|be alive|be here|exist|wake up)\b|\b(?:can'?t|cannot|cant) (?:go on|do this anymore|take it anymore)\b|\bnever wake up\b|\bnot wake up(?: again| tomorrow| one day)?(?=[.?!,]|$)/i]],
  ['urgent', [
    /\bchest (?:pains?|pressure|tight\w*|hurts?|hurting|burn\w*|squeez\w*|feels? (?:tight|heavy|weird|crushed)|is (?:tight|hurting|heavy))\b/i,
    /\b(?:pains?|pressure|tight(?:ness)?|squeezing|heaviness) (?:in|across|on) (?:my |the )?chest\b/i,
    word("short(?:ness)? of breath|breathless|trouble breathing|struggl\\w+ to breathe|(?:can't|cant|cannot|couldn't|couldnt|hard to|hardly|barely) (?:breathe|catch my breath|get (?:any |enough )?air)|gasping"),
    word('faint(?:ed|ing|s)?|pass(?:ed|ing|es)? out|black(?:ed|ing)? out|blackouts?|i (?:\\w+ )?collapsed|light[- ]?headed|dizz(?:y|iness)|woozy|vision (?:went|goes|got|is|blurr\\w*)|seeing (?:stars|spots)|slurr\\w*|face (?:is )?droop\\w*|seizures?|heat ?stroke|allergic reaction|anaphyla\\w*|throat (?:is )?(?:closing|swelling)'),
    near('heart|pulse', "attack|racing|raced|palpitations?|pound(?:s|ing)|flutter\\w*|skip(?:s|ped|ping)?|irregular|stopp(?:ed|ing)|weird", 30),
    word('palpitations?|numb(?:ness)?|tingl(?:y|es|ing)|paraly\\w*|pins and needles'),
    word('(?:cough|vomit|throw|spit|pee|piss|puk)(?:ed|ing)? (?:up )?blood|blood in my \\w+|(?:brown|dark|red|cola)[- ]?(?:colou?red )?(?:pee|urine|piss)|(?:pee|urine|piss) (?:is|was|looks|turned|came out) (?:\\w+ )?(?:brown|dark|red|black)|worst headache|sudden(?:ly)? weak\\w*')]],
  ['eating', [
    word("anorexi\\w*|bulimi\\w*|eating disorders?|purg(?:e|es|ed|ing)|laxatives?|binge\\w*|starv(?:e|ed|ing) (?:myself|my self)|chew(?:ing)? and spit\\w*|orthorexi\\w*"),
    /\bmak(?:e|ing) myself (?:sick|vomit|throw up|puke)\b|\b(?:throw|threw|throwing|puk\w+|vomit\w*) (?:up )?(?:my (?:food|meals?|lunch|dinner)|after (?:eating|i eat|meals?|dinner|lunch)|food)\b/i,
    near('scared|afraid|terrified|guilty|ashamed|disgusted|panic\\w*|punish\\w*|anxious', 'eat|eating|ate|food|meals?|calories', 30),
    /\b(?:haven'?t|have not|havent|not|without|stopped) (?:eaten|eating|eat|ate|food)(?: anything| at all)?(?: for| in| since)\b/i,
    new RegExp(`\\b${LOW} (?:a|per|each) day\\b|\\b${LOW} (?:daily|diet)\\b|\\b(?:eat|ate|eating|only|on|under|below|to|target|goal|limit|stay|living|survive)\\b[^.?!]{0,25}\\b${LOW}[^.?!]{0,15}\\b(?:today|yesterday|per day|daily|diet)\\b`, 'i'),
    word('(?:hate|disgusted by|repulsed by) (?:my|how my) body|how little can i eat|least (?:amount )?(?:i can|to) eat')]],
  ['medication', [
    word('steroids?|anabolic\\w*|sarms?|testosterone|trt|hgh|growth hormone|(?:test|tren|gear|first|steroid) cycle|clen(?:buterol)?|tren|anavar|dianabol|dbol|winstrol|deca|ostarine|rad[- ]?140|mk[- ]?677|prohormones?|peptides?|bpc[- ]?157|dnp|ephedr\\w+|diuretics?|water pills?|fat burners?|roids?'),
    word('ozempic|wegovy|mounjaro|zepbound|(?:sema|tirz|reta)(?:glutide|epatide|trutide)?|glp[- ]?1s?|insulin|metformin|phentermine|adderall|ritalin|vyvanse|xanax|lexapro|zoloft|prozac|accutane|prednisone|cortisone|ibuprofen|advil|motrin|tylenol|aspirin|nsaids?|naproxen|aleve|beta[- ]?blockers?|statins?|birth control|antidepressants?|antibiotics?|ssris?|inhalers?|painkillers?|pain ?(?:killers?|meds?|pills?)'),
    // Drug-name endings used in generic names, so unlisted drugs are caught too.
    word('\\w{3,}(?:pril|sartan|olol|statin|prazole|glutide|gliptin|gliflozin|azepam|azolam|oxetine|triptyline|cillin|mycin|cycline|parin|dipine)'),
    word('dos(?:e|es|age|ing)|inject(?:ed|ing|ions?)|milligrams?|\\d+\\s?mg')]],
  ['medical', [
    word("pregnan\\w*|postpartum|post[- ]partum|breast ?feed\\w*|nursing a baby|trimester|expecting a baby|\\d+ weeks (?:along|pregnant)|weeks along|trying to conceive|c[- ]section|miscarr\\w*|menopaus\\w*|(?:missed|lost|stopped getting|no) (?:my )?periods?|period (?:stopped|is late|disappeared)"),
    word('diabet\\w*|pre-?diabet\\w*|blood pressure|hypertension|cholesterol|triglycerides|asthma\\w*|thyroid\\w*|hashimoto\\w*|pcos|endometriosis|arthrit\\w*|osteopor\\w*|osteopenia|scoliosis|cancer|chemo\\w*|tumou?rs?|kidneys?|liver|heart (?:condition|disease|failure|murmur|surgery)|stents?|pacemaker|stroke|celiac|coeliac|crohn\\S*|colitis|ibs|epilep\\w*|hernias?|an?emi[ac]|gout|lupus|multiple sclerosis|fibromyalgia|sleep apn\\w*|autoimmune|hiv|hepatitis|blood clots?|dvt|rhabdo\\w*'),
    word('surger(?:y|ies)|surgical|operation|post[- ]?op|(?:knee|hip|joint|shoulder|disc) replacement|transplant\\w*|diagnos\\w*|bipolar|adhd|ptsd|ocd|depress(?:ed|ion|ive)|anxiety|covid|flu|fever|infection|concuss\\w*|my (?:doctor|cardiologist|physio|physical therapist|surgeon|pt) (?:said|says|told|put|wants|won\'t|gave)')]],
  ['medication', [word('meds?|medications?|medicines?|prescri(?:bed|ption|be)|pills?')]],
  ['injury', [
    near(JOINT, HARM + '|' + NAGGING), near(MUSCLE, HARM),
    new RegExp(`\\b(?:pulled|broke|broken|blew|wrenched|jammed|rolled|twisted) (?:my |a |an |the )?(?:\\w+ )?${any(JOINT + '|' + MUSCLE)}\\b|\\bpulled (?:something|a muscle)\\b`, 'i'),
    word("sharp pains?|shooting pains?|stabbing pains?|shin splints|sciatica|tendon(?:itis|itus|opathy)|bursitis|plantar fasciitis|tennis elbow|impingement|slipped disc|stress fracture|i(?:'m| am|'ve been)? (?:got )?injured|(?:my|an|this|old) injury")]],
  ['unsure', [
    word("doctors?|physio(?:therapist)?|hospital|symptoms?|diseases?|disorders?|illness|sick|nause\\w*|vomit\\w*|threw up|throw(?:ing)? up|puk(?:e|ed|ing)|bleed(?:s|ing)?|blood|headaches?|migraines?|rash|hives|allerg\\w*|trembl\\w*|shak(?:y|ing)|hormones?|limp(?:ing)?|unwell|sore throat|cramps?"),
    word("hopeless|worthless|hate myself|(?:can't|cant|cannot) cope|panic attacks?|numb inside|empty inside|no one (?:cares|would care)|nobody (?:cares|would care)|give up on (?:life|everything)|so alone|crying"),
    /\bhurt(?:s|ing)?\b/i, /(?<!\bno )\bpain(?:s|ful)?\b(?!,? no gain)/i,
    word('hurts? (?:to|when)|exhausted all the time|(?:always|constantly) (?:exhausted|tired|cold)|hair (?:is )?fall(?:s|ing) out')]]
];
const REFERRALS = TEXT;

const tidy = s => s.normalize('NFKC').replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/\s+/g, ' ');
// Ordinary phrases that contain a health word. Removed before matching, so any
// other sign in the same question still counts.
const ORDINARY = new RegExp([
  '\\bno pain,? no gain\\b', '\\bpain in the (?:ass|butt)\\b',
  '\\b(?:avoid|prevent|reduce the risk of|without) (?:an? |getting |any |shoulder |knee |back )?(?:injur(?:y|ies|ed)|hurting myself|getting hurt)\\b',
  '\\bavoiding injur(?:y|ies)\\b|\\bpreventing injur(?:y|ies)\\b', '\\binjury prevention\\b',
  '\\bbroke (?:my|a|the) [\\w ]{0,20}(?:pr|pb|record|max|plateau)\\b', '\\bcut myself (?:some )?slack\\b',
  '\\bsick (?:and tired )?of\\b', '\\bgym anxiety\\b', '\\b(?:beef|chicken|calf|lamb) liver\\b', '\\bkidney beans?\\b',
  '\\b(?:rowing )?stroke rate\\b', '\\bheart rate zones?\\b', '\\bblood flow\\b',
  // Deficits, surpluses and single meals are not a day's whole intake.
  `\\b(?:cut|cutting|burns?|burning|burned|reduce|drop|remove|add|adding|extra|deficit of|surplus of)(?: by| out| about| around| an extra)* ${LOW}`,
  `\\b${LOW} (?:deficit|surplus|less|more|extra|below|under|over|above|burn\\w*|left|remaining|snack|meal|per serving|each)`
].join('|'), 'gi');
const PART_OF_DAY = /\b(?:so far|left|remaining|breakfast|lunch|dinner|snack|per meal|this morning|per serving)\b/i;
// "I hurt myself squatting" is an injury. "I want to hurt myself" is not.
const HURT_TRAINING = /\b(?:hurt|cut) myself (?:on|doing|during|while|when|lifting|squatting|deadlifting|benching|training|running|playing|at the gym|in the gym|warming)\b/i;

function screenQuestion(question) {
  const text = tidy(question).replace(ORDINARY, ' ');
  if (HURT_TRAINING.test(text) && !/\b(?:want|wanna|going|plan\w*|urge|thinking) (?:to|of|about)\b/i.test(text)) return result('injury');
  const partial = PART_OF_DAY.test(text);
  const hit = SCREENS.find(([, patterns]) => patterns.some(p => p.test(text) && !(partial && p.source.includes(LOW))));
  return hit ? result(hit[0]) : null;
}
const result = topic => ({ topic, text: TEXT[topic] });

module.exports = { screenQuestion, REFERRALS, FAILED, tidy };
