# Body map preview

The Progress page's body map on invented data. Open `index.html` from a local web server at the
repository root. It runs the app's own files, so what you see is what the page does; only the data
(`demo-data.js`), the frame (`prototype.css`) and the start-up (`preview.js`) are its own. `docs/` is never
deployed. How the parts fit: [architecture](../../architecture.md).

**App colors** are the app's current tokens and what ships. **Design 2.0 colors** is the preferred palette (its blacks with the
app's brighter muscle red, chosen by the owner 2026-12-29),
kept here for the later app-wide change. It is one block of token values in `prototype.css`.

The selected label is a red tint with a red border (owner decision, 2026-12-29; solid red was the alternative).

**iPhone check** at the bottom lists what only a real phone can answer. Answers stay on the page and can be copied.

## Anatomical mapping

Names are `data-muscle` values in `body-map.js`. "Slice" lights only the part between two heights.

### Measurements

| Category | Front | Back | Column | Left/right |
|---|---|---|---|---|
| Neck | neck | neck | `neck_in` | no |
| Shoulders | front-shoulder, side-shoulder | rear-shoulder, side-shoulder | `shoulders_in` | no |
| Chest | upper-chest, chest | tape only, labelled "Chest circumference"; nothing lights up | `chest_in` | no |
| Upper arms | biceps, triceps | triceps-long, triceps-outer | `arm_in` | pending columns |
| Forearms | forearm-outer, forearm-inner | same | `forearm_in`, pending | pending columns |
| Waist | abs-1 to abs-4, obliques | obliques, slice of lower-back | `waist_in` | no |
| Hips | hip-flexor, outer-hip | upper-glutes, glutes | `hips_in` | no |
| Thighs | rectus-femoris, vastus-lateralis, vastus-medialis, adductors | outer-hamstring, inner-hamstring | `thigh_in` | pending columns |
| Calves | shin and inner-calf, slice above the ankle | outer-calf, inner-calf | `calf_in`, pending | pending columns |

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

## Known limits

- Forearms, calves, sides and custom muscles need the pending migration.
- No catalog exercise has Forearms or Neck as its main muscle. See the [audit](../../exercise-muscle-audit.md).
- Finer regions (upper back, lats, single delt heads) are later entries in `body-regions.js`.
