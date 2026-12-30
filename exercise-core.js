/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Shared Exercise-Intelligence Core (Phase 4.2.1E)
 *
 * The pure, DOM-free, fetch-free, DB-free exercise-intelligence layer shared by
 * every surface that needs to understand *what an exercise is* and *which
 * exercise the user means*: the workout picker/search, workout logging, program
 * rendering, progression, and every future surface (substitutions, equipment-
 * aware programming, voice logging, AI workout generation, AI coach). It is the
 * exercise-domain equivalent of food-core.js (Phase 4.2.1).
 *
 * Design rules (mirrors food-core.js / progression.js):
 *   • Pure: deterministic input → output. No DOM, no fetch, no Supabase.
 *   • Catalog-injected, never catalog-owning: resolution runs over a catalog of
 *     exercise records passed IN (the `public.exercises` row shape). The DB stays
 *     the runtime source of truth; this module keys off the SAME stable
 *     `exercises.id` values, so a canonicalExerciseId here === exercises.id.
 *   • The NEW intelligence not in the DB — the family model, the relationship
 *     graph, name normalization, the controlled-vocabulary taxonomy — lives here
 *     as one shared source of truth so no feature re-derives it.
 *
 * Dual runtime:
 *   • Browser — <script src="exercise-core.js"> exposes `ExerciseIntelligence`
 *     on window (same pattern as `Progression`). Load BEFORE any consumer.
 *   • Node — guarded module.exports at the bottom, so routes/tests/benchmarks
 *     require() the exact production logic.
 *
 * Exercise record shape (the catalog contract — a trimmed `exercises` row):
 *   { id, name, category, equipment, primary_muscle, secondary_muscles[],
 *     aliases[], movement_pattern, force_type, difficulty, is_bodyweight,
 *     is_unilateral, tracking_type, default_unit }
 *   Only `id` + `name` are strictly required; everything else degrades safely.
 *
 * Resolution result shape (ResolutionResult):
 *   { query, normalizedQuery, matchType, confidence, canonicalExerciseId,
 *     canonicalName, matchedAlias, exerciseFamily, movementPattern, mechanics,
 *     equipment, primaryMuscles, secondaryMuscles, variantSignals, cautionTags,
 *     candidates[], provenance }
 * ──────────────────────────────────────────────────────────────────────── */

(function (root) {
  'use strict';

  /* ── 1. Controlled vocabularies (taxonomy — one shared source of truth) ───
   * These freeze the structured fields so no consumer invents a conflicting
   * enum. Values match docs/exercise-intelligence-architecture.md §3 and the
   * live `exercises` rows. Prose fields (instructions/tips) stay free text.  */

  var MOVEMENT_PATTERNS = [
    'squat', 'hinge', 'lunge', 'horizontal_push', 'vertical_push',
    'horizontal_pull', 'vertical_pull', 'carry', 'rotation', 'isolation',
    'core', 'gait', 'mobility'
  ];
  var EQUIPMENT = [
    'barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell',
    'band', 'smith', 'other'
  ];
  // Equipment words that can appear inside a canonical NAME (used by validation
  // to flag a name/equipment disagreement). 'smith'/'machine' co-occur in
  // "Smith Machine …" — the check passes if ANY named equipment matches the row.
  var EQUIP_NAME_WORDS = {
    barbell: 1, dumbbell: 1, cable: 1, machine: 1, smith: 1, kettlebell: 1, band: 1, bodyweight: 1
  };
  var FORCE_TYPES = ['push', 'pull', 'static'];
  var DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];
  var TRACKING_TYPES = [
    'weight_reps', 'bodyweight_reps', 'weighted_bodyweight', 'time', 'distance',
    'time_distance'
  ];
  var DEFAULT_UNITS = ['lb', 'kg', 'sec', 'm', 'mi'];

  // Which movement patterns are multi-joint (compound) vs single-joint. Drives
  // mechanics classification AND gates the broad "same-pattern alternative"
  // relationship so isolation moves never form muscle-only substitution nets.
  var COMPOUND_PATTERNS = {
    squat: 1, hinge: 1, lunge: 1, horizontal_push: 1, vertical_push: 1,
    horizontal_pull: 1, vertical_pull: 1, carry: 1, gait: 1
  };
  var ISOLATION_PATTERNS = { isolation: 1, core: 1, rotation: 1 };

  var DIFFICULTY_RANK = { beginner: 1, intermediate: 2, advanced: 3 };

  // Coarse muscle → region, used only to gate cross-family same-pattern
  // alternatives (so a relationship needs shared pattern + force + REGION, never
  // shared muscle alone). Unknown muscles fall through to their own lowercased name.
  var MUSCLE_REGION = {
    'chest': 'chest', 'upper chest': 'chest', 'pecs': 'chest',
    'back': 'back', 'lats': 'back', 'upper back': 'back', 'traps': 'back',
    'rear delts': 'shoulders', 'front delts': 'shoulders', 'shoulders': 'shoulders',
    'biceps': 'arms', 'triceps': 'arms', 'brachialis': 'arms', 'forearms': 'arms',
    'quads': 'legs', 'hamstrings': 'legs', 'glutes': 'legs', 'calves': 'legs',
    'abductors': 'legs', 'legs': 'legs',
    'abs': 'core', 'core': 'core',
    'full body': 'full body', 'grip': 'grip'
  };

  /* ── 2. Name normalization ─────────────────────────────────────────────────
   * Remove superficial variation (case, punctuation, hyphens, apostrophes,
   * spacing) WITHOUT touching biomechanical meaning. "Pull-Up", "pull up" and
   * "pullup" collapse; "Incline" vs "Flat" never does. */

  function normalizeExerciseName(name) {
    if (typeof name !== 'string' && typeof name !== 'number') return ''; // null/obj/array → safe empty
    var s = String(name).toLowerCase();
    s = s.replace(/[‘’'`]/g, '');   // drop apostrophes: farmer's -> farmers
    s = s.replace(/[^a-z0-9]+/g, ' ');         // any non-alnum run (- / , ( )) -> space
    return s.replace(/\s+/g, ' ').trim();
  }

  // Naive singularization — enough for exercise nouns (curls, dips, raises,
  // crunches). Never touches "press" (…ss) so bench press stays intact.
  function singularizeToken(t) {
    if (typeof t !== 'string') return t; // fail safe on null/non-string
    if (t.length > 4 && /ies$/.test(t)) return t.slice(0, -3) + 'y';
    if (t.length > 4 && /(ches|shes|sses|xes|zes)$/.test(t)) return t.slice(0, -2);
    if (t.length > 3 && /s$/.test(t) && !/ss$/.test(t)) return t.slice(0, -1);
    return t;
  }

  // Multi-word abbreviation expansions applied to the whole normalized string.
  // Kept deliberately small — exercise-specific abbreviations mostly live in the
  // DB `aliases`, which the resolver indexes directly. These are the common
  // cross-exercise shorthands a query might use that AREN'T a stored alias.
  var PHRASE_ABBR = [
    [/\bohp\b/g, 'overhead press'],
    [/\brdl\b/g, 'romanian deadlift'],
    [/\bbss\b/g, 'bulgarian split squat'],
    [/\brfess\b/g, 'rear foot elevated split squat'],
    [/\bsldl\b/g, 'single leg deadlift'],
    [/\bdl\b/g, 'deadlift']
  ];
  // Single-token equipment/shorthand expansions.
  var TOKEN_ABBR = {
    db: 'dumbbell', bb: 'barbell', kb: 'kettlebell', bw: 'bodyweight'
  };

  // Tokenize for MATCHING: normalize → expand abbreviations → singularize.
  function exTokens(name) {
    var s = normalizeExerciseName(name);
    if (!s) return [];
    for (var i = 0; i < PHRASE_ABBR.length; i++) s = s.replace(PHRASE_ABBR[i][0], PHRASE_ABBR[i][1]);
    var out = [];
    s.split(' ').forEach(function (t) {
      if (!t) return;
      var expanded = Object.prototype.hasOwnProperty.call(TOKEN_ABBR, t) ? TOKEN_ABBR[t] : t;
      expanded.split(' ').forEach(function (x) { if (x) out.push(singularizeToken(x)); });
    });
    return out;
  }

  // Canonical lookup key — the aggressively-normalized string used for exact
  // key matching ("DB Bench Press" and "dumbbell bench press" → same key).
  function buildExerciseLookupKey(name) {
    return exTokens(name).join(' ');
  }

  function uniq(arr) {
    var seen = {}, out = [];
    for (var i = 0; i < arr.length; i++) { if (!seen[arr[i]]) { seen[arr[i]] = 1; out.push(arr[i]); } }
    return out;
  }

  /* ── 3. Variant modifiers ──────────────────────────────────────────────────
   * HARD modifiers change WHICH exercise it is (a variant guard: a query that
   * demands one must not resolve to a candidate that lacks it — "incline bench"
   * must never become flat bench, "front squat" never back squat). SOFT
   * modifiers change loading/assistance but not identity (assisted/weighted) —
   * they only lower confidence, never block. */

  var HARD_MODS = {
    incline: 1, decline: 1, flat: 1, front: 1, back: 1, rear: 1
  };
  var SOFT_MODS = {
    assisted: 1, weighted: 1, banded: 1, deficit: 1, paused: 1, pause: 1,
    tempo: 1, eccentric: 1, slow: 1, explosive: 1
  };
  // Descriptor vocabularies for deriveVariantSignals (superset of the guards).
  var POSITION_WORDS = { incline: 1, decline: 1, flat: 1, seated: 1, standing: 1, lying: 1, kneeling: 1, bent: 1 };
  var GRIP_WORDS = { wide: 1, close: 1, narrow: 1, neutral: 1, underhand: 1, overhand: 1, reverse: 1, pronated: 1, supinated: 1 };

  function classifyMods(toks) {
    var hard = [], soft = [], base = [];
    toks.forEach(function (t) {
      if (HARD_MODS[t]) hard.push(t);
      else if (SOFT_MODS[t]) soft.push(t);
      else base.push(t);
    });
    return { hard: hard, soft: soft, base: base, all: toks };
  }

  /* ── 4. Structured accessors ───────────────────────────────────────────── */

  function normalizeEquipment(raw) {
    var s = normalizeExerciseName(raw);
    if (!s) return 'other';
    if (/smith/.test(s)) return 'smith';
    if (/barbell|ez bar|trap bar|hex bar/.test(s)) return 'barbell';
    if (/dumbbell/.test(s)) return 'dumbbell';
    if (/kettlebell/.test(s)) return 'kettlebell';
    if (/cable|pulley/.test(s)) return 'cable';
    if (/machine|leverage|hammer strength|smith/.test(s)) return 'machine';
    if (/bodyweight|body weight|calisthenic/.test(s)) return 'bodyweight';
    if (/resistance band|\bband\b/.test(s)) return 'band';
    var known = { barbell: 1, dumbbell: 1, cable: 1, machine: 1, bodyweight: 1, kettlebell: 1, band: 1, smith: 1, other: 1 };
    return known[s] ? s : 'other';
  }

  function regionOf(muscle) {
    var m = normalizeExerciseName(muscle);
    return MUSCLE_REGION[m] || (m || 'unknown');
  }

  // Compound vs isolation from the movement pattern (the exercise KNOWS this now
  // — no name regex). Single-joint patterns (isolation/core/rotation) → isolation.
  function getMechanics(ex) {
    var mp = ex && ex.movement_pattern;
    if (mp && ISOLATION_PATTERNS[mp]) return 'isolation';
    if (mp && COMPOUND_PATTERNS[mp]) return 'compound';
    return 'compound'; // safe default; progression treats both the same today
  }

  // Equipment/mechanics packaged for progression.js's optional metadata seam.
  // Maps the catalog equipment vocab onto progression's inference vocabulary
  // ('bodyweight'|'dumbbell'|'cable'|'machine'|'barbell'|'other').
  function getProgressionMeta(ex) {
    if (!ex) return { equipment: 'other', mechanics: 'compound' };
    var eq = normalizeEquipment(ex.equipment);
    if (ex.is_bodyweight) eq = 'bodyweight';
    var progVocab = { barbell: 1, dumbbell: 1, cable: 1, machine: 1, bodyweight: 1 };
    return { equipment: progVocab[eq] ? eq : 'other', mechanics: getMechanics(ex) };
  }

  /* ── 5. Exercise family model ──────────────────────────────────────────────
   * Membership criterion: same BASE MOVEMENT + same biomechanical intent.
   * Equipment, grip, incline/flat, and unilateral are VARIANT modifiers within a
   * family — not family boundaries. A different base movement OR a different
   * movement_pattern is a different family. Shared target muscle alone never
   * makes a family (leg extension is not in the squat family).
   *
   * For the curated 57 the mapping is explicit (authoritative, inspectable);
   * unknown/future exercises fall back to a deterministic pattern+base key so a
   * newly-seeded exercise still gets a family without editing this table. */

  // NOTE: keys are NORMALIZED names (normalizeExerciseName output) — hyphens are
  // spaces, apostrophes dropped — so lookups match. "Push-Up" is keyed "push up".
  var FAMILY_BY_NAME = {
    // Biceps / triceps / shoulders isolation
    'barbell curl': 'biceps-curl', 'bicep curl': 'biceps-curl', 'cable curl': 'biceps-curl', 'hammer curl': 'biceps-curl',
    'overhead tricep extension': 'triceps-extension', 'skull crusher': 'triceps-extension', 'tricep pushdown': 'triceps-extension',
    'front raise': 'front-raise', 'lateral raise': 'lateral-raise',
    // Chest
    'bench press': 'bench-press', 'dumbbell press': 'bench-press', 'incline bench press': 'bench-press', 'incline dumbbell press': 'bench-press',
    'cable fly': 'cable-fly', 'push up': 'push-up',
    // Shoulders press / dips
    'overhead press': 'overhead-press', 'dumbbell shoulder press': 'overhead-press', 'dips': 'dip',
    // Back / pulls
    'barbell row': 'row', 'dumbbell row': 'row', 'machine row': 'row', 'seated cable row': 'row',
    'face pull': 'face-pull', 'lat pulldown': 'pulldown', 'straight arm pulldown': 'straight-arm-pulldown',
    'pull up': 'pull-up', 'chin up': 'pull-up',
    // Legs — squat / lunge / press / hinge
    'barbell back squat': 'squat', 'goblet squat': 'squat', 'leg press': 'leg-press', 'leg extension': 'leg-extension',
    'bulgarian split squat': 'lunge', 'dumbbell step up': 'lunge', 'reverse lunge': 'lunge', 'split squat': 'lunge',
    'conventional deadlift': 'deadlift', 'romanian deadlift': 'deadlift', 'trap bar deadlift': 'deadlift',
    'hip thrust': 'hip-thrust', 'single leg hip thrust': 'hip-thrust', 'cable pull through': 'pull-through',
    'leg curl': 'leg-curl', 'seated hip abduction': 'hip-abduction', 'standing hip abduction': 'hip-abduction',
    'cable kickback': 'glute-kickback',
    'seated calf raise': 'calf-raise', 'standing calf raise': 'calf-raise',
    // Core / carry / cardio / plyo
    'crunches': 'crunch', 'dead bug': 'dead-bug', 'plank': 'plank', 'russian twist': 'russian-twist',
    'hanging knee raise': 'leg-raise', 'lying leg raise': 'leg-raise',
    'farmer carry': 'carry', 'incline treadmill walk': 'treadmill', 'treadmill run': 'treadmill', 'box jump': 'jump',
    // ── Phase 4.2.1G catalog expansion (families for the 84 new canonicals) ──
    'front squat': 'squat', 'smith machine squat': 'squat', 'hack squat': 'squat',
    'dumbbell squat': 'squat', 'bodyweight squat': 'squat', 'pistol squat': 'squat',
    'wall sit': 'squat', 'band squat': 'squat',
    'walking lunge': 'lunge', 'forward lunge': 'lunge', 'lateral lunge': 'lunge',
    'sumo deadlift': 'deadlift', 'stiff leg deadlift': 'deadlift',
    'dumbbell romanian deadlift': 'deadlift', 'single leg romanian deadlift': 'deadlift',
    'good morning': 'good-morning', 'back extension': 'back-extension', 'kettlebell swing': 'kb-swing',
    'glute bridge': 'hip-thrust', 'single leg glute bridge': 'hip-thrust',
    'machine hip thrust': 'hip-thrust', 'smith machine hip thrust': 'hip-thrust',
    'hip adduction': 'hip-adduction', 'seated leg curl': 'leg-curl', 'lying leg curl': 'leg-curl',
    'machine chest press': 'bench-press', 'smith machine bench press': 'bench-press',
    'decline bench press': 'bench-press', 'close grip bench press': 'bench-press', 'band chest press': 'bench-press',
    'dumbbell fly': 'cable-fly', 'pec deck': 'cable-fly',
    'incline push up': 'push-up', 'knee push up': 'push-up', 'decline push up': 'push-up',
    'single arm cable row': 'row', 'chest supported row': 'row', 'chest supported dumbbell row': 'row',
    't bar row': 'row', 'pendlay row': 'row', 'inverted row': 'row',
    'smith machine row': 'row', 'band row': 'row',
    'close grip lat pulldown': 'pulldown', 'wide grip lat pulldown': 'pulldown',
    'neutral grip lat pulldown': 'pulldown', 'single arm lat pulldown': 'pulldown',
    'assisted pull up': 'pull-up', 'assisted dip': 'dip', 'cable pullover': 'pullover',
    'machine shoulder press': 'overhead-press', 'smith machine shoulder press': 'overhead-press',
    'arnold press': 'overhead-press',
    'cable lateral raise': 'lateral-raise', 'machine lateral raise': 'lateral-raise', 'band lateral raise': 'lateral-raise',
    'upright row': 'upright-row',
    // 4.3.9H catalog release 4 (DRAFT, migration not applied): name-keyed, inert until the rows exist.
    'cable upright row': 'upright-row', 'dumbbell upright row': 'upright-row', 'band upright row': 'upright-row',
    'cable front raise': 'front-raise', 'band front raise': 'front-raise', 'plate front raise': 'front-raise',
    'rear delt fly': 'rear-delt-fly', 'reverse pec deck': 'rear-delt-fly', 'band pull apart': 'rear-delt-fly',
    'barbell shrug': 'shrug', 'dumbbell shrug': 'shrug',
    'preacher curl': 'biceps-curl', 'incline dumbbell curl': 'biceps-curl', 'concentration curl': 'biceps-curl',
    'reverse curl': 'biceps-curl', 'spider curl': 'biceps-curl', 'band bicep curl': 'biceps-curl',
    'rope pushdown': 'triceps-extension', 'overhead cable triceps extension': 'triceps-extension',
    'single arm triceps pushdown': 'triceps-extension', 'triceps kickback': 'triceps-extension',
    'band triceps extension': 'triceps-extension', 'bench dip': 'dip',
    'cable crunch': 'crunch', 'bicycle crunch': 'crunch', 'reverse crunch': 'crunch',
    'sit up': 'sit-up', 'hanging leg raise': 'leg-raise', 'side plank': 'plank',
    'ab wheel rollout': 'ab-wheel', 'mountain climber': 'core', 'cable woodchopper': 'woodchopper',
    'leg press calf raise': 'calf-raise', 'donkey calf raise': 'calf-raise',
    // Mobility (Phase 4.3.9B CP4b). Each is its own movement, so each gets its
    // own family: the pattern+last-token fallback would otherwise collapse
    // unrelated drills that merely share a generic word ("rotation", "stretch")
    // into one family and pair them as variants.
    'cat cow': 'cat-cow', 'quadruped thoracic rotation': 'thoracic-rotation',
    'wall slide': 'wall-slide', 'kneeling hip flexor stretch': 'hip-flexor-stretch',
    '90 90 hip rotation': 'hip-90-90', 'supine hamstring stretch': 'hamstring-stretch',
    'standing ankle rock': 'ankle-rock', 'supine spinal twist': 'spinal-twist',
    'diaphragmatic breathing': 'diaphragmatic-breathing',
    // Roadmap 4.3.9H phase 3 home additions (pending catalog migration). Each joins
    // the family of the movement it performs; Brisk Walk is its own movement.
    'dumbbell floor press': 'bench-press', 'band lat pulldown': 'pulldown',
    'dumbbell pullover': 'pullover', 'slider leg curl': 'leg-curl',
    // 4.3.9H catalog release 2 (live since 2026-12-05).
    'dumbbell bent over row': 'row', 'floor dumbbell pullover': 'pullover', 'dumbbell hip thrust': 'hip-thrust',
    'hamstring walkout': 'leg-curl', 'band assisted chin up': 'pull-up', 'negative chin up': 'pull-up',
    'close grip push up': 'push-up',
    'band leg extension': 'leg-extension',
    'standing bodyweight calf raise': 'calf-raise', 'single leg bodyweight calf raise': 'calf-raise',
    'standing dumbbell calf raise': 'calf-raise', 'single leg dumbbell calf raise': 'calf-raise',
    'brisk walk': 'walk',
    // 4.3.9H catalog release 3 (DRAFT, not applied; trainer decisions 2026-12-10). Each joins the family of
    // the movement it performs; the pairs that must stay apart are held by the reviewed actions below.
    'suitcase carry': 'carry', 'standing band hip adduction': 'hip-adduction', 'bodyweight step up': 'lunge',
    'standing bent knee calf raise': 'calf-raise', 'band face pull': 'face-pull',
    'band glute kickback': 'glute-kickback', 'bodyweight donkey kick': 'glute-kickback',
    'side lying hip abduction': 'hip-abduction', 'floor dumbbell fly': 'cable-fly',
    'bodyweight good morning': 'good-morning'
  };

  function getExerciseFamily(ex) {
    if (!ex) return null;
    var explicit = FAMILY_BY_NAME[normalizeExerciseName(ex.name)];
    if (explicit) return explicit;
    // Deterministic fallback for uncurated exercises: pattern + last base token.
    var mods = classifyMods(exTokens(ex.name));
    var base = mods.base.length ? mods.base[mods.base.length - 1] : (mods.all[mods.all.length - 1] || 'unknown');
    var mp = ex.movement_pattern || 'unknown';
    return mp + ':' + base;
  }

  /* ── 6. Descriptive variant + demand tags ──────────────────────────────────
   * variantSignals: how this exercise differs from its family baseline.
   * cautionTags: DESCRIPTIVE joint/ROM demands only (never medical claims —
   * see architecture blueprint §16). Purely additive metadata for future
   * coaching logic; this phase does not prescribe or diagnose on them. */

  function deriveVariantSignals(ex) {
    if (!ex) return {};
    var toks = exTokens(ex.name);
    var pos = null, grip = null;
    toks.forEach(function (t) {
      if (POSITION_WORDS[t] && !pos) pos = t;
      if (GRIP_WORDS[t] && !grip) grip = t;
    });
    return {
      equipment: normalizeEquipment(ex.equipment),
      position: pos,
      grip: grip,
      laterality: ex.is_unilateral ? 'unilateral' : 'bilateral',
      loaded: !(ex.is_bodyweight),
      mechanics: getMechanics(ex)
    };
  }

  function getDemandTags(ex) {
    if (!ex) return [];
    var mp = ex.movement_pattern, tags = {}, name = normalizeExerciseName(ex.name);
    var eq = normalizeEquipment(ex.equipment);
    if (mp === 'vertical_push' || /overhead/.test(name)) tags.overhead_range_of_motion = 1;
    if (mp === 'squat' || mp === 'lunge') tags.deep_knee_flexion = 1;
    if (mp === 'hinge' && (eq === 'barbell')) tags.axial_spinal_loading = 1;
    if (mp === 'squat' && eq === 'barbell') tags.axial_spinal_loading = 1;
    if (ex.is_unilateral) tags.unilateral_balance = 1;
    if (mp === 'carry') tags.grip_endurance = 1;
    if (mp === 'vertical_pull' && ex.is_bodyweight) tags.upper_body_pulling_strength = 1;
    if (/wrist|curl/.test(name) && mp === 'isolation') { /* no wrist tag unless explicit */ }
    return Object.keys(tags);
  }

  /* ── 7. Index + resolution ─────────────────────────────────────────────────
   * createExerciseIndex(catalog) builds the lookup structures once and returns a
   * resolver. resolveExercise(query, catalog) is a one-shot convenience. Every
   * canonicalExerciseId returned is the injected catalog's `id` (== exercises.id). */

  // Build one match-string descriptor (from a name or alias): its token set,
  // token count, and which of its tokens are HARD modifiers. Tier-D matches
  // against these per-string (not a merged token bag) so a query without a
  // modifier prefers the unmodified variant.
  function makeMatchString(raw, via) {
    var toks = exTokens(raw), set = {}, hardMods = [];
    toks.forEach(function (t) { set[t] = 1; if (HARD_MODS[t]) hardMods.push(t); });
    return { raw: raw, via: via, set: set, len: toks.length, hardMods: hardMods };
  }

  function decorate(ex) {
    var aliasKeys = [];
    var strings = [makeMatchString(ex.name, 'name')];
    (ex.aliases || []).forEach(function (a) {
      aliasKeys.push({ raw: a, norm: normalizeExerciseName(a), key: buildExerciseLookupKey(a) });
      strings.push(makeMatchString(a, 'alias'));
    });
    return {
      id: ex.id,
      raw: ex,
      name: ex.name,
      normName: normalizeExerciseName(ex.name),
      lookupKey: buildExerciseLookupKey(ex.name),
      strings: strings,
      aliasKeys: aliasKeys,
      family: getExerciseFamily(ex),
      equipmentNorm: normalizeEquipment(ex.equipment),
      region: regionOf(ex.primary_muscle),
      movement_pattern: ex.movement_pattern || null,
      force_type: ex.force_type || null,
      difficulty: ex.difficulty || null
    };
  }

  var CANDIDATE_CAP = 6;

  function allSameFamily(recs) {
    if (!recs.length) return null;
    var f = recs[0].family;
    if (!f) return null;
    for (var i = 1; i < recs.length; i++) if (recs[i].family !== f) return null;
    return f;
  }

  function projectResult(query, rec, matchType, confidence, extra) {
    var ex = rec ? rec.raw : null;
    var out = {
      query: query,
      normalizedQuery: normalizeExerciseName(query),
      matchType: matchType,
      confidence: confidence,
      canonicalExerciseId: ex ? ex.id : null,
      canonicalName: ex ? ex.name : null,
      matchedAlias: (extra && extra.matchedAlias) || null,
      exerciseFamily: rec ? rec.family : ((extra && extra.exerciseFamily) || null),
      movementPattern: ex ? (ex.movement_pattern || null) : null,
      mechanics: ex ? getMechanics(ex) : null,
      equipment: ex ? normalizeEquipment(ex.equipment) : null,
      primaryMuscles: ex ? (ex.primary_muscle ? [ex.primary_muscle] : []) : [],
      secondaryMuscles: ex ? (ex.secondary_muscles || []) : [],
      variantSignals: ex ? deriveVariantSignals(ex) : {},
      cautionTags: ex ? getDemandTags(ex) : [],
      candidates: (extra && extra.candidates) || [],
      provenance: ex ? 'curated_catalog' : 'unresolved'
    };
    if (extra && extra.reason) out.reason = extra.reason;
    return out;
  }

  function candidateSummary(rec) {
    return { id: rec.id, name: rec.name, family: rec.family, equipment: rec.equipmentNorm };
  }

  // Picker only. Never feed spelling suggestions to resolve(), IDs or swaps.
  var PICKER_WORDS = new Map(Object.entries({
    sitting: 'seated', siting: 'seated', pec: 'chest', delt: 'shoulder',
    quadricep: 'quad', hammy: 'hamstring', ham: 'hamstring',
    gluteus: 'glute', butt: 'glute', calf: 'calve', abs: 'core',
    pressup: 'push up', chinup: 'chin up', tri: 'tricep', bi: 'bicep',
    flye: 'fly', hammie: 'hamstring', hammies: 'hamstring', latraise: 'lateral raise',
    military: 'overhead', skullcrusher: 'skull crusher', ups: 'up',
    dumbel: 'dumbbell', dumbell: 'dumbbell', sitted: 'seated', flys: 'fly'
  }));
  function pickerWords(text) {
    return exTokens(text).flatMap(function (t) {
      return (PICKER_WORDS.get(t) || t).split(' ');
    });
  }

  // One insertion, deletion, substitution or adjacent transposition.
  function nearWord(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length < b.length) return nearWord(b, a);
    var i = 0;
    while (i < b.length && a[i] === b[i]) i++;
    if (a.length !== b.length) return a.slice(i + 1) === b.slice(i);
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  function pickerIndex(records) {
    var words = new Map(), descriptions = new Map();
    records.forEach(function (r) {
      var ex = r.raw;
      var meta = pickerWords([ex.primary_muscle, ex.category, ex.equipment, ex.movement_pattern].join(' '));
      var phrases = r.strings.map(function (str) { return pickerWords(str.raw); });
      var all = new Set(meta.concat(phrases.flat()));
      all.forEach(function (w) { words.set(w, [w]); });
      phrases.forEach(function (p) {
        for (var i = 1; i < p.length; i++) {
          var compound = p[i - 1] + p[i];
          if (!words.has(compound)) words.set(compound, p.slice(i - 1, i + 1));
        }
      });
      descriptions.set(r, { all: all, phrases: phrases, meta: meta });
    });
    return function (query) {
      var corrected = false;
      query = query.replace(/\bdead lifts?\b/g, 'deadlift')
        .replace(/\b(push|pull) downs?\b/g, '$1down')
        .replace(/\bpressups?\b/g, 'push up')
        .replace(/\b(pull|chin|push)ups?\b/g, '$1 up');
      // Search phrases only. Never use these substitutions for past sets.
      query = query.replace(/^side (?:delt|deltoid|shoulder) raises?$/, 'lateral raise')
        .replace(/^(?:calf|calve|calves) extensions?$/, 'calf raise')
        .replace(/^(?:mts|hammer strength) rows?$/, 'machine row')
        .replace(/^triceps? press machine$/, 'tricep pushdown')
        .replace(/^ez (?:bar )?curls?$/, 'barbell curl')
        .replace(/^supine press$/, 'bench press')
        .replace(/^(?:hammer strength |mts )*(?:ab|abdominal) (?:machine|crunch)(?:es)?(?: \d+)?$/, 'crunches');
      var tokens = uniq(query.split(' ').flatMap(function (raw) {
        if (raw === 'pres') { corrected = true; return ['press']; }
        var parts = pickerWords(raw);
        if (parts.length !== 1) return parts;
        var word = parts[0];
        if (words.has(word)) return words.get(word);
        if (word.length < 4 || word.length > 32) return [word];
        var candidate;
        for (var key of words.keys()) {
          if (key.length < 4 || !(nearWord(raw, key) || nearWord(word, key))) continue;
          if (candidate) return [word]; // ambiguous spelling
          candidate = key;
        }
        if (!candidate) return [word];
        corrected = true;
        return words.get(candidate);
      }));
      function covers(p) { return tokens.every(function (t) { return p.includes(t); }); }
      function sameWords(p) { return p.length === tokens.length && covers(p); }
      function rank(r) {
        var d = descriptions.get(r);
        if (query === 'crunches' && r.raw.name === 'Crunches') return 10;
        if (!tokens.length || !tokens.every(function (t) { return d.all.has(t); })) return null;
        if (tokens.length === 1 && tokens[0] === 'bench' && r.raw.name === 'Bench Press') return 1;
        if (tokens.length === 1 && !corrected && tokens[0] !== 'back') return 0;
        var score = 0;
        if (d.phrases.some(sameWords)) score += 6;
        if (sameWords(d.phrases[0])) score += 10;
        if (d.phrases.some(covers)) score += 4;
        if (covers(d.phrases[0])) score += 2;
        if (tokens.some(function (t) { return d.meta.includes(t); })) score += 1;
        if (d.phrases[0].every(function (t) { return tokens.includes(t); })) score += 3;
        // Incline alone is ambiguous. Prefer presses unless an explicit lift was typed.
        if (tokens.includes('incline') && tokens.every(function (t) {
          return ['incline', 'chest', 'dumbbell', 'barbell', 'bench'].includes(t);
        }) && d.phrases[0].includes('press')) score += 8;
        if (tokens.length === 1 && tokens[0] === 'back' && r.region !== 'back' && r.region !== 'lower back') score -= 8;
        return score;
      }
      return { rank: rank, corrected: corrected, full: function (r) {
        return descriptions.get(r).phrases.some(sameWords);
      } };
    };
  }

  function createExerciseIndex(catalog) {
    var records = [];
    var byId = Object.create(null);
    var exactByName = Object.create(null);   // normName -> rec
    var exactByAlias = Object.create(null);  // normAlias -> [rec]
    var byLookupKey = Object.create(null);   // key -> [{rec, via:'name'|'alias', alias}]

    (Array.isArray(catalog) ? catalog : []).forEach(function (ex) {
      if (!ex || !ex.id || !ex.name) return;
      var rec = decorate(ex);
      records.push(rec);
      byId[rec.id] = rec;
      if (!exactByName[rec.normName]) exactByName[rec.normName] = rec;
      pushKey(byLookupKey, rec.lookupKey, { rec: rec, via: 'name', alias: null });
      rec.aliasKeys.forEach(function (ak) {
        (exactByAlias[ak.norm] = exactByAlias[ak.norm] || []).push(rec);
        pushKey(byLookupKey, ak.key, { rec: rec, via: 'alias', alias: ak.raw });
      });
    });

    function resolve(query, opts) {
      opts = opts || {};
      var normQ = normalizeExerciseName(query);
      if (!normQ) return projectResult(query, null, 'unresolved', 'none', { reason: 'empty_query' });

      // Tier A — exact canonical name.
      if (exactByName[normQ]) return projectResult(query, exactByName[normQ], 'exact_canonical', 'high', {});

      // Tier B — exact alias.
      if (exactByAlias[normQ]) {
        var arr = dedupeRecs(exactByAlias[normQ]);
        if (arr.length === 1) {
          return projectResult(query, arr[0], 'exact_alias', 'high', { matchedAlias: normQ });
        }
        return ambiguousResult(query, arr);
      }

      // Tier C — normalized/expanded key exact (handles "DB bench press", "farmers walk").
      var keyQ = buildExerciseLookupKey(query);
      if (byLookupKey[keyQ]) {
        var hits = dedupeRecs(byLookupKey[keyQ].map(function (h) { return h.rec; }));
        if (hits.length === 1) {
          var via = byLookupKey[keyQ][0].via;
          return projectResult(query, hits[0], via === 'name' ? 'normalized' : 'normalized_alias', 'high',
            { matchedAlias: via === 'alias' ? byLookupKey[keyQ][0].alias : null });
        }
        return ambiguousResult(query, hits);
      }

      // Tier D — per-string token/variant matching with the hard-modifier
      // variant guard. For each record, find its BEST-matching name/alias
      // string; rank records so a query that omits a modifier prefers the
      // unmodified variant, and one that demands a modifier only matches a
      // string that has it.
      var qToks = uniq(exTokens(query));
      var qm = classifyMods(qToks);
      if (qm.base.length || qm.hard.length) {
        var best = {}; // id -> best candidate assessment
        for (var i = 0; i < records.length; i++) {
          var rec = records[i];
          for (var s = 0; s < rec.strings.length; s++) {
            var str = rec.strings[s];
            if (!qm.base.every(function (t) { return str.set[t]; })) continue; // base must be present
            var hardOk = qm.hard.every(function (t) { return str.set[t]; });
            var unreqHard = 0;
            str.hardMods.forEach(function (h) { if (qToks.indexOf(h) === -1) unreqHard++; });
            var softMissing = qm.soft.some(function (t) { return !str.set[t]; });
            var matched = qm.base.length + (hardOk ? qm.hard.length : 0);
            var cand = {
              rec: rec, via: str.via, raw: str.raw, hardOk: hardOk,
              unreqHard: unreqHard, softMissing: softMissing, extra: str.len - matched
            };
            if (!best[rec.id] || betterCand(cand, best[rec.id])) best[rec.id] = cand;
          }
        }
        var cands = Object.keys(best).map(function (k) { return best[k]; });
        if (cands.length) {
          if (qm.hard.length) {
            var hardCands = cands.filter(function (c) { return c.hardOk; });
            if (!hardCands.length) {
              // The base movement exists but the DEMANDED hard variant does not
              // (e.g. "front squat" over a catalog with only back/goblet squat).
              // Never silently collapse onto a different variant.
              var baseRecs = dedupeRecs(cands.map(function (c) { return c.rec; }));
              return projectResult(query, null, 'unresolved', 'none', {
                reason: 'variant_not_in_catalog',
                exerciseFamily: allSameFamily(baseRecs),
                candidates: baseRecs.slice(0, CANDIDATE_CAP).map(candidateSummary)
              });
            }
            cands = hardCands;
          }
          cands.sort(function (a, b) { return betterCand(a, b) ? -1 : (betterCand(b, a) ? 1 : 0); });
          var topKey = rankKey(cands[0]);
          var tied = cands.filter(function (c) { return rankKey(c) === topKey; });
          if (tied.length === 1) {
            var top = tied[0];
            var approx = top.softMissing;
            return projectResult(query, top.rec, 'variant', approx ? 'low' : 'medium',
              approx
                ? { reason: 'soft_modifier_approximate', matchedAlias: top.via === 'alias' ? top.raw : null }
                : { matchedAlias: top.via === 'alias' ? top.raw : null });
          }
          return ambiguousResult(query, tied.map(function (c) { return c.rec; }));
        }
      }

      // Tier E — prefix fallback (partial word, e.g. "ben" → bench-press family).
      if (normQ.length >= 3) {
        var pref = [];
        for (var j = 0; j < records.length; j++) {
          var r = records[j];
          if (r.lookupKey.indexOf(keyQ) === 0 || r.normName.indexOf(normQ) === 0) { pref.push(r); continue; }
          for (var k = 0; k < r.aliasKeys.length; k++) {
            if (r.aliasKeys[k].norm.indexOf(normQ) === 0 || r.aliasKeys[k].key.indexOf(keyQ) === 0) { pref.push(r); break; }
          }
        }
        pref = dedupeRecs(pref);
        if (pref.length === 1) return projectResult(query, pref[0], 'prefix', 'medium', {});
        if (pref.length > 1) return ambiguousResult(query, pref);
      }

      return projectResult(query, null, 'unresolved', 'none', { reason: 'no_match' });
    }

    function ambiguousResult(query, recs) {
      var fam = allSameFamily(recs);
      return projectResult(query, null, fam ? 'family' : 'ambiguous', 'low', {
        exerciseFamily: fam,
        candidates: recs.slice(0, CANDIDATE_CAP).map(candidateSummary)
      });
    }

    function getById(id) { return byId[id] ? byId[id].raw : null; }
    function getFamilyMembers(family) {
      return records.filter(function (r) { return r.family === family; }).map(function (r) { return r.raw; });
    }
    function relationshipsFor(idOrEx) {
      var rec = typeof idOrEx === 'string' ? byId[idOrEx] : byId[idOrEx && idOrEx.id];
      if (!rec) return [];
      return computeRelationships(rec, records);
    }

    // search(query) — the LIST-producing sibling of resolve(). resolve() answers
    // "which single exercise does the user mean" (for auto-select/confidence);
    // search() answers "which exercises should the picker SHOW, best first" for a
    // human to choose from. Both share the SAME normalization, alias index, and
    // hard-modifier variant guard — search is not a second resolver, just a
    // ranked projection of the same matching over every record. Returns
    // { query, normalizedQuery, results[], resolution }, where `resolution` is the
    // full resolve() verdict so a consumer can tell a confident single answer from
    // a family/ambiguous/variant_not_in_catalog list without re-deriving it.
    var picker;
    function search(query, opts) {
      opts = opts || {};
      var limit = opts.limit != null ? opts.limit : 25;
      var normQ = normalizeExerciseName(query);
      if (!normQ) return { query: query, normalizedQuery: '', results: [], resolution: null };
      var keyQ = buildExerciseLookupKey(query);
      var qToks = uniq(exTokens(query));
      var qm = classifyMods(qToks);
      var intent = null;
      if (normQ.length <= 100) {
        if (!picker) picker = pickerIndex(records);
        intent = picker(normQ);
      }
      var scored = [];
      for (var i = 0; i < records.length; i++) {
        var a = assessSearch(records[i], normQ, keyQ, qToks, qm);
        var score = intent && intent.rank(records[i]);
        if (score != null && (!a || a.tier > 4)) {
          a = mkSearch(records[i], 8, {});
          a.suggestion = intent.corrected ? 'spelling' : 'description';
          a.full = intent.full(records[i]);
        }
        if (!a) continue;
        a.score = score;
        a.priority = a.tier < 4 ? a.tier : score != null ? 4 : a.tier + 1;
        a.preference = opts.preference ? opts.preference(records[i].raw) : 0;
        scored.push(a);
      }
      scored.sort(function (a, b) {
        if (a.priority !== b.priority) return a.priority - b.priority;
        if (a.priority === 4 && a.score !== b.score) return b.score - a.score;
        var c = cmpSearchTuple(a, b);
        if (c !== 0) return c;
        if (a.priority >= 4 && a.preference !== b.preference) return b.preference - a.preference;
        return a.rec.normName < b.rec.normName ? -1 : (a.rec.normName > b.rec.normName ? 1 : 0);
      });
      var results = scored.slice(0, limit).map(function (a) {
        return {
          id: a.rec.id,
          name: a.rec.name,
          exercise: a.rec.raw,
          family: a.rec.family,
          equipment: a.rec.equipmentNorm,
          matchType: a.suggestion || SEARCH_TIER_NAME[a.tier],
          fullSuggestion: !!a.full,
          matchedAlias: a.matchedAlias || null,
          unrequestedHardModifier: a.unreqHard > 0,
          missingRequestedModifier: a.missingReqHard > 0
        };
      });
      return { query: query, normalizedQuery: normQ, results: results, resolution: resolve(query) };
    }

    return {
      resolve: resolve,
      search: search,
      getById: getById,
      getFamilyMembers: getFamilyMembers,
      getRelationships: relationshipsFor,
      records: records,
      size: records.length
    };
  }

  function pushKey(map, key, entry) {
    if (!key) return;
    (map[key] = map[key] || []).push(entry);
  }
  function dedupeRecs(recs) {
    var seen = {}, out = [];
    recs.forEach(function (r) { if (r && !seen[r.id]) { seen[r.id] = 1; out.push(r); } });
    return out;
  }
  // Rank a tier-D candidate: prefer no unrequested hard modifier, then a
  // present soft modifier, then the tightest (fewest extra tokens) match.
  function rankTuple(c) { return [c.hardOk ? 0 : 1, c.unreqHard > 0 ? 1 : 0, c.softMissing ? 1 : 0, c.extra]; }
  function rankKey(c) { return rankTuple(c).join('|'); }
  function betterCand(a, b) {
    var ta = rankTuple(a), tb = rankTuple(b);
    for (var i = 0; i < ta.length; i++) { if (ta[i] !== tb[i]) return ta[i] < tb[i]; }
    return false;
  }

  function resolveExercise(query, catalog, opts) {
    return createExerciseIndex(catalog).resolve(query, opts);
  }

  /* ── 7b. Picker search ranking ──────────────────────────────────────────────
   * Deterministic ranking for the LIST view (index.search). Tiers mirror the
   * resolve() priority — exact canonical > exact alias > normalized key >
   * normalized alias key > variant (hard modifiers satisfied) > related (a
   * demanded hard modifier is absent — a nearby option, never the exact result) >
   * prefix > partial — so the picker orders results with the same identity/variant
   * intelligence resolve() uses, never a bare substring sort. All matching reuses
   * the decorated record's precomputed strings/aliasKeys; no second alias map. */
  var SEARCH_TIER_NAME = [
    'exact_canonical', 'exact_alias', 'normalized', 'normalized_alias',
    'variant', 'related', 'prefix', 'partial'
  ];

  // Lower is better, compared field by field: tier, then a missing REQUESTED hard
  // modifier (flat query vs incline candidate — pushed below true variants), then
  // an UNREQUESTED hard modifier the candidate carries (so "DB bench" prefers flat
  // Dumbbell Press over Incline), then a missing soft modifier, then extra
  // (unmatched) candidate tokens, then name over alias.
  function searchTupleOf(a) {
    return [a.tier, a.missingReqHard || 0, a.unreqHard || 0, a.softMissing || 0,
      a.extra || 0, a.via === 'alias' ? 1 : 0];
  }
  function cmpSearchTuple(a, b) {
    var ta = searchTupleOf(a), tb = searchTupleOf(b);
    for (var i = 0; i < ta.length; i++) { if (ta[i] !== tb[i]) return ta[i] - tb[i]; }
    return 0;
  }
  function mkSearch(rec, tier, x) {
    x = x || {};
    return {
      rec: rec, tier: tier,
      missingReqHard: x.missingReqHard || 0, unreqHard: x.unreqHard || 0,
      softMissing: x.softMissing || 0, extra: x.extra || 0,
      via: x.matchedAlias ? 'alias' : 'name', matchedAlias: x.matchedAlias || null
    };
  }

  // Assess one record against a query for the LIST view. Pure over the decorated
  // record — same primitives resolve() uses — returning the best tier/penalty
  // assessment, or null when nothing matches.
  function assessSearch(rec, normQ, keyQ, qToks, qm) {
    var i;
    // Exact tiers (== resolve()'s confident A–C tiers).
    if (rec.normName === normQ) return mkSearch(rec, 0, {});
    for (i = 0; i < rec.aliasKeys.length; i++) if (rec.aliasKeys[i].norm === normQ) return mkSearch(rec, 1, { matchedAlias: rec.aliasKeys[i].raw });
    if (rec.lookupKey === keyQ) return mkSearch(rec, 2, {});
    for (i = 0; i < rec.aliasKeys.length; i++) if (rec.aliasKeys[i].key === keyQ) return mkSearch(rec, 3, { matchedAlias: rec.aliasKeys[i].raw });

    // Variant / related tiers — per name/alias string, with the hard-modifier
    // guard. A string must contain every BASE query token; a demanded hard
    // modifier it lacks drops it to the weaker 'related' tier (never presented as
    // exact) instead of silently collapsing onto it.
    var best = null;
    if (qm.base.length || qm.hard.length) {
      for (var s = 0; s < rec.strings.length; s++) {
        var str = rec.strings[s];
        if (!qm.base.every(function (t) { return str.set[t]; })) continue;
        var missingReqHard = qm.hard.filter(function (t) { return !str.set[t]; }).length;
        var unreqHard = 0;
        str.hardMods.forEach(function (h) { if (qToks.indexOf(h) === -1) unreqHard++; });
        var softMissing = qm.soft.filter(function (t) { return !str.set[t]; }).length;
        var matched = qToks.filter(function (t) { return str.set[t]; }).length;
        var extra = str.len - matched; if (extra < 0) extra = 0;
        var cand = {
          tier: missingReqHard > 0 ? 5 : 4, missingReqHard: missingReqHard,
          unreqHard: unreqHard, softMissing: softMissing, extra: extra,
          via: str.via, raw: str.raw
        };
        if (!best || cmpSearchTuple(cand, best) < 0) best = cand;
      }
    }
    if (best) return mkSearch(rec, best.tier, {
      missingReqHard: best.missingReqHard, unreqHard: best.unreqHard,
      softMissing: best.softMissing, extra: best.extra,
      matchedAlias: best.via === 'alias' ? best.raw : null
    });

    // Prefix — a partial word that begins a name/alias.
    if (normQ.length >= 2) {
      if (rec.normName.indexOf(normQ) === 0 || (keyQ && rec.lookupKey.indexOf(keyQ) === 0)) return mkSearch(rec, 6, {});
      for (i = 0; i < rec.aliasKeys.length; i++) {
        if (rec.aliasKeys[i].norm.indexOf(normQ) === 0 || (keyQ && rec.aliasKeys[i].key.indexOf(keyQ) === 0)) return mkSearch(rec, 6, { matchedAlias: rec.aliasKeys[i].raw });
      }
    }

    // Partial — a loose substring/token overlap, ranked last so nothing relevant
    // is dropped while never outranking a real match.
    var anyTok = qToks.some(function (t) { return t && rec.normName.indexOf(t) !== -1; });
    if (anyTok || (normQ && rec.normName.indexOf(normQ) !== -1)) {
      var m2 = qToks.filter(function (t) { return t && rec.normName.indexOf(t) !== -1; }).length;
      var recTokLen = uniq(exTokens(rec.name)).length;
      return mkSearch(rec, 7, { extra: Math.max(0, recTokLen - m2) });
    }
    return null;
  }

  function searchExercises(query, catalog, opts) {
    return createExerciseIndex(catalog).search(query, opts);
  }

  /* ── 8. Relationship graph ─────────────────────────────────────────────────
   * Describes exercise↔exercise relationships (a future decision engine picks
   * which is right for a given user). Directional where direction matters
   * (progression/regression). Conservative by construction:
   *   • same family, different equipment  → equipment_substitution (near-equiv)
   *   • same family, same equipment        → variant (near-equiv)
   *   • + difficulty delta                 → progression (harder) / regression (easier)
   *   • different family, SAME compound pattern + force + region
   *                                        → same_pattern_alternative (weakest)
   * Never links by shared muscle alone; never self-links; isolation/core/rotation
   * get NO cross-family net (prevents broad muscle-only substitution). */

  function computeRelationships(rec, records) {
    var out = [];
    for (var i = 0; i < records.length; i++) {
      var other = records[i];
      if (other.id === rec.id) continue;
      var target = { id: other.id, name: other.name, family: other.family, equipment: other.equipmentNorm };
      if (rec.family && other.family === rec.family) {
        var lateralType = other.equipmentNorm !== rec.equipmentNorm ? 'equipment_substitution' : 'variant';
        out.push({ type: lateralType, direction: 'lateral', target: target, basis: 'same_family' });
        var d = (DIFFICULTY_RANK[other.difficulty] || 0) - (DIFFICULTY_RANK[rec.difficulty] || 0);
        if (d > 0) out.push({ type: 'progression', direction: 'harder', target: target, basis: 'same_family_difficulty' });
        else if (d < 0) out.push({ type: 'regression', direction: 'easier', target: target, basis: 'same_family_difficulty' });
      } else if (
        rec.movement_pattern &&
        COMPOUND_PATTERNS[rec.movement_pattern] &&
        other.movement_pattern === rec.movement_pattern &&
        other.force_type === rec.force_type &&
        other.region === rec.region
      ) {
        out.push({ type: 'same_pattern_alternative', direction: 'lateral', target: target, basis: 'same_pattern_force_region' });
      }
    }
    return out;
  }

  function getExerciseRelationships(idOrEx, catalog) {
    return createExerciseIndex(catalog).getRelationships(idOrEx);
  }

  /* ── 8b. Exercise suitability ───────────────────────────────────────────────
   * ONE shared answer to "can B stand in for A?", used by Swap, checked against
   * the adaptive engine's slot options, and meant for Coach (roadmap 4.7.5).
   * Built on the relationship model above (curated family; same compound pattern
   * + force + region; never shared muscle alone), plus two small reviewed tables.
   * Owner decisions 2026-12-03/04 (roadmap §10.16):
   *   direct          same curated family and no meaningful difference
   *   close           same curated family WITH a meaningful difference
   *                   (laterality, difficulty, range of motion, resistance type);
   *                   or the same compound pattern + force + region; or the same
   *                   core / rotation / mobility pattern + force + region; or a
   *                   reviewed same-action pair
   *   related         compatible compound patterns (squat ↔ lunge, horizontal ↔
   *                   vertical pull, same region) or a reviewed related pair: similar
   *                   muscles, but the movement — and so the programming intent —
   *                   is not preserved
   *   not_replacement everything else (compound ↔ isolation, two different
   *                   isolation movements, unrelated compound patterns, or a
   *                   different training intent: power or conditioning vs strength)
   * Name-derived fallback families never count: only curated families establish
   * that two exercises are the same movement. Pure and symmetric. */
  var SUITABILITY_CLASSES = ['direct', 'close', 'related', 'not_replacement'];

  // Reviewed: a variant that deliberately shortens the range of motion. It marks a
  // meaningful difference (`range_of_motion`, which Swap counts as a movement difference
  // inside one family, QA-02) and is a late tie-break after the score. It never changes
  // eligibility, the class, an equipment filter or an experience rule.
  var REDUCED_RANGE_BY_NAME = { 'dumbbell floor press': 1, 'floor dumbbell pullover': 1, 'floor dumbbell fly': 1 };

  // Reviewed differences inside a family that the name and difficulty don't show:
  // grip = a grip the name implies without a grip word (hammer = neutral);
  // level = leverage or intensity (a knee push-up is a regression of a push-up, a
  // treadmill run is not a walk); emphasis = what the variant trains (a Romanian
  // deadlift hinges for the hamstrings, a trap-bar deadlift pulls from the floor).
  // A family that uses `emphasis` lists every member, so a missing entry is a gap
  // the tests catch, not a silent match.
  var VARIANT_DETAIL_BY_NAME = {
    'incline push up': { level: 1 }, 'knee push up': { level: 1 }, 'push up': { level: 2 }, 'decline push up': { level: 3 },
    'incline treadmill walk': { level: 1 }, 'treadmill run': { level: 2 },
    'romanian deadlift': { emphasis: 'hip_hinge' }, 'stiff leg deadlift': { emphasis: 'hip_hinge' },
    'dumbbell romanian deadlift': { emphasis: 'hip_hinge' }, 'single leg romanian deadlift': { emphasis: 'hip_hinge' },
    'conventional deadlift': { emphasis: 'floor_pull' }, 'sumo deadlift': { emphasis: 'floor_pull', stance: 'wide' },
    'trap bar deadlift': { emphasis: 'floor_pull' },
    'lateral lunge': { emphasis: 'frontal_plane' }, 'forward lunge': { emphasis: 'sagittal' },
    'reverse lunge': { emphasis: 'sagittal' }, 'split squat': { emphasis: 'sagittal' },
    'walking lunge': { emphasis: 'sagittal' }, 'bulgarian split squat': { emphasis: 'sagittal' },
    'dumbbell step up': { emphasis: 'sagittal' },
    'hammer curl': { grip: 'neutral' },
    // Release 2 (owner review 2026-12-04): the walkout holds a bridge while the
    // knees straighten, so it also loads hip extension — close to a leg curl,
    // never direct. Assisted and eccentric chin-ups are easier levels of the
    // chin-up; the close-grip push-up shifts the push-up to the triceps.
    'leg curl': { emphasis: 'knee_flexion', position: 'unspecified' }, 'seated leg curl': { emphasis: 'knee_flexion' },
    'lying leg curl': { emphasis: 'knee_flexion' }, 'slider leg curl': { emphasis: 'knee_flexion' },
    'hamstring walkout': { emphasis: 'hip_extension' },
    'chin up': { emphasis: 'full_rep' }, 'pull up': { emphasis: 'full_rep' }, 'assisted pull up': { emphasis: 'full_rep', level: 1 },
    'band assisted chin up': { emphasis: 'full_rep', level: 1 }, 'negative chin up': { emphasis: 'eccentric', level: 1 },
    'close grip push up': { level: 2, grip: 'close' },
    // Release 3 (draft): the step-up family member list for the lunge family's emphasis.
    'bodyweight step up': { emphasis: 'sagittal' },
    // QA-02 movement-similarity model (roadmap §10.16c): variant details the name words miss.
    // position = arm or body position that changes the movement (it overrides the position word
    // read from the name): an overhead extension loads the triceps in a stretched shoulder
    // position, a skull crusher works lying with the arms forward, a pushdown keeps the arms at
    // the sides; a preacher or spider curl fixes the upper arm in front of the body.
    // grip = an Arnold press rotates the grip through the press. stance = a sumo deadlift's wide
    // stance changes the pull from the floor. Each one makes a pair close, never related.
    // position 'unspecified' (the generic machine Leg Curl, lying or seated) still differs from a named
    // position for the class, but is no evidence of a different movement when ranking.
    'overhead tricep extension': { position: 'overhead' }, 'overhead cable triceps extension': { position: 'overhead' },
    'skull crusher': { position: 'lying' }, 'triceps kickback': { position: 'bent' },
    'preacher curl': { position: 'arm_supported' }, 'spider curl': { position: 'arm_supported' },
    'arnold press': { grip: 'rotating' },
    // Release 4 (DRAFT): two hands on one plate; two free handles with independent hand paths. Each is
    // one movement difference from the bar version, so close, never direct (owner 2026-12-17).
    'plate front raise': { grip: 'plate' }, 'dumbbell upright row': { grip: 'independent' },
    // Rows, from each row's catalog aliases: bent over (hip hinged, torso free), seated, chest
    // supported, or inverted under a bar. The name alone marked only one of the five bent-over rows.
    'barbell row': { position: 'bent' }, 't bar row': { position: 'bent' }, 'pendlay row': { position: 'bent' },
    'smith machine row': { position: 'bent' }, 'dumbbell bent over row': { position: 'bent' },
    'seated cable row': { position: 'seated' }, 'machine row': { position: 'seated' },
    'single arm cable row': { position: 'seated' }, 'band row': { position: 'seated' },
    'chest supported row': { position: 'chest_supported' }, 'chest supported dumbbell row': { position: 'chest_supported' },
    'inverted row': { position: 'inverted' }
  };

  // Reviewed movement actions (owner coaching decisions 2026-12-09). A pair whose two actions are
  // listed in INCOMPATIBLE_ACTIONS is at most 'related' — listed apart, never a Best swap — whatever
  // family, pattern or score says. Only listed action pairs count; exercises without an entry and
  // unlisted action combinations are unaffected.
  //   Trunk: crunch-type spinal flexion vs leg-raise hip flexion (decision 1); rotation vs both, and
  //   seated vs standing cable rotation (group A); plank vs side plank (group B).
  //   Calves: bent-knee (soleus) vs straight-knee (gastrocnemius) raises (decision 2).
  //   Hinge: single-leg Romanian deadlift (decision 3) and light hinges (group C) vs floor pulls.
  //   Lunges: frontal-plane vs sagittal split-stance work (group D). Mobility: different targets (group E).
  var ACTION_BY_NAME = {
    'bicycle crunch': 'trunk_rotation', 'russian twist': 'trunk_rotation', 'cable woodchopper': 'standing_rotation',
    'plank': 'anti_extension', 'side plank': 'anti_lateral_flexion',
    'good morning': 'light_hinge', 'back extension': 'light_hinge',
    'lateral lunge': 'frontal_lunge', 'forward lunge': 'sagittal_lunge', 'reverse lunge': 'sagittal_lunge',
    'walking lunge': 'sagittal_lunge', 'split squat': 'sagittal_lunge', 'bulgarian split squat': 'sagittal_lunge',
    'dumbbell step up': 'sagittal_lunge', 'bodyweight step up': 'sagittal_lunge',
    'cat cow': 'spinal_flexion_extension', 'supine spinal twist': 'spinal_rotation',
    'wall slide': 'scapular_mobility', 'quadruped thoracic rotation': 'thoracic_rotation',
    'crunches': 'spinal_flexion', 'sit up': 'spinal_flexion', 'cable crunch': 'spinal_flexion',
    'lying leg raise': 'hip_flexion', 'hanging leg raise': 'hip_flexion', 'hanging knee raise': 'hip_flexion',
    'reverse crunch': 'hip_flexion',
    'seated calf raise': 'calf_bent_knee',
    'standing calf raise': 'calf_straight_knee', 'donkey calf raise': 'calf_straight_knee',
    'leg press calf raise': 'calf_straight_knee', 'standing dumbbell calf raise': 'calf_straight_knee',
    'standing bodyweight calf raise': 'calf_straight_knee', 'single leg bodyweight calf raise': 'calf_straight_knee',
    'single leg dumbbell calf raise': 'calf_straight_knee',
    'single leg romanian deadlift': 'unilateral_hinge',
    'conventional deadlift': 'floor_pull', 'sumo deadlift': 'floor_pull', 'trap bar deadlift': 'floor_pull',
    // Release 3 (draft, trainer decisions 2026-12-10). A suitcase carry trains anti-lateral flexion with one
    // hand; a farmer carry is bilateral grip and trap work: related, never a Best swap. The bent-knee
    // bodyweight calf raise has not been reviewed for range and loading progression, so it is related, not
    // close, to every other calf raise. The bodyweight good morning is a light hinge drill: it never stands
    // in for a loaded Romanian deadlift, a floor pull or a swing.
    'farmer carry': 'bilateral_carry', 'suitcase carry': 'unilateral_carry',
    'standing bent knee calf raise': 'calf_bent_knee_floor',
    'bodyweight good morning': 'hinge_drill',
    // Release 3 follow-up (trainer decisions 2026-12-10): the bodyweight donkey kick is a supported, bent-knee,
    // unloaded kickback; the cable and band kickbacks are loaded. Related, never Best, in both directions.
    'cable kickback': 'loaded_kickback', 'band glute kickback': 'loaded_kickback',
    'bodyweight donkey kick': 'bodyweight_kickback',
    'romanian deadlift': 'loaded_hinge', 'dumbbell romanian deadlift': 'loaded_hinge',
    'stiff leg deadlift': 'loaded_hinge', 'kettlebell swing': 'loaded_hinge'
  };
  var INCOMPATIBLE_ACTIONS = [
    ['spinal_flexion', 'hip_flexion'], ['trunk_rotation', 'spinal_flexion'], ['trunk_rotation', 'hip_flexion'],
    ['standing_rotation', 'spinal_flexion'], ['standing_rotation', 'hip_flexion'], ['standing_rotation', 'trunk_rotation'],
    ['anti_extension', 'anti_lateral_flexion'],
    ['calf_bent_knee', 'calf_straight_knee'],
    ['unilateral_hinge', 'floor_pull'], ['light_hinge', 'floor_pull'],
    ['frontal_lunge', 'sagittal_lunge'],
    ['spinal_flexion_extension', 'spinal_rotation'], ['scapular_mobility', 'thoracic_rotation'],
    ['bilateral_carry', 'unilateral_carry'],
    ['calf_bent_knee_floor', 'calf_bent_knee'], ['calf_bent_knee_floor', 'calf_straight_knee'],
    ['hinge_drill', 'loaded_hinge'], ['hinge_drill', 'floor_pull'], ['hinge_drill', 'unilateral_hinge'],
    // Bodyweight Good Morning is a technique drill: Related (both ways) to Back Extension (bench-supported,
    // different resistance profile) and to the loaded barbell Good Morning (technique vs loaded work).
    ['hinge_drill', 'light_hinge'],
    ['loaded_kickback', 'bodyweight_kickback']
  ];
  // One short reason a capped pair is only Related. Symmetric, like the cap itself.
  var ACTION_PAIR_NOTES = {
    'hinge_drill|light_hinge': 'Technique drill versus loaded or supported work; the prescription differs.',
    'bodyweight_kickback|loaded_kickback': 'Bodyweight, supported position; lighter than a loaded kickback.'
  };
  function actionPairNote(xa, xb) {
    return ACTION_PAIR_NOTES[[xa, xb].sort().join('|')] || null;
  }
  // Reviewed ONE-WAY Related pairs: A can point to B, never the reverse (a plain symmetric rule would
  // also offer B for A). Used for the shared recommendation path only — the pair is Related, so it is
  // listed apart in Swap and never taken as an automatic replacement for required work.
  //   Box Jump -> Bodyweight Step-Up: a lower-impact option for someone who cannot jump today. It is not
  //   the same training: the power intent is lost, so it is never Best and never replaces power work.
  var ONE_WAY_RELATED = [
    { from: 'box jump', to: 'bodyweight step up', note: 'No jump; changes power intent.', differences: ['power_intent'] }
  ];
  function oneWayRelated(a, b) {
    if (!a || !b || !a.name || !b.name) return null;
    var na = normalizeExerciseName(a.name), nb = normalizeExerciseName(b.name);
    for (var i = 0; i < ONE_WAY_RELATED.length; i++) {
      if (ONE_WAY_RELATED[i].from === na && ONE_WAY_RELATED[i].to === nb) return ONE_WAY_RELATED[i];
    }
    return null;
  }
  function reviewedAction(ex) { return ex ? (ACTION_BY_NAME[normalizeExerciseName(ex.name)] || null) : null; }
  function incompatibleActions(xa, xb) {
    return !!(xa && xb && xa !== xb) && INCOMPATIBLE_ACTIONS.some(function (p) {
      return (p[0] === xa && p[1] === xb) || (p[0] === xb && p[1] === xa);
    });
  }

  // Reviewed pairs across families. A key is a curated family ('family:x') or a
  // normalized exercise name ('name:x'), so a new member of a reviewed family
  // joins its pairing without another table edit.
  //   Close: straight-arm shoulder extension for the lats — the pulldown and the
  //   pullovers share the joint action and arm path (owner, 2026-12-04: close if
  //   the execution supports it).
  var CLOSE_GROUPS = [
    [['family:straight-arm-pulldown'], ['family:pullover']]
  ];
  //   Related: same target, different movement.
  //   Face Pull ↔ the rear-delt flyes (owner, 2026-12-04: related, not direct).
  //   Close-Grip Bench Press ↔ dips: both compound triceps presses, different
  //   angle (a horizontal press vs a vertical one).
  var RELATED_GROUPS = [
    [['family:face-pull'], ['family:rear-delt-fly']],
    [['name:close grip bench press'], ['family:dip']]
  ];
  // Training intent. Exercises with different intents never stand in for each
  // other, whatever the muscle or pattern: a box jump is not a split squat, a
  // mountain climber is not a plank. Resolution:
  //   1. a reviewed entry below;
  //   2. the Mobility category or pattern → 'mobility';
  //   3. a Cardio or Plyometric row, or a gait pattern, has NO default: until it is
  //      reviewed here it is never a replacement for anything (fail closed), and
  //      validateExerciseCatalog reports `training_intent_unreviewed`, so a new
  //      cardio or jump exercise cannot reach production unclassified;
  //   4. everything else is strength or control work.
  var TRAINING_INTENTS = ['strength', 'power', 'conditioning', 'mobility'];
  var INTENT_BY_NAME = {
    'box jump': 'power',
    'mountain climber': 'conditioning', 'jumping jack': 'conditioning', 'step jack': 'conditioning',
    'high knees': 'conditioning', 'march in place': 'conditioning',
    'incline treadmill walk': 'conditioning', 'treadmill run': 'conditioning',
    'brisk walk': 'conditioning'   // 4.3.9H phase 3 addition (reviewed 2026-12-04)
  };
  var INTENT_REVIEW_CATEGORIES = { cardio: 1, plyometric: 1 };
  function getTrainingIntent(ex) {
    if (!ex) return null;
    var listed = INTENT_BY_NAME[normalizeExerciseName(ex.name)];
    if (listed) return listed;
    var cat = String(ex.category || '').toLowerCase().trim();
    if (cat === 'mobility' || ex.movement_pattern === 'mobility') return 'mobility';
    if (INTENT_REVIEW_CATEGORIES[cat] || ex.movement_pattern === 'gait') return null;
    return 'strength';
  }

  var RELATED_PATTERNS = { 'squat|lunge': 1, 'lunge|squat': 1, 'horizontal_pull|vertical_pull': 1, 'vertical_pull|horizontal_pull': 1 };
  var DRILL_PATTERNS = { core: 1, rotation: 1, mobility: 1 };

  function curatedFamily(ex) { return ex ? (FAMILY_BY_NAME[normalizeExerciseName(ex.name)] || null) : null; }
  function isReducedRange(ex) { return !!(ex && REDUCED_RANGE_BY_NAME[normalizeExerciseName(ex.name)]); }
  function matchesKey(ex, key) {
    if (key.indexOf('family:') === 0) return curatedFamily(ex) === key.slice(7);
    if (key.indexOf('name:') === 0) return normalizeExerciseName(ex.name) === key.slice(5);
    return false;
  }
  function sideMatches(ex, keys) { return keys.some(function (k) { return matchesKey(ex, k); }); }
  function pairedIn(groups, a, b) {
    return groups.some(function (g) {
      return (sideMatches(a, g[0]) && sideMatches(b, g[1])) || (sideMatches(a, g[1]) && sideMatches(b, g[0]));
    });
  }
  function inCloseGroup(a, b) { return pairedIn(CLOSE_GROUPS, a, b); }
  function inRelatedGroup(a, b) { return pairedIn(RELATED_GROUPS, a, b); }
  function primaryRegion(ex) { return regionOf(ex && ex.primary_muscle); }

  function variantDetail(ex) { return VARIANT_DETAIL_BY_NAME[normalizeExerciseName(ex.name)] || {}; }
  function timed(ex) { return /time|distance/.test(String(ex.tracking_type || '')); }

  // Differences inside one family that change the training stimulus or intent.
  // Equipment alone is not one (an equipment substitution keeps the movement).
  function meaningfulDifferences(a, b) {
    var d = [];
    if (primaryRegion(a) !== primaryRegion(b)) d.push('target');
    if (!!a.is_unilateral !== !!b.is_unilateral) d.push('laterality');
    var ra = DIFFICULTY_RANK[a.difficulty] || 0, rb = DIFFICULTY_RANK[b.difficulty] || 0;
    if (ra && rb && ra !== rb) d.push('difficulty');
    if (isReducedRange(a) !== isReducedRange(b)) d.push('range_of_motion');
    // Resistance type (owner definition of close, 2026-12-04): bodyweight vs external load, and elastic
    // (band) vs constant load — a band's tension rises through the rep and is matched and progressed
    // differently, so a band version is a close alternative, never a direct replacement.
    if (!!a.is_bodyweight !== !!b.is_bodyweight || elastic(a) !== elastic(b)) d.push('resistance');
    if (timed(a) !== timed(b)) d.push('tracking');
    var va = deriveVariantSignals(a), vb = deriveVariantSignals(b);
    var da = variantDetail(a), db = variantDetail(b);
    if ((da.position || va.position) !== (db.position || vb.position)) d.push('position');
    if ((da.grip || va.grip) !== (db.grip || vb.grip)) d.push('grip');
    if (da.stance !== db.stance) d.push('stance');
    if (da.level !== db.level) d.push('leverage');
    if (da.emphasis !== db.emphasis) d.push('emphasis');
    return d;
  }
  function elastic(ex) { return normalizeEquipment(ex && ex.equipment) === 'band'; }

  // The differences above that change the MOVEMENT itself (QA-02, roadmap §10.16c). Difficulty and
  // resistance type are real differences, but the movement is kept: an equipment or load swap of the
  // same variant is closer than the same equipment at a different angle, grip or stance.
  var MOVEMENT_DIFFERENCES = ['target', 'laterality', 'range_of_motion', 'tracking', 'position', 'grip',
    'stance', 'leverage', 'emphasis'];
  function movementDifferenceCount(differences, a, b) {
    var list = (differences || []).filter(function (x) { return MOVEMENT_DIFFERENCES.indexOf(x) !== -1; });
    if (a && b && list.indexOf('position') !== -1 &&
        (variantDetail(a).position === 'unspecified' || variantDetail(b).position === 'unspecified')) {
      list = list.filter(function (x) { return x !== 'position'; });
    }
    return list.length;
  }

  function classifySuitability(a, b) {
    var ow = oneWayRelated(a, b);
    if (ow) return { class: 'related', basis: 'reviewed_one_way', differences: ow.differences.slice(), note: ow.note };
    var r = classifyUnreviewedAction(a, b);
    var xa = reviewedAction(a), xb = reviewedAction(b);
    if ((r.class === 'direct' || r.class === 'close') && incompatibleActions(xa, xb)) {
      var out = { class: 'related', basis: 'reviewed_different_action', differences: r.differences };
      var note = actionPairNote(xa, xb);
      if (note) out.note = note;
      return out;
    }
    return r;
  }

  function classifyUnreviewedAction(a, b) {
    if (!a || !b || !a.name || !b.name) return { class: 'not_replacement', basis: 'missing_input', differences: [] };
    var ia = getTrainingIntent(a), ib = getTrainingIntent(b);
    if (!ia || !ib) return { class: 'not_replacement', basis: 'training_intent_unreviewed', differences: [] };
    if (ia !== ib) return { class: 'not_replacement', basis: 'different_training_intent', differences: [] };
    var fa = curatedFamily(a), fb = curatedFamily(b);
    if (fa && fa === fb) {
      var diffs = meaningfulDifferences(a, b);
      return diffs.length ? { class: 'close', basis: 'same_family_with_differences', differences: diffs }
        : { class: 'direct', basis: 'same_family', differences: [] };
    }
    if (inCloseGroup(a, b)) return { class: 'close', basis: 'reviewed_same_action', differences: [] };
    var pa = a.movement_pattern, pb = b.movement_pattern;
    var sameForceRegion = a.force_type === b.force_type && primaryRegion(a) === primaryRegion(b);
    var ca = !!COMPOUND_PATTERNS[pa], cb = !!COMPOUND_PATTERNS[pb];
    if (ca && cb && pa === pb && sameForceRegion) return { class: 'close', basis: 'same_pattern_force_region', differences: [] };
    if (DRILL_PATTERNS[pa] && pa === pb && sameForceRegion) return { class: 'close', basis: 'same_drill_pattern', differences: [] };
    if (ca && cb && RELATED_PATTERNS[pa + '|' + pb] && primaryRegion(a) === primaryRegion(b)) {
      return { class: 'related', basis: 'related_pattern', differences: [] };
    }
    if (inRelatedGroup(a, b)) return { class: 'related', basis: 'reviewed_related', differences: [] };
    var basis = ca !== cb ? 'compound_vs_isolation' : (ca ? 'different_movement' : 'different_isolation_movement');
    return { class: 'not_replacement', basis: basis, differences: [] };
  }

  /* ── 9. Validation ─────────────────────────────────────────────────────────
   * Deterministic data-quality checks over a catalog (and, optionally, an
   * explicit relationship list). Errors = must-fix identity problems; warnings =
   * vocabulary drift / soft issues. Fails safely on missing metadata. */

  function validateExerciseCatalog(catalog, opts) {
    opts = opts || {};
    var errors = [], warnings = [];
    var seenName = {}, aliasOwner = {}, canonNames = {};
    var list = Array.isArray(catalog) ? catalog : [];

    list.forEach(function (ex) {
      if (!ex || !ex.id) { errors.push({ code: 'missing_id', ex: ex && ex.name }); return; }
      canonNames[normalizeExerciseName(ex.name)] = ex.id;
    });

    list.forEach(function (ex) {
      if (!ex || !ex.id) return;
      var id = ex.id;
      if (!ex.name || !String(ex.name).trim()) { errors.push({ code: 'missing_canonical_name', id: id }); return; }
      var nkey = normalizeExerciseName(ex.name);
      if (seenName[nkey]) errors.push({ code: 'duplicate_name', id: id, other: seenName[nkey], name: ex.name });
      else seenName[nkey] = id;

      if (ex.movement_pattern != null && MOVEMENT_PATTERNS.indexOf(ex.movement_pattern) === -1)
        warnings.push({ code: 'invalid_movement_pattern', id: id, value: ex.movement_pattern });
      if (ex.force_type != null && FORCE_TYPES.indexOf(ex.force_type) === -1)
        warnings.push({ code: 'invalid_force_type', id: id, value: ex.force_type });
      if (ex.difficulty != null && DIFFICULTIES.indexOf(ex.difficulty) === -1)
        warnings.push({ code: 'invalid_difficulty', id: id, value: ex.difficulty });
      if (ex.tracking_type != null && TRACKING_TYPES.indexOf(ex.tracking_type) === -1)
        warnings.push({ code: 'invalid_tracking_type', id: id, value: ex.tracking_type });
      if (ex.default_unit != null && DEFAULT_UNITS.indexOf(ex.default_unit) === -1)
        warnings.push({ code: 'invalid_default_unit', id: id, value: ex.default_unit });
      if (ex.equipment != null && normalizeEquipment(ex.equipment) === 'other' && EQUIPMENT.indexOf(normalizeExerciseName(ex.equipment)) === -1)
        warnings.push({ code: 'unrecognized_equipment', id: id, value: ex.equipment });

      // Phase 4.2.1G integrity: metadata that disagrees with the canonical name.
      // Equipment: if the name names equipment, one of those must be the row's
      // equipment (so "Smith Machine …" with equipment Smith is fine, but a
      // "Dumbbell …" row tagged Barbell is flagged).
      var nameToks = normalizeExerciseName(ex.name).split(' ');
      var nameEquip = {};
      nameToks.forEach(function (t) { if (EQUIP_NAME_WORDS[t]) nameEquip[normalizeEquipment(t)] = 1; });
      var nameEquipKeys = Object.keys(nameEquip);
      if (nameEquipKeys.length && ex.equipment != null && !nameEquip[normalizeEquipment(ex.equipment)])
        warnings.push({ code: 'equipment_name_mismatch', id: id, name: ex.name, equipment: ex.equipment, nameSuggests: nameEquipKeys });
      // Laterality: a name that says single-arm/-leg/unilateral must be unilateral
      // (and vice-versa for an explicit bilateral).
      var uni = !!ex.is_unilateral;
      if ((nameToks.indexOf('single') !== -1 || nameToks.indexOf('unilateral') !== -1) && !uni)
        warnings.push({ code: 'laterality_name_mismatch', id: id, name: ex.name, is_unilateral: uni });
      if (nameToks.indexOf('bilateral') !== -1 && uni)
        warnings.push({ code: 'laterality_name_mismatch', id: id, name: ex.name, is_unilateral: uni });

      var localAlias = {};
      (ex.aliases || []).forEach(function (a) {
        var an = normalizeExerciseName(a);
        if (!an) return;
        if (localAlias[an]) warnings.push({ code: 'duplicate_alias', id: id, alias: a });
        localAlias[an] = 1;
        if (aliasOwner[an] && aliasOwner[an] !== id) errors.push({ code: 'alias_collision', alias: a, ids: [aliasOwner[an], id] });
        else aliasOwner[an] = id;
        if (canonNames[an] && canonNames[an] !== id) warnings.push({ code: 'alias_shadows_canonical', id: id, alias: a, canonicalId: canonNames[an] });
      });
      // Swap suitability (roadmap §10.16) needs every cardio / jump row reviewed.
      if (!getTrainingIntent(ex)) errors.push({ code: 'training_intent_unreviewed', id: id, name: ex.name });
    });

    // Optional explicit relationship list: broken targets, self-links, cycles.
    if (opts.relationships) {
      var idset = {}; list.forEach(function (ex) { if (ex && ex.id) idset[ex.id] = 1; });
      var progEdges = {};
      opts.relationships.forEach(function (r) {
        var src = r.sourceId || r.source, tgt = r.targetId || (r.target && r.target.id) || r.target;
        if (!idset[src]) errors.push({ code: 'relationship_source_missing', rel: r });
        if (!idset[tgt]) errors.push({ code: 'relationship_target_missing', rel: r });
        if (src && src === tgt) errors.push({ code: 'self_relationship', id: src });
        if (r.type === 'progression') (progEdges[src] = progEdges[src] || []).push(tgt);
      });
      var cyc = findCycle(progEdges);
      if (cyc) errors.push({ code: 'circular_progression', cycle: cyc });
    }

    return {
      ok: errors.length === 0,
      errors: errors,
      warnings: warnings,
      counts: { exercises: list.length, errors: errors.length, warnings: warnings.length }
    };
  }

  // Validate a derived/explicit relationship graph against a catalog.
  function validateRelationships(relationships, catalog) {
    return validateExerciseCatalog(catalog, { relationships: relationships });
  }

  function findCycle(edges) {
    var WHITE = 0, GRAY = 1, BLACK = 2, color = {}, stack = [];
    function dfs(u) {
      color[u] = GRAY; stack.push(u);
      var next = edges[u] || [];
      for (var i = 0; i < next.length; i++) {
        var v = next[i];
        if (color[v] === GRAY) return stack.slice(stack.indexOf(v)).concat(v);
        if (color[v] === undefined || color[v] === WHITE) { var c = dfs(v); if (c) return c; }
      }
      color[u] = BLACK; stack.pop(); return null;
    }
    var keys = Object.keys(edges);
    for (var i = 0; i < keys.length; i++) {
      if (color[keys[i]] === undefined) { var c = dfs(keys[i]); if (c) return c; }
    }
    return null;
  }

  /* ── 10. Public surface ────────────────────────────────────────────────── */

  var ExerciseIntelligence = {
    // taxonomy (controlled vocabularies)
    MOVEMENT_PATTERNS: MOVEMENT_PATTERNS,
    EQUIPMENT: EQUIPMENT,
    FORCE_TYPES: FORCE_TYPES,
    DIFFICULTIES: DIFFICULTIES,
    TRACKING_TYPES: TRACKING_TYPES,
    DEFAULT_UNITS: DEFAULT_UNITS,
    COMPOUND_PATTERNS: COMPOUND_PATTERNS,
    ISOLATION_PATTERNS: ISOLATION_PATTERNS,
    // normalization
    normalizeExerciseName: normalizeExerciseName,
    buildExerciseLookupKey: buildExerciseLookupKey,
    exTokens: exTokens,
    singularizeToken: singularizeToken,
    // structured accessors
    normalizeEquipment: normalizeEquipment,
    getMechanics: getMechanics,
    getProgressionMeta: getProgressionMeta,
    getExerciseFamily: getExerciseFamily,
    deriveVariantSignals: deriveVariantSignals,
    getDemandTags: getDemandTags,
    // resolution
    createExerciseIndex: createExerciseIndex,
    resolveExercise: resolveExercise,
    searchExercises: searchExercises,
    // relationships
    getExerciseRelationships: getExerciseRelationships,
    // suitability (shared by Swap, the adaptive engine and Coach)
    SUITABILITY_CLASSES: SUITABILITY_CLASSES,
    VARIANT_DETAIL_BY_NAME: VARIANT_DETAIL_BY_NAME,
    INTENT_BY_NAME: INTENT_BY_NAME,
    TRAINING_INTENTS: TRAINING_INTENTS,
    getTrainingIntent: getTrainingIntent,
    SUITABILITY_CLOSE_GROUPS: CLOSE_GROUPS,
    SUITABILITY_ACTION_BY_NAME: ACTION_BY_NAME,
    SUITABILITY_INCOMPATIBLE_ACTIONS: INCOMPATIBLE_ACTIONS,
    SUITABILITY_RELATED_GROUPS: RELATED_GROUPS,
    classifySuitability: classifySuitability,
    MOVEMENT_DIFFERENCES: MOVEMENT_DIFFERENCES,
    movementDifferenceCount: movementDifferenceCount,
    isReducedRange: isReducedRange,
    // validation
    validateExerciseCatalog: validateExerciseCatalog,
    validateRelationships: validateRelationships
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ExerciseIntelligence;
  root.ExerciseIntelligence = ExerciseIntelligence;
})(typeof window !== 'undefined' ? window : this);
