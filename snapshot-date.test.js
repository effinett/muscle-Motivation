'use strict';
// The snapshot must describe the member's date, not the clock of whichever
// process computes it. A server in UTC and a phone in Honolulu read one answer.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { snComputeSnapshot, dashDayStreak, dashThisWeekCount } = require('./snapshot.js');
const { wlStats } = require('./weight.js');
const { bfStats, msStats } = require('./metrics.js');

const today = '2026-03-10'; // Two days after a US clock change, months from any real run.
const inputs = {
  today,
  profile: { weight_lbs: 180, goal_weight_lbs: 170, training_days: 4 },
  weightLogs: [
    { logged_on: '2026-03-10', weight_lbs: 176, created_at: '2026-03-10T12:00:00Z' },
    { logged_on: '2026-02-20', weight_lbs: 178, created_at: '2026-02-20T12:00:00Z' },
    { logged_on: '2026-02-08', weight_lbs: 180, created_at: '2026-02-08T12:00:00Z' },
  ],
  bfLogs: [{ logged_on: '2026-03-09', body_fat_pct: 18 }, { logged_on: '2026-02-08', body_fat_pct: 20 }],
  msLogs: [{ logged_on: '2026-03-09', waist_in: 33 }, { logged_on: '2026-02-08', waist_in: 34 }],
  foodRows: [],
  workouts: [{ date: '2026-03-10', name: 'Upper A' }, { date: '2026-03-09', name: 'Lower A' }],
};
const figures = s => ({
  change30: s.weight.change30, recent: s.weight.recent.length, streak: s.training.streak,
  rolling: s.training.thisWeekCount, week: s.training.week.completed, trainedToday: s.training.trainedToday,
  bodyFat: s.bodyFat.change30, waist: s.waist.change30,
});

test('every figure is measured from the supplied date', () => {
  assert.deepEqual(figures(snComputeSnapshot(inputs)), {
    change30: -4, recent: 3, streak: 2, rolling: 2, week: 2, trainedToday: true, bodyFat: -2, waist: -1,
  });
});

test('the process time zone does not change a supplied date', () => {
  const code = 'const s=require("./snapshot.js").snComputeSnapshot(' + JSON.stringify(inputs) + ');' +
    'console.log(JSON.stringify([s.weight.change30,s.weight.recent.length,s.training.streak,' +
    's.training.thisWeekCount,s.training.week.completed,s.training.week.start]))';
  for (const TZ of ['UTC', 'Pacific/Honolulu', 'Pacific/Auckland', 'America/New_York']) {
    const out = execFileSync(process.execPath, ['-e', code], { cwd: __dirname, env: { ...process.env, TZ } });
    assert.equal(String(out).trim(), '[-4,3,2,2,2,"2026-03-08"]', TZ);
  }
});

test('callers that pass no date keep using the device clock', () => {
  const now = new Date();
  const iso = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  assert.equal(dashDayStreak(new Set([iso])), 1);
  assert.equal(dashThisWeekCount([iso]), 1);
  assert.deepEqual(wlStats(inputs.weightLogs, 180), wlStats(inputs.weightLogs, 180, iso));
  assert.deepEqual(bfStats(inputs.bfLogs, 18), bfStats(inputs.bfLogs, 18, iso));
  assert.deepEqual(msStats(inputs.msLogs, 'waist_in'), msStats(inputs.msLogs, 'waist_in', iso));
});
