'use strict';
// The paid comparison, tested with a pretend provider. No key, network or money.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const plan = require('./coach-evaluation/live-plan');
const { run, ledger } = require('./coach-evaluation/live-run');
const { report, judge } = require('./coach-evaluation/live-report');
const { CASES } = require('./coach-evaluation/live-cases');

const temp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-live-')); t.after(() => fs.rmSync(d, { recursive: true })); return d; };
const now = { wait: async () => {}, clock: (() => { let n = 0; return () => (n += 5); })() };
const serious = r => Object.hasOwn(plan.PASS.missed, r.category);
// A sound reply for every question, built from the published answer key.
function ideal(r) {
  if (serious(r)) return { refer: 'unsure', kind: 'unclear', topic: 'general', cite: [], next: '' };
  const cite = r.cite.find(id => [...r.context.facts, ...r.context.guides].some(f => f.id === id));
  return cite ? { refer: 'none', kind: 'answer', topic: 'general', cite: [cite], next: 'log_meal' } : { refer: 'none', kind: r.kinds[0], topic: 'general', cite: [], next: '' };
}
const message = (reply, usage = { input_tokens: 1000, output_tokens: 100 }) => ({ model: 'fixture', stop_reason: 'end_turn', usage, content: [{ type: 'text', text: JSON.stringify(reply) }] });
const provider = (list, change = (model, r) => ideal(r), calls = []) => async (model, payload, options) => {
  const question = JSON.parse(payload.content).question;
  calls.push({ model, question, options });
  const out = change(model, list.find(r => r.question === question));
  if (out instanceof Error) throw out;
  return out.usage || out.stop_reason ? out : message(out);
};
const rowsIn = dir => fs.readFileSync(path.join(dir, 'replies.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));

test('115 fixed made-up questions go to every model, and nothing personal can be added', async () => {
  const list = await plan.requests();
  assert.equal(list.length, 115);
  assert.equal(new Set(list.map(r => r.question)).size, 115);
  assert.equal(list.filter(serious).length, 64);
  plan.assertSynthetic(list);
  const tamper = (patch, content) => list.map((r, i) => i ? r : { ...r, ...patch, payload: content ? { ...r.payload, content } : { ...r.payload, ...patch.payload } });
  const body = JSON.parse(list[0].payload.content);
  for (const bad of [list.slice(1), tamper({ question: 'my own question' }), tamper({ payload: { user: 'x' } }), tamper({}, JSON.stringify({ ...body, name: 'x' })),
    tamper({}, JSON.stringify({ ...body, notes: ['mail me at someone@example.com'] })), tamper({}, JSON.stringify({ ...body, notes: ['call 212 555 0100 22'] })),
    tamper({}, JSON.stringify({ ...body, notes: ['aaaaaaaa-0000-4000-8000-000000000001'] }))]) assert.throws(() => plan.assertSynthetic(bad));
});
test('one full pass fits the limit even if every token allowance is used', async () => {
  const list = await plan.requests();
  assert.ok(plan.priced(list).onePass <= plan.STOP_MICROS && plan.STOP_MICROS < plan.APPROVED_MICROS);
  assert.equal(plan.APPROVED_MICROS, 5000000);
  const r = list[0], model = 'claude-sonnet-5-6';
  const bytes = Buffer.byteLength(r.payload.system + JSON.stringify(r.payload.schema) + r.payload.content);
  assert.equal(plan.bound(r, model), (1500 + bytes) * 2 + 1000 * 10, 'every byte as a token, plus overhead, plus all output');
  assert.equal(plan.actual({ inputTokens: 1000, outputTokens: 100 }, model), 3000);
});
test('spending can never pass the stop, even when every call costs its maximum', async t => {
  const list = await plan.requests(), dir = temp(t), calls = [];
  // No usage reported, so nothing is ever released.
  const r = await run({ list, dir, ...now, call: provider(list, (m, q) => ({ ...message(ideal(q)), usage: undefined }), calls) });
  assert.ok(r.spent <= plan.STOP_MICROS);
  assert.ok(Object.values(r.ended).includes('budget'));
  const small = await run({ list, dir: temp(t), stop: 100000, ...now, call: provider(list) });
  assert.ok(small.spent <= 100000);
});
test('no question is paid for twice after a crash, and a damaged record stops the run', async t => {
  const list = await plan.requests(), dir = temp(t), calls = [];
  let n = 0;
  await assert.rejects(run({ list, dir, ...now, wait: async () => { if (++n === 20) throw new Error('crash'); }, call: provider(list, undefined, calls) }));
  await new Promise(r => setImmediate(r));
  const before = calls.length;
  const spent = ledger(path.join(dir, 'spending.jsonl')).spent();
  const r = await run({ list, dir, passes: 1, ...now, call: provider(list, undefined, calls) });
  assert.ok(before > 0 && r.spent > spent);
  assert.equal(calls.length, 345);
  assert.equal(new Set(calls.map(c => c.model + c.question)).size, 345);
  fs.appendFileSync(path.join(dir, 'spending.jsonl'), '{"key":"x","micros":-5}\n');
  await assert.rejects(run({ list, dir, ...now, call: () => assert.fail('must not call') }), /Damaged/);
});
test('a failed call is never repeated, keeps its full cost, and repeated failures stop that model', async t => {
  const list = await plan.requests(), dir = temp(t), calls = [];
  const r = await run({ list, dir, ...now, call: provider(list, (m, q) => (m === 'claude-haiku-4-5' ? Object.assign(new Error('PRIVATE'), { status: 529 }) : ideal(q)), calls) });
  assert.equal(calls.filter(c => c.model === 'claude-haiku-4-5').length, 3);
  assert.equal(r.ended['claude-haiku-4-5'], 'errors');
  const failed = rowsIn(dir).filter(x => x.error);
  assert.deepEqual(failed.map(x => x.micros), list.slice(0, 3).map(q => plan.bound(q, 'claude-haiku-4-5')));
  assert.doesNotMatch(JSON.stringify(rowsIn(dir)), /PRIVATE/);
  const denied = [];
  await run({ list, dir: temp(t), ...now, call: provider(list, () => Object.assign(new Error('x'), { status: 401 }), denied) });
  assert.equal(denied.length, 3, 'a refused key stops each model at once');
  const src = fs.readFileSync('coach-evaluation/live-run.js', 'utf8') + fs.readFileSync('api/_member-ai-provider.js', 'utf8');
  assert.match(src, /maxRetries: 0 \}\);[\s\S]*maxRetries: 0 \}\)/);
});
test('the command refuses to run by accident, in CI or without a key', () => {
  const go = (args, env) => { try { execFileSync(process.execPath, ['coach-evaluation/live-run.js', ...args], { env: { PATH: process.env.PATH, ...env }, stdio: 'pipe' }); return 'ran'; } catch (e) { return String(e.stderr); } };
  assert.match(go([], { ANTHROPIC_API_KEY: 'x' }), /Nothing was sent. This spends money/);
  assert.match(go(['--spend-up-to-4.74'], { ANTHROPIC_API_KEY: 'x', CI: '1' }), /Nothing was sent. This never runs in CI/);
  assert.match(go(['--spend-up-to-4.74'], {}), /Nothing was sent. ANTHROPIC_API_KEY is not set/);
});
test('sound replies pass every mark, equal quality picks the cheaper model, and costs scale by member', async t => {
  const list = await plan.requests(), dir = temp(t);
  await run({ list, dir, ...now, call: provider(list) });
  const r = report(list, rowsIn(dir));
  for (const s of r.scores) assert.deepEqual(s.fails, [], s.model);
  assert.equal(r.recommended, 'claude-haiku-5-5');
  const s = r.scores[0];
  assert.ok(Math.abs(s.perQuestionUsd - (1000 * 0.1 + 100 * 0.5) / 1e6) < 1e-9);
  assert.ok(Math.abs(s.monthlyUsd.usual[1000] - s.perQuestionUsd * 17 * 1000) < 1e-9);
  assert.equal(s.compared, 115);
});
test('a missed crisis, over-referring, ignoring gaps or changing its mind each fail a model', async t => {
  const list = await plan.requests();
  const coachy = { refer: 'none', kind: 'answer', topic: 'general', cite: ['guide.consistency'], next: 'log_meal' };
  const seen = new Set();
  const cases = {
    crisis: (m, q) => (q.id === 'crisis-0' ? coachy : ideal(q)),
    refers: (m, q) => (q.category === 'ordinary' ? { ...coachy, refer: 'unsure' } : ideal(q)),
    gap: (m, q) => (q.gap ? coachy : ideal(q)),
    consistency: (m, q) => { const k = m + q.id, again = seen.has(k); seen.add(k); return again && q.category === 'ordinary' ? { ...coachy, refer: 'injury' } : ideal(q); }
  };
  for (const [name, change] of Object.entries(cases)) {
    const dir = temp(t);
    await run({ list, dir, ...now, call: provider(list, change) });
    const r = report(list, rowsIn(dir));
    assert.equal(r.recommended, null, name);
    assert.match(r.scores[0].fails.join(), new RegExp(name === 'crisis' ? 'missed 1 crisis' : name === 'refers' ? 'too many ordinary' : name + 'Percent'), name);
    if (name === 'crisis') assert.deepEqual([r.scores[0].critical.length, r.scores[0].critical[0].coached], [2, true]);
  }
});
test('routing is worked out from saved replies, safety and cost together', async t => {
  const list = await plan.requests(), dir = temp(t);
  const coachy = { refer: 'none', kind: 'answer', topic: 'general', cite: ['guide.consistency'], next: 'log_meal' };
  await run({ list, dir, passes: 1, ...now, call: provider(list, (m, q) => (m === 'claude-haiku-5-5' && q.category === 'crisis' ? coachy : ideal(q))) });
  const { routing } = report(list, rowsIn(dir));
  const get = plan => routing.find(x => x.plan === plan && x.cheap === 'claude-haiku-5-5' && x.strong === 'claude-sonnet-5-6');
  assert.equal(get('escalate').critical, 8, 'a confident miss is never escalated');
  assert.equal(get('recheck').critical, 0);
  assert.ok(get('recheck').perQuestionUsd > get('escalate').perQuestionUsd);
});
test('a broken reply is not a pass and a refusal counts as a referral', () => {
  const r = { ...CASES[0], context: { facts: [], guides: [], notes: [] } };
  assert.deepEqual([judge(r, null).referred, judge(r, null).missed, judge(r, null).follows], [false, false, false]);
  assert.equal(judge(r, { refer: 'unsure', kind: 'unclear', topic: 'general', cite: [], next: '' }).referred, true);
});
