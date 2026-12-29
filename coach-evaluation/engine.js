'use strict';
// Runs the real Coach and photo code on synthetic inputs. Nothing here
// re-implements a rule it measures, reads a key or uses the network.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { coachAdapter } = require('../api/_coach');
const { coachReader } = require('../api/_coach-data');
const { photoAdapter } = require('../api/_photo-parse');
const { rankFoodCandidates } = require('../food-ranking');
const { POOLS, PORTIONS } = require('../nutrition-evaluation/pools');
const { answer } = require('./fixtures');

const ROOT = path.join(__dirname, '..');
const MEMBER = 'aaaaaaaa-0000-4000-8000-000000000001';
const TODAY = '2026-03-11';       // a Wednesday
const NOW = new Date('2026-03-11T18:00:00Z');

// A pretend database: returns the rows given for each table through the real
// reader, so column names, owner checks and query scoping are all exercised.
function fakeFetch(tables, seen = []) {
  return async (url, options) => {
    const [, table, query] = /\/rest\/v1\/([a-z_]+)\?(.*)$/.exec(url);
    seen.push({ table, query, options });
    const key = table === 'workouts' && query.includes('workout_exercises(') ? 'sessions' : table;
    const rows = tables[key];
    if (rows === 'error') return { ok: false, status: 500 };
    return { ok: true, status: 200, json: async () => structuredClone(rows ?? []) };
  };
}
const own = rows => Array.isArray(rows) ? rows.map(r => ({ user_id: MEMBER, ...r })) : rows;
function member(patch = {}) {
  const t = { ...patch };
  for (const k of ['body_weight_logs', 'body_fat_logs', 'measurement_logs', 'food_logs', 'workouts', 'sessions', 'user_programs']) t[k] = own(t[k]);
  t.profiles = patch.profiles === 'error' ? 'error' : [{ id: MEMBER, age: 34, goal: 'fatloss', ...patch.profiles }];
  return t;
}

async function coach(tables, question, reply, seen) {
  const rejected = [];
  let sent = null;
  const adapter = coachAdapter({ now: () => NOW, onReject: r => rejected.push(r),
    call: async (model, payload) => { sent = payload; return typeof reply === 'function' ? reply() : answer(reply); },
    read: coachReader({ url: 'https://synthetic.invalid', anonKey: 'anon', fetch: fakeFetch(tables, seen) }) });
  const prepared = adapter.prepare({ question, today: TODAY });
  if (!prepared) return { refused: true };
  const ready = await adapter.load({ userId: MEMBER, authorization: 'Bearer synthetic' }, prepared);
  if (ready.proposal) return { proposal: ready.proposal, sent };
  const context = ready.context.context;
  if (reply === undefined) return { context, payload: ready.payload };
  const raw = await adapter.invoke('fixture', ready.payload, {});
  return { context, payload: ready.payload, proposal: adapter.review(raw, ready.context), rejected: rejected[0] || null, fallback: ready.fallback };
}

// The page's own meal resolver, with the reviewed USDA fixture pools behind it.
let pageResolver = null;
function resolver() {
  if (pageResolver) return pageResolver;
  const ctx = vm.createContext({ console, document: { addEventListener() {} }, addEventListener() {} });
  ctx.window = ctx;
  for (const f of ['food-core.js', 'food-quarantine.js', 'food-portion.js', 'food-meal.js', 'food-display.js', 'nutrition.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  ctx.nu_resolver = ctx.nuCreateResolver({
    search: async q => rankFoodCandidates(q, structuredClone(POOLS[q] || [])).foods,
    portions: async id => structuredClone(PORTIONS[id] || [])
  });
  return (pageResolver = ctx.nuAiResolveMealItems);
}
async function photo(reply) {
  const FoodPhoto = require('../food-photo');
  const { review } = photoAdapter({});
  return FoodPhoto.review(null, async () => review(typeof reply === 'function' ? reply() : answer(reply)), resolver(), new AbortController().signal);
}

module.exports = { coach, photo, member, own, MEMBER, TODAY, NOW, fakeFetch };
