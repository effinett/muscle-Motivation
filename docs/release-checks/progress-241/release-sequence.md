# PR #241 release sequence

Prepared 2026-12-29, updated 2026-12-30 after #244 (app-wide colors) was merged and #241 brought up to date. Each approval covers only its own step.

| Fixed point | Value |
|---|---|
| Commit to release, once ChatGPT has reviewed it | `362629e0284ea06450befd41709998bf738ef7ec` |
| `main`, and what is live now | `4eae0396eb82b81d046df42ac8804a90e5b8a6e3` |
| Migration file (already applied) | `supabase/pending/progress_measurements_and_custom_muscles.sql`, sha256 `d0bb422d44180429607c100cb00265f05bb539ef38a91114b5a3bfe0ef9c721f` |
| Recovery file | the same name with `_recovery.sql`, sha256 `bde0308dc2757e801f8111293476511675edcb4101f9cb3581523f3a31d60edc` |
| Release check | `release-check.sql`, sha256 `ec18cc7cdb3d908dc6a05f165925d4f279bf8744ecdae4ae36a02bf7cd1d04b4` |

## 1. Migration: already applied, do not apply it again

Production lists `progress_measurements_and_custom_muscles` as version `20261229231550` (2026-12-29 23:15:50 UTC). It was
not applied from the Claude session that wrote it. Read with the connected tools on 2026-12-30:

| Checked | Result |
|---|---|
| Recorded migrations | 96: the 95 in the repository and this one |
| Thirteen new columns, types and defaults, ten 0-200 checks | As in the reviewed file |
| `delete_measurement_log(p_id, p_seen)` | The parameters of the final reviewed file. Earlier drafts had others |
| Row security | On for both tables |
| Measurement entries | 0 before (2026-12-29 00:08 UTC), 0 now |
| Live app afterwards | One measurement added, saved again and deleted, one custom exercise added, changed and deleted, all accepted |
| Database errors logged since | None |

## 2. Finish the check (read only)

These tools cannot read function bodies, the trigger, the "has a number" check, policies or table rights. `release-check.sql` does.
Whoever can run SQL on production (Effi in the SQL Editor, or ChatGPT if its connection can) runs it once, unchanged.

- Go on only if the first line says **APPLIED CORRECTLY**. **READY TO APPLY** or **STOP**: stop and send the whole result.
- Lines 20 and 21 have no earlier run to compare with. The empty table above stands in for line 20.

## 3. Undo, if ever needed

The recovery file, by itself, at READ COMMITTED (*its own approval*). It refuses once a new field is used.

## 4. Merge, which deploys (approval needed)

1. Claude: confirm again: PR head `362629e`, `main` still `4eae039`, the `verify` check green. If `main` moved, stop, bring the
   branch up to date, rerun the checks and ask again.
2. Claude: merge the PR with a merge commit pinned to the reviewed commit. GitHub refuses if the head changed.
3. Claude: confirm that the production deployment is of the merge commit and succeeded.

## 5. Check the live app on the iPhone

Close and reopen the app, then on Progress:

- old measurements are still there, arms and thighs under "No side"
- log a left and a right arm, switch to centimeters and back
- log a calf, correct it, delete only that one, then delete a whole test day
- choose a muscle for a custom exercise, and see Training count it
- front and back, Measurements and Training, then a quick look at Home, Train and Nutrition

**Undo:** revert the merge (*its own approval*). Leave the database: new values stay stored and return with the app.

## 6. Record it

A follow-up draft PR: move the migration to `supabase/migrations/` as `20261229231550_progress_measurements_and_custom_muscles.sql`, update
`current-schema.sql`, `supabase/README.md`, the release plan and the four tests that count migrations.
