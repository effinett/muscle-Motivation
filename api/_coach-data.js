'use strict';

// Reads one member's own records for the Coach. Read-only: every request is a
// GET, and this file contains no other method.
//
// Two independent locks keep accounts apart. Each request carries the member's
// OWN token, so the database's row rules apply, never the service role. Each row
// is then checked against the verified member id, and one foreign row discards
// the whole source. Names, notes, emails and custom labels are never selected.
//
// A source is an array when it was read (possibly empty) and null when it could
// not be read. Callers must never treat null as "nothing recorded".
const { isCalendarDay } = require('../ramp-exposure');

const MAX_ROWS = 1000;       // the API's own page limit: a full page may be cut short
const RECENT_SESSIONS = 20;
const TIMEOUT_MS = 8000;
const OWNER = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function addDays(day, n) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// The member's local date can differ from UTC by a day either way, no more.
function validToday(today, now) {
  if (!isCalendarDay(today)) return false;
  const utc = now.toISOString().slice(0, 10);
  return today >= addDays(utc, -1) && today <= addDays(utc, 1);
}

function coachReader({ url, anonKey, fetch }) {
  async function get(path, authorization) {
    const r = await fetch(`${url}/${path}`, { headers: { apikey: anonKey, Authorization: authorization },
      signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) throw new Error('read ' + r.status);
    const rows = await r.json();
    if (!Array.isArray(rows)) throw new Error('read shape');
    return rows;
  }
  async function owned(path, owner, key = 'user_id') {
    try {
      const rows = await get(path, owner.authorization);
      return rows.every(row => row && row[key] === owner.userId) ? rows : null;
    } catch { return null; }
  }
  async function readFoodTotals(owner, from, to) {
    const rows = await owned('rest/v1/food_logs?select=user_id,date,calories,protein,carbs,fat' +
      `&user_id=eq.${owner.userId}&date=gte.${from}&date=lte.${to}&limit=${MAX_ROWS}`, owner);
    return rows && rows.length < MAX_ROWS ? rows : null;
  }
  async function shared(path, owner) {
    try { return await get(path, owner.authorization); } catch { return null; }
  }

  return async function read(owner, today) {
    // Ids go into URLs, so accept only the exact shape the database issues.
    if (!OWNER.test(owner.userId) || !isCalendarDay(today)) throw new Error('owner');
    const me = `user_id=eq.${owner.userId}`;
    const [profiles, weight, bodyFat, measurements, food, workouts, sessions, enrollments] = await Promise.all([
      owned('rest/v1/profiles?select=id,age,goal,weight_lbs,goal_weight_lbs,body_fat_pct,training_days,training_experience,' +
        'gym_access,active_program,maintenance_calories,target_calories,protein_target,carb_target,fat_target,onboarding_complete' +
        `&id=eq.${owner.userId}&limit=1`, owner, 'id'),
      owned(`rest/v1/body_weight_logs?select=user_id,logged_on,weight_lbs&${me}&logged_on=lte.${today}&order=logged_on.desc&limit=60`, owner),
      owned(`rest/v1/body_fat_logs?select=user_id,logged_on,body_fat_pct&${me}&logged_on=lte.${today}&order=logged_on.desc&limit=60`, owner),
      owned(`rest/v1/measurement_logs?select=user_id,logged_on,waist_in&${me}&logged_on=lte.${today}&order=logged_on.desc&limit=90`, owner),
      readFoodTotals(owner, addDays(today, -6), today),
      owned(`rest/v1/workouts?select=user_id,date,created_at,program_slug,session_key&${me}&completed=is.true&date=lte.${today}` +
        '&order=date.desc,created_at.desc&limit=180', owner),
      owned('rest/v1/workouts?select=user_id,date,created_at,program_slug,workout_exercises(exercise_id,reps_low,reps_high,target_sets,' +
        `workout_sets(set_number,weight_lbs,reps,completed,is_warmup))&${me}&completed=is.true&date=lte.${today}` +
        `&order=date.desc,created_at.desc&limit=${RECENT_SESSIONS}`, owner),
      owned(`rest/v1/user_programs?select=user_id,program_slug,training_days,schedule_keys,current_index&${me}&limit=50`, owner)
    ]);
    // Public catalog rows, only for what the member's own rows refer to.
    const ids = [...new Set((sessions || []).flatMap(s => s.workout_exercises || []).map(e => e?.exercise_id)
      .filter(id => /^[0-9a-f-]{36}$/.test(id || '')))].slice(0, 80);
    const slug = profiles?.[0]?.active_program;
    const [exercises, programs] = await Promise.all([
      ids.length ? shared(`rest/v1/exercises?select=id,name,tracking_type,is_bodyweight,is_assisted&id=in.(${ids.join(',')})`, owner) : [],
      /^[a-z0-9_]{1,60}$/.test(slug || '') ? shared(`rest/v1/programs?select=slug,name&slug=eq.${slug}&limit=1`, owner) : []
    ]);
    return { profile: profiles?.[0] ?? null, weight, bodyFat, measurements, food, workouts, sessions, enrollments, exercises, programs };
  };
}

// The one profile field photo logging needs, with the member's own token.
function ageReader({ url, anonKey, fetch }) {
  return async function age({ userId, authorization }) {
    if (!OWNER.test(userId)) throw new Error('owner');
    const r = await fetch(`${url}/rest/v1/profiles?select=id,age&id=eq.${userId}&limit=1`,
      { headers: { apikey: anonKey, Authorization: authorization }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) throw new Error('read ' + r.status);
    const rows = await r.json();
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0].id !== userId) throw new Error('read shape');
    return rows[0].age;
  };
}

module.exports = { ageReader, coachReader, validToday, addDays };
