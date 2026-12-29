# Body map with two modes: prototype

One avatar, two jobs. **Measurements** shows what a tape can measure. **Training** shows what the
workout log can count. Open `index.html` from a local web server at the repository root. Every
number on it is invented (`demo-data.js`) and `docs/` is never deployed.

The avatar is the approved drawing in `body-map.js`; the prototype draws no anatomy of its own.

## Files

| File | Job |
|---|---|
| `regions.js` | The mappings: drawn regions, measurements, training groups, catalog muscles, labels and views |
| `measurements.js` | Series, changes and sides for one measurement |
| `training.js` | Sets, volume, frequency, strength and records for one group |
| `avatar.js` | Highlights, tape guides, callouts, taps |
| `chart.js` | The green graph |
| `app.js`, `index.html`, `prototype.css` | The page |
| `demo-data.js` | Invented data, prototype only |

`body-map-prototype.test.js` in the root checks the mappings, the numbers and the isolation.

## Anatomical mapping

Names are `data-muscle` values in `body-map.js`. "Slice" lights only the part between two heights.

### Measurements

| Category | Front | Back | Column | Left/right |
|---|---|---|---|---|
| Neck | neck | neck | `neck_in` | no |
| Shoulders | front-shoulder, side-shoulder | rear-shoulder, side-shoulder | `shoulders_in` | no |
| Chest | upper-chest, chest | slice at chest height of lower-traps, rotator-cuff, lats | `chest_in` | no |
| Upper arms | biceps, triceps | triceps-long, triceps-outer | `arm_in` | needs columns |
| Forearms | forearm-outer, forearm-inner | same | **none yet** | needs columns |
| Waist | abs-1 to abs-4, obliques | obliques, slice of lower-back | `waist_in` | no |
| Hips | hip-flexor, outer-hip | upper-glutes, glutes | `hips_in` | no |
| Thighs | rectus-femoris, vastus-lateralis, vastus-medialis, adductors | outer-hamstring, inner-hamstring | `thigh_in` | needs columns |
| Calves | shin and inner-calf, slice above the ankle | outer-calf, inner-calf | **none yet** | needs columns |

### Training

| Group | Front | Back | Catalog muscles counted |
|---|---|---|---|
| Chest | upper-chest, chest | not visible | Chest, Upper Chest |
| Shoulders | front-shoulder, side-shoulder | rear-shoulder, side-shoulder | Shoulders, Front Delts, Rear Delts |
| Back | front-traps | upper-traps, lower-traps, rotator-cuff, lats, lower-back | Back, Lats, Upper Back, Traps, Lower Back |
| Biceps | biceps | not visible | Biceps, Brachialis |
| Triceps | triceps (the outer edge) | triceps-long, triceps-outer | Triceps |
| Forearms | forearm-outer, forearm-inner | same | Forearms, Grip |
| Core | abs-1 to abs-4, obliques | obliques | Core, Abs |
| Glutes | not visible | upper-glutes, glutes | Glutes, Abductors |
| Quadriceps | rectus-femoris, vastus-lateralis, vastus-medialis | not visible | Quads |
| Hamstrings | not visible | outer-hamstring, inner-hamstring | Hamstrings |
| Calves | inner-calf | outer-calf, inner-calf, lower-calf above the ankle | Calves |
| Neck | neck | neck | Neck |

Drawn but in no category: serratus, knee, foot, heel, hands. In Training also: shin, adductors,
hip-flexor and outer-hip. Tapping them does nothing.

### Changing mode

| From Training | To Measurements | From Measurements | To Training |
|---|---|---|---|
| Biceps, Triceps | Upper arms | Upper arms | last training choice, or none |
| Quadriceps, Hamstrings | Thighs | Thighs | last training choice, or none |
| Core | Waist | Waist | Core |
| Glutes | Hips | Hips | Glutes |
| Back | last measurement choice, or none | | |

Neck, Shoulders, Chest, Forearms and Calves carry over by name.

## How the training numbers work

- **Direct sets**: completed, non-warm-up sets of exercises whose catalog *primary* muscle is in the
  group. **Assisting sets** come from exercises that list it as *secondary*. They have their own line
  and are never added in. A set counts at most once per group.
- Mobility and cardio are not sets, the same rule as `ProgramVariants.evaluateWeek`.
- **Volume** is weight × reps where a weight means load. Bodyweight, timed, distance and assisted
  sets are left out, and the panel says how many.
- **Strength** is one exercise at a time: estimated one-rep max (`Progression.estimate1RM`, the app's
  own), most reps, longest hold or least assist, by tracking type. Groups get no strength score.
- Weekly graphs use whole weeks. The current week is dashed and marked "so far".

## What the data cannot do today

1. `measurement_logs` has no forearm, calf, left or right columns.
2. The app stores inches only. There is no metric preference to follow.
3. Custom exercises have no muscle on record, so their sets count for no group.
4. No catalog exercise has Forearms or Neck as its primary muscle. Forearms can only show assisting
   sets, and Neck nothing.
5. Secondary muscles are thin: Bench Press lists Triceps but not Shoulders, so assisting sets run low.
6. "Full Body", "Legs", "Hip Flexors", "Adductors" and "Diaphragm" match no group and are not counted.
7. Distance exercises (Farmer Carry) have no clear unit, so they get no trend or record.
8. Lifts logged by hand before canonical ids may have no `exercise_id`, and would count as custom.

## Open decisions

1. **Colours.** The page uses the specified #0A0A0A, #161616 and #F2F2F2. The app uses #121011,
   #1A1717 and #F7F5F2. Change the whole app, or keep the app's colours here?
2. **New columns.** Forearms, Calves and the sides need a database change. All at once, or
   forearms and calves first?
3. **Custom exercises.** Ask people to pick a muscle when they add one?

## Suggested order for the real page

1. Move `regions.js` and `avatar.js` into the app with Measurements mode only, on today's seven columns.
2. Approved migration for forearms and calves, then the sides. Old rows stay as they are.
3. The new graph, history and how-to on every measurement.
4. Training mode, read-only, from the existing workout tables, tested against accounts with long logs.
5. Muscle choice for custom exercises, and a pass over the catalog's secondary muscles.
6. Drill-down (upper back, lats, single delt heads) as more entries in `regions.js`.
