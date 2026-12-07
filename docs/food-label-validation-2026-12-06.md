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

**Open disposition blocker — newly logged community food:** The normal save
path deliberately drops Open Food Facts provenance and GTIN before saving it as
manual, including the name-based reusable food definition. This is ongoing,
not limited to old records: a later GTIN quarantine cannot reliably identify
such newly saved copies. `foods` has no GTIN field, so retaining it only in the
log would not secure every reuse path. Resolve or explicitly accept the gap
after examining log, reusable-food, favorite and saved-meal identity together;
do not mislabel community food as USDA. The characterization test documents the
current behavior and is not evidence that the behavior is acceptable.

**Disposition:** Review #159 and #185 together as one integration against
current main, including a fresh independent review of the final combined commit
and disposition of the community-food identity blocker above.
Do not merge #159 separately. This evidence does not authorize merging or prove
any production data or device flow. Full verify and current CI must pass on the
actual combined PR head.
