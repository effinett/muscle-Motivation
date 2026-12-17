# Adaptive Programs — #182 reconciliation (WP6, 2026-12-17)

> **Status: RECONCILIATION RECORD AND RECOMMENDATION. Nothing was merged, closed, applied or replayed.**
> Every number below comes from the repository. Production facts are **historical evidence**: the owner's
> handoff (aa) on #179 and the release records. No fresh production read was made for this record,
> because this session has no production access. Treat each production row as "last recorded".

## 1. Three programming states, not two

`generate()` in `benchmarks/muscle-gain-home.js` was hashed as the sha256 of `JSON.stringify(generate())`.
The p5_4 file is `supabase/pending/phase_439h_p5_4_muscle_gain_home_variants.sql`, hashed as raw bytes.

| Where | Commit | `generate()` sha256 | p5_4 SQL sha256 | Meaning |
|---|---|---|---|---|
| `main` | `b7fe6e9` | `816941a1e3c1e606…2280` | `1c2ebbb24bfaa986…810c` | Programming from before revision 4. The p5_4 file is the older payload, marked "must NOT be applied". |
| #177 `feat/adaptive-rev4-default` (open, unmerged) | `e4a8c70` | `ff253323d7673c56…` | `c2dba8de0eedd11b…` | Revision 4 ("never over the selected length") as the default. It has 2 commits that main lacks. |
| #182 `fix/rev4-hamstring-coverage` (draft, base #177) | `c934efc` | `6fa52db0ce612f3c…534f` | `1b5bfc1325df176a…5b35` | The owner-approved programming (2026-12-07 at `7350b1b`), with 22 commits beyond #177. |
| Production (last recorded) | migration `20261210212809` | — | `1b5bfc1325df176a…5b35` | Per handoff (aa): 13 private home Routines and 13 variant mappings. |

**Represented.** The applied p5_4 equals #182's file byte for byte. #203's read-only fixture
`benchmarks/muscle-gain-home-applied-p5_4.json` holds the 13 rows from #182's `rows()`. Rebuilding the SQL
from those rows reproduces `1b5bfc13…` exactly.

**Engine support.** #203 carries #182's `program-variants.js` support for `sessionPlans` and
`experiencePlans`, through `c9c5ee8`. Main does not have that support yet.

**Not represented on main:**
- the generator, fixtures and tests that produce the approved programming, from #177 and #182;
- the engine support above, which reaches main only when #203 merges.

**Consequence.** On main, "the programming hash is unchanged" means **main's** pre-revision-4 generator is
unchanged. The 2026-12-17 reports on #203, #214 and #216 used that wording. It is true, but it is not the
approved programming. Those reports should be read that way; the phrase "approved programming" is corrected
here. Runtime behaviour does not depend on the generator: with the flags on, Routines come from the
database rows, and #203's tests pin the applied rows. The real risk is a future regeneration from main,
which would rebuild stale SQL.

## 2. Applied migrations whose files never moved

`supabase/README.md` says a pending file moves into `migrations/` with its applied version once applied.
Five applied files have not moved. `migrations/` stops at `20261205231336` (88 files).

| Applied version | File in `pending/` today | Hash on main | Matches the applied text? |
|---|---|---|---|
| `20261210183917` catalog release 3 | `phase_439h_home_catalog_additions_3.sql` | `8a87219b…` | yes (release-3 record) |
| `20261210192956` p5_1 | `phase_439h_p5_1_program_routine_variants.sql` | `7d4feb78…` | yes (phase 5 approval record) |
| `20261210193146` p5_2 | `phase_439h_p5_2_profiles_equipment.sql` | `99a31f29…` | yes |
| `20261210193455` p5_3 | `phase_439h_p5_3_routine_read_policy.sql` | `a7489f1f…` | yes |
| `20261210212809` p5_4 | `phase_439h_p5_4_muscle_gain_home_variants.sql` | `1c2ebbb2…` | **no.** The applied text is `1b5bfc13…`, from #182. |

`schema/current-schema.sql` and the README's count of 88 also predate these five migrations.

**Stale-SQL conflict.** On main, the only p5_4 file is the payload that must never run. Its guard would
abort against the applied state, but it must not be offered as the record of what was applied. It is
never replayed. No applied migration is edited, because none of these files is under `migrations/` yet.

## 3. Verdict and recommendation

**Verdict: supersede #177 and #182 with one selective PR from current main. Do not merge either one as
it stands.** Both branch from `1f3e193` (#175). Since then, main has changed eight of the files #182
touches: the roadmap, four adaptive-programs docs, `architecture.md`, `muscle-gain-home.test.js` and
`program-variants.js`. #182 also carries large documentation changes that later records replace.

The selective PR (needs Effi's approval before it is opened as a change to `supabase/`):

1. **Port the code.** Bring over the generator, fixture and test changes of #177 and #182 only:
   `benchmarks/muscle-gain-*.js`, `muscle-gain-home.test.js`, `muscle-gain-mixed-week.test.js` and
   `phase5-storage.test.js`. `program-variants.js` arrives with #203, which should merge first.
2. **Gate it.** `generate()` must give `6fa52db0…534f`, and the builder must reproduce `1b5bfc13…`
   byte for byte. This is a regeneration check only. No SQL is run anywhere.
3. **Record applied history.**
   - Add `migrations/20261210212809_phase_439h_p5_4_muscle_gain_home_variants.sql` with exactly the
     `1b5bfc13…` bytes.
   - Move the four other applied files to their versions.
   - Delete main's stale `1c2ebbb2…` pending p5_4. Deleting a file needs approval.
   - Update `schema/current-schema.sql` and the README count, following the README's own procedure.
4. **Add a fresh read-only check** before that PR is merged. The owner or the cloud validation
   handoff runs it; Claude Code does not.
   - Read `supabase_migrations.schema_migrations` for the five versions and their stored statements.
     Compare them the way handoff (aa) did: ignore outer comments and the optional final terminator.
   - Name the history entry that is missing from the repository (see discrepancy 5).
   - Read the 13 variant rows of `program_routine_variants`.
   - Compare those rows with `benchmarks/muscle-gain-home-applied-p5_4.json`.

   Until that read is done, the production column above stays "last recorded", not verified.
5. **Close #177 and #182** only when Effi chooses to, after the selective PR merges. This record does
   not close them.

A full merge of #182 is rejected because it would reintroduce stale documents and conflict in eight
files. Closing #182 without a port is rejected because it would lose the only source of the approved
programming in the repository.

## 4. Discrepancies reported

1. Main's generator is pre-revision 4 (`816941a1`), not the approved programming (`6fa52db0`).
2. Main's pending p5_4 (`1c2ebbb2`) differs from the applied text (`1b5bfc13`).
3. Five applied migrations are not in `migrations/`, and the schema snapshot predates them.
4. `docs/adaptive-programs-phase5-approval.md` and `docs/ROADMAP.md` still say "p5_4 is NOT applied" and
   "Phase 5 storage: PREPARED, NOT APPLIED". The handoff (aa) records all four as applied; both documents
   are corrected in this change.
5. Handoff (aa) counts **94** production history entries after p5_4. The repository has 88 in
   `migrations/` plus the 5 above, which makes 93. One applied entry is not identified in the repository.
   The fresh read in §3.4 should name it.
