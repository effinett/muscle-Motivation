# Swap suitability: audit and proposal (roadmap §10.16)

**Status:** audit and proposal 2026-12-03; **direction approved 2026-12-04**; implementation in review
(§8). No data or production change. Prompted by the 4.3.9H phase 3 dry run (`docs/adaptive-programs-phase3-dry-run.md` §6, PR
#161), where the owner judged Band Leg Extension for a squat and Slider Leg Curl for a deadlift not to be
acceptable swaps. The catalog migration is held until this is addressed.

Owner principles (2026-12-03): an exercise training the same muscle is not automatically a suitable
replacement; Swap should distinguish direct replacements from less equivalent alternatives; alphabetical
order is only a final tie-breaker between genuinely comparable exercises; no rewrite of Swap and no
widening of Phase 3.

## 1. How Swap decides today

`exercise-substitution.js` (4.3.6I), used by the Swap sheet in `workout.html` for a live workout and for a
Routine draft:

1. **Two hard gates:** the same primary muscle group (Chest/Upper Chest, Back/Lats, Shoulders/Front
   Delts, Biceps/Brachialis and Abs/Core are merged) and the same tracking class (reps, time, distance).
2. **Tiers:** a candidate with the same `movement_pattern` goes to **Best matches** ("Same movement"),
   anything else to **Other options** ("Same muscle · Different movement"). Up to 5 + 4 are shown.
3. **Score within a tier:** same family +40, same force +12, same equipment +10 (or same load style +4),
   same laterality +6, shared secondary muscles +2 each (max 6), same/near difficulty +4/+2, same
   tracking type +5. **Ties are broken by name.**
4. The only caller constraint today is the equipment-free Program filter (Bodyweight Foundations,
   Bodyweight Fat Loss). A swap keeps the original's sets, reps and rest; load is never copied.

## 2. Audit against the eight criteria

Measured over every Swap list in today's 160-exercise catalog (1,027 suggestions), with no candidate
filter, as a gym member sees them. Script output is reproducible from the repository fixtures.

| Criterion | Considered today? | Finding |
|---|---|---|
| Actual equipment availability | **No** (Program-level equipment-free filter only) | 652 of 1,027 suggestions use different equipment from the source. Fine in a gym; at home Swap can offer a cable or machine exercise. The adaptive engine's `canPerform` exists but is not connected (planned for 4.3.9H phase 6) |
| Movement pattern | Partly | Tiers follow `movement_pattern`, but `isolation` and `core` are catch-alls, so 61 "Same movement" suggestions are different movements (Lateral Raise → Front Raise, Cable Kickback → Hip Abduction) |
| Primary and secondary muscles | Yes | Primary group is a hard gate; secondary overlap adds a little score |
| Compound vs isolation | **No** | **251 of 1,027 suggestions (24%) cross between a compound lift and an isolation exercise, in 83 of 160 lists**: Barbell Back Squat → Leg Extension, Romanian Deadlift → Leg Curl, Bench Press → Pec Deck, Tricep Pushdown → Dips. They appear under "Other options" |
| Comparable training stimulus | No (beyond the rows above) | Follows from the compound/isolation gap and the catch-all patterns |
| Difficulty and experience | Weak (score only) | 14 suggestions jump from beginner to advanced; the person's experience is not an input |
| Progression potential | No | A swap keeps sets and reps; the progression path or load history of the new exercise is not consulted |
| Workout duration | No | Rest is carried over unchanged (a 3-minute squat rest on a leg extension). Time-tracked exercises are excluded by the tracking gate |
| Alphabetical tie-break | Used heavily | **In 76 of 160 lists the alphabet, not suitability, decides which candidates make the cut**; 354 adjacent shown pairs are ordered by name alone. Push-Up → Dumbbell Floor Press over Dumbbell Press (after the catalog additions) is one instance |

**The 61 lists the catalog additions change** (PR #161 §6, after the curated-family fix): of 68 new
suggestions, 26 are direct (same family), 9 close (same pattern), 7 related (squat ↔ lunge, row ↔
pulldown) and 26 are not replacements (compound ↔ isolation): Slider Leg Curl for 9 deadlift and hinge
lifts, Band Leg Extension for 8 squats and lunges, Dumbbell Pullover for 6 rows, and Dumbbell Floor Press
for 3 fly-type exercises. They follow the existing rules;
the additions did not create the flaw, they made it visible.

## 3. Do Swap and the adaptive engine share suitability logic?

**No. There are three separate rule sets**, which can drift apart:

| Rule set | Where | Used by | Decides suitability by |
|---|---|---|---|
| Swap | `exercise-substitution.js` | Swap sheet (live) | Muscle group + tracking gates, metadata score, pattern tiers |
| Relationship graph | `exercise-core.js` `getRelationships` | **Nothing at runtime** | Same family, or same compound pattern + force + region; **never shared muscle alone, never an isolation net** |
| Adaptive engine | `program-variants.js` (4.3.9H, not loaded) | Not live | Hand-authored slot options and fallbacks, equipment `REQUIREMENTS`, the equipment-free list |

Consequences: Swap can offer during a home session what the engine would never program (equipment), or a
cross-stimulus exercise no slot would accept; and nothing checks that the engine's hand-written options
are genuine replacements. The relationship graph already encodes the conservative rule the owner asked
for, but Swap does not use it.

## 4. Proposal: one shared suitability rule, minimal change

No rewrite: the gates, scoring weights and UI stay. Five changes.

**P1 — Shared suitability class** (new pure function in `exercise-core.js`, beside the family model and
relationship graph, so Swap, the engine and Coach (4.7.5) share one definition):

| Class | Rule | Swap shows it as |
|---|---|---|
| Direct | Same curated family | Best matches |
| Close | Same compound pattern and force (or, for core, mobility and rotation drills, same pattern and force) | Best matches |
| Related | Compatible compound patterns: squat ↔ lunge, horizontal ↔ vertical pull | Other options ("Different movement") |
| Not a replacement | Compound ↔ isolation; two different isolation movements; unrelated compound patterns | **Not offered**; still reachable through "Choose another exercise" |

**P2 — Difficulty cap:** never suggest an exercise two levels harder than the source (beginner → advanced).

**P3 — Tie-break before name:** within equal scores, a full-range-of-motion variant ranks above a
reduced-range one (reviewed data: Dumbbell Floor Press is reduced range). Name stays the final tie-break.

**P4 — Equipment as a hard gate where it is known:** when a session has a known inventory (4.3.9H phase 6),
Swap receives `ProgramVariants.canPerform` through its existing `candidateFilter` seam, as equipment-free
Programs already do. Gym sessions are unchanged. Already planned; listed so it uses this rule.

**P5 — Engine consistency test:** every option and fallback in the engine's slot data must be Direct or
Close to the slot's exercise, or be listed as a reviewed exception.

**Recorded, not proposed now:** progression potential (prefer candidates with a progression path) and
duration (adjust rest to the new exercise). P1 removes the swaps where the rest mismatch is worst; each
of the two is its own later decision.

## 5. Before and after

Prototype of P1–P3 run against today's 160-exercise catalog (gym view; format: Best / Other):

| Swap for | Today | Proposed |
|---|---|---|
| Barbell Back Squat | Front Squat, Dumbbell Squat, Goblet Squat, Band Squat, Hack Squat / Bulgarian Split Squat, Dumbbell Step-Up, Walking Lunge, **Leg Extension** | same Best / Bulgarian Split Squat, Dumbbell Step-Up, Walking Lunge, Forward Lunge |
| Romanian Deadlift | Stiff-Leg, Trap Bar, Conventional, Sumo, Dumbbell Romanian Deadlift / **Leg Curl, Lying Leg Curl, Seated Leg Curl** | same Best / — |
| Leg Curl | Lying Leg Curl, Seated Leg Curl / **Dumbbell Romanian Deadlift, Good Morning, Romanian Deadlift, Stiff-Leg Deadlift** | Lying Leg Curl, Seated Leg Curl / — |
| Leg Press | Hack Squat, Band Squat, Smith Machine Squat, Dumbbell Squat, Goblet Squat / **Leg Extension**, Bulgarian Split Squat, Dumbbell Step-Up, Walking Lunge | same Best / Bulgarian Split Squat, Dumbbell Step-Up, Walking Lunge, Forward Lunge |
| Lateral Raise | Band, Machine and Cable Lateral Raise, **Front Raise** / **Dumbbell Shoulder Press, Arnold Press, Overhead Press, Machine Shoulder Press** | Band, Machine and Cable Lateral Raise / — |
| Bench Press | Decline Bench Press, Incline Bench Press, Incline Dumbbell Press, Dumbbell Press, Band Chest Press / **Dumbbell Fly, Cable Fly, Pec Deck** | same Best / — |
| Push-Up | Incline, Knee, Decline and Wall Push-Up, Dumbbell Press / **Dumbbell Fly, Cable Fly, Pec Deck** | same Best / — |
| Tricep Pushdown | Rope Pushdown, Overhead Cable Triceps Extension, Band Triceps Extension, Single-Arm Triceps Pushdown, Overhead Tricep Extension / **Assisted Dip, Close-Grip Bench Press, Bench Dip, Dips** | same Best / — |
| Barbell Row | T-Bar, Pendlay, Chest-Supported Dumbbell, Band and Chest-Supported Row / Chin-Up, Assisted Pull-Up, Close-Grip Lat Pulldown, Lat Pulldown | unchanged |
| Lat Pulldown | Close-Grip, Neutral-Grip, Wide-Grip, Single-Arm Lat Pulldown, Assisted Pull-Up / Seated Cable Row, **Cable Pullover, Straight-Arm Pulldown**, Band Row | same Best / Seated Cable Row, Band Row, Chest-Supported Row, Machine Row |
| Dead Bug | Ab Wheel Rollout, Bird Dog, Bicycle Crunch, Crunches, Lying Leg Raise / Russian Twist, Cable Woodchopper | Bird Dog / — |
| Cable Kickback | **Standing Hip Abduction, Seated Hip Abduction** / **Machine Hip Thrust, Smith Machine Hip Thrust, Single-Leg Glute Bridge, Single-Leg Hip Thrust** | — (manual picker) |

Once the catalog additions exist (PR #161, with curated families):

| Swap for | Today's rules | Proposed |
|---|---|---|
| Squats and lunges (8 lists) | Band Leg Extension under Other options | Not offered |
| Deadlifts and hinges (9 lists) | Slider Leg Curl under Other options | Not offered |
| Leg Curl, Lying Leg Curl, Seated Leg Curl | Slider Leg Curl under Best matches | Unchanged (direct: same family) |
| Leg Extension | Band Leg Extension under Best matches | Unchanged (direct) |
| Push-Up, gym | …, Wall Push-Up, **Dumbbell Floor Press** (alphabet) | …, Wall Push-Up, **Dumbbell Press** (full range first) |
| Push-Up, home kit without a bench | The gym list, including Decline Push-Up (needs a bench or step) | With P4: Knee Push-Up, Wall Push-Up, Dumbbell Floor Press, Band Chest Press |
| Rows (6 lists) | Dumbbell Pullover under Other options | Not offered |
| Flyes and Pec Deck (3 lists) | Dumbbell Floor Press under Other options | Not offered |

**Coverage effect (today's catalog):** 1,027 → 724 suggestions; 83 of 160 lists get shorter; 8 become
empty and show the existing "No close alternatives" note with the manual picker. Those 8 need a trainer's
call. Each could stay empty or gain a reviewed family or related pairing:

| Exercise | Option to review |
|---|---|
| Straight-Arm Pulldown, Cable Pullover | Join one "pullover" family (both shoulder extension); Dumbbell Pullover joins it after the migration |
| Face Pull | Related to Rear Delt Fly / Reverse Pec Deck (same target, horizontal pull) |
| Close-Grip Bench Press | Related to Dips (both compound triceps presses) |
| Leg Extension | Gains Band Leg Extension (direct) once the migration is applied |
| Cable Kickback, Front Raise, Upright Row | Stay empty (no genuine replacement in the catalog) |

## 6. Validation tests (for the implementation PR)

1. **Invariant, whole catalog:** no Swap suggestion is "not a replacement"; Best matches holds only
   Direct or Close.
2. **Golden lists:** the §5 before/after rows above, asserted exactly.
3. **Coverage:** the empty lists equal the reviewed set; every other list keeps at least one suggestion.
4. **Difficulty:** no suggestion is two levels above its source.
5. **Tie-break:** Push-Up (gym) lists Dumbbell Press before Dumbbell Floor Press; equal-score candidates
   without a range difference keep name order.
6. **Ranking unchanged otherwise:** surviving candidates keep their current relative order (SUB_WEIGHTS
   untouched), apart from the P3 tie-break.
7. **Equipment-free sessions:** the existing 4.3.9B tests pass unchanged; every candidate stays in the pool.
8. **Shared definition:** Swap's tiers and `getRelationships` agree with the new suitability function for
   every catalog pair; `explain()` reports the class.
9. **Engine consistency (P5)** and the 4.3.9H gym baseline lock still pass.
10. Determinism (same inputs, same output) and the exercise-resolution benchmark (226/226) unchanged.

## 7. Safest implementation and release order

The Swap fix is code only: no database, no migration, and it works the same on 160 or 170 rows.

1. **Owner reviews this proposal**, including the 8 empty lists in §5.
2. **Swap PR:** P1–P3 and P5 with the tests above, plus the reviewed data choices. P4 ships with 4.3.9H
   phase 6, when an inventory exists. Codex review; the owner checks the golden lists on a phone.
3. **Merge and deploy the Swap PR.** Fully reversible by reverting the commit; no data is involved.
4. **Then the catalog release** (PR #161 §8): merge #161, rerun the preflight, apply the migration with
   approval. The additions then arrive under the improved rules, so the 26 cross-stimulus suggestions never
   reach users.

Doing it in this order means no user sees the weaker suggestions, and each step can be undone on its own.

## 8. Decisions and implementation (2026-12-04)

**Approved:** building on `exercise-core.js`'s relationship model, one rule for Swap, the engine and future
AI recommendations; the four classes; the ranking changes; a separate implementation PR. Owner
refinements, all implemented:

| Refinement | Implementation |
|---|---|
| A shared family alone is not equivalence | Same family is `direct` only with no meaningful difference: target region, laterality, difficulty, range of motion, resistance, rep vs timed tracking, position, grip, and reviewed leverage (Knee Push-Up vs Push-Up, walk vs run) or emphasis (Romanian vs trap-bar deadlift, lateral vs sagittal lunge). Otherwise `close`. 130 direct pairs → 73 |
| Related is clearly distinguished | Its own "Related exercises" group, a one-line explanation, and "Related · Different movement" on every row |
| Range of motion never overrides equipment, limitations, experience, suitability or intent | It sorts after class and the metadata score, before the name only |
| Equipment is a hard filter when known; equipment-free holds | Via `candidateFilter` (tested with `ProgramVariants.canPerform`); the equipment-free restriction is unchanged and tested over the whole catalog |
| Empty beats inappropriate | No list is padded; the note says nothing qualifies and the sheet keeps "Choose another exercise" |
| Programming intent | A reviewed training intent: power (Box Jump) and conditioning (Mountain Climber, jacks, high knees, marching) never replace strength work. Found while validating: Box Jump was a related option for lunges, Mountain Climber a close one for Plank |

**The eight lists (and two more the intent rule empties).** Today's catalog unless noted:

| Exercise | Today | Implemented | Reasoning |
|---|---|---|---|
| Straight-Arm Pulldown | Cable Pullover (best); Close-Grip, Neutral-Grip and Lat Pulldown, Seated Cable Row (other) | Cable Pullover (close); + Dumbbell Pullover once added | Same joint action (straight-arm shoulder extension) and arm path; body position and load profile differ, so close, not direct |
| Cable Pullover | Straight-Arm Pulldown (best); the same three pulldowns and Seated Cable Row (other) | Straight-Arm Pulldown (close); + Dumbbell Pullover (direct) once added | As above; Dumbbell Pullover is the same pullover family |
| Face Pull | Band Pull-Apart, Reverse Pec Deck, Rear Delt Fly (other) | Related: Band Pull-Apart, Reverse Pec Deck, Rear Delt Fly | Same target (rear delts, upper back), but a compound row vs an isolation fly, so related (owner) |
| Close-Grip Bench Press | Skull Crusher, Overhead Tricep Extension, Dips, Assisted Dip (other) | Related: Dips, Assisted Dip, Bench Dip | Both compound triceps presses at different angles: related, not close. The two isolation extensions are dropped |
| Leg Extension | Hack Squat, Leg Press, Band Squat, Smith Machine Squat (other) | Empty; Band Leg Extension (close) once added | A knee-extension isolation has no replacement among compound squats |
| Cable Kickback | Standing and Seated Hip Abduction (best); Machine and Smith Machine Hip Thrust, Single-Leg Glute Bridge, Single-Leg Hip Thrust (other) | Empty | Hip extension isolation; abduction is another action, thrusts are compound |
| Front Raise | Four lateral raises (best); Dumbbell Shoulder, Arnold, Overhead and Machine Shoulder Press (other) | Empty | Shoulder flexion; a lateral raise is abduction, presses are compound |
| Upright Row | Overhead, Arnold and Dumbbell Shoulder Press, Front Raise (other) | Empty | A vertical pull; presses are the opposite movement and a front raise is isolation |
| Box Jump | Five squats incl. Pistol Squat (best); four lunges (other) | Empty | Power work; no other power exercise trains the quads |
| Mountain Climber | Plank, Side Plank (best) | Empty | Conditioning; the other conditioning drills target a different muscle group |

**Validation.** `exercise-suitability.test.js` (22 tests): the audit regressions; the classification is
total, symmetric and deterministic over every catalog pair and agrees with the relationship graph; every
Swap suggestion is direct/close in Best or related in Related; no two-level difficulty jumps; ranking
order and stability; golden lists; the ten lists above; equipment and equipment-free gates; the engine's
`reviewSlots`; fail closed. **On the 170-exercise catalog** (this branch merged locally with PR #161):
every invariant passes; the only differences are the additions joining lists (Leg Extension gains Band
Leg Extension, Leg Curl gains Slider Leg Curl, Incline Treadmill Walk gains Brisk Walk, Straight-Arm
Pulldown gains Dumbbell Pullover, Lat Pulldown gains Band Lat Pulldown). Of the additions' 41 new
suggestions under the new rule, none is "not a replacement" (26 were under the old rule). Squats never
get Band Leg Extension, deadlifts never get Slider Leg Curl, and Push-Up and Bench Press list Dumbbell
Press ahead of Dumbbell Floor Press. Those 170-row expectations land in PR #161 when it is rebased.

**Effect on today's catalog:** 142 of 160 exercises keep at least one suggestion; 18 are empty, each for a
stated reason.

**Prescription intelligence** is recorded as roadmap §10.16b (requirement documented, not scheduled).

