'use strict';

// Draft read-only workout recap. Inputs come from an owner-scoped server
// query. Only catalog names and counts leave this module. No model or write.
const { verifyMember } = require('./_member-ai');
const { fromRows, MAX_SETS, MAX_NAME } = require('../ramp-exposure');
const validId = id => typeof id === 'string' && !!id.trim();
const unavailable = () => ({ status: 'unavailable' });

function recap(row, catalog, focusId) {
  if (!Array.isArray(row.workout_exercises) || !row.workout_exercises.length) return unavailable();
  const exercises = fromRows([row])[0].exercises;
  const ids = new Set(), positions = new Set(), setIds = new Set();
  const facts = [];
  for (const ex of exercises) {
    if (!ex || !validId(ex.id) || ids.has(ex.id) || !Number.isSafeInteger(ex.order_index) ||
        ex.order_index < 0 || positions.has(ex.order_index) || !Array.isArray(ex.sets)) return unavailable();
    ids.add(ex.id);
    positions.add(ex.order_index);
    const target = ex.target_sets;
    if (target != null && (!Number.isSafeInteger(target) || target < 1 || target > MAX_SETS)) return unavailable();
    let logged = 0;
    for (const set of ex.sets) {
      if (!set || !validId(set.id) || setIds.has(set.id) || typeof set.completed !== 'boolean' ||
          typeof set.is_warmup !== 'boolean') return unavailable();
      setIds.add(set.id);
      if (set.completed && !set.is_warmup) logged++;
    }
    // A custom exercise may contain sensitive free text. Never copy its label.
    const title = validId(ex.exercise_id) ? catalog.get(ex.exercise_id) : null;
    const name = typeof title === 'string' && title.trim() && title.length <= MAX_NAME ? title.trim() : null;
    facts.push({id:ex.id, order:ex.order_index, name, logged, target:target ?? null});
  }
  facts.sort((a,b) => a.order - b.order);
  // Focus is explicit. A skipped or out-of-order exercise is not necessarily current.
  const current = focusId == null ? null : facts.find(f => f.id === focusId);
  if (focusId != null && !current) return unavailable();
  const pending = facts.filter(f => f.target !== null && f.logged < f.target);
  const display = f => f ? {name:f.name, logged:f.logged, target:f.target} : null;
  return {
    status:'ok',
    loggedWorkingSets:facts.reduce((n,f) => n + f.logged,0),
    current:display(current),
    nextPlanned:display(pending.find(f => !current || f.order > current.order)),
    openPlannedExercises:pending.length,
    exercisesWithoutTarget:facts.filter(f => f.target === null).length
  };
}

// Call only after the route's environment check. Recheck entitlement here
// without reserving paid inference for a deterministic read. readActive must
// scope by account AND workout, returning the observed revision with the row.
async function workoutRecap({authorization, workoutId, revision, focusId}, services) {
  if (!validId(workoutId) || !validId(revision)) return unavailable();
  try {
    const {user} = await verifyMember(authorization, services);
    if (!user) return unavailable();
    const snapshot = await services.readActive(user.id,workoutId);
    const row = snapshot?.row;
    if (!row || row.id !== workoutId || row.user_id !== user.id || row.completed !== false ||
        snapshot.revision !== revision) return unavailable();
    return recap(row,services.catalog,focusId);
  } catch { return unavailable(); }
}
module.exports = { workoutRecap };
