/* phase6-prescription.test.js — the pending p6_1 migration (roadmap 4.3.9H phase 6).
 *
 * The database half is proven on disposable PostgreSQL by benchmarks/test-p6_1-prescription.sh
 * (authenticated-role inserts and updates through the live own-row policy, cross-user and signed-out
 * access, the service role, tampering on replay, recovery). These checks run in CI without a
 * database: the file is pending (never in migrations/), its pinned function digests match its own
 * bodies, and it adds exactly the reviewed objects.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MIG = fs.readFileSync(path.join(__dirname, 'supabase/pending/phase_439h_p6_1_workouts_prescription.sql'), 'utf8');
const REC = fs.readFileSync(path.join(__dirname, 'supabase/pending/phase_439h_p6_1_workouts_prescription_recovery.sql'), 'utf8');

test('p6_1 is pending, never in applied history', () => {
  assert.deepStrictEqual(fs.readdirSync('supabase/migrations').filter((f) => /p6_|prescription/.test(f)), []);
  assert.match(MIG, /PENDING — not applied/);
});

test('the pinned digests are the digests of the bodies in the file (REPLAY detects a weakened helper)', () => {
  const bodies = [...MIG.matchAll(/AS \$f\$([\s\S]*?)\$f\$/g)].map((m) => crypto.createHash('md5').update(m[1]).digest('hex'));
  assert.strictEqual(bodies.length, 2);
  assert.ok(MIG.includes(`c_valid_md5 CONSTANT text := '${bodies[0]}'`), 'validator digest');
  assert.ok(MIG.includes(`c_immut_md5 CONSTANT text := '${bodies[1]}'`), 'trigger digest');
});

test('it adds the column, the shape check and the BEFORE UPDATE trigger, and nothing broader', () => {
  const code = MIG.replace(/^\s*--.*$/gm, '').replace(/'(?:[^']|'')*'/g, "''");
  assert.match(code, /ALTER TABLE public\.workouts ADD COLUMN prescription jsonb;/);
  assert.match(code, /ADD CONSTRAINT workouts_prescription_shape\s+CHECK \(mm_private\.workout_prescription_valid\(prescription\)\)/);
  assert.match(code, /CREATE TRIGGER workouts_prescription_immutable BEFORE UPDATE ON public\.workouts\s+FOR EACH ROW/);
  assert.doesNotMatch(code, /\b(CREATE POLICY|ALTER POLICY|DROP POLICY|DISABLE ROW LEVEL|GRANT [A-Z, ]+ ON TABLE|UPDATE public\.workouts SET|DELETE FROM)\b/i);
  // Helpers are not callable by signed-out visitors; the trigger function by nobody.
  assert.match(code, /REVOKE ALL ON FUNCTION mm_private\.workout_prescription_valid\(jsonb\) FROM PUBLIC, anon;/);
  assert.match(code, /REVOKE ALL ON FUNCTION mm_private\.workout_prescription_immutable\(\) FROM PUBLIC, anon, authenticated, service_role;/);
  assert.match(code, /SET search_path = ''/);
});

test('the validator and the app reader share the same limits', () => {
  const R = require('./ramp-exposure.js');
  assert.match(MIG, /BETWEEN 1 AND 40/);
  assert.match(MIG, new RegExp('n > ' + R.MAX_SETS + ' THEN'));
  assert.match(MIG, new RegExp('> ' + R.MAX_NAME + '\\)'));
});

test('recovery refuses while any snapshot exists and removes every object otherwise', () => {
  assert.match(REC, /refused: % workouts have a saved prescription snapshot/);
  for (const x of ['DROP TRIGGER IF EXISTS workouts_prescription_immutable', 'DROP CONSTRAINT IF EXISTS workouts_prescription_shape',
    'DROP COLUMN prescription', 'DROP FUNCTION IF EXISTS mm_private.workout_prescription_immutable()',
    'DROP FUNCTION IF EXISTS mm_private.workout_prescription_valid(jsonb)']) assert.ok(REC.includes(x), x);
});

test('the Start writes the snapshot only in the INSERT, and only with the flag on', () => {
  const W = fs.readFileSync(path.join(__dirname, 'workout.html'), 'utf8');
  assert.doesNotMatch(W, /\.update\(\{[^}]*prescription/, 'no workouts update ever carries prescription');
  assert.match(W, /\.\.\.\(snap \? \{ prescription: snap \} : \{\}\)/);
  assert.match(W, /function startPrescription\(programSlug, exList\) \{\s*if \(ADAPTIVE_EQUIPMENT_GATE !== true/);
});
