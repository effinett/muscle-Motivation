# Pending migrations (not applied)

SQL here has been prepared and reviewed but **has not been applied to production**. It is kept out
of `supabase/migrations/`, which records only migrations that have been applied.

| File | What it does | Status |
|---|---|---|
| `phase_439g_glute_builder_length.sql` | Glute Builder: new content for the scheduled workouts and a `length_plan` for the 10 scheduled session names (Phase 4.3.9G) | Rollback-validated against production 2026-11-30; waiting for owner approval to apply |
| `phase_439g_glute_builder_length.validate.sql` | The same body, then hash checks of every stored value, then an error that always rolls everything back | Run 2026-11-30: `10 plans stored, mismatches: []` |

Both files are generated from `benchmarks/glute-builder-duration-fixtures.js` by
`node benchmarks/glute-builder-sql.js`. A test in `workout-duration.test.js` fails if either file
drifts from the fixture.

**After it is applied:** apply it through `apply_migration`, record it in `supabase/migrations/`
with its version, delete it from this folder, and then merge the `schedules.js` 2- and 3-day change.
That change must merge after the apply. Otherwise the 2- and 3-day weeks would point at the old
Full Body Glute, which is a copy of Glute A.
