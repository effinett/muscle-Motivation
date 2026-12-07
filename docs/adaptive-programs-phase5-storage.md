# Adaptive Programs — Phase 5 storage package (Muscle Gain home pilot)

> **Status: PREPARED, NOT APPLIED (2026-12-06).** Roadmap 4.3.9H phase 5, plan §3.6. Owner decisions
> 2026-12-06: the home Routines are inserted **private**; access rules are proven on an **isolated test
> database**; entitled, non-entitled and unauthenticated access are tested; existing gym workouts stay
> unchanged. Each migration needs its own approval, in order. Nothing is published or activated, and
> nothing reads these rows until phase 6 (behind a flag).

## 1. The four migrations, in order

| # | File (`supabase/pending/`) | What it changes | What it never touches |
|---|---|---|---|
| p5_1 | `phase_439h_p5_1_program_routine_variants.sql` | New table `program_routine_variants` (one row per gym session × setup: the stand-in Routine, its length plan and slot spec). Read: an entitled member (the same rule as `program_routines`) **and only once the linked Routine is published**, so the mapping never exposes unpublished workout content (§1b). No client writes; no anonymous access. Adds one private helper, `mm_private.platform_routine_published(uuid)` | Every existing table, row and policy |
| p5_2 | `phase_439h_p5_2_profiles_equipment.sql` | New nullable column `profiles.equipment text[]`, no default. Every value starts NULL, which keeps today's behaviour. NULL and an empty array are different answers (§1a) | Every existing value |
| p5_3 | `phase_439h_p5_3_routine_read_policy.sql` | `workout_templates_select` keeps today's read path unchanged and gains one more, through the variant table, with the **same** conditions (platform Routine, published, purchase or membership) | Every row; the other three Routine policies |
| p5_4 | `phase_439h_p5_4_muscle_gain_home_variants.sql` | Inserts the 13 home Routines (**private**, author = the platform author of the 16 gym Routines) and 13 variant rows | Every existing Routine and program session: fingerprinted before and after in the same transaction; any change aborts |

Each file is replay-safe: run again, it verifies and changes nothing. Each refuses to run out of order
(p5_3 and p5_4 need p5_1; p5_4 needs p5_3). p5_3 refuses if today's policy differs from the text read on
2026-12-06; p5_4 refuses a partial or diverged state, a Program or session that is not as reviewed, or
an exercise that is missing or inactive (51 referenced, all in the 177-exercise catalog).

**Recoveries** (never run automatically; owner approval only), in reverse order 4 → 3 → 2 → 1:
p5_4's removes exactly the 26 rows, only while every home Routine is still private and no workout was
started from one; p5_3's restores today's policy text exactly; p5_2's drops the column only while no
profile has a value; p5_1's drops the table only while it is empty and no policy reads it.

**Every file is one `DO` statement** (owner review 2026-12-06), so each one commits or rolls back as a
whole: a failure part-way through leaves nothing behind. Each begins with dependency checks (the tables
and functions it relies on exist) and ends by verifying what it owns.

### 1a. `profiles.equipment`: NULL is not the same as an empty array

| Value | Meaning | Phase 6 behaviour |
|---|---|---|
| `NULL` | Not set. Every existing profile, and anyone who never opens the checklist | Keep today's rule: derive the setup from `profiles.gym_access`, exactly as now |
| `'{}'` (empty array) | The person has said they own **no equipment** | Equipment-free setup. Never treated as "not set" |
| `'{dumbbells,…}'` | The items they own | Setup from the items |

The column comment records this contract, and `program-variants.js` must keep it in phase 6:
`normalizeInventory` maps both `null` and `[]` to no items, so the caller has to test for NULL **before**
normalizing. p5_2's recovery counts an empty array as a saved answer and refuses to drop the column while
any profile has one.

### 1b. Unpublished content cannot leak through the variant table

`slot_spec` and `length_plan` contain exercise rows: they are workout content. The read policy on
`program_routine_variants` therefore requires the linked Routine to be a **published** platform Routine
as well as the member's entitlement. That check runs in `mm_private.platform_routine_published(uuid)`,
a `SECURITY DEFINER` function in a schema the API does not expose; `anon` has no access to the schema or
the function. It exists so the two read policies (Routines read variants; variants read Routines) never
recurse into each other. While the home Routines are private, an entitled member reads **0** variant
rows; after a simulated publication on the test database, 13.

### 1c. What every guard pins

| Check | p5_1 | p5_3 | p5_3 recovery | p5_4 |
|---|---|---|---|---|
| `workout_templates_select` expression is exactly the reviewed text (before, or complete after) | | ✓ | ✓ | ✓ |
| Exact policy **set** on `workout_templates` (4 policies) and `program_routines` (1): names, command, permissive mode and roles. Any extra, missing, restrictive or re-targeted policy aborts | | ✓ (before and after) | ✓ (before and after) | ✓ |
| RLS enabled on `workout_templates` and `program_routines` | | ✓ | ✓ | ✓ |
| Variant table: exact columns, RLS on, exactly one policy with the reviewed text, command, mode and roles | ✓ | ✓ | | ✓ |
| Grants: on the variant table, `authenticated` SELECT only and nothing for `anon`; the helper is `SECURITY DEFINER`, executable by `authenticated`, not by `anon`, and `anon` has no usage on its schema | ✓ | ✓ | | ✓ |

Grants on the existing tables (`workout_templates`, `program_routines`, …) are not changed by any file.
In production `anon` and `authenticated` hold Supabase's default table privileges on them; row-level
security is the boundary, which is why the guards pin RLS and the exact policy sets.

**File fingerprints (sha256):**

| File | sha256 |
|---|---|
| p5_1 | `7d4feb78575a8ec1c32e9328e5c5459743c5b450f23a78532b0b6fadd444434a` |
| p5_1 recovery | `ef2b86286381bab67dac8f5f2cfbd679c5d8ef3c2691072b0d00ebf871c4169d` |
| p5_2 | `99a31f29058c4287b0fe954ca5de9760536b50627700841a509a3a9879489d10` |
| p5_2 recovery | `e7c6b0e3be38a6aa098a0011ce34d843285d2a3ea8b3d617124522d3c2ede197` |
| p5_3 | `a7489f1fa725e48f9c4e9c927a5a25654c70e8c212e27209a159396b5c761734` |
| p5_3 recovery | `b0e1fdbb22956fe8d15a2683e1e67eb4bbf7ec5028261787f448260e47a115aa` |
| p5_4 | `1b5bfc1325df176afe33e5b236da9adb464be95de9d81c2a04225050ff1e5b35` (current candidate; the earlier revision 4 fingerprint `ab945106…` is historical) |
| p5_4 recovery | `5e16c38b7a4e1f8b85a022167a179ee3f65247c21294c80f3871a3dc4c6d8dc4` |

Generated by `benchmarks/build-muscle-gain-home-phase5.js` from `benchmarks/muscle-gain-home-phase5.js`
(production ids read 2026-12-06) and the reviewed Phase 4 draft (`benchmarks/muscle-gain-home.js`).
`phase5-storage.test.js` fails if any file differs from a fresh build.

## 2. Historical isolated test database (2026-12-06): 94 / 94 checks pass

These results concern an earlier p5_4 fingerprint and do not validate the current regenerated file.
Current isolated PostgreSQL/RLS validation remains blocked on the verified fixture and manifest.

`benchmarks/test-phase5-access.sh` builds a disposable local database with production's table shapes,
production's exact policy text, the exact 177-exercise catalog, Muscle Gain's real program and session
ids, synthetic Routines and **synthetic people only** (no customer data). It runs the **unmodified**
pending files.

| Area | Result |
|---|---|
| Order | p5_3 and p5_4 before p5_1, and p5_4 before p5_3, each abort with a clear message |
| Apply and replay | p5_1 → p5_4 apply; running each again changes nothing (p5_3 and p5_4 report REPLAY) |
| Gym unchanged | Muscle Gain's 16 sessions and Routines byte-identical before and after |
| **While private (as inserted)** | Author: 13 home Routines (own rows). Member, Program buyer, other-Program buyer, free user, lapsed member: **0**. Signed out: **0** |
| Gym access unchanged | Member 16, Program buyer 16; other-Program buyer, free, lapsed, signed out: 0 |
| Variant rows while private | Member, buyer, author: **0** (no `slot_spec` or `length_plan` readable); other-Program buyer, free, lapsed: 0; signed out: **no access at all**, and cannot call the helper; members cannot write |
| **Publication simulated (test database only)** | Member 13 and buyer 13 home Routines through the new path, and 13 variant rows with their slot specs; other-Program buyer, free, lapsed, signed out still 0; gym still 16 |
| Recovery | Refuses while published, while a workout used a home Routine, and out of order; then 4 → 3 → 2 → 1 restores the exact starting state (policy text, every Routine, gym fingerprint, no table); each recovery is replay-safe |
| Policy safety | p5_3 aborts on a policy that differs from the reviewed text. Replay, p5_4 and the p5_3 recovery accept only the **complete** reviewed post-p5_3 policy text, so a drifted variant path (e.g. without `visibility = 'published'`) is refused and the private Routines can never be exposed through it |
| Neighbouring policies, mode, roles, grants | Each refused, with nothing changed: an extra permissive or **restrictive** Routine policy; the read policy re-targeted to `anon`; an extra `program_routines` policy; RLS off; a write grant or an `anon` read grant on the variant table; the helper executable by `anon`; an extra variant policy. Once restored, p5_3 applies |
| Transactions | p5_1 failing at its last step (index name taken) leaves no table, helper or schema behind; p5_1 without `set_updated_at()` and p5_2 over a wrongly typed column refuse with nothing changed |
| NULL vs empty array | `'{}'` is stored as an answer, distinct from NULL; the column comment states the contract; p5_2's recovery refuses while anyone answered "no equipment" |
| How refusals are checked | Every refusal is asserted, not just printed: it must be an error naming the reason **and** leave Routines, profiles, every policy (with its command, mode and roles), columns, grants, RLS flags and the helper byte-identical. Replays must change nothing. A deliberately broken guard (scratch copy only) makes the run fail, so the checks can fail |

The publication step is simulated **only** in the test database, to prove the read path works when the
owner later approves publication. Production stays private.

## 3. Approvals needed, one at a time

1. p5_1 (new table) · 2. p5_2 (new column) · 3. p5_3 (policy change) · 4. p5_4 (private data).
Each is re-checked against production (read-only preflight) immediately before it is applied, and
verified afterwards. **Not part of phase 5:** publishing the home Routines, any page reading them,
the equipment checklist in Profile, and activation; those are phases 6–8, each with its own approval.
