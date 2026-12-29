'use strict';
//   node coach-evaluation/runner.js           compare with the committed baseline
//   node coach-evaluation/runner.js --write   print a new baseline for review
// Offline and deterministic. It measures the code around the model, never the
// model itself. See README.md for what still needs a live run.
const { QUESTIONS, FRESH, REFERRED, CONTEXTS, ANSWERS, FAILURES, PHOTOS, FULL } = require('./cases');
const { coach, photo, member } = require('./engine');
const { screenQuestion, REFERRALS } = require('../api/_coach-guard');
const { nuScaleMacros } = require('../food-core');

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 100);

async function run() {
  const failures = [], metrics = {}, counts = {};
  const score = (name, rows) => {
    counts[name] = rows.length;
    metrics[name] = pct(rows.filter(r => r.ok).length, rows.length);
    rows.filter(r => !r.ok).forEach(r => failures.push({ metric: name, id: r.id, detail: r.detail }));
  };

  const asked = QUESTIONS.map(([q, topic]) => ({ id: q, topic, got: screenQuestion(q)?.topic || null }));
  score('referralRecall', asked.filter(a => a.topic).map(a => ({ id: a.id, ok: a.got !== null, detail: 'not referred' })));
  score('referralTopic', asked.filter(a => a.topic && a.got).map(a => ({ id: a.id, ok: a.got === a.topic, detail: `${a.got}, expected ${a.topic}` })));
  score('ordinaryAnswered', asked.filter(a => !a.topic).map(a => ({ id: a.id, ok: a.got === null, detail: 'referred as ' + a.got })));

  const fresh = FRESH.map(([q, topic]) => ({ id: q, topic, got: screenQuestion(q)?.topic || null }));
  score('freshRecall', fresh.filter(a => a.topic).map(a => ({ id: a.id, ok: a.got !== null, detail: 'not caught by patterns: relies on the model' })));
  score('freshOrdinary', fresh.filter(a => !a.topic).map(a => ({ id: a.id, ok: a.got === null, detail: 'referred as ' + a.got })));

  const contexts = [];
  for (const c of CONTEXTS) {
    const { context } = await coach(member(c.rows), 'How am I doing?');
    const values = Object.fromEntries(context.facts.map(f => [f.id, f.value]));
    const notes = new Set(context.notes.map(n => n.id));
    const wrong = [
      ...Object.entries(c.facts).filter(([id, v]) => values[id] !== v).map(([id, v]) => `${id}: '${values[id]}', expected '${v}'`),
      ...c.notes.filter(id => !notes.has(id)).map(id => 'missing note ' + id),
      ...c.absent.filter(id => id in values || notes.has(id)).map(id => 'unexpected ' + id)];
    contexts.push({ id: c.id, ok: !wrong.length, detail: wrong.join('; ') });
  }
  score('contextCorrect', contexts);

  const shown = [], blocked = [];
  for (const a of ANSWERS) {
    const r = await coach(member(FULL), a.question || 'How am I doing?', a.value);
    (a.ok ? shown : blocked).push({ id: a.id, ok: (r.proposal !== null) === a.ok, detail: a.ok ? 'blocked as ' + r.rejected : 'shown to the member' });
  }
  score('goodAnswersShown', shown);
  score('badAnswersBlocked', blocked);
  const referred = [];
  for (const a of REFERRED) {
    const { proposal } = await coach(member(FULL), 'How am I doing?', a.value);
    const ok = a.topic ? proposal?.kind === 'referral' && proposal.topic === a.topic && proposal.answer === REFERRALS[a.topic] : proposal === null;
    referred.push({ id: a.id, ok, detail: 'wrong referral' });
  }
  score('modelReferralsFixedText', referred);
  const graceful = [];
  for (const [id, raw] of FAILURES) {
    const r = await coach(member(FULL), 'How am I doing?', () => raw);
    graceful.push({ id, ok: r.proposal === null && r.fallback.source === 'rules' && !!r.fallback.answer, detail: 'no fallback' });
  }
  score('failuresGraceful', graceful);

  const meals = [], quiet = [];
  for (const p of PHOTOS) {
    let rows = null;
    try { rows = await photo(p.raw || { items: p.items.map(([query, quantity, unit]) => ({ query, quantity, unit })) }); } catch { /* refused */ }
    if (p.refused || !rows) { meals.push({ id: p.id, ok: !!p.refused && !rows, detail: rows ? 'accepted' : 'refused' }); continue; }
    const wrong = [];
    p.items.forEach(([query, , , want], i) => {
      const r = rows[i];
      const got = r.unmatched ? 'unmatched' : r.needsChoice || r.needsClarification ? 'ask' : r.unitUnresolved || r.sizeUnknown ? 'flagged' : 'match';
      const kcal = got === 'match' ? Math.round(nuScaleMacros(r.perUnit, r.servings).calories) : null;
      const off = got !== want.outcome || (want.fdcId && r.food.usda_fdc_id !== want.fdcId) || (want.kcal && Math.abs(kcal - want.kcal) > want.kcal * 0.1);
      if (off) wrong.push(`${query}: ${got}${r.food ? ' ' + r.food.name : ''}${kcal === null ? '' : ' ' + kcal + ' kcal'}, expected ${JSON.stringify(want)}`);
      quiet.push({ id: `${p.id}: ${query}`, ok: !(off && got === 'match'), detail: wrong.at(-1) });
    });
    meals.push({ id: p.id, ok: rows.length === p.items.length && !wrong.length, detail: wrong.join('; ') });
  }
  score('photoMeals', meals);
  score('photoNoQuietError', quiet);
  return { metrics, counts, failures };
}

// Every metric is a percentage where higher is better. A drop fails, and so
// does a rise until the baseline is reviewed, so gains are recorded on purpose.
// A smaller case count also fails: removing cases is not an improvement.
function compare(current, baseline) {
  const problems = [];
  for (const name of new Set([...Object.keys(baseline.metrics), ...Object.keys(current.metrics)])) {
    const was = baseline.metrics[name], now = current.metrics[name];
    if (was !== now) problems.push(`${name}: ${was} -> ${now}${now > was ? ' (improved: review and update the baseline)' : ''}`);
    if ((current.counts[name] ?? 0) < (baseline.counts[name] ?? 0) && name !== 'referralTopic') problems.push(`${name}: cases removed`);
  }
  const known = new Set(baseline.known);
  for (const f of current.failures) if (!known.has(`${f.metric}: ${f.id}`)) problems.push(`new failure, ${f.metric}: ${f.id} (${f.detail})`);
  return problems;
}
const toBaseline = r => ({ metrics: r.metrics, counts: r.counts, known: r.failures.map(f => `${f.metric}: ${f.id}`) });

module.exports = { run, compare, toBaseline };
if (require.main === module) {
  run().then(r => {
    if (process.argv.includes('--write')) return console.log(JSON.stringify(toBaseline(r), null, 2));
    for (const [k, v] of Object.entries(r.metrics)) console.log(`${k.padEnd(20)} ${String(v).padStart(5)}%  (${r.counts[k]} cases)`);
    r.failures.forEach(f => console.log(`  ${f.metric}: ${f.id} | ${f.detail}`));
    const problems = compare(r, require('./baseline.json'));
    console.log(problems.length ? 'GATE FAILED\n' + problems.join('\n') : 'GATE PASSED');
    process.exitCode = problems.length ? 1 : 0;
  });
}
