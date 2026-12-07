/* Muscle Gain full-gym baseline lock (roadmap 4.3.9H, phase 1).
 *
 * The quality baseline every adaptive variant is compared against (R11). For
 * each supported day count (2–6) and length (30/45/60/90) it records exactly
 * what the app builds today: the scheduled session keys and, per session, the
 * exercises and set counts `workout-duration.js` produces, plus `fits`.
 *
 * Source: the live Routine snapshot in muscle-gain-duration-fixtures.js and the
 * real schedules.js. Every built exercise row is locked whole (sets, rep range,
 * rest, notes, tracking, optional flags), not only ids and sets. The locked copy is muscle-gain-baseline.json; the test
 * muscle-gain-baseline.test.js fails if gym output ever changes.
 *
 * Regenerate ONLY for an owner-approved change to Muscle Gain:
 *   node benchmarks/muscle-gain-baseline.js --write
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const W = require('../workout-duration.js');
const { SESSIONS, PLANS } = require('./muscle-gain-duration-fixtures.js');

const DAYS = [2, 3, 4, 5, 6];
const LENGTHS = [30, 45, 60, 90];
const FILE = path.join(__dirname, 'muscle-gain-baseline.json');

function schedule(days) {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'schedules.js'), 'utf8'), sandbox);
  // Copy out of the sandbox realm so results compare as ordinary arrays.
  return Array.from(vm.runInContext('getScheduleForDays("muscle_gain",' + days + ')', sandbox));
}

function compute() {
  const cells = {};
  for (const days of DAYS) {
    const keys = schedule(days);
    for (const len of LENGTHS) {
      cells[days + 'x' + len] = {
        days, length: len, keys,
        sessions: keys.map((key) => {
          const r = W.build(SESSIONS[key], PLANS[key], len);
          // The complete built rows: identity, sets, rep range, rest, notes,
          // tracking and optional-cardio fields, so any prescription change fails.
          return {
            key, fits: r.fits, estimateMin: r.estimateMin,
            liftingMin: r.liftingMin, optionalMin: r.optionalMin, exercises: r.exercises
          };
        })
      };
    }
  }
  return { program: 'muscle_gain', setup: 'gym', snapshot: '2026-11-29', cells };
}

if (require.main === module && process.argv.includes('--write')) {
  fs.writeFileSync(FILE, JSON.stringify(compute(), null, 1) + '\n');
  console.log('wrote', FILE);
}

module.exports = { compute, FILE, DAYS, LENGTHS };
