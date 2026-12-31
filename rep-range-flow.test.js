/* ──────────────────────────────────────────────────────────────────────────
 * Saved rep range — full save-and-read flow on BOTH screens
 * (migration supabase/migrations/20261201041040_workout_exercises_prescribed_rep_range.sql)
 *
 * The REAL page scripts of workout.html and workout-complete.html run in a
 * sandbox, with the real modules each page loads, against an in-memory
 * database that behaves like the Supabase REST API for the calls they make:
 * per-table column whitelists (an unknown column is an error, as in
 * PostgREST), nested selects, filters, ordering, and the migration's CHECK
 * constraint. Nothing reaches a network or a real database.
 *
 * Each "workout" goes through the app the way a user does: the workout screen
 * starts it (saving the target), the sets are logged and the workout is
 * finished, workout-complete renders its progression card, and the NEXT
 * workout screen launch shows its recommendation.
 *
 * Run with: node --test rep-range-flow.test.js
 * ────────────────────────────────────────────────────────────────────────── */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const RampExposure = require('./ramp-exposure.js');

const ROOT = __dirname;
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const USER = 'aaaaaaaa-0000-0000-0000-000000000001';
const BENCH = { id: 'ex-dbbench', name: 'Dumbbell Bench Press', tracking_type: 'weight_reps',
                is_bodyweight: false, is_assisted: false, equipment: 'Dumbbell', category: 'Chest',
                primary_muscle: 'Chest', movement_pattern: 'horizontal_push', is_active: true,
                default_unit: 'lb', aliases: [] };
const ROW = { id: 'ex-cablerow', name: 'Seated Cable Row', tracking_type: 'weight_reps',
              is_bodyweight: false, is_assisted: false, equipment: 'Cable', category: 'Back',
              primary_muscle: 'Back', movement_pattern: 'horizontal_pull', is_active: true,
              default_unit: 'lb', aliases: [] };

/* ── In-memory database (REST-API-shaped) ────────────────────────────────── */

const BASE_COLS = {
  workouts: ['id', 'user_id', 'name', 'date', 'notes', 'duration_minutes', 'completed', 'created_at',
             'updated_at', 'program_slug', 'session_key', 'mode', 'template_id'],
  workout_exercises: ['id', 'workout_id', 'exercise_name', 'order_index', 'notes', 'created_at',
                      'exercise_id', 'user_exercise_id'],
  workout_sets: ['id', 'workout_exercise_id', 'set_number', 'weight_lbs', 'reps', 'completed', 'notes',
                 'created_at', 'is_warmup'],
};
const RELATIONS = {
  workouts: { workout_exercises: { table: 'workout_exercises', many: true, fk: 'workout_id' } },
  workout_exercises: {
    workout_sets: { table: 'workout_sets', many: true, fk: 'workout_exercise_id' },
    workouts: { table: 'workouts', many: false, local: 'workout_id' },
  },
};

function splitTop(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

class FakeDB {
  constructor(opts) {
    // true = this migration applied; false = old schema; 'range-only' = the
    // range columns exist but target_sets does not (an explicit target_sets error).
    this.migrated = opts && (opts.migrated === false || opts.migrated === 'range-only') ? opts.migrated : true;
    this.tables = { workouts: [], workout_exercises: [], workout_sets: [], workout_templates: [],
                    exercises: [BENCH, ROW], user_exercises: [] };
    // The proposed workouts.prescription column (supabase/pending, not applied): absent unless asked for.
    this.prescriptionColumn = !!(opts && opts.prescriptionColumn);
    // The proposed public.start_workout RPC (p6_3, pending): absent unless asked for, like the live server.
    this.startRpc = !!(opts && opts.startRpc);
    // The proposed public.workout_session RPC (workout_session_inactivity, pending): absent unless asked for.
    this.sessionRpc = !!(opts && opts.sessionRpc);
    this.offline = false;                          // every request fails without an answer
    this.rpcLosses = 0;                            // committed, then the response is lost this many times
    this.seq = 0;
    this.clock = Date.UTC(2026, 9, 1, 12);          // save time, advanced per write
    this.errors = [];
    this.calls = [];                               // every request: { table, op, sel, keys }
    this.faults = [];                              // injected: { table, op, error, times }
  }
  fail(table, op, error, times) { this.faults.push({ table, op, error, times: times || 1 }); }
  writes(table) { return this.calls.filter((c) => c.table === table && c.op === 'insert'); }
  cols(table) {
    const c = BASE_COLS[table];
    if (!c) return null;                           // other tables: not validated
    if (table === 'workouts') return c.concat(this.prescriptionColumn ? ['prescription'] : [], this.sessionRpc ? ['parked_at', 'last_activity_at', 'active_seconds', 'session_rev'] : []);
    if (table !== 'workout_exercises' || this.migrated === false) return c;
    return this.migrated === 'range-only' ? c.concat(['reps_low', 'reps_high']) : c.concat(['reps_low', 'reps_high', 'target_sets']);
  }
  now() { this.clock += 60000; return new Date(this.clock).toISOString(); }
  id() { return 'row-' + (++this.seq); }
  // ON DELETE CASCADE, workout → exercises → sets.
  cascade() {
    const t = this.tables, has = (list, id) => list.some((r) => r.id === id);
    t.workout_exercises = t.workout_exercises.filter((e) => has(t.workouts, e.workout_id));
    t.workout_sets = t.workout_sets.filter((s) => has(t.workout_exercises, s.workout_exercise_id));
  }
  unknownCol(table, keys) {
    const c = this.cols(table);
    return c ? keys.find((k) => !c.includes(k)) : undefined;
  }
  checkRow(table, row, prev) {
    // p6_1 (pending): workouts.prescription has the database shape and is never changed after INSERT.
    if (table === 'workouts' && this.prescriptionColumn) {
      if (prev && JSON.stringify(prev.prescription) !== JSON.stringify(row.prescription)) {
        return { code: '23514', message: 'workouts.prescription is written once, at Start, and never changed' };
      }
      if (row.prescription != null && !RampExposure.validSnapshot(row.prescription)) {
        return { code: '23514', message: 'violates check constraint "workouts_prescription_shape"' };
      }
      return null;
    }
    if (table !== 'workout_exercises' || !this.migrated) return null;
    const lo = row.reps_low, hi = row.reps_high;
    const ok = (lo == null && hi == null) ||
      (lo != null && hi != null && Number.isInteger(lo) && Number.isInteger(hi) && lo >= 1 && hi >= lo);
    if (!ok) return { code: '23514', message: 'violates check constraint "workout_exercises_rep_range_chk"' };
    const ts = row.target_sets;
    if (ts != null && !(Number.isInteger(ts) && ts >= 1)) return { code: '23514', message: 'violates check constraint "workout_exercises_target_sets_chk"' };
    return null;
  }
  // p6_3 emulation: the whole Start in one transaction (rolls back on any failure), idempotent
  // by start_key AND the request digest (same key, different request = key_conflict), and
  // refused while another unfinished workout exists. Mirrors the SQL draft's validation:
  // exact keys, bounded integers, lower-case uuids, sets numbered 1..n, and a prescription
  // whose items match the exercises one to one.
  startWorkout(p) {
    const res = this.startWorkoutTx(p);
    // The answer (any answer) is lost on the way back this many times; what committed stays.
    if (this.rpcLosses > 0 && res.data) { this.rpcLosses--; return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } }; }
    return res;
  }
  startWorkoutTx(p) {
    const bad = () => ({ data: null, error: { code: '22023', message: 'start_workout: malformed request' } });
    const keys = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o).sort().join(',') : null);
    const UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const str = (v, n) => typeof v === 'string' && v.length >= 1 && v.length <= n;
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    if (keys(p) !== 'exercises,start_key,workout' || !UUIDRE.test(p.start_key)) return bad();
    const w0 = p.workout, ex = p.exercises;
    const allowed = ['date', 'mode', 'name', 'prescription', 'program_slug', 'session_key', 'template_id'];
    if (!keys(w0) || Object.keys(w0).some((k) => !allowed.includes(k))) return bad();
    if (!str(w0.name, 200) || !str(w0.program_slug, 64) || !str(w0.session_key, 64) || !str(w0.mode, 64)) return bad();
    if (typeof w0.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(w0.date)) return bad();
    if (w0.template_id != null && !UUIDRE.test(w0.template_id)) return bad();
    const pres = w0.prescription;
    if (!pres || !RampExposure.validSnapshot(pres)) return bad();
    if (!Array.isArray(ex) || ex.length < 1 || ex.length > 40 || ex.length !== pres.items.length) return bad();
    for (let i = 0; i < ex.length; i++) {
      const x = ex[i], it = pres.items[i];
      const k = keys(x); if (!k) return bad();
      const okKeys = ['exercise_id', 'exercise_name', 'reps_high', 'reps_low', 'sets', 'target_sets', 'user_exercise_id'];
      if (Object.keys(x).some((kk) => !okKeys.includes(kk))) return bad();
      if (!str(x.exercise_name, 200)) return bad();
      if (x.exercise_id != null && !UUIDRE.test(x.exercise_id)) return bad();
      if (x.user_exercise_id != null && !UUIDRE.test(x.user_exercise_id)) return bad();
      if (x.exercise_id != null && x.user_exercise_id != null) return bad();
      if ((x.reps_low == null) !== (x.reps_high == null)) return bad();
      if (x.reps_low != null && !(int(x.reps_low, 1, 3600) && int(x.reps_high, 1, 3600) && x.reps_low <= x.reps_high)) return bad();
      if (!int(x.target_sets, 1, 20) || x.target_sets !== it.sets) return bad();
      if ((it.exercise_id == null ? null : it.exercise_id) !== (x.exercise_id == null ? null : x.exercise_id)) return bad();
      if (typeof it.name === 'string' && it.name !== x.exercise_name) return bad();
      if (!Array.isArray(x.sets) || x.sets.length < 1 || x.sets.length > 20) return bad();
      for (let j = 0; j < x.sets.length; j++) {
        const st = x.sets[j];
        if (keys(st) !== 'set_number,weight_lbs' || st.set_number !== j + 1) return bad();
        if (st.weight_lbs != null && !(typeof st.weight_lbs === 'number' && st.weight_lbs >= 0 && st.weight_lbs <= 2000)) return bad();
      }
    }
    const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
      : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
      : JSON.stringify(v));
    const digest = canon({ workout: p.workout, exercises: p.exercises });
    const found = this.tables.workouts.find((w) => w.user_id === USER && w.start_key === p.start_key);
    if (found && found.start_digest !== digest) return { data: { status: 'key_conflict', workout_id: found.id }, error: null };
    if (found) return { data: { status: 'existing', workout_id: found.id, completed: !!found.completed }, error: null };
    const open = this.tables.workouts.filter((w) => w.user_id === USER && !w.completed).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
    if (open) return { data: { status: 'active_exists', workout_id: open.id }, error: null };
    const saved = JSON.stringify(this.tables);
    const rollback = (error) => { this.tables = JSON.parse(saved); this.errors.push(error); return { data: null, error }; };
    const fault = (table) => {
      const f = this.faults.find((x) => x.table === table && x.op === 'insert' && x.times > 0);
      if (!f) return null; f.times--; return f.error;
    };
    let e = fault('workouts'); if (e) return rollback(e);
    const w = Object.assign({ id: this.id(), created_at: this.now(), user_id: USER, completed: false, start_key: p.start_key,
      start_digest: digest }, p.workout);
    const chk = this.checkRow('workouts', w); if (chk) return rollback(chk);
    this.tables.workouts.push(w);
    const out = [];
    for (let i = 0; i < p.exercises.length; i++) {
      const x = p.exercises[i];
      e = fault('workout_exercises'); if (e) return rollback(e);
      const we = { id: this.id(), created_at: this.now(), workout_id: w.id, exercise_name: x.exercise_name, order_index: i,
        exercise_id: x.exercise_id || null, user_exercise_id: x.user_exercise_id || null,
        reps_low: x.reps_low == null ? null : x.reps_low, reps_high: x.reps_high == null ? null : x.reps_high,
        target_sets: x.target_sets == null ? null : x.target_sets };
      const c2 = this.checkRow('workout_exercises', we); if (c2) return rollback(c2);
      this.tables.workout_exercises.push(we);
      const setIds = [];
      for (let j = 0; j < x.sets.length; j++) {
        const st = x.sets[j];
        e = fault('workout_sets'); if (e) return rollback(e);
        const sd = { id: this.id(), created_at: this.now(), workout_exercise_id: we.id, set_number: j + 1,
          weight_lbs: st.weight_lbs == null ? null : st.weight_lbs, reps: null, completed: false, is_warmup: false };
        this.tables.workout_sets.push(sd); setIds.push(sd.id);
      }
      out.push({ id: we.id, set_ids: setIds });
    }
    return { data: { status: 'created', workout_id: w.id, exercises: out, sets: out.reduce((n, x) => n + x.set_ids.length, 0) }, error: null };
  }
  // workout_session emulation: the outcomes only. The SQL itself is proven by benchmarks/test-workout-session.sh.
  // Tests set `idleHours` on a workout row (null = legacy, untracked).
  bump(exerciseId) {
    const e = this.tables.workout_exercises.find((x) => x.id === exerciseId);
    const w = e && this.tables.workouts.find((x) => x.id === e.workout_id);
    if (w && !w.completed) w.session_rev = (w.session_rev || 0) + 1;
  }
  sessionCall(a) {
    const mine = this.tables.workouts.filter((w) => w.user_id === USER && !w.completed);
    const answer = (status, extra) => ({ data: Object.assign({ status }, extra), error: null });
    const count = (w) => this.tables.workout_sets.filter((s) => this.tables.workout_exercises.some((e) => e.id === s.workout_exercise_id && e.workout_id === w.id));
    if (a.p_action === 'settle') {
      const parked = mine.filter((w) => !w.parked_at && w.idleHours >= 12);
      parked.forEach((w) => { w.parked_at = this.now(); w.session_rev = (w.session_rev || 0) + 1; });
      const w = mine.filter((x) => !x.parked_at).sort((x, y) => (x.created_at < y.created_at ? 1 : -1))[0];
      return answer('ok', { parked: parked.map((x) => ({ id: x.id, name: x.name, sets_done: 0 })),
        active: w ? { id: w.id, name: w.name, rev: w.session_rev || 0, tracked: w.idleHours !== null, offer: w.idleHours === null || w.idleHours >= 3,
          idle_seconds: (w.idleHours || 0) * 3600, active_seconds: w.idleHours === null ? null : 1800, program_slug: w.program_slug || null,
          session_key: w.session_key || null, template_id: w.template_id || null,
          sets_done: count(w).filter((s) => s.completed).length, sets_total: count(w).length } : null });
    }
    const w = this.tables.workouts.find((x) => x.id === a.p_workout);
    if (!w) return answer('not_found');
    if (w.completed) return answer('finished');
    if (a.p_action === 'resume') {
      if (w.parked_at && mine.some((x) => !x.parked_at)) return answer('active_exists');
      w.parked_at = null; w.idleHours = 0; w.session_rev = (w.session_rev || 0) + 1; return answer('resumed');
    }
    if ((w.session_rev || 0) !== a.p_rev) return answer('changed');
    if (a.p_action === 'discard') { this.tables.workouts = this.tables.workouts.filter((x) => x !== w); this.cascade(); return answer('discarded'); }
    w.parked_at = this.now(); w.session_rev = (w.session_rev || 0) + 1; return answer('saved');
  }
  project(table, row, sel) {
    const items = splitTop(sel || '*');
    const out = {};
    for (let item of items) {
      if (item === '*') { Object.assign(out, row); continue; }
      const m = /^([a-z_]+)(?:!inner)?\((.*)\)$/s.exec(item);
      if (m) {
        const rel = (RELATIONS[table] || {})[m[1]];
        if (!rel) return { error: { code: 'PGRST200', message: 'no relation ' + m[1] } };
        if (rel.many) {
          const kids = this.tables[rel.table].filter((k) => k[rel.fk] === row.id);
          const proj = [];
          for (const k of kids) { const p = this.project(rel.table, k, m[2]); if (p.error) return p; proj.push(p.row); }
          out[m[1]] = proj;
        } else {
          const parent = this.tables[rel.table].find((k) => k.id === row[rel.local]);
          const p = parent ? this.project(rel.table, parent, m[2]) : { row: null };
          if (p.error) return p;
          out[m[1]] = p.row;
        }
        continue;
      }
      const c = this.cols(table);
      if (c && !c.includes(item)) return { error: { code: '42703', message: 'column ' + table + '.' + item + ' does not exist' } };
      out[item] = row[item] === undefined ? null : row[item];
    }
    return { row: out };
  }
}

function makeClient(db) {
  function builder(table) {
    const st = { table, op: 'select', sel: '*', filters: [], orders: [], limit: null, single: null,
                 payload: null, returning: false };
    const b = {
      select(sel) { if (st.op === 'select') st.sel = sel || '*'; else { st.returning = true; st.sel = sel || '*'; } return b; },
      insert(p) { st.op = 'insert'; st.payload = p; return b; },
      upsert(p) { st.op = 'insert'; st.payload = p; return b; },
      update(p) { st.op = 'update'; st.payload = p; return b; },
      delete() { st.op = 'delete'; return b; },
      eq(c, v) { if (!c.includes('.')) st.filters.push((r) => r[c] === v); return b; },
      neq(c, v) { st.filters.push((r) => r[c] !== v); return b; },
      in(c, arr) { st.filters.push((r) => arr.includes(r[c])); return b; },
      is(c, v) { st.isCols = (st.isCols || []).concat(c); st.filters.push((r) => (r[c] == null) === (v == null)); return b; },
      not(c, op, v) { if (op === 'is' && v === null) st.filters.push((r) => r[c] != null); return b; },
      gte(c, v) { st.filters.push((r) => r[c] >= v); return b; },
      lte(c, v) { st.filters.push((r) => r[c] <= v); return b; },
      gt(c, v) { st.filters.push((r) => r[c] > v); return b; },
      lt(c, v) { st.filters.push((r) => r[c] < v); return b; },
      ilike() { return b; },
      or() { return b; },
      order(c, o) { st.orders.push([c, !(o && o.ascending === false)]); return b; },
      limit(n) { st.limit = n; return b; },
      range() { return b; },
      maybeSingle() { st.single = 'maybe'; return b; },
      single() { st.single = 'one'; return b; },
      then(res, rej) { try { res(run()); } catch (e) { rej(e); } },
    };
    function finish(rows) {
      if (st.single) {
        if (rows.length > 1 && st.single) return { data: null, error: { message: 'multiple rows' } };
        if (!rows.length) return st.single === 'one' ? { data: null, error: { message: 'no rows' } } : { data: null, error: null };
        return { data: rows[0], error: null };
      }
      return { data: rows, error: null };
    }
    function projectAll(rows) {
      const out = [];
      for (const r of rows) { const p = db.project(table, r, st.sel); if (p.error) return p; out.push(p.row); }
      return { rows: out };
    }
    function run() {
      if (db.offline) return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } };
      db.calls.push({ table, op: st.op, sel: st.sel,
                      keys: st.payload ? Object.keys(Array.isArray(st.payload) ? st.payload[0] : st.payload) : [] });
      const fault = db.faults.find((f) => f.table === table && f.op === st.op && f.times > 0);
      if (fault) { fault.times--; return { data: null, error: fault.error }; }   // rejected: nothing written
      const noCol = db.unknownCol(table, st.isCols || []);
      if (noCol) return { data: null, error: { code: '42703', message: 'column ' + table + '.' + noCol + ' does not exist' } };
      const t = db.tables[table] || (db.tables[table] = []);
      if (st.op === 'insert') {
        const list = Array.isArray(st.payload) ? st.payload : [st.payload];
        const made = [];
        for (const p of list) {
          const bad = db.unknownCol(table, Object.keys(p));
          if (bad) { const e = { code: 'PGRST204', message: "Could not find the '" + bad + "' column of '" + table + "'" }; db.errors.push(e); return { data: null, error: e }; }
          const row = Object.assign({ id: db.id(), created_at: db.now() }, p);
          if (table === 'workouts' && row.completed === undefined) row.completed = false;
          if (table === 'workouts' && db.startRpc && !row.completed &&
              t.some((o) => o.user_id === row.user_id && !o.completed && o.start_key)) {
            const e = { code: '55000', message: 'an unfinished workout started atomically exists: resume it instead' };
            db.errors.push(e); return { data: null, error: e };
          }
          if (table === 'workouts' && db.startRpc && (p.start_key !== undefined || p.start_digest !== undefined)) {
            const e = { code: '42501', message: 'workouts.start_key is set only by public.start_workout' };
            db.errors.push(e); return { data: null, error: e };
          }
          if (table === 'workout_sets' && row.is_warmup === undefined) row.is_warmup = false;
          if (table === 'workout_exercises' && db.migrated) {
            if (row.reps_low === undefined) row.reps_low = null;
            if (row.reps_high === undefined) row.reps_high = null;
            if (db.migrated === true && row.target_sets === undefined) row.target_sets = null;
          }
          const chk = db.checkRow(table, row);
          if (chk) { db.errors.push(chk); return { data: null, error: chk }; }
          // The primary key, as in the database.
          if (BASE_COLS[table] && t.concat(made).some((o) => o.id === row.id)) {
            return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "' + table + '_pkey"' } };
          }
          made.push(row);
        }
        made.forEach((r) => t.push(r));
        if (!st.returning) return { data: null, error: null };
        const p = projectAll(made); if (p.error) return { data: null, error: p.error };
        return finish(p.rows);
      }
      let rows = t.filter((r) => st.filters.every((f) => f(r)));
      if (st.op === 'update') {
        const bad = db.unknownCol(table, Object.keys(st.payload));
        if (bad) return { data: null, error: { code: 'PGRST204', message: 'no column ' + bad } };
        for (const r of rows) {
          const next = Object.assign({}, r, st.payload);
          const chk = db.checkRow(table, next, r);
          if (chk) return { data: null, error: chk };
        }
        // workout_session_finish: a parked workout is never completed without a resume.
        if (table === 'workouts' && st.payload.completed && rows.some((r) => r.parked_at)) {
          return { data: null, error: { code: '55000', message: 'workout_session: this workout was saved as incomplete; resume it before finishing' } };
        }
        rows.forEach((r) => Object.assign(r, st.payload));
        if (table === 'workout_sets') rows.forEach((r) => db.bump(r.workout_exercise_id));
        if (!st.returning) return { data: null, error: null };
        const p = projectAll(rows); if (p.error) return { data: null, error: p.error };
        return finish(p.rows);
      }
      if (st.op === 'delete') {
        db.tables[table] = t.filter((r) => !rows.includes(r));
        db.cascade();
        return { data: null, error: null };
      }
      for (let i = st.orders.length - 1; i >= 0; i--) {
        const [c, asc] = st.orders[i];
        rows = rows.slice().sort((a, b) => (a[c] === b[c] ? 0 : (a[c] > b[c] ? 1 : -1) * (asc ? 1 : -1)));
      }
      if (st.limit != null) rows = rows.slice(0, st.limit);
      const p = projectAll(rows);
      if (p.error) { db.errors.push(p.error); return { data: null, error: p.error }; }
      return finish(p.rows);
    }
    return b;
  }
  return {
    from: builder,
    rpc: async (name, args) => {
      db.calls.push({ table: 'rpc:' + name, op: 'rpc', keys: Object.keys(args || {}), p: args && args.p });
      if (db.offline) return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } };
      if (name === 'workout_session' && db.sessionRpc) return db.sessionCall(args);
      if (name === 'start_workout' && db.startRpc) return db.startWorkout(args && args.p);
      return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + name + '(p) in the schema cache' } };
    },
    auth: { getSession: async () => ({ data: { session: { user: { id: USER } } } }),
            getUser: async () => ({ data: { user: { id: USER } } }) },
  };
}

/* ── A permissive browser stand-in ───────────────────────────────────────── */

function stub(store) {
  store = store || {};
  const target = function () {};
  return new Proxy(target, {
    get(t, k) {
      if (k in store) return store[k];
      if (k === Symbol.toPrimitive) return () => '';
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      if (k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
      if (k === 'checked' || k === 'disabled') return false;
      if (k === 'querySelectorAll' || k === 'getElementsByClassName' || k === 'getElementsByTagName') return () => [];
      if (k === 'getAttribute' || k === 'closest' || k === 'querySelector') return () => null;
      if (k === 'contains') return () => false;
      return stub();
    },
    set(t, k, v) { store[k] = v; return true; },
    apply() { return stub(); },
  });
}

function makePage(htmlFile, db) {
  const html = read(htmlFile);
  const elements = {};
  const toasts = [];
  const document = stub({
    getElementById: (id) => elements[id] || (elements[id] = stub({ id: id, style: stub(), classList: stub() })),
    createElement: () => stub({ style: stub(), classList: stub() }),
    addEventListener() {}, removeEventListener() {},
    body: stub(), documentElement: stub(), head: stub(),
    querySelectorAll: () => [], querySelector: () => null,
  });
  const store = new Map();
  const ctx = {
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    document, navigator: { userAgent: 'node', onLine: true, serviceWorker: undefined },
    location: { search: '', href: 'https://musclemotivation.fit/' + htmlFile, pathname: '/' + htmlFile, replace() {}, assign() {} },
    history: { replaceState() {}, pushState() {} },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout: (fn) => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    CustomEvent: function () {}, URLSearchParams, URL, Intl, fetch: async () => { throw new Error('offline'); },
    MMSheet: { open() {}, close() {}, isOpen() { return false; } },   // deferred UI module
    lucide: { createIcons() {} }, supabase: { createClient: () => makeClient(db) },
    supabaseClient: makeClient(db),
    crypto: require('node:crypto').webcrypto,
    __toasts: toasts, __elements: elements,
  };
  vm.createContext(ctx);
  vm.runInContext('var window = this; var self = this; var globalThis_ = this;', ctx);
  // The page's own local modules, in page order (supabase.js builds a real client: skipped).
  const srcs = [...html.matchAll(/<script src="([a-z0-9-]+\.js)"><\/script>/g)].map((m) => m[1])
    .filter((f) => f !== 'supabase.js');
  for (const f of srcs) vm.runInContext(read(f), ctx, { filename: f });
  // The page script itself: the last inline <script> block.
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  vm.runInContext(blocks[blocks.length - 1], ctx, { filename: htmlFile });
  ctx.showToast = (m) => toasts.push(m);
  return ctx;
}

const unesc = (s) => String(s).replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/* ── The app, driven like a user ─────────────────────────────────────────── */

function makeApp(opts) {
  opts = opts || {};
  const db = new FakeDB(opts);
  const W = makePage('workout.html', db);          // the workout screen
  const C = makePage('workout-complete.html', db); // the workout-complete screen
  let today = '2026-10-01';
  let program = null;                              // { slug, key, exercises }
  vm.runInContext('currentUser = { id: "' + USER + '" };', W);
  W.exerciseLibrary = [BENCH, ROW];
  W.checkActiveWorkout = async () => {};
  W.showActiveView = () => {}; W.showStartView = () => {}; W.renderExercises = () => {};
  W.loadProgressionSteps = async () => [];
  W.whLocalDate = () => today;
  W.authorizeProgramSession = async () => ({ allowed: true, session: { session_name: 'Push A', exercises: program.exercises } });
  W.programGuidanceEligible = () => false;
  W.loadProgramSession = async () => ({ exercises: program ? program.exercises : [] });
  vm.runInContext('user = { id: "' + USER + '" };', C);
  C.programSessionExercises = async () => (program ? program.exercises.map((e) => Object.assign({}, e)) : []);
  C.loadProgressionSteps = async () => [];

  const app = {
    db, W, C,
    on(day) { today = day; return app; },
    useProgram(exercises) { program = { slug: 'muscle_gain', key: 'push_a', exercises }; return app; },
    addTemplate(name, exercises) {
      const row = { id: db.id(), user_id: USER, name, exercises, is_platform: false, times_used: 0, created_at: db.now() };
      db.tables.workout_templates.push(row);
      return row.id;
    },
    // A legacy row written before the migration: exactly the old columns.
    legacyWorkout(day, weight, reps) {
      const w = { id: db.id(), user_id: USER, name: 'Legacy', date: day, completed: true, created_at: db.now(), mode: 'optional' };
      db.tables.workouts.push(w);
      const we = { id: db.id(), workout_id: w.id, exercise_name: BENCH.name, order_index: 0, exercise_id: BENCH.id,
                   user_exercise_id: null, created_at: db.now(), reps_low: null, reps_high: null };
      db.tables.workout_exercises.push(we);
      reps.forEach((r, i) => db.tables.workout_sets.push({ id: db.id(), workout_exercise_id: we.id, set_number: i + 1,
        weight_lbs: weight, reps: r, completed: true, is_warmup: false, created_at: db.now() }));
      return w.id;
    },
    // Start → (the workout screen's recommendation at launch) → log → finish → workout-complete.
    async train(start, weight, reps) {
      vm.runInContext('currentWorkout = null; exercises = [];', W);
      if (start.template) await W.startTemplateSession(start.template);
      else if (start.program) await W.startProgramSession(program.slug, program.key, 'progression');
      else if (start.manual) {
        const w = { id: db.id(), user_id: USER, name: 'Manual', date: today, completed: false, created_at: db.now(), mode: 'optional' };
        db.tables.workouts.push(w);
        vm.runInContext('currentWorkout = ' + JSON.stringify(w) + '; exercises = []; pickerMode = "workout";', W);
        await W.selectExercise(BENCH.name, BENCH.id);
      }
      const workout = vm.runInContext('currentWorkout', W);
      assert.ok(workout && workout.id, 'workout started');
      const exs = vm.runInContext('exercises', W);
      assert.equal(exs.length, 1, 'exercise row created (' + JSON.stringify(db.errors) + ')');
      const launchRec = W.recForExercise(exs[0]);
      const goalRow = unesc(W.buildRecBlock(exs[0], 0));
      const wex = db.tables.workout_exercises.find((r) => r.workout_id === workout.id);
      // The user logs the sets (the screen pre-created them) and finishes.
      let sets = db.tables.workout_sets.filter((s) => s.workout_exercise_id === wex.id);
      while (sets.length < reps.length) {
        const s = { id: db.id(), workout_exercise_id: wex.id, set_number: sets.length + 1, weight_lbs: null, reps: null, completed: false, is_warmup: false, created_at: db.now() };
        db.tables.workout_sets.push(s); sets.push(s);
      }
      sets.forEach((s, i) => {
        if (i < reps.length) Object.assign(s, { weight_lbs: weight, reps: reps[i], completed: true });
        else Object.assign(s, { reps: null, completed: false });
      });
      db.tables.workouts.find((r) => r.id === workout.id).completed = true;
      // workout-complete renders its progression card from the database.
      const d = await C.loadAll(workout.id);
      C.render(d);
      const card = unesc(C.__elements.progressionCard ? C.__elements.progressionCard.innerHTML : '');
      return { workoutId: workout.id, wex, launchRec, goalRow, card };
    },
    // What the NEXT launch of the workout screen recommends (read path only).
    async nextRec(rx) {
      const ex = { id: 'probe', name: BENCH.name, exercise_id: BENCH.id, customId: null, sets: [],
                   reps_low: rx ? rx[0] : undefined, reps_high: rx ? rx[1] : undefined, target_sets: 3 };
      await W.loadExerciseHistory(ex);
      return W.recForExercise(ex);
    },
  };
  return app;
}

const hasPlateau = (txt) => /Plateau:/.test(txt);
const hasLighter = (txt) => /lighter session/.test(txt);
const weekly = (n) => new Date(Date.UTC(2026, 10, 1) + n * 7 * 86400000).toISOString().slice(0, 10);

/* ── 1. Legacy workout, then four new comparable workouts ────────────────── */

test('legacy workout (no range) + 4 new 8–12 workouts: legacy never counts; plateau at the 4th', async () => {
  const app = makeApp();
  app.legacyWorkout('2026-10-25', 50, [9, 9, 9]);           // pre-migration row
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  const runs = [];
  for (let i = 0; i < 4; i++) runs.push(await app.on(weekly(i)).train({ template: tpl }, 50, [9, 9, 9]));

  // Saved on every new row; the legacy row stays empty.
  runs.forEach((r) => assert.deepEqual([r.wex.reps_low, r.wex.reps_high], [8, 12]));
  const legacy = app.db.tables.workout_exercises[0];
  assert.deepEqual([legacy.reps_low, legacy.reps_high], [null, null]);

  // After the 3rd new workout: legacy + 3 new = 4 flat workouts over 21 days,
  // but the legacy one can't be proven comparable → no plateau on either screen.
  assert.equal(hasPlateau(runs[2].card), false, 'workout-complete after #3');
  assert.equal(runs[3].launchRec.plateau, false, 'workout screen at launch of #4');
  // After the 4th: four saved workouts over 21 days → plateau on both screens.
  assert.equal(hasPlateau(runs[3].card), true, 'workout-complete after #4');
  assert.match(runs[3].card, /your last 3 workouts \(over 21 days\) haven't beaten your best of 27 total reps/);
  const next = await app.nextRec([8, 12]);
  assert.equal(next.plateau, true, 'next workout screen');
  assert.equal(next.deloadSuggested, false);
  assert.ok(runs[3].card.includes(next.coachNote), 'both screens show the same note');
});

/* ── 2. 8–12 → 6–8 at the same weight and set count ─────────────────────── */

test('prescription 8–12 → 6–8 at the same weight and sets: saved rows reset the baseline', async () => {
  const app = makeApp();
  const rx = (lo, hi) => [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: lo, reps_high: hi, sets: 3 }];
  app.useProgram(rx(8, 12));
  const r = [];
  for (let i = 0; i < 4; i++) r.push(await app.on(weekly(i)).train({ program: true }, 50, [7, 7, 7]));
  assert.equal(hasPlateau(r[3].card), true, 'plateau under 8–12');

  app.useProgram(rx(6, 8));                               // the Program changes the range
  const after = [];
  for (let i = 4; i < 8; i++) after.push(await app.on(weekly(i)).train({ program: true }, 50, [7, 7, 7]));

  assert.deepEqual(r.map((x) => [x.wex.reps_low, x.wex.reps_high]), [[8, 12], [8, 12], [8, 12], [8, 12]]);
  assert.deepEqual(after.map((x) => [x.wex.reps_low, x.wex.reps_high]), [[6, 8], [6, 8], [6, 8], [6, 8]]);
  // Same weight, same 3 sets, same reps — but a new range is a new baseline.
  assert.equal(after[0].launchRec.plateau, false, 'launch of first 6–8 workout');
  assert.match(after[0].goalRow, /6–8 reps/, 'the Goal row shows the new range');
  assert.equal(hasPlateau(after[0].card), false, 'complete after 1st 6–8');
  assert.equal(hasPlateau(after[2].card), false, 'complete after 3rd 6–8');
  assert.equal(after[3].launchRec.plateau, false, 'launch of 4th 6–8 (only 3 comparable before it)');
  // Four 6–8 workouts over 21 days: the new range can plateau on its own.
  assert.equal(hasPlateau(after[3].card), true, 'complete after 4th 6–8');
  assert.equal((await app.nextRec([6, 8])).plateau, true, 'next workout screen');
  // Resume reads the SAVED range, not a re-derived one.
  await app.W.loadExercisesForWorkout(after[3].workoutId);
  const resumed = vm.runInContext('exercises', app.W)[0];
  assert.deepEqual([resumed.reps_low, resumed.reps_high, resumed.rangeSaved], [6, 8, true]);
});

/* ── 3. Manually added exercise ───────────────────────────────────────── */

test('manually added exercise saves the 8–12 its Goal row displayed and can plateau', async () => {
  const app = makeApp();
  const runs = [];
  for (let i = 0; i < 4; i++) runs.push(await app.on(weekly(i)).train({ manual: true }, 50, [9, 9, 9]));
  assert.match(runs[0].goalRow, /Goal[\s\S]*8–12 reps/, 'the workout displayed 8–12');
  runs.forEach((r) => assert.deepEqual([r.wex.reps_low, r.wex.reps_high], [8, 12]));
  assert.equal(hasPlateau(runs[3].card), true);
  assert.equal((await app.nextRec()).plateau, true);
});

test('no Goal row displayed (progression engine unavailable) → nothing saved, no verdict from it', async () => {
  const app = makeApp();
  const P = app.W.Progression;
  app.W.Progression = undefined;                           // the page could not load progression.js
  const r = await app.on(weekly(0)).train({ manual: true }, 50, [9, 9, 9]);
  app.W.Progression = P;
  assert.equal(r.goalRow.includes('Goal'), false, 'no Goal row was shown');
  assert.deepEqual([r.wex.reps_low, r.wex.reps_high], [null, null]);
});

/* ── 4. Newer workouts with missing targets can't be skipped ───────────── */

async function fourSavedFlat() {
  const app = makeApp();
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  for (let i = 0; i < 4; i++) await app.on(weekly(i)).train({ template: tpl }, 50, [9, 9, 9]);
  assert.equal((await app.nextRec([8, 12])).plateau, true, 'four saved flat workouts → plateau');
  return { app, tpl };
}

// Newer workouts whose target is unknown — logged with sets, nothing saved.
// Each one alone must end the comparison, on both screens.
for (const [label, weight, reps] of [
  ['incomplete (2 of 3 sets — normally skipped)', 50, [9, 9]],
  ['blank weights (normally filtered by the load policy)', null, [9, 9, 9]],
  ['complete and comparable-looking', 50, [9, 9, 9]],
]) {
  test('a newer unsaved-target workout, ' + label + ', blocks a plateau from older records', async () => {
    const { app, tpl } = await fourSavedFlat();
    app.legacyWorkout(weekly(4), weight, reps);
    assert.equal((await app.nextRec([8, 12])).plateau, false, 'workout screen');
    // The next saved workout: neither its launch nor workout-complete may flag.
    const r = await app.on(weekly(5)).train({ template: tpl }, 50, [9, 9, 9]);
    assert.equal(r.launchRec.plateau, false, 'launch');
    assert.equal(hasPlateau(r.card), false, 'workout-complete');
  });
}

test('engine: detectPlateau checks the target before the incomplete skip', () => {
  const P = require('./progression.js');
  const S = (reps, day, rx) => Object.assign({ trainedOn: day,
    sets: reps.map((r) => ({ weight: 50, reps: r, completed: true })) }, rx ? { repsLow: 8, repsHigh: 12 } : {});
  const flat = [S([9, 9, 9], '2026-11-22', 1), S([9, 9, 9], '2026-11-15', 1),
                S([9, 9, 9], '2026-11-08', 1), S([9, 9, 9], '2026-11-01', 1)];
  const opts = { repsLow: 8, repsHigh: 12, targetSets: 3 };
  assert.equal(P.detectPlateau(flat, opts).plateau, true);
  assert.equal(P.detectPlateau([S([9, 9], '2026-11-25', 0)].concat(flat), opts).plateau, false, 'unsaved + incomplete');
  // Saved range but no saved set count: a 2-set workout could be a shorter
  // prescription, so it ends the run (never skipped to reach older history).
  assert.equal(P.detectPlateau([S([9, 9], '2026-11-25', 1)].concat(flat), opts).plateau, false, 'unknown set target ends the run');
  // With the set count it was prescribed saved, an unfinished 3-set workout is skipped…
  const unfinished = Object.assign(S([9, 9], '2026-11-25', 1), { targetSets: 3 });
  assert.equal(P.detectPlateau([unfinished].concat(flat), opts).plateau, true, 'unfinished at the same prescription is skipped');
  // …and a completed 2-set prescription resets the baseline.
  const shorter = Object.assign(S([9, 9], '2026-11-25', 1), { targetSets: 2 });
  assert.equal(P.detectPlateau([shorter].concat(flat), opts).plateau, false, 'completed shorter prescription resets');
});

test('engine: missing target is cut before the incomplete skip and the load filter', () => {
  const P = require('./progression.js');
  const S = (w, reps, day, rx) => Object.assign({ trainedOn: day, savedAt: day + 'T12:00:00Z',
    sets: reps.map((r) => ({ weight: w, reps: r, completed: true })) }, rx === null ? {} : { repsLow: 8, repsHigh: 12 });
  const flat = [S(50, [9, 9, 9], '2026-11-22'), S(50, [9, 9, 9], '2026-11-15'),
                S(50, [9, 9, 9], '2026-11-08'), S(50, [9, 9, 9], '2026-11-01')];
  const base = { exerciseName: BENCH.name, repsLow: 8, repsHigh: 12, targetSets: 3, unit: 'reps', load: 'required' };
  assert.equal(P.analyze(Object.assign({}, base, { history: flat, plateauHistory: flat })).plateau, true);
  for (const newer of [S(50, [9, 9], '2026-11-25', null), S(null, [9, 9, 9], '2026-11-25', null),
                       S(50, [9, 9, 9], '2026-11-25', null)]) {
    const h = [newer].concat(flat);
    assert.equal(P.analyze(Object.assign({}, base, { history: h, plateauHistory: h })).plateau, false);
  }
  assert.deepEqual(P.cutAtMissingTarget([flat[0], S(50, [9], '2026-11-12', null), flat[2]]), [flat[0]]);
});

/* ── 5. Old schema: the app tolerates the transition ─────────────────── */

const COLUMN_MISSING_INSERT = (col) => ({ code: 'PGRST204', details: null, hint: null,
  message: "Could not find the '" + col + "' column of 'workout_exercises' in the schema cache" });
const rowsFor = (db, workoutId) => db.tables.workout_exercises.filter((r) => r.workout_id === workoutId);

test('old schema: template start creates each exercise row once, then skips the columns', async () => {
  const app = makeApp({ migrated: false });
  const tpl = app.addTemplate('Push/Pull', [
    { name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 },
    { name: ROW.name, exercise_id: ROW.id, reps_low: 10, reps_high: 15, sets: 3 }]);
  vm.runInContext('currentWorkout = null; exercises = [];', app.W);
  await app.on(weekly(0)).W.startTemplateSession(tpl);
  const w = vm.runInContext('currentWorkout', app.W);
  assert.equal(vm.runInContext('exercises', app.W).length, 2, 'both exercises on screen');
  assert.equal(rowsFor(app.db, w.id).length, 2, 'exactly one row per exercise');
  const ins = app.db.writes('workout_exercises');
  assert.equal(ins.length, 3, 'one rejected attempt, then one insert per exercise');
  assert.ok(ins[0].keys.includes('reps_low'));
  assert.ok(!ins[1].keys.includes('reps_low') && !ins[2].keys.includes('reps_low'));
  assert.deepEqual(app.db.errors.map((e) => e.code), ['PGRST204'], 'the only error was the column rejection');
  assert.equal(app.W.__toasts.length, 0, 'no error shown to the user');
});

test('old schema: Program start and a manual add each create their row once', async () => {
  const app = makeApp({ migrated: false });
  app.useProgram([{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  const p = await app.on(weekly(0)).train({ program: true }, 50, [9, 9, 9]);
  assert.equal(rowsFor(app.db, p.workoutId).length, 1);
  const app2 = makeApp({ migrated: false });
  const m = await app2.on(weekly(0)).train({ manual: true }, 50, [9, 9, 9]);
  assert.equal(rowsFor(app2.db, m.workoutId).length, 1);
  assert.equal(app2.db.writes('workout_exercises').length, 2, 'rejected once, inserted once');
  assert.equal(app2.W.__toasts.length, 0);
});

test('old schema: resume and workout-complete load normally', async () => {
  const app = makeApp({ migrated: false });
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  const r = await app.on(weekly(0)).train({ template: tpl }, 50, [9, 9, 9]);
  // Resume on a fresh page (its own session flag): the old-column read is used.
  const fresh = makeApp({ migrated: false });
  fresh.db.tables = app.db.tables;
  const row = app.db.tables.workouts.find((x) => x.id === r.workoutId);
  vm.runInContext('currentWorkout = ' + JSON.stringify(row) + ';', fresh.W);
  await fresh.W.loadExercisesForWorkout(r.workoutId);
  const resumeReads = fresh.db.calls.filter((c) => c.table === 'workout_exercises' && c.op === 'select');
  assert.ok(/reps_low/.test(resumeReads[0].sel) && !/reps_low/.test(resumeReads[1].sel),
    'tried the new columns once, then the old read');
  const ex = vm.runInContext('exercises', fresh.W);
  assert.equal(ex.length, 1);
  assert.equal(ex[0].sets.length, 3, 'sets restored');
  assert.equal(ex[0].rangeSaved, false);
  // workout-complete rendered a normal progression card.
  assert.match(r.card, /prog-note/);
  assert.match(r.card, /Add 1 rep before increasing weight/);
});

test('old schema: four flat workouts over 3 weeks → normal advice on both screens', async () => {
  const app = makeApp({ migrated: false });
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  let last;
  for (let i = 0; i < 4; i++) last = await app.on(weekly(i)).train({ template: tpl }, 50, [9, 9, 9]);
  assert.equal(hasPlateau(last.card), false, 'workout-complete');
  const next = await app.nextRec([8, 12]);
  assert.equal(next.plateau, false, 'workout screen');
  assert.equal(next.deloadSuggested, false);
  assert.equal(next.coachNote, 'Add 1 rep before increasing weight — aim for 10 on every set.');
  assert.equal(rowsFor(app.db, last.workoutId).length, 1);
});

/* ── 6. Every other error keeps its existing handling ─────────────────── */

const OTHER_ERRORS = {
  permission: { code: '42501', message: 'new row violates row-level security policy for table "workout_exercises"' },
  network: { code: '', message: 'TypeError: Failed to fetch', details: '', hint: '' },
  constraint: { code: '23514', message: 'new row for relation "workout_exercises" violates check constraint "workout_exercises_rep_range_chk"' },
  'another missing column (PGRST204)': COLUMN_MISSING_INSERT('user_exercise_id'),
  'another missing column (42703)': { code: '42703', message: 'column workout_exercises.exercise_id does not exist' },
};

for (const [label, error] of Object.entries(OTHER_ERRORS)) {
  test('insert error not retried: ' + label, async () => {
    const app = makeApp();
    app.db.fail('workout_exercises', 'insert', error);
    const w = { id: app.db.id(), user_id: USER, name: 'Manual', date: weekly(0), completed: false, created_at: app.db.now(), mode: 'optional' };
    app.db.tables.workouts.push(w);
    vm.runInContext('currentWorkout = ' + JSON.stringify(w) + '; exercises = []; pickerMode = "workout";', app.W);
    await app.W.selectExercise(BENCH.name, BENCH.id);
    assert.equal(app.db.writes('workout_exercises').length, 1, 'exactly one attempt');
    assert.equal(rowsFor(app.db, w.id).length, 0, 'no row');
    assert.deepEqual([...app.W.__toasts], ['Error adding exercise.'], 'the existing error handling');
    assert.equal(vm.runInContext('repRangeColumns', app.W), true, 'still using the new columns');
  });
}

test('read error not retried: a permission error on history keeps the existing empty state', async () => {
  const app = makeApp();
  app.db.fail('workout_exercises', 'select', OTHER_ERRORS.permission, 99);
  const ex = { id: 'p', name: BENCH.name, exercise_id: BENCH.id, customId: null, sets: [] };
  await app.W.loadExerciseHistory(ex);
  const sel = app.db.calls.filter((c) => c.table === 'workout_exercises' && c.op === 'select');
  assert.equal(sel.length, 2, 'id pass + name pass, each tried once');
  assert.ok(sel.every((c) => /reps_low/.test(c.sel)), 'never fell back to the old columns');
  assert.equal(ex.history.length, 0);
});

test('workout-complete: a permission error on a read is not retried with the old columns', async () => {
  const app = makeApp();
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  const r = await app.on(weekly(0)).train({ template: tpl }, 50, [9, 9, 9]);
  app.db.calls.length = 0;
  app.db.fail('workout_exercises', 'select', OTHER_ERRORS.permission, 99);
  const exs = [{ name: BENCH.name, exercise_id: BENCH.id, customId: null, sets: [] }];
  await app.C.loadHistory(exs, 'other-workout');
  const sel = app.db.calls.filter((c) => c.table === 'workout_exercises' && c.op === 'select');
  assert.equal(sel.length, 2, 'name pass + id pass, each tried once');
  assert.ok(sel.every((c) => /reps_low/.test(c.sel)));
  assert.equal(exs[0].history.length, 0, 'the existing empty-history state');
  app.db.fail('workouts', 'select', OTHER_ERRORS.network, 1);
  app.db.calls.length = 0;
  assert.equal(await app.C.loadAll(r.workoutId), null, 'the existing not-found path');
  assert.equal(app.db.calls.filter((c) => c.table === 'workouts').length, 1);
});

test('the classifier matches only the two rep-range columns', () => {
  for (const ctx of [makePage('workout.html', new FakeDB()), makePage('workout-complete.html', new FakeDB())]) {
    const f = ctx.repRangeColumnMissing;
    assert.equal(f(COLUMN_MISSING_INSERT('reps_low')), true);
    assert.equal(f(COLUMN_MISSING_INSERT('reps_high')), true);
    assert.equal(f(COLUMN_MISSING_INSERT('target_sets')), true);
    assert.equal(f({ code: '42703', message: 'column workout_exercises_1.target_sets does not exist' }), true);
    assert.equal(f(COLUMN_MISSING_INSERT('target_sets_v2')), false);
    assert.equal(f({ code: '42703', message: 'column workout_exercises.reps_high does not exist' }), true);
    assert.equal(f({ code: '42703', message: 'column workouts_1.reps_low does not exist' }), true);
    assert.equal(f(COLUMN_MISSING_INSERT('reps_lower')), false);
    assert.equal(f({ code: '23514', message: 'violates check constraint on reps_low' }), false);
    Object.values(OTHER_ERRORS).forEach((e) => assert.equal(f(e), false, e.message));
    assert.equal(f(null), false);
  }
});

/* ── 7. New schema: same lighter-session verdict on both screens ───────── */

test('new schema: repeated below-target decline → the same optional lighter session on both screens', async () => {
  const app = makeApp();
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  const plan = [[9, 9, 9], [9, 9, 8], [8, 7, 7], [7, 6, 8]];
  let last;
  for (let i = 0; i < plan.length; i++) last = await app.on(weekly(i)).train({ template: tpl }, 50, plan[i]);
  assert.deepEqual([last.wex.reps_low, last.wex.reps_high], [8, 12], 'the displayed range was saved');
  assert.match(last.card, /Optional: do a lighter session on this exercise — about 45 lb — then rebuild\./);
  const next = await app.nextRec([8, 12]);
  assert.equal(next.deloadSuggested, true);
  assert.equal(next.deloadReason, 'decline');
  assert.equal(next.deloadWeight, 45);
  assert.equal(next.recommendedWeight, 50, 'never applied automatically');
  assert.ok(last.card.includes(next.coachNote), 'both screens show the same note');
  assert.equal(app.db.writes('workout_exercises').length, 4, 'one insert per workout, no retries');
});

/* ── 8. Review regressions through both screens (PR #148) ────────────── */

const MG = require('./benchmarks/muscle-gain-duration-fixtures.js');
const PUSH = { exercises: Array.isArray(MG.SESSIONS.push) ? MG.SESSIONS.push : MG.SESSIONS.push.exercises };
const PUSH_BENCH = PUSH.exercises.find((e) => e.name === 'Bench Press');
const PUSH_BENCH_ROW = Object.assign({}, BENCH, { id: PUSH_BENCH.exercise_id, name: 'Bench Press', equipment: 'Barbell' });

// The note workout-complete printed for one exercise.
function noteFor(card, name) {
  const items = card.split('<div class="prog-item">');
  const it = items.find((x) => x.includes('>' + name + '<'));
  return it ? it.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
}

// Launch the real Muscle Gain Push session at `length` (null = usual 60) the
// way Train does (?length=…), log Bench Press, finish, render workout-complete.
async function trainPush(app, day, length, weight, reps) {
  app.on(day);
  app.W.location.search = length ? '?length=' + length : '';
  vm.runInContext('currentWorkout = null; exercises = []; usualWorkoutMinutes = 60;', app.W);
  await app.W.startProgramSession('muscle_gain', 'push', 'progression');
  const workout = vm.runInContext('currentWorkout', app.W);
  const ex = vm.runInContext('exercises', app.W).find((e) => e.name === 'Bench Press');
  const launchRec = app.W.recForExercise(ex);
  const wex = app.db.tables.workout_exercises.find((r) => r.workout_id === workout.id && r.exercise_name === 'Bench Press');
  const sets = app.db.tables.workout_sets.filter((x) => x.workout_exercise_id === wex.id);
  sets.forEach((x, i) => Object.assign(x, i < reps.length
    ? { weight_lbs: weight, reps: reps[i], completed: true } : { reps: null, completed: false }));
  app.db.tables.workouts.find((r) => r.id === workout.id).completed = true;
  const d = await app.C.loadAll(workout.id);
  app.C.render(d);
  const card = unesc(app.C.__elements.progressionCard.innerHTML);
  return { workoutId: workout.id, ex, wex, sets: sets.length, launchRec, card, note: noteFor(card, 'Bench Press') };
}

function pushApp() {
  const app = makeApp();
  app.db.tables.exercises.push(PUSH_BENCH_ROW);
  app.W.exerciseLibrary = [BENCH, ROW, PUSH_BENCH_ROW];
  app.W.authorizeProgramSession = async () => ({ allowed: true,
    session: { session_name: 'Push', exercises: PUSH.exercises.map((e) => Object.assign({}, e)), lengthPlan: MG.PLANS.push } });
  app.useProgram(PUSH.exercises.map((e) => Object.assign({}, e)));   // what workout-complete re-derives
  return app;
}

test('real length override: 60 → 60 → 60 → 30 → 60 flat Bench Press never shows Plateau on either screen', async () => {
  const app = pushApp();
  const runs = [];
  for (const [i, len] of [[0, null], [1, null], [2, null], [3, 30], [4, null]]) {
    const n = len === 30 ? 3 : 4;
    runs.push(await trainPush(app, weekly(i), len, 135, Array(n).fill(6)));
  }
  // The override really changed the prescription: 4 sets at 60, 3 at 30, same 5–10 range.
  assert.deepEqual(runs.map((r) => r.sets), [4, 4, 4, 3, 4]);
  runs.forEach((r) => assert.deepEqual([r.wex.reps_low, r.wex.reps_high], [5, 10]));
  // Five flat workouts over 4 weeks, but the completed 30-min prescription
  // resets the comparison: no Plateau at the last launch or on its completion.
  assert.equal(runs[4].launchRec.plateau, false, 'workout screen at launch of #5');
  assert.doesNotMatch(runs[4].note, /Plateau|lighter/, 'workout-complete after #5');
  assert.equal((await app.nextRec([5, 10])).plateau, false, 'next workout screen');
  // The 30-min workout itself never reads as a plateau either.
  assert.doesNotMatch(runs[3].note, /Plateau|lighter/);
});

test('real length override: four flat 60-min Bench Press workouts still reach Plateau on both screens', async () => {
  const app = pushApp();
  let last;
  for (let i = 0; i < 4; i++) last = await trainPush(app, weekly(i), null, 135, [6, 6, 6, 6]);
  assert.match(last.note, /Plateau: your last 3 workouts \(over 21 days\)/);
  const probe = { id: 'p', name: 'Bench Press', exercise_id: PUSH_BENCH.exercise_id, customId: null, sets: [],
                  reps_low: 5, reps_high: 10, target_sets: 4 };
  await app.W.loadExerciseHistory(probe);
  const next = app.W.recForExercise(probe);
  assert.equal(next.plateau, true);
  assert.ok(last.note.includes(next.coachNote));
});

test('50 lb decline + 100 lb workout trained earlier, saved later: no 90 lb suggestion on either screen', async () => {
  const app = makeApp();
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  const plan = [[9, 9, 9], [9, 9, 8], [8, 7, 7], [7, 6, 8]];
  let last;
  for (let i = 0; i < plan.length; i++) last = await app.on(weekly(i)).train({ template: tpl }, 50, plan[i]);
  assert.match(last.card, /about 45 lb/, 'the qualifying decline at 50 lb');
  // Logged last, dated before all of them.
  const back = await app.on('2026-10-25').train({ template: tpl }, 100, [9, 9, 9]);
  assert.doesNotMatch(back.card, /lighter|Plateau|about 90 lb/, 'workout-complete for the backdated workout');
  const next = await app.nextRec([8, 12]);
  assert.equal(next.recommendedWeight, 50, 'the workout screen reads the newest-trained workout');
  assert.equal(next.deloadWeight, 45);
  assert.ok(next.deloadWeight < 50 || next.deloadWeight === null);
});

/* ── 9. Saved prescribed set count (target_sets) ──────────────────────── */

test('30-min Push: all 3 prescribed sets completed → normal advice on the completion screen', async () => {
  const app = pushApp();
  const r = await trainPush(app, weekly(0), 30, 135, [6, 6, 6]);
  assert.equal(r.sets, 3, 'the 30-min override prescribed 3 sets');
  assert.equal(r.wex.target_sets, 3, 'saved after the length override');
  assert.doesNotMatch(r.note, /Complete all target sets/, 'not judged against the template\'s 4 sets');
  assert.match(r.note, /Add 1 rep before increasing weight/);
  const full = await trainPush(app, weekly(1), null, 135, [6, 6, 6, 6]);
  assert.equal(full.wex.target_sets, 4, 'the 60-min session saves 4');
});

test('3 of 4 prescribed sets logged → skipped without resetting the baseline (both screens)', async () => {
  const app = pushApp();
  const runs = [];
  for (let i = 0; i < 3; i++) runs.push(await trainPush(app, weekly(i), null, 135, [6, 6, 6, 6]));
  const stopped = await trainPush(app, weekly(3), null, 135, [6, 6, 6]);   // stopped after 3 of 4
  assert.equal(stopped.wex.target_sets, 4);
  assert.match(stopped.note, /Complete all target sets/, 'its own completion screen: the normal incomplete advice');
  assert.doesNotMatch(stopped.note, /Plateau/);
  const fifth = await trainPush(app, weekly(4), null, 135, [6, 6, 6, 6]);
  // Comparable: weeks 0, 1, 2, 4 (the unfinished week 3 skipped) — 28 days.
  assert.match(fifth.note, /Plateau: your last 3 workouts \(over 28 days\)/, 'workout-complete');
  const probe = { id: 'p', name: 'Bench Press', exercise_id: PUSH_BENCH.exercise_id, customId: null, sets: [],
                  reps_low: 5, reps_high: 10, target_sets: 4 };
  await app.W.loadExerciseHistory(probe);
  const next = app.W.recForExercise(probe);
  assert.equal(next.plateau, true, 'next workout screen');
  assert.ok(fifth.note.includes(next.coachNote), 'same note on both screens');
});

test('resume reads the saved set count (30-min workout resumes with 3 sets, not the template\'s 4)', async () => {
  const app = pushApp();
  app.on(weekly(0)); app.W.location.search = '?length=30';
  vm.runInContext('currentWorkout = null; exercises = []; usualWorkoutMinutes = 60;', app.W);
  await app.W.startProgramSession('muscle_gain', 'push', 'progression');
  const w = vm.runInContext('currentWorkout', app.W);
  // A fresh page (other device: no stored length) resumes it.
  const fresh = pushApp();
  fresh.db.tables = app.db.tables;
  vm.runInContext('currentWorkout = ' + JSON.stringify(w) + ';', fresh.W);
  await fresh.W.loadExercisesForWorkout(w.id);
  await fresh.W.applyTemplateRanges('muscle_gain', 'push');
  const bench = vm.runInContext('exercises', fresh.W).find((e) => e.name === 'Bench Press');
  assert.equal(bench.target_sets, 3);
  assert.equal(bench.setsSaved, true);
});

test('hand-added exercise: no prescribed set count → target_sets stays null', async () => {
  const app = makeApp();
  const r = await app.on(weekly(0)).train({ manual: true }, 50, [9, 9, 9]);
  assert.equal(r.wex.target_sets, null);
  assert.deepEqual([r.wex.reps_low, r.wex.reps_high], [8, 12]);
});

test('older rows with no saved count keep the cautious rule (a short one ends the run)', async () => {
  const app = makeApp();
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  for (let i = 0; i < 3; i++) await app.on(weekly(i)).train({ template: tpl }, 50, [9, 9, 9]);
  // A 2-set row with a saved range but no saved count (written before target_sets existed).
  const id = app.legacyWorkout(weekly(3), 50, [9, 9]);
  const we = app.db.tables.workout_exercises.find((r) => r.workout_id === id);
  Object.assign(we, { reps_low: 8, reps_high: 12, target_sets: null });
  const r = await app.on(weekly(4)).train({ template: tpl }, 50, [9, 9, 9]);
  assert.doesNotMatch(r.card, /Plateau/, 'workout-complete');
  assert.equal((await app.nextRec([8, 12])).plateau, false, 'workout screen');
});

test('explicit missing target_sets (range columns present) → one retry, one row, no toast', async () => {
  const app = makeApp({ migrated: 'range-only' });
  const tpl = app.addTemplate('Push', [{ name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }]);
  const r = await app.on(weekly(0)).train({ template: tpl }, 50, [9, 9, 9]);
  assert.equal(rowsFor(app.db, r.workoutId).length, 1);
  const ins = app.db.writes('workout_exercises');
  assert.equal(ins.length, 2);
  assert.ok(ins[0].keys.includes('target_sets'));
  assert.deepEqual(ins[1].keys.filter((k) => /reps_|target_sets/.test(k)), [], 'retried without the new columns');
  assert.ok(app.db.errors.some((e) => e.code === 'PGRST204' && /target_sets/.test(e.message)));
  assert.equal(app.W.__toasts.length, 0);
  assert.match(r.card, /prog-note/, 'workout-complete loads (its read fell back too)');
});

test('old schema: a 30-min Program start still creates each row once', async () => {
  const app = pushApp();
  app.db.migrated = false;
  const r = await trainPush(app, weekly(0), 30, 135, [6, 6, 6]);
  const onScreen = vm.runInContext('exercises', app.W).length;
  assert.ok(onScreen >= 4, 'the 30-min session built its exercises');
  assert.equal(rowsFor(app.db, r.workoutId).length, onScreen, 'exactly one row per exercise');
  const ins = app.db.writes('workout_exercises');
  assert.equal(ins.length, onScreen + 1, 'one rejected attempt, then one insert per exercise');
  const names = rowsFor(app.db, r.workoutId).map((x) => x.exercise_name);
  assert.equal(new Set(names).size, names.length, 'no duplicate exercise rows');
  assert.equal(app.W.__toasts.length, 0);
  assert.match(r.note, /Bench Press/);
});

test('saved set counts always satisfy the target_sets CHECK', () => {
  const W = makePage('workout.html', new FakeDB());
  for (const [sets, want] of [[3, 3], [4, 4], [undefined, null], [null, null], [0, null], [-1, null], [2.5, null], ['3', 3], ['', null]]) {
    assert.equal(W.savedTargetColumns(8, 12, sets).target_sets, want, JSON.stringify(sets));
  }
});

test('saved values always satisfy the migration CHECK', () => {
  const P = require('./progression.js');
  for (const [lo, hi] of [[8, 12], [6, 8], [undefined, undefined], [12, 8], [8.5, 12], [0, 5], ['8', '12'], [20, 600]]) {
    const c = P.targetColumns(lo, hi);
    const ok = (c.reps_low === null && c.reps_high === null) ||
      (Number.isInteger(c.reps_low) && Number.isInteger(c.reps_high) && c.reps_low >= 1 && c.reps_high >= c.reps_low);
    assert.ok(ok, JSON.stringify([lo, hi, c]));
  }
});

// Adaptive Muscle Gain uses the same persisted targets and page harness as every other Program.
// Only the entitled Routine join and the ramp-progress read are simulated here.
// The flag-on prescribed Start needs p6_1 and p6_3 deployed (it fails closed without them), so
// every flag-on Start test runs against a database that has both.
const directWrites = (db) => db.calls.filter((c) => ['workouts', 'workout_exercises', 'workout_sets'].includes(c.table) && c.op === 'insert').length;
const rpcCalls = (db) => db.calls.filter((c) => c.table === 'rpc:start_workout').length;
const deployed = (o) => new FakeDB(Object.assign({ prescriptionColumn: true, startRpc: true }, o));
const DAYS_OF = require('./benchmarks/gym-length-versions.js').DAYS.muscle_gain;
function pilotPage(db, opts = {}) {
  const W = makePage('workout.html', db);
  const a = require('./benchmarks/build-muscle-gain-home-phase5.js').rows(opts.revision)[opts.row || 0];
  const home = { id: a.variantId, program_routine_id: a.programRoutineId, setup: 'home',
    routine_id: a.routineId, slot_spec: a.slotSpec, length_plan: { ...a.lengthPlan, overToleranceSec: 0 },
    workout_templates: { id: a.routineId, visibility: 'published', is_platform: true, exercises: a.exercises, name: a.name } };
  const gym = { programRoutineId: a.programRoutineId, session_name: 'Gym A', exercises: a.exercises, lengthPlan: a.lengthPlan };
  W.currentUser = { id: USER };
  W.crypto = { randomUUID: () => require('node:crypto').randomUUID() };   // as in any secure-context browser
  W.sessionProfile = { id: USER, training_days: 3, training_experience: 'beginner', equipment: ['dumbbells'],
    active_program: 'muscle_gain', workout_minutes: 60, ...opts.profile };
  W.ADAPTIVE_EQUIPMENT_GATE = !opts.off;
  W.showActiveView = W.showStartView = () => {};
  W.loadProgressionSteps = async () => [];
  W.loadProgramSession = async () => gym;
  W.pcLoadCatalog = async () => [{}];
  W.pcBySlug = () => ({});
  W.loadPurchaseRowsOnce = async () => [];
  W.resolveProgramAccess = () => ({ allowed: !opts.denied });
  W.location.search = opts.search || '?length=60';
  W.variantReads = 0;
  const client = W.supabaseClient;
  W.supabaseClient = { rpc: (name, args) => client.rpc(name, args), from(table) {
    if (table === 'program_routine_variants') {
      W.variantReads++;
      const query = { select() { return this; }, eq(k, v) { this[k] = v; return this; },
        then(resolve) {
          const matches = this.program_routine_id === a.programRoutineId && this.setup === 'home';
          resolve({ data: matches ? (opts.rows || [home]) : [] });
        } };
      return query;
    }
    const req = client.from(table);
    const select = req.select;
    // Beginner ramp progress: the saved Program workouts read by qualifyingExposure.
    // `count: null` simulates a read failure (unknown progress blocks the home plan).
    if (table === 'workouts') req.select = function(cols, config) {
      if (/workout_exercises\(/.test(cols)) {
        W.exposureReads = (W.exposureReads || 0) + 1;
        const q = { eq() { return this; }, order() { return this; }, limit() { return this; },
          then(resolve) {
            resolve(opts.count === null ? { data: null, error: { message: 'offline' } }
              : opts.noColumn ? { data: null, error: { code: '42703', message: 'column workouts.prescription does not exist' } }
              : { data: opts.exposure || [] });
          } };
        return q;
      }
      return select.call(req, cols);
    };
    return req;
  } };
  W.homeFixture = home;
  return W;
}

test('adaptive preview and Start agree, a second device and flag rollback keep saved targets', async () => {
  const db = deployed();
  const W = pilotPage(db);
  const sheet = await W.prepareSessionSetup('muscle_gain', 'full_a', 'progression', false);
  assert.equal(sheet.setups.map((s) => s.id).join(), 'gym,home');
  assert.equal(sheet.resolve(60, null, null).name, W.homeFixture.workout_templates.name, 'opens on the usual setup');
  assert.equal(sheet.resolve(60, 'gym', null).name, 'Gym A');
  assert.equal(sheet.resolve(60, 'home', ['resistance_bands']).status, 'blocked', 'an unsupported kit is refused, not guessed');
  const shown = sheet.resolve(45, 'home', null);
  const preview = W.SessionSetup.listHtml(shown.result.exercises);
  assert.equal(db.tables.workouts.length, 0, 'the sheet reads only');
  const out = await sheet.onStart({ min: 45, setup: 'home', equipment: null, signature: W.SessionSetup.signature(shown.result.exercises) });
  assert.equal(out.ok, true);
  assert.equal(W.variantReads, 2);
  assert.equal(db.tables.workouts[0].template_id, W.homeFixture.routine_id);
  assert.equal(db.tables.workouts[0].session_key, 'full_a');
  assert.ok(db.tables.workout_exercises.length);
  for (const e of db.tables.workout_exercises) {
    assert.ok(preview.includes(W.esc(e.exercise_name) + '</span><span class="ss-rx">' + e.target_sets + ' × ' + e.reps_low + '–' + e.reps_high));
    assert.equal(db.tables.workout_sets.filter(s => s.workout_exercise_id === e.id).length, e.target_sets);
  }
  const targets = page => JSON.stringify(page.exercises.map(e => [e.exercise_id, e.reps_low, e.reps_high, e.target_sets]));
  for (const opts of [{ profile: { equipment: ['full_gym'], training_days: 6 } }, { denied: true }, { rows: [] }, { off: true }]) {
    const fresh = pilotPage(db, { ...opts, search: '?setup=gym' });
    fresh.localStorage.setItem('wkt_setup_' + db.tables.workouts[0].id, 'gym');
    await fresh.checkActiveWorkout();
    assert.equal(targets(fresh), targets(W));
    if (!opts.off) {
      assert.equal(fresh.currentWorkout.today_setup, 'home');
      assert.equal(fresh.currentWorkout.adaptive_entitled, !opts.denied && !opts.rows);
      assert.equal(fresh.gateAllowsId(BENCH.id), false);
    } else assert.equal(fresh.variantReads, 0);
  }
  assert.equal(db.tables.workouts.length, 1);
});

test('adaptive Start rejects inaccessible, malformed and ineligible home sessions before writes', async () => {
  for (const opts of [{ rows: [] }, { denied: true }, { count: null }, { profile: { id: 'other' } },
    { profile: { equipment: ['resistance_bands'] } }, { profile: { training_experience: 'advanced' } },
    { search: '?setup=other' }, { private: true }, { bad: true }, { wrong: true }]) {
    const db = new FakeDB(), W = pilotPage(db, opts);
    if (opts.private) W.homeFixture.workout_templates.visibility = 'private';
    if (opts.bad) W.homeFixture.workout_templates.exercises = [];
    if (opts.wrong) W.homeFixture.routine_id = 'different';
    await W.startProgramSession('muscle_gain', 'full_a', 'progression');
    assert.equal(db.writes('workouts').length, 0, JSON.stringify(opts));
    assert.ok(W.__toasts.length);
    if (opts.denied || opts.profile?.id) assert.equal(W.variantReads, 0);
  }
});

test('gym choice, legacy sessions and gate-off launch keep the baseline insert', async () => {
  for (const opts of [{ search: '?setup=gym' }, { key: 'push' }, { off: true, search: '?setup=home' }]) {
    const db = deployed(), W = pilotPage(db, opts);
    await W.startProgramSession('muscle_gain', opts.key || 'full_a', 'progression');
    assert.equal(db.tables.workouts.length, 1, JSON.stringify(opts));
    assert.equal(db.tables.workouts[0].template_id, undefined);
    assert.equal(rpcCalls(db), opts.off ? 0 : 1, 'flag-on: the one atomic call; flags off: never');
    if (opts.off || opts.key) assert.equal(W.variantReads, 0);
  }
});

test('pilot uses authored experience and frequency overrides and blocks an uncertain resume check', async () => {
  const db = new FakeDB(), W = pilotPage(db);
  const v = W.homeFixture;
  const input = await W.pilotInputs('muscle_gain', 'full_a', { programRoutineId: v.program_routine_id });
  const base = W.resolvePilot(input, 'home', 60);
  const routine = structuredClone(v.workout_templates.exercises);
  routine[0].name = 'Authored squat';
  delete routine[0].beginner_option;
  const plan = { ...v.length_plan, sessionPlans: [{ trainingDays: 3, lengthMin: 60, plan: { skipped: ['example'] } }] };
  v.length_plan.experiencePlans = { beginner: { trainingDays: 3, routine, plan } };
  assert.equal(W.resolvePilot(input, 'home', 60).result.exercises[0].name, 'Authored squat');
  assert.notEqual(base.result.exercises[0].name, 'Authored squat');
  assert.equal(W.ProgramVariants.sessionPlan(plan, { trainingDays: 3, lengthMin: 60 }).skipped[0], 'example');
  assert.equal(W.ProgramVariants.sessionPlan(plan, { trainingDays: 2, lengthMin: 60 }), plan);
  db.fail('workouts', 'select', { message: 'offline' });
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(db.writes('workouts').length, 0);
});

// Phase 6 WP4 (owner-approved 2026-12-17): optional sessions meet the same
// checks as scheduled ones; an extra outside the weekly plan is labelled the
// standard session; a session that cannot be built fails safely and names only
// lengths that pass the same checks.
// Both the plans stored today (revision 4) and the corrected ones waiting for approval (revision 5).
for (const revision of [4, 5]) test(`Home/Gym, offline only, plans revision ${revision}: every home workout, kit, length and level fits or explains itself, and starts as shown`, async () => {
  const rows = require('./benchmarks/build-muscle-gain-home-phase5.js').rows(revision);
  const kits = require('./benchmarks/muscle-gain-home-matrix.js').combos();
  const seen = { ready: 0, blocked: 0, started: 0, walks: 0 };
  assert.equal(rows.length, 13);
  for (let row = 0; row < rows.length; row++) for (const level of ['beginner', 'intermediate']) {
    const key = rows[row].key, days = Object.entries(DAYS_OF).find(([, k]) => k.includes(key))[0];
    const db = deployed(), W = pilotPage(db, { row, key, revision, profile: { training_experience: level, training_days: Number(days) } });
    const sheet = await W.prepareSessionSetup('muscle_gain', key, 'progression', false);
    assert.equal(sheet.setups.map((s) => s.id).join(), 'gym,home', key);
    for (const kit of kits) for (const min of [30, 45, 60, 90]) {
      const r = sheet.resolve(min, 'home', kit), at = `${key} ${level} ${kit} @${min}`;
      if (r.status === 'blocked') { seen.blocked++; assert.ok(r.message, at); continue; }
      seen.ready++;
      assert.equal(r.setup, 'home', at);
      assert.ok(r.result.fits && W.WorkoutDuration.estimate(r.result.exercises, min, 'detailed') <= min * 60, at);
      // One Start for each workout and length; the kit changes only which version it is.
      if (kit !== kits[kits.length - 1]) continue;
      for (const t of ['workouts', 'workout_exercises', 'workout_sets']) db.tables[t] = [];
      vm.runInContext('currentWorkout = null; exercises = [];', W);
      const out = await sheet.onStart({ min, setup: 'home', equipment: kit, signature: W.SessionSetup.signature(r.result.exercises) });
      assert.equal(out.ok, true, at + ' ' + out.message);
      assert.equal(JSON.stringify(db.tables.workout_exercises.map((e) => [e.exercise_name, e.target_sets, e.reps_low, e.reps_high])),
        JSON.stringify(r.result.exercises.map((e) => [e.name, e.sets, e.reps_low, e.reps_high])), at);
      seen.started++;
      // The optional walk is stored in seconds (600-900): it starts like any other workout.
      if (r.result.exercises.some((e) => e.reps_high > 100)) seen.walks++;
    }
    // Nothing at home today: refused with the way out, and putting the equipment back recovers.
    const none = sheet.resolve(60, 'home', []);
    assert.equal(none.status, 'blocked', key);
    assert.match(none.message, /equipment|dumbbell/i, key);
    assert.equal(sheet.resolve(60, 'home', kits[kits.length - 1]).status, 'ready', key);
    assert.equal(sheet.resolve(60, 'gym', null).setup, 'gym', key);
  }
  assert.ok(seen.started === 104 && seen.walks === 8 && seen.ready > 1000 && !seen.blocked, JSON.stringify(seen));
  if (process.env.SHOW) console.log(JSON.stringify(seen));
});

test('an optional session outside the weekly plan is the standard session, validated and labelled', async () => {
  const db = deployed();
  const W = pilotPage(db, { profile: { training_days: 4 }, search: '?length=60' });   // 4 days: upper/lower; full_a is an extra
  const input = await W.pilotInputs('muscle_gain', 'full_a', { programRoutineId: W.homeFixture.program_routine_id });
  assert.deepEqual([...input.scheduleKeys], ['upper_a', 'lower_a', 'upper_b', 'lower_b']);
  const choice = W.resolvePilot(input, 'home', 60);
  assert.equal(choice.status, 'variant');
  assert.equal(choice.fit, 'standard');
  await W.startProgramSession('muscle_gain', 'full_a', 'optional');
  assert.equal(db.tables.workouts.length, 1);
  assert.equal(db.tables.workouts[0].mode, 'optional');
  assert.ok(W.__toasts.some((t) => /^Standard session/.test(t)), W.__toasts.join(' | '));
  // Start saves exactly what the resolver built.
  assert.equal(JSON.stringify(db.tables.workout_exercises.map((e) => [e.exercise_id, e.target_sets])),
    JSON.stringify(choice.result.exercises.map((e) => [e.exercise_id, e.sets])));
  // The scheduled case is personalized and shows no standard label.
  const S = pilotPage(new FakeDB());
  const sIn = await S.pilotInputs('muscle_gain', 'full_a', { programRoutineId: S.homeFixture.program_routine_id });
  assert.equal(S.resolvePilot(sIn, 'home', 60).fit, 'personalized');
});

test('a home session that cannot fit fails safely and offers only lengths that pass', async () => {
  const db = new FakeDB();
  const W = pilotPage(db, { profile: { training_experience: 'intermediate' }, search: '?length=30' });
  // Make every row essential with a long rest so 30 minutes cannot hold it.
  const t = W.homeFixture.workout_templates;
  t.exercises = t.exercises.map((e) => ({ ...e, sets: 4, rest_sec: 180 }));
  W.homeFixture.length_plan = { ...W.homeFixture.length_plan, essential: t.exercises.map((e) => e.exercise_id),
    minSets: Object.fromEntries(t.exercises.map((e) => [e.exercise_id, 4])), trim: [], add: [] };
  const input = await W.pilotInputs('muscle_gain', 'full_a', { programRoutineId: W.homeFixture.program_routine_id });
  const r = W.resolvePilot(input, 'home', 30);
  assert.equal(r.status, 'blocked');
  assert.equal(r.reason, 'no_fit');
  // Gym is not confirmed for a home profile, so it is never recommended here.
  assert.equal(r.alternatives.gym, false);
  assert.doesNotMatch(r.message, /Gym/);
  for (const m of r.alternatives.lengths) assert.equal(W.resolvePilot(input, 'home', m).status, 'variant', m + ' min');
  for (const m of [30, 45, 60, 90].filter((x) => !r.alternatives.lengths.includes(x))) {
    assert.equal(W.resolvePilot(input, 'home', m).status, 'blocked', m + ' min must not be offered');
  }
  assert.match(r.message, /30 min/);
  await W.startProgramSession('muscle_gain', 'full_a', 'optional');
  assert.equal(db.writes('workouts').length, 0, 'nothing unsuitable is launched');
  assert.ok(W.__toasts.includes(r.message));
});

test('resume keeps the saved prescription after the length, schedule and experience change', async () => {
  const db = deployed();
  const W = pilotPage(db, { search: '?length=60&setup=home' });
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  const saved = JSON.stringify(db.tables.workout_exercises.map((e) => [e.exercise_id, e.reps_low, e.reps_high, e.target_sets]));
  for (const opts of [{ search: '?length=30' }, { profile: { training_days: 2 } }, { profile: { training_experience: 'intermediate' } },
    { profile: { training_days: 5, workout_minutes: 90 }, search: '?length=90&setup=gym' }]) {
    const fresh = pilotPage(db, opts);
    await fresh.checkActiveWorkout();
    assert.equal(JSON.stringify(fresh.exercises.map((e) => [e.exercise_id, e.reps_low, e.reps_high, e.target_sets])), saved, JSON.stringify(opts));
    assert.equal(fresh.currentWorkout.today_setup, 'home');
  }
  assert.equal(db.tables.workouts.length, 1);
});

test('beginner ramp reads qualifying sessions, not raw completed rows', async () => {
  const a = require('./benchmarks/build-muscle-gain-home-phase5.js').rows()[0];
  const full = (id, day, n) => ({ id, program_slug: 'muscle_gain', session_key: 'full_a', date: day, completed: true,
    prescription: { v: 1, items: a.exercises.map((e) => ({ exercise_id: e.exercise_id, name: e.name, sets: e.sets })) },
    workout_exercises: a.exercises.map((e, i) => ({ id: id + i, exercise_id: e.exercise_id, order_index: i, target_sets: e.sets,
      workout_sets: Array.from({ length: e.sets }, (_, k) => ({ reps: 10, completed: k < n, is_warmup: false })) })) });
  // Six completed rows: two skipped everything, two on one day, two genuine on their own days.
  const exposure = [full('a', '2026-12-01', 4), full('b', '2026-12-01', 4), full('c', '2026-12-02', 0),
    full('d', '2026-12-03', 0), full('e', '2026-12-04', 4), full('f', '2026-12-04', 4)];
  const W = pilotPage(new FakeDB(), { exposure });
  W.exerciseLibrary = require('./benchmarks/exercise-fixtures.js').EXERCISE_CATALOG;   // the catalog's movement_pattern
  const input = await W.pilotInputs('muscle_gain', 'full_a', { programRoutineId: W.homeFixture.program_routine_id });
  assert.equal(W.exposureReads, 1);
  assert.equal(input.completedInProgram, 2);
  const unknown = pilotPage(new FakeDB(), { count: null });
  const u = await unknown.pilotInputs('muscle_gain', 'full_a', { programRoutineId: unknown.homeFixture.program_routine_id });
  assert.equal(u.completedInProgram, null);
  assert.equal(unknown.resolvePilot(u, 'home', 60).status, 'blocked');
  // History without a Start snapshot proves nothing: it never counts.
  const legacy = pilotPage(new FakeDB(), { exposure: exposure.map((w) => Object.assign({}, w, { prescription: null })) });
  legacy.exerciseLibrary = W.exerciseLibrary;
  assert.equal((await legacy.pilotInputs('muscle_gain', 'full_a', { programRoutineId: legacy.homeFixture.program_routine_id })).completedInProgram, 0);
  // Before the proposed column exists: 0 (the ramp applies), never a blocked session.
  const before = pilotPage(new FakeDB(), { noColumn: true });
  const b = await before.pilotInputs('muscle_gain', 'full_a', { programRoutineId: before.homeFixture.program_routine_id });
  assert.equal(b.completedInProgram, 0);
  assert.notEqual(before.resolvePilot(b, 'home', 60).status, 'blocked');
});

test('Start saves the original prescription once; resume and a later swap never rewrite it', async () => {
  const db = deployed();
  const W = pilotPage(db, { search: '?length=60&setup=home' });
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  const snap = db.tables.workouts[0].prescription;
  assert.equal(snap.v, 1);
  assert.equal(JSON.stringify(snap.items.map((i) => [i.exercise_id, i.sets])),
    JSON.stringify(db.tables.workout_exercises.map((e) => [e.exercise_id, e.target_sets])));
  // Atomic: the snapshot travels in the one request that creates the workout; no workouts update carries it.
  assert.equal(JSON.stringify(db.calls.find((c) => c.table === 'rpc:start_workout').p.workout.prescription), JSON.stringify(snap));
  assert.equal(directWrites(db), 0);
  assert.ok(!db.calls.some((c) => c.table === 'workouts' && c.op === 'update' && c.keys.includes('prescription')));
  const before = JSON.stringify(snap);
  const fresh = pilotPage(db, { search: '?length=30', profile: { training_days: 2 } });
  await fresh.checkActiveWorkout();
  db.tables.workout_exercises[0].exercise_id = 'swapped-elsewhere';
  assert.equal(JSON.stringify(db.tables.workouts[0].prescription), before);
  // Flags off: no snapshot is written and the Start payload is unchanged.
  const off = new FakeDB({ prescriptionColumn: true });
  const O = pilotPage(off, { off: true, search: '?length=60' });
  await O.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(off.tables.workouts[0].prescription, undefined);
  assert.ok(!off.calls.some((c) => c.table === 'workouts' && c.op === 'update'));
  // Flags off on today's schema (no column): the Start completes exactly as before, no snapshot.
  const today = new FakeDB();
  const T = pilotPage(today, { off: true, search: '?length=60&setup=home' });
  await T.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(today.tables.workouts.length, 1);
  assert.equal(today.tables.workouts[0].prescription, undefined);
  assert.ok(today.tables.workout_exercises.length);
  // Flag ON on today's schema (neither p6_1 nor p6_3): owner correction 2026-12-17 — the
  // prescribed Start fails closed. Nothing is written, there is no snapshot-less stand-in.
  const bare = new FakeDB();
  const B = pilotPage(bare, { search: '?length=60&setup=home' });
  await B.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(bare.tables.workouts.length + bare.tables.workout_exercises.length + bare.tables.workout_sets.length, 0);
  assert.equal(directWrites(bare), 0);
  assert.equal(B.currentWorkout, null);
});

test('p6_1 emulation: a saved prescription cannot be changed, removed or added later', async () => {
  const db = deployed();
  const W = pilotPage(db, { search: '?length=60&setup=home' });
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  const id = db.tables.workouts[0].id;
  const run = async (q) => await q;
  for (const change of [{ prescription: null }, { prescription: { v: 1, items: [{ name: 'x', sets: 1 }] } }]) {
    const r = await run(W.supabaseClient.from('workouts').update(change).eq('id', id));
    assert.equal(r.error && r.error.code, '23514', JSON.stringify(change));
  }
  const ok = await run(W.supabaseClient.from('workouts').update({ completed: true }).eq('id', id));
  assert.equal(ok.error, null, 'ordinary updates still work');
  // A legacy workout (no snapshot) can never be given one later.
  db.tables.workouts.push({ id: 'legacy', user_id: 'u', prescription: null, completed: true });
  const late = await run(W.supabaseClient.from('workouts').update({ prescription: db.tables.workouts[0].prescription }).eq('id', 'legacy'));
  assert.equal(late.error && late.error.code, '23514');
});

/* ── p6_3 (pending): the whole Start in one transaction ─────────────────────
   FakeDB({ startRpc: true }) emulates public.start_workout as drafted: every
   row or none, idempotent by start_key and request digest, refused while
   another workout is unfinished. Without it the RPC answers "function not
   found" (PGRST202), as the live server does today — and the flag-on
   prescribed Start then fails closed (owner correction 2026-12-17). */
const PENDING = 'wkt_startpending_' + USER;
function atomicPage(db, opts) {
  const W = pilotPage(db, Object.assign({ search: '?length=60&setup=home' }, opts));
  W.__pending = () => W.localStorage.getItem(PENDING);
  return W;
}
const START_FAIL = 'We couldn’t start this workout safely. Check your connection and try again.';
const shape = (db) => JSON.stringify({
  w: db.tables.workouts.map((w) => [w.name, w.date, w.program_slug, w.session_key, w.mode, w.template_id || null, JSON.stringify(w.prescription || null), w.completed]),
  e: db.tables.workout_exercises.map((e) => [e.exercise_name, e.order_index, e.exercise_id, e.user_exercise_id || null, e.reps_low, e.reps_high, e.target_sets]),
  s: db.tables.workout_sets.map((x) => [x.set_number, x.weight_lbs == null ? null : x.weight_lbs, x.reps, x.completed]) });
// A Start whose every answer was lost and whose follow-up lookup also failed: the workout is
// committed, and the page still holds the durable retry record (key + exact request).
// The page's own pre-Start lookup misses the workout once (offline, or raced), then works.
function missFirstLookup(W) {
  const real = W.checkActiveWorkout; let first = true;
  W.checkActiveWorkout = async () => { if (first) { first = false; return undefined; } return real(); };
}
async function interruptedStart(db) {
  db.rpcLosses = 9;
  const W = atomicPage(db);
  W.checkActiveWorkout = async () => {};          // offline: the page could not look
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  db.rpcLosses = 0;
  return W.__pending();
}

test('p6_3: the atomic Start writes exactly what the direct Start writes, in one call', async () => {
  for (const search of ['?length=60&setup=home', '?length=45&setup=gym', '?length=30']) {
    // The reference: the same page with the old multi-request inserts forced (a test seam only;
    // the product never takes that path with the flag on).
    const direct = new FakeDB({ prescriptionColumn: true });
    const D = atomicPage(direct, { search });
    D.prescribedStartRequired = () => false;
    await D.startProgramSession('muscle_gain', 'full_a', 'progression');
    assert.equal(direct.tables.workouts.length, 1, search);
    const db = deployed();
    const W = atomicPage(db, { search });
    await W.startProgramSession('muscle_gain', 'full_a', 'progression');
    assert.equal(rpcCalls(db), 1, search);
    assert.equal(directWrites(db), 0, 'no row is written outside the transaction: ' + search);
    assert.equal(shape(db), shape(direct), 'same workout, exercises, targets, weights and sets: ' + search);
    assert.ok(db.tables.workouts[0].start_key, 'the key is saved with the workout');
    // The snapshot and the exercise rows agree item by item (start_workout refuses any difference).
    assert.equal(JSON.stringify(db.tables.workouts[0].prescription.items.map((i) => [i.exercise_id, i.name, i.sets])),
      JSON.stringify(db.tables.workout_exercises.map((e) => [e.exercise_id, e.exercise_name, e.target_sets])));
    // The page holds the saved ids, so logging a set updates the rows the database created.
    assert.equal(JSON.stringify(W.exercises.map((e) => e.id)), JSON.stringify(db.tables.workout_exercises.map((e) => e.id)));
    assert.equal(JSON.stringify(W.exercises.flatMap((e) => e.sets.map((x) => x.id))), JSON.stringify(db.tables.workout_sets.map((x) => x.id)));
    assert.equal(W.currentWorkout.id, db.tables.workouts[0].id);
    assert.equal(W.__pending(), null, 'the retry record is cleared once the Start is settled');
  }
});

test('p6_3: a failure anywhere in the Start leaves nothing behind', async () => {
  for (const table of ['workouts', 'workout_exercises', 'workout_sets']) {
    const db = new FakeDB({ prescriptionColumn: true, startRpc: true });
    db.fail(table, 'insert', { code: '23514', message: 'violates check constraint' });
    const W = atomicPage(db);
    await W.startProgramSession('muscle_gain', 'full_a', 'progression');
    assert.equal(db.tables.workouts.length + db.tables.workout_exercises.length + db.tables.workout_sets.length, 0, table);
    assert.equal(directWrites(db), 0, 'a refused Start never falls back to the partial direct inserts: ' + table);
    assert.equal(W.currentWorkout, null);
    assert.deepStrictEqual(W.__toasts, ['Error starting workout.']);
  }
});

test('p6_3: a lost response or a retry never creates a second workout', async () => {
  // Committed, response lost once: the retry with the same key gets the same workout back.
  const db = deployed();
  db.rpcLosses = 1;
  const W = atomicPage(db);
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(rpcCalls(db), 2);
  assert.equal(db.tables.workouts.length, 1);
  assert.equal(W.currentWorkout.id, db.tables.workouts[0].id, 'resumed from the database, not rebuilt');
  assert.equal(W.exercises.length, db.tables.workout_exercises.length);
  assert.equal(directWrites(db), 0);
  const calls = db.calls.filter((c) => c.table === 'rpc:start_workout');
  assert.equal(JSON.stringify(calls[1].p), JSON.stringify(calls[0].p), 'the retry resends the exact request');
  // Every answer lost: the page looks for the workout instead of guessing.
  const lost = deployed();
  lost.rpcLosses = 9;
  const L = atomicPage(lost);
  await L.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(lost.tables.workouts.length, 1, 'one workout, whatever the number of retries');
  assert.equal(L.currentWorkout.id, lost.tables.workouts[0].id, 'it found and resumed it');
  // Reload or a closed app: the durable record survives, and the next Start resends its exact
  // request, so the database answers "existing" for the workout it already made.
  const again = deployed();
  const rec = await interruptedStart(again);
  assert.ok(rec, 'the record outlives the page');
  assert.equal(again.tables.workouts.length, 1);
  const A = atomicPage(again);
  A.localStorage.setItem(PENDING, rec);
  missFirstLookup(A);                              // otherwise the reload simply resumes it from the database
  await A.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(again.tables.workouts.length, 1, 'never a second workout');
  assert.equal(again.tables.workouts[0].start_key, JSON.parse(rec).key);
  assert.equal(A.currentWorkout.id, again.tables.workouts[0].id);
  assert.equal(JSON.stringify(again.calls.filter((c) => c.table === 'rpc:start_workout').pop().p), JSON.stringify(JSON.parse(rec).payload));
  assert.equal(A.__pending(), null);
});

test('p6_3: a reused key with a different request is a key_conflict: nothing new, the workout is resumed', async () => {
  const db = deployed();
  const rec = JSON.parse(await interruptedStart(db));
  const before = shape(db);
  // The same key with a changed request (another weight): never a silent second Start.
  rec.payload.exercises[0].sets[0].weight_lbs = 135;
  const W = atomicPage(db);
  W.localStorage.setItem(PENDING, JSON.stringify(rec));
  missFirstLookup(W);
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(db.calls.filter((c) => c.table === 'rpc:start_workout').length, 4, '3 lost + this one');
  assert.equal(JSON.stringify(db.calls.filter((c) => c.table === 'rpc:start_workout').pop().p), JSON.stringify(rec.payload));
  assert.equal(shape(db), before, 'nothing was written or changed');
  assert.equal(W.currentWorkout.id, db.tables.workouts[0].id, 'the workout that key made is resumed');
  assert.ok(W.__toasts.includes('We found the workout you already started.'), W.__toasts.join(' | '));
  assert.equal(W.__pending(), null);
});

test('p6_3: the retry record belongs to one account, one Start and one day', async () => {
  const db = deployed();
  const rec = await interruptedStart(db);
  // Another account on the same device: its Start never reads this record.
  const other = 'bbbbbbbb-0000-4000-8000-000000000002';
  const WS = require('./workout-start.js');
  const store = new Map([[PENDING, rec]]);
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const r = JSON.parse(rec);
  assert.equal(WS.pending(storage, other, 'muscle_gain', 'full_a', r.date, r.at), null);
  assert.ok(store.has(PENDING), 'and never removes it either');
  // Another session or another day: dropped, a fresh key.
  assert.equal(WS.pending(storage, USER, 'muscle_gain', 'full_b', r.date, r.at), null);
  store.set(PENDING, rec);
  assert.equal(WS.pending(storage, USER, 'muscle_gain', 'full_a', '2000-01-01', r.at), null);
  store.set(PENDING, rec);
  assert.equal(WS.pending(storage, USER, 'muscle_gain', 'full_a', r.date, r.at + WS.PENDING_TTL_MS), null, 'it lapses after 24 hours');
  store.set(PENDING, rec);
  assert.equal(WS.pending(storage, USER, 'muscle_gain', 'full_a', r.date, r.at).key, r.key);
});

test('p6_3: another device\'s unfinished workout is resumed', async () => {
  const db = deployed();
  db.tables.workouts.push({ id: 'other-device', user_id: USER, name: 'Gym A', completed: false, created_at: db.now(), program_slug: 'muscle_gain', session_key: 'full_b' });
  const W = atomicPage(db);
  const real = W.checkActiveWorkout; let first = true;
  W.checkActiveWorkout = async () => { if (first) { first = false; return undefined; } return real(); };   // the pre-Start check raced it
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(rpcCalls(db), 1);
  assert.equal(db.tables.workouts.length, 1, 'no second workout');
  assert.ok(W.__toasts.some((t) => /unfinished workout/.test(t)));
});

// Owner correction 2026-12-18: a finished key is never reopened AND never replaced automatically.
test('p6_3: lost answer, then finished on another device: a retry never adds a workout without an explicit choice', async () => {
  const START_DONE_ASK = 'You already finished this session today. Start it again as a new workout?';
  // Device A's Start commits but every answer is lost; device B resumes and finishes that workout.
  const db = deployed();
  const rec = JSON.parse(await interruptedStart(db));
  db.tables.workouts[0].completed = true;          // finished on device B
  const finished = shape(db);
  // A taps Start again (same page, or after a reload: the record is the same).
  const asked = [];
  const A = atomicPage(db);
  A.localStorage.setItem(PENDING, JSON.stringify(rec));
  A.confirm = (q) => { asked.push(q); return false; };
  await A.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.deepStrictEqual(asked, [START_DONE_ASK], 'the person is asked; nothing is decided for them');
  assert.equal(shape(db), finished, 'declined: no second workout, the finished one untouched');
  assert.ok(A.__toasts.includes('You already finished this session today.'), A.__toasts.join(' | '));
  assert.equal(A.__pending(), JSON.stringify(rec), 'the recovery identity is kept as it was');
  // Every later retry answers for that same finished workout, never a fresh key on its own.
  const again = atomicPage(db);
  again.localStorage.setItem(PENDING, JSON.stringify(rec));
  await again.startProgramSession('muscle_gain', 'full_a', 'progression');    // no confirm(): declined
  assert.equal(db.tables.workouts.length, 1);
  assert.ok(db.calls.filter((c) => c.table === 'rpc:start_workout').every((c) => c.p.start_key === rec.key), 'only the original key was ever sent');
  assert.equal(again.__pending(), JSON.stringify(rec));
  // Only an explicit "start it again" makes a new workout, with a new key, recorded before it is sent.
  const D = atomicPage(db);
  D.localStorage.setItem(PENDING, JSON.stringify(rec));
  D.confirm = () => true;
  await D.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(db.tables.workouts.length, 2);
  assert.notEqual(db.tables.workouts[1].start_key, rec.key);
  assert.equal(D.currentWorkout.id, db.tables.workouts[1].id);
  assert.equal(db.tables.workouts[0].completed, true, 'the finished workout is untouched');
  assert.equal(D.__pending(), null);
  // The explicit restart fails closed too: if its new record cannot be stored, nothing is sent.
  const db2 = deployed();
  const rec2 = JSON.parse(await interruptedStart(db2));
  db2.tables.workouts[0].completed = true;
  const E = atomicPage(db2);
  E.localStorage.setItem(PENDING, JSON.stringify(rec2));
  E.confirm = () => true;
  const sets = E.localStorage.setItem;
  E.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  const calls = rpcCalls(db2);
  await E.startProgramSession('muscle_gain', 'full_a', 'progression');
  E.localStorage.setItem = sets;
  assert.equal(rpcCalls(db2), calls + 1, 'only the retry of the original key was sent');
  assert.equal(db2.tables.workouts.length, 1);
  assert.ok(E.__toasts.some((t) => /couldn’t save this Start/.test(t)), E.__toasts.join(' | '));
});

// A Start the database created whose answer arrived, but whose workout row read-back and recovery lookup both
// failed: the page never showed it.
async function createdUnseen(db) {
  const W = atomicPage(db);
  W.checkActiveWorkout = async () => {};          // offline: the pre-Start check and the recovery lookup both fail
  const client = W.supabaseClient;
  W.supabaseClient = { rpc: (n, a) => client.rpc(n, a), from(table) {
    const q = client.from(table);
    if (table !== 'workouts') return q;
    const select = q.select;
    q.select = function (cols, cfg) {
      if (cols !== '*') return select.call(q, cols, cfg);
      return { eq() { return { maybeSingle: async () => ({ data: null, error: { message: 'Failed to fetch', code: '' } }) }; } };
    };
    return q;
  } };
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  return W;
}

// Owner correction 2026-12-18 (#179 comment 7843228466): a `created` answer is settled only when its workout is on
// screen. Created, then the read-back and the recovery lookup both fail: the record is kept, so a later retry after
// another device finished that workout asks before starting a new one.
test('p6_3: created but never shown keeps the retry record; a finished workout then needs an explicit restart', async () => {
  const db = deployed();
  const W = await createdUnseen(db);
  assert.equal(rpcCalls(db), 1);
  assert.equal(db.tables.workouts.length, 1, 'created in the database');
  assert.equal(W.currentWorkout, null, 'never shown');
  const rec = W.__pending();
  assert.ok(rec, 'the record survives an unconfirmed created answer');
  assert.equal(JSON.parse(rec).key, db.tables.workouts[0].start_key);
  assert.ok(W.__toasts.some((t) => /couldn’t confirm your workout started/.test(t)), W.__toasts.join(' | '));
  // Device B finishes that workout; A taps Start again and declines the restart.
  db.tables.workouts[0].completed = true;
  const before = shape(db);
  const asked = [];
  const A = atomicPage(db);
  A.localStorage.setItem(PENDING, rec);
  A.confirm = (q) => { asked.push(q); return false; };
  await A.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(asked.length, 1, 'the person is asked');
  assert.equal(shape(db), before, 'no second workout without explicit intent');
  assert.equal(A.__pending(), rec, 'the recovery identity is still kept');
});

test('p6_3: created but never shown, not finished elsewhere: the next Start resumes that workout, then clears the record', async () => {
  const db = deployed();
  const rec = (await createdUnseen(db)).__pending();
  assert.ok(rec);
  const R = atomicPage(db);
  R.localStorage.setItem(PENDING, rec);
  missFirstLookup(R);
  await R.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(db.tables.workouts.length, 1, 'never a second workout');
  assert.equal(R.currentWorkout.id, db.tables.workouts[0].id, 'the same workout is resumed');
  assert.equal(R.__pending(), null, 'cleared only once it is on screen');
});

test('p6_3: a Start whose retry record cannot be stored is never sent (storage disabled, full, or dropped)', async () => {
  const breakers = {
    disabled: (st) => { st.setItem = () => { throw Object.assign(new Error('The operation is insecure.'), { name: 'SecurityError' }); }; },
    quota: (st) => { const real = st.setItem; st.setItem = (k, v) => { if (k === PENDING) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); return real(k, v); }; },
    dropped: (st) => { st.setItem = () => {}; },    // a write that silently does not persist
  };
  for (const [name, breakIt] of Object.entries(breakers)) {
    const db = deployed();
    const W = atomicPage(db);
    breakIt(W.localStorage);
    await W.startProgramSession('muscle_gain', 'full_a', 'progression');
    assert.equal(rpcCalls(db) + directWrites(db), 0, name + ': nothing was sent');
    assert.equal(db.tables.workouts.length, 0, name);
    assert.equal(W.currentWorkout, null, name);
    assert.deepStrictEqual(W.__toasts, ['We couldn’t save this Start on your device, so nothing was sent. Allow site storage or free up space, then try again.'], name);
  }
  // No storage object at all (localStorage access throws): fails closed the same way.
  const db = deployed();
  const W = atomicPage(db);
  W.startKeyStore = () => null;
  await W.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(rpcCalls(db), 0);
  // The pure module: true only on a read-back.
  const WS = require('./workout-start.js');
  const m = new Map();
  const ok = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const payload = { start_key: 'aaaaaaaa-0000-4000-8000-00000000000a' };
  assert.equal(WS.remember(ok, USER, 'muscle_gain', 'full_a', '2026-12-18', payload, 1), true);
  assert.equal(WS.remember(Object.assign({}, ok, { setItem: () => {} }), USER, 'muscle_gain', 'full_a', '2026-12-18', payload, 2), false);
  assert.equal(WS.remember(null, USER, 'muscle_gain', 'full_a', '2026-12-18', payload, 1), false);
});

test('p6_3: set-count invariant — snapshot and target_sets are the original target, set rows the resolved plan', async () => {
  // A legitimate recommendation (progression adds or drops sets on the gym path) is accepted:
  // target_sets = the snapshot's sets = the prescribed target; the rows follow today's plan.
  for (const recSets of [1, 2, 4, 5]) {
    const db = deployed();
    const W = atomicPage(db, { search: '?length=60&setup=gym' });
    const real = W.recForExercise;
    W.recForExercise = (ex) => Object.assign({}, real(ex) || {}, { recommendedSets: recSets, recommendedWeight: 50 });
    await W.startProgramSession('muscle_gain', 'full_a', 'progression');
    assert.equal(rpcCalls(db), 1, 'sets ' + recSets);
    assert.equal(db.tables.workouts.length, 1, 'accepted with ' + recSets + ' sets');
    const items = db.tables.workouts[0].prescription.items;
    db.tables.workout_exercises.forEach((e, i) => {
      assert.equal(e.target_sets, items[i].sets, 'target_sets is the snapshot target');
      assert.equal(db.tables.workout_sets.filter((x) => x.workout_exercise_id === e.id).length, recSets, 'rows follow the plan');
    });
    assert.ok(db.tables.workout_exercises.some((e) => e.target_sets !== recSets), 'the target differs from the rows here');
  }
  // The boundaries: rows 1..20 independent of the target; target equal to the snapshot; target 1..20.
  const WS = require('./workout-start.js');
  const key = 'aaaaaaaa-0000-4000-8000-00000000000b';
  const ex = (rows, target, snapSets) => ({
    startKey: key,
    workout: { name: 'Full A', date: '2026-12-18', program_slug: 'muscle_gain', session_key: 'full_a', mode: 'progression',
      prescription: { v: 1, items: [{ exercise_id: null, name: 'My Curl', sets: snapSets === undefined ? target : snapSets }] } },
    exercises: [{ name: 'My Curl', target_sets: target, weights: Array.from({ length: rows }, () => 20) }] });
  for (const [rows, target] of [[1, 3], [4, 3], [20, 3], [1, 20], [20, 1]]) {
    const p = WS.buildPayload(ex(rows, target));
    assert.ok(p, rows + ' rows, target ' + target + ' is accepted');
    assert.equal(p.exercises[0].sets.length, rows);
    assert.equal(p.exercises[0].target_sets, target);
  }
  assert.equal(WS.buildPayload(ex(0, 3)), null, 'no set rows');
  assert.equal(WS.buildPayload(ex(21, 3)), null, '21 set rows');
  assert.equal(WS.buildPayload(ex(3, 0)), null, 'target 0');
  assert.equal(WS.buildPayload(ex(3, 21)), null, 'target 21');
  assert.equal(WS.buildPayload(ex(3, 3, 4)), null, 'the snapshot names another target than target_sets');
  assert.equal(WS.buildPayload(ex(4, 3, 4)), null, 'the snapshot may not follow the rows instead of the target');
});

test('p6_3: an old client cannot add a second unfinished workout beside an atomic one', async () => {
  const db = deployed();
  await atomicPage(db).startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(db.tables.workouts.length, 1);
  // A flags-off page (an old client) whose pre-Start check raced the atomic Start.
  const O = atomicPage(db, { off: true });
  O.checkActiveWorkout = async () => {};
  await O.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(db.tables.workouts.length, 1, 'the trigger refuses its direct INSERT (55000)');
  assert.ok(db.errors.some((e) => e.code === '55000'));
});

test('p6_3: flag on, the prescribed Start fails closed; flags off, it is unchanged', async () => {
  // Function not deployed (today's server): one refused call, nothing written, no fallback.
  const today = new FakeDB({ prescriptionColumn: true });
  const T = atomicPage(today);
  await T.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(rpcCalls(today), 1);
  assert.equal(today.tables.workouts.length + today.tables.workout_exercises.length + today.tables.workout_sets.length, 0);
  assert.equal(directWrites(today), 0, 'never the multi-request inserts');
  assert.deepStrictEqual(T.__toasts, [START_FAIL]);
  assert.equal(T.__pending(), null);
  // No module, no key source, or no snapshot: nothing is sent at all.
  for (const breakIt of [(W) => { W.WorkoutStart = undefined; }, (W) => { W.crypto = undefined; },
    (W) => { W.RampExposure = Object.assign({}, W.RampExposure, { snapshotOf: () => null }); }]) {
    const db = deployed();
    const W = atomicPage(db);
    breakIt(W);
    await W.startProgramSession('muscle_gain', 'full_a', 'progression');
    assert.equal(rpcCalls(db) + directWrites(db), 0);
    assert.deepStrictEqual(W.__toasts, [START_FAIL]);
  }
  // Flags off: never called, even when deployed; the legacy direct Start runs as before.
  const off = deployed();
  const O = atomicPage(off, { off: true, search: '?length=60' });
  await O.startProgramSession('muscle_gain', 'full_a', 'progression');
  assert.equal(rpcCalls(off), 0);
  assert.equal(off.tables.workouts.length, 1);
  assert.equal(off.tables.workouts[0].start_key, undefined);
  assert.equal(off.tables.workouts[0].prescription, undefined);
  // The atomic path adopts the workout with the same statements as the direct path.
  const src = fs.readFileSync(path.join(__dirname, 'workout.html'), 'utf8');
  const adopt = src.slice(src.indexOf('function adoptStartedWorkout('), src.indexOf('function newStartKey('));
  const direct = src.slice(src.indexOf("    currentWorkout = workout;\n    exercises = [];"), src.indexOf('      for (var i = 0; i < exList.length; i++) {'));
  const norm = (t) => (t.match(/localStorage\.setItem\([^;]+;|currentWorkout\.[a-z_]+ = [^;]+;/g) || [])
    .map((x) => x.replace(/\bc\./g, '').replace(/workout\.id/g, 'ID'));
  assert.deepStrictEqual(norm(adopt), norm(direct));
});

/* ── The pre-workout sheet: what it shows is what starts (Training Experience 2.0) ──────────── */

const CURRENT = require('./benchmarks/program-sessions.js').PROGRAMS;
const NEW_PLANS = require('./benchmarks/program-length-plans.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

// The workout page with one Program session behind it, the adaptive flag as shipped (off).
function sheetPage(db, opts = {}) {
  const W = makePage('workout.html', db);
  const slug = opts.slug || 'muscle_gain', key = opts.key || 'full_a';
  W.session = opts.session || { session_name: 'Session', programRoutineId: 'pr', exercises: CURRENT[slug].sessions[key].exercises,
    lengthPlan: CURRENT[slug].sessions[key].plan };
  vm.runInContext('currentUser = { id: "' + USER + '" };', W);
  W.setTimeout = (fn) => { fn(); return 0; };          // the quiet wait is skipped, not measured
  W.exerciseLibrary = EXERCISE_CATALOG;
  W.showActiveView = W.showStartView = W.renderExercises = () => {};
  W.steps = opts.steps || [];
  W.loadProgressionSteps = async () => W.steps;
  W.whLocalDate = () => '2026-12-30';
  W.pcLoadCatalog = async () => [{ slug, name: slug, equipmentSummary: opts.place || '' }];
  W.access = opts.access || { allowed: true };
  W.authorizeProgramSession = async () => (W.access.allowed ? { allowed: true, session: { ...W.session } } : W.access);
  W.loadProgramSession = async () => ({ ...W.session });   // a fresh object each time, like the real read
  W.show = () => W.prepareSessionSetup(slug, key, opts.mode || 'progression', false);
  // What the sheet sends for its Start button.
  W.press = (sheet, min, extra) => {
    const c = sheet.resolve(min, null, null);
    return sheet.onStart({ min, setup: null, equipment: null, signature: W.SessionSetup.signature(c.result.exercises), ...extra });
  };
  if (opts.usual) vm.runInContext('usualWorkoutMinutes = ' + opts.usual + '; hasUsualLength = true;', W);
  return W;
}
const savedRows = (db) => db.tables.workout_exercises.slice().sort((a, b) => a.order_index - b.order_index)
  .map((e) => [e.exercise_name, db.tables.workout_sets.filter((s) => s.workout_exercise_id === e.id).length, e.reps_low, e.reps_high]);
const listed = (result) => result.exercises.map((e) => [e.name, e.sets, e.reps_low, e.reps_high]);
const writeCount = (db) => db.calls.filter((c) => ['insert', 'update', 'delete'].includes(c.op) || c.table === 'rpc:start_workout').length;

test('sheet: for every Program workout at every length, the workout that starts is the one shown', async () => {
  const BP = require('./bodyweight-progression.js');
  let starts = 0;
  const page = sheetPage(new FakeDB());
  for (const [slug, program] of Object.entries(CURRENT)) {
    for (const [key, s] of Object.entries(program.sessions)) {
      const plan = s.plan || (NEW_PLANS.PLANS[slug] || {})[key] || null;
      // Someone with every step-up accepted, and someone with none.
      for (const steps of slug.startsWith('bodyweight') ? [[], BP.PATHS.map((p) => ({ from_exercise_id: p.from, to_exercise_id: p.to }))] : [[]]) {
        const db = new FakeDB();
        page.supabaseClient = makeClient(db);
        page.steps = steps;
        page.session = { session_name: key, programRoutineId: 'pr', exercises: s.exercises, lengthPlan: plan };
        for (const min of [30, 45, 60, 90]) {
          const at = `${slug}/${key} @${min}`;
          for (const t of ['workouts', 'workout_exercises', 'workout_sets']) db.tables[t] = [];
          vm.runInContext('currentWorkout = null; exercises = [];', page);
          const sheet = await page.prepareSessionSetup(slug, key, 'progression', false);
          assert.equal(writeCount(db) - (db.before || 0), 0, at + ': opening writes nothing');
          assert.equal(!!sheet.lengths, !!plan, at);
          const shown = sheet.resolve(min, null, null);
          if (plan) assert.ok(shown.result.estimateSec <= min * 60, at + ' never runs over');
          if (plan && min === 30 && !steps.length) {
            const off = page.SessionSetup.lengthOptions((m) => sheet.resolve(m, null, null)).filter((o) => !o.ok).map((o) => o.min).join();
            assert.equal(off, key === 'mobility_recovery' ? '90' : '', at + ': every length is a real one');
          }
          const out = await page.press(sheet, min);
          assert.equal(out.ok, true, at);
          assert.equal(db.tables.workouts.length, 1, at);
          assert.deepEqual(savedRows(db), listed(shown.result), at);
          db.before = writeCount(db);
          starts++;
        }
      }
    }
  }
  assert.ok(starts > 300, String(starts));
});

test('sheet: opens on the usual length, says today-only by writing nothing to the profile, and has no lengths without a plan', async () => {
  const db = new FakeDB();
  const W = sheetPage(db, { usual: 45, place: 'Full Gym' });
  const sheet = await W.show();
  assert.equal(sheet.usual, 45);
  assert.equal(sheet.preferred, 45);
  assert.equal(sheet.setups.length, 0, 'no Home choice while no home version exists');
  assert.match(sheet.placeNote, /full gym/);
  await W.press(sheet, 30);
  assert.ok(!db.calls.some((c) => c.table === 'profiles' || c.table === 'user_programs'), 'no preference or progress is touched');
  const again = sheetPage(new FakeDB(), { usual: 45 });
  assert.equal((await again.show()).preferred, 45, 'the next workout is back on the usual length');
  const none = sheetPage(new FakeDB(), { slug: 'home_strength' });
  const one = await none.show();
  assert.equal(one.lengths, null);
  assert.equal(one.usual, null, 'never set: nothing is called usual');
  assert.equal(one.usualHref, 'profile.html?edit=length');
});

test('sheet: an unfinished workout is opened as it is, never replaced, rebuilt or duplicated', async () => {
  const db = new FakeDB();
  const first = sheetPage(db);
  await first.press(await first.show(), 45);
  const rows = JSON.stringify([db.tables.workouts, savedRows(db)]);
  const writes = writeCount(db);
  const same = sheetPage(db);
  assert.equal(await same.show(), null);
  assert.equal(same.currentWorkout.id, db.tables.workouts[0].id);
  assert.deepEqual(same.__toasts, [], 'the same workout just opens');
  const other = sheetPage(db, { key: 'full_b' });
  assert.equal(await other.show(), null);
  assert.match(other.__toasts[0], /unfinished workout/);
  // A second phone whose sheet was already open.
  const late = sheetPage(new FakeDB());
  const sheet = await late.show();
  late.supabaseClient = makeClient(db);
  await late.press(sheet, 90);
  assert.equal(JSON.stringify([db.tables.workouts, savedRows(db)]), rows);
  assert.equal(writeCount(db), writes);
});

test('sheet: no access, or an unanswered check for an unfinished workout, opens nothing and writes nothing', async () => {
  const denied = new FakeDB();
  const D = sheetPage(denied, { access: { allowed: false, reason: 'locked' } });
  assert.equal(await D.show(), null);
  const offline = new FakeDB();
  offline.fail('workouts', 'select', { message: 'offline' });
  const O = sheetPage(offline);
  assert.equal(await O.show(), null);
  assert.match(O.__toasts[0], /check for an unfinished workout/);
  // Lost between opening the sheet and pressing Start.
  const late = new FakeDB();
  const L = sheetPage(late);
  const sheet = await L.show();
  late.fail('workouts', 'select', { message: 'offline' });
  assert.notEqual((await L.press(sheet, 60)).ok, true);
  L.access = { allowed: false, reason: 'locked' };
  assert.notEqual((await L.press(sheet, 60)).ok, true);
  for (const db of [denied, offline, late]) assert.equal(writeCount(db), 0);
});

test('sheet: a Program that changed while the sheet was open is shown again, not started from the old preview', async () => {
  const db = new FakeDB();
  const W = sheetPage(db);
  const sheet = await W.show();
  const old = sheet.resolve(60, null, null);
  W.session = { ...W.session, exercises: W.session.exercises.map((e, i) => (i ? e : { ...e, reps_high: e.reps_high + 1 })) };
  const signature = W.SessionSetup.signature(old.result.exercises);
  const out = await sheet.onStart({ min: 60, setup: null, equipment: null, signature });
  assert.equal(out.refresh, true);
  assert.equal(writeCount(db), 0);
  assert.equal((await W.press(sheet, 60)).ok, true, 'the refreshed preview starts');
  assert.equal(db.tables.workout_exercises[0].reps_high, W.session.exercises[0].reps_high);
});

/* The database's guarded discard. Where workout-session.js is on the branch this is the real client over the
   emulated workout_session; before that, a stand-in with the same contract: any change at all moves the revision. */
const REAL_GUARD = fs.existsSync(path.join(ROOT, 'workout-session.js'));
function withGuard(W, db) {
  if (REAL_GUARD) { db.sessionRpc = true; return W; }
  const mine = (id) => db.tables.workouts.find((w) => w.id === id);
  const rev = (id) => { const p = db.project('workouts', mine(id), '*, workout_exercises(*, workout_sets(*))'); return JSON.stringify(p.row); };
  W.WorkoutSession = {
    settle: async () => {
      if (db.offline || db.guardDown) return { state: 'failed' };
      const w = db.tables.workouts.filter((x) => !x.completed && !x.parked_at).sort((x, y) => (x.created_at < y.created_at ? 1 : -1))[0];
      return { state: 'ok', active: w ? { id: w.id, rev: rev(w.id) } : null, parked: [] };
    },
    act: async (client, action, id, r) => {
      if (db.offline || db.guardDown) return 'failed';
      if (!mine(id)) return 'not_found';
      if (mine(id).completed) return 'finished';
      if (rev(id) !== r) return 'changed';
      db.tables.workouts = db.tables.workouts.filter((w) => w.id !== id); db.cascade();
      return 'discarded';
    },
  };
  return W;
}
// The next open of the app on the same phone, long after the save stopped (the wait has its own test).
function reopened(W, db) {
  const Y = sheetPage(db), get = W.localStorage.getItem;
  Y.localStorage = { ...W.localStorage, getItem: (k) => { const v = get(k); return v && k.startsWith('wkt_rx_') ? JSON.stringify({ ...JSON.parse(v), at: 1 }) : v; } };
  return Y;
}
const directDeletes = (db) => db.calls.filter((c) => c.op === 'delete').length;
const lose = { message: 'Failed to fetch' };

// A connection that dies at the n-th save. `arrived`: the database has that row, only the answer is lost.
function cutAt(W, n, arrived) {
  const from = W.supabaseClient.from.bind(W.supabaseClient);
  let count = 0;
  const line = { dead: false, saves: () => count };
  W.supabaseClient.from = (t) => {
    const q = from(t), then = q.then, insert = q.insert;
    let isInsert = false;
    q.insert = (p) => { isInsert = true; return insert.call(q, p); };
    q.then = (ok, no) => {
      if (line.dead) return Promise.resolve({ data: null, error: lose }).then(ok, no);
      if (isInsert && ++count === n) { line.dead = true; if (arrived) then.call(q, () => {}, no); return Promise.resolve({ data: null, error: lose }).then(ok, no); }
      return then.call(q, ok, no);
    };
    return q;
  };
  return line;
}

test('sheet: a Start cut off at any save, before or after it arrived, becomes exactly the confirmed workout', async () => {
  const probe = sheetPage(new FakeDB());
  const all = cutAt(probe, 0);
  const shown = (await probe.show()).resolve(45, null, null);
  await probe.press(await probe.show(), 45);
  assert.ok(all.saves() > 12);
  for (const guard of [false, true]) for (const arrived of [false, true]) for (let n = 1; n <= all.saves(); n++) {
    const at = `save ${n}, arrived ${arrived}, guard ${guard}`;
    // Tapping Start again on the same page.
    const db = new FakeDB(), W = sheetPage(db);
    if (guard) withGuard(W, db);
    const sheet = await W.show(), line = cutAt(W, n, arrived);
    assert.notEqual((await W.press(sheet, 45)).ok, true, at);
    line.dead = false;
    assert.equal((await W.press(sheet, 45)).ok, true, at);
    assert.equal(db.tables.workouts.length, 1, at);
    assert.deepEqual(savedRows(db), listed(shown.result), at);
    assert.equal(db.tables.workout_exercises.length, shown.result.exercises.length, at);
    assert.equal(directDeletes(db), 0, at);
    // The app closed there instead: whatever was saved is finished by the next open, on the same phone.
    const db2 = new FakeDB(), X = sheetPage(db2);
    if (guard) withGuard(X, db2);
    cutAt(X, n, arrived);
    await X.press(await X.show(), 45);
    const Y = reopened(X, db2);
    if (guard) withGuard(Y, db2);
    await Y.checkActiveWorkout();
    if (n > 1 || arrived) {
      assert.equal(db2.tables.workouts.length, 1, at);
      assert.deepEqual(savedRows(db2), listed(shown.result), at + ', reopened');
      assert.equal(Y.currentWorkout.id, db2.tables.workouts[0].id);
    } else assert.equal(db2.tables.workouts.length, 0, at);
    assert.equal(directDeletes(db2), 0, at);
  }
});

test('sheet: trying again with another length: replaced where the database can do it safely, otherwise the first one opens and says so', async () => {
  const run = async (guard) => {
    const db = new FakeDB(), W = sheetPage(db);
    if (guard) withGuard(W, db);
    const sheet = await W.show(), line = cutAt(W, 5, false);
    const first = await W.press(sheet, 45);
    assert.match(first.message, /Only part of your workout was saved/);
    line.dead = false;
    assert.equal((await W.press(sheet, 30)).ok, true);
    assert.equal(db.tables.workouts.length, 1);
    assert.equal(directDeletes(db), 0);
    return { db, W, sheet };
  };
  const safe = await run(true);
  assert.deepEqual(savedRows(safe.db), listed(safe.sheet.resolve(30, null, null).result));
  assert.deepEqual(safe.W.__toasts, []);
  const older = await run(false);
  assert.deepEqual(savedRows(older.db), listed(older.sheet.resolve(45, null, null).result), 'whole, never a mix of the two');
  assert.match(older.W.__toasts[0], /already open, so we opened it/);
});

test('sheet: a refused save removes the half-saved workout at once where that is safe', async () => {
  const db = new FakeDB(), W = withGuard(sheetPage(db), db);
  const sheet = await W.show();
  db.fail('workout_sets', 'insert', { code: '42501', message: 'refused' });
  const out = await W.press(sheet, 45);
  assert.match(out.message, /couldn’t save your workout/);
  assert.equal(db.tables.workouts.length + db.tables.workout_exercises.length + db.tables.workout_sets.length, 0);
  assert.equal(W.currentWorkout, null);
});

test('sheet: the cleanup never removes a workout that anyone has used or changed, at any moment', async () => {
  const change = {
    'a set logged': (db) => Object.assign(db.tables.workout_sets[0], { reps: 8, completed: true }),
    'reps typed, not ticked': (db) => { db.tables.workout_sets[0].reps = 8; },
    'a weight changed': (db) => { db.tables.workout_sets[0].weight_lbs = 95; },
    'an exercise swapped': (db) => { db.tables.workout_exercises[0].exercise_name = 'Something Else'; },
    'an exercise added': (db) => { db.tables.workout_exercises.push({ id: 'added', workout_id: db.tables.workouts[0].id, exercise_name: 'Curl', order_index: 40 }); },
    'a note on an exercise': (db) => { db.tables.workout_exercises[0].notes = 'slow'; },
    'finished': (db) => { db.tables.workouts[0].completed = true; },
    'parked': (db) => { db.tables.workouts[0].parked_at = '2026-12-30T00:00:00Z'; },
  };
  for (const [what, edit] of Object.entries(change)) for (const when of ['before', 'between']) {
    const db = new FakeDB(), W = withGuard(sheetPage(db), db);
    const sheet = await W.show(), line = cutAt(W, 6, false);
    await W.press(sheet, 45);
    line.dead = false;
    const w = db.tables.workouts[0], list = W.startedList(w.id).list;
    const touch = () => { edit(db); if (REAL_GUARD) w.session_rev = (w.session_rev || 0) + 1; };
    if (when === 'before') touch();
    else {      // after the rows were read, before the discard reaches the database
      const act = W.WorkoutSession.act;
      W.WorkoutSession = { ...W.WorkoutSession, act: (...a) => { touch(); return act(...a); } };
    }
    assert.notEqual(await W.removeUntouchedStart(w.id, list), 'gone', what + ' ' + when);
    assert.ok(db.tables.workouts.includes(w), what + ' ' + when);
    assert.equal(directDeletes(db), 0);
  }
});

test('sheet: an unreachable database is never read as one without the guard', async () => {
  const db = new FakeDB(), W = withGuard(sheetPage(db), db);
  const sheet = await W.show(), line = cutAt(W, 5, false);
  await W.press(sheet, 45);
  line.dead = false;
  const before = JSON.stringify(db.tables);
  W.WorkoutSession = { ...W.WorkoutSession, settle: async () => ({ state: 'failed' }) };
  const out = await W.press(sheet, 30);
  assert.notEqual(out.ok, true);
  assert.match(out.message, /couldn’t check for an unfinished workout/);
  assert.equal(JSON.stringify(db.tables), before, 'nothing removed, nothing added');
  assert.ok(W.startedList(db.tables.workouts[0].id), 'and it can still be finished');
});

test('sheet: a save that arrives late lands on the same row, never beside it', async () => {
  const db = new FakeDB(), W = sheetPage(db);
  const from = W.supabaseClient.from.bind(W.supabaseClient), late = [];
  // Every fourth save fails for the page and reaches the database only later.
  let n = 0;
  W.supabaseClient.from = (t) => {
    const q = from(t), insert = q.insert;
    q.insert = (p) => {
      if (++n % 4) return insert.call(q, p);
      late.push([t, p]);
      const lost = { select: () => lost, single: () => lost, then: (ok, no) => Promise.resolve({ data: null, error: lose }).then(ok, no) };
      return lost;
    };
    return q;
  };
  const sheet = await W.show();
  for (let i = 0; i < 30 && !W.currentWorkout; i++) await W.press(sheet, 45);
  while (W.startedList(db.tables.workouts[0].id)) await W.checkActiveWorkout();
  assert.ok(late.length > 3);
  for (const [t, p] of late) await from(t).insert(p);
  assert.equal(db.tables.workouts.length, 1);
  assert.deepEqual(savedRows(db), listed(sheet.resolve(45, null, null).result));
});

test('sheet: the first save turns up just as the retry is sent: still one workout', async () => {
  const db = new FakeDB(), W = sheetPage(db);
  const sheet = await W.show();
  const from = W.supabaseClient.from.bind(W.supabaseClient);
  let first = null;
  W.supabaseClient.from = (t) => {
    const q = from(t), insert = q.insert;
    q.insert = (p) => {
      if (t !== 'workouts') return insert.call(q, p);
      if (first) { from(t).insert(first).then(() => {}); return insert.call(q, p); }
      first = p;
      const lost = { select: () => lost, single: () => lost, then: (ok, no) => Promise.resolve({ data: null, error: lose }).then(ok, no) };
      return lost;
    };
    return q;
  };
  assert.notEqual((await W.press(sheet, 45)).ok, true);
  assert.equal(db.tables.workouts.length, 0);
  assert.equal((await W.press(sheet, 45)).ok, true);
  assert.equal(db.tables.workouts.length, 1);
  assert.deepEqual(savedRows(db), listed(sheet.resolve(45, null, null).result));
});

test('sheet: a Start that never arrived does not write into the same session started on another phone', async () => {
  const db = new FakeDB(), W = sheetPage(db);
  const line = cutAt(W, 1, false);
  await W.press(await W.show(), 45);
  line.dead = false;
  db.tables.workouts.push({ id: 'theirs', user_id: USER, name: 'Session', completed: false, created_at: db.now(), program_slug: 'muscle_gain', session_key: 'full_a', mode: 'progression' });
  const before = writeCount(db);
  await W.checkActiveWorkout();
  assert.equal(W.currentWorkout.id, 'theirs');
  assert.equal(writeCount(db), before);
});

test('sheet: two pages finishing the same Start at once, after its marker ran out, add nothing twice', async () => {
  const h = await halfSaved(1);
  const Q = sheetPage(h.db);
  Q.localStorage = h.P.localStorage;
  await Promise.all([h.P.checkActiveWorkout(), Q.checkActiveWorkout()]);
  await h.P.checkActiveWorkout();
  assert.deepEqual(savedRows(h.db), h.whole);
});

test('sheet: two phones press Start in the same moment: one workout where the database can remove the empty one', async () => {
  for (const guard of [true, false]) {
    const db = new FakeDB(), A = sheetPage(db), B = sheetPage(db);
    if (guard) { withGuard(A, db); withGuard(B, db); }
    const [a, b] = [await A.show(), await B.show()];
    // Both have checked; neither workout exists yet.
    const out = await Promise.all([A.press(a, 45), B.press(b, 30)]);
    assert.ok(out.every((o) => o.ok), 'both people see a workout');
    assert.equal(directDeletes(db), 0);
    if (guard) {
      assert.equal(db.tables.workouts.length, 1);
      assert.deepEqual(savedRows(db), listed(a.resolve(45, null, null).result), 'the first one, whole');
      assert.equal(A.currentWorkout.id, B.currentWorkout.id);
    } else assert.equal(db.tables.workouts.length, 2, 'the known limit until workout_session is applied: nothing is deleted to hide it');
  }
});

test('sheet: a second tab cannot start while the first is saving; the lock ends with it', async () => {
  const db = new FakeDB(), A = sheetPage(db), B = sheetPage(db);
  let held = false;
  const locks = { request: async (name, o, fn) => { if (held) return fn(null); held = true; try { return await fn({ name }); } finally { held = false; } } };
  A.navigator.locks = B.navigator.locks = locks;
  B.localStorage = A.localStorage;
  const [a, b] = [await A.show(), await B.show()];
  const [first, second] = await Promise.all([A.press(a, 45), B.press(b, 30)]);
  assert.equal(first.ok, true);
  assert.match(second.message, /already starting in another tab/);
  assert.equal(db.tables.workouts.length, 1);
  assert.equal((await B.press(b, 30)).ok, true, 'free again: the second tab opens the one workout');
  assert.equal(db.tables.workouts.length, 1);
});

test('sheet: signed out in the middle of a Start, then signed in again: finished once, and never for someone else', async () => {
  const db = new FakeDB(), W = sheetPage(db);
  const sheet = await W.show();
  const expired = { code: 'PGRST303', message: 'JWT expired' };
  let n = 0;
  const from = W.supabaseClient.from.bind(W.supabaseClient);
  W.supabaseClient.from = (t) => { const q = from(t), then = q.then; q.then = (ok, no) => (++n > 9 ? Promise.resolve({ data: null, error: expired }).then(ok, no) : then.call(q, ok, no)); return q; };
  assert.notEqual((await W.press(sheet, 45)).ok, true);
  const back = reopened(W, db);
  await back.checkActiveWorkout();
  assert.equal(db.tables.workouts.length, 1);
  assert.deepEqual(savedRows(db), listed(sheet.resolve(45, null, null).result));
  // The unanswered id of one account is not reused by another on the same phone.
  const other = sheetPage(new FakeDB()); other.localStorage = W.localStorage;
  W.rememberStart('new', [], { id: '11111111-1111-4111-8111-111111111111', user: 'someone-else' });
  assert.notEqual(other.newWorkoutId().id, '11111111-1111-4111-8111-111111111111');
});

test('sheet: no workout and no timer before Start; finishing a cut-off Start begins the timer then', async () => {
  const db = new FakeDB(), W = sheetPage(db), keys = [];
  const set = W.localStorage.setItem;
  W.localStorage.setItem = (k, v) => { keys.push(k); set(k, v); };
  const sheet = await W.show();
  [30, 45, 60, 90].forEach((m) => sheet.resolve(m, null, null));
  assert.equal(writeCount(db), 0);
  assert.deepEqual(keys, []);
  const line = cutAt(W, 6, false);
  await W.press(sheet, 45);
  const id = db.tables.workouts[0].id;
  set('wkt_start_' + id, Date.now() - 3600e3);       // cut off an hour ago
  line.dead = false;
  await W.checkActiveWorkout();
  if (!db.tables.workouts[0].last_activity_at) assert.ok(Date.now() - Number(W.localStorage.getItem('wkt_start_' + id)) < 5000);
});

/* ── Train's length buttons: the same Start, with nothing skipped ───────── */

// The next-up card with real elements where the card needs them.
async function trainPage(db, opts = {}) {
  const W = sheetPage(db, opts);
  const at = {};
  const el = (id) => at[id] || (at[id] = { id, innerHTML: '', textContent: '', hidden: false, disabled: false, style: {}, attrs: {}, focus() {},
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } });
  const get = W.document.getElementById;
  W.document.getElementById = (id) => (/^(recommended|len)/.test(id) ? el(id) : get(id));
  W.resolveProgramAccess = () => ({ allowed: true });
  W.loadPurchaseRowsOnce = async () => [];
  W.sheets = [];
  W.SessionSetup = { ...W.SessionSetup, open: (cfg) => { W.sheets.push(cfg); return true; } };
  const slug = opts.slug || 'muscle_gain', from = W.supabaseClient.from.bind(W.supabaseClient);
  W.supabaseClient.from = (t) => {
    if (t !== 'user_programs') return from(t);
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { schedule_keys: [opts.key || 'full_a'], current_index: 0 } }) };
    return q;
  };
  W.PROGRAM_SCHEDULES = { ...W.PROGRAM_SCHEDULES, [slug]: W.PROGRAM_SCHEDULES[slug] || {} };
  await W.renderActiveProgramSession({ active_program: slug, training_days: 3 });
  W.card = at;
  W.tap = () => W.startRecommended(slug, opts.key || 'full_a');
  W.chosen = () => { const c = vm.runInContext('trainCard', W); return c && c.choice.result; };
  return W;
}

test('Train: four buttons, the usual length first, a new preview at once, nothing written until Start', async () => {
  const db = new FakeDB(), W = await trainPage(db, { usual: 45 });
  const html = () => W.card.recommendedLength.innerHTML;
  assert.equal((html().match(/class="len-chip/g) || []).length, 4);
  assert.match(html(), /is-on" data-min="45" aria-pressed="true"/);
  assert.match(html(), /About 44 min<\/span> · 4 exercises · your usual length/);
  W.pickWorkoutLength(30);
  assert.match(W.card.lenPreview.innerHTML, /About 29 min<\/span> · 3 exercises · today only/);
  assert.match(W.card.lenPreview.innerHTML, /Barbell Row · 3 sets/);
  assert.equal(writeCount(db), 0);
  assert.equal(W.localStorage.getItem('wkt_rx_new'), null);
  const shown = W.chosen();
  await W.tap();
  assert.equal(W.sheets.length, 0, 'no second screen');
  assert.equal(db.tables.workouts.length, 1);
  assert.deepEqual(savedRows(db), listed(shown));
  assert.equal(W.storedWorkoutLength(db.tables.workouts[0].id), 30);
  assert.ok(!db.calls.some((c) => c.table === 'profiles'), 'the usual length is not touched');
  assert.match((await trainPage(new FakeDB(), { usual: 45 })).card.recommendedLength.innerHTML, /data-min="45" aria-pressed="true"/);
});

test('Train: every Program workout at every length starts exactly as the card shows it', async () => {
  let n = 0;
  for (const [slug, program] of Object.entries(CURRENT)) for (const [key, s] of Object.entries(program.sessions)) {
    const plan = s.plan || (NEW_PLANS.PLANS[slug] || {})[key];
    if (!plan) continue;
    for (const min of [30, 45, 60, 90]) {
      const db = new FakeDB(), W = await trainPage(db, { slug, key, session: { session_name: key, programRoutineId: 'pr', exercises: s.exercises, lengthPlan: plan } });
      W.pickWorkoutLength(min);
      const c = vm.runInContext('trainCard', W);
      if (key === 'mobility_recovery' && min === 90) { assert.notEqual(c.min, 90, 'a length that is not real cannot be picked'); continue; }
      assert.equal(c.min, min);
      assert.ok(c.choice.result.estimateSec <= min * 60, `${slug}/${key} @${min}`);
      await W.tap();
      assert.deepEqual(savedRows(db), listed(c.choice.result), `${slug}/${key} @${min}`);
      n++;
    }
  }
  assert.ok(n > 200, String(n));
});

test('Train: the buttons skip no check: access, open workout, unknown answer, a changed Program, a second tab, a double tap', async () => {
  const none = (db, W, text) => { assert.equal(writeCount(db), 0); assert.match(W.card.lenAlert.textContent, text); };
  { const db = new FakeDB(), W = await trainPage(db); W.access = { allowed: false, reason: 'no_access' }; await W.tap(); assert.equal(writeCount(db), 0); assert.ok(W.card.lenAlert.textContent); }
  { const db = new FakeDB(), W = await trainPage(db); db.fail('workouts', 'select', { message: 'offline' }); await W.tap(); none(db, W, /couldn’t check for an unfinished workout/); }
  { // someone else's Start got there first: that workout opens
    const db = new FakeDB(), W = await trainPage(db);
    db.tables.workouts.push({ id: 'theirs', user_id: USER, name: 'Other', completed: false, created_at: db.now(), program_slug: 'muscle_gain', session_key: 'full_b', mode: 'progression' });
    await W.tap(); assert.equal(writeCount(db), 0); assert.equal(W.currentWorkout.id, 'theirs'); }
  { const db = new FakeDB(), W = await trainPage(db);
    W.session = { ...W.session, exercises: W.session.exercises.map((e, i) => (i ? e : { ...e, reps_high: e.reps_high + 1 })) };
    W.pickWorkoutLength(45);
    await W.tap(); none(db, W, /just updated/);
    assert.equal(vm.runInContext('trainCard', W).min, 45, 'the length stays');
    await W.tap(); assert.deepEqual(savedRows(db), listed(W.chosen())); }
  { const db = new FakeDB(), W = await trainPage(db); W.navigator.locks = { request: async (n, o, fn) => fn(null) }; await W.tap(); none(db, W, /another tab/); }
  { const db = new FakeDB(), W = await trainPage(db); await Promise.all([W.tap(), W.tap(), W.tap()]); assert.equal(db.tables.workouts.length, 1); }
});

test('Train: cut off mid-Start, the card says so, and Start again finishes the one workout', async () => {
  for (const guard of [false, true]) for (const arrived of [false, true]) for (const n of [1, 2, 6, 14]) {
    const db = new FakeDB(), W = await trainPage(db);
    if (guard) withGuard(W, db);
    W.pickWorkoutLength(45);
    const shown = W.chosen(), line = cutAt(W, n, arrived), at = `save ${n} ${arrived} ${guard}`;
    await W.tap();
    assert.match(W.card.lenAlert.textContent, /Check your connection/, at);
    line.dead = false;
    await W.tap();
    assert.equal(db.tables.workouts.length, 1, at);
    assert.deepEqual(savedRows(db), listed(shown), at);
    assert.equal(directDeletes(db), 0, at);
  }
});

test('Train: a place or equipment still to choose, or no setup yet, goes to the sheet on the chosen length', async () => {
  const db = new FakeDB(), W = await trainPage(db);
  W.pickWorkoutLength(30);
  vm.runInContext("trainCard.setup.setups = [{ id: 'gym' }, { id: 'home' }]", W);
  await W.tap();
  assert.equal(W.sheets.length, 1);
  assert.equal(W.sheets[0].preferred, 30);
  assert.equal(writeCount(db), 0);
  vm.runInContext('trainCard = null', W);
  await W.tap();
  assert.equal(W.sheets.length, 2);
  // A workout whose lengths are not stored yet keeps the plain card, and the sheet explains.
  const one = await trainPage(new FakeDB(), { slug: 'home_strength' });
  assert.equal(one.card.recommendedLength.innerHTML, '');
  await one.tap();
  assert.equal(one.sheets.length, 1);
});

test('sheet: no Start code deletes a workout directly', () => {
  const page = read('workout.html');
  const start = page.slice(page.indexOf('async function startProgramSession('), page.indexOf('async function atomicProgramStart('));
  assert.ok(start.includes('removeUntouchedStart'));
  assert.doesNotMatch(start, /\.delete\(/);
});

test('sheet: app closed in the middle of a Start: the next open finishes the confirmed workout, unless something was logged', async () => {
  const start = async () => {
    const db = new FakeDB();
    const W = sheetPage(db);
    await W.press(await W.show(), 45);
    const whole = savedRows(db);
    // Only the first exercise and one of its sets had been saved.
    const first = db.tables.workout_exercises[0];
    db.tables.workout_exercises = [first];
    db.tables.workout_sets = [db.tables.workout_sets[0]];
    const kept = JSON.stringify({ at: 1, list: W.todaysSession(W.session, 45, []).exercises });
    return { db, whole, kept, id: db.tables.workouts[0].id };
  };
  const a = await start();
  const A = sheetPage(a.db);
  A.localStorage.setItem('wkt_rx_' + a.id, a.kept);
  await A.checkActiveWorkout();
  assert.deepEqual(savedRows(a.db), a.whole);
  assert.equal(A.exercises.length, a.whole.length);
  assert.equal(A.localStorage.getItem('wkt_rx_' + a.id), null);
  const b = await start();
  b.db.tables.workout_sets[0].completed = true;
  const B = sheetPage(b.db);
  B.localStorage.setItem('wkt_rx_' + b.id, b.kept);
  await B.checkActiveWorkout();
  assert.equal(savedRows(b.db).length, 1, 'logged work is never rearranged');
});

test('sheet: the save arrived but its answer was lost: the retry gives exactly one workout, the one confirmed last', async () => {
  // Another length needs the first workout removed, which only a database with the guard can do safely.
  for (const [again, guard] of [[45, true], [90, true], [45, false]]) {
    const db = new FakeDB();
    const W = sheetPage(db);
    if (guard) withGuard(W, db);
    const sheet = await W.show();
    const from = W.supabaseClient.from.bind(W.supabaseClient);
    let lose = true;
    W.supabaseClient.from = (t) => {
      const q = from(t);
      if (t === 'workouts' && lose) {
        const insert = q.insert;
        q.insert = (p) => { const r = insert.call(q, p), then = r.then.bind(r); lose = false;
          r.then = (ok, no) => then(() => ok({ data: null, error: { message: 'Failed to fetch' } }), no); return r; };
      }
      return q;
    };
    assert.notEqual((await W.press(sheet, 45)).ok, true);
    assert.equal(db.tables.workouts.length, 1, 'it did arrive');
    const shown = sheet.resolve(again, null, null);
    assert.equal((await W.press(sheet, again)).ok, true);
    assert.equal(db.tables.workouts.length, 1);
    assert.deepEqual(savedRows(db), listed(shown.result));
    assert.equal(W.storedWorkoutLength(db.tables.workouts[0].id), again);
    assert.equal(W.__toasts.length, 0, 'the retry is not reported as an unfinished workout');
    assert.equal(W.localStorage.getItem('wkt_rx_new'), null, 'nothing is left pending');
  }
});

// A workout whose Start stopped after two exercises, as another page would find it.
async function halfSaved(at) {
  const db = new FakeDB();
  const W = sheetPage(db);
  await W.press(await W.show(), 45);
  const whole = savedRows(db);
  const keep = db.tables.workout_exercises.slice(0, 2).map((e) => e.id);
  const rest = { workout_exercises: db.tables.workout_exercises.slice(2), workout_sets: db.tables.workout_sets.filter((s) => !keep.includes(s.workout_exercise_id)) };
  db.tables.workout_exercises = db.tables.workout_exercises.slice(0, 2);
  db.tables.workout_sets = db.tables.workout_sets.filter((s) => keep.includes(s.workout_exercise_id));
  const id = db.tables.workouts[0].id, P = sheetPage(db);
  const record = (when) => P.localStorage.setItem('wkt_rx_' + id, JSON.stringify({ at: when, list: W.todaysSession(W.session, 45, []).exercises }));
  record(at);
  return { db, P, id, whole, rest, record };
}

test('sheet: a page opened while the workout is still being saved elsewhere waits for it and adds nothing', async () => {
  const h = await halfSaved(Date.now());
  let waits = 0;
  h.P.setTimeout = (fn) => {
    // Two more exercises arrive, each renewing the record, and then the other page is done.
    if (++waits < 4) h.record(Date.now());
    else { h.db.tables.workout_exercises.push(...h.rest.workout_exercises); h.db.tables.workout_sets.push(...h.rest.workout_sets); h.P.localStorage.removeItem('wkt_rx_' + h.id); }
    fn(); return 0;
  };
  const before = writeCount(h.db);
  await h.P.checkActiveWorkout();
  assert.equal(waits, 4);
  assert.equal(writeCount(h.db), before);
  assert.deepEqual(savedRows(h.db), h.whole);
  assert.equal(h.P.exercises.length, h.whole.length, 'and shows the whole workout');
});

test('sheet: when the saved exercises cannot be read, nothing is added; the next open finishes it', async () => {
  const h = await halfSaved(1);
  const before = writeCount(h.db);
  h.db.fail('workout_exercises', 'select', { message: 'offline' }, 9);
  await h.P.checkActiveWorkout();
  assert.equal(writeCount(h.db), before);
  h.db.faults = [];
  await h.P.checkActiveWorkout();
  assert.deepEqual(savedRows(h.db), h.whole);
});

test('sheet: trying again never removes a workout that has been trained in since', async () => {
  for (const finish of [false, true]) {
    const db = new FakeDB();
    const W = sheetPage(db);
    const sheet = await W.show();
    db.fail('workout_sets', 'insert', { message: 'offline' });
    db.fail('workouts', 'delete', { message: 'offline' });
    await W.press(sheet, 45);
    const w = db.tables.workouts[0];
    // Another phone opened it, logged a set, and maybe finished.
    db.tables.workout_sets.push({ id: 's-1', workout_exercise_id: db.tables.workout_exercises[0].id, set_number: 1, reps: 8, weight_lbs: 100, completed: true });
    w.completed = finish;
    await W.press(sheet, 45);
    assert.ok(db.tables.workouts.includes(w), 'still there');
    assert.ok(db.tables.workout_sets.some((s) => s.id === 's-1'));
    assert.equal(db.tables.workouts.length, finish ? 2 : 1, finish ? 'a new one starts beside the finished one' : 'the open one is opened');
  }
});

test('sheet: while a workout is being saved, no other Start on the page can run', async () => {
  const db = new FakeDB();
  const W = sheetPage(db);
  const sheet = await W.show();
  W.__elements.workoutNameInput = { value: 'Quick' };
  const starting = W.press(sheet, 45);
  await W.startWorkout();
  await W.startRecommended('muscle_gain', 'full_a');
  await starting;
  assert.equal(db.tables.workouts.length, 1);
  assert.equal(W.currentWorkout.name.startsWith('Session'), true);
  assert.equal(W.__toasts.length, 2);
});

/* ── Workout auto-close: the real workout page over the emulated workout_session ─────────── */

function sessionPage(db) {
  const W = makePage('workout.html', db);
  vm.runInContext('currentUser = { id: "' + USER + '" }; sessionPageReady = true;', W);
  W.exerciseLibrary = [BENCH, ROW];
  W.showActiveView = () => {}; W.showStartView = () => {}; W.renderExercises = () => {};
  W.loadProgressionSteps = async () => [];
  W.whLocalDate = () => '2026-12-29';
  W.authorizeProgramSession = async () => ({ allowed: true, session: { session_name: 'Session', exercises: [
    { name: BENCH.name, exercise_id: BENCH.id, reps_low: 8, reps_high: 12, sets: 3 }] } });
  W.programGuidanceEligible = () => false;
  W.checkLivePr = () => {}; W.confirm = () => true;
  W.__sheets = [];
  W.MMSheet = { open: (el) => W.__sheets.push('open ' + el.id), close: (el) => W.__sheets.push('close ' + el.id), isOpen: () => false };
  return W;
}
const asked = (W) => W.__sheets.filter((s) => s === 'open sessionModal').length;
const openOne = async (db, idleHours) => {
  const W = sessionPage(db);
  await W.startProgramSession('muscle_gain', 'push_a', 'progression');
  const w = db.tables.workouts[0];
  w.idleHours = idleHours; w.session_rev = 1; w.parked_at = w.parked_at || null;
  Object.assign(db.tables.workout_sets[0], { reps: 9, completed: true });
  return w;
};
const creditWrites = (db) => db.calls.filter((c) => ['personal_records', 'user_programs'].includes(c.table) && c.op !== 'select').length +
  db.calls.filter((c) => c.table === 'workouts' && c.op === 'update' && c.keys.includes('completed')).length;

test('auto-close: under 3 hours the workout simply reopens', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 2.9);
  const W = sessionPage(db); await W.checkActiveWorkout();
  assert.equal(W.currentWorkout.id, w.id); assert.equal(asked(W), 0);
});

test('auto-close: at 3 hours it asks, and the timer shows training time without the gap', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 5);
  const W = sessionPage(db); await W.checkActiveWorkout();
  assert.equal(W.currentWorkout.id, w.id); assert.equal(asked(W), 1);
  const mins = (Date.now() - Number(W.localStorage.getItem('wkt_start_' + w.id))) / 60000;
  assert.ok(Math.abs(mins - 30) < 1, 'not 330 minutes: ' + mins);
  assert.equal(w.parked_at || null, null); assert.equal(creditWrites(db), 0);
  await W.resumeSession();
  assert.equal(w.idleHours, 0, 'the idle clock restarts'); assert.equal(W.currentWorkout.id, w.id);
});

test('auto-close: Save keeps every set as incomplete, with no record, Program move or finish', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 5);
  db.tables.workout_sets.forEach((s) => Object.assign(s, { reps: 12, completed: true }));   // 3 of 3 done
  const sets = JSON.stringify(db.tables.workout_sets);
  const W = sessionPage(db); await W.checkActiveWorkout(); await W.saveSessionIncomplete();
  assert.ok(w.parked_at); assert.equal(w.completed, false);
  assert.equal(JSON.stringify(db.tables.workout_sets), sets);
  assert.equal(creditWrites(db), 0); assert.equal(W.location.href, 'workout.html');
  assert.equal(W.currentWorkout, null);
});

test('auto-close: after 12 hours it is parked, the page is free, and a new workout starts beside it', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 12);
  const W = sessionPage(db); await W.startProgramSession('muscle_gain', 'pull_a', 'progression');
  assert.ok(w.parked_at); assert.equal(w.completed, false); assert.equal(asked(W), 0);
  assert.equal(db.tables.workouts.length, 2); assert.notEqual(W.currentWorkout.id, w.id);
  assert.equal(db.tables.workout_sets.filter((s) => s.completed).length, 1, 'the earlier set is still there');
  assert.ok(W.__toasts.some((t) => /saved as incomplete/.test(t))); assert.equal(creditWrites(db), 0);
});

test('auto-close: a parked workout is no history for progression or the beginner ramp', async () => {
  const db = new FakeDB({ sessionRpc: true, prescriptionColumn: true }); const w = await openOne(db, 13);
  db.tables.workout_sets.forEach((s) => Object.assign(s, { reps: 12, weight_lbs: 50, completed: true }));
  const W = sessionPage(db); await W.checkActiveWorkout();
  const ex = { id: 'probe', name: BENCH.name, exercise_id: BENCH.id, customId: null, sets: [], reps_low: 8, reps_high: 12, target_sets: 3 };
  await Promise.all([W.loadLastPerf(ex), W.loadExerciseHistory(ex)]);
  assert.equal((ex.history || []).length, 0); assert.equal(ex.last_weight == null, true);
  assert.equal(RampExposure.evaluate(Object.assign({}, w, { exercises: [] }), { programSlug: 'muscle_gain', sessionKeys: ['push_a'] }).reason, 'not_completed');
  w.completed = true; await W.loadExerciseHistory(ex);
  assert.equal(ex.history.length, 1, 'the same sets count once the person resumes and finishes');
});

test('auto-close: starting a different workout asks first; Save then goes on to it', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0.5);
  const W = sessionPage(db); W.location.href = 'https://musclemotivation.fit/workout.html?program=muscle_gain&session=pull_a';
  await W.startProgramSession('muscle_gain', 'pull_a', 'progression');
  assert.equal(asked(W), 1); assert.equal(db.tables.workouts.length, 1, 'nothing started yet');
  W.location.href = 'https://musclemotivation.fit/workout.html?program=muscle_gain&session=pull_a';
  await W.saveSessionIncomplete();
  assert.ok(w.parked_at); assert.match(W.location.href, /session=pull_a/);
  const T = sessionPage(db); await T.startProgramSession('muscle_gain', 'pull_a', 'progression');
  assert.equal(db.tables.workouts.length, 2);
});

test('auto-close: reloading the page of the open session never asks about it', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0.5);
  const W = sessionPage(db); await W.startProgramSession('muscle_gain', 'push_a', 'progression');
  assert.equal(asked(W), 0); assert.equal(W.currentWorkout.id, w.id); assert.equal(db.tables.workouts.length, 1);
});

test('auto-close: a legacy workout is asked about however old, never parked by itself', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, null);
  const W = sessionPage(db); await W.checkActiveWorkout();
  assert.equal(asked(W), 1); assert.equal(w.parked_at || null, null);
});

test('auto-close: Discard needs its own confirmation, and Cancel returns to the choice', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 5);
  const W = sessionPage(db); await W.checkActiveWorkout();
  await W.openSessionDiscard(); assert.equal(db.tables.workouts.length, 1);
  W.closeDiscardModal(); assert.equal(asked(W), 2); assert.equal(db.tables.workouts.length, 1);
  await W.openSessionDiscard(); await W.discardWorkout(); assert.equal(db.tables.workouts.length, 0);
});

test('auto-close: a choice made on stale information changes nothing', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 5);
  const W = sessionPage(db); await W.checkActiveWorkout();
  w.session_rev = 9; w.idleHours = 0;                          // another device logged a set meanwhile
  await W.saveSessionIncomplete();
  assert.equal(w.parked_at || null, null); assert.equal(W.currentWorkout.id, w.id);
  assert.ok(W.__toasts.some((t) => /just changed/.test(t)));
});

test('auto-close: offline, sets wait on the page; Save and Finish refuse until they are sent', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout();
  const s = W.exercises[0].sets[1];
  db.offline = true;
  await W.updateSet(s.id, 0, 1, 'reps', '10'); await W.toggleSet(s.id, 0, 1); await W.updateSet(s.id, 0, 1, 'reps', '11');
  const row = db.tables.workout_sets.find((x) => x.id === s.id);
  assert.equal(row.completed, false, 'nothing reached the server');
  await W.finishWorkout(); assert.equal(w.completed, false);
  W.askAboutSession(null); await W.saveSessionIncomplete(); assert.equal(w.parked_at || null, null);
  db.offline = false;
  assert.equal(await W.flushUnsentSets(), true);
  assert.deepEqual([row.reps, row.completed], [11, true], 'the latest values, once');
  const n = db.calls.length; await W.flushUnsentSets(); assert.equal(db.calls.length, n, 'nothing left to send');
});

test('auto-close: a workout finished elsewhere never costs this page its unsent sets', async () => {
  for (const door of ['saveSessionIncomplete', 'resumeSession', 'recheckSession']) {
    const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 5);
    const W = sessionPage(db); await W.checkActiveWorkout();
    const s = W.exercises[0].sets[1];
    db.fail('workout_sets', 'update', { code: '', message: 'Failed to fetch' });
    await W.updateSet(s.id, 0, 1, 'reps', '10');
    w.completed = true; vm.runInContext('sessionCheckedAt = 0;', W);
    db.fail('workout_sets', 'update', { code: '', message: 'Failed to fetch' }, 3);
    W.location.href = 'here';
    await W[door]();
    assert.equal(W.location.href, 'here', door + ' stays while a set is unsent');
    db.faults = [];
    await W.leaveSession();
    assert.equal(db.tables.workout_sets.find((x) => x.id === s.id).reps, 10, door);
    assert.equal(W.location.href, 'workout.html');
  }
});

test('auto-close: an expired sign-in keeps the set queued; edits are sent in order', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout();
  const s = W.exercises[0].sets[1];
  await W.flushUnsentSets();       // the page's own pass when it opened is over: the next send is this edit's
  db.fail('workout_sets', 'update', { code: 'PGRST301', message: 'JWT expired' });
  assert.equal(await W.writeSet(s.id, { reps: 8 }), false);
  await Promise.all([W.writeSet(s.id, { reps: 9 }), W.writeSet(s.id, { reps: 10 }), W.writeSet(s.id, { reps: 11, completed: true })]);
  const row = db.tables.workout_sets.find((x) => x.id === s.id);
  assert.deepEqual([row.reps, row.completed], [11, true]);
});

/* Independent review of 276ce33, finding 1: a set leaves the queue only when its own row came back updated. */
const setRow = (db, id) => db.tables.workout_sets.find((x) => x.id === id);
const opened = (W, id) => W.__sheets.filter((x) => x === 'open ' + id).length;

test('unsaved sets: a refused update stays queued, is shown, and blocks Save, Finish and leaving until resolved', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout();
  const s = W.exercises[0].sets[1];
  db.fail('workout_sets', 'update', { code: '23514', message: 'refused' });
  await W.updateSet(s.id, 0, 1, 'reps', '10');
  assert.equal(opened(W, 'unsavedModal'), 1);
  assert.match(W.__elements.unsavedList.innerHTML, /Dumbbell Bench Press, set 2: .*10/);
  const sent = db.calls.length; assert.equal(await W.flushUnsentSets(), false); assert.equal(db.calls.length, sent, 'never retried by itself');
  await W.finishWorkout(); assert.equal(w.completed, false);
  W.askAboutSession(null); await W.saveSessionIncomplete(); assert.equal(w.parked_at, null);
  W.location.href = 'here'; await W.leaveSession(); assert.equal(W.location.href, 'here');
  await W.retryUnsaved(); assert.equal(setRow(db, s.id).reps, 10);
  await W.finishWorkout(); assert.equal(w.completed, true);
});

test('unsaved sets: a corrected value is tried again without a tap', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout(); const s = W.exercises[0].sets[1];
  db.fail('workout_sets', 'update', { code: '22003', message: 'out of range' });
  await W.updateSet(s.id, 0, 1, 'reps', '99'); await W.updateSet(s.id, 0, 1, 'reps', '9');
  assert.equal(await W.flushUnsentSets(), true); assert.equal(setRow(db, s.id).reps, 9);
});

test('unsaved sets: a set removed elsewhere is not "saved"; Try Again adds it back once, under its own id', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout(); const s = W.exercises[0].sets[1];
  db.tables.workout_sets = db.tables.workout_sets.filter((x) => x.id !== s.id);
  await W.updateSet(s.id, 0, 1, 'reps', '10');
  assert.match(W.__elements.unsavedList.innerHTML, /removed on another device/);
  const n = db.calls.length; assert.equal(await W.flushUnsentSets(), false); assert.equal(await W.flushUnsentSets(), false);
  assert.equal(db.calls.length, n, 'no retry loop'); await W.finishWorkout(); assert.equal(w.completed, false);
  await W.retryUnsaved(); await W.retryUnsaved();
  assert.equal(db.tables.workout_sets.filter((x) => x.id === s.id).length, 1); assert.equal(setRow(db, s.id).reps, 10);
  assert.equal(await W.flushUnsentSets(), true);
});

test('unsaved sets: when the set cannot be added back it stays listed, and removing it is an explicit choice', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout(); const s = W.exercises[0].sets[1];
  db.tables.workout_sets = db.tables.workout_sets.filter((x) => x.id !== s.id);
  await W.updateSet(s.id, 0, 1, 'reps', '10');
  db.fail('workout_sets', 'insert', { code: '23503', message: 'exercise is gone' });
  await W.retryUnsaved(); assert.equal(await W.flushUnsentSets(), false);
  W.confirm = () => false; await W.dropUnsaved(); assert.equal(await W.flushUnsentSets(), false, 'declined: kept');
  W.confirm = () => true; db.offline = true; await W.dropUnsaved(); db.offline = false;
  assert.equal(await W.flushUnsentSets(), false, 'offline: kept, since the page cannot show the real workout');
  await W.dropUnsaved(); assert.equal(await W.flushUnsentSets(), true);
  assert.equal(W.exercises[0].sets.length, 2, 'the page shows what the server holds');
  await W.finishWorkout(); assert.equal(w.completed, true);
});

test('unsaved sets: an unreadable or wrong confirmation is no confirmation', async () => {
  for (const data of [null, 'ok', {}, [{ id: 'someone-else' }], [{ id: 'a' }, { id: 'b' }]]) {
    const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0);
    const W = sessionPage(db); await W.checkActiveWorkout(); const s = W.exercises[0].sets[1];
    const real = W.supabaseClient; const q = { update: () => q, eq: () => q, is: () => q, select: () => Promise.resolve({ data, error: null }) };
    W.supabaseClient = { from: () => q, rpc: real.rpc, auth: real.auth };
    assert.equal(await W.writeSet(s.id, { reps: 10 }), false, JSON.stringify(data));
    W.supabaseClient = real; assert.equal(await W.flushUnsentSets(), true); assert.equal(setRow(db, s.id).reps, 10);
  }
});

/* Roadmap §10.19 Stage 1: unsent sets survive closing the page. set-recovery.test.js covers the module itself. */
const { memoryStore } = require('./device-store.js');
const keptPage = (db, store) => {                      // a page of one phone; its storage outlives the page
  const W = sessionPage(db); W.DeviceStore.idbStore = () => store; W.__open = new Set();
  W.MMSheet = { open: (el) => { W.__sheets.push('open ' + el.id); W.__open.add(el.id); }, close: (el) => W.__open.delete(el.id), isOpen: (el) => W.__open.has(el.id) };
  return W;
};
const keptCount = async (store) => (await store.tx('readonly', (t) => t.list('set|'))).length;

test('kept sets: logged offline, app closed, reopened: shown at once, then saved, and the workout is still open', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0); const store = memoryStore();
  const W = keptPage(db, store); await W.checkActiveWorkout(); await W.flushUnsentSets(); const s = W.exercises[0].sets[1];
  db.offline = true;
  await W.updateSet(s.id, 0, 1, 'weight_lbs', '52.5'); await W.updateSet(s.id, 0, 1, 'reps', '10'); await W.toggleSet(s.id, 0, 1);
  assert.equal(await keptCount(store), 1); assert.match(W.__elements.syncStatus.innerHTML, /Pending Sync: 1 set kept on this phone/);
  assert.ok(W.__toasts.some((t) => /kept on this phone/.test(t))); assert.ok(!W.__toasts.some((t) => /Keep this page open/.test(t)));
  const V = keptPage(db, store); await V.checkActiveWorkout(); assert.equal(await keptCount(store), 1, 'reopened without a signal: still kept');
  db.offline = false;
  const X = keptPage(db, store); await X.checkActiveWorkout();
  const seen = X.exercises[0].sets[1]; assert.deepEqual([seen.weight_lbs, seen.reps, seen.completed], [52.5, 10, true]);
  assert.equal(await X.flushUnsentSets(), true); const row = setRow(db, s.id);
  assert.deepEqual([row.weight_lbs, row.reps, row.completed], [52.5, 10, true]);
  assert.equal(await keptCount(store), 0); assert.equal(w.completed, false); assert.match(X.__elements.syncStatus.innerHTML, />Saved</);
});

test('kept sets: 3 hours idle asks first; nothing is sent until the choice, then Resume, Save and Discard each do their part', async () => {
  for (const choice of ['resume', 'save', 'discard']) {
    const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0); const store = memoryStore();
    const V = keptPage(db, store); await V.checkActiveWorkout(); const s = V.exercises[0].sets[1];
    db.offline = true; await V.updateSet(s.id, 0, 1, 'reps', '10'); db.offline = false; w.idleHours = 5;
    const W = keptPage(db, store); await W.checkActiveWorkout(); await W.flushUnsentSets(true); await W.recheckSession(true);
    assert.equal(asked(W) >= 1, true); assert.equal(setRow(db, s.id).reps, null, 'held'); assert.equal(await keptCount(store), 1);
    if (choice === 'resume') { await W.resumeSession(); assert.equal(await W.flushUnsentSets(), true); assert.equal(w.parked_at || null, null); }
    if (choice === 'save') { await W.saveSessionIncomplete(); assert.ok(w.parked_at); assert.equal(w.completed, false); }
    if (choice === 'discard') { await W.openSessionDiscard(); await W.discardWorkout(); assert.equal(db.tables.workouts.length, 0); }
    else assert.equal(setRow(db, s.id).reps, 10, choice);
    assert.equal(await keptCount(store), 0, choice);
  }
});

test('kept sets: after 12 hours the workout is parked first; the late set joins it and it stays parked', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0); const store = memoryStore();
  const V = keptPage(db, store); await V.checkActiveWorkout(); const s = V.exercises[0].sets[1];
  db.offline = true; await V.updateSet(s.id, 0, 1, 'reps', '10'); db.offline = false; w.idleHours = 14;
  const W = keptPage(db, store); await W.checkActiveWorkout(); assert.ok(w.parked_at); assert.equal(W.currentWorkout, null);
  await W.flushUnsentSets(true);
  assert.equal(setRow(db, s.id).reps, 10); assert.ok(w.parked_at); assert.equal(w.completed, false); assert.equal(await keptCount(store), 0);
});

test('kept sets: a page left open past 3 hours asks before it sends', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0); const store = memoryStore();
  const W = keptPage(db, store); await W.checkActiveWorkout(); const s = W.exercises[0].sets[1];
  db.offline = true; await W.updateSet(s.id, 0, 1, 'reps', '10'); await W.recheckSession(true); db.offline = false; w.idleHours = 4;
  await W.recheckSession(true); assert.equal(asked(W), 1); assert.equal(setRow(db, s.id).reps, null);
  await W.resumeSession(); await W.flushUnsentSets(); assert.equal(setRow(db, s.id).reps, 10);
});

test('kept sets: another device changed the same set: both values are shown, Finish waits, and either choice is honored', async () => {
  for (const mine of [true, false]) {
    const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0); const store = memoryStore();
    const V = keptPage(db, store); await V.checkActiveWorkout(); const s = V.exercises[0].sets[1];
    db.offline = true; await V.updateSet(s.id, 0, 1, 'reps', '10'); db.offline = false; Object.assign(setRow(db, s.id), { reps: 6 });
    const W = keptPage(db, store); await W.checkActiveWorkout(); assert.equal(await W.flushUnsentSets(), false);
    const html = W.__elements.unsavedList.innerHTML; assert.match(html, /changed on another device/); assert.match(html, /Keep this phone’s: .*10/); assert.match(html, /Keep the other: .*6/);
    await W.finishWorkout(); assert.equal(w.completed, false); assert.equal(setRow(db, s.id).reps, 6);
    await W.chooseSet(s.id, mine); assert.equal(setRow(db, s.id).reps, mine ? 10 : 6); assert.equal(W.exercises[0].sets[1].reps, mine ? 10 : 6);
    assert.equal(await keptCount(store), 0); await W.finishWorkout(); assert.equal(w.completed, true);
  }
});

test('kept sets: discarded on another device: not recreated; shown, and gone only when the person removes it', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0); const store = memoryStore();
  const V = keptPage(db, store); await V.checkActiveWorkout(); const s = V.exercises[0].sets[1];
  db.offline = true; await V.updateSet(s.id, 0, 1, 'reps', '10'); db.offline = false;
  db.tables.workouts = []; db.tables.workout_exercises = []; db.tables.workout_sets = [];
  const W = keptPage(db, store); await W.checkActiveWorkout(); await W.flushUnsentSets(true); W.showUnsaved();
  assert.match(W.__elements.unsavedList.innerHTML, /its workout or exercise was removed/); assert.equal(await keptCount(store), 1);
  await W.dropUnsaved(); assert.equal(await keptCount(store), 0);
  assert.equal(db.tables.workouts.length + db.tables.workout_exercises.length + db.tables.workout_sets.length, 0);
});

test('kept sets: when the phone cannot keep a change it says so, and never calls it Pending Sync', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0); const store = memoryStore();
  const W = keptPage(db, store); await W.checkActiveWorkout(); await W.flushUnsentSets(); const s = W.exercises[0].sets[1];
  store.failNext('quota'); db.offline = true; await W.updateSet(s.id, 0, 1, 'reps', '10');
  assert.match(W.__elements.syncStatus.innerHTML, /Save Failed: 1 set not kept on this phone/); assert.ok(W.__toasts.some((t) => /Keep this page open/.test(t)));
  db.offline = false; assert.equal(await W.flushUnsentSets(), true); assert.match(W.__elements.syncStatus.innerHTML, />Saved</);
});

test('kept sets: removing a set or exercise here also removes its kept change; a swap keeps old reps off the new exercise', async () => {
  for (const how of ['set', 'exercise', 'swap']) {
    const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0); db.tables.workout_sets[0].completed = false; const store = memoryStore();
    const W = keptPage(db, store); await W.checkActiveWorkout(); const ex = W.exercises[0], s = ex.sets[1];
    db.fail('workout_sets', 'update', { code: '', message: 'Failed to fetch' }, 1); await W.flushUnsentSets(); await W.updateSet(s.id, 0, 1, 'reps', '10');
    assert.equal(await keptCount(store), 1, how); db.faults = [];
    if (how === 'set') await W.deleteSet(s.id, 0, 1);
    if (how === 'exercise') await W.removeExercise(ex.id, 0);
    if (how === 'swap') { await W.applySwap(ROW.name, ROW.id, { exIdx: 0, mode: 'workout' }); assert.equal(setRow(db, s.id).reps, null); assert.equal(ex.name, ROW.name); }
    assert.equal(await W.flushUnsentSets(), true, how); assert.equal(await keptCount(store), 0, how);
  }
});

/* Finding 2: no page deletes an open or parked workout except exactly as the person saw it. */
test('discard: the ordinary Discard is checked against the revision shown, and never deletes one that moved on', async () => {
  for (const change of ['edited', 'parked', 'finished']) {
    const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0);
    const W = sessionPage(db); await W.checkActiveWorkout();
    await W.openDiscardModal(); assert.equal(opened(W, 'discardModal'), 1); assert.match(W.__elements.discardText.textContent, /1 of 3 sets logged/);
    if (change === 'edited') db.bump(db.tables.workout_exercises[0].id);
    if (change === 'parked') { w.parked_at = 'now'; w.session_rev++; }
    if (change === 'finished') w.completed = true;
    await W.discardWorkout();
    assert.equal(db.tables.workouts.length, 1, change); assert.equal(db.tables.workout_sets.length, 3, change);
  }
});

test('discard: unchanged, it deletes; own edits just before it are not another device', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout();
  await W.updateSet(W.exercises[0].sets[1].id, 0, 1, 'reps', '10');
  await W.openDiscardModal(); await W.discardWorkout();
  assert.equal(db.tables.workouts.length, 0); assert.equal(W.location.href, 'app.html');
});

test('discard: offline it is not even offered; before the migration it works as it did', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout(); db.offline = true;
  await W.openDiscardModal(); assert.equal(opened(W, 'discardModal'), 0);
  const old = new FakeDB({}); await openOne(old, 0);
  const O = sessionPage(old); await O.checkActiveWorkout(); await O.openDiscardModal(); await O.discardWorkout();
  assert.equal(old.tables.workouts.length, 0);
});

/* Finding 3: a workout another device saved as incomplete is finished only after an explicit Resume. */
test('finish: a parked workout is refused, stays incomplete when declined, and finishes after Resume', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout();
  w.parked_at = 'now'; w.session_rev++;
  W.confirm = () => false; await W.finishWorkout();
  assert.equal(w.completed, false); assert.ok(w.parked_at); assert.equal(creditReads(db), 0);
  W.confirm = () => true; await W.finishWorkout();
  assert.equal(w.completed, false, 'Resume alone never finishes'); assert.equal(w.parked_at, null); assert.equal(creditReads(db), 0);
  await W.finishWorkout(); assert.equal(w.completed, true);
});
const creditReads = (db) => db.calls.filter((c) => ['personal_records', 'user_programs'].includes(c.table) && c.op !== 'select').length;

test('finish: zero rows is a finished workout only when the row says so', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0);
  const W = sessionPage(db); await W.checkActiveWorkout(); W.location.href = 'here';
  db.tables.workouts = [];
  await W.finishWorkout(); assert.equal(W.location.href, 'workout.html', 'discarded elsewhere: not the recap');
  const db2 = new FakeDB({ sessionRpc: true }); const w2 = await openOne(db2, 0);
  const V = sessionPage(db2); await V.checkActiveWorkout(); w2.completed = true;
  await V.finishWorkout(); assert.match(V.location.href, /workout-complete/); assert.equal(creditReads(db2), 0);
});

/* Finding 4: only a missing column proves an older database. */
const failingRpc = (W, res) => { const real = W.supabaseClient; W.supabaseClient = { auth: real.auth, from: (t) => real.from(t), rpc: async () => { if (res instanceof Error) throw res; return res; } }; return real; };
const RPC_FAILURES = { signIn: { data: null, error: { code: 'PGRST301', message: 'JWT expired' } }, server: { data: null, error: { code: '57014', message: 'timeout' } },
  network: new Error('Failed to fetch'), malformed: { data: { status: 'ok' }, error: null }, empty: { data: null, error: null },
  staleCache: { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.workout_session in the schema cache' } } };

for (const [name, res] of Object.entries(RPC_FAILURES)) {
  test('open workout: when settle fails (' + name + ') a parked workout is never reopened, and an open one still is', async () => {
    const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0); w.parked_at = 'now';
    const W = sessionPage(db); failingRpc(W, res);
    assert.notEqual(await W.checkActiveWorkout(), false); assert.equal(W.currentWorkout, null);
    w.parked_at = null;
    await W.checkActiveWorkout(); assert.equal(W.currentWorkout.id, w.id);
  });
}

test('open workout: when nothing can be read, nothing is opened or started, and the person is told', async () => {
  const db = new FakeDB({ sessionRpc: true }); await openOne(db, 0);
  const W = sessionPage(db); db.offline = true;
  assert.equal(await W.checkActiveWorkout(), false); assert.equal(W.currentWorkout, null);
  await W.startProgramSession('muscle_gain', 'pull_a', 'progression');
  W.document.getElementById('workoutNameInput').value = 'One-off'; await W.startWorkout();
  db.offline = false; assert.equal(db.tables.workouts.length, 1);
  assert.ok(W.__toasts.some((t) => /couldn’t check for an unfinished workout/.test(t)));
  db.fail('workouts', 'select', { code: 'PGRST301', message: 'JWT expired' });
  assert.equal(await W.checkActiveWorkout(), false, 'a sign-in failure is not an older database');
});

test('auto-close: returning to a page left open catches a workout parked or finished elsewhere', async () => {
  for (const how of ['park', 'finish', 'idle']) {
    const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 0);
    const W = sessionPage(db); await W.checkActiveWorkout();
    vm.runInContext('sessionCheckedAt = 0;', W); W.location.href = 'here';
    if (how === 'park') w.idleHours = 14; if (how === 'finish') w.completed = true; if (how === 'idle') w.idleHours = 4;
    await W.recheckSession();
    if (how === 'idle') { assert.equal(asked(W), 1); assert.equal(W.location.href, 'here'); }
    else assert.equal(W.location.href, 'workout.html', how);
  }
});

test('auto-close: offline or before the migration, everything works as it did', async () => {
  const db = new FakeDB({}); const w = await openOne(db, 40);
  const W = sessionPage(db); await W.startProgramSession('muscle_gain', 'pull_a', 'progression');
  assert.equal(W.currentWorkout.id, w.id, 'the old workout is resumed'); assert.equal(asked(W), 0);
  assert.ok(W.__toasts.some((t) => /finish or discard it before starting another/.test(t)));
  assert.equal(db.tables.workouts.length, 1);
});

test('auto-close: Resume from the list reopens one, and never hides another open workout', async () => {
  const db = new FakeDB({ sessionRpc: true }); const w = await openOne(db, 13);
  const W = sessionPage(db); await W.checkActiveWorkout(); assert.ok(w.parked_at);
  await W.startProgramSession('muscle_gain', 'pull_a', 'progression'); db.tables.workouts[1].idleHours = 0;
  const L = sessionPage(db); await L.resumeParked(w.id); await L.checkActiveWorkout(); L.showSessionSheet();   // page start-up order
  assert.ok(w.parked_at, 'still parked'); assert.equal(asked(L), 1, 'the open one is asked about first');
  db.tables.workouts[1].completed = true;
  const M = sessionPage(db); await M.resumeParked(w.id); assert.equal(w.parked_at, null);
});

test('workout timer: a phone clock behind the server shows 0:00, never a negative time', () => {
  const W = makePage('workout.html', new FakeDB()), timer = { textContent: '' };
  let tick, clock = Date.parse('2026-12-30T10:00:00Z');
  W.setInterval = (fn) => { tick = fn; return 1; };
  W.document.getElementById = () => timer;
  W.at = () => clock;
  vm.runInContext('Date.now = at; currentWorkout = { id: "w", created_at: "2026-12-30T10:01:30Z" }; startTimer();', W);
  tick();
  assert.equal(timer.textContent, '0:00');
  clock += 95000; tick();
  assert.equal(timer.textContent, '0:05');
});
