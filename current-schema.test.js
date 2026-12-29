/* current-schema.test.js — the schema snapshot never claims what is not applied (owner round 4 WP9).
 * supabase/schema/current-schema.sql describes APPLIED production structure only. Everything under
 * supabase/pending/ is unapplied and must never appear in it; every migration the snapshot cites must be an
 * applied file in supabase/migrations/. Fidelity of the hand-added p5 section against the applied migration
 * bytes is checked in disposable PostgreSQL by benchmarks/test-schema-snapshot-p5.sh (not part of npm test). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const SNAP = fs.readFileSync(path.join(ROOT, 'supabase/schema/current-schema.sql'), 'utf8');
const PENDING = path.join(ROOT, 'supabase/pending');
const MIGRATIONS = fs.readdirSync(path.join(ROOT, 'supabase/migrations'));
const pendingFiles = fs.readdirSync(PENDING).filter((f) => f.endsWith('.sql') && !/_recovery\.sql$/.test(f));
const strip = (sql) => sql.replace(/--[^\n]*/g, '');
const lowerSnap = strip(SNAP).toLowerCase();

// Objects a pending forward migration creates: columns, functions, tables, policies, triggers, constraints.
function createdBy(sql) {
  const out = new Set();
  const res = [
    /add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi,
    /create\s+(?:or\s+replace\s+)?function\s+(?:"?[a-z_]+"?\.)?"?([a-z_][a-z0-9_]*)"?/gi,
    /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:"?[a-z_]+"?\.)?"?([a-z_][a-z0-9_]*)"?/gi,
    /create\s+policy\s+"?([a-z_][a-z0-9_]*)"?/gi,
    /create\s+trigger\s+"?([a-z_][a-z0-9_]*)"?/gi,
    /add\s+constraint\s+"?([a-z_][a-z0-9_]*)"?/gi,
  ];
  for (const re of res) for (const m of strip(sql).matchAll(re)) out.add(m[1].toLowerCase());
  return out;
}

// A new column may share its name with a column of another table (a custom exercise's primary_muscle and the
// catalog's). Then the table it is added to decides: { column: [tables] } for plain ALTER TABLE statements.
function columnTables(sql) {
  const out = {};
  for (const st of strip(sql).matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:"?public"?\.)?"?([a-z_][a-z0-9_]*)"?([^;]*)/gi)) {
    for (const c of st[2].matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi)) (out[c[1].toLowerCase()] = out[c[1].toLowerCase()] || []).push(st[1].toLowerCase());
  }
  return out;
}
const tableInSnap = (t, snap) => (new RegExp('create table (?:public\\.)?"?' + t + '"? \\(([\\s\\S]*?)\\n\\);').exec(snap) || [])[1];
function inSnapshot(name, tables, snap = lowerSnap) {
  const word = new RegExp('\\b' + name + '\\b');
  const bodies = (tables || []).map((t) => tableInSnap(t, snap));
  return bodies.length && bodies.every(Boolean) ? bodies.some((b) => word.test(b)) : word.test(snap);
}

// Names that pending work on open PRs creates (#203 p6_1–p6_3); listed so the rule holds before they land here.
const OPEN_PR_PENDING = ['prescription', 'start_key', 'workouts_start_key_key', 'start_workout', 'workout_start_key_guard',
  'workouts_start_key_guard', 'workout_prescription_valid', 'workout_prescription_immutable', 'movement_abilities'];

test('no object created by a pending (unapplied) migration appears in the snapshot', () => {
  assert.ok(pendingFiles.length > 0, 'pending folder read');
  const hits = [];
  for (const f of pendingFiles) {
    const sql = fs.readFileSync(path.join(PENDING, f), 'utf8'), tables = columnTables(sql);
    for (const name of createdBy(sql)) {
      if (inSnapshot(name, tables[name])) hits.push(f + ': ' + name);
    }
  }
  assert.deepEqual(hits, []);
});

test('objects of pending work on open PRs (#203) are absent from the snapshot', () => {
  const hits = OPEN_PR_PENDING.filter((n) => new RegExp('\\b' + n + '\\b').test(lowerSnap));
  assert.deepEqual(hits, []);
});

test('the extractor really finds created objects (guards the guard)', () => {
  const s = createdBy('ALTER TABLE public.x ADD COLUMN IF NOT EXISTS foo_bar int; CREATE OR REPLACE FUNCTION public.f1(); CREATE TABLE IF NOT EXISTS public.t1(); CREATE POLICY p1 ON x; CREATE TRIGGER tr1; ALTER TABLE x ADD CONSTRAINT c1 CHECK (true); -- CREATE TABLE commented_out');
  assert.deepEqual([...s].sort(), ['c1', 'f1', 'foo_bar', 'p1', 't1', 'tr1']);
  // By table: a name the table itself has is found, the same name on another table is not, an unknown table is searched everywhere.
  assert.deepEqual(columnTables('ALTER TABLE public.user_exercises ADD COLUMN a_b text, ADD COLUMN IF NOT EXISTS name text;'), { a_b: ['user_exercises'], name: ['user_exercises'] });
  // On a small invented snapshot, so an applied migration never changes what this checks.
  const snap = 'create table public."aa" (\n  "one" text,\n  "two" text\n);\ncreate table public."bb" (\n  "one" text\n);\n';
  assert.equal(inSnapshot('two', ['aa'], snap), true);
  assert.equal(inSnapshot('two', ['bb'], snap), false);
  assert.equal(inSnapshot('two', ['no_such_table'], snap), true);
  assert.equal(inSnapshot('two', undefined, snap), true);
  assert.equal(inSnapshot('three', undefined, snap), false);
  assert.equal(inSnapshot('primary_muscle', ['exercises']), true, 'and the real one is read the same way');
});

test('every migration the snapshot cites as applied is an applied file, never a pending one', () => {
  const cited = [...new Set(SNAP.match(/\b2026\d{10}\b/g) || [])];
  assert.ok(cited.length >= 3);
  for (const ts of cited) {
    assert.ok(MIGRATIONS.some((f) => f.startsWith(ts + '_')), ts + ' is not in supabase/migrations/');
  }
});

test('the hand-added p5 section states its sources and does not claim to be a full dump', () => {
  const i = SNAP.indexOf('-- ── Adaptive Programs phase 5 storage');
  assert.ok(i > 0, 'section present');
  const head = SNAP.slice(i, i + 1200);
  assert.match(head, /NOT a full dump and NOT re-fingerprinted/);
  assert.match(head, /exact applied migration text/);
  assert.match(head, /OBSERVED privileges/);
  // The section's DDL is the applied p5_3 policy text, byte for byte.
  const p53 = fs.readFileSync(path.join(ROOT, 'supabase/migrations', MIGRATIONS.find((f) => /_p5_3_routine_read_policy\.sql$/.test(f))), 'utf8');
  const alter = p53.slice(p53.indexOf('ALTER POLICY workout_templates_select'), p53.indexOf(';', p53.indexOf('ALTER POLICY workout_templates_select')) + 1);
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  assert.ok(norm(SNAP.slice(i)).includes(norm(alter)), 'p5_3 policy text copied verbatim');
});
