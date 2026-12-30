# Exercise picker and custom muscle review

Train searches the loaded catalog locally. The original resolver controls identity. The picker can suggest a spelling correction, metadata match or nickname without selecting or saving it. A complete name or alias takes precedence. Eligible ties can use profile equipment when loaded, favorites and recent lifts. Session restrictions and manual filters still control eligibility.

The custom button sits below the results. Its form offers close catalog options and an optional muscle picker. Choosing an existing lift uses the normal selection path. Creating a distinct exercise remains possible.

In Train → Workouts → My Exercises, expand **Review muscle suggestions**. Check individual proposals before applying them. The list covers active, unclassified customs with specific matches. Ambiguous or skipped names can be edited individually. Review assigns muscles only, preserving custom IDs and workout rows. Each update checks owner, id, unchanged name, active status and an empty classification. On failure the batch stops and reports the saved count. Reload before retrying. Progress computes the new totals on next load.

For local QA, exerciseSearchStats() returns tab-only counters for searches idle for 600 ms, spelling suggestions by catalog ID, empty results, weak matches and newly created customs. No typed names, account identifiers, uploads or persistent tracking. These counters cannot identify missing exercises across accounts.

Run node --test exercise-intent.test.js with the offline catalog. Check the picker on a phone with the keyboard open, search “benchpres”, choose Bench Press from the custom dialog, and confirm only the built-in exercise is added. Test batch approval with synthetic exercises in an isolated environment.

## Optional Progress preview

Progress → Training → Preview exercise matches recomputes the current view in memory. The map caption identifies the preview. Expand Matched exercises to compare logged names with the proposed catalog matches. End match preview or reload to return to saved classifications. The preview uses the matching and accounting modules from PR #248. Leave that separate proposal unmerged when adopting this integration.

Only a prior unambiguous member choice or a unique high-confidence name or alias is eligible. Unresolved IDs stay unresolved. Spelling and related-lift search results never determine historical assignments. A catalog alias can still represent a different variation from what the member meant. Confirm permanent muscle choices separately in My Exercises. The preview does not merge exercise histories, write to storage or change progression.

Use synthetic history for verification. Include a catalog alias, conflicting classifications, an unknown ID, a misspelling and a completed warm-up. Check the preview and reverse it. Confirm original counts and names return. Check mobile keyboard scrolling and touch targets before release.
