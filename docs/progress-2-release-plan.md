# Progress 2.0 release plan

Status: **Track A is released.** The database change was applied on 2026-12-29 as `20261229231550`, and the app followed on
2026-12-30 (PR #241, merge `873edb5`). Its steps stay here as the record. **Do not apply it again.** Track B is prepared and not
applied. Every step marked *Owner* needs its own approval. Neither track needs the other.

## Track A: measurements, sides and custom muscles

Database change: `supabase/migrations/20261229231550_progress_measurements_and_custom_muscles.sql`. It adds thirteen empty columns and
their checks, and a guard against deletes from an older app version (below). It copies nothing into a side, changes no
row, policy or existing grant, and gives up after five seconds rather than hold up a busy table.

| Combination | Works | What is missing |
|---|---|---|
| Live app, new database | Yes | Nothing. It never sees the new columns |
| New app, old database | Yes | Forearms, calves, sides and "Choose muscles" are hidden |
| New app, new database | Yes | Nothing |

### Release

1. **Before.** Run both checks on the final file. All must pass.
   `bash benchmarks/test-progress-migration.sh` and `bash benchmarks/verify-progress-migration-full.sh`
2. **Read production** (*Owner*, read only) and keep the answer:

   ```sql
   SELECT count(*) AS entries, count(arm_in) AS arms, count(thigh_in) AS thighs,
          md5(string_agg(concat_ws('~', id, logged_on, waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in, note), '|' ORDER BY id)) AS fingerprint
     FROM public.measurement_logs;
   SELECT count(*) AS exercises, md5(string_agg(concat_ws('~', id, name, archived_at), '|' ORDER BY id)) AS fingerprint FROM public.user_exercises;
   SELECT conname FROM pg_constraint WHERE conrelid = 'public.measurement_logs'::regclass AND conname = 'measurement_logs_any_site_check';
   ```

   The last line must return one row. If not, stop: the database is not the one this was tested on.
3. **Apply the migration** (*Owner*) with `apply_migration`, name `progress_measurements_and_custom_muscles`, the file
   unchanged. Expected notice: `applied`. A lock timeout means nothing happened: try again in a minute.
4. **Check at once.** Run step 2's first two queries again: the same counts and fingerprints. A difference is fine only
   if someone saved in between. Then confirm every new column is empty:

   ```sql
   SELECT count(*) FROM public.measurement_logs WHERE COALESCE(forearm_in, calf_in, arm_left_in, arm_right_in,
     forearm_left_in, forearm_right_in, thigh_left_in, thigh_right_in, calf_left_in, calf_right_in) IS NOT NULL;
   SELECT count(*) FROM public.user_exercises WHERE muscle_kind IS NOT NULL OR primary_muscle IS NOT NULL OR secondary_muscles <> '{}';
   ```

   On the live app, log a waist measurement and add a custom exercise.
5. **Merge the app** (*Owner*). Merging deploys. Then on an iPhone: log a left and a right arm, switch to centimeters,
   choose a muscle for a custom exercise, and check the old measurements still show under "No side".
6. **Record it** in a follow-up pull request: move the file into `supabase/migrations/` under the version the database
   gave it, update `supabase/schema/current-schema.sql` and `supabase/README.md`, and raise the count of applied migrations in
   the four tests that record it (`node --test` names them; they fail until then on purpose). Tests that read this
   file's SQL find it in either place. The two scripts of step 1 start from the recorded schema. Since
   this step they first go back to the older structure with the recovery file.

Steps 3 and 5 may also happen the other way round or days apart. The app checks which database it has on each load.

### Rollback

| Situation | Do this | Effect on data |
|---|---|---|
| The app misbehaves | Revert the merge (*Owner*). Leave the database | None. New values stay stored and return with the app |
| The database change is unwanted and **nobody used it** | Run `..._recovery.sql` (*Owner*), in an ordinary READ COMMITTED transaction. It refuses any other | None. The database is exactly as before |
| The database change is unwanted and someone used it | Do **not** remove it. Recovery refuses. Fix forward | None. Removing it would delete what people logged |

### While two app versions are around

**The risk.** The app that is live today shows seven measurements. Its Delete removes the whole day, so it would also
remove a calf or a left arm it never showed, without a warning.

**The guard.** The database now decides. On a delete that comes straight from a signed-in person, an entry that holds a
newer measurement is kept: the seven old values and the note go, the newer ones stay. The new app shows everything, so
its Delete asks for the whole day through one small function, `delete_measurement_log`. The function gets the entry as the
person was shown it, locks the row and compares. If another device changed anything, it deletes nothing and the app asks
again with the new numbers. If the function cannot be reached, nothing is deleted. Deleting an account, and the
server, work as before. Both functions run with the person's own rights, so nobody can reach another account's entry.

| The old app does this | What happens |
|---|---|
| Deletes a day with only old measurements | Deleted, as today |
| Deletes a day that also has a calf or a side | The old numbers and note go. The calf or side stays |
| Deletes a day that only has new measurements | Nothing. It keeps showing that day as an entry without numbers |
| Saves over, or empties, a day with new measurements | The new ones stay |

**How long.** App pages are never cached by the service worker, so a phone gets the new version the next time it opens
or reloads the Progress page. The guard is for a page that was left open, and for going back after a rollback of the
app: the new values then stay safe however long the old app runs.

## Track B: five helper muscles

Database change: `supabase/pending/catalog_secondary_muscles.sql`. It refuses to run until catalog Release 4 is live.

1. Release 4 is approved and applied on its own plan (*Owner*).
2. `bash benchmarks/test-catalog-secondary-muscles.sh` passes.
3. Apply `catalog_secondary_muscles` (*Owner*). Expected notice: `corrected the helper muscles of 5 exercises`. If it says
   an exercise changed since the reviewed read, stop, read the catalog again and review the difference.
4. In one pull request, refresh `benchmarks/exercise-fixtures.js` and the Program review baselines.

**Rollback:** `catalog_secondary_muscles_recovery.sql` puts the five lists back, also after later catalog releases. It refuses
if one of the five was relabelled since. Nothing a person logged is touched either way. Release 4's own recovery no longer works after step 3.

## What was proven, and what was not

- On disposable PostgreSQL 16 and 17.12: the change on its own (178 checks), against the whole recorded schema (25 checks), and
  the five labels (22 checks). The second one compares all definitions, all old values in 29 tables, and what signed-out,
  owner and other-account visitors may do, before, after and after recovery. It fails on a deliberately broken migration.
- **Known, not part of this change:** body weight (`weight.js`, live today) still saves and deletes a weigh-in without comparing it
  first, so a correction made on another device at that moment can be lost.
- **Production:** the owner's independent reviewer ran the read-only release check after the change: applied correctly.
