# Representative food-label validation — PR #185

Reviewed 2026-12-06 against the named primary sources below. These examples are
small, deliberately selected checks, not a representative statistical survey
or proof that all provider data and saved-food histories are safe. Product
formulations and public pages can change; current physical packages remain the
source for a particular item.

| Case | Evidence and result |
| --- | --- |
| Alcoholic beer, no alcohol grams | [Heineken Original US](https://cms2.heineken.com/us/en/our-beers/heineken-original/) reports 142 kcal, 2 g protein and 11 g carbohydrate per 12 fl oz with 5% ABV; the validator accepts the macros without inventing alcohol grams. The [Trinidad/Tobago label](https://www.heineken.com/tt/en/our-products/the-can) also passes. |
| Spirits, no alcohol grams | [USDA 80-proof spirits](https://www.ars.usda.gov/is/np/NutritiveValueofFoods/NutritiveValueofFoods.pdf) lists 97 kcal per 42 g, zero protein and fat. A liquid panel with no alcohol value passes; explicitly reporting zero alcohol or a solid classification fails. A reported 33.4 g alcohol per 100 g also passes. The missing-field scenarios intentionally remove or set a field; they are not claims about the source's complete data. |
| High-fiber label | [Quest Chocolate Chip Cookie Dough](https://www.questnutrition.com/products/chocolate-chip-cookie-dough-protein-bar/1000) lists 190 kcal, 21 g protein, 22 g carbohydrate, 12 g fiber, 6 g sugar alcohol and 9 g fat per 60 g. The scaled panel passes. |
| High-fiber USDA food | [USDA SR27 cooked black beans, NDB 16015](https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR27/reports/sr27fg16.pdf) supplies 132 kcal, 8.86 g protein, 23.71 g carbohydrate, 0.54 g fat and 8.7 g fiber per 100 g. Its USDA-computed panel passes. |
| Known inaccurate mayonnaise | Existing tests reject quarantined USDA identity through search, scanner, caches and reuse, prevent partial AI writes, and preserve history. The verified SR Legacy replacement passes and portion conversions are tested. |
| Older definitions and GTIN | Existing tests cover stored favorites, recents, quick-add and saved meal records with known identity, preserving old logged history. Records that never retained the quarantined GTIN or other identifying provenance cannot reliably be recognized without guessing; do not claim their quarantine is enforced. |

**Limits:** [USDA](https://fdc.nal.usda.gov/GBFPD_Documentation/) says missing
nutrients are not necessarily zero. The bounded liquid allowance is a
plausibility heuristic, not evidence that a liquid contains alcohol: an
incomplete nonalcoholic liquid panel can pass the same check. A no-alcohol
value can also remain within ordinary rounding/tolerance for some low-energy
beers; the paired spirits case demonstrates the branch rather than asserting
all such panels reject. The system does not validate the physical label,
authenticate a provider, retroactively repair missing identities, or guarantee
nutrient accuracy. Bounded enrichment may fail to recover omitted serving
information; reject or surface uncertainty rather than fabricate it. The
manufacturer's Quest test exercises only the data supplied to the panel rule,
not a live provider response.

**Community identity change awaiting review:** The previous normal save path
dropped Open Food Facts provenance and GTIN and created name-based reusable
foods. This branch instead carries community identity in logs, favorites and
saved-meal replay, and avoids creating an identity-free `foods` definition.
This means a new community food does not appear in the `foods`-based quick-add
chips; it can appear in log-based recents and favorites. Existing identity-free
copies cannot be reconstructed reliably. The checked-in schema permits the
columns used; confirm the isolated database's actual source constraints and
run end-to-end storage validation before release. Independent review must assess
all persistence and replay paths.

The checked-in `supabase/schema/current-schema.sql` defines `food_logs.source`
and `user_food_favorites.source` as text and shows no source-value check for
either; `saved_meals.items` stores JSON and `foods` is not written for these
entries. The tracked favorites and food-source migrations likewise add no
source-value check. This is repository evidence, not proof of current production
schema. Before release, inspect current table columns, check constraints, RLS
policies and non-internal triggers for `food_logs`, `user_food_favorites` and
`saved_meals` via read-only metadata queries; verify that `off` is accepted and
that no trigger rewrites provenance. Reproduce those constraints in disposable
PostgreSQL and test actual writes/replays under a non-owner authenticated role.
Do not use production writes for this check.

**Disposition:** Review #159 and #185 together as one integration against
current main, including a fresh independent review of the final combined commit
and isolated storage validation of community-food identity handling above.
Do not merge #159 separately. This evidence does not authorize merging or prove
any production data or device flow. Full verify and current CI must pass on the
actual combined PR head.
