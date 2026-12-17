/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Progressive Overload Engine (Phase 3)
 *
 * A pure, reusable double-progression engine. NO database calls live here —
 * callers pass in the exercise + history and get back a recommendation. This
 * keeps it testable in Node and reusable across surfaces (workout logger,
 * dashboard, future AI coach).
 *
 * Double progression in one sentence:
 *   Keep the weight and add reps until you hit the TOP of the rep range on
 *   every working set — then add weight and drop back to the BOTTOM of the range.
 *
 * Exposed as `Progression` on window (browser) and module.exports (Node tests).
 *
 * Main entry points:
 *   Progression.analyze(input)        -> recommendation object
 *   Progression.evaluatePRs(sets, pr) -> PR detection / updated bests
 *   Progression.inferEquipment(name)  -> 'dumbbell' | 'barbell' | ...
 *   Progression.estimate1RM(w, reps)  -> Epley estimate
 * ────────────────────────────────────────────────────────────────────────── */

(function (root) {
  'use strict';

  var DEFAULT_LOW  = 8;
  var DEFAULT_HIGH = 12;

  /* ── Tracking units (Phase 4.3.9B CP3d-2a) ────────────────────────────────
   * ONE semantic classification of what a prescription's numbers MEAN, so no
   * surface has to compare `tracking_type` strings itself and drift.
   *
   * Why this matters beyond labels: `workout_sets.reps` is a bare integer that
   * holds repetitions for a rep exercise and SECONDS for a timed one. Every
   * rep-based calculation — volume (w × reps), Epley 1RM, best_reps — is
   * nonsense for a hold, and `personal_records` is persistent, so a single
   * weighted timed set used to write a permanent false record.
   *
   * UNKNOWN is a real answer, not a failure to decide. It covers distance and
   * time_distance (whose stored magnitude is genuinely ambiguous today), a
   * missing or unrecognized tracking_type, and any exercise the canonical
   * catalog cannot resolve. It must NEVER degrade to reps: guessing "reps" is
   * exactly how a 45-second hold became a 45-rep personal record. */
  var TRACKING_UNIT = { REPS: 'reps', SECONDS: 'sec', UNKNOWN: 'unknown' };

  var TRACKING_UNIT_BY_TYPE = {
    weight_reps:         TRACKING_UNIT.REPS,
    bodyweight_reps:     TRACKING_UNIT.REPS,
    weighted_bodyweight: TRACKING_UNIT.REPS,
    time:                TRACKING_UNIT.SECONDS,
    // Stored magnitude is not trustworthy as a unit today, so it stays neutral
    // rather than being labelled with default_unit.
    distance:            TRACKING_UNIT.UNKNOWN,
    time_distance:       TRACKING_UNIT.UNKNOWN
  };

  // Resolve a canonical `exercises.tracking_type` to its unit. Anything else —
  // null, undefined, non-string, unrecognized — is UNKNOWN.
  function trackingUnit(trackingType) {
    if (typeof trackingType !== 'string') return TRACKING_UNIT.UNKNOWN;
    var unit = TRACKING_UNIT_BY_TYPE[trackingType];
    return unit || TRACKING_UNIT.UNKNOWN;
  }

  // Only a positively rep-tracked exercise may enter rep-based math.
  function isRepTracked(trackingType) {
    return trackingUnit(trackingType) === TRACKING_UNIT.REPS;
  }

  // Did a caller actually supply tracking metadata? Callers that predate this
  // seam omit it entirely and must keep their existing behaviour exactly.
  function hasTrackingMeta(source, key) {
    return !!source && source[key] !== undefined && source[key] !== null;
  }

  // Default working-set target for a brand-new exercise with no prescription.
  var DEFAULT_TARGET_SETS = 3;
  // History must span more than one session before it can establish a target —
  // a single recent (possibly incomplete) workout must never set the target.
  var MIN_SESSIONS_FOR_ESTABLISHED_TARGET = 2;

  // ── Helpers ───────────────────────────────────────────────────────────────
  function num(v) {
    if (v === '' || v === null || v === undefined) return null;
    var n = parseFloat(v);
    return isNaN(n) ? null : n;
  }

  // Drop trailing ".0" so 135 shows as "135", 137.5 stays "137.5".
  function fmtNum(n) {
    if (n === null || n === undefined || isNaN(n)) return '';
    return (Math.round(n * 10) / 10).toString();
  }

  // A prescription range as people read it: "8–10", but a fixed target is
  // "10", never "10–10" (owner-reported 2026-11-16).
  function rangeText(low, high) {
    return low === high ? String(low) : low + '–' + high;
  }

  // ── Equipment inference (drives rounding + jump size) ──────────────────────
  // Order matters: more specific patterns are checked first.
  function inferEquipment(name) {
    var n = (name || '').toLowerCase();
    if (/(plank|push.?up|pull.?up|chin.?up|\bdip\b|sit.?up|crunch|leg raise|dead ?bug|russian twist|hanging|mountain climber|burpee|bodyweight|hollow|superman)/.test(n)) return 'bodyweight';
    if (/(dumbbell|\bdb\b|goblet|farmer|suitcase)/.test(n)) return 'dumbbell';
    if (/(cable|pushdown|pulldown|pull.?down|lat pull|face pull|rope)/.test(n)) return 'cable';
    if (/(machine|leg press|leg curl|leg extension|pec deck|hack squat|smith|hammer strength)/.test(n)) return 'machine';
    if (/(barbell|bench press|deadlift|squat|overhead press|\bohp\b|romanian|\brdl\b|hip thrust|bent.?over row|\bbench\b|clean|snatch|press)/.test(n)) return 'barbell';
    return 'other';
  }

  // Equipment resolution seam (Phase 4.2.1E): prefer explicit exercise metadata
  // supplied by the caller (from the shared Exercise-Intelligence layer /
  // `exercises` row — e.g. ExerciseIntelligence.getProgressionMeta(ex).equipment)
  // over parsing it back out of the name. The name regex stays as the fallback
  // for unresolved/custom exercises. PARITY: when no `equipment` is supplied this
  // returns exactly inferEquipment(name), so existing callers are unchanged.
  function resolveEquipment(input) {
    var provided = input && input.equipment;
    if (provided) {
      var e = String(provided).toLowerCase();
      var known = { bodyweight: 1, dumbbell: 1, cable: 1, machine: 1, barbell: 1, other: 1 };
      return known[e] ? e : 'other';
    }
    return inferEquipment((input && input.exerciseName) || '');
  }

  // Round to a sensible plate increment, never below zero.
  // Dumbbells & everything else round to the nearest 5 lb — always achievable.
  function roundWeight(w, equip) {
    if (w === null || w === undefined || isNaN(w)) return null;
    if (w <= 0) return 0;
    var step = 5; // nearest 5 lb is universally loadable; safe default for all equipment
    return Math.max(0, Math.round(w / step) * step);
  }

  // How much weight to add when the user earns an increase.
  function weightIncrement(equip, name) {
    if (equip === 'bodyweight') return 0;
    if (equip === 'dumbbell') return 5;
    // Heavy lower-body barbell lifts tolerate a bigger jump.
    if (equip === 'barbell' && /(squat|deadlift|hip thrust)/.test((name || '').toLowerCase())) return 10;
    return 5; // barbell upper, cable, machine, other
  }

  // Epley estimated 1RM. reps <= 1 returns the weight itself.
  function estimate1RM(w, reps) {
    w = num(w); reps = num(reps);
    if (w === null || reps === null || reps <= 0) return null;
    if (reps === 1) return w;
    return w * (1 + reps / 30);
  }

  // ── Set / session shaping ──────────────────────────────────────────────────
  // A "session" = { date, sets: [{ weight, reps, completed, is_warmup }] }.
  // Working sets = completed, non-warmup sets that actually have reps. If none
  // were marked completed, fall back to any non-warmup sets with reps so a user
  // who logs but doesn't tick checkboxes still gets a recommendation.
  function workingSets(session) {
    if (!session || !session.sets) return [];
    var withReps = session.sets.filter(function (s) {
      return !s.is_warmup && num(s.reps) !== null;
    });
    var done = withReps.filter(function (s) { return s.completed; });
    return done.length ? done : withReps;
  }

  // The weight the working sets were actually performed at: the most common
  // weight (ties break toward the heavier load). Null for bodyweight work.
  function pickBaseWeight(sets) {
    var counts = {};
    sets.forEach(function (s) {
      var w = num(s.weight);
      if (w === null) return;
      counts[w] = (counts[w] || 0) + 1;
    });
    var keys = Object.keys(counts);
    if (!keys.length) return null;
    var bestW = null, bestC = -1;
    keys.forEach(function (k) {
      var w = parseFloat(k), c = counts[k];
      if (c > bestC || (c === bestC && w > bestW)) { bestC = c; bestW = w; }
    });
    return bestW;
  }

  // Reps performed at the base weight (or all reps for bodyweight work).
  function repsAtWeight(sets, base) {
    var arr = sets.filter(function (s) {
      return base === null ? num(s.reps) !== null : num(s.weight) === base;
    }).map(function (s) { return num(s.reps); }).filter(function (r) { return r !== null; });
    if (!arr.length) {
      arr = sets.map(function (s) { return num(s.reps); }).filter(function (r) { return r !== null; });
    }
    return arr;
  }

  // Every set the user set up that session (non-warmup, has reps) — completed
  // OR not. This is the PRESCRIBED/attempted set count, used to figure out the
  // target set count. It must stay separate from the COMPLETED set count so an
  // incomplete session never shrinks the target (see resolveTargetSets).
  function loggedSets(session) {
    if (!session || !session.sets) return [];
    return session.sets.filter(function (s) {
      return !s.is_warmup && num(s.reps) !== null;
    });
  }

  // ── Exercise classification (Phase 3 stub — minimum viable architecture) ────
  // Deliberately lightweight. There is NO classification table, AI, or volume
  // science here yet. This is the single seam future phases extend:
  //   • classifyExercise()           → replace the regex with a lookup table
  //   • EXERCISE_CATEGORY_DEFAULTS   → per-category / per-goal default sets
  //   • VOLUME_LANDMARKS             → MEV / MAV / MRV per category (AI volume)
  // Callers only ever ask for defaultTargetSets(name), so the internals can grow
  // without touching the engine or the UI.
  var COMPOUND_RE = /(squat|deadlift|bench|press|\brow\b|pulldown|pull.?up|chin.?up|\bdip\b|lunge|hip thrust|clean|snatch|thruster|leg press)/i;

  function classifyExercise(name) {
    return COMPOUND_RE.test(name || '') ? 'compound' : 'isolation';
  }

  // Per-category defaults. Both 3 working sets for now (per spec) — the shape
  // lets a future version tune compound vs. isolation independently.
  var EXERCISE_CATEGORY_DEFAULTS = {
    compound:  { defaultSets: DEFAULT_TARGET_SETS },
    isolation: { defaultSets: DEFAULT_TARGET_SETS }
  };

  // Placeholder ONLY — not consulted by any logic yet. Reserved so future AI
  // volume work (MEV/MAV/MRV weekly set landmarks per category) has a home.
  var VOLUME_LANDMARKS = {
    compound:  { mev: null, mav: null, mrv: null },
    isolation: { mev: null, mav: null, mrv: null }
  };

  // `mechanics` ('compound'|'isolation') is the Phase 4.2.1E metadata seam: when
  // supplied (e.g. ExerciseIntelligence.getMechanics(ex)) it overrides the name
  // regex. Both categories map to the same default today, so this is a pure
  // wiring seam with no behavioral change — parity when mechanics is omitted.
  function defaultTargetSets(name, mechanics) {
    var cls = (mechanics === 'compound' || mechanics === 'isolation') ? mechanics : classifyExercise(name);
    var conf = EXERCISE_CATEGORY_DEFAULTS[cls] || EXERCISE_CATEGORY_DEFAULTS.isolation;
    return conf.defaultSets;
  }

  // The user's established logged set count, but ONLY when history is deep
  // enough to be meaningful (>= MIN_SESSIONS_FOR_ESTABLISHED_TARGET sessions).
  // A single recent session — which may be incomplete — never counts. Uses the
  // most common LOGGED (set-up, not completed) count so an unfinished workout
  // can't shrink the target. Ties break toward more sets. Returns null if there
  // isn't enough history to establish a target.
  function establishedTargetSets(history) {
    var counts = (history || []).map(function (s) { return loggedSets(s).length; })
                                .filter(function (n) { return n > 0; });
    if (counts.length < MIN_SESSIONS_FOR_ESTABLISHED_TARGET) return null;
    var freq = {};
    counts.forEach(function (c) { freq[c] = (freq[c] || 0) + 1; });
    var bestC = null, bestF = -1;
    Object.keys(freq).forEach(function (k) {
      var c = parseInt(k, 10), f = freq[k];
      if (f > bestF || (f === bestF && c > bestC)) { bestF = f; bestC = c; }
    });
    return bestC;
  }

  // Resolve how many sets the user SHOULD do, independent of how many they
  // actually completed last time. Priority:
  //   1. programmed/prescribed sets passed in (program exercise)
  //   2. an explicit previous prescription passed in
  //   3. the user's established target from SUFFICIENT history (never one session)
  //   4. category default (compound/isolation → 3 for now)
  function resolveTargetSets(input, history) {
    var t = num(input.targetSets);
    if (t && t > 0) return Math.round(t);
    var p = num(input.prescribedSets);
    if (p && p > 0) return Math.round(p);
    var established = establishedTargetSets(history);
    if (established) return established;
    return defaultTargetSets(input.exerciseName, input.mechanics);
  }

  // ── Display formatting ─────────────────────────────────────────────────────
  function formatPerformance(sets) {
    var rich = sets.map(function (s) { return { w: num(s.weight), r: num(s.reps) }; })
                   .filter(function (s) { return s.r !== null; });
    if (!rich.length) return '';
    var weights = rich.map(function (s) { return s.w; });
    var uniform = weights.every(function (w) { return w === weights[0]; });
    if (uniform) {
      var wLabel = weights[0] === null ? 'BW' : fmtNum(weights[0]);
      return wLabel + ' × ' + rich.map(function (s) { return s.r; }).join(', ');
    }
    return rich.map(function (s) {
      return (s.w === null ? 'BW' : fmtNum(s.w)) + '×' + s.r;
    }).join(', ');
  }

  function formatRecommendation(weight, reps, setCount) {
    var wLabel = (weight === null || weight === undefined) ? 'BW' : fmtNum(weight);
    var repsList = [];
    for (var i = 0; i < setCount; i++) repsList.push(reps);
    return wLabel + ' × ' + repsList.join(', ');
  }

  // ── Plateau / decline detection (owner rule 2026-11-30) ───────────────────
  // A plateau means "you've had enough chances to progress at this load": a
  // baseline workout plus three later chances to beat it, spanning 14+ days of
  // TRAINING dates. Progress is measured on the WHOLE exercise — total reps
  // across the working sets at the working load — so adding reps to a lagging
  // set counts, and reps merely shifting between sets (same total) is a hold.
  //
  // Only COMPARABLE workouts count: same load, same working-set count and the
  // same SAVED prescribed rep range. The run stops at the first workout that
  // differs, so a weight increase, a lower assist or a changed prescription
  // starts a fresh baseline and the expected rep drop after a move-up can never
  // read as a plateau. A harder variation is a different exercise with its own
  // history. Incomplete workouts (fewer working sets than the target) are left
  // out rather than ending the run.
  //
  // Evidence must be complete. A workout with no saved rep range (every legacy
  // workout) or no training date cannot be proven comparable, so it ends the
  // run and the normal progression advice stands.
  //
  // Declining is separate from stalled: flat history stays a plateau forever
  // and never suggests a lighter session. That is only offered when the
  // plateau rule is met AND the two latest comparable workouts each fell below
  // the prescribed minimum on at least half their working sets, after an
  // earlier workout at this load met the minimum on every working set.
  //
  // Session fields read here (callers set them from saved rows):
  //   trainedOn  workouts.date — the day the user trained ('YYYY-MM-DD')
  //   savedAt    workouts.created_at — tie-break for the same training day
  //   repsLow / repsHigh  the saved prescription for that exercise
  var PLATEAU_MIN_WORKOUTS = 4;    // baseline + three chances to beat it
  var PLATEAU_MIN_DAYS = 14;       // baseline → newest, in training days
  // History selection shared by both screens: every workout trained within
  // this many days of the newest one, up to the cap. Six weeks always holds a
  // 14-day baseline, however often the exercise is trained.
  var PLATEAU_LOOKBACK_DAYS = 42;
  var PLATEAU_MAX_WORKOUTS = 40;

  // The ONE training-day calculation both screens use: a calendar date
  // ('YYYY-MM-DD', or a timestamp starting with one) → whole days since epoch.
  // The date is read as written, so no time zone can shift it. Anything else
  // is null: no reliable date, no plateau verdict.
  function trainingDay(value) {
    if (typeof value !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = Date.UTC(y, mo - 1, d);
    var check = new Date(t);
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
    return Math.round(t / 86400000);
  }

  function savedTime(session) {
    var t = session && session.savedAt != null ? new Date(session.savedAt).getTime() : NaN;
    return isFinite(t) ? t : -Infinity;
  }

  // Newest training day first, then newest save; a missing date sorts last.
  function orderByTraining(sessions) {
    return (sessions || []).map(function (s, i) { return { s: s, i: i, d: trainingDay(s && s.trainedOn) }; })
      .sort(function (a, b) {
        var da = a.d === null ? -Infinity : a.d, db = b.d === null ? -Infinity : b.d;
        if (da !== db) return db - da;
        var ta = savedTime(a.s), tb = savedTime(b.s);
        if (ta !== tb) return tb - ta;
        return a.i - b.i;
      })
      .map(function (x) { return x.s; });
  }

  // Shared history selection. workout.html runs it over workout METADATA to
  // decide which sets to fetch; analyze() runs it again over whatever a screen
  // passes, so a screen holding more history (workout-complete loads it all)
  // still reaches the same verdict. opts.extraDays widens the fetch only.
  function selectPlateauHistory(sessions, opts) {
    var ordered = orderByTraining(sessions);
    var newest = ordered.length ? trainingDay(ordered[0] && ordered[0].trainedOn) : null;
    if (newest === null) return [];
    var cutoff = newest - PLATEAU_LOOKBACK_DAYS - ((opts && num(opts.extraDays)) || 0);
    var out = [];
    for (var i = 0; i < ordered.length && out.length < PLATEAU_MAX_WORKOUTS; i++) {
      var d = trainingDay(ordered[i] && ordered[i].trainedOn);
      if (d !== null && d < cutoff) break;
      out.push(ordered[i]);
    }
    return out;
  }

  // The comparable shape of one workout: its working load, the reps of the
  // working sets at that load, and whether the sets were split across loads.
  function comparableShape(session) {
    var ws = workingSets(session);
    if (!ws.length) return null;
    var load = pickBaseWeight(ws);
    var reps = ws.filter(function (s) {
      return load === null ? num(s.weight) === null : num(s.weight) === load;
    }).map(function (s) { return num(s.reps); });
    var total = reps.reduce(function (a, r) { return a + r; }, 0);
    return { load: load, reps: reps, sets: reps.length, total: total, mixed: reps.length !== ws.length };
  }

  // Only a workout whose SAVED range matches today's prescription is comparable.
  function samePrescription(session, low, high) {
    return num(session && session.repsLow) === low && num(session && session.repsHigh) === high;
  }

  function hasSavedTarget(session) {
    return num(session && session.repsLow) !== null && num(session && session.repsHigh) !== null;
  }

  // Newest → oldest, stop at the first LOGGED workout with no saved target.
  // This runs before any other filter (load policy, incomplete skip), so a
  // newer workout whose target is unknown can never be stepped over to build a
  // plateau out of older records. A row with nothing logged is no evidence
  // either way and is passed through.
  function cutAtMissingTarget(sessions) {
    var out = [];
    for (var i = 0; i < (sessions || []).length; i++) {
      var s = sessions[i];
      if (workingSets(s).length && !hasSavedTarget(s)) break;
      out.push(s);
    }
    return out;
  }

  // The range a workout DISPLAYS on its Goal row, as the workout_exercises
  // columns workout.html saves: the prescription, or the 8–12 default analyze()
  // shows when none was prescribed — the same normalisation analyze() uses.
  // Anything the database CHECK would reject is saved as no target (both null).
  function targetColumns(repsLow, repsHigh) {
    var low = num(repsLow), high = num(repsHigh);
    if (low === null || high === null || low > high) { low = DEFAULT_LOW; high = DEFAULT_HIGH; }
    var ok = Number.isInteger(low) && Number.isInteger(high) && low >= 1 && high >= low && high <= 2147483647;
    return ok ? { reps_low: low, reps_high: high } : { reps_low: null, reps_high: null };
  }

  function detectPlateau(history, opts) {
    opts = opts || {};
    var low = num(opts.repsLow), high = num(opts.repsHigh);
    if (low === null || high === null || low > high) { low = DEFAULT_LOW; high = DEFAULT_HIGH; }
    var target = num(opts.targetSets) || 0;
    var out = { plateau: false, declining: false, sessions: 0, chances: 0, spanDays: null, baselineTotal: null, load: null };

    // Newest → oldest run of comparable, completed workouts.
    var run = [];
    var key = null;
    var list = history || [];
    for (var i = 0; i < list.length; i++) {
      var shape = comparableShape(list[i]);
      if (!shape) continue;                       // exercise skipped — no evidence
      // Target first: a missing or different saved range ends the run even
      // when the workout is also incomplete, so it can never be skipped over.
      if (!samePrescription(list[i], low, high)) break;
      if (shape.mixed) break;
      // Set count (2026-11-30 review): compare against the set count that
      // workout was PRESCRIBED, not today's. A workout-length override can
      // prescribe fewer sets for the same exercise, and a completed shorter
      // prescription must start a fresh baseline, never be skipped as an
      // unfinished workout so the run reaches older history.
      var savedSets = num(list[i].targetSets);
      if (savedSets !== null) {
        if (savedSets !== target) break;           // different prescription → new baseline
        if (shape.sets < savedSets) continue;      // unfinished at the same prescription → excluded
        if (shape.sets > savedSets) break;         // extra sets → totals not comparable
      } else if (shape.sets !== target) {
        break;                                     // prescription unknown: short ≠ provably unfinished
      }
      if (key === null) key = shape;
      else if (shape.load !== key.load || shape.sets !== key.sets) break;
      run.push({ shape: shape, day: trainingDay(list[i].trainedOn) });
    }
    out.sessions = run.length;
    out.load = key ? key.load : null;             // the load every workout in the run shares
    if (run.length < PLATEAU_MIN_WORKOUTS) return out;

    var chron = run.slice().reverse();            // oldest first
    var baseIdx = 0;                              // a new best becomes the baseline
    for (var j = 1; j < chron.length; j++) {
      if (chron[j].shape.total > chron[baseIdx].shape.total) baseIdx = j;
    }
    var last = chron.length - 1;
    out.chances = last - baseIdx;
    out.baselineTotal = chron[baseIdx].shape.total;
    if (out.chances < PLATEAU_MIN_WORKOUTS - 1) return out;

    // Every workout from the baseline on needs a training date; a gap means we
    // can't prove the 14 days, so the normal advice stands.
    for (var k = baseIdx; k <= last; k++) if (chron[k].day === null) return out;
    out.spanDays = chron[last].day - chron[baseIdx].day;
    if (out.spanDays < PLATEAU_MIN_DAYS) return out;
    out.plateau = true;

    // Decline: the two latest each below the minimum on ≥ half their sets…
    var belowHalf = function (shape) {
      var below = shape.reps.filter(function (r) { return r < low; }).length;
      return below * 2 >= shape.sets;
    };
    // …after an earlier workout at this load met the minimum on every set.
    var metBefore = chron.slice(0, last - 1).some(function (c) {
      return c.shape.reps.every(function (r) { return r >= low; });
    });
    out.declining = belowHalf(chron[last].shape) && belowHalf(chron[last - 1].shape) && metBefore;
    return out;
  }

  // ── Main engine ────────────────────────────────────────────────────────────
  /* ── Load policy & reference history (Phase 4.3.9B) ───────────────────────
   * Which past sessions may set the next recommendation. Without a policy the
   * newest session always wins — so one bodyweight session, one set of blank
   * weights or one skipped exercise used to erase a weighted baseline. A caller
   * that passes `load` gets a filtered history instead; one that omits it keeps
   * the historical behaviour exactly.
   *
   *   none      an equipment-free Program exercise. Only sessions without
   *             external load count, and 0 lb reads as bodyweight.
   *   required  a catalog weight_reps lift that is not bodyweight-capable.
   *             Only sessions with a recorded weight count (0 lb is a real,
   *             recorded value here); blank weights never make it bodyweight.
   *   optional  bodyweight-capable (catalog is_bodyweight). Sessions with a
   *             recorded weight win over blank ones; 0 lb reads as bodyweight,
   *             so it never earns a "+5 lb" jump.
   *   unknown   custom, legacy or unresolved. Like optional, but 0 lb keeps
   *             its stored meaning because the exercise cannot be vouched for.
   *
   * Every policy ignores a session with no working sets (a skipped exercise),
   * and every policy except `none` ignores sessions logged inside an
   * equipment-free Program (`session.equipmentFree`), so Bodyweight Foundations
   * never replaces the baseline a gym workout progresses from. */
  var LOAD_POLICY = { NONE: 'none', REQUIRED: 'required', OPTIONAL: 'optional', UNKNOWN: 'unknown' };
  var LOAD_POLICY_SET = { none: true, required: true, optional: true, unknown: true };

  // Derive the policy from catalog metadata — never from the exercise name.
  // meta: { noLoad, isBodyweight, trackingType }; a missing catalog row is unknown.
  function loadPolicy(meta) {
    meta = meta || {};
    if (meta.noLoad === true) return LOAD_POLICY.NONE;
    if (meta.isBodyweight === true) return LOAD_POLICY.OPTIONAL;
    if (meta.isBodyweight === false && meta.trackingType === 'weight_reps') return LOAD_POLICY.REQUIRED;
    return LOAD_POLICY.UNKNOWN;
  }

  function hasRecordedWeight(session) {
    return workingSets(session).some(function (s) { return num(s.weight) !== null; });
  }
  function hasExternalLoad(session) {
    return workingSets(session).some(function (s) { var w = num(s.weight); return w !== null && w > 0; });
  }
  // A copy of the session with 0 lb read as "no external load". Stored data is
  // never touched.
  function zeroAsBodyweight(session) {
    var copy = {};
    Object.keys(session).forEach(function (k) { copy[k] = session[k]; });
    copy.sets = (session.sets || []).map(function (s) {
      var w = num(s.weight);
      if (w === null || w > 0) return s;
      var c = {};
      Object.keys(s).forEach(function (k) { c[k] = s[k]; });
      c.weight = null;
      return c;
    });
    return copy;
  }

  function referenceHistory(history, policy) {
    var sessions = history.filter(function (s) { return workingSets(s).length > 0; });
    if (policy === LOAD_POLICY.NONE) {
      return sessions.filter(function (s) { return !hasExternalLoad(s); }).map(zeroAsBodyweight);
    }
    sessions = sessions.filter(function (s) { return !(s && s.equipmentFree === true); });
    var recorded = sessions.filter(hasRecordedWeight);
    if (policy === LOAD_POLICY.REQUIRED || recorded.length) sessions = recorded;
    return policy === LOAD_POLICY.OPTIONAL ? sessions.map(zeroAsBodyweight) : sessions;
  }

  /* Deeper baseline (Phase 4.3.9B). The workout screen loads only its newest
   * sessions. When none of them can anchor the policy — e.g. seven Bodyweight
   * Foundations sessions in a row on top of a weighted one — the caller scans
   * older sessions and appends the newest one that can. Both helpers are pure;
   * the caller owns the (bounded) reads. */
  function isAnchor(session, policy) {
    if (!workingSets(session).length) return false;
    if (policy === LOAD_POLICY.NONE) return !hasExternalLoad(session);
    return !(session && session.equipmentFree === true) && hasRecordedWeight(session);
  }

  // True when a known policy has no anchor session in `history`.
  function needsDeeperBaseline(history, policy) {
    if (!LOAD_POLICY_SET[policy]) return false;
    return !(history || []).some(function (s) { return isAnchor(s, policy); });
  }

  // The newest anchor among older sessions (newest first), or null.
  function findBaseline(sessions, policy) {
    if (!LOAD_POLICY_SET[policy]) return null;
    var list = sessions || [];
    for (var i = 0; i < list.length; i++) if (isAnchor(list[i], policy)) return list[i];
    return null;
  }

  function analyze(input) {
    input = input || {};
    var name = input.exerciseName || '';
    /* Assisted machine work (Assisted Pull-Up, Assisted Dip). The logged weight
     * is the machine's counterweight, so LESS weight is HARDER: progress means
     * lowering the assist, and a deload means adding it back. Only a caller that
     * passes the catalog flag (`exercises.is_assisted`) gets this; anything else
     * is byte-identical. Equipment is pinned to machine so the 5 lb step applies
     * (the name regex would read "pull-up"/"dip" as bodyweight with no step). */
    var assisted = input.assisted === true;
    var equip = assisted ? 'machine' : resolveEquipment(input);

    var low = num(input.repsLow);
    var high = num(input.repsHigh);
    if (low === null || high === null || low > high) { low = DEFAULT_LOW; high = DEFAULT_HIGH; }

    var rawHistory = Array.isArray(input.history) ? input.history : [];
    var history = rawHistory;
    if (LOAD_POLICY_SET[input.load] === true) history = referenceHistory(history, input.load);
    var last = history.length ? history[0] : null;
    var lastWorking = workingSets(last);

    // Unit-aware goal text. A caller may pass an already-resolved `unit`
    // (workout.html does, so an UNRESOLVED exercise stays neutral instead of
    // silently reading "reps") or a raw `trackingType`. Passing NEITHER keeps
    // the historical " reps" suffix, so every pre-CP3d-2a call site is
    // byte-identical.
    var goalUnit = (typeof input.unit === 'string' && input.unit)
      ? input.unit
      : (hasTrackingMeta(input, 'trackingType')
          ? trackingUnit(input.trackingType)
          : TRACKING_UNIT.REPS);
    var goalSuffix = goalUnit === TRACKING_UNIT.REPS ? ' reps'
                   : goalUnit === TRACKING_UNIT.SECONDS ? ' sec'
                   : '';                       // unknown → no noun, never a guess
    var goalRange = {
      low: low, high: high, unit: goalUnit,
      display: rangeText(low, high) + goalSuffix
    };

    // Unit- and load-aware coaching copy (Phase 4.3.9B). Only a caller that
    // supplied tracking metadata gets it; one that omits it keeps the historical
    // wording byte-for-byte. The numbers and actions never change — only the
    // words: a timed target reads in seconds, and an equipment-free exercise is
    // never told to pick, add or increase weight.
    var unitAware = (typeof input.unit === 'string' && !!input.unit) ||
                    hasTrackingMeta(input, 'trackingType');
    var timed  = unitAware && goalUnit === TRACKING_UNIT.SECONDS;
    var noun   = timed ? ' sec' : ' reps';
    // No-load wording needs the caller to SAY bodyweight. A name-inferred
    // "bodyweight" (Push-Up, Plank) can still be loaded in a gym workout, so it
    // keeps the weight-oriented wording.
    var noLoad = unitAware && hasTrackingMeta(input, 'equipment') && equip === 'bodyweight';
    // The "hold the top" note fix (owner decision 2026-11-17, 4.3.9-L). A caller
    // may pass `noLoadNote: true` for a catalog-confirmed bodyweight-reps or timed
    // exercise with no weight entered today, in ANY Program. It changes only the
    // WORDS, and only when the session being read carried no load either, so a
    // client who loads the exercise keeps every piece of weight advice. Numbers,
    // actions, equipment and the weight input are untouched.
    var lastLoaded = lastWorking.some(function (s) { var w = num(s.weight); return w !== null && w > 0; });
    if (!noLoad && unitAware && input.noLoadNote === true && !lastLoaded) noLoad = true;
    var withUnit = function (display) { return timed && display ? display + ' sec' : display; };
    if (assisted) noLoad = false;

    // ── No history → empty state, lean on programmed targets if present ──────
    if (!lastWorking.length) {
      var pw = num(input.programmedWeight);
      var pr = num(input.programmedReps);
      var recReps = pr !== null ? pr : low;
      var recSets = resolveTargetSets(input, history);
      var startWeight = pw !== null ? roundWeight(pw, equip) : null;
      var note;
      if (assisted && startWeight !== null) {
        note = 'Start around ' + fmtNum(startWeight) + ' lb of assist and aim for ' + rangeText(low, high) + noun + '. Less assist makes it harder.';
      } else if (assisted) {
        note = 'Pick an assist weight that lets you do ' + rangeText(low, high) + noun + '. Less assist makes it harder — we\'ll guide you next time.';
      } else if (startWeight !== null) {
        note = 'Start around ' + fmtNum(startWeight) + ' lb and aim for ' + rangeText(low, high) + noun + '.';
      } else if (equip === 'bodyweight') {
        note = 'Log your sets — aim for ' + rangeText(low, high) + noun + ' and we\'ll guide you next time.';
      } else {
        note = 'Pick a weight you can do for ' + rangeText(low, high) + noun + '. We\'ll guide your progression next time.';
      }
      return {
        hasHistory: false,
        equipment: equip,
        goalRange: goalRange,
        lastPerformance: null,
        recommendedWeight: startWeight,
        recommendedReps: recReps,
        recommendedSets: recSets,
        recommendedDisplay: withUnit(formatRecommendation(startWeight, recReps, recSets)),
        action: 'start',
        plateau: false,
        deloadSuggested: false,
        deloadWeight: null,
        deloadReason: null,
        coachNote: note
      };
    }

    // ── Analyse last performance ────────────────────────────────────────────
    var base = pickBaseWeight(lastWorking);
    var repsArr = repsAtWeight(lastWorking, base);
    var minReps = Math.min.apply(null, repsArr);
    var maxReps = Math.max.apply(null, repsArr);

    // Target set count is resolved INDEPENDENTLY of how many sets were actually
    // completed — an incomplete session must never shrink the target. lastWorking
    // is the COMPLETED set count (or all logged sets when none were ticked).
    var targetSets    = resolveTargetSets(input, history);
    var completedSets = lastWorking.length;
    // Was the last session finished? Judge it against the set count THAT
    // session prescribed (its saved target), not today's: a workout-length
    // choice can prescribe 2 sets one day and 4 the next, and a finished 2-set
    // day is finished. A legacy row with no saved target gives no evidence, so
    // today's target stays the bar (the previous, cautious rule).
    var lastPrescribed = last ? num(last.targetSets) : null;
    var finishedBar = (lastPrescribed !== null && lastPrescribed > 0) ? Math.round(lastPrescribed) : targetSets;

    var action, recWeight, recReps, note;
    var inc = weightIncrement(equip, name);

    // ── Incomplete session: completed fewer sets than it prescribed ──────────
    // Hold the weight, keep TODAY's target set count, and ask the user to
    // finish all sets before earning a weight increase. Never reduce the target.
    if (completedSets < finishedBar) {
      recWeight = base;
      recReps = Math.min(high, Math.max(low, isFinite(maxReps) ? maxReps : low));
      return {
        hasHistory: true,
        equipment: equip,
        goalRange: goalRange,
        lastPerformance: { weight: base, reps: repsArr, display: withUnit(formatPerformance(lastWorking)) },
        recommendedWeight: recWeight,
        recommendedReps: recReps,
        recommendedSets: targetSets,
        recommendedDisplay: withUnit(formatRecommendation(recWeight, recReps, targetSets)),
        action: 'incomplete',
        plateau: false,
        deloadSuggested: false,
        deloadWeight: null,
        deloadReason: null,
        coachNote: noLoad ? 'Complete all target sets before progressing.'
                 : assisted ? 'Complete all target sets before lowering the assist.'
                          : 'Complete all target sets before increasing weight.'
      };
    }

    // Weight only increases when the top of the range is hit across ALL the sets
    // the last session prescribed — guaranteed here because completedSets >=
    // finishedBar (its saved target, or today's target for a legacy row).
    var allHitHigh = repsArr.length > 0 && minReps >= high;

    if (allHitHigh) {
      // Earned the increase: bump weight, reset to bottom of range.
      action = 'increase';
      if (assisted && base !== null) {
        // Reverse progression: earning it means LESS counterweight.
        recReps = low;
        if (base <= 0) {
          recWeight = 0;
          recReps = high;
          note = 'You hit the top of the range on every set with no assist. You\'re ready for the unassisted version.';
        } else {
          recWeight = roundWeight(Math.max(0, base - inc), equip);
          if (recWeight >= base) recWeight = Math.max(0, base - inc); // guard rounding that doesn't move
          note = 'Strong — you hit the top of the range on every set. Drop the assist to ' + fmtNum(recWeight) +
                 ' lb and build back from ' + low + noun + '.';
        }
      } else if (assisted) {
        recWeight = null;
        recReps = high;
        note = 'You hit the top of the range on every set. Log your assist weight so we can tell you when to lower it.';
      } else if (base === null || equip === 'bodyweight' || inc === 0) {
        recWeight = base; // bodyweight — can't add load
        recReps = high;
        if (noLoad) {
          // Bodyweight Exercise Progression v1: never grow past the ceiling. The
          // step-up decision (two sessions at the top) is bodyweight-progression.js's.
          note = 'You hit the top of the range on every set. Hold ' + high + noun + ' and keep your form solid.';
        } else {
          note = 'You topped the ' + (timed ? 'range' : 'rep range') + '. Add ' + (timed ? 'time' : 'reps') +
                 ' beyond ' + high + (timed ? ' sec' : '') + ', add load, or move to a harder variation.';
        }
      } else {
        recWeight = roundWeight(base + inc, equip);
        if (recWeight <= base) recWeight = base + inc; // guard rounding that doesn't move
        recReps = low;
        note = 'Strong — you hit the top of the range on every set. Move up to ' + fmtNum(recWeight) + ' lb and build back from ' + low + noun + '.';
      }
    } else if (minReps >= low) {
      // In range → hold weight, push reps toward the top.
      action = 'hold';
      recWeight = base;
      if (minReps === maxReps && maxReps < high) {
        recReps = Math.min(high, maxReps + 1);
        note = 'Add 1 ' + (timed ? 'sec' : 'rep') + (noLoad ? '' : assisted ? ' before lowering the assist' : ' before increasing weight') +
               ' — aim for ' + recReps + (timed ? ' sec' : '') + ' on every set.';
      } else if (maxReps < high) {
        recReps = maxReps; // bring the lagging sets up to your top set first
        note = 'Match your top set (' + maxReps + noun + ') on every set, then keep adding ' +
               (timed ? 'time' : 'reps') + ' toward ' + high + (timed ? ' sec' : '') + '.';
      } else {
        // Top set already at the ceiling but a lagging set held it back.
        recReps = high;
        note = 'Bring every set up to ' + high + noun +
               (noLoad ? '.' : assisted ? ', then lower the assist next time.' : ', then add weight next time.');
      }
    } else {
      // Below the bottom of the range → HOLD. Weight is never auto-lowered after
      // a single bad session; any reduction happens only through an accepted
      // deload suggestion (computed below).
      action = 'hold';
      recWeight = base;
      recReps = low;
      note = noLoad ? 'Build up to at least ' + low + noun + ' on every set.'
           : assisted ? 'Stay at this assist until you hit at least ' + low + noun + ' on every set.'
                    : 'Stay at this weight until you hit at least ' + low + noun + ' on every set.';
    }

    // ── Plateau & lighter-session suggestion (advisory only) ────────────────
    // Only ever on a HOLD: an earned increase shows neither. Rep-tracked work
    // only — the caller must positively say so (workout.html passes `unit`,
    // workout-complete passes the catalog `trackingType`); timed, distance and
    // unresolved exercises keep their flag off. The recommended (pre-filled)
    // weight stays at the current load; deloadWeight is what the user gets IF
    // they accept the lighter session, for this exercise only.
    var plat = { plateau: false, declining: false };
    if (action === 'hold' && unitAware && goalUnit === TRACKING_UNIT.REPS) {
      // Same selection on both screens; `plateauHistory` is the deeper read a
      // screen fetched for this (falls back to `history`).
      var platHistory = cutAtMissingTarget(
        selectPlateauHistory(Array.isArray(input.plateauHistory) ? input.plateauHistory : rawHistory));
      if (LOAD_POLICY_SET[input.load] === true) platHistory = referenceHistory(platHistory, input.load);
      plat = detectPlateau(platHistory, { repsLow: low, repsHigh: high, targetSets: targetSets });
      // One load for the whole verdict: the qualifying history must be at the
      // load today's recommendation comes from. History ordering can make them
      // differ (e.g. a backdated workout at another weight); then the normal
      // advice stands, so a lighter session is never computed from a load the
      // decline wasn't measured at.
      if (plat.load !== base) plat = { plateau: false, declining: false };
    }
    var deloadSuggested = false;
    var deloadReason = null;
    var deloadWeight = null;
    if (plat.plateau && plat.declining) {
      deloadSuggested = true;
      deloadReason = 'decline';
      if (assisted && base !== null) {
        // Easier = MORE assist.
        deloadWeight = roundWeight(base + inc, equip);
        if (deloadWeight <= base) deloadWeight = base + inc;
      } else if (base !== null && equip !== 'bodyweight') {
        deloadWeight = roundWeight(base * 0.9, equip);
        if (deloadWeight >= base) deloadWeight = Math.max(0, base - inc);
      }
      note = 'You fell below ' + low + ' reps on at least half your sets two workouts in a row. '
           + (deloadWeight !== null && assisted
               ? 'Optional: do a lighter session on this exercise — add assist up to about ' + fmtNum(deloadWeight) + ' lb — then rebuild.'
               : deloadWeight !== null
               ? 'Optional: do a lighter session on this exercise — about ' + fmtNum(deloadWeight) + ' lb — then rebuild.'
               : 'Optional: try an easier variation or extra rest for this exercise, then rebuild.');
    } else if (plat.plateau) {
      note += ' Plateau: your last ' + plat.chances + ' workouts (over ' + plat.spanDays +
              ' days) haven\'t beaten your best of ' + plat.baselineTotal + ' total reps at this ' +
              (base === null ? 'level' : assisted ? 'assist' : 'weight') + '.';
    }

    return {
      hasHistory: true,
      equipment: equip,
      goalRange: goalRange,
      lastPerformance: {
        weight: base,
        reps: repsArr,
        display: withUnit(formatPerformance(lastWorking))
      },
      recommendedWeight: recWeight,
      recommendedReps: recReps,
      recommendedSets: targetSets,
      recommendedDisplay: withUnit(formatRecommendation(recWeight, recReps, targetSets)),
      action: action,
      plateau: plat.plateau,
      deloadSuggested: deloadSuggested,
      deloadWeight: deloadWeight,
      deloadReason: deloadReason,
      coachNote: note
    };
  }

  // ── PR detection ───────────────────────────────────────────────────────────
  // sets: completed working sets [{ weight, reps }] from the just-finished
  // workout. prior: the existing personal_records row (or null/empty).
  // Returns { best, updated, hadPrior, prMessages, topMessage }.
  //
  // Priority when describing a single set's PR:
  //   1. heavier weight than ever            -> weight PR
  //   2. same top weight, more reps           -> rep PR at that weight
  //   3. higher estimated 1RM                 -> 1RM PR
  //   4. higher single-set volume (w × reps)  -> volume PR
  function evaluatePRs(sets, prior, options) {
    prior = prior || {};
    var hadPrior = prior.best_weight != null || prior.best_reps != null ||
                   prior.best_volume != null || prior.best_estimated_1rm != null;

    // Second line of defence (Phase 4.3.9B CP3d-2a). The caller already filters
    // non-rep exercises out before reading personal_records; this makes the
    // evaluator itself refuse rather than trusting every future caller to
    // remember. Supplying `trackingType` is optional — omitted means "no
    // metadata", which preserves the original behaviour exactly.
    if (hasTrackingMeta(options, 'trackingType') && !isRepTracked(options.trackingType)) {
      return {
        // Prior bests are echoed back untouched: a no-op must not erase a
        // legitimate record that an earlier rep-tracked session established.
        best: {
          best_weight:        prior.best_weight != null ? num(prior.best_weight) : null,
          best_reps:          prior.best_reps != null ? num(prior.best_reps) : null,
          best_volume:        prior.best_volume != null ? num(prior.best_volume) : null,
          best_estimated_1rm: prior.best_estimated_1rm != null ? num(prior.best_estimated_1rm) : null
        },
        updated: false,
        hadPrior: hadPrior,
        prMessages: [],
        topMessage: null,
        skippedReason: 'non_rep_tracking'
      };
    }

    var best = {
      best_weight:        prior.best_weight != null ? num(prior.best_weight) : null,
      best_reps:          prior.best_reps != null ? num(prior.best_reps) : null,
      best_volume:        prior.best_volume != null ? num(prior.best_volume) : null,
      best_estimated_1rm: prior.best_estimated_1rm != null ? num(prior.best_estimated_1rm) : null
    };

    /* Assisted machine (options.assisted, from `exercises.is_assisted`): the
     * weight is counterweight, so the record is the LOWEST assist, and a rep PR
     * is more reps at that same lowest assist. Volume and estimated 1RM mean
     * nothing for counterweight, so they are echoed back untouched. */
    if (options && options.assisted === true) {
      var aUpdated = false, aMessages = [];
      (sets || []).forEach(function (s) {
        var w = num(s.weight), r = num(s.reps);
        if (w === null || r === null || r <= 0 || w < 0) return;
        var label = null;
        if (best.best_weight === null || w < best.best_weight) {
          label = fmtNum(w) + ' lb assist × ' + r + ' (least assist)';
          best.best_weight = w; best.best_reps = r; aUpdated = true;
        } else if (w === best.best_weight && (best.best_reps === null || r > best.best_reps)) {
          label = fmtNum(w) + ' lb assist × ' + r + ' (rep PR)';
          best.best_reps = r; aUpdated = true;
        }
        if (label && hadPrior) aMessages.push(label);
      });
      return {
        best: best,
        updated: aUpdated,
        hadPrior: hadPrior,
        prMessages: aMessages,
        topMessage: aMessages.length ? aMessages[0] : null
      };
    }

    var updated = false;
    var messages = [];

    (sets || []).forEach(function (s) {
      var w = num(s.weight), r = num(s.reps);
      if (w === null || r === null || r <= 0) return;
      var vol = w * r;
      var e1 = estimate1RM(w, r);
      var label = null;

      if (best.best_weight === null || w > best.best_weight) {
        label = fmtNum(w) + ' lb × ' + r;
      } else if (w === best.best_weight && (best.best_reps === null || r > best.best_reps)) {
        label = fmtNum(w) + ' lb × ' + r + ' (rep PR)';
      } else if (e1 !== null && (best.best_estimated_1rm === null || e1 > best.best_estimated_1rm)) {
        label = '~' + fmtNum(Math.round(e1)) + ' lb est. 1RM';
      } else if (best.best_volume === null || vol > best.best_volume) {
        label = fmtNum(w) + ' lb × ' + r + ' (volume PR)';
      }

      // Update the running bests regardless of which label fired.
      if (best.best_weight === null || w > best.best_weight) { best.best_weight = w; updated = true; }
      if (best.best_reps === null || r > best.best_reps) { best.best_reps = r; updated = true; }
      if (best.best_volume === null || vol > best.best_volume) { best.best_volume = vol; updated = true; }
      if (e1 !== null && (best.best_estimated_1rm === null || e1 > best.best_estimated_1rm)) { best.best_estimated_1rm = e1; updated = true; }

      if (label && hadPrior) messages.push(label);
    });

    return {
      best: best,
      updated: updated,
      hadPrior: hadPrior,
      prMessages: messages,
      topMessage: messages.length ? messages[0] : null
    };
  }

  var Progression = {
    analyze: analyze,
    evaluatePRs: evaluatePRs,
    detectPlateau: detectPlateau,
    inferEquipment: inferEquipment,
    resolveEquipment: resolveEquipment,
    roundWeight: roundWeight,
    weightIncrement: weightIncrement,
    estimate1RM: estimate1RM,
    workingSets: workingSets,
    // Tracking-unit seam (Phase 4.3.9B CP3d-2a) — the ONE place that decides
    // what a prescription's numbers mean.
    TRACKING_UNIT: TRACKING_UNIT,
    trackingUnit: trackingUnit,
    isRepTracked: isRepTracked,
    // Load-policy seam (Phase 4.3.9B) — which past sessions set the baseline.
    LOAD_POLICY: LOAD_POLICY,
    loadPolicy: loadPolicy,
    referenceHistory: referenceHistory,
    needsDeeperBaseline: needsDeeperBaseline,
    findBaseline: findBaseline,
    // Exercise classification / target-set seam (extend in future phases)
    classifyExercise: classifyExercise,
    defaultTargetSets: defaultTargetSets,
    resolveTargetSets: resolveTargetSets,
    establishedTargetSets: establishedTargetSets,
    EXERCISE_CATEGORY_DEFAULTS: EXERCISE_CATEGORY_DEFAULTS,
    VOLUME_LANDMARKS: VOLUME_LANDMARKS,
    DEFAULT_LOW: DEFAULT_LOW,
    DEFAULT_HIGH: DEFAULT_HIGH,
    DEFAULT_TARGET_SETS: DEFAULT_TARGET_SETS,
    MIN_SESSIONS_FOR_ESTABLISHED_TARGET: MIN_SESSIONS_FOR_ESTABLISHED_TARGET,
    PLATEAU_MIN_WORKOUTS: PLATEAU_MIN_WORKOUTS,
    PLATEAU_MIN_DAYS: PLATEAU_MIN_DAYS,
    PLATEAU_LOOKBACK_DAYS: PLATEAU_LOOKBACK_DAYS,
    PLATEAU_MAX_WORKOUTS: PLATEAU_MAX_WORKOUTS,
    trainingDay: trainingDay,
    orderByTraining: orderByTraining,
    selectPlateauHistory: selectPlateauHistory,
    cutAtMissingTarget: cutAtMissingTarget,
    targetColumns: targetColumns
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Progression;
  root.Progression = Progression;
})(typeof window !== 'undefined' ? window : this);
