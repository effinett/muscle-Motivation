# Muscle Motivation — Architecture Reference

Per-module detail for every shared core: contracts, invariants, seams, load order and test
coverage. Moved verbatim from the rules file (`AGENTS.md` §10) on 2026-10-19 so the rules file
stays short. [AGENTS.md §10](../AGENTS.md#10-shared-modules) links to the
[module invariants](agent-reference.md#10-shared-modules). This file holds the detail.
Read the relevant section before changing a shared module, and update it in the same change when a
contract or invariant changes.

### Shared Food-Resolution Core — `food-core.js` (`Live`, Phase 4.2.1)

`food-core.js` is the pure, DOM-free, fetch-free food-resolution intelligence shared by every
logging surface: manual search, AI text logging, barcode, saved meals, favorites/recents — and every
future one (voice, photo, AI Coach). It runs in two runtimes:

- **Browser** — loaded via `<script src="food-core.js">` **before** `nutrition.js` on `nutrition.html` and `app.html`; defines the globals `nutrition.js` uses.
- **Node** — guarded `module.exports` (same pattern as `snapshot.js` / `weight.js`) so server routes, tests, and benchmarks `require()` the exact production logic.

**Shared contracts (do not reshape without approval):**
- `ResolveRequest` — `{ text, query, brand, quantity, unit, grams }` (the `/api/ai-food-parse` item schema).
- `Candidate` — the trimmed USDA food returned by `/api/usda-search` + `/api/usda-barcode`.
- `NormalizedFood` — `nuNormalizeUsdaFood` output (per-serving macros + identity + `is_liquid`/`has_serving` flags + raw).
- `Portion` — `{ label, gramWeight, amount }` (trimmed `/api/usda-food`).

**Rule:** no feature should contain its own food logic. New food behavior goes into `food-core.js`,
is covered by `nutrition-resolve.test.js` and the benchmark corpus, and is consumed by every surface.

**Draft v2 supplemental scaling (not activated).** `nuScaleSupplementalV2` is an additive, pure
building block accepting explicit `fiber` and `sugar` values as finite nonnegative numbers or null,
and a positive finite numeric quantity. It preserves null, scales known numbers to one decimal place,
and rejects missing/invalid inputs. It has no production consumer; provider normalization, storage,
replay, old-client compatibility and partial-total display remain unresolved. Existing v1 contracts and
`nuScaleMacros` are unchanged. `food-core-supplemental-v2.test.js` checks
`benchmarks/supplemental-v2-cases.jsonl` plus invalid inputs; these are isolated cases, not evidence of
end-to-end preservation or acceptance of a future API contract.

### Shared Food-Ranking Core — `food-ranking.js` (`Live`, Phase 4.2.2)

The pure candidate-reranking intelligence behind every food search — extracted from
`api/usda-search.js` in Phase 4.2.2. One ranking brain, one source of truth:

- **The proxy (`/api/usda-search`) remains the authoritative ranking boundary** — it fetches
  USDA pools and invokes `rankFoodCandidates(query, candidates, options)`; every surface that
  searches for candidates (manual search, AI Quick Log, the barcode scanner's
  "search manually instead" fallback, future voice/photo/coach) consumes the already-ordered
  candidate contract. A direct barcode HIT is one exact product and saved-meal REPLAY uses
  stored items — neither ranks, by design. **No surface reranks on its own**, and
  `nuCreateResolver` deliberately trusts `foods[0]`/`foods.slice(0, n)` order.
- Pure by contract: no network, no auth, no env — tests (`food-ranking.test.js`) and
  benchmarks run the exact production ranking offline.
- All score contributions are named weights in `RANK_WEIGHTS`; ranking behavior is tuned by
  editing that table and the config term lists (brands, categories, food intents), not code.
- **USDA FNDDS survey foods (`Live`, roadmap 5.4.11).** `/api/usda-search` also fetches
  `Survey (FNDDS)` — by **POST**, because USDA's GET search answers survey queries with a spurious 400
  about half the time — and merges it into the generic pool; recipe components ("X as ingredient in
  Y") are dropped at fetch. In the ranker, a survey row in a dish category (`SURVEY_DISH_CATEGORIES`,
  plus any category containing "sandwich") competes at full strength; any other survey row takes
  `RANK_WEIGHTS.surveyNonDish` so the Foundation/SR record stays the canonical single food. `nfs`
  ("not further specified") is a canonical-positive term. Non-survey rows are unaffected.
  Unrequested pizza variants are `SPECIALTY_SUBTYPES` (every stem must be present, so they never touch
  bread or cheese). `/api/usda-food` orders FNDDS portions so a whole-item size beats "1 cup" when the
  dish has one, and "Guideline amount per …" topping rows are never the default.
- **Community fallback (`Live`, owner-approved 2026-11-22).** When no USDA result mentions a word the
  member typed (`missingQueryWords` in `api/_off.js` — 4+ letters, no digits, not a measure word; in
  practice a brand USDA does not carry, e.g. "royo"), the route asks Open Food Facts' Search-a-licious
  service (US products only, ≤20 calls/minute per warm instance, answers memoized an hour; label
  servings for the top 4 from the product API, ≤12 reads/minute) and returns the
  plausible, relevant matches as a **separate `community` array** beside `foods`. They are never
  ranked: `foods`, the resolver, Quick Log, saved meals and every benchmark see exactly what they saw
  before. Only the search screen (`nuUsdaSearch(q, { withCommunity: true })`) shows them — last, under
  "Community foods · Open Food Facts", labelled Unverified, no one-tap add, logged as manual entries.
  Every food passes `offToFood`, which accepts energy anywhere between "fiber and sugar alcohols count
  zero" and every-carb Atwater. A failed or rate-capped lookup marks the response degraded, so it is
  never stored in `usda_search_cache`. Covered by `off-search.test.js`.
- **Provider values in member logs are client-asserted (review 2026-12-09, draft #192).** A stored
  USDA / Open Food Facts value records which food the member picked, not proof of the provider's
  numbers. The Coach, analytics and any cross-member feature must not treat them as verified provider
  data or pool them as a reference dataset. A provider log with `grams` NULL passed only the
  weight-free panel checks. Provable values need signed provider snapshots (not authorized).
  Details: `docs/nutrition-write-boundary-release.md` §1.
- **Nutrition data validation — PERMANENT REQUIREMENT (owner decision 2026-12-03; implementation in open PR #159 and draft #185, not yet live).** No externally
  sourced nutrition panel reaches a member unless it passes the shared rules in `api/_panel.js`.
  This binds every current and future external food data provider (USDA, Open Food Facts, any
  future database, restaurant API, barcode or photo source): a new provider is not done until
  its panels go through these gates at the server boundary, before ranking, caching or display.
  - *Zero ≠ missing (every source):* validation reads nutrients as `null` when the source does
    not report them (`pickReported`, `offNumber`). Energy must be REPORTED; a missing value is
    never read as 0 (USDA Foundation 2758986 "Mayonnaise, Regular" and the 2026 Foundation oils
    list no energy). A missing protein/carb/fat counts as 0 in the energy checks, so it is
    tolerated only when the reported values already explain the energy — never when it is
    material. Carbs fall back to "by summation" (1050) and fat to NLEA (1085) before either is
    treated as missing. After validation the trimmed payload carries numbers (0 for an
    unreported, immaterial macro or for unreported fiber/sugar). Manual entry refuses a blank
    calorie field ("Enter calories"); blank manual macros save as 0 by the member's choice.
  - *Basic sanity (every source, `panelSane`):* no negative values; no nutrient above 100 g per
    100 g; protein + carbs + fat + alcohol ≤ 105 g; energy ≤ 920 kcal per 100 g (pure fat); energy
    > 0 needs at least one reported macro. Label sources get one serving's label rounding as
    slack (0.5 g per macro, 5 kcal). Of 3,731 real USDA-computed records in the audit it rejected
    none that reported energy (the only generic rejections were records with no energy value).
  - *USDA-computed panels (Foundation, SR Legacy, FNDDS, `computedEnergyPlausible`):* energy must
    fall in a loose band built from USDA's own extreme food-specific factors (protein 2.44–4.27,
    carbs 0–4.2, fat 8.37–9.02, alcohol 6.93–7.07 kcal/g) ± max(25 %, 30 kcal). Catches kJ stored
    as kcal and gross errors; never second-guesses stevia (0 kcal, 100 g carbs) or sugar-free
    gum (268 kcal, 95 g carbs).
  - *Label-derived panels (USDA Branded, Open Food Facts, future label sources, `energyAgrees`):*
    energy within the Atwater band `low…high` (4/4/9, alcohol 7; fiber and sugar alcohols may
    count 0) ± max(25 % of that end's estimate, 30 kcal/100 g, label rounding for one serving
    = 13.5 kcal × 100 / serving g). A 0 kcal panel whose low estimate exceeds max(10 kcal, that
    rounding) is a missing value. Liquids (ml servings) with ≤ 1 g protein and fat may carry
    unlisted alcohol worth up to 230 kcal/100 ml when alcohol is unreported (US alcohol labels
    omit alcohol grams); a reported zero is not treated as missing. A gram serving alone does
    not establish that the food is liquid, so some legitimate alcoholic foods may be excluded.
    Community search fetches serving details for at most four relevant hits before final panel
    validation; the existing product request rate cap applies. Other hits are checked without
    serving details, and unavailable serving data can still cause a false rejection. A transient
    serving lookup failure is not cached individually, but its resulting search response can
    remain memoized for an hour, delaying recovery of an excluded food.
  - *Why these numbers (2026-12-03 audit of 5,600 real USDA foods across 28 searches — meat,
    fish, eggs, dairy, grains, fruit, vegetables, nuts, oils, alcohol, coffee, condiments,
    sweeteners, sugar-free and protein products):* 56 rejected (1.0 %), every one correct (no
    energy value, a missing material macro, a physically impossible panel, or a label whose
    energy and macros disagree by > 25 %), 0 legitimate foods rejected, and no accepted label
    off its own macros by more than 30 kcal per serving. The band
    tolerance was set by sweeping 10–40 %: below 20 % real beers, wines, juices and sausages are
    rejected; 20–40 % is a plateau; 25 % symmetric adds no false rejections and is the tightest
    setting on that plateau. The per-serving rounding term can never hide more than 13.5 kcal
    on the serving the label was printed for (a "0 kcal" 15 g spread worth 90 kcal is still
    rejected; a "0 kcal" 1 g sweetener packet is kept). The 30 kcal floor applies per 100 g and
    is the remaining risk on very large low-calorie servings (≈ 72 kcal on a 240 g serving).
    Agreement checks prove internal consistency only: a label wrong on energy AND macros in the
    same proportion cannot be detected by any panel rule.
  - *Where it runs:* `trimPool` → `usablePanel` on every USDA search pool (before ranking and
    before the response cache); `/api/usda-barcode` (a failing USDA label counts as no match,
    so the Open Food Facts fallback may answer); `offToFood` for Open Food Facts. Every one also
    refuses foods on the known-inaccurate list (below).
  - *Caches cannot bypass it:* the durable response cache key embeds a fingerprint of
    `usda-search.js`, `_panel.js` and `food-quarantine.js` (or the deploy commit), the warm pool
    cache holds post-validation pools and dies with the deployment, search responses are
    browser-cached 60 s, and the barcode request carries `pv=<rule version>` — bump it in
    `nutrition.js` whenever the rules change. The service worker never caches `/api`.
  - *Manual entries* (source `manual`, typed by the member or coach) are the member's own data
    and are never blocked by these rules.
  Covered by `panel.test.js`.
- **Inaccurate saved foods — PERMANENT PROCEDURE (proposed in open PR #159 and draft #185; not yet live).** When an externally
  sourced food is found to be materially wrong after members may have saved it:
  1. *Quarantine it* — add its identity (`usda:<fdcId>` or `gtin:<digits>`) to `NQ_ENTRIES` in
     `food-quarantine.js` with reason, date and, when a verified equivalent exists, its
     replacement. PR-reviewed like any code change; the file is part of the search cache
     fingerprint, so cached results refresh with the deploy.
  2. *Entry points refuse it* — USDA search pools and barcode (`usablePanel`), and community
     search and barcode (`offToFood`), even if the upstream record later changes. Check both
     every supported USDA and GTIN identity, including conflicting stored snapshots; GTIN keys
     compare independent of leading zero padding, including catalog and stored `food_key` values.
     An exact
     quarantined USDA barcode hit cannot silently fall back to community data for that barcode
     when no valid USDA hit exists. An incomplete set of USDA barcode queries is an unavailable
     lookup rather than a clean miss eligible for community fallback. The browser checks cached
     barcode results again before use;
     panel-rule changes also bump the barcode request version. Remove an entry only after
     re-verifying the upstream record.
     Stale search responses are filtered on receipt and cache reads, with another check at
     selection and before logging, including Quick Log. If the browser quarantine module fails
     to load, searches and barcode lookup fail with a retry message, and identifiable external
     saved foods cannot be re-logged; unrelated manual entries remain available. Historical
     rows are not mislabeled as known bad solely because the check is unavailable. Records with
     no retained external identity remain indistinguishable from manual entries.
     Unlisted-alcohol tolerance remains a
     bounded plausibility heuristic: it can admit incorrectly reported liquid panels and does
     not verify alcohol content.
     Older identity-free community copies cannot be identified by a later GTIN quarantine;
     auditing or correcting stored records requires a separately approved data process. The
     proposed path retains community GTIN on log/favorite/saved-meal replay and skips the
     name-only `foods` upsert because that table has no GTIN field; thus it does not create a
     quick-add chip for that food. Independent review and isolated storage validation remain
     required. No name-based identity is inferred.
  3. *Reuse paths refuse to re-log it* — favorites, recents, "Your foods", one-tap add, Quick
     Log own-food suggestions (`nuMergeOwnFoods`), quick-add chips (`nuFetchRecentFoods`),
     saved meals and Copy Yesterday (`nuLogSavedMeal`, which logs the rest and names the
     skipped food so the member re-picks it from search).
  4. *Historical edits do not create an identity-free reusable copy* — an identified quarantined
     log can be corrected without upserting a manual food or changing its existing food link;
     the same protection applies when quarantine checks are unavailable. Manual edit behavior
     remains unchanged.
  5. *History is never rewritten* — `food_logs` rows keep what was logged and show a "Data
     issue" tag (`nutrition.html`), so the member or coach can correct the entry deliberately.
     Correcting a historical row is a separate, explicitly approved data change.
  6. *Stored definitions* — with owner approval, correct reusable records (the `foods` quick-add
     row, favorites, saved-meal items) to the verified replacement, guarded so the update
     applies only while the row still holds the bad values. Audit `food_logs`, `foods`,
     `user_food_favorites` and `saved_meals` for the identity first.
  7. *Re-audit stored data when a validation rule tightens* — a rule change protects new
     entries only; trimmed snapshots cannot tell "0" from "missing", so legacy rows are found
     by identity and by query, not by re-running the panel rules in the client.
  Initial proposed entry: USDA 2758986 → replacement SR Legacy 171009. Earlier handoff
  documentation reported one `foods` row corrected and the log retained for the coach; that
  historical data action is not independently verified here. Covered by `food-quarantine.test.js`.
- **Extension seam:** `options.signals` — pure `(candidate, features, ctx) → number` passes.
  Phases 4.2.3+ (confidence, correction memory, portion compatibility, meal context,
  preferences) plug in there without touching candidate acquisition or creating a second
  ranking engine.
- **Tiered identity/intent/quality signals (`Live`, Phase 4.2.7).** Six named passes enforce
  an explicit priority model — **primary identity > explicit intent > candidate quality** — so a
  weak signal can never overpower identity: `speciesMismatch` (chicken never resolves to turkey),
  `familyIdentityMismatch` (a "mayo" query rejects a Flor-de-Mayo *bean* by food-family, independent
  of the `mayo→mayonnaise` query rewrite), `productFormMismatch` (a form mismatch also **gates**
  the brand-intent boost — a Fairlife *bar* query never lands on Fairlife *milk*),
  `missingRequestedBrand` (asymmetric: an explicit brand prefers its candidate; silent when no
  brand is typed), `unrequestedSpecialtySubtype` (generic "rice" demotes glutinous/sushi/etc.,
  intent-aware), and a tie-breaker-band `servingQuality` (usable gram/ml + household measure; can
  never flip identity). Config lives in named tables (`ANIMAL_SPECIES`, `PRODUCT_FORMS`,
  `IDENTITY_EXPECTED_FAMILY`, `CANDIDATE_FAMILY`, `SPECIALTY_SUBTYPES`). Each kept candidate is
  stamped with two inspectable fields on the shared Candidate contract: `servingQuality`
  (`'usable'|'household'|'weak'|'generic'`) and `mismatch` (a hard species/form/identity conflict);
  `explainCandidate(query, candidate)` returns the full per-pass breakdown for tests/diagnostics.
  The `mismatch` flag feeds a high-precision **confidence guard** in `food-core.js`
  (`nuAssessConfidence`): a top candidate that hard-mismatches an explicitly-requested
  form/species/identity is never a confident auto-resolve (choose_candidate if alternatives exist,
  else `unresolved`) — so a query with no valid candidate is never confidently mis-logged.
- **Path C — canonical-default-aware ambiguity + explicit-family consistency
  (`Live`, Phase 4.2.10b).** `rankFoodCandidates` stamps a third inspectable
  Candidate field, **`identityScore`** — the sum of the SEMANTIC identity/default
  signals (canonical-generic + preferred/base descriptors + food-intent − specialty
  demotion), NOT raw phrase/token match quality. `nuAssessConfidence` reads it under
  the pure, deterministic `NU_CONFIDENCE.materialAmbiguity` policy to escalate a
  generic auto-resolve to a chooser ONLY when a *close, materially-different* rival
  exists AND the top has no defensible-default reason (`explicit_query_modifier` /
  `immaterial_nearest` / `stronger_identity`, via `nuDefaultEvidence`) — so broad
  ties (soup, protein) clarify while preferred/canonical defaults and explicit
  subtypes (chicken→breast, apple→raw, tomato soup) stay auto. The same pass drops
  any `mismatch`-flagged candidate from the clarification OPTIONS, so an explicit
  product-family query (`protein powder`) never offers an incompatible family. A
  caller that bypasses `rankFoodCandidates` receives no `identityScore` and
  intentionally falls back to legacy (pre-4.2.10b) confidence behavior; any future
  ranking adapter MUST preserve `identityScore` and its meaning, and
  `materialAmbiguity` must remain deterministic and pure.

### Shared Correction Memory Core — `food-memory.js` (`Live`, Phase 4.2.4)

Pure, DOM-free, fetch-free intelligence (browser + Node, same guarded-exports
pattern) that lets food resolution LEARN from explicit user corrections. It
reuses `food-core.js` (`nuFoodKey`, `NU_PREP_STATE`, `nuAiNameSig`) and
`food-ranking.js` (`nText`/`tokenize`/`stem`/`queryBrandEntries`) — no duplicated
normalization or identity. Browser load order on `nutrition.html`:
`food-core.js` → `food-ranking.js` → `food-memory.js` → `nutrition.js`.

- **Server-authoritative, one seam.** `rankFoodCandidates` stays the ONLY ranking
  authority and runs server-side in `/api/usda-search`; the resolver never
  reranks (still trusts `foods[0]`). Correction memory reaches ranking ONLY
  through the `options.signals` seam. Two sources feed the SAME
  `nmCorrectionSignal`: **persistent** (the user's `public.food_corrections`
  rows, loaded under their RLS token, indexed by `norm_query` + anchored
  `intent_key`, bounded) and **session** (a request-scoped
  `X-Correction-Context` header — UNTRUSTED preference evidence: parsed,
  size/shape/identity/schema-validated, never written to the DB from the search
  route). Persistent ∪ session are deduped so a correction is never
  double-counted. Every failure path degrades to normal ranking.
- **Capture:** only an explicit chooser correction — `aiChoose(i, ci)` with
  `ci > 0` (the user picked a candidate OTHER than the implicit top). Confirmations,
  clarification answers, quantity/serving edits, and cancels are NOT corrections.
- **Matching tiers (conservative):** `exact` (canonical normalized query) >
  `normalized` (same brand+base+product, compatible prep) > `intent` (an anchored
  memory generalizing to a strictly more specific query). Brand/prep/product/base
  conflicts HARD-block generalization. Boosts are bounded (`NU_CORRECTION`,
  capped below the ranking safety floors) and can never fabricate a candidate or
  bypass eligibility/verification/dedupe.
- Covered by `food-memory.test.js`, server-path cases in `usda-search.test.js`,
  a resolver-no-rerank pin in `nutrition-resolve.test.js`, and `correction-memory`
  benchmark cases.

### Shared Meal-Reasoning Core — `food-meal.js` (`Live`, Phase 4.2.6)

Pure, DOM-free, fetch-free intelligence (browser + Node, same guarded-exports
pattern) that reasons about a GROUP of parsed foods as one meal to improve each
food's resolution. Reuses `food-ranking.js` (`nText`/`tokenize`/`stem`) and
`food-core.js` (`NU_PREP_STATE`) — no duplicated normalization. Browser load
order on `nutrition.html`: `food-core.js` → `food-ranking.js` → `food-memory.js`
→ `food-portion.js` → `food-meal.js` → `nutrition.js`. (`app.html` doesn't run
AI Quick Log; every `nutrition.js` meal call is `typeof`-guarded, so it needs no
new script.)

- **Server-authoritative, one seam.** `rankFoodCandidates` stays the ONLY ranking
  authority and runs server-side in `/api/usda-search`; the resolver never
  reranks. Meal reasoning reaches ranking ONLY through the `options.signals` seam,
  exactly like Correction Memory, and both signals coexist. `nutrition.js`
  computes ONE immutable meal context per parsed meal (`nuBuildMealContext`, only
  for a ≥2-item meal), hands each item its stable `mealIndex` + a minimal,
  CANDIDATE-INDEPENDENT projection (`nuMealItemProjection`), which the browser
  serializes into an `X-Meal-Context` header. usda-search validates it as
  UNTRUSTED evidence (`nuParseMealContext`: version/enum/array/size bounds,
  fail-open) → `nuMealSignal`. It carries no candidate ids/rankings/confidence, so
  it can only reorder the normally-retrieved pool — never fabricate a candidate.
- **Bounded tie-breakers.** Every contribution is a named `MEAL_WEIGHTS` entry
  (beverage ±240/-320, cooked ±160/-240, animal-mismatch -300), sized below the
  direct query weights (nameIsQuery 2000 …) and clamped to ±`totalCap` (500), so
  meal context breaks close ties without overriding a decisive match or the
  ranking safety floors.
- **Signals (conservative, evidence-based):** beverage-vs-solid consistency;
  shared cooked-preparation expectation for a raw/cooked commodity (item-local
  prep always overrides; a raw item is never forced cooked); animal-subtype
  consistency. Candidate classification prefers structured USDA `foodCategory`,
  name-based only as a documented fallback.
- **Confidence + provenance.** Meal evidence is ALWAYS computed and recorded (on
  the confidence verdict's `meal` field and the resolved item's `meal`
  provenance); DISPOSITION changes are gated behind `NU_CONFIDENCE.mealContext`
  (default OFF), so meal context never silently increases clarifications. Foods
  stay separate entries — this core never merges or splits.
- Covered by `food-meal.test.js` (incl. validation-rejection + ablation cases),
  server-path cases in `usda-search.test.js`, resolver integration in
  `nutrition-resolve.test.js`, and `meal-reasoning` benchmark cases.

### Shared Custom-Exercise Lifecycle Core — `exercise-custom.js` (`Live`, Phase 4.2.1H)

The lifecycle sibling of `exercise-core.js`: one pure, DOM-free, fetch-free,
DB-free layer owning the rules for **user-created custom exercises**
(`user_exercises`) — create, edit, archive, restore, permanent-delete. Browser
global `ExerciseCustom` + guarded `module.exports`; loaded on `workout.html`
AFTER `exercise-core.js` (reuses its `normalizeExerciseName`, so custom identity
and catalog identity never drift).

- **Customs live OUTSIDE the resolver.** They carry no taxonomy metadata and are
  never in the `createExerciseIndex` catalog, so every lifecycle decision runs
  through this metadata-free core. `workout_exercises.exercise_id` FKs to
  canonical `exercises.id` ONLY (nullable); a custom persists purely as an
  `exercise_name` **text snapshot** (`exercise_id = NULL`). Nothing
  (history/PRs/progression/templates) foreign-keys `user_exercises`, so editing/
  archiving/deleting a custom can never damage logged data. **History shows the
  snapshot name, not the live custom name — by design; editing never rewrites
  history.**
- **DB (Phase 4.2.1H):** `user_exercises` gained `normalized_name` (generated,
  mirrors `normalizeExerciseName`), `archived_at` (soft-delete; NULL = active),
  `updated_at`, and a partial unique index `(user_id, normalized_name) WHERE
  archived_at IS NULL` (active-only uniqueness; archived rows excluded so
  same-name restore/recreate works — the old plain `UNIQUE(user_id, lower(name))`
  was dropped for this reason). RLS unchanged: `user_exercises` ALL policy
  `auth.uid()=user_id` owner-scopes all four verbs; `exercises` stays SELECT-only
  (canonical read-only to clients).
- **Decision surface:** `buildLifecycleContext` → `classifyCreateIntent`
  (deterministic precedence invalid → **use-canonical** → **reuse-active** →
  **restore-archived** → **create**, so a canonical name never spawns a shadow
  custom, an active dup is reused, and an archived match is restored not
  duplicated), `classifyEditIntent` (blank/canonical-collision/active-collision/
  archived-collision rejections; noop vs rename; id preserved), and
  `canPermanentlyDelete(referenceCount)` (delete allowed only when unreferenced;
  otherwise archive-only). A foreign user's custom is invisible by construction
  (RLS), so matching one has no effect. Covered by `exercise-custom.test.js`.
- **UI:** a "My Exercises" section on `workout.html` (edit/archive/restore, and
  permanent-delete only for unreferenced archived customs) using the app's modal
  pattern — never native `confirm()`.

### Shared Exercise-Discovery Filter Core — `exercise-filters.js` (`Live`, Phase 4.2.1I)

The discovery sibling of `exercise-core.js` (identity/resolution) and
`exercise-custom.js` (lifecycle): one pure, DOM-free, fetch-free, DB-free layer
owning how the picker NARROWS exercises by training **split**, **movement
pattern**, and **equipment**, and how those filters COMPOSE with the shared
search/ranking. Browser global `ExerciseFilters` + guarded `module.exports`;
loaded on `workout.html` AFTER `exercise-core.js` (reuses its `normalizeEquipment`
+ `normalizeExerciseName`, so equipment/identity classification never drifts).

- **Filters CONSTRAIN eligibility; ranking is unchanged.** `runDiscovery` is the
  ONE composition the picker UI, Node tests, and benchmarks share: it runs
  `index.search()` (exercise-core ranking — exact > alias > normalized > variant,
  hard-modifier/unilateral/Smith guards intact) THEN filters the results to the
  eligible set (order preserved). A highly-ranked non-matching exercise can never
  bypass an active filter; no auto-selection (the user still taps a row).
- **Membership is DERIVED from catalog metadata, never scattered name checks.**
  All maps live in this module. **Split rules (final):** push/vertical-push →
  Push+Upper; horizontal/vertical-pull → Pull+Upper; squat/hinge/lunge →
  Legs+Lower; core/rotation → Core; carry/gait → Full Body; isolation → by
  primary-muscle region (chest/triceps/shoulders → Push+Upper; back/biceps/rear-
  delts → Pull+Upper; quads/hams/glutes/calves → Legs+Lower; abs → Core). Every
  one of the 141 canonicals gets ≥1 and ≤2 splits (verified in tests).
  **Movement filters (final):** Squat, Hinge, Horizontal/Vertical Push,
  Horizontal/Vertical Pull, Lunge, Carry, Isolation, Core (rotation folds into
  Core; `gait`/treadmill has no movement chip by design). **Equipment filters
  (final):** Barbell, Dumbbell, Cable, Machine, Bodyweight, Smith Machine,
  Kettlebell, Resistance Band (exercise-core's normalized vocab; Smith ≠ Machine).
  Within a category the selected keys OR; across categories they AND.
- **Customs stay outside metadata filters.** A user custom carries no taxonomy,
  so it is searchable by name when NO filter is active and invisible to any active
  metadata filter — never assigned a fabricated split/movement/equipment. This
  never weakens the Phase 4.2.1H lifecycle/ownership rules (the caller passes only
  the user's ACTIVE customs; archived/foreign customs are simply absent).
- **Shared equipment requirements (`exercise-requirements.js`, 4.3.9H phase 6, owner-approved 2026-12-17; corrected the same day).**
  The one requirement model. It keeps four attributes independent:
  1. **Resistance type** — the catalog classification; *Bodyweight* is one (a pull-up is bodyweight and needs a bar).
  2. **Physical requirements** — `physicalRequirement(id)` → `none` (the reviewed pool plus
     `NO_EQUIPMENT_OUTSIDE_POOL`: today only the unassisted Pistol Squat) · `items` (home-kit
     `REQUIREMENTS`, any-of lists of `program-variants.js` ITEMS) · `apparatus` (`APPARATUS`: six Bodyweight
     rows with no reviewed home option — Dips, Box Jump, Back Extension, Inverted Row, Ab Wheel Rollout,
     Single-Leg Hip Thrust — gym only) · `unknown` (everything else: barbell, cable, machine, Smith,
     customs, unknown ids → gym only). Optional assistance (a band for a chin-up) is a separate exercise
     row, never a requirement of the unassisted one.
  3. **Difficulty / ability** — the catalog `difficulty` and `program-variants.js` `ABILITY_REQUIREMENTS`; never encoded here.
  4. **Program eligibility** — the reviewed pool `EQUIPMENT_FREE_EXERCISE_IDS` (47, moved verbatim from
     `exercise-filters.js`, alias `EQUIPMENT_FREE_PROGRAM_POOL`). It feeds equipment-free Programs, the
     adaptive bodyweight setup and `canPerform` with no kit. Needing nothing never admits a row to it:
     the Pistol Squat is in the general **No equipment** chip and nowhere else.
  `REQUIREMENTS` moved verbatim from `program-variants.js` (which reads the same object) with one
  correction: Negative Chin-Up is `[['pull_up_bar','step']]`, because its instructions start from a box or
  stair. That only narrows eligibility, and the approved generated programming hash is unchanged. Tests
  pin the table minus that key to main's bytes. Requirement notes are **derived**:
  `noteFor(id, equipmentTag)` reads the gate, drops the item the tag already names, and returns null
  when the tag alone is one approved option. A note therefore never claims more than the rule checks
  (the old hand-written "bench or sturdy support" for Bench Dip was broader than the `flat_bench` rule).
  Load order is before `exercise-filters.js` and `program-variants.js` (`workout.html`, `profile.html`);
  if the module is missing, the pool and table are empty and everything fails closed. The picker's
  **No equipment** chip (`no_equipment`, last in Equipment) uses `needsNoEquipment(row)` (48 today). It is
  never true for customs or inactive rows and is OR'd with the other equipment chips. **Bodyweight** is
  unchanged (64). Tests: `exercise-requirements.test.js` audits all 187, the four-attribute
  independence, the picker, equipment-free Programs and search, Swap lists for the bodyweight and home
  setups, customs, and fail-closed loads.
- **Equipment-free Program sessions (`Live`, Phase 4.3.9B).** `isEquipmentFreeProgram(slug)`
  (Bodyweight Foundations only) and `isEquipmentFreeExercise(row)` are the ONE rule
  Swap and the manual picker share: an exercise qualifies only when it is in the
  reviewed pool (`EQUIPMENT_FREE_EXERCISE_IDS`: CP4d's 38, pinned to migration
  `20261003000515`'s `k_pool`, plus 4.3.9H's 3, pinned to the pending migration's
  `k_equipment_free`) AND the catalog classifies it Bodyweight —
  classification alone would admit Pull-Up, Dips, Box Jump etc. `runDiscovery({
  equipmentFree })` and `findSubstitutions(ref, catalog, { candidateFilter })`
  consume it; `workout.html` applies it only to picks for the LIVE workout
  (never a Routine draft or history review), enforces it again at the commit
  boundary, and hides customs and the "+ Add" row. If the module fails to load, an
  equipment-free session fails closed (offers nothing) while every other Program
  keeps the original fallback picker; the page's one-entry fallback Program map is
  pinned by test to `EQUIPMENT_FREE_PROGRAM_SLUGS`. Covered by
  `exercise-filters.test.js`, `exercise-substitution.test.js` and
  `equipment-free-picks.test.js`. Inside an equipment-free session `runDiscovery`
  always lists the whole pool: its row cap is raised to the pool size, so no part
  of the pool is hidden from the browse list (4.3.9H, pool of 41).
- **Filter state is session-scoped, never persisted** (no DB, per the phase
  scope): reset each time the picker opens, preserved while it stays open.
- **UI:** an inline collapsible filter panel beside the picker search (a "Filters"
  button with an active-count badge → chip groups + Reset all), plus a removable
  active-chip bar and a filters-aware empty state — using the app's design system,
  never native dialogs. Result rows wrap long names (no mobile overflow/clipping).
  Covered by `exercise-filters.test.js` and `discovery`-tagged
  `benchmarks/exercise-cases.jsonl` cases (collision assertions, not just presence).

### Bodyweight Exercise Progression v1 — `bodyweight-progression.js` (`Live` once merged, 2026-11-16)

Roadmap 5.1.2 bodyweight scope, required before 4.4 (owner decisions 2026-11-16). Pure: no DOM,
fetch, DB or clock. The workout screen, the Completion card and the AI Coach read the same answer.

- **`decide({ exerciseId, prescription, history, declinedAt })`** → `{ status, ceiling, streak, next }`.
  `status` ∈ `not_eligible` · `building` · `one_more` · `step_up` · `terminal`.
- **Ceiling = the prescription's `reps_high`.** No per-exercise ceiling exists. A session counts only
  when it was completed, every prescribed working set was logged, and every working set reached the
  ceiling; warm-ups never count. Two consecutive such sessions → `step_up` (with the next variation and
  its range) or `terminal`. A fixed prescription (`reps_low >= reps_high`) is `not_eligible`.
- **`PATHS`** (owner-approved, all equipment-free) and **`TERMINAL`** are the only data (4.3.9H adds
  Standing → Single-Leg Bodyweight Calf Raise, 10–15 reps; single-leg is terminal; a step is a variation,
  not a path step); an exercise on
  neither is `not_eligible`, so mobility, cardio and equipment work keep today's behaviour.
- **`applySteps(entries, steps)`** builds the session a client does from their accepted step-ups
  (latest state per `from` wins; chains follow approved paths only). It returns new objects and never
  mutates a Routine; replaced entries carry `stepped_from`.
- Identity is canonical `exercise_id` only. Covered by `bodyweight-progression.test.js`.
- **Wiring.** `workout.html` `startProgramSession` applies the client's accepted step-ups for that
  Program before creating the session's exercises, and a stepped slot's guidance reads "Stepped up from
  …". `workout-complete.html` applies the same steps to the prescription, asks `decide` for each
  exercise, and offers **Step up** / **Not yet** (or **Go back to …** on a stepped slot). Each choice
  is one INSERT into `public.user_exercise_progressions` (migration `20261116191336`): append-only,
  owner-scoped INSERT/SELECT, the latest row per (user, Program, from-exercise) wins.
- `progression.js`'s equipment-free "topped the range" note now says to hold the top; it never tells a
  client to grow past the ceiling.

### Shared Exercise-Logging Reliability Core — `exercise-log.js` (`Live`, Phase 4.2.1J)

The logging-reliability sibling of `exercise-core.js` (identity/resolution),
`exercise-custom.js` (lifecycle), and `exercise-filters.js` (discovery): one
pure, DOM-free, fetch-free, DB-free layer owning three reliability concerns for
the workout logger. Browser global `ExerciseLog` + guarded `module.exports`;
loaded on `workout.html` and `workout-history.html` AFTER `exercise-core.js`
(reuses its `normalizeExerciseName`, so logged identity never drifts).

- **ID-first logged identity.** `sameLoggedExercise(ref, row)` /
  `filterLoggedMatches` / `isComparableForProgression` decide which prior logged
  `workout_exercises` rows are the SAME exercise as the one being logged. A
  canonical exercise matches by stable `exercises.id` (so Smith-machine bench ≠
  barbell bench, pull-up ≠ assisted pull-up, seated ≠ lying leg curl, machine
  press ≠ free-weight bench — regardless of name similarity), plus legacy
  pre-4.2.1F NULL rows carrying its canonical name (a custom can never take a
  canonical name per 4.2.1H, so a name-equal NULL row with **no** custom id is a
  legacy canonical log — safe to fold). A custom/free-typed exercise matches by
  name and **never** inherits a canonical's history; two customs with different
  known ids stay distinct. `workout.html` `loadLoggedMatches(ex)` consumes this
  for `loadLastPerf`, `loadExerciseHistory`, and the live-PR baseline — the
  in-memory `ex` now carries `exercise_id` **and `customId`** (Phase 4.2.1K).
  Previous-performance/progression are therefore ID-first, not name-only.
- **Stable identity model + PR identity (`Live`, Phase 4.2.1K).** The two Phase-J
  gaps are closed. `workout_exercises` now persists `user_exercise_id` (a custom's
  stable `user_exercises.id`) alongside canonical `exercise_id` — mutually
  exclusive (DB CHECK), FK `ON DELETE SET NULL` so a custom's permanent delete or
  account deletion degrades a row to legacy rather than erasing history. A shared
  `identityType` / `identityKey` / `prIdentityColumns` / `prConflictTarget`
  classify a reference as `canonical` (exercise_id) > `custom` (user_exercise_id) >
  `legacy` (normalized name), and `personal_records` gained `exercise_id` +
  `user_exercise_id` with identity-aware uniqueness — `unique (user_id,
  exercise_id)` / `unique (user_id, user_exercise_id)` (NULLs distinct) + a partial
  `(user_id, exercise_name) WHERE both ids null` legacy guard — so a canonical and
  a same-name custom, two same-name customs, and rename/archive/restore/recreate
  all keep separate PRs, while a **recreated** same-name custom gets a NEW id.
  `detectAndRecordPRs` reads/writes by identity (canonical→`user_id,exercise_id`,
  custom→`user_id,user_exercise_id` upsert; legacy read-then-write by row id, never
  a new name-only row). Backfill was conservative and unambiguous only (81
  canonical + 99 custom of 189; the 8 canonical/custom name-collision rows + 1
  un-attributable stay legacy — never guessed). Same-user ownership of custom
  references is enforced server-side by BEFORE triggers on both tables (User A can
  never reference User B's custom). The `workout-complete.html` recap trend and
  `personal_records` are the only PR read/write surfaces; there is no global PR
  list. **Still name-only:** legacy pre-K `workout_exercises` custom rows keep
  matching by name (conservative fold) — never backfilled to avoid guessing.
- **Chronological previous-session selection.** `selectPreviousSessions(...)`
  excludes the current in-progress workout, incomplete (draft/abandoned)
  sessions, and future-dated rows, then orders deterministically (date desc →
  createdAt desc → id). DB queries order by `date, created_at` to match.
- **Set-value sanitization.** `sanitizeReps` / `sanitizeWeight` / `sanitizeSetField`
  guard the persistence boundary: blank stays blank, zero and decimals are
  preserved, but NaN/Infinity/negative/malformed never reach the DB. Consumed by
  `updateSet` and the history editor.
- **Duplicate-submit + completed-workout guards** (in `workout.html`, not this
  module): a per-action in-flight lock makes `selectExercise`/`addSet`/
  `removeExercise`/`finishWorkout` idempotent under rapid taps, and
  `finishWorkout` uses an optimistic `completed=false → true` transition so a
  second tab / re-tap never double-runs PR detection or progression.
- Covered by `exercise-log.test.js` and `logging-identity` / `logging-chrono`
  tagged `benchmarks/exercise-cases.jsonl` cases (real-catalog identity + literal
  custom refs), scored inline by `run-exercise.js`.

### Nutrition Evaluation Suite — `nutrition-evaluation/` (`Live`, Phase 4.2.9)

A broad, repeatable, **diagnostic** evaluation of the whole nutrition pipeline —
the report to run **before every nutrition release**. Full reference:
`nutrition-evaluation/README.md`; baseline summary: `nutrition-evaluation/BASELINE.md`.

- **Command:** `npm run eval:nutrition` (deterministic, offline; no network/DB/keys,
  no production writes, no test-account dependency). `--no-gate` / `--json` /
  `--update-baseline` / `--prod-changed`. Artifacts → `reports/nutrition-evaluation/`
  (git-ignored); durable record → `nutrition-evaluation/baseline.json`.
- **Measures production, never a re-implementation.** `engine.js` wires the exact
  pure seams (`food-core`/`food-ranking`/`food-memory`/`food-meal`/`food-portion`/
  `food-display`) the way the app does — `rankFoodCandidates` stays the sole
  ranking authority; the resolver still trusts `foods[0]`. Reuses
  `benchmarks/fixtures.js` pools verbatim (never edited) + `pools.js` extensions.
- **Ten categories** (parsing/retrieval/ranking/confidence/clarification/portion/
  meal/correction/display + a `regression` manifest pinning every 4.2.1–4.2.8 fix
  with `via`+`phase`). **Preferred vs acceptable** candidates are distinguished;
  **earliest-failure diagnostic staging** never cascades a retrieval miss into a
  ranking fault. Metrics: Top-1, acceptable-candidate, recall@1/3/5/10,
  clarification P/R, **false-confidence rate**, portion, meal case+item, parsing
  case+field, display. AI meal split/merge is out of scope (non-deterministic).
- **Guardrail (binding):** this suite is a **measurement instrument, not a target**.
  **Never change ranking/parsing/retrieval/confidence logic merely to make a case
  pass** — a lower honest baseline beats an artificially perfect one. Fixtures
  encode expected semantics; divergences are recorded (scored failure or
  `informational` triaged case) and deferred to a hardening phase. Release gate
  (default): fixture-validity + no-crash + no non-informational `regression`
  failure + no committed-metric regression >1.0 pct in its **direction** vs
  baseline. Newly-added non-regression failures are informational until reviewed.
  `baseline.json` is **never auto-overwritten** (`--update-baseline` only; never
  in CI). Covered by `nutrition-eval-{schema,scoring,report,gate}.test.js`.
- **Direction-aware gate (Phase 4.2.11):** `gate.js` declares each metric's
  direction — accuracy/recall/clarification/display/portion/meal/parsing are
  `higher_is_better` (drop = regression); **false-confidence is `lower_is_better`
  (rise = regression)**; an undeclared metric fails safe. Baseline **governance**
  (when `--update-baseline` is allowed, case add/remove, informational/known_fail,
  intentional decreases) and the **production-failure → `reg-*` case** playbook
  are authoritative in `nutrition-evaluation/README.md` — not restated here.
  Approved-milestone timeline: `nutrition-evaluation/HISTORY.md` (append-only,
  never written by CI).
- **Current baseline (Phase 4.2.10b, SHA `c837e587`):** 288 cases, 286 scored,
  overall **100%**, **false-confidence 0%** (0/31), clarification P/R 100%,
  portion/meal/parsing/display 100%, 2 informational. Benchmarks: food 116/116
  scored (5 live-tier skipped), exercise 188/188. The 4.2.9 figures (`47b9736` —
  99.6%, false-confidence 5%, the bare "coffee" case) are **superseded**.
- **A passing baseline proves correctness on the cases the corpus contains, not
  breadth of real-world coverage** — and `/api/ai-food-parse` free-text → items
  is **out of eval scope** entirely (non-deterministic model). Pre-launch breadth
  is certified separately and blockingly by roadmap **4.5.17**.

### Shared Personalization Core — `personalization-core.js` (`Live`, Phase 4.3.7 D/E/F)

The deterministic value layer: ONE answer to "what did Muscle Motivation build for
this person?". Pure — DOM-free, fetch-free, Supabase-free, clock-free,
randomness-free. Browser global `Personalization` + guarded `module.exports`; load
AFTER `program-catalog.js`. Consumed by `onboarding.html`, `app.html` (Home),
`workout.html` (Train).

- **Derived, not generated. No AI anywhere.** `derivePersonalizedStart(profile,
  {catalog, accessibleSlugs})` → `status · goal · nutrition · training · focus ·
  warnings · missing`. Every recommendation carries **stable reason codes**;
  ranking logic never composes a sentence — one static `REASON_COPY` table maps
  codes to words so every surface explains a decision identically.
- **It computes NO nutrition math.** BMR/TDEE/macro math lives in
  `calculator.html` (never modify), `onboarding.html` and `profile.html`'s recalc
  — and the latter two have already drifted. The engine **reads** the persisted
  `target_calories` / `protein_target` / `maintenance_calories` and reports them;
  deficit/surplus restates two stored numbers. Never add a fourth calculator.
- **Ranking is strictly lexicographic, not weighted:** goal rank → experience
  fit → equipment exact → training-day delta (nulls last) → equipment fit →
  `sort_order` → slug.
  Experience moved ahead of the day delta on 2026-11-17 (owner decision, 4.3.9-L):
  every catalog Program runs at 2–6 days, so level matters more than the
  advertised day count. **Equipment exact** (owner decision 2026-11-17, 4.3.9-L)
  is 1 when the Program's equipment value is built for exactly the user's
  `gym_access` answer (`EQUIPMENT_LEVEL`: Full Gym → `full_gym`, Home Setup →
  `home_basic`, Bodyweight → `bodyweight`), else 0. It is a preference only:
  eligibility is still the `EQUIPMENT_ACCESS` gate, and setup-spanning values
  ('Any Setup', 'Minimal Equipment') are never a match nor a penalty. So a Home
  Setup client gets a Home Setup Program over a Bodyweight one, and a Full Gym
  client a Full Gym Program. It emits no reason code. A
  goal mismatch therefore can never win on schedule alone *structurally*, not by
  weight tuning. Fits are tri-state (1 / 0 / −1) so unreadable metadata is
  neutral, never penalised. **`recomp` → muscle, then fat loss**, emitting
  `goal_partial_match` (owner-approved 2026-08-27; no Program declares `recomp`).
- **No false precision.** A reason code appears only when its input exists AND
  actually separated the field — every published Program is `Any Setup`, so
  equipment claims nothing today. `programs.difficulty` is free display text and
  is resolved by EXACT normalized lookup; unknown = no signal, never a mismatch.
  A NULL profile field is always "no signal".
- **Recommendation ≠ access ≠ enrolment.** Ranking never reads purchases or
  entitlement; `accessible` is stamped afterwards and is `null` when not
  evaluated. Nothing here writes, so no `user_programs` row can result from a
  recommendation. Home/Train pass no `accessibleSlugs` and fetch no purchases.
- **4.3.7F is a derived READ MODEL, not a store.** `buildPersonalContext` returns
  the normalized personal-facts shape Coach (4.4.3) will read. **No
  personalization table exists** — goal, targets and training days keep one
  source of truth, so a profile edit re-derives the plan and cannot go stale.
- DB: `profiles.training_experience` + `profiles.gym_access` (Phase 4.3.7A,
  migration `phase_437a_profile_training_context`) — nullable, CHECKed, no
  default, no backfill. Covered by `personalization-core.test.js` and
  `personalization-ui.test.js`.

### Funnel Instrumentation — `analytics-core.js` (`Live`, Phase 4.3.7G)

The **only** analytics in the product, and deliberately not a platform. It answers one
question — of everyone who starts onboarding, how many finish — and must not grow into
general product analytics. Browser global `MMAnalytics`; loaded by `index.html`,
`onboarding.html` and `auth.html` ONLY.

- **No user id, no profile data, by construction.** An event carries an enum name, an
  opaque ephemeral `funnel_id`, a coarse route bucket, ONE categorical `detail` and a
  schema version. `emit(event, detail)` takes no other parameter, so profile data cannot
  be passed even by accident.
- **`public.funnel_events` is append-only and WRITE-ONLY from any browser** — INSERT
  policy only for `anon`/`authenticated`, and **no SELECT/UPDATE/DELETE policy at all**
  (the `public.leads` pattern). Reads happen via the service role, never in-browser.
- **The `detail` allowlist is per-event and enforced TWICE**: `FUNNEL_EVENTS` in the
  client for correctness, and the policy's `WITH CHECK` as the boundary. **Adding an
  event means changing both** — they must agree or rows are silently rejected.
- **It can never break the product.** Nothing awaits `emit`, every path swallows its own
  failure, and `emit` returns a boolean rather than a promise a caller could await.
- **An already-onboarded user emits NOTHING** and has their funnel id cleared, so a
  returning customer cannot inflate acquisition metrics. Sign-in is never a signup; a
  resume is never a start.
- **Not exactly-once, and does not pretend to be.** Dedupe is per funnel id in
  `sessionStorage`; multiple tabs are separate funnels; no retries, so a dropped event
  undercounts. Google signup is attributed by elimination (OAuth navigates away before
  `auth.html` can observe it) and can over-attribute in one rare case.
- Retention intent 180 days, no purge machinery. Covered by `analytics-core.test.js` and
  `funnel-wiring.test.js`.

Email confirmation binds a pending onboarding draft to the submitted email in the originating
tab's existing draft envelope. The auth listener checks the signed-in email and the current
session's user ID. Onboarding checks the binding again before it restores or claims answers.
The binding expires with the draft and stays out of funnel events.

### Shared Program page — `program-page.js` + `program.html` (Phase 4.3.9-L, 2026-11-17)

- **One page for the six catalog Programs** (`home_strength`, `home_fat_loss`,
  `bodyweight_fat_loss`, `advanced_muscle`, `advanced_fat_loss`, `advanced_home_strength`),
  addressed as `program.html?slug=<slug>`. Bodyweight Foundations and the three original
  Programs keep their own pages.
- **Never exposes an unavailable Program.** In order: the slug must be one of the six
  (`ProgramPage.isCatalogProgram`); the Program must be in the published catalog and
  `status = 'published'`; its `page_path` must equal `ProgramPage.pagePathFor(slug)`. Any
  miss is the neutral unavailable state before any access check or Routine read. Then the
  Bodyweight page's layers apply unchanged: `requireAuth`, `resolveProgramAccess`, RLS, and
  no Program content in static markup. The page never writes or enrols; Start uses
  `mode=optional`.
- **`resolveWeek(expected, rows)`** — like the Bodyweight resolver, but the schedule may
  repeat a session. Every expected key needs exactly one well-formed linked Routine, or the
  whole week fails closed (`missing` / `duplicate` / `invalid_loaded`). Extras never render.
  Rows carry a 1-based `position`; selection and preselection use it, so a repeated session
  is selected by its own copy.
- **`weekPlan(slug, days, keys)`** — static "How to plan your week" copy (decision 1g):
  approved suggested weekdays, `fixed` when the list is one week long, otherwise `rotate`.
  Guidance only; no session is ever pinned to a day. **`restNote(slug, key)`** — Advanced
  Fat Loss Full Body only. **`equipmentNote(slug)`** — the approved equipment copy (decision
  1h: copy only, never a check).
- `workout.html`'s `PROGRAM_GUIDANCE_SLUGS` includes the six, so their Routine notes show in
  a workout once published. Covered by `program-page.test.js` and
  `program-shared-page.test.js`.

### "Ready for weights?" card — `ready-for-weights.js` (Phase 4.3.9-L, 2026-11-17)

Pure; browser global `ReadyForWeights`, guarded `module.exports` in Node. Decides whether the
Completion page (`workout-complete.html`) shows the card and what it offers; the page only renders.

- **Where / when:** only for a workout whose `program_slug` is `bodyweight_foundations` or
  `bodyweight_fat_loss`, and only when at least one exercise's `BodyweightProgression.decide` status is
  `terminal`. One card per workout; it names each end-of-path exercise once, in workout order.
- **Main action:** always "Update my equipment" → `profile.html?edit=equipment`, an equipment-only sheet
  that writes `profiles.gym_access` and nothing else (no target recalculation, no Program change). After
  saving, the sheet shows the normal ranking's pick for the updated profile (`equipmentMatch`), linking
  only a Program that has a page. It never enrols.
- **Direct link** ("See Home Strength" from Foundations, "See Home Fat Loss" from Bodyweight Fat Loss):
  offered only when the target is in the **published** catalog, its `page_path` equals
  `ProgramPage.pagePathFor(slug)`, and `Personalization.derivePersonalizedStart` run on
  `rankingProfile(profile)` (a copy with `gym_access = 'home_basic'`) picks that same Program. Any doubt or
  failure drops the link; the main action always stands. No ranking logic lives here.
- **Never:** writes from the Completion page, enrols, changes a Program or equipment answer, starts a
  purchase, or swaps an exercise.
- **Ranking dependency:** the direct link relies on the equipment-exact tier (#117, owner decision
  2026-11-17): for a home-setup client a Home Setup Program beats a Bodyweight one after goal and
  experience, whatever the catalog order. Pinned in `ready-for-weights.test.js`.
- Tests: `ready-for-weights.test.js` (rules, gates with mutation checks, sandboxed render of the real
  `renderWeightsCard`, Profile write scope).

### Workout length — `workout-duration.js` (`Live` behind stored plans, Phase 4.3.9G, 2026-11-26)

- Pure (no DOM, fetch, DB or clock). Browser global `WorkoutDuration`; Node via guarded `module.exports`.
- `estimate(exercises, lengthMin)` → seconds: warm-up (by length) + per exercise `sets × work + (sets−1) ×
  rest_sec + changeover`; a `tracking: 'time'` set lasts its `reps_high` seconds. Constants live in `MODEL`.
- `build(exercises, plan, lengthMin)` → `{ exercises, estimateMin, changes, fits, onTarget }`. Over target:
  apply `plan.trim` in order; under target: apply `plan.add` in order. Plans are per Program session.
- **Invariants:** essentials never removed or below their `minSets`; a kept exercise changes only `sets`
  (identity, rep range, rest, notes untouched); added work comes only from the plan; inputs never mutated;
  essentials that cannot fit return `fits: false` rather than being cut.
- Plan options: a step's `fromLength` (skipped below that length — the optional walk starts at 60);
  `overToleranceSec` (default 120; 0 = never longer than the chosen length); `fillToTarget` (keep adding
  steps that still fit instead of stopping within the 8-minute under-band). An added single flexible
  timed block is `optional: true`; results report `liftingMin` and `optionalMin` apart, and it is always
  listed last. Plans put the optional walk as their LAST add step with `fromLength`, so it is considered
  only after the planned lifting; it is added only if its minimum (`reps_low`, e.g. 8 min) plus the
  changeover still fits, shortens down to that minimum, and never exceeds `reps_high` (e.g. 15 min).
  A session with more room than that shows its honest, shorter estimate.
- `lengthForSession(usual, today)` — today's choice applies to one session; default 60.
- `evaluateWeek(sessions, lengthMin)` — per-session results plus gaps (`essentials_do_not_fit`,
  `dropped_for_week`).
- `opts.strict` (how the app builds every Program workout): never over the chosen length, and always the detailed timing model.
  `opts.catalog(id)` gives it catalog rows, so work a plan adds is timed like the workout's own.
- **One timing model.** `withCatalog(row, catalogRow)` attaches what the timer needs (timed, one-sided, alternating) and
  `bothSides(row)` decides whether a set is done on both sides: the prescription's words first, then the catalog's flag. The sheet,
  Train, Start and the tests all use these. The timer itself knows that Dead Bug is done on both sides, so the Home/Gym workouts,
  which are timed from their own rows, count it too (their corrected plans: `docs/pre-workout-sheet/home-gym-readiness.md`).
  Accessories lose sets first (never below 2), then main lifts down to their floor, then one set below it.
  If that is not enough the result is `fits: false`.
- `plan.versions` writes a length out: which exercises, in order, and how many sets (pending `training_2_gym_length_versions.sql`).
  Read only with `opts.strict`; the never-over rule still applies to it, and an app that does not know it ignores it.
- `plan.perSide` lists ids done one side at a time (detailed model). `sideWord(notes)` reads the same fact from a
  prescription's words.
- **Consumers.** `workout.html` reads `program_routines.length_plan` in `loadProgramSession`. `todaysSession`
  applies Bodyweight step-ups first and then the length, and is the one builder behind both the pre-workout
  sheet and `startProgramSession`, which stores `wkt_len_<workout id>` so `applyTemplateRanges` rebuilds
  the same version on resume. The usual length is `profiles.workout_minutes` (NULL → 60), written only by
  onboarding and Profile's length sheet; a Train choice is never written to the profile.
- Pilot data: `benchmarks/muscle-gain-duration-fixtures.js` (live snapshot + approved plans). Review pack:
  `docs/workout-length-pilot.md`. Tests: `workout-duration.test.js`.

- **Equipment line (2026-12-30).** `gearFor(rows)` names what a workout uses (tag, home-kit items, apparatus and `GYM_GEAR`: bench, squat
  rack, trap bar) for the pre-workout sheet. Description only: `GYM_GEAR` ids stay `unknown` in `physicalRequirement`, so nothing becomes available by it.

### Pre-workout sheet — `session-setup.js`, `session-setup.css` (Training Experience 2.0, QA-01)

- Home and the Program pages open it in place, for every Program Start; links open it on `workout.html`. Train's next-up card has the length buttons inline and starts
  directly; it opens the sheet only when a place or equipment is still to choose. Record: `docs/pre-workout-sheet/README.md`.
- Pure layer (Node-tested): `lengthOptions`, `defaultLength`, `summarize`, `compare`, `signature` and the markup.
  DOM layer on `MMSheet`: `open(cfg)`. Choices are buttons, never form fields, so MMDirty never sees unsaved work.
- **Invariants.** It writes nothing, reads no network, storage or clock, and builds no prescription: the page gives
  it `resolve(length, setup, equipment)`. A length is offered only if the built workout fits and differs from a
  shorter one. Only `onStart` leads to a write. Today's choices never reach the profile.
- **One builder, shared.** `session-source.js` holds what every surface reads with: access (`authorizeProgramSession`), the Routine
  read (`loadProgramSession`), step-ups, `todaysSession` and `programSessionSettings` (the sheet's lengths, `resolve`, notes and
  equipment line). Reads only, plain browser globals. `workout.html` and `session-open.js` both use it.
- **In place.** `session-open.js` (Home, Program pages) takes over a plain tap on a `workout.html?program=&session=` link, loads the
  sheet's files on demand, checks access and for an open workout, and opens the sheet there. Anything unsure, a modified click, or no
  script: the link works as a link. It never writes. Start stores the confirmed choice under a one-time code (`start-handoff.js`:
  same person, workout and mode, two minutes, removed before use) and `openProgramLink` runs the normal guarded Start with it.
- **History.** A sheet with an `address` gets one history entry (`history.state.mmPreview`), so Back closes it and Forward or reload
  shows it again. Every other way of closing takes the entry away. Start replaces it.
- **`page-state.js`** (Train, Program pages) keeps the scroll position and picked session of one visit, keyed in `history.state.mmKey`,
  in `sessionStorage`. Train's tab is in the address (`chooseTrainPane`, replaceState only). `a[data-back]` goes back when the page it
  names is where the person came from.
- **Page side.** `sessionSetup()` is the one source of lengths, preview (`resolve`) and Start (`onStart`) on Train, for both the sheet
  and the card, which hold no builder or Start of their own. `startConfirmed` is the one Start behind every confirmed preview. `prepareSessionSetup` checks for an open workout and for access before
  opening the sheet, and fails closed. `startProgramSession` checks both again for every Start, from either place.
  An open workout is shown directly. `todayChoice` carries the confirmed choice into `startProgramSession`, which
  refuses to save if the rebuilt workout's `signature` differs from the one shown.
- **Interrupted Start (direct path).** `wkt_rx_<workout id>` (or `wkt_rx_new` until there is an id) keeps the
  confirmed prescription until everything is saved. `finishInterruptedStart` completes one on the next Start or
  open, never once a set is completed. Every row carries an id chosen by the page before it is sent (`ownRow`), so a repeated or
  late save meets the same row (23505). `removeUntouchedStart` is the only code that removes a half-saved workout: it reads the
  revision, then checks every saved row is still this Start's, then discards through `workout_session` (#243). Without that function
  nothing is deleted and the first workout is finished instead. `gaveWay` settles two phones starting at once the same way.
  `p6_3` replaces all of this with one transaction, for the Starts that use it.
- Tests: `session-setup.test.js`, `preview-navigation.test.js`, the `sheet:` tests in `rep-range-flow.test.js`, `today-setup.test.js`.

### Open-workout bar — `workout-bar.js`, `workout-bar.css`

- Shows the workout in progress (name, time, Resume) while the person looks around: on Train through `browseTrain()`, on the Program pages and
  Workout History through `watch(client)`. Reads only. Record: `docs/active-workout-browsing.md`.
- Browsing on Train hides `#activeView` in the same document, so in-memory sets and timers are untouched, and names the tab in the address
  (`?pane=`). An address that names a tab browses; every other way to Train opens the workout.
- **Browse Train** (`openTrainBrowsing()`) first empties #243's queue of unsent sets, and stays on the workout when it cannot. Requires #243 in `main` first.
- **Every new Start on Train must call `keepOpenWorkout()` first.** Tests: `workout-bar.test.js`.

### Adaptive goal Programs engine — `program-variants.js` (Train, 4.3.9H phase 6, activation off)

- Pure (no DOM, fetch, DB or clock). Browser global `ProgramVariants`; Node via guarded `module.exports`.
  Reads two shared modules: the equipment-free allowlist from `exercise-filters.js` and `estimate` /
  `OVER_TOLERANCE_SEC` from `workout-duration.js`. Design: `docs/adaptive-programs-plan.md`.
- **Equipment as ownership.** `normalizeInventory(items)` → `{ fullGym, items }` (unknown items ignored,
  `adjustable_bench` implies `flat_bench`, `'full_gym'` means everything). `REFERENCE_KIT` (dumbbells
  required; adjustable bench, bands + door anchor and sliders in the kit; pull-up bar and step extra),
  `TEST_CONFIGURATIONS` A–D, `hasHomeMinimum`.
- **Requirements.** `REQUIREMENTS`: reviewed `exercise_id → any-of [all-of [items]]`. `canPerform(id,
  inventory)` is true for a full gym, for allowlisted equipment-free exercises, or when one alternative is
  owned; **anything else is false (fail closed)**. `sturdy_chair` exists only as Band Leg Extension's
  alternative to `flat_bench`, so a chair never stands in for a bench elsewhere. `OPTIONAL_VARIATIONS`
  (`exercise_id → { item, note }`): when the person owns the item and the setup is not `'gym'`,
  `adaptForEquipment` adds `variation_note` (the step for the four calf raises); it never changes the
  exercise. `HOUSEHOLD_ALTERNATIVES` records safe stand-ins per item as data only. `allowedInSetup(id, setup, inventory)`: `'bodyweight'`
  accepts only the allowlist whatever the person owns; `'gym'` accepts everything.
  `equipmentCandidateFilter(setup, inventory)` wraps it as a row predicate (fails closed without a row or id): the ONE
  equipment gate for Swap's `candidateFilter` and the picker's `runDiscovery({ candidateFilter })` (phase 6; not wired to a page yet).
- **Session equipment context (`session-equipment.js`, phase 6 DRAFT, activation off).** `resolveContext({ enabled,
  adaptive, equipmentFreeProgram, entitled, setup, profile })` returns ONE frozen context (`off` · `gym` ·
  `equipment_free` · `bodyweight` · `home` · `blocked`, with `restricted`, `reason`, `message`) that Swap
  (`candidateFilter`), the picker (`discoveryOptions`), Favorites/Recent (`filterShortcuts`), the fallback list
  (`filterRows`) and the final Add/Swap commit (`checkSelection`) all take, so none re-derives equipment. Rules:
  an equipment-free Program is decided exactly as before whatever the flag says; otherwise nothing applies unless
  `enabled === true` AND the session is `adaptive`; then `entitled` must be exactly `true` and an optional today-only
  `setup` override must be `gym | home | bodyweight` (validated before `ProgramVariants`), else the context is
  `blocked` and denies everything. `profile.equipment` NULL/undefined = never answered → derive from `gym_access`
  (`full_gym` → gym, `bodyweight` → bodyweight, `home_basic` has no inventory → `blocked: equipment_not_set`);
  `[]` is an answer ("I own nothing") → equipment-free setup, never the same as NULL; the home setup applies only
  with the required kit (`hasHomeMinimum`); corrupt values block. Customs, unknown ids and unresolved typed names
  are never proven in a restricted session. `workout.html` routes its five enforcement sites (Swap ranking, picker
  rows, shortcuts, the fallback list, `selectExercise`/`applySwap`) through `sessionGate()` and ships
  `ADAPTIVE_EQUIPMENT_GATE = false`; `workoutEquipmentFree()` keeps its meaning ("an equipment-free Program") for
  load tracking. Tests: `session-equipment.test.js`, `equipment-free-picks.test.js`.
- **Profile equipment checklist and session loader (`equipment-checklist.js`, `session-loader.js`, phase 6 DRAFT, activation off).**
  `EquipmentChecklist` is the pure model behind the Profile card: `fromProfile` keeps NULL (unanswered) distinct from `[]` (owns nothing),
  `toggle` / `setFullGym` / `setNothing` return new immutable states in canonical `ITEMS` order, `full_gym` excludes everything else,
  `isDirty` gates the write (`profile.html` adds `equipment` to the existing update only when `PROFILE_EQUIPMENT_CHECKLIST` is on and the
  list changed; the column itself arrives with p5_2). `SessionLoader.loadSession` decides baseline / variant / blocked for one session
  from the flag, entitlement, the person's inventory and the variant rows (`null` rows = load failure = blocked); `resolveToday` keeps a
  started workout's stored setup. After Program authorization, `session-variants.js` reads a single published
  platform home Routine scoped to the parent. Train preview and Start call `SessionLoader.preparePilot` with
  the signed-in profile and the beginner's **qualifying** Program sessions (`ramp-exposure.js`, below). The engine
  selects the authored experience and frequency/length plan before adaptation. An unavailable home session blocks a
  home launch. `fit` reports what was built, from the same selection `adaptSession` uses
  (`PV.selectAuthored`): `'personalized'` when the session is in the person's weekly plan (`getScheduleForDays`)
  or the build used an authored experience plan (for their experience, and their training days where bound) or a
  session plan (their training days and length); `fitBasis` lists which. Otherwise `'standard'`: the Routine's base
  plan, adjusted for equipment, ability and length through the same safety and entitlement checks, and the page
  says "Standard session". A test over the applied p5_4 rows proves every standard build is identical to a build
  without authored data. A valid build that runs over the length or leaves a slot unfilled is blocked as `no_fit`;
  `preparePilot` names only the lengths that pass the same checks. Gym is offered only when the profile confirms a
  gym (`gymConfirmed`, the one equipment rule) and the page's gym length build fits (`gymFits`). Unknown means
  not offered, which is always the case for a home profile today. Nothing is written.
  Start rechecks access and stores the home Routine in `workouts.template_id`. Gym inserts stay unchanged.
  Resume uses the saved exercise targets even with the flag off. A fresh access check gates home Add and Swap.
  The URL carries the selected setup for one launch. The local cache cannot override the saved Routine.
  See `rep-range-flow.test.js`, `session-loader.test.js`, `today-setup.test.js` and `profile-equipment.test.js`.
- **Beginner ramp exposure (`ramp-exposure.js`, owner-approved 2026-12-17; corrected the same day).**
  `completedInProgram` is the number of distinct local days with a qualifying session. A session qualifies when:
  - it is the same Program with a Program session key (scheduled, optional, gym or home alike);
  - it is saved as completed;
  - it carries its **original prescription**: `workouts.prescription`, written in the Start INSERT itself from the
    final list (`snapshotOf`, flag-gated) and never by a swap, removal, addition or resume. With p6_1 the database
    enforces it: the shape check accepts exactly what `validSnapshot` reads, and a trigger rejects any later change,
    including giving a legacy workout a snapshot. `snapshotOf` returns null if any entry cannot be recorded
    (dropping one would make the session easier to qualify). **Trust model:** immutable but client-authored. It
    proves what the person's app recorded at Start, not a server-computed prescription; it only shortens that
    person's own ramp, which they can already leave by setting their experience. A server-authored snapshot would
    need the session built server-side (not planned). Duplicate Starts are two rows; a day counts once;
  - ≥ ⅔ of the snapshot's sets are done (ticked, reps > 0, not a warm-up, each item capped at its own sets);
  - every compound pattern in the snapshot (squat, hinge, lunge, horizontal/vertical push/pull) has at least half
    its sets done (minimum 1).

  Each item takes at most one performed row: the same exercise first, then a direct or close replacement by
  `classifySuitability`. Only rows saved with `target_sets` are candidates, so a hand-added exercise never stands
  in, and an unrelated swap or a removal leaves its item at 0. The saved rows alone cannot prove the original:
  a swap rewrites the row and keeps `target_sets`, and a removal deletes the row. So a workout with no valid
  snapshot never counts. That covers all history and everything until the proposed column exists
  (`supabase/pending/phase_439h_p6_1_workouts_prescription.sql`, **not applied**; until then the read reports 0
  and the beginner keeps the ramp).

  Days are real calendar dates only (month 01–12, day within the month, leap years). They are compared as the
  saved local string, so neither the time zone nor DST can split or merge a day. Duplicate ids are reconciled
  regardless of order: a non-qualifying copy never hides a qualifying one, and qualifying copies that disagree
  on the day count nothing (a conflict). Rows without an id are never counted. Missing a week never resets the
  count, and the `rampWeeks × trainingDays` threshold is unchanged. A read failure is `null` and blocks the home
  plan. Tests: `ramp-exposure.test.js`, `rep-range-flow.test.js`.
- **Atomic Start (`workout-start.js`, p6_3 pending; owner round 4 and corrections, 2026-12-17).** The direct Start
  writes the workout, then each exercise, then each set, as separate requests, so an interruption could leave a
  workout with part of its list, which Resume then treated as the session, and a lost response made a retry start a
  second workout. On the flag-on prescribed path (`prescribedStartRequired`: `ADAPTIVE_EQUIPMENT_GATE` and
  `muscle_gain`) the page builds the full list first (identity, saved targets, recommended weights and set counts
  exactly as the direct inserts do), builds the snapshot from the identities actually saved, and sends it once to
  `public.start_workout`, which writes all of it in one transaction or nothing. That is the **only** way to start
  there: without the module, a key source, a snapshot, a valid request or the deployed RPC it **fails closed** (a
  toast, nothing written, never the old multi-request inserts). Flags off, the RPC is never called and the direct
  Start is unchanged. `workout-start.js` is pure: `pending` / `remember` / `forget` keep ONE durable retry record per
  signed-in account in `localStorage` (`wkt_startpending_<uid>`: key + the exact request; same Program, session and
  local date; 24-hour lapse; another account never reads it), so a retry after a lost answer, reload or closed app
  resends the same bytes; `buildPayload` enforces the server's rules (bounds, integers, lower-case uuids, snapshot ↔
  exercise ↔ target consistency) and returns null rather than a request the database would refuse; `classify` reads
  the answer (`created`, `existing`, `key_conflict` = this key made a different request, nothing written,
  `active_exists`, `unavailable` = not deployed, `transient` = may have committed, retry with the same key and
  request, `refused`); `attachIds` maps saved ids back only when the answer matches the request exactly. The record
  is written BEFORE the request and must read back: storage disabled, full or silently dropped → nothing is sent (a
  toast). A record whose workout was finished since (this or another device, perhaps after a lost answer) is never
  reopened and never replaced automatically: a new workout needs an explicit "start it again" confirm, and declined,
  the record is kept so every later retry answers for that same workout. **Set-count invariant:** `target_sets` =
  the snapshot item's `sets` = the original prescribed target; the set rows are the validated resolved plan (a
  recommendation may add or drop sets), bounded 1–20 on their own. A `created` answer clears the record only once that workout is adopted on screen (a failed read-back and recovery keep it). `existing` is forgotten only once that same workout is back on
  screen; `key_conflict` and `active_exists` resume what the database holds. Cross-device and old-client races are
  serialized by the per-user lock that both the RPC and the insert trigger take; a direct unfinished insert beside
  an atomic unfinished workout is refused. Trust model: server-enforced atomicity, client-authored content (as
  p6_1); `start_key` is identity, never authorization or entitlement, and the guard flag is evidence against API
  writes only, not proof against a role that can run SQL directly. Tests: `workout-start.test.js`,
  `rep-range-flow.test.js` (FakeDB emulates the RPC's validation, digest and faults at every table and lost
  responses), `program-access.test.js`, `benchmarks/test-p6_3-start.sh` (real PostgreSQL, 127 checks).
- **Experience.** `applyExperience(exercises, { experience, completedInProgram, trainingDays, plan })`:
  beginner option swap (keeps `sets`), starting-volume ramp for the first `2 × trainingDays` workouts
  (essentials to their floor, resolved exactly as `WorkoutDuration.build` does: by id or name, default 3;
  others −1, never below 2), and an `effort_note`. **Never reads equipment
  or setup.** Where it runs is `PILOT_POLICY.experienceRulesSetups` (`['home']`), checked by
  `experienceRulesApply`.
- **Restructuring.** `adaptForEquipment(exercises, { inventory, slots, setup })`: per written slot, the
  first allowed option (keeps built `sets`, any `effort_note` and the optional-cardio `optional` flag), else
  the fallback: `option`, `move_sets` (onto a kept
  exercise, +2 sets max per target, follows a target that was itself swapped; when the target is not in
  the session, its authored `else` alternative, otherwise a drop with its `reason`) or `drop` with its
  written reason. **A session never lists an exercise twice:** an option already in the session is
  skipped, and when the only usable choice is one the session has, the slot's sets move onto it (capped
  like any move). An exercise with no slot is removed and listed in `unresolved`. Slots are keyed by the
  exercise as written; a beginner option carries internal `slot_id` and `slot_written` so its slot still
  resolves and, when the beginner option needs equipment the person lacks, the exercise as written is
  tried first (at the beginner's sets and effort). `adapt` strips both from what it returns.
  `adapt(built, ctx)` runs experience (when the policy covers the setup), then equipment, then
  re-estimates with the plan's own overrun tolerance (as `build` resolves it). Sets the engine moved use
  spare time only: on a non-gym session that runs long they give way first, newest first, each listed
  as `length_moved_sets`. Programmed work is never trimmed: a session that still doesn't fit is flagged
  `fits: false`. Moved sets never take an exercise past `EXERCISE_SETS_MAX` (5); past it the slot uses
  its `else` alternative or is skipped (`set limit reached`). `ctx.taken` lists ids already in the
  session so an option never duplicates them. A beginner option marked `written_needs_ability` never
  falls back to the written exercise (a full chin-up); the slot's options and fallback decide.
- **`adaptSession(routine, plan, ctx)`** (Phase 4 revision 2; the home path): optional separately
  authored `experiencePlans[experience] = { routine, plan }` in the length-plan JSON selects a complete
  workout before the frequency/length plan, equipment, ability and ramp rules. This is a whole-session
  programming choice, not an exercise substitution: it does not relax shared suitability. It applies
  only where the existing experience policy applies, never to gym sessions; missing or unknown
  experience and older plans use the original routine and plan. The selected plan has its own
  essentials and trim/add rules. It must round-trip through storage and be tested with Phase 6 inputs
  before activation. An authored variant can specify `trainingDays` to apply only at one frequency;
  this is a bounded selector for an authored plan, not a generated session. The Muscle Gain beginner plan defaults
  to a load-scalable Romanian deadlift rather than assuming ability for a Slider Leg Curl; it keeps
  existing hinges once, and does not promise direct knee-flexion work. Slider ownership alone is not
  demonstrated ability; trainer review of an individual's ability remains necessary. The three-day alternate omits Full B's nonessential hinge to avoid
  prescribing it in all three full-body workouts, though scheduling does not guarantee recovery.
  Then: beginner options →
  equipment over the full Routine and every length-plan addition (an addition that can't be done, or
  would repeat an exercise, is skipped as `length_add_unavailable`) → moved sets give way first if the
  Routine is over the length → `WorkoutDuration.build` with the plan's refs mapped to their stand-ins
  (same trim/add rules, essentials and floors as the gym; changes listed as `length_*`) → the beginner
  ramp. `ctx.setup === 'gym'` is exactly `adapt(build(...))`, so the gym baseline is untouched.
  Returns `standsFor` (written id → today's stand-in) so callers can check what the length plan kept
  for each essential.
- **Short-week plans (owner-approved 2026-12-07 at #182 `7350b1b`; applied in p5_4 `20261210212809`):** `sessionPlans` in the saved length plan optionally
  contains `{ trainingDays, lengthMin, plan }` overrides. `sessionPlan` selects an exact matching
  frequency and length before experience, equipment mapping, trimming and ramp; an applicable length
  without a valid frequency fails closed, while other unmatched contexts use the base plan. An override
  may specify `routineAdd` rows, which enter the same equipment and ability resolution as written rows;
  gym sessions do not select these home overrides. Selected two- through six-day 30-minute sessions
  and affected 45/60-minute sessions use these overrides for weekly coverage. Thus frequency must be
  supplied for any applicable length, not only 30 minutes. Phase 6 must pass the actual frequency and
  length, validate missing/stale frequency and mixed-length weeks, and test persisted payloads before
  this contract is activated. Canonical generator output: `JSON.stringify(generate())` sha256 `6fa52db0…534f`
  (`benchmarks/muscle-gain-home.js`); the builder reproduces the applied p5_4 byte for byte (`1b5bfc13…5b35`).
  The older draft `816941a1…2280` is **not** the approved baseline, and `phase5-storage.test.js` fails on it.
  The builder writes applied migrations into `supabase/migrations/` and refuses to overwrite one with
  different bytes (reconciled 2026-12-17).
- **Abilities (catalog release 2).** `ABILITY_REQUIREMENTS` (exercise id → `{ ability, note }`): such an
  exercise is chosen only when `ctx.abilities` includes the ability (Negative Chin-Up: `chin_up_top`, hold
  the top about 5 s with a safe box or stair). Equipment is still checked; nothing records abilities yet.
  **Every experience level (2026-12-06):** Chin-Up (`chin_up`), Pull-Up (`pull_up`), Dips (`dip`), Hanging
  Knee Raise (`hang_knee_raise`), Hanging Leg Raise (`hang_leg_raise`) and Pistol Squat (`pistol_squat`)
  are gated too, for every level: an unknown ability is never a demonstrated one, so the slot's options or
  fallback are used. The gate applies to every adapted setup except `gym` (trainer-written gym Routines are
  not adapted by ability; their review is separate).
  **Loading (owner round 3, 2026-12-17).** `session-loader.js` passes `abilities: abilitiesOf(profile)` to the
  home build. The only source is an explicit, versioned record the person states,
  `profiles.movement_abilities = {v:1, items:[{code, can}]}` (pending proposal p6_2, not applied; no page reads
  or writes it, and it reaches the loader only through the flag-gated `sessionProfile`). Codes are
  `ABILITY_CODES` (derived from `ABILITY_REQUIREMENTS`); unknown codes, malformed items, a malformed record and
  a code stated both ways all grant nothing; nothing is inferred from equipment, experience or eligibility.
  `ability-loading.test.js` runs every applied p5_4 row × 2–6 days × beginner/intermediate × 30–90 min × five
  kits × no/all/each ability (20,640 builds): every gated pick has its ability and its equipment, length is
  never exceeded, and primary coverage changes only where the written session wins back — a fallback stand-in
  pattern the written session lacks (full_b: the written Chin-Up returns, the row its `move_sets` fallback
  supplied goes) or a pattern the authored `lengthPlan.trim` cuts before the restored gated exercise (upper_a at
  30 min: Shoulder Press before Chin-Up).
  `ITEMS` gains `loop_band` (a pull-up assistance band; ordinary bands never stand in for it).
- **Weekly evaluation.** `evaluateWeek(sessions, catalog)` → per group (`GROUPS`) `direct`, `indirect`
  (raw secondary-muscle sets) and `effective` (`direct + 0.5 × indirect`, the only place the weight
  applies), movement-pattern sets, difficulty mix, and recovery (`maxSessionDirect`, `backToBack` hard
  sessions, ≥ 6 direct sets, week treated as repeating). Cardio (`gait`) and `mobility` never count.
  `reviewTriggers(variant, gym)` → volume below 80%, a lost pattern, worse recovery: **review prompts,
  never failures, never added volume**. `hardChecks(week)` → `split`, `duration` (fail closed: a session
  without `fits: true` fails), `equipment`, `equipment_free` failures. `adapt` takes the target length from
  `ctx.lengthMin` or the build result's own `lengthMin`.
- **Slot suitability (roadmap §10.16).** `reviewSlots(slots, catalog)` classifies every option,
  `option` fallback and `move_sets` `else` alternative against the exercise its slot replaces with `exercise-core.js`'s `classifySuitability`
  — the same rule Swap uses: direct/close → `swaps`, related → `restructures` (a different movement the
  author accepts explicitly, e.g. Pull-Up → Dumbbell Row without a bar), not a replacement or an unknown id
  → `errors`. Authored home variants (phase 4) must return no errors.
- **Invariants:** inputs never mutated; gym sessions pass through `adapt` unchanged (locked against the
  baseline for all 20 cells); the equipment-free allowlist is the only source of "needs nothing".
- Data: `benchmarks/program-variants-catalog.js` (catalog snapshot 2026-12-03). Baseline lock:
  `benchmarks/muscle-gain-baseline.js` + `.json`, test `muscle-gain-baseline.test.js`. Tests:
  `program-variants.test.js`.
- **Review triggers** also skip a "bigger hard session" when the variant's session has fewer than 6
  direct sets for the muscle (`HARD_SESSION_SETS`).
- **Duration estimate:** `WorkoutDuration.estimate(rows, len, model)` and `build` (via
  `plan.durationModel`) accept `'detailed'`: per rep set `setSetupSec + secPerRep × range midpoint`
  (8–12 → 45 s, equal to MODEL), `per_side` rows timed per side plus a switch, `setup_sec` once per
  exercise, and `sec_per_rep` for tempo exercises (it replaces `secPerRep`). Every caller without it
  gets MODEL exactly (live gym unchanged).
- **Phase 4 home workouts (DRAFT, not loaded by any page).** Authoring source
  `benchmarks/muscle-gain-home.js` (`HOME_MAP` gym exercise → home slot, `SESSION_OVERRIDES`,
  `generate()` → per session `{ routine, plan, slots }`); matrix `benchmarks/muscle-gain-home-matrix.js`
  (5,120 weekly runs over 128 equipment combinations incl. the loop band; hard checks incl. the
  independent split, session identity, ability gating at every level, set limit and essentials-at-floor; review
  triggers + absolute excess); review package generator
  `benchmarks/muscle-gain-home-report.js` → `docs/adaptive-programs-phase4-review.md`. Locked by
  `muscle-gain-home.test.js` (reviewSlots zero errors, every replacement direct/close/related, beginner
  options direct/close, matrix passes incl. the independent split, session identity, beginner ability
  and per-exercise checks, package current, nothing published). The matrix compares volume with the gym
  week built under the same detailed estimate (`gymDetailed()`); the package also shows the live gym
  prescription.

### Offline workout outbox — `workout-outbox.js` (SYNTHETIC PROTOTYPE; loaded by no page, roadmap §10.19 / QA-12, 2026-12-17)

- Proves #180's protocol: per-(account, workout) versioned snapshot plus an ordered outbox, written in one
  transaction (injected store from `device-store.js`), single-flight sync with a
  store lease, removal only on server ack, idempotency by client `opId`, conflicts by server revision
  (`needs_attention`, never overwrite), and no operation may carry `prescription` or `target_sets`.
- Lease fencing (round 4): unique run id + rising epoch, renewed before each send, checked in the same transaction before every post-round-trip write and before release; acks must name the `opId`; `confirmedRevision` never decreases (`docs/offline-persistence-prototype.md` §3a).
- Tests: `workout-outbox.test.js` (memory) and `benchmarks/offline-idb-browser.js` (real Chromium IndexedDB).
  Findings, limits, schema proposal and production sequence: `docs/offline-persistence-prototype.md`.

### Unsent set changes — `set-recovery.js` + `device-store.js` (roadmap §10.19 Stage 1, 2026-12-31)

- **`device-store.js`**: the all-or-nothing store (`memoryStore()`, `idbStore()`), extracted from `workout-outbox.js`, which
  still uses it. IndexedDB opens on first use, reopens after iOS drops the connection, asks for strict durability.
- **`set-recovery.js`** owns every set value edit in `workout.html` (`writeSet` → `edit` → `sync`). An entry (account,
  workout, set; `base`, `want`, `tried`) is stored before it is sent, and leaves only when the server holds the value or
  the person removes it. No schema change. Do not write `weight_lbs`, `reps` or `completed` on the workout page any other way.
- **No stale overwrite:** each update is conditional on the row still equaling `base`. No match, or an entry that waited →
  the server row is read and compared. `tried` recognizes our own earlier values whose answer was lost.
- **Problems** (`conflict`, `missing`, `gone`, `swapped`, `refused`) are never sent, retried or dropped by themselves.
  Nothing recreates a workout or exercise, or changes `completed` or `parked_at`.
- **Accounts:** keys start with the account id; only the signed-in account is listed; the sign-in is checked before each
  send and after each read that found nothing (row security makes another account's rows look removed).
- **Order with §10.20:** idle rules first, then sending. While the Resume / Save / Discard choice is open, that workout is held.
- **States:** Saved (server holds all), Pending Sync (kept here), Save Failed (needs a choice, or this phone could not keep it).
- Callers: `workout.html`, `app.html` (`sendKeptSets`), `supabase.js` `signOut()` via `profile.html`. Tests:
  `set-recovery.test.js`, `rep-range-flow.test.js` (`kept sets:`, `unsaved sets:`), `benchmarks/set-recovery-browser.js`.

### Unfinished-workout lifecycle — `workout-session.js` (inert until its migration is applied; roadmap §10.20, 2026-12-29)

- **Owner:** the database, `public.workout_session(action, workout, rev)` (`supabase/pending/workout_session_inactivity.sql`,
  pending). It holds both thresholds on the server clock: 3 idle hours → offer Resume / Save / Discard; 12 → *park*.
  Idle is measured from `workouts.last_activity_at`, moved by set and exercise changes only.
- **Parked = incomplete:** `parked_at` set and `completed` still **false** (CHECK). History, weekly count, streak,
  records, progression, plateau and the beginner ramp all read `completed = true`, so none can credit it. No share of
  sets done changes that. `ramp-exposure.js` is untouched. Only Finish completes a workout, and the database refuses to
  complete a parked one until it is resumed.
- **Discard and Save** carry the `session_rev` that was shown. It moves with every set or exercise change, park and
  resume, also on a parked workout. If it moved, nothing is written (`changed`). Every Discard of an unfinished workout
  uses it; the direct delete remains only for a database without the migration, and an old page's direct delete of a
  parked workout is refused. Nothing is deleted automatically. Legacy workouts are always asked about, never auto-parked.
- **Finding the open workout:** `findOpen`. Only the missing `parked_at` column proves an older database (earlier behavior).
  When settle fails, the row is still read with `parked_at IS NULL`; when that fails too, nothing is opened or started.
- **Duration:** `active_seconds` skips gaps of 3 hours or more. A trigger writes `duration_minutes` from it at Finish.
- **Late writes:** a set may still arrive in a parked or finished workout (another device was offline). It is kept,
  earns nothing by itself and changes no state or time. A set another device changed is never overwritten (`set-recovery.js`).
- **Unsent sets:** kept by `set-recovery.js` (above). Save, Finish and leaving wait until this workout has none.
- Any new reader of open workouts must exclude `parked_at`. Tests: `workout-session.test.js`, `rep-range-flow.test.js`
  (`auto-close:`, `unsaved sets:`, `discard:`, `finish:`, `open workout:`), `benchmarks/test-workout-session.sh`.

### Rest-period persistence — `rest-timer.js` (`Live` on merge, roadmap §10.18, QA-11)

- **What it owns:** saving and restoring the live workout's rest period, so leaving the workout, reloading
  or reopening the app resumes it. `workout.html` keeps the display (`startRest` / `stopRest`) and calls
  `restoreRest()` from `showActiveView()`.
- **Contract:** one saved start per workout under `wkt_rest_<workoutId>` (device-local, like
  `wkt_start_<id>`); `restore` returns it only while active; a rest expires `EXPIRE_SEC` (15 min) after it
  started and is then removed, never restarted; a future or unreadable value is discarded; `sweep` removes
  other workouts' rests only once expired. Cleared on Done Resting, un-ticking a set, finishing and
  discarding (all through `stopRest`).
- **Invariants:** a workout never shows another workout's rest; an active rest is never cancelled early;
  rest stays a default, never a limit. Pure (storage and clock injected). The offline architecture audit
  (§10.19) may fold it into one local workout-state store. Tests: `rest-timer.test.js` (module, the page's
  real functions in a VM, wiring).

### Environment boundary — `app-config.js` + `api/_environment.js` (draft PR #218; roadmap 4.5-I, owner rounds 3–4, 2026-12-17)

- **Browser:** the ONE place a page's backend is chosen; loaded before `supabase.js` by all 18 pages that load it
  (`calculator.html` is never modified). Three explicit states: **production** (the two production hosts; a QA
  overlay there is ignored), **qa** (a reviewed `QA_HOSTS` host, empty today, with a valid data-only overlay that
  names that exact host), **disabled** (everything else: no client, nothing sent, a banner). A non-production host
  never falls back to production. `supabase.js` and `analytics-core.js` keep production values only for the two
  production hosts when `MMAppConfig` is absent (pinned equal by `app-config.test.js`).
- **Server:** every `/api` route's first statement is `allowRoute(res, capability)`. Every state needs explicit
  deployment identity (owner correction 2026-12-17): production is `VERCEL_ENV=production` exactly, with a configured
  `SUPABASE_URL` pinned to the verified production endpoint (`PRODUCTION_URL`, equal to the live app's public config),
  compared as an exact string with one optional trailing `/` (`exactEndpoint`: no URL parsing, so `:443`, case,
  whitespace, `?`, `#` and dot segments are refused; QA uses the same rule; owner corrections 2026-12-18) and no service-role key whose decoded `ref` claim names
  another project; `qa` is a Preview/Development deployment with `MM_ENVIRONMENT=qa` and a complete, consistent QA
  credential identity (`MM_QA_PROJECT_REF` = the URL's project = the service-role key's decoded `ref` claim; no
  production-only secret; no production site). Decoded claims are a consistency check against a mis-pasted key,
  not cryptographic verification: the signature is never checked (no signing secret is held); Supabase verifies
  the key against the pinned or matched host. QA may use only `database` and
  `logs`. Anything else — `VERCEL_ENV` absent, empty or unknown included — answers 503 before reading a body or a
  secret. There is no production fallback. Merging is gated on the owner verifying the runtime variable:
  `docs/security/environment-identity-rollout.md`.
- `scripts/qa-preflight.js` checks the QA server environment (strict env parsing, server identity through the
  same module, owner-approved fixture accounts only), the overlay (strict JSON, exact generated wrapper, never
  executed) and the repository, printing names and verdicts only. Real-browser proof:
  `benchmarks/qa-boundary-browser.js` (9 pages × production / unknown / look-alike / overlay hosts). Design, QA
  additions, cleanup and the preview/branch-protection assessment: `docs/qa-environment-boundary.md`.

### Other shared modules (`Live`)

- `metrics.js`, `snapshot.js` — dashboard snapshot/metrics.
- `weight.js`, `weight-history.html` — weight tracking + trend.
- `progression.js` (spec: `docs/progression-spec.md`) — progressive-overload logic; `schedules.js`, `workout-history.js` — workout support. `analyze()` now accepts optional `equipment`/`mechanics` exercise metadata (Phase 4.2.1E seam), name-regex inference as fallback — exact parity when omitted. **Phase 4.3.9B:** when a caller passes tracking metadata (`unit` or `trackingType`), `coachNote` and the Last/Today displays read in seconds for a timed exercise, and an `equipment: 'bodyweight'` exercise is never told to pick, add or increase weight; numbers and actions are unchanged, and a caller passing neither keeps the historical wording byte-for-byte. `workout.html` (`isNoLoadExercise`) and `workout-complete.html` (`noteMetaFor`) pass `equipment: 'bodyweight'`, and `workout.html` hides the weight input, **only inside an equipment-free Program session** (`workoutEquipmentFree()` / the workout's `program_slug`; Bodyweight Foundations, active or optional) and only for a catalog `is_bodyweight` row tracked as `bodyweight_reps` or `time` with no saved weight. `is_bodyweight` means bodyweight is the resistance (not "needs no equipment": Pull-Up needs a bar; only the reviewed equipment-free list means that), and not "never loaded" (gym users load Reverse Lunge and Push-Up), so gym, manual and routine workouts keep their weight input and weight advice; the seconds wording applies everywhere. Weighted bodyweight, custom and unresolved exercises are unchanged (`bodyweight-logging-units.test.js`). **Load policy (2026-11-03):** both pages also pass `load` (`Progression.loadPolicy`, catalog-derived) and tag each history session `equipmentFree` from its workout's `program_slug`; analyze() then progresses from the newest valid session (`referenceHistory`) so a Bodyweight Foundations session, blank weights or a skipped exercise never replace a weighted baseline, and 0 lb on a bodyweight-capable exercise never earns "+5 lb". When `workout.html`'s 6-session window has no anchor session, one bounded read (`HISTORY_BASELINE_LOOKBACK`, 120) appends the newest older one (`needsDeeperBaseline` / `findBaseline`). Inside Bodyweight Foundations, weighted history no longer brings the weight input back — only a positive weight entered in the current workout does. Spec: `docs/progression-spec.md` §2 (`progression-load-baseline.test.js`). **"Hold the top" note fix (4.3.9-L, 2026-11-17):** both pages also pass `noLoadNote: true` for a catalog `is_bodyweight` row tracked as `bodyweight_reps` or `time` with no weight entered today, in **every** Program. analyze() then uses the no-load wording, but only when the session it reads carried no load; numbers, actions, equipment, load policy and the weight input are unchanged, and a loaded session keeps every piece of weight advice (`progression.test.js`, `bodyweight-logging-units.test.js`). Bodyweight Fat Loss (`bodyweight_fat_loss`) is now an equipment-free Program alongside Bodyweight Foundations (`exercise-filters.js` `EQUIPMENT_FREE_PROGRAMS`, mirrored in both pages). **Schedules (4.3.9-L):** `schedules.js` carries the six catalog Programs' approved 2–6-day lists, which may repeat a session; `advanceProgramSession` advances from `current_index` when the finished session is the one the pointer was on, and falls back to the first copy otherwise, so a repeat never skips later sessions (`schedules.test.js`, `bodyweight-frequency-activation.test.js`). **Assisted machines (2026-11-24):** `exercises.is_assisted` (Assisted Pull-Up, Assisted Dip) marks the logged weight as counterweight. Both pages pass `assisted: true` from the catalog row; analyze() then pins equipment to machine (5 lb step), progresses by LOWERING the assist (never below 0 lb; at 0 lb it points to the unassisted version), deloads by ADDING assist, and does not read a lower-assist session as a regression or plateau. evaluatePRs with `assisted: true` records the LOWEST assist (and reps at it) and leaves volume / est. 1RM untouched. Omitting the flag is byte-identical (`progression.test.js`). **Plateau & lighter session (2026-11-30, owner rule):** Plateau = 4 comparable workouts (same load, working-set count and SAVED rep range) spanning 14+ training days (`workouts.date`) where the 3+ after the baseline don't beat its total working-set reps; shown only on a hold, never with an increase. The optional, exercise-scoped lighter session (`deloadReason: 'decline'`) needs that plateau plus two latest workouts below `repsLow` on ≥ half their sets after an earlier one met it on every set; flat history never suggests one. New exports: `trainingDay`, `orderByTraining`, `selectPlateauHistory` (shared six-week / 40-workout selection both pages use; `workout.html` passes `plateauHistory`), `cutAtMissingTarget`, `targetColumns`, `detectPlateau(history, opts)`. The range a workout displays and its prescribed set count (after any length override; NULL for hand-added exercises) are saved on `workout_exercises.reps_low/reps_high/target_sets` (migration `20261201041040`, applied 2026-12-01); a logged workout with no saved range ends the comparison. Each workout compares at its own prescribed set count (saved `targetSets`: a different count resets, an unfinished workout is skipped; no saved count: a differing count ends the run), and the verdict applies only when the run's load equals the recommendation's load (`detectPlateau().load`). Both pages tolerate the old schema: only `PGRST204`/`42703` naming those columns (incl. `target_sets`) switches a page to the old column set (one insert retry, no duplicate rows). Spec: `docs/progression-spec.md` §2a (`plateau.test.js`, `rep-range-flow.test.js`).

### Shared Exercise-Intelligence Core — `exercise-core.js` (`Live`, Phase 4.2.1E)

The exercise-domain equivalent of `food-core.js`: one pure, DOM-free, fetch-free,
DB-free layer owning *what an exercise is* and *which exercise the user means*.
Browser global `ExerciseIntelligence` + guarded `module.exports` (same pattern as
`progression.js`). Full reference: `docs/exercise-intelligence-foundation.md`.

- **Catalog-injected, never catalog-owning.** Resolution runs over a catalog of
  `exercises`-row records passed IN (the DB stays the runtime source of truth);
  the module keys off the SAME stable `exercises.id`, so a `canonicalExerciseId`
  it returns equals the production id. The catalog was expanded from 57 to **141
  curated rows** in **Phase 4.2.1G** (Smith/machine/cable/dumbbell/bodyweight/band
  staples, unilateral variants, confirmed picker misses like front squat); id-set
  checksum `3f740fb4f3466d3e15aee5718f4a910e`. The benchmark fixture
  (`benchmarks/exercise-fixtures.js`) mirrors the DB id-for-id.
- **One shared taxonomy** (movement patterns, equipment, force/difficulty/
  tracking enums), **normalization** (`normalizeExerciseName`/
  `buildExerciseLookupKey`), **alias + variant resolution** with a HARD-modifier
  variant guard (incline never collapses to flat; a demanded hard variant the
  catalog lacks — e.g. `decline squat` — stays `unresolved`, never another squat;
  base-token superset keeps `single-arm cable row` off the bilateral row), a
  curated **family model** (base movement + intent, never muscle-only),
  a conservative directional **relationship graph** (equipment-substitution /
  variant / progression / regression / same-pattern-alternative; isolation gets
  no cross-family net), and deterministic **validation**.
- **Consumed today** by `progression.js` via `getProgressionMeta(ex)` (equipment/
  mechanics from metadata, not name regex) and, since **Phase 4.2.1F**, by the
  `workout.html` exercise picker via `index.search()` — the LIST-producing sibling
  of `resolve()` (deterministic tiered ranking: exact→alias→normalized→variant→
  related→prefix→partial; same normalization/alias/variant guard, no second
  resolver). The picker builds the index over the GLOBAL catalog only, so every
  result id is a real `exercises.id`; it stamps that id onto
  `workout_exercises.exercise_id` and always saves the canonical name (never alias/
  search text). Broad/ambiguous terms show a chooser and never auto-select; a
  demanded hard variant absent from the catalog stays `unresolved` (no false
  exact). Details in `docs/exercise-intelligence-foundation.md` §13. Catalog
  expansion (**Phase 4.2.1G**) shipped, and the PR/history `exercise_id` migration
  shipped as **Phase 4.2.1K** (dual canonical/custom identity; the residual
  legacy name-keyed rows are recorded in `docs/ROADMAP.md` §10.1).
  Covered by `exercise-core.test.js`, `exercise-search.test.js`, and
  the `benchmarks/exercise-cases.jsonl` corpus (incl. `picker`-tagged search cases
  and Phase 4.2.1G collision/negative-boundary cases).
- **Suitability (roadmap §10.16, 2026-12-04).** `classifySuitability(a, b)` → `{ class, basis,
  differences }` is the ONE answer to "can B stand in for A?", shared by Swap, the adaptive engine
  (`reviewSlots`) and future Coach recommendations (4.7.5). Pure, symmetric, total. Classes:
  `direct` (same curated family, no meaningful difference) · `close` (same curated family with a
  meaningful difference — target region, laterality, difficulty, range of motion, resistance type
  (bodyweight vs load, and elastic band vs constant load), rep vs timed tracking, position, grip, stance,
  reviewed leverage or emphasis; or same compound pattern + force + region;
  or same core/rotation/mobility pattern + force + region; or a reviewed same-action pair) · `related`
  (squat ↔ lunge or horizontal ↔ vertical pull in the same region, or a reviewed related pair) ·
  `not_replacement` (everything else, including compound ↔ isolation and a different reviewed training
  intent: power or conditioning never replaces strength). Name-derived fallback families never establish
  sameness. Training intent (`getTrainingIntent`: strength, power, conditioning, mobility): a reviewed
  entry, else Mobility → mobility, else **cardio / plyometric / gait rows have no default** (never a
  replacement, and `validateExerciseCatalog` errors `training_intent_unreviewed`), else strength.
  Reviewed data, all in this file: `REDUCED_RANGE_BY_NAME`, `VARIANT_DETAIL_BY_NAME` (leverage,
  emphasis, implied grip, stance, and a position that overrides the name word — overhead and lying
  triceps extensions, arm-supported curls, bent-over / seated / chest-supported / inverted rows; the
  generic machine Leg Curl's position is `unspecified`; a family using emphasis lists every member), `INTENT_BY_NAME`, and the close and
  related pair tables keyed by curated family or name. The relationship graph stays descriptive; where the
  two differ (training intent), `classifySuitability` is the authority. Tests: `exercise-suitability.test.js`.
  **Reviewed actions (owner, 2026-12-09):** `ACTION_BY_NAME` caps a direct/close pair at `related`
  (basis `reviewed_different_action`) when both exercises have a reviewed action and they differ —
  crunch-type spinal flexion vs leg-raise hip flexion, bent-knee vs straight-knee calf raises, a
  single-leg Romanian deadlift vs floor pulls. Never upgrades a pair. **Swap ordering (QA-02 movement-
  similarity model, roadmap §10.16c):** within one class, between two same-family candidates, an emphasis
  match ranks before an emphasis difference, then fewer movement differences (`MOVEMENT_DIFFERENCES`:
  target, laterality, range, tracking, position, grip, stance, leverage, emphasis —
  `movementDifferenceCount(differences, a, b)`), then fewer other differences (difficulty, resistance
  type), then the metadata score. So the same movement variant ranks above the same equipment (Bench Press
  → Dumbbell Press before Incline Bench Press). Ordering only: who is offered, and in which tier, is pinned
  by a fingerprint test (`exercise-suitability.test.js`, 991 Best / 566 Related pairs).

### Shared Exercise-Substitution Engine — `exercise-substitution.js` (`Live`, Phase 4.3.6I; suitability §10.16)

The Swap sheet in `workout.html` (live workout and Routine draft). `findSubstitutions(ref, catalog, options)`
→ `{ kind, supported, best, other, note }`; never writes, never changes a prescription.

- **Gates:** same primary muscle group (curated `MUSCLE_GROUP`), same tracking class (reps / time /
  distance), never two difficulty levels harder (`MAX_DIFFICULTY_STEP` 1), and a suitability class other
  than `not_replacement`. Shared muscle is necessary, never sufficient.
- **Lists:** `best` = direct + close ("Best matches"); `other` = related ("Related exercises", with a line
  saying the movement differs and the workout's focus may change). Order: one lexicographic key per
  candidate (`rankKey` / `compareCandidates`, a strict total order independent of catalog order): class
  (direct first) · same curated family before a cross-family match · same-family only: emphasis match,
  fewer movement differences, fewer other differences (QA-02, see exercise-core above) · metadata score
  (`SUB_WEIGHTS`, unchanged) · full range of motion before a reviewed reduced-range variant · name · id.
  Inside one family a range-of-motion difference is a movement difference and so ranks above the score;
  the reduced-range flag itself is only a late tie-break. Ordering never changes eligibility, class or the
  equipment filter; the name is only the final tie-break.
- **Empty is a correct answer:** nothing unsuitable is added to fill a list; `NOTE.none` explains it and
  the sheet keeps "Choose another exercise".
- **Equipment:** a hard filter wherever it is known, through `options.candidateFilter` (equipment-free
  Programs today; `ProgramVariants.canPerform` once the person's equipment exists, 4.3.9H phase 6).
- **Fails closed:** without `exercise-core.js` no candidate qualifies.
- Each candidate carries `suitability`, `basis`, `differences`; `explain(source, cand)` reports them.
  Prescription handling on a swap is the page's (`applySwap`); weights and progression never transfer
  (roadmap §10.16b). Tests: `exercise-substitution.test.js`, `exercise-suitability.test.js`,
  `equipment-free-picks.test.js`.

### Shared Press Feedback — `mm-press.js` (Home 2.0)

One delegated listener gives every button on the shell pages the same press and release. A page links
the script and does nothing else.

- **What presses:** `PRESSABLE` in the module. A `.mm-card-link` presses its whole `.mm-card`. Bottom
  navigation is excluded because `app-shell.css` owns its press. `data-mm-press` opts an element in;
  `data-mm-no-press` opts a subtree out.
- **How far:** `pressScale(box, point)` is pure. Travel is constant in pixels with a floor for small
  buttons, and is reduced near an edge so the touched point stays inside. A press therefore cannot
  move a button out from under a finger or cursor.
- **Lifecycle:** press on `pointerdown`, spring back on `pointerup`, settle without a bounce on
  `pointercancel` (a touch that became a scroll) and window blur. A quick tap finishes its press before
  releasing.
- **Never sticks:** a phone can take a touch over and never report its end. A press therefore has a time
  limit, a new press on the same element replaces the old one, and page hide and page show clear every
  press. Large links also turn off the iPhone link preview and drag in `app-shell.css`.
- **Limits:** passive listeners only. No event is prevented, stopped or delayed. No page state is read.
- **Reduced motion:** the module does nothing and the shell dims the pressed control.

Tests: `mm-press.test.js`.

### Weight chart sizes — `weight.js` `wlChartSVG`

One renderer owns every weight, body-fat and measurement line. Options change presentation only.
`sparkline: true` (Home) returns the same coordinates without labels, fill or per-entry markers and is
always decorative, so the caller must state the value and change in words. `axis: true` (Progress) adds
guides and labels for the high, middle and low value, the end dates and an emphasised latest entry. Pass
the container's measured width with it so labels keep their real size on a phone. Past 31 entries only the
latest keeps a marker; the line always includes every entry.

### Body map — `body-*.js`, `training-stats.js`, `muscle-groups.js` (Progress 2.0)

One approved figure, two modes that never mix: **Measurements** (nine tape categories) and **Training**
(twelve muscle groups).

| File | Job |
|---|---|
| `body-map.js` + `body-map.css` | The artwork. `ART` is owner-approved: do not redraw it as part of other work |
| `body-regions.js` | Which drawn muscles, view and label each region means, in both modes |
| `body-avatar.js` | Highlights, tape guides, callouts, taps |
| `body-measures.js` | Columns, units, series and changes for one measurement |
| `muscle-groups.js` | The one map from catalog words to the twelve groups, and what a custom exercise may be |
| `training-stats.js` | Sets, volume, frequency, strength and records for one group |
| `body-store.js` | Every read and write |
| `body-chart.js`, `body-progress.js` + `.css` | The graph; the panel, logging and sheets |
| `muscle-picker.js` + `.css` | The muscle control, shared with the Train page |

- **Sides:** "no side" is its own series. It is never split, copied or averaged into left or right.
- **Units:** the database keeps inches. Centimeters are converted on the way in (four decimals) and out, so
  0.1 cm survives. Only fields the person changed are written. The unit choice is kept on the device.
- **Missing columns:** forearms, calves, sides and custom muscles need
  `supabase/pending/progress_measurements_and_custom_muscles.sql`. Until it is applied the store reads the older
  columns and the page hides what it cannot save, so the code may ship before the migration.
- **Training counts:** direct and assisting sets are separate, and a set counts once per group. An exercise is
  found by id; a row from before ids only by an identical name. Anything else is listed as not counted.
  Mobility and cardio are left out, as in `ProgramVariants.evaluateWeek`.
- **Periods:** the figure and the facts cover this week (Sunday to Saturday, as on Home), or the last 7, 30 or
  90 days. The graph has its own range. It draws finished weeks only, a week without a set as zero, and gives
  the week in progress as "This week so far", never as a point.
- **Rear chest** is the tape and its callout, "Chest circumference". No back muscle lights up for it.
- **Deleting a day** sends the entry as the person was shown it. If it says anything else by now, nothing is deleted and the
  page asks again with the fresh numbers. `BodyStore` asks the database at that moment which columns it has. With the newer
  ones it calls `delete_measurement_log`, which locks and compares the row, and never falls back to a plain delete: that would
  remove only what an older app version could show. Without them, one plain delete carries the same comparison as filters.
- **Every other write** carries what the person was shown as a filter on the same statement: saving and correcting compare the
  columns and the note they replace, deleting one measurement compares that measurement. No match means nothing is written, and the
  page loads the entry again and asks. A new day never replaces an entry another device made meanwhile. Columns that are not named
  are never touched. A new write to `measurement_logs` must do the same.
- **Labels are read at display time.** Reclassifying an exercise changes past totals and never edits the log.
- **Custom muscles** are read by this page only. Search, Programs and swap suggestions ignore them.
- **Incomplete reads** are errors, never smaller totals.
- **Access:** callouts, menus and buttons are the control. The drawing is `aria-hidden`.
- **Coach:** `metrics.js` `msWindow(logs, site, days)` stays the definition the snapshot uses for the waist.

Tests: `body-map.test.js`, `body-progress.test.js`, `custom-muscles.test.js`. Catalog labels:
[audit](exercise-muscle-audit.md). Interactive preview on invented data, never deployed:
[`docs/prototypes/body-map`](prototypes/body-map/README.md).
