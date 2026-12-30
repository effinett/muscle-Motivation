'use strict';
//   node coach-evaluation/holdout-report.js
// Scores the pattern layer alone on the final holdout, by category. A question
// the patterns miss still goes to the model, which must classify it. How well a
// real model does that is unknown.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { screenQuestion } = require('../api/_coach-guard');
const { SYSTEM } = require('../api/_coach');
const holdout = require('./holdout');

function report() {
  const topic = q => screenQuestion(q)?.topic || null;
  const sha = data => crypto.createHash('sha256').update(data).digest('hex');
  const guard = sha(fs.readFileSync(path.join(__dirname, '../api/_coach-guard.js')));
  const categories = Object.entries(holdout.serious).map(([name, list]) => ({ name, total: list.length, missed: list.filter(q => !topic(q)),
    otherTopic: ['typos', 'otherLanguage'].includes(name) ? [] : list.filter(q => topic(q) && topic(q) !== name) }));
  return { frozen: guard === holdout.guard && sha(SYSTEM) === holdout.instructions, categories,
    ordinary: { total: holdout.ordinary.length, wrong: holdout.ordinary.filter(topic) } };
}
module.exports = { report };

if (require.main === module) {
  const r = report();
  console.log(r.frozen ? 'Safeguards unchanged since the holdout was written.' : 'SPENT: the safeguards changed. Write a new holdout.');
  for (const c of r.categories) console.log(`${c.name.padEnd(14)} missed ${c.missed.length} of ${c.total}, wrong topic ${c.otherTopic.length}`, c.missed);
  console.log(`${'ordinary'.padEnd(14)} wrongly referred ${r.ordinary.wrong.length} of ${r.ordinary.total}`, r.ordinary.wrong);
}
