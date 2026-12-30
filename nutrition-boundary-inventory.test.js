// Release gate for rollout step R3 (enforcement). Every write to food_logs/foods that can bypass the
// trusted boundary must be known. Scope (review 2026-12-09): every shipped source file in the repo
// (browser, PWA/service worker, /api routes, scripts), every applied SQL migration, and every
// supabase-js .rpc call. Negative controls prove each detector catches a planted violation.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const FOOD = '(food_logs|foods)';
// Not shipped: tooling, fixtures, docs, and the pending (unapplied) boundary package itself.
const SKIP_DIRS = new Set(['node_modules', '.git', '.github', 'benchmarks', 'docs', 'nutrition-evaluation', 'reports', 'supabase']);

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), out); }
    else if (/\.(c|m)?js$|\.html?$/.test(e.name) && !/\.test\.js$/.test(e.name)) out.push(path.join(dir, e.name));
  }
  return out;
}
const lineOf = (src, i) => src.slice(0, i).split('\n').length;

// Returns every write site in one source text. Kinds:
//   client-write  supabase-js .from('<food table>') chained to insert/update/upsert (any quote style,
//                 any whitespace or line breaks in the chain)
//   dynamic-from  .from(<non-literal>) chained to a write: the table is unknown, so it must be proven
//   rest          a REST path to a food table (any method)
//   rest-dynamic  a REST path built from a variable
//   rpc           any supabase-js .rpc call (a database function could write food tables)
function scanSource(src) {
  const sites = [];
  const fromRe = /\.from\(\s*(?:(['"`])([^'"`]*)\1|([^)'"`]+))\s*\)/g;
  let m;
  while ((m = fromRe.exec(src))) {
    if (/^\s*(new\b|\[|Array|Buffer)/.test(m[3] || '')) continue;
    const tail = src.slice(m.index + m[0].length, m.index + m[0].length + 600).split(/;|\.from\(/)[0];
    if (!/\.\s*(insert|update|upsert)\s*\(/.test(tail)) continue;
    if (m[2] !== undefined) { if (new RegExp('^' + FOOD + '$').test(m[2])) sites.push({ kind: 'client-write', line: lineOf(src, m.index) }); }
    else if (!/^\s*(this|e|ev|event)?\s*$/.test(m[3])) sites.push({ kind: 'dynamic-from', expr: m[3].trim(), line: lineOf(src, m.index) });
  }
  const restRe = new RegExp('rest/v1/' + FOOD + '\\b', 'g');
  while ((m = restRe.exec(src))) sites.push({ kind: 'rest', line: lineOf(src, m.index) });
  const restDyn = /rest\/v1\/\$\{/g;
  while ((m = restDyn.exec(src))) sites.push({ kind: 'rest-dynamic', line: lineOf(src, m.index) });
  const rpcRe = /\.rpc\(\s*(['"`])([^'"`]+)\1/g;
  while ((m = rpcRe.exec(src))) sites.push({ kind: 'rpc', name: m[2], line: lineOf(src, m.index) });
  return sites;
}

// SQL that writes a food table outside a plain one-off backfill: any write statement inside a
// function body ($$ … $$), and any trigger function attached to another table. A SECURITY DEFINER
// writer would run as the owner and pass R3's current_user check, so none may exist.
function scanSql(sql) {
  const sites = [];
  const bodyRe = /\$(\w*)\$([\s\S]*?)\$\1\$/g;
  let m;
  while ((m = bodyRe.exec(sql))) {
    const w = new RegExp('(insert\\s+into|update|delete\\s+from)\\s+(public\\.)?"?' + FOOD + '"?\\b', 'i').exec(m[2]);
    if (w) sites.push({ kind: 'sql-function-write', line: lineOf(sql, m.index), stmt: w[0] });
  }
  return sites;
}

function fnBody(src, name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' exists');
  let depth = 0;
  for (let j = src.indexOf('{', start); j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return { start, end: j + 1, text: src.slice(start, j + 1) };
  }
  throw new Error('unbalanced ' + name);
}
const insideFn = (src, name, line) => {
  const b = fnBody(src, name); return line >= lineOf(src, b.start) && line <= lineOf(src, b.end);
};

const files = walk(ROOT, []);
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const all = files.map((f) => ({ file: rel(f), src: fs.readFileSync(f, 'utf8') }));
const nutrition = fs.readFileSync(path.join(ROOT, 'nutrition.js'), 'utf8');

test('negative controls: every detector catches a planted violation', () => {
  const kinds = (s) => scanSource(s).map((x) => x.kind);
  assert.deepStrictEqual(kinds(`sb.from('food_logs').insert(row)`), ['client-write']);
  assert.deepStrictEqual(kinds(`sb.from("foods").upsert(x)`), ['client-write']);
  assert.deepStrictEqual(kinds('sb.from(`foods`)\n  .update(p)\n  .eq("id", 1)'), ['client-write']);
  assert.deepStrictEqual(kinds(`sb.from( 'food_logs' ).select('id').eq('a',1).update(p)`), ['client-write']);
  assert.deepStrictEqual(kinds(`var t = 'food_logs'; sb.from(t).insert(row)`), ['dynamic-from']);
  assert.deepStrictEqual(kinds(`fetch(url + '/rest/v1/foods?id=eq.1', { method: 'PATCH' })`), ['rest']);
  assert.deepStrictEqual(kinds('fetch(`${u}/rest/v1/${table}`, { method: "POST" })'), ['rest-dynamic']);
  assert.deepStrictEqual(kinds(`sb.rpc('log_food', { p: 1 })`), ['rpc']);
  // Reads are not writes; unrelated tables are not food tables.
  assert.deepStrictEqual(kinds(`sb.from('food_logs').select('*').eq('id', 1); sb.from('weights').insert(w)`), []);
  assert.deepStrictEqual(kinds(`Array.from(x).map(f); Buffer.from(s)`), []);
  const sql = (s) => scanSql(s).map((x) => x.kind);
  assert.deepStrictEqual(sql(`CREATE FUNCTION f() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ INSERT INTO public.food_logs (id) VALUES (gen_random_uuid()) $$;`), ['sql-function-write']);
  assert.deepStrictEqual(sql(`CREATE FUNCTION g() RETURNS trigger AS $fn$ BEGIN UPDATE "foods" SET n=1; RETURN NEW; END $fn$ LANGUAGE plpgsql;`), ['sql-function-write']);
  assert.deepStrictEqual(sql(`UPDATE public.food_logs SET source = 'manual' WHERE source IS NULL;`), [], 'a one-off backfill is not a callable writer');
});

test('the scan covers browser pages, the service worker, /api routes and scripts', () => {
  const names = all.map((x) => x.file);
  for (const must of ['nutrition.js', 'nutrition.html', 'sw.js', 'sw-runtime.js', 'api/nutrition-write.js', 'api/stripe-webhook.js', 'scripts/generate-pwa-icons.mjs']) {
    assert.ok(names.includes(must), 'scan includes ' + must);
  }
  assert.ok(names.length >= 60, 'scan covers the shipped tree (' + names.length + ' files)');
});

test('client writes to food tables exist only in nuSaveLog (legacy branch) and nuUpsertFood', () => {
  let found = 0;
  for (const { file, src } of all) {
    for (const s of scanSource(src).filter((x) => x.kind === 'client-write')) {
      found++;
      assert.strictEqual(file, 'nutrition.js', 'direct food write outside nutrition.js: ' + file + ':' + s.line);
      assert.ok(insideFn(src, 'nuSaveLog', s.line) || insideFn(src, 'nuUpsertFood', s.line),
        'direct food write outside the legacy save path: nutrition.js:' + s.line);
    }
  }
  assert.ok(found >= 3, 'the known legacy writes are still detected (' + found + ')');
});

test('every dynamic table or REST path is proven not to reach a food table', () => {
  const known = {
    'food-telemetry.js': /var TABLE = 'food_search_events';/,      // the only table it writes
  };
  for (const { file, src } of all) {
    const sites = scanSource(src);
    for (const s of sites.filter((x) => x.kind === 'dynamic-from')) {
      assert.ok(known[file] && known[file].test(src), 'unproven dynamic .from(' + s.expr + ') write: ' + file + ':' + s.line);
    }
    if (sites.some((x) => x.kind === 'rest-dynamic')) {
      // A route that builds REST paths from variables must not name a food table anywhere.
      assert.doesNotMatch(src, new RegExp('[\'"`/]' + FOOD + '[?\'"`/]'), 'dynamic REST route names a food table: ' + file);
    }
  }
});

test('the only REST access to a food table is two owner-scoped reads, and both are GETs', () => {
  const rest = all.flatMap(({ file, src }) => scanSource(src).filter((x) => x.kind === 'rest').map((s) => ({ file, src, s })));
  // The Coach read (undeployed) uses the member's own token. Its whole file has no other method.
  const reads = { 'api/_coach-data.js': 'readFoodTotals', 'api/nutrition-write.js': 'readOwnedLog' };
  assert.deepStrictEqual(rest.map((r) => r.file).sort(), Object.keys(reads));
  for (const r of rest) {
    assert.ok(insideFn(r.src, reads[r.file], r.s.line), 'REST food access is inside ' + reads[r.file]);
    assert.doesNotMatch(fnBody(r.src, reads[r.file]).text, /method\s*:/, reads[r.file] + ' uses the default GET');
  }
  assert.doesNotMatch(rest.find((r) => r.file === 'api/_coach-data.js').src, /method\s*:/);
});

test('no client .rpc call and no applied migration function writes a food table', () => {
  const rpcs = all.flatMap(({ file, src }) => scanSource(src).filter((x) => x.kind === 'rpc').map((s) => file + ':' + s.name));
  // Reviewed (owner round 4): start_workout (p6_3, pending) writes workouts, workout_exercises
  // and workout_sets only; its SQL is scanned below like an applied migration. Any other RPC
  // must be reviewed for food writes before it is added here.
  // The pending server reservation writes only member_ai_month,
  // member_ai_reservations and ai_usage. Its settlement writes only the first
  // two. Scan their SQL alongside p6_3.
  const budget = fs.readFileSync(path.join(ROOT, 'supabase', 'pending', 'member_ai_budget_and_history.sql'), 'utf8');
  assert.match(budget, /create function public\.reserve_member_ai\(/i);
  assert.match(budget, /create function public\.settle_member_ai\(/i);
  assert.deepStrictEqual(scanSql(budget), [], 'the member AI functions write no food table');
  assert.doesNotMatch(budget, /\b(?:foods|food_logs)\b/i);
  assert.deepStrictEqual(rpcs.sort(), ['api/_member-ai-reservation.js:reserve_member_ai', 'api/_member-ai-reservation.js:settle_member_ai', 'workout.html:start_workout'], 'client RPCs must be reviewed for food writes before R3: ' + rpcs.join(', '));
  const p63 = fs.readFileSync(path.join(ROOT, 'supabase', 'pending', 'phase_439h_p6_3_atomic_workout_start.sql'), 'utf8');
  assert.deepStrictEqual(scanSql(p63), [], 'public.start_workout writes no food table');
  assert.match(p63, /CREATE FUNCTION public\.start_workout\(p jsonb\)/);
  const dir = path.join(ROOT, 'supabase', 'migrations');
  const writers = fs.readdirSync(dir).filter((f) => f.endsWith('.sql'))
    .flatMap((f) => scanSql(fs.readFileSync(path.join(dir, f), 'utf8')).map((s) => f + ':' + s.line + ' ' + s.stmt));
  assert.deepStrictEqual(writers, []);
});

test('the boundary check is the first thing nuSaveLog does; nuUpsertFood is only reached from nuSaveLog', () => {
  const body = fnBody(nutrition, 'nuSaveLog').text;
  const firstStatement = body.slice(body.indexOf('{') + 1).trim().split('\n')[0];
  assert.match(firstStatement, /window\.NU_WRITE_BOUNDARY === true/);
  for (const { file, src } of all) {
    const calls = (src.match(/nuUpsertFood\(/g) || []).length - (src.includes('function nuUpsertFood(') ? 1 : 0);
    if (file !== 'nutrition.js') assert.strictEqual(calls, 0, 'nuUpsertFood called from ' + file);
  }
  const outside = nutrition.replace(body, '').replace(fnBody(nutrition, 'nuUpsertFood').text, '');
  assert.strictEqual((outside.match(/nuUpsertFood\(/g) || []).length, 0, 'nuUpsertFood called outside nuSaveLog');
});

test('the service worker never queues or replays writes', () => {
  for (const f of ['sw.js', 'sw-runtime.js', 'sw-policy.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.doesNotMatch(src, /addEventListener\(\s*['"](sync|periodicsync)['"]|BackgroundSync|backgroundFetch/, f + ' has no background replay');
  }
});

module.exports = { scanSource, scanSql };
