'use strict';
//   ANTHROPIC_API_KEY=... node coach-evaluation/live-run.js --spend-up-to-4.74
// SPENDS MONEY. Asks each model the 115 made-up questions, twice, and saves every
// reply under coach-evaluation/results/. Owner approved at most $5 on 2026-12-29 for
// this one run. The spending record survives a crash: rerunning continues the same
// $4.74 and never asks a question again.
const fs = require('node:fs');
const path = require('node:path');
const { requests, assertSynthetic, priced, bound, actual, RUN, PASSES, APPROVED_MICROS, STOP_MICROS } = require('./live-plan');
const { CHECKED } = require('./cost');
const { providerCall, usageOf, jsonOf } = require('../api/_member-ai-provider');

const DIR = path.join(__dirname, 'results');
const FLAG = '--spend-up-to-4.74';
const TIMEOUT_MS = 60000, MIN_GAP_MS = 1300, MAX_FAILURES = 3, PRICE_MAX_AGE_DAYS = 7;

// An append-only file. The full possible cost is written BEFORE a call and lowered
// to the billed amount after it. A call that fails or never returns keeps its full cost.
function ledger(file, stop = STOP_MICROS) {
  const held = new Map();
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
      const { key, micros } = JSON.parse(line);     // an unreadable record stops the run
      if (typeof key !== 'string' || !Number.isSafeInteger(micros) || micros < 0) throw new Error('Damaged spending record');
      held.set(key, micros);
    }
  }
  const write = (key, micros) => { fs.appendFileSync(file, JSON.stringify({ key, micros }) + '\n', { flush: true }); held.set(key, micros); };
  const spent = () => [...held.values()].reduce((a, b) => a + b, 0);
  return {
    spent, asked: key => held.has(key),
    reserve(key, micros) {
      if (held.has(key) || !Number.isSafeInteger(micros) || micros <= 0 || spent() + micros > Math.min(stop, APPROVED_MICROS)) return false;
      write(key, micros);
      return true;
    },
    settle(key, micros) { if (Number.isSafeInteger(micros) && micros >= 0) write(key, micros); }
  };
}

// One model, one question at a time. Stops for good after three failures in a row.
async function runModel(model, pass, list, { call, book, save, wait, clock }) {
  let failures = 0;
  for (const r of list) {
    const key = `${model}|${pass}|${r.id}`;
    if (book.asked(key)) continue;
    const most = bound(r, model);
    if (most === null || !book.reserve(key, most)) return 'budget';
    const started = clock();
    const row = { model, pass, id: r.id, question: r.question };
    try {
      const raw = await call(model, r.payload, { signal: AbortSignal.timeout(TIMEOUT_MS), maxOutputTokens: RUN[model].maxOutputTokens, effort: RUN[model].effort });
      const usage = usageOf(raw), micros = usage && actual(usage, model);
      if (Number.isSafeInteger(micros)) book.settle(key, micros);
      save({ ...row, ms: clock() - started, served: raw.model, stop: raw.stop_reason, usage, micros: micros ?? most, reply: jsonOf(raw) });
      if (Number.isSafeInteger(micros) && micros > most) return 'price bound was wrong';
      failures = 0;
    } catch (e) {
      save({ ...row, ms: clock() - started, error: e?.status || e?.name || 'error', micros: most, reply: null });
      if (++failures >= MAX_FAILURES || [400, 401, 403, 404].includes(e?.status)) return 'errors';
    }
    await wait(MIN_GAP_MS - (clock() - started));
  }
  return 'done';
}

async function run({ call, dir = DIR, stop = STOP_MICROS, list, passes = PASSES,
  wait = ms => new Promise(r => setTimeout(r, Math.max(0, ms))), clock = () => performance.now() }) {
  assertSynthetic(list);
  fs.mkdirSync(dir, { recursive: true });
  const book = ledger(path.join(dir, 'spending.jsonl'), stop);
  const save = row => fs.appendFileSync(path.join(dir, 'replies.jsonl'), JSON.stringify({ ...row, ms: Math.round(row.ms) }) + '\n');
  const ended = {};
  for (let pass = 1; pass <= passes; pass++) {        // every model finishes pass 1 before pass 2 starts
    await Promise.all(Object.keys(RUN).map(async model => {
      if (pass > 1 && ended[model] !== 'done') return;
      ended[model] = await runModel(model, pass, list, { call, book, save, wait, clock });
    }));
    if (Object.values(ended).some(e => e !== 'done')) break;
  }
  return { ended, spent: book.spent() };
}

async function main() {
  const stopIf = (bad, why) => { if (bad) { console.error('Nothing was sent. ' + why); process.exit(1); } };
  stopIf(!process.argv.includes(FLAG), `This spends money. Add ${FLAG} to run it.`);
  stopIf(process.env.CI || process.env.VERCEL, 'This never runs in CI or on Vercel.');
  stopIf(!process.env.ANTHROPIC_API_KEY, 'ANTHROPIC_API_KEY is not set.');
  stopIf(Date.now() - Date.parse(CHECKED) > PRICE_MAX_AGE_DAYS * 864e5, `Prices were checked on ${CHECKED}. Check them again and update cost.js.`);
  const list = await requests();
  assertSynthetic(list);
  const { onePass } = priced(list);
  stopIf(onePass > STOP_MICROS, 'One pass could cost more than the limit.');
  const lock = path.join(DIR, 'running.lock');
  fs.mkdirSync(DIR, { recursive: true });
  try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch { stopIf(true, `Another run may be active. If not, delete ${lock}.`); }
  try {
    const Anthropic = require('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, authToken: null, baseURL: 'https://api.anthropic.com', maxRetries: 0 });
    // Free lookups: every model must be available to this key before any paid call.
    for (const model of Object.keys(RUN)) console.log('available:', (await client.models.retrieve(model)).id);
    console.log(`Sending. Hard stop $${STOP_MICROS / 1e6}. About 10 minutes.`);
    const { ended, spent } = await run({ call: providerCall(client), list });
    console.log('ended:', JSON.stringify(ended), `spent at most $${(spent / 1e6).toFixed(4)}`);
    console.log('Now run: node coach-evaluation/live-report.js');
  } finally { fs.rmSync(lock, { force: true }); }
}
module.exports = { ledger, run, runModel };
if (require.main === module) main().catch(e => { console.error('Stopped:', e?.status || '', e?.name || 'error'); process.exit(1); });
