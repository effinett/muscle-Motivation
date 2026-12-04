# Roadmap 4.3.9H phase 3 — catalog additions: dry-run review

**Status (2026-12-04): RELEASED.** Applied to production as migration `20261204142333` after every
owner-approved release gate passed (record: §10). The migration now lives at
`supabase/migrations/20261204142333_phase_439h_home_catalog_additions.sql` (byte-identical; paths below
are the pre-release ones). The recovery script stays in `supabase/pending/` and is never run
automatically.

## 1. What would change

- **Migration** `supabase/pending/phase_439h_home_catalog_additions.sql`, generated from the single source
  `benchmarks/home-catalog-additions.js` by `benchmarks/build-home-catalog-migration.js` (a test proves they
  match). It inserts exactly ten `public.exercises` rows and nothing else: no update, delete, DDL, other
  table, Routine, Program or permission change. Same three-state guard as CP4b: FRESH (exact 160-row
  baseline) → insert and verify; REPLAY → verified no-op; anything else aborts before writing.
- **Repository** (this PR, draft): the equipment-free list (+3), the default equipment-free calf progression,
  the engine requirement rows, one picker rule, the `is_bodyweight` comment, fixtures and tests.

## 2. The ten rows

Full instructions and tips (safety notes are in the tips, as the catalog has no safety field):
`benchmarks/home-catalog-additions.js`.

| Exercise | Tag (resistance) | Requires | Category · pattern · force | Primary (secondary) | Difficulty | Unilateral | Tracking | Aliases |
|---|---|---|---|---|---|---|---|---|
| Dumbbell Floor Press | Dumbbell | dumbbells | Horizontal Push · horizontal_push · push | Chest (Triceps) | beginner | no | weight_reps | db floor press, floor press |
| Band Lat Pulldown | Band | resistance_bands + door_anchor | Vertical Pull · vertical_pull · pull | Lats (Biceps) | beginner | no | weight_reps | band pulldown, resistance band lat pulldown, banded lat pulldown |
| Dumbbell Pullover | Dumbbell | dumbbells + flat_bench | Vertical Pull · isolation · pull | Lats (Chest) | beginner | no | weight_reps | db pullover, dumbbell lat pullover |
| Slider Leg Curl | Bodyweight | sliders | Hinge · isolation · pull | Hamstrings (Glutes) | intermediate | no | bodyweight_reps | sliding leg curl, towel leg curl, slider hamstring curl |
| Band Leg Extension | Band | resistance_bands + door_anchor + flat_bench, or resistance_bands + door_anchor + sturdy_chair | Squat · isolation · push | Quads | beginner | yes | weight_reps | banded leg extension, resistance band leg extension, band knee extension |
| Standing Bodyweight Calf Raise | Bodyweight | nothing (equipment-free) | Calves · isolation · push | Calves | beginner | no | bodyweight_reps | bodyweight calf raise, calf raise no weight |
| Single-Leg Bodyweight Calf Raise | Bodyweight | nothing (equipment-free) | Calves · isolation · push | Calves | beginner | yes | bodyweight_reps | single leg calf raise, one leg calf raise |
| Standing Dumbbell Calf Raise | Dumbbell | dumbbells | Calves · isolation · push | Calves | beginner | no | weight_reps | dumbbell calf raise, db calf raise |
| Single-Leg Dumbbell Calf Raise | Dumbbell | dumbbells | Calves · isolation · push | Calves | intermediate | yes | weight_reps | single leg db calf raise, one leg dumbbell calf raise |
| Brisk Walk | Bodyweight | nothing (equipment-free) | Cardio · gait · push | Legs (Calves) | beginner | no | time | walk, outdoor walk, power walk |

The `Bodyweight` tag and `is_bodyweight` describe resistance. Only the three marked "nothing" join the
equipment-free list; Slider Leg Curl is a reviewed exclusion (`k_bodyweight_not_free`), like Pull-Up.

## 3. Equipment-free list diff (`exercise-filters.js`)

```diff
     'c84d3609-cca3-4652-a1ee-b119105aac1a', 'e4015387-bed0-43e2-9129-4ca3c2b67414',
+    // 4.3.9H phase 3 (owner-approved 2026-12-03)
+    '67b27413-bf52-4b97-948b-6fe80dbfc8db', '87af5d58-cc55-4cd2-96b5-1e6f97c0b4f3',
+    '445751b6-cf79-4253-ae21-92fbb71b1d57'
   ];
```

Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise and Brisk Walk: 38 → 41. The tests read the
pool from the CP4d migration and the additions from this migration's `k_equipment_free`, so the list,
the migration and the catalog cannot drift. No Program workout changes.

## 4. Other repository changes

- **Calf progression** (`bodyweight-progression.js`): Standing Bodyweight Calf Raise → Single-Leg Bodyweight
  Calf Raise (10–15 reps) is the default equipment-free path; single-leg is terminal. A step is an optional
  range-of-motion variation, not a path step. Dumbbell calf raises add load outside v1.
- **Engine** (`program-variants.js`): requirement rows for the seven equipment additions. **Band Leg
  Extension** requires bands + the door anchor (fixed low) + a supported seat: `flat_bench` **or**
  `sturdy_chair`. `sturdy_chair` is an item only that exercise lists, so a chair never stands in for a
  bench anywhere else (tested). Owning a `step` adds an optional range-of-motion note to the four calf
  raises (never in a gym session). Safe household alternatives are recorded as data.
- **Picker** (`exercise-filters.js` `runDiscovery`): inside an equipment-free session the pool is always
  listed in full. Without this, the 40-row browse cap would have hidden Wall Slide from Bodyweight
  Foundations' browse list once the pool reached 41.
- **Comment** (`workout.html`): `is_bodyweight` means bodyweight resistance, not "needs no equipment".
- **Families** (`exercise-core.js`): each addition joins the curated family of the movement it performs
  (Floor Press → bench press, Band Lat Pulldown → pulldown, Pullover → pullover, Slider Leg Curl → leg curl,
  Band Leg Extension → leg extension, the four calf raises → calf raise; Brisk Walk is its own). Found by
  the Swap audit: without it the additions fell back to name-derived families, so Swap and the
  relationship graph missed that Slider Leg Curl is a leg curl. Tested.

## 5. Dry-run results

**Production preflight** (read-only SELECT running the migration's own checks against live production):
160 rows · 52 Bodyweight · sorted-id md5 `ddd0882c640a4f8711db351db625b051` · 0 of the 10 ids present ·
0 of the 10 names present · 0 uppercase aliases · 34 new name/alias tokens, 34 distinct · **0 collisions**.
Production is in the FRESH state the migration requires.

**Local execution** of the unmodified migration on PostgreSQL 16, `public.exercises` built from
`supabase/schema/current-schema.sql` and seeded with the 160 production ids (fingerprint identical):

| Scenario | Result |
|---|---|
| FRESH (exact production baseline) | Inserted 10 (160 → 170; Bodyweight 52 → 56; md5 `37a03cead5e0d6a2bdb7693f21745ac6`); existing 160 rows byte-identical |
| REPLAY (run again) | Verified no-op; state byte-identical |
| DIVERGED (one existing row missing) | Aborted: row count 159; nothing written |
| COLLISION (existing alias `walk`) | Aborted: 1 colliding token; nothing written |
| PARTIAL (one of the ten ids present) | Aborted: 1 of 10 ids present; nothing written |
| NAME CLASH (another exercise named Dumbbell Pullover) | Aborted: 1 of 10 names present; nothing written |

**Caught by the dry run and fixed:** the migration's self-check rejected an alias equal to its own name
(Single-Leg Dumbbell Calf Raise); the exercise-resolution benchmark showed the alias "dumbbell floor bench"
made "DB bench" ambiguous and put Floor Press above Dumbbell Press in the picker. Both corrected; the
benchmark is 226/226, including 15 new cases for the additions and their neighbours.

## 6. What changes for users once the migration is applied

The app loads the catalog from the database, so these take effect when the migration is applied, whatever
the repository state:

- **Search:** each addition resolves by name and alias; "calf raise", "leg curl", "leg extension",
  "pulldown" and "treadmill walk" still resolve to the existing gym exercises. Typing "hamstring" now also
  lists Slider Leg Curl (last) in the chooser.
- **Swap**, under the shared suitability rule now live (§10.16): **37 of 160 existing exercises** get a
  different list. The new exercises only join a list or push out the last entry of a group; nothing is
  reordered or changes group (tested). Of the 41 new suggestions, 3 are direct, 28 close and 10
  related; **none is "not a replacement"** (26 were under the old muscle-only rule, which showed 61
  changed lists). Squats never get Band Leg Extension, hinges never get Slider Leg Curl, and Dumbbell Press
  ranks above Dumbbell Floor Press; without a bench, Floor Press is offered instead (all tested on both
  catalogs in `exercise-suitability.test.js`). Where two suggestions are genuine equals the name still
  decides, e.g. Band Lat Pulldown takes the last related slot from Lat Pulldown for rows; at home the
  phase 6 equipment filter makes that choice from what the person owns.

| Existing exercise | Gains (suitability class) | Loses |
|---|---|---|
| Assisted Pull-Up | Band Lat Pulldown (close) | Wide-Grip Lat Pulldown |
| Band Chest Press | Dumbbell Floor Press (close) | Decline Bench Press |
| Band Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Barbell Row | Band Lat Pulldown (related) | Lat Pulldown |
| Bench Press | Dumbbell Floor Press (close) | Band Chest Press |
| Cable Pullover | Dumbbell Pullover (direct) | — |
| Chest-Supported Dumbbell Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Chest-Supported Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Chin-Up | Band Lat Pulldown (close) | Neutral-Grip Lat Pulldown |
| Close-Grip Lat Pulldown | Band Lat Pulldown (close) | Assisted Pull-Up |
| Decline Bench Press | Dumbbell Floor Press (close) | Band Chest Press |
| Donkey Calf Raise | Standing Dumbbell Calf Raise (close), Standing Bodyweight Calf Raise (close) | — |
| Dumbbell Press | Dumbbell Floor Press (close) | Bench Press |
| Dumbbell Row | Band Lat Pulldown (related) | Close-Grip Lat Pulldown |
| Incline Bench Press | Dumbbell Floor Press (close) | Band Chest Press |
| Incline Dumbbell Press | Dumbbell Floor Press (close) | Band Chest Press |
| Incline Treadmill Walk | Brisk Walk (close) | — |
| Inverted Row | Band Lat Pulldown (related) | Lat Pulldown |
| Lat Pulldown | Band Lat Pulldown (direct) | Assisted Pull-Up |
| Leg Curl | Slider Leg Curl (close) | — |
| Leg Extension | Band Leg Extension (close) | — |
| Leg Press Calf Raise | Standing Dumbbell Calf Raise (close), Standing Bodyweight Calf Raise (close) | — |
| Lying Leg Curl | Slider Leg Curl (close) | — |
| Machine Chest Press | Dumbbell Floor Press (close) | Decline Bench Press |
| Machine Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Neutral-Grip Lat Pulldown | Band Lat Pulldown (close) | Assisted Pull-Up |
| Pendlay Row | Band Lat Pulldown (related) | Close-Grip Lat Pulldown |
| Pull-Up | Band Lat Pulldown (close) | Neutral-Grip Lat Pulldown |
| Seated Calf Raise | Standing Dumbbell Calf Raise (close), Standing Bodyweight Calf Raise (close) | — |
| Seated Leg Curl | Slider Leg Curl (close) | — |
| Single-Arm Lat Pulldown | Band Lat Pulldown (close) | Assisted Pull-Up |
| Smith Machine Bench Press | Dumbbell Floor Press (close) | Decline Bench Press |
| Smith Machine Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Standing Calf Raise | Standing Dumbbell Calf Raise (direct), Standing Bodyweight Calf Raise (close) | — |
| Straight-Arm Pulldown | Dumbbell Pullover (close) | — |
| T-Bar Row | Band Lat Pulldown (related) | Lat Pulldown |
| Wide-Grip Lat Pulldown | Band Lat Pulldown (close) | Assisted Pull-Up |


## 7. Migration safety

| Requirement | How it is met | Evidence |
|---|---|---|
| Applied content = reviewed content | The file is generated from the reviewed rows and a test fails if they differ. Before applying, its sha256 is compared with the value below | `home-catalog-additions.test.js`; sha256 `47623d2b5cc0e1a63e9d7c9da95b8749e8cf84f89b81f60cbe122928ed2788d7` |
| Preflight rerun immediately before | The read-only preflight (§5) is run in the same session, right before `apply_migration`; any difference stops the release | Procedure, step 4 below |
| Atomic | One `DO` statement with no transaction control: any failed check rolls back every insert | Scenarios 3–6 wrote nothing |
| The 160 existing rows unchanged | The migration fingerprints every existing row before and after the insert and aborts on any difference; it contains no UPDATE or DELETE | Scenario 1; `home-catalog-additions.test.js` |
| Exactly 10 approved rows added | Post-checks: 170 rows, 56 Bodyweight, sorted-id md5 `37a03cea…`, each row byte-identical to the reviewed values | Scenarios 1–2 |
| Equipment-free list = 41 | `EQUIPMENT_FREE_EXERCISE_IDS` has 41 ids; tests pin it to CP4d's 38 and this migration's 3 | `exercise-filters.test.js` |
| Programs, enrollments, history, progressions unchanged | The migration only inserts into `exercises`. That table has one trigger (BEFORE UPDATE, so it never fires on insert) and five tables reference it (read 2026-12-03); an insert cannot change a referencing row | Read-only catalog query |
| Recovery | `supabase/pending/phase_439h_home_catalog_additions_recovery.sql` (below) | Recovery scenarios |
| No incompatible window | Repository code is inert without the rows (checked against today's 160: the equipment-free picker lists the same 38, and every Swap expectation is tested on the 160 and 170 catalogs). Rows without the code would lack curated families, the reviewed training intent for Brisk Walk (it would be offered to nobody, failing closed) and equipment-free admission, which is why the code merges first | Release order below |

### Recovery

Deleting an exercise someone has used would clear its link on workout history and PRs (`ON DELETE SET NULL`)
and delete favorites and step-ups (`ON DELETE CASCADE`). Deactivating does not work either: the app's
catalog query does not read `is_active`. So recovery has two cases:

- **Before anyone uses the additions:** run the generated recovery script (owner approval). It deletes
  exactly the ten rows and returns the catalog to the exact 160-row baseline, but only after checking all
  eight places an exercise id is stored (5 foreign-key columns, 3 JSON columns: Routines, Program workouts
  and length plans). Otherwise it aborts with nothing written.
- **Once any are in use:** roll forward instead. Correct the affected row with a reviewed migration, or
  ship code that hides it. Never delete referenced rows.

Local results (same PostgreSQL 16 setup, stub tables for the eight reference columns):

| Scenario | Result |
|---|---|
| Apply, then recover (unused) | Removed 10 (170 → 160); catalog byte-identical to the original 160 |
| Recover again | Verified no-op |
| Re-apply after recovery | Inserts the 10 again (FRESH) |
| A logged workout uses Brisk Walk | Aborted: in use; nothing written |
| A Routine references Slider Leg Curl | Aborted: in use; nothing written |
| A favorite and a step-up exist | Aborted: in use; both kept |
| An addition was renamed since | Aborted; nothing written |
| An unrelated row was deleted since | Aborted: unexpected state |

## 8. Release order (each step needs the owner's go-ahead)

1. ~~Swap suitability fix~~ **done**: PR #163 merged (`df00a74`), deployed and verified on the live
   160-exercise catalog.
2. **Merge this PR** (deploys code that is inert until the rows exist), then verify the deployment.
3. Confirm the pending file's sha256 is `47623d2b5cc0e1a63e9d7c9da95b8749e8cf84f89b81f60cbe122928ed2788d7`.
4. Rerun the read-only preflight (§5); continue only on the exact FRESH state.
5. `apply_migration`; verify: 170 rows, md5 `37a03cead5e0d6a2bdb7693f21745ac6`, the ten rows byte-exact, and 41
   equipment-free ids that all resolve to active rows.
6. Follow-up PR: move the file to `supabase/migrations/<version>_phase_439h_home_catalog_additions.sql` and
   list it in the README's guarded data migrations.

## 9. Final release package (2026-12-04)

Prepared after PR #163 was merged, deployed and verified on the live catalog. **Nothing applied.**

**Fingerprints** (unchanged since the reviewed version; a test fails if either file stops matching the
generator):

| File | sha256 |
|---|---|
| `supabase/pending/phase_439h_home_catalog_additions.sql` | `47623d2b5cc0e1a63e9d7c9da95b8749e8cf84f89b81f60cbe122928ed2788d7` |
| `supabase/pending/phase_439h_home_catalog_additions_recovery.sql` | `c4b7e5b5f30ab38152ef83b7abd980dd4ce4cb2ead9c69c60e1e706aaa169082` |

**Production preflight** (read-only, rerun 2026-12-04 13:59 UTC): 160 rows · 52 Bodyweight · md5
`ddd0882c640a4f8711db351db625b051` · 0 of the 10 ids and 0 of the 10 names present · 0 uppercase aliases ·
34 new tokens, 34 distinct, **0 collisions** · one trigger on `exercises` (BEFORE UPDATE) · latest applied
migration `20261201041040`. **FRESH.** It is run again immediately before applying.

**Combined validation** (this PR, merged with `main`):
- Migration on local PostgreSQL 16, final file: FRESH inserts 10 (170 / 56 / `37a03cea…`, existing rows
  unchanged); REPLAY verified no-op; diverged, alias collision, partial and name clash all abort with
  nothing written.
- Recovery, final file: unused → back to the original 160 byte for byte; again → no-op; re-apply works;
  in use (a logged workout, a Routine, a favorite and a step-up), renamed or drifted → aborts, nothing
  written.
- Repository: `npm test` passes with the four `ai-food-parse` tests that need the SDK (green in CI);
  `eval:nutrition`, `bench:food:strict` pass; `bench:exercise:strict` 226/226. Every Swap
  invariant, golden list and the ten reviewed lists are tested on both the 160 and 170 catalogs
  (`exercise-suitability.test.js`); catalog validation passes with every addition's training intent reviewed.

**Deployment compatibility.** Code first, data second:
- **This PR deployed, migration not yet applied** (the state between steps 2 and 5): verified inert.
  The equipment-free picker lists the same 38; the three new equipment-free ids, the calf path, the
  families, Brisk Walk's intent and the engine rows match no row and change nothing.
- **Migration applied** (step 5 onward): the additions appear in search, the picker and Swap with their
  families and intent already in place. Equipment-free sessions gain the two bodyweight calf raises and
  Brisk Walk, and the calf progression becomes available.
- Data never arrives before the code, so no window shows the additions without their families or
  reviewed intent.

**Recovery procedure:**
1. Before anyone has used the additions, run the recovery script with approval. It returns the exact
   160-row catalog.
2. Once any addition is referenced (history, PRs, favorites, step-ups, Routines, Program data), roll
   forward with a reviewed fix instead. Deleting would detach history and delete user data, and
   deactivating doesn't hide a row because the catalog query ignores `is_active`.
3. The code needs no rollback: it is inert without the rows.

**Apply-day checklist** (each step needs the owner's go-ahead):
1. Merge this PR after CI and Codex are clean, then confirm the production deploy.
2. Confirm both sha256 values above on `main`.
3. Rerun the preflight; stop on anything but FRESH.
4. `apply_migration` with the pending file's exact content.
5. Verify: 170 rows, 56 Bodyweight, md5 `37a03cead5e0d6a2bdb7693f21745ac6`, the ten rows byte-exact, and
   41 equipment-free ids resolving to active rows. Then check search, Swap and an equipment-free session
   against the 170-row expectations.
6. Follow-up PR: move the file into `supabase/migrations/` under its applied version.

## 10. Release record (2026-12-04)

Owner approval (2026-12-04) authorized merging PR #161 and applying this migration through ten sequential
gates, stopping on any failure. All passed; none was bypassed.

| Gate | Result |
|---|---|
| 1. Reviewed commit, CI, Codex | Head `7b44ed1` (the reviewed commit), up to date with `main`; `verify` green; Codex completed with no findings |
| 2. Ready and merge | Merged as `a9f6d43` |
| 3. Deploy and 160-row compatibility | Production deployment READY; served code confirmed (new families, Brisk Walk intent, 41-id list). Deployed code on the live 160 rows: validation clean, 160/160 Swap lists as tested, 725 suggestions with none "not a replacement", equipment-free sessions inside the 38 live equipment-free rows |
| 4. Fingerprints | Migration `47623d2b…`, recovery `c4b7e5b5…`: both match; `main` tree identical to the reviewed commit |
| 5. Preflight | FRESH at 14:22:22 UTC: 160 rows, 52 Bodyweight, md5 `ddd0882c…`, none of the ten present, 0 collisions; pre-apply snapshot of the 160 rows, Program tables and user-data counts |
| 6. Apply | `apply_migration` → version `20261204142333`. The recorded statement's sha256 is `47623d2b…`, the reviewed file exactly |
| 7. Production result | At 14:23:51 UTC: 170 rows, 56 Bodyweight, md5 `37a03cead5e0d6a2bdb7693f21745ac6`. Original 160 rows byte-identical to the snapshot (`712b1ce0…`). The ten rows match the reviewed values in all 180 compared fields, all active. Programs, Program workouts and routines byte-identical; enrolments (2), workouts (225), workout exercises (1,142), sets (3,358), PRs (329), favorites (21), step-ups (0) and Routines (128) unchanged; 0 dangling exercise ids among logged exercises and 120 ids in Program and Routine data |
| 8. Deployed behaviour | On the live 170 rows: catalog validation clean; every addition resolves by name and all 24 aliases, and "calf raise", "leg curl", "leg extension", "pulldown", "treadmill walk", "db bench" still resolve to the existing exercises; 170/170 Swap lists as tested, 781 suggestions, none "not a replacement"; 41 equipment-free ids all active, equipment-free sessions never leave the list; the calf path steps Standing → Single-Leg Bodyweight Calf Raise (10–15) after two sessions at the ceiling, and Single-Leg is terminal |
| 9. Cached / open PWAs | The service worker caches only six icons (never HTML, JS or Supabase data), so a reload always pairs current code with the live catalog. A page opened earlier and never reloaded keeps its old code; checked against the live 170 rows: the #163 code works (no errors; additions offered only where the shared rule allows; Brisk Walk fails closed until its intent arrives; equipment-free sessions unaffected), and pre-#163 code shows the old Swap rule without errors and stays inside the equipment-free list. No incompatible state is possible |
| 10. Follow-up | This record, the migration moved to `supabase/migrations/`, README, roadmap, plan and history updated |

**Recovery status:** not needed. If an issue appears, the recovery script is safe only while no history,
PR, favorite, step-up, Routine or Program row references an addition; after that, correct forward.

**Outstanding:** an end-to-end mobile workout and Swap UI test on a designated test account (not a real
member's account), including the HTTP cache headers on the device.

