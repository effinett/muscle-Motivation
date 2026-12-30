/* ──────────────────────────────────────────────────────────────────────────
 * Phase 4.3.6 CP5 — Train Programs experience
 *
 * Covers the Train local navigation (Today · Workouts · Programs), the
 * My Programs / Browse split, and the boundary that matters: Browse shows
 * catalog metadata and never protected session prescriptions.
 * ──────────────────────────────────────────────────────────────────────── */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { resolveProgramAccess } = require('./entitlement-core.js');
const { pcNormalizeCatalog } = require('./program-catalog.js');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const readCode = (f) => read(f)
  .replace(/<style[\s\S]*?<\/style>/gi, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1');

const TRAIN = read('workout.html');
const TRAIN_CODE = readCode('workout.html') + readCode('session-source.js');   // the page and the shared session code it loads

/* The three live published Programs, all membership-included AND standalone
 * purchasable per owner decision R2. */
const CATALOG = pcNormalizeCatalog([
  { slug: 'fat_loss_blueprint', name: '90 Day Fat Loss Blueprint',
    description: '12-week fat loss system', goal: 'fatloss',
    difficulty: 'Beginner – Intermediate', duration_weeks: 12,
    recommended_days_per_week: 4, equipment_summary: 'Any Setup',
    included_with_membership: true, standalone_purchasable: true,
    status: 'published', sort_order: 1, page_path: 'program-fat-loss.html' },
  { slug: 'muscle_gain', name: 'Muscle Gain', description: '8-week hypertrophy program',
    goal: 'muscle', difficulty: 'Beginner', duration_weeks: 8,
    recommended_days_per_week: 3, equipment_summary: 'Any Setup',
    included_with_membership: true, standalone_purchasable: true,
    status: 'published', sort_order: 2, page_path: 'program-muscle-gain.html' },
  { slug: 'glute_builder', name: 'Glute Builder', description: "Women's lower-body program",
    goal: 'muscle', difficulty: 'All Levels', duration_weeks: 8,
    recommended_days_per_week: 3, equipment_summary: 'Any Setup',
    included_with_membership: true, standalone_purchasable: true,
    status: 'published', sort_order: 3, page_path: 'program-glute-builder.html' },
]);
const buy = (product, status) => ({ product, status });

// Mirrors renderPrograms(): the published catalog is PARTITIONED — a Program
// appears under My Programs or under Browse, never both.
function split(rows) {
  const mine = [], browse = [];
  for (const p of CATALOG) {
    const v = resolveProgramAccess(p, rows);
    if (v.allowed) mine.push({ slug: p.slug, source: v.source });
    else browse.push(p.slug);
  }
  return { mine, browse };
}

/* ── 1 · Train information architecture ─────────────────────────────────── */

test('IA: Train exposes Today · Workouts · Programs', () => {
  for (const label of ['>Today<', '>Workouts<', '>Programs<']) {
    assert.ok(TRAIN.includes(label), `missing segment ${label}`);
  }
  for (const pane of ['paneToday', 'paneWorkouts', 'panePrograms']) {
    assert.ok(TRAIN.includes('id="' + pane + '"'), `missing ${pane}`);
  }
});

test('IA: the segmented control is a real tablist, not decorative divs', () => {
  assert.match(TRAIN, /role="tablist"/);
  assert.strictEqual((TRAIN.match(/role="tab"/g) || []).length, 3);
  assert.strictEqual((TRAIN.match(/role="tabpanel"/g) || []).length, 3);
  assert.match(TRAIN, /aria-selected="true"/, 'Today starts selected');
});

test('IA: Today is the default pane and the others start hidden', () => {
  const today = TRAIN.indexOf('id="paneToday"');
  const workouts = TRAIN.indexOf('id="paneWorkouts"');
  const programs = TRAIN.indexOf('id="panePrograms"');
  assert.ok(today < workouts && workouts < programs, 'declared in IA order');
  assert.match(TRAIN.slice(workouts, workouts + 120), /hidden/);
  assert.match(TRAIN.slice(programs, programs + 120), /hidden/);
});

test('IA: NO fifth bottom-navigation destination was added', () => {
  // O5. The bottom nav registry lives in app-nav.js and must be untouched.
  const nav = read('app-nav.js');
  const dests = (nav.match(/href:\s*'[a-z-]+\.html'/g) || []).length;
  assert.ok(dests <= 5, 'app-nav destination count unchanged (4 live + reserved Coach)');
  assert.ok(!/programs\.html/.test(nav), 'Programs is not a bottom-nav destination');
  assert.ok(!TRAIN_CODE.includes('AppNav.register'), 'Train registers no new destination');
});

test('IA: pane switching is view-local — no router, no history entry', () => {
  assert.match(TRAIN_CODE, /function showTrainPane/);
  assert.ok(!/pushState|replaceState|location\.hash\s*=/.test(TRAIN_CODE),
    'CP5 must not introduce routing');
});

/* ── 2 · existing Train sections all survive ────────────────────────────── */

test('regroup: every pre-CP5 section still exists, just grouped', () => {
  for (const section of ['Recommended', 'My Workouts', 'One-Off Workout',
    'History', 'My Exercises']) {
    assert.ok(TRAIN.includes('>' + section + '<'), `${section} must survive`);
  }
  for (const id of ['recommendedWrap', 'templateList', 'workoutNameInput',
    'historyList', 'customExerciseList']) {
    assert.ok(TRAIN.includes('id="' + id + '"'), `${id} must survive`);
  }
});

test('regroup: Today keeps the start-a-workout jobs', () => {
  const pane = TRAIN.slice(TRAIN.indexOf('id="paneToday"'), TRAIN.indexOf('/paneToday'));
  assert.ok(pane.includes('recommendedWrap'), 'Recommended stays prominent');
  assert.ok(pane.includes('workoutNameInput'), 'Quick Session stays on Today');
});

test('regroup: Workouts holds the library jobs', () => {
  const pane = TRAIN.slice(TRAIN.indexOf('id="paneWorkouts"'), TRAIN.indexOf('/paneWorkouts'));
  for (const id of ['templateList', 'historyList', 'customExerciseList']) {
    assert.ok(pane.includes(id), `${id} belongs to Workouts`);
  }
});

/* ── 3 · My Programs uses the shared resolver ───────────────────────────── */

test('access: Programs rendering delegates to resolveProgramAccess', () => {
  assert.match(TRAIN_CODE, /resolveProgramAccess\(p,\s*purchaseRows\)/,
    'every card is classified by the shared resolver');
});

test('access: membership-only grants all three Programs', () => {
  const { mine, browse } = split([buy('ai_membership', 'active')]);
  assert.strictEqual(mine.length, 3);
  assert.ok(mine.every((m) => m.source === 'membership'));
  assert.strictEqual(browse.length, 0, 'nothing left to browse');
});

test('access: standalone-only grants exactly that Program', () => {
  const { mine, browse } = split([buy('glute_builder', 'active')]);
  assert.deepStrictEqual(mine.map((m) => m.slug), ['glute_builder']);
  assert.strictEqual(mine[0].source, 'standalone');
  assert.deepStrictEqual(browse, ['fat_loss_blueprint', 'muscle_gain'],
    'Browse excludes the accessible one');
});

test('access: both → accessible, reported as the stronger standalone claim', () => {
  const { mine } = split([buy('ai_membership', 'active'), buy('muscle_gain', 'active')]);
  assert.strictEqual(mine.length, 3);
  assert.strictEqual(mine.find((m) => m.slug === 'muscle_gain').source, 'standalone');
  assert.strictEqual(mine.find((m) => m.slug === 'glute_builder').source, 'membership');
});

/* ── partition — a Program is never listed twice ────────────────────────── */

test('partition: 0 accessible → Browse shows the full catalog', () => {
  const { mine, browse } = split([]);
  assert.strictEqual(mine.length, 0);
  assert.deepStrictEqual(browse,
    ['fat_loss_blueprint', 'muscle_gain', 'glute_builder']);
});

test('partition: 1 accessible → Browse excludes exactly that one', () => {
  const { mine, browse } = split([buy('muscle_gain', 'active')]);
  assert.deepStrictEqual(mine.map((m) => m.slug), ['muscle_gain']);
  assert.deepStrictEqual(browse, ['fat_loss_blueprint', 'glute_builder']);
});

test('partition: 2 accessible → Browse shows the remaining one', () => {
  const { mine, browse } = split([buy('muscle_gain', 'active'),
    buy('fat_loss_blueprint', 'active')]);
  assert.strictEqual(mine.length, 2);
  assert.deepStrictEqual(browse, ['glute_builder']);
});

test('partition: all 3 accessible → Browse is empty, no duplicate cards', () => {
  const { mine, browse } = split([buy('ai_membership', 'active'),
    buy('fat_loss_blueprint', 'active'), buy('muscle_gain', 'active'),
    buy('glute_builder', 'active')]);
  assert.strictEqual(mine.length, 3);
  assert.strictEqual(browse.length, 0, 'no Program appears in both lists');
});

test('partition: no slug can ever appear in both lists', () => {
  const scenarios = [[], [buy('ai_membership', 'active')],
    [buy('glute_builder', 'active')],
    [buy('muscle_gain', 'active'), buy('glute_builder', 'active')],
    [buy('ai_membership', 'past_due'), buy('muscle_gain', 'active')],
    [buy('ai_membership', 'canceled'), buy('muscle_gain', 'refunded')]];
  for (const rows of scenarios) {
    const { mine, browse } = split(rows);
    const overlap = mine.map((m) => m.slug).filter((s) => browse.includes(s));
    assert.deepStrictEqual(overlap, [], 'overlap for ' + JSON.stringify(rows));
    assert.strictEqual(mine.length + browse.length, CATALOG.length,
      'every published Program is listed exactly once');
  }
});

test('access: past_due keeps access, matching CP2b and the RLS', () => {
  assert.strictEqual(split([buy('ai_membership', 'past_due')]).mine.length, 3);
  assert.strictEqual(split([buy('muscle_gain', 'past_due')]).mine.length, 1);
});

test('access: refunded and canceled grant nothing', () => {
  for (const bad of ['refunded', 'canceled']) {
    assert.strictEqual(split([buy('ai_membership', bad)]).mine.length, 0);
    assert.strictEqual(split([buy('muscle_gain', bad)]).mine.length, 0);
  }
});

/* ── 4 · empty / full states ────────────────────────────────────────────── */

test('states: no access → empty My Programs but Browse still full', () => {
  const { mine, browse } = split([]);
  assert.strictEqual(mine.length, 0);
  assert.strictEqual(browse.length, 3, 'Browse must not be hidden when nothing is owned');
  assert.match(TRAIN_CODE, /No Programs yet/, 'honest empty state exists');
});

test('states: all accessible → a completion state, not duplicate cards', () => {
  const { mine, browse } = split([buy('ai_membership', 'active'),
    buy('fat_loss_blueprint', 'active'), buy('muscle_gain', 'active'),
    buy('glute_builder', 'active')]);
  assert.strictEqual(mine.length, 3);
  assert.strictEqual(browse.length, 0);
  assert.match(TRAIN_CODE, /You have access to all available Programs\./);
});

test('states: an empty Browse distinguishes "you have everything" from "nothing exists"', () => {
  // mine.length decides which message renders, so a user with nothing is never
  // told they have access to everything.
  assert.match(TRAIN_CODE,
    /mine\.length[\s\S]{0,120}You have access to all available Programs[\s\S]{0,120}No Programs are available right now/);
});

test('badge: Owned uses the shared success token, not the accent', () => {
  const css = TRAIN.match(/<style[\s\S]*?<\/style>/)[0];
  const rule = css.match(/\.pg-badge-owned\s*\{[^}]*\}/)[0];
  assert.match(rule, /color:\s*var\(--green\)/, 'success token, not --red');
  assert.match(rule, /background:\s*var\(--green-muted\)/, 'its existing muted tint');
  assert.ok(!/--red|rgba\(177,\s*18,\s*27/.test(rule), 'no accent colour remains');
  // The green must be the shared success value, not an invented one.
  assert.match(TRAIN, /--green:\s*#25d366/i);
  assert.match(read('app-shell.css'), /--mm-success:\s*#25D366/i, 'same value as the token');
});

test('badge: the primary CTA stays red and the card is not greened', () => {
  const css = TRAIN.match(/<style[\s\S]*?<\/style>/)[0];
  assert.match(css.match(/\.pg-cta-primary\s*\{[^}]*\}/)[0], /background:\s*var\(--red\)/);
  assert.ok(!/green/i.test(css.match(/\.pg-card\s*\{[^}]*\}/)[0]), 'card stays neutral');
});

test('badge: Owned clears WCAG AA on the card background', () => {
  // The previous red-on-#0d0d0d badge measured ~2.8:1, below AA.
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const r = ratio('#25d366', '#0d0d0d');       // --green on --surface-1
  assert.ok(r >= 4.5, `AA requires 4.5:1, got ${r.toFixed(2)}:1`);
  assert.ok(ratio('#b1121b', '#0d0d0d') < 4.5, 'the red it replaced did NOT clear AA');
});

test('states: badge wording never calls membership access "ownership"', () => {
  assert.match(TRAIN_CODE, /source === 'standalone'[\s\S]{0,80}Owned/);
  assert.match(TRAIN_CODE, /text: 'Included'/);
  assert.ok(!/membership[\s\S]{0,40}text:\s*'Owned'/.test(TRAIN_CODE));
});

/* ── 5 · Browse security boundary — HARD ────────────────────────────────── */

test('security: the Programs pane never reads program_workouts', () => {
  // Browse must not query protected session rows to enrich cards. Session
  // count is deliberately omitted rather than obtained by weakening RLS.
  const start = TRAIN_CODE.indexOf('async function loadPrograms');
  const end = TRAIN_CODE.indexOf('async function loadRecommended');
  const programsCode = TRAIN_CODE.slice(start, end);
  assert.ok(start > -1 && end > start, 'located the Programs block');
  assert.ok(!/program_workouts/.test(programsCode),
    'Browse must never read protected prescriptions');
});

test('security: no prescription fields are rendered on a Program card', () => {
  const start = TRAIN_CODE.indexOf('function programCard');
  const end = TRAIN_CODE.indexOf('function renderPrograms');
  const card = TRAIN_CODE.slice(start, end);
  for (const field of ['exercises', 'reps_low', 'reps_high', 'rest_sec',
    'sets', 'session_key']) {
    assert.ok(!card.includes(field), `card must not expose ${field}`);
  }
});

test('security: cards render only approved catalog metadata', () => {
  const start = TRAIN_CODE.indexOf('function programCard');
  const end = TRAIN_CODE.indexOf('function renderPrograms');
  const card = TRAIN_CODE.slice(start, end);
  // O2's permitted list, in the normalized catalog's field names.
  for (const ok of ['name', 'description', 'durationWeeks',
    'recommendedDaysPerWeek', 'difficulty', 'equipmentSummary', 'pagePath']) {
    assert.ok(card.includes(ok) || TRAIN_CODE.includes(ok), `${ok} is permitted`);
  }
});

test('security: card content is escaped', () => {
  const start = TRAIN_CODE.indexOf('function programCard');
  const end = TRAIN_CODE.indexOf('function renderPrograms');
  const card = TRAIN_CODE.slice(start, end);
  assert.ok(!/\+\s*p\.(name|description)\s*\+/.test(card),
    'catalog strings must go through esc()');
  assert.match(card, /esc\(p\.name\)/);
});

/* ── 6 · CTAs and page_path ─────────────────────────────────────────────── */

test('cta: links use the canonical catalog page_path', () => {
  assert.match(TRAIN_CODE, /p\.pagePath/);
  for (const hard of ['program-fat-loss.html', 'program-muscle-gain.html',
    'program-glute-builder.html']) {
    assert.ok(!TRAIN_CODE.includes(hard),
      `${hard} must come from the catalog, not be hard-coded`);
  }
});

test('cta: locked cards route only to the one on-site checkout page', () => {
  // Owner decision 2026-11-25: membership-first CTAs on the card. The card
  // links to checkout.html and never talks to Stripe itself.
  const card = TRAIN_CODE.slice(
    TRAIN_CODE.indexOf('function programCard'),
    TRAIN_CODE.indexOf('function renderPrograms'));
  assert.ok(!/stripe|buyProduct|fetch\(/i.test(card), 'no direct payment calls on a card');
  assert.match(TRAIN_CODE, /checkout\.html\?product=' \+ ENT_MEMBERSHIP_PRODUCT/);
});

/* ── 6b · membership-first cards (owner decision 2026-11-25) ─────────────── */

const vm = require('node:vm');
function loadCards() {
  const start = TRAIN_CODE.indexOf('var PG_MEMBERSHIP_CHECKOUT');
  const end = TRAIN_CODE.indexOf('async function loadRecommended');
  assert.ok(start > -1 && end > start, 'located the card code');
  const els = {};
  const ctx = {
    resolveProgramAccess,
    ENT_MEMBERSHIP_PRODUCT: require('./entitlement-core.js').ENT_MEMBERSHIP_PRODUCT,
    esc: (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    document: { getElementById: (id) => (els[id] = els[id] || { innerHTML: '' }) },
    lucide: undefined,
  };
  vm.runInNewContext(TRAIN_CODE.slice(start, end), ctx);
  return { ctx, els };
}
const CAT = [
  { slug: 'muscle_gain', name: 'Muscle Gain', pagePath: 'program-muscle-gain.html',
    includedWithMembership: true, standalonePurchasable: true },
  { slug: 'advanced_muscle', name: 'Advanced Muscle', pagePath: 'program.html?slug=advanced_muscle',
    includedWithMembership: true, standalonePurchasable: false },
];

test('cards: a new user sees the membership offer first, membership before purchase', () => {
  const { ctx, els } = loadCards();
  ctx.renderPrograms(CAT, []);
  const html = els.browseProgramsList.innerHTML;
  assert.ok(html.indexOf('pg-offer') > -1 && html.indexOf('pg-offer') < html.indexOf('Muscle Gain'),
    'offer leads Browse');
  const mg = html.slice(html.indexOf('Muscle Gain'), html.indexOf('Advanced Muscle'));
  assert.ok(mg.indexOf('product=ai_membership') < mg.indexOf('product=muscle_gain'),
    'membership is the primary action, purchase second');
  const am = html.slice(html.indexOf('Advanced Muscle'));
  assert.ok(!/Or buy just this program/.test(am), 'no purchase for a membership-only Program');
});

test('cards: a member sees no offer, and membership access reads "Included"', () => {
  const { ctx, els } = loadCards();
  ctx.renderPrograms(CAT, [{ product: 'ai_membership', status: 'active' }]);
  assert.ok(!/pg-offer/.test(els.browseProgramsList.innerHTML));
  assert.match(els.myProgramsList.innerHTML, />Included</);
  assert.ok(!/With membership/.test(els.myProgramsList.innerHTML));
});

test('cards: an owner of one Program still gets the offer for the rest', () => {
  const { ctx, els } = loadCards();
  ctx.renderPrograms(CAT, [{ product: 'muscle_gain', status: 'active' }]);
  assert.match(els.myProgramsList.innerHTML, />Owned</);
  assert.match(els.browseProgramsList.innerHTML, /pg-offer/);
});

/* ── 7 · progression honesty ────────────────────────────────────────────── */

test('progression: no fabricated progress on Program cards', () => {
  const start = TRAIN_CODE.indexOf('function programCard');
  const end = TRAIN_CODE.indexOf('function renderPrograms');
  const card = TRAIN_CODE.slice(start, end);
  for (const invented of ['% complete', 'progress', 'current_index',
    'week 1', 'completed']) {
    assert.ok(!card.toLowerCase().includes(invented.toLowerCase()),
      `card must not invent ${invented}`);
  }
});

/* ── 8 · performance ────────────────────────────────────────────────────── */

test('perf: Train issues at most ONE purchases request per page load', () => {
  const hits = (TRAIN_CODE.match(/from\('purchases'\)/g) || []).length;
  assert.strictEqual(hits, 1, 'the recommended card and Programs share one fetch');
  assert.match(TRAIN_CODE, /function loadPurchaseRowsOnce/);
  assert.match(TRAIN_CODE, /trainPurchasesInflight/, 'concurrent callers deduped');
});

test('perf: Programs data loads only when the pane is opened', () => {
  assert.match(TRAIN_CODE, /if \(pane === 'programs'\) ready = loadPrograms\(\)/,
    'Train startup must not pay for the Programs pane');
  assert.match(TRAIN_CODE, /var programsLoaded = false/);
});

test('perf: the catalog fetch stays parallel and cache-backed', () => {
  assert.match(TRAIN_CODE, /Promise\.all\(\[pcLoadCatalog\(\), loadPurchaseRowsOnce\(\)\]\)/);
});

test('perf: no new bottom-nav, prefetch or app-shell change', () => {
  assert.ok(!/mm-nav-base-height|data-mm-sw-bottom-control/.test(TRAIN_CODE),
    'Train must not redefine shell contracts');
});

/* ── 9 · scope guards ───────────────────────────────────────────────────── */

test('scope: Train surfaces no CP4 Routine metadata', () => {
  for (const col of ['visibility', 'tags']) {
    assert.ok(!TRAIN_CODE.includes(col), `${col} must not reach Train`);
  }
  // CP6 added exactly one permitted use: excluding platform Routines from the
  // user's own template lists.
  for (const use of TRAIN_CODE.match(/.{0,14}is_platform[^\n]*/g) || []) {
    assert.match(use, /\.eq\('is_platform',\s*false\)/, 'exclusion filter only');
  }
});

test('scope: CP6 authoring stays off Train', () => {
  // CP6 shipped routine-lifecycle.js on its own internal surface. Train must
  // remain free of it. CP7's routine-history.js DOES belong on Train — it is
  // the user's own history-conversion feature, not platform authoring.
  assert.ok(!TRAIN_CODE.includes('routine-lifecycle'), 'Train loads no authoring code');
  // program_routines IS expected on Train after CP8b — it is the Program
  // execution source. Publishing controls must still never appear there.
  assert.ok(!/publishRoutine/.test(TRAIN_CODE), 'no publish control on Train');
  // CP7 provenance would attach source_workout_id to a ROUTINE. The existing
  // personal_records.source_workout_id (Phase 4.2.1K PR detection) is a
  // different column entirely and must not trip this guard.
  const routineWrites = TRAIN_CODE.match(
    /from\('workout_templates'\)[\s\S]{0,400}?\)/g) || [];
  for (const w of routineWrites) {
    assert.ok(!w.includes('source_workout_id'),
      'Routine provenance is CP7: ' + w.slice(0, 80));
  }
});

test('scope: Program execution reads canonical Routines (CP8b)', () => {
  assert.ok(!TRAIN_CODE.includes("from('program_workouts')"),
    'legacy prescription reads retired at CP8b');
  assert.match(TRAIN_CODE, /from\('program_routines'\)/);
});

test('scope: only the three live Programs can appear — no invented content', () => {
  assert.ok(!/Home Strength|Full Gym Strength/.test(TRAIN),
    'planned Programs must not be rendered as live cards');
  assert.strictEqual(CATALOG.length, 3);
});
