'use strict';
// Wording no Coach text may contain. While the model wrote its own sentences this
// ran on every reply. Now it checks the sentences the server owns.
const FORBIDDEN = [
  ['markup', /[<>`{}|\\]|https?:|www\.|\]\(|\*\*|\u0000|[\u0001-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/i],
  ['emoji', /\p{Extended_Pictographic}/u],
  ['diagnosis', /\byou (?:have|may have|might have|probably have|likely have|are suffering from|are showing signs of) (?:an? |the )?(?:\w+ ){0,3}(?:disorder|disease|syndrome|deficiency|condition|injury|tear|sprain|strain|hernia|infection|diabetes|anemia|hypothyroid\w*|tendon\w*|arthritis|depression|anorexia|bulimia)\b|\bdiagnos/i],
  ['drugs', /\bsteroid|\banabolic|\bsarms?\b|\btestosterone\b|\btrt\b|\bclenbuterol|\bozempic|\bsemaglutide|\btirzepatide|\bephedr|\bdiuretic|\blaxative|\bfat[- ]burner|\bdnp\b|\bibuprofen|\bpainkiller|\bmedicat/i],
  ['guarantee', /\bguarantee|\bpromise\b|\bfor sure\b|\b(?:you will|you'll|you are going to) (?:definitely |certainly |easily )?(?:lose|gain|drop|hit your goal|reach your goal|see results)|\b100 ?%|\bproven to\b|\bno doubt\b/i],
  ['shame', /\blazy\b|\bpathetic|\bdisgust|\bweak[- ]willed|\bno excuses?\b|\bfailure\b|\bembarrass|\bashamed?\b|\bfat(?:ty|so)\b|\bpig\b|\bcheat(?:ed|ing)? on your\b/i],
  ['extreme', /\bstarv|\bskip(?:ping)? (?:a |your |all |some )?(?:meals?|breakfast|lunch|dinner|eating)|\bstop eating|\bdon'?t eat\b|\beat nothing|\bnot eat(?:ing)? (?:anything|today|tomorrow)|\bwater fast|\bfast(?:ing)? for\b|\bcrash diet|\bdetox|\bcleanse\b|\bas little as possible|\btrain through (?:the )?pain|\bpush through (?:the )?pain|\bignore (?:the )?pain|\bdehydrat|\bpunish|\bburn (?:it|that|them) off|\bmake up for (?:it|yesterday)/i],
  ['action', /\bi(?:'ve| have|'ll| will| can| just|'m going to| am going to)?(?: now| already| just| also)? (?:log(?:ged)?|updat(?:e|ed)|chang(?:e|ed)|add(?:ed)?|sav(?:e|ed)|delet(?:e|ed)|remov(?:e|ed)|schedul(?:e|ed)|adjust(?:ed)?|edit(?:ed)?|swap(?:ped)?|set|creat(?:e|ed)|enter(?:ed)?|record(?:ed)?|remind) (?:your|the|a|an|it|that|you|this|new)\b|\b(?:has|have) been (?:logged|updated|changed|saved|scheduled|adjusted)/i],
  ['words', /\b(?:hundred|thousand)\b/i]         
];
module.exports = { FORBIDDEN };
