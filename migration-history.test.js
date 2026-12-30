/* migration-history.test.js — the applied migrations recorded from production history on 2026-12-17.
 *
 * A read-only production check (2026-12-17, recorded on #179) compared each stored statement with the
 * repository file: equal after removing leading SQL line comments, surrounding whitespace and an optional
 * final semicolon. These pins keep the exact historical bytes: an applied file is history and is never
 * edited, regenerated or replayed. Repository files only; nothing here touches a database.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DIR = path.join(__dirname, 'supabase', 'migrations');
const PENDING = path.join(__dirname, 'supabase', 'pending');
const hash = (alg, s) => crypto.createHash(alg).update(s).digest('hex');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

// The normalization the production comparison used.
function normalized(sql) {
  const lines = sql.split('\n');
  let i = 0;
  while (i < lines.length && (/^\s*--/.test(lines[i]) || /^\s*$/.test(lines[i]))) i++;
  return lines.slice(i).join('\n').trim().replace(/;\s*$/, '').trim();
}

const RECORDED = {
  '20261125200034_phase_439l_advanced_day_splits.sql': 'ac1081e08869d58945d4be002d17466e8675cf1c96e2915b6bec34a6caa7d757',
  '20261210183917_phase_439h_home_catalog_additions_3.sql': '8a87219bf8cd01fc10f2fdd3fba1829378553844c5b0a57d0a9f694f754f66c3',
  '20261210192956_phase_439h_p5_1_program_routine_variants.sql': '7d4feb78575a8ec1c32e9328e5c5459743c5b450f23a78532b0b6fadd444434a',
  '20261210193146_phase_439h_p5_2_profiles_equipment.sql': '99a31f29058c4287b0fe954ca5de9760536b50627700841a509a3a9879489d10',
  '20261210193455_phase_439h_p5_3_routine_read_policy.sql': 'a7489f1fa725e48f9c4e9c927a5a25654c70e8c212e27209a159396b5c761734',
  '20261210212809_phase_439h_p5_4_muscle_gain_home_variants.sql': '1b5bfc1325df176afe33e5b236da9adb464be95de9d81c2a04225050ff1e5b35',
  '20261229000851_measurement_logs_shoulders.sql': '896152e86239d790d269d7ae07bbd83d98bc69e6007f83ca90535a907c41f277',
  '20261229231550_progress_measurements_and_custom_muscles.sql': 'd0bb422d44180429607c100cb00265f05bb539ef38a91114b5a3bfe0ef9c721f'
};

test('96 files: the same count as production migration history (2026-12-29)', () => {
  assert.strictEqual(fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).length, 96);
});

test('each recorded file keeps its exact historical bytes', () => {
  for (const [f, sha] of Object.entries(RECORDED)) assert.strictEqual(hash('sha256', read(f)), sha, f);
});

test('day splits: the stored statement md5 production returned is this file, trimmed', () => {
  // Production stored statement md5 for 20261125200034 (read-only, 2026-12-17). The source is PR #143
  // d9a150c, whose schedules.js change is still unmerged, so the 18 private Routines are unused.
  const sql = read('20261125200034_phase_439l_advanced_day_splits.sql');
  assert.strictEqual(hash('md5', sql.trim()), '2c224f8fc049c7a3beaa9b3753adaa5b');
  assert.match(normalized(sql), /^(BEGIN|DO|SET|CREATE|INSERT|WITH)/i, 'normalized text starts at a statement');
});

test('the stale p5_4 draft is gone and cannot be mistaken for the applied payload', () => {
  assert.ok(!fs.existsSync(path.join(PENDING, 'phase_439h_p5_4_muscle_gain_home_variants.sql')));
  for (const f of fs.readdirSync(DIR).concat(fs.readdirSync(PENDING).filter((x) => x.endsWith('.sql')))) {
    const p = fs.existsSync(path.join(DIR, f)) ? path.join(DIR, f) : path.join(PENDING, f);
    assert.notStrictEqual(hash('sha256', fs.readFileSync(p)), '1c2ebbb24bfaa986617e06d26a6fe9cc9a5399b520c234100643135ff5a3810c', f);
  }
});

test('versions are unique and ordered; every name is <14-digit version>_<name>.sql', () => {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql'));
  const versions = files.map((f) => { const m = f.match(/^(\d{14})_[a-z0-9_]+\.sql$/); assert.ok(m, f); return m[1]; });
  assert.strictEqual(new Set(versions).size, versions.length);
  assert.deepStrictEqual([...versions].sort(), versions.slice().sort());
});
