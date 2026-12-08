// Hybrid strength for runners who also want a stronger upper body and healthy shoulders.
// Phased around run training; adapts to the equipment each person has.
// Equipment: kettlebells (list in settings), adjustable dumbbells, rings, bands, mini bands, skipping rope.

function pick(set, target) {
  if (!set?.length) return target;
  return set.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
}

// Starting working weights (an experienced lifter's 8-rep loads; new users start lighter).
// The user's own progression (S.loads) overrides these.
export const DEFAULT_LOADS = {
  'goblet-squat': 24, 'one-arm-kettlebell-row': 20, 'swings': 24, 'half-kneeling-press': 12,
  'reverse-lunge': 16, 'single-leg-rdl': 16, 'calf-raise': 16, 'suitcase-carry': 24, 'ballistic-row': 16,
  'bottom-up-carry': 10, 'halo-goblet-squat': 16, 'around-the-world': 12,
  'floor-fly': 'DB 2×17.5lb', 'step-up': 'DB 2×22.5lb', 'db-curl': 'DB 2×22.5lb', 'step-down': 10, 'bent-knee-calf-raise': 24, 'turkish-get-up': 12, 'lateral-raise': 'DB 2×12.5lb',
  'kb-floor-press': 20, 'db-bent-row': 'DB 2×30lb', 'bottoms-up-press': 10, 'rear-delt-raise': 'DB 2×10lb',
  'bulgarian-split-squat': 'DB 2×22.5lb', 'dumbbell-floor-press': 'DB 2×30lb', 'hammer-curl': 'DB 2×22.5lb', 'floor-triceps': 'DB 2×17.5lb',
};
export function isLoaded(load) { return typeof load === 'number' || /^(DB|Mini) /.test(String(load)); }
// Mini bands: light / medium / strong. Each exercise starts on the band that suits its lever length.
export const MINI = ['light', 'medium', 'strong'];
export const MINI_DEFAULT = { clamshell: 'medium', 'monster-walk': 'medium', 'side-lying-abduction': 'light' };
let miniOwned = MINI;
export const miniLabel = (load) => { const m = String(load).match(/^Mini (\w+)/); return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} mini band` : load; };
export function miniFor(id, user) {
  const want = String(user || '').match(/^Mini (\w+)/)?.[1] || MINI_DEFAULT[id] || 'medium';
  if (miniOwned.includes(want)) return `Mini ${want}`;
  const i = MINI.indexOf(want); // closest band you own, lighter first
  const near = [...miniOwned].sort((a, b) => Math.abs(MINI.indexOf(a) - i) - Math.abs(MINI.indexOf(b) - i) || MINI.indexOf(a) - MINI.indexOf(b))[0];
  return `Mini ${near || want}`;
}
export function setMiniOwned(eq) { miniOwned = eq?.minis?.length ? MINI.filter((x) => eq.minis.includes(x)) : MINI; }
// Move one step up/down the kettlebell ladder or dumbbell range. Returns { load, capped }.
export const DB_KG = [1, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35];
export function stepLoad(load, dir, kb, ladder) {
  const mb = String(load).match(/^Mini (\w+)$/);
  if (mb) { const i = Math.max(0, miniOwned.indexOf(mb[1])); const j = clamp(i + dir, 0, miniOwned.length - 1); return { load: `Mini ${miniOwned[j]}`, capped: j === i }; }
  if (typeof load === 'number') {
    if (!kb?.length) return { load, capped: true };
    const list = [...kb].sort((a, b) => a - b);
    const i = list.findIndex((x) => x >= load);
    const cur = i < 0 ? list.length - 1 : i;
    const next = clamp(cur + dir, 0, list.length - 1);
    return { load: list[next], capped: next === cur };
  }
  const m = String(load).match(/^DB (2×)?([\d.]+)(kg|lb)$/);
  if (!m) return { load, capped: true };
  if (m[3] === 'kg' && ladder) {
    const L = ladder; const i = L.indexOf(L.reduce((a, b) => (Math.abs(b - +m[2]) < Math.abs(a - +m[2]) ? b : a)));
    const j = clamp(i + dir, 0, L.length - 1);
    return { load: `DB ${m[1] || ''}${L[j]}kg`, capped: j === i };
  }
  let v = +m[2]; if (m[3] === 'kg') v = nearestLb(v * 2.2046);
  const i = DB_LB.indexOf(nearestLb(v));
  const j = clamp(i + dir, 0, DB_LB.length - 1);
  return { load: `DB ${m[1] || ''}${DB_LB[j]}lb`, capped: j === i && m[3] === 'lb' };
}
export const DB_LB = [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5];
export function nearestLb(x) { return DB_LB.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); }
// Old saved loads in kg -> lb
export function migrateLoad(v) { const m = String(v).match(/^DB (2×)?([\d.]+)kg$/); return m ? `DB ${m[1] || ''}${nearestLb(+m[2] * 2.2046)}lb` : v; }
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// e(id, name, sets, load)  load: number = kettlebell kg, 'DB …' = dumbbells, string = as written
function builder(kb, loads = {}, lighter = false, eq = null) {
  const kgUnit = eq?.dbUnit === 'kg';
  const ladder = dbLadder(eq);
  const toUnit = (v) => {
    if (!kgUnit) return migrateLoad(v);
    const m = String(v).match(/^DB (2×)?([\d.]+)lb$/);
    return m ? `DB ${m[1] || ''}${ladder.reduce((a, b) => (Math.abs(b - +m[2] / 2.2046) < Math.abs(a - +m[2] / 2.2046) ? b : a))}kg` : v;
  };
  return (id, name, sets, load, note) => {
    if (load === 'mini band') { const L = miniFor(id, loads[id]); return { id, name, sets, kg: miniLabel(L), note, load: L }; }
    let L = load;
    if (isLoaded(load)) {
      const user = loads[id];
      L = toUnit(user ?? DEFAULT_LOADS[id] ?? load);
      // New users start two steps lighter than the defaults (which are one experienced lifter's 8-rep weights)
      if (user == null && eq?.light && isLoaded(L)) { L = stepLoad(typeof L === 'number' ? pick(kb, L) : L, -1, kb, kgUnit ? ladder : null).load; L = stepLoad(L, -1, kb, kgUnit ? ladder : null).load; }
      // A different implement for the same movement (e.g. DB row vs KB row) keeps the session's choice
      if (typeof load === 'string' && typeof L === 'number') L = load;
      if (typeof load === 'number' && typeof L === 'string') L = load;
      if (lighter) L = stepLoad(typeof L === 'number' ? pick(kb, L) : L, -1, kb, kgUnit ? ladder : null).load;
    }
    let kg = 'BW';
    if (typeof L === 'number') kg = `${pick(kb, L)}kg`;
    else if (typeof L === 'string') kg = L;
    return { id, name, sets, kg, note, load: isLoaded(L) ? (typeof L === 'number' ? pick(kb, L) : L) : null };
  };
}

const SHOULDER_NOTE = 'Shoulder: stop the set if you feel any apprehension or "slipping". Pain-free range only.';

// 5-minute core finisher: its own block at the end of each main session
const CORE = {
  legs: [['dead-bug', 'Dead bug', '2×8/side'], ['side-plank', 'Side plank', '2×25 s/side']],
  UpperA: [['ring-fallout', 'Ring fallout', '2×8'], ['hollow-hold', 'Hollow hold', '2×20 s']],
  UpperB: [['lying-leg-raise', 'Lying leg raise', '2×10'], ['pallof-hold', 'Pallof press + hold', '2×6/side (3 s hold)']],
};
const CORE_FOR = { BaseA: 'legs', BaseB: 'legs', BuildA: 'legs', BuildB: 'legs', PeakM: 'legs', Upper: 'UpperA', UpperB: 'UpperB' };
function withCore(sess, type) {
  const key = CORE_FOR[type]; if (!key) return sess;
  const core = CORE[key].map(([id, name, sets]) => ({ id, name, sets, kg: id === 'pallof-hold' ? 'band' : 'BW', note: undefined, load: null, core: true }));
  const n = sess.ex.length;
  const sizes = sess.groups || Array.from({ length: Math.ceil(n / 2) }, (_, i) => (i === Math.ceil(n / 2) - 1 && n % 2 ? 1 : 2));
  return { ...sess, ex: [...sess.ex, ...core], groups: [...sizes, core.length], mins: (sess.mins || 40) + 5 };
}
export function strengthSession(type, kb, loads = {}, equip = null, opts = {}) {
  setMiniOwned(equip);
  let s = baseSession(type, kb, loads, equip);
  if (s) s = withCore(s, type);
  if (s && equip) s = adaptSession(s, equip, kb);
  if (s && opts.phaseWeek != null) s = progressReps(s, type, opts.phaseWeek);
  return s;
}
// Rep waves: within a phase, reps climb for 3 weeks (+0, +1, +2), then the weight goes up and reps drop back.
const WAVE_TYPES = ['BaseA', 'BaseB', 'BuildA', 'BuildB', 'Upper', 'UpperB'];
export function progressReps(sess, type, phaseWeek) {
  if (!WAVE_TYPES.includes(type)) return sess;
  const c = phaseWeek % 3; const add = c;
  const ex = sess.ex.map((e) => {
    if (e.load == null || /\d\s*(s|min)\b/.test(e.sets)) return e;
    const m = String(e.sets).match(/^(\d+)×(\d+)(?:[–-](\d+))?(.*)$/);
    if (!m) return e;
    const sets = `${m[1]}×${+m[2] + add}${m[3] ? '–' + (+m[3] + add) : ''}${m[4]}`;
    const hint = c === 2 ? 'Top of the wave: hit every rep and go up a weight next session; reps drop back.' : c === 0 && phaseWeek > 0 ? 'New wave: up a weight if last week felt solid, back to base reps.' : '';
    return { ...e, sets, wave: c, waveHint: hint };
  });
  return { ...sess, ex, wave: c };
}
function baseSession(type, kb, loads = {}, equip = null) {
  const e = builder(kb, loads, ['TaperM', 'TaperU'].includes(type), equip);
  const warm = () => []; // warm-ups now come from WARMUPS

  switch (type) {
    // ----- Base -----
    case 'BaseA': return {
      title: 'Strength A: knees, calves + push/pull', mins: 45,
      note: 'Pair the exercises in twos as supersets (A1/A2) to keep it to ~45 min. Controlled, 3 s down, 2–3 reps in reserve.',
      ex: [e('goblet-squat', 'Goblet squat', '4×8', 24),
        e('one-arm-kettlebell-row', 'One-arm KB row', '4×8–10/side', 20),
        e('push-up', 'Push-up (on DB handles)', '3×max−2 reps', 'BW', 'Stop when your chest is level with your fists: no deep stretch for the shoulder.'),
        e('step-down', 'Slow step-down (knee over toes)', '3×8/side', 10),
        e('half-kneeling-press', 'Half-kneeling KB press', '3×8/side', 12, SHOULDER_NOTE),
        e('bent-knee-calf-raise', 'Seated calf raise (soleus)', '3×15', 24),
        e('calf-raise', 'Single-leg calf raise (straight knee)', '3×12/side', 16),
        e('pallof-press', 'Pallof press', '3×10/side', 'band'),
        e('suitcase-carry', 'Suitcase carry', '2×40 s/side', 24)],
    };
    case 'BaseB': return {
      title: 'Strength B: hinge, single leg + hips', mins: 45,
      note: 'Crisp swings, then slow single-leg work. Supersets again: swing/press, split squat/row, RDL/hamstring curl.',
      ex: [e('swings', 'KB swing', '5×12', 24),
        e('dumbbell-floor-press', 'DB floor press', '3×10', 'DB 2×30lb'),
        e('bulgarian-split-squat', 'Bulgarian split squat', '3×8/side', 'DB 2×22.5lb'),
        e('ballistic-row', 'Ballistic row', '3×8/side', 16),
        e('single-leg-rdl', 'Single-leg RDL', '3×8/side', 16),
        e('sliding-leg-curl', 'Sliding hamstring curl', '3×8'),
        e('copenhagen-plank', 'Copenhagen plank (short lever)', '2×20 s/side'),
        e('side-lying-abduction', 'Side-lying hip abduction', '2×15/side', 'mini band'),
        e('hammer-curl', 'Arm finisher: hammer curl', '3×10–12', 'DB 2×22.5lb'),
        e('band-pushdown', 'Arm finisher: band triceps pushdown', '3×12–15', 'band'),
        e('tib-raise', 'Tibialis raise (back on wall)', '2×20')],
    };
    case 'C': return {
      title: 'Strength C: athletic circuit (optional)', mins: 20,
      note: '3 rounds, minimal rest. Skip it if you feel flat or slept badly.',
      ex: [e('halo-goblet-squat', 'Halo goblet squat', '3×8', 16),
        e('reverse-lunge', 'Reverse lunge', '3×8/side', 16),
        e('one-arm-kettlebell-row', 'One-arm KB row', '3×10/side', 20),
        e('half-kneeling-press', 'Half-kneeling KB press', '3×8/side', 12, SHOULDER_NOTE),
        e('swings', 'KB swing', '3×15', 20),
        e('around-the-world', 'Around the world', '3×10/direction', 12)],
    };
    // ----- Build -----
    case 'BuildA': return {
      title: 'Strength A: heavy + spring', mins: 45,
      note: 'Heavier, fewer reps, 2 in reserve. Pogo hops first while you\'re fresh.',
      ex: [e('pogo-hops', 'Pogo hops', '3×20'),
        e('goblet-squat', 'Goblet squat', '4×6 (3 s down, 1 s pause)', 24),
        e('one-arm-kettlebell-row', 'One-arm KB row', '4×6–8/side', 20),
        e('push-up', 'Push-up (on DB handles)', '3×max−2 reps', 'BW', 'Stop when your chest is level with your fists.'),
        e('step-down', 'Slow step-down', '3×8/side', 12),
        e('half-kneeling-press', 'Half-kneeling KB press', '3×6/side', 12, SHOULDER_NOTE),
        e('bent-knee-calf-raise', 'Seated calf raise (soleus)', '3×12', 24),
        e('calf-raise', 'Single-leg calf raise (straight knee)', '3×10/side', 20),
        e('pallof-press', 'Pallof press', '3×10/side', 'band')],
    };
    case 'BuildB': return {
      title: 'Strength B: power + hips', mins: 45,
      note: 'Explosive hips, controlled lowering.',
      ex: [e('swings', 'KB swing', '6×10', 24),
        e('dumbbell-floor-press', 'DB floor press', '4×8', 'DB 2×30lb'),
        e('bulgarian-split-squat', 'Bulgarian split squat', '3×6/side', 'DB 2×22.5lb'),
        e('ballistic-row', 'Ballistic row', '3×8/side', 16),
        e('single-leg-rdl', 'Single-leg RDL', '3×6/side', 16),
        e('step-up', 'Weighted step-up (knee-height box)', '3×8/side', 'DB 2×22.5lb', 'Drive through the whole front foot; this is your climbing strength.'),
        e('sliding-leg-curl', 'Sliding hamstring curl', '3×8'),
        e('copenhagen-plank', 'Copenhagen plank', '2×25 s/side'),
        e('hammer-curl', 'Arm finisher: hammer curl', '3×10', 'DB 2×22.5lb'),
        e('band-pushdown', 'Arm finisher: band triceps pushdown', '3×12–15', 'band'),
        e('tib-raise', 'Tibialis raise', '2×20')],
    };
    // ----- Peak: legs maintained, upper keeps building -----
    case 'PeakM': return {
      title: 'Strength: maintenance', mins: 35,
      note: 'Legs: hold strength, don\'t chase it (2 sets). Upper: normal effort.',
      ex: [e('goblet-squat', 'Goblet squat', '2×5', 24),
        e('single-leg-rdl', 'Single-leg RDL', '2×6/side', 16),
        e('swings', 'KB swing', '3×10', 24),
        e('bent-knee-calf-raise', 'Seated calf raise (soleus)', '2×15', 24),
        e('calf-raise', 'Single-leg calf raise', '2×12/side', 20),
        e('one-arm-kettlebell-row', 'One-arm KB row', '3×8/side', 20),
        e('dumbbell-floor-press', 'DB floor press', '3×8', 'DB 2×30lb'),
        e('pallof-press', 'Pallof press', '2×10/side', 'band')],
    };
    case 'Upper': return {
      title: 'Upper body + shoulder', mins: 50,
      note: 'Your frame and shoulder session. One dumbbell weight per superset, heaviest first, so you adjust them as little as possible. All ring work is the last block: one trip to the garage.',
      groups: [2, 2, 2, 2, 2, 3],
      ex: [e('turkish-get-up', 'Half Turkish get-up', '3×3/side', 12, SHOULDER_NOTE),
        e('face-pull', 'Band face pull', '3×15', 'band'),
        e('dumbbell-floor-press', 'DB floor press', '4×8–10', 'DB 2×30lb'),
        e('one-arm-kettlebell-row', 'One-arm KB row', '4×8/side', 20),
        e('db-curl', 'DB curl (palms up)', '3×10–12', 'DB 2×22.5lb'),
        e('band-pushdown', 'Band triceps pushdown', '3×12–15', 'band'),
        e('floor-fly', 'DB floor fly', '3×12', 'DB 2×17.5lb', 'The floor stops the stretch: elbows touch down softly, then squeeze up.'),
        e('half-kneeling-press', 'Half-kneeling KB press', '3×8/side', 12, SHOULDER_NOTE),
        e('lateral-raise', 'DB lateral raise (scapular plane)', '3×12–15', 'DB 2×12.5lb', 'Arms ~30° forward of your sides, stop at shoulder height.'),
        e('bottom-up-carry', 'Bottom-up carry', '2×25 s/side', 10, SHOULDER_NOTE),
        e('ring-rows', 'Ring rows', '3×10–12'),
        e('scap-pulls', 'Scap pulls (rings, feet supported)', '3×6'),
        e('supported-hang', 'Supported active hang', '3×15–20 s', 'BW', SHOULDER_NOTE)],
    };
    case 'UpperB': return {
      title: 'Upper body B: press, pull + arms', mins: 50,
      note: 'Alternates with Upper A. Different angles for the same goals: chest, back, arms and a shoulder you can trust.',
      groups: [2, 2, 2, 2, 3],
      ex: [e('halos', 'KB halo', '3×6/direction', 12, SHOULDER_NOTE),
        e('band-pull-apart', 'Band pull-apart', '3×15', 'band'),
        e('kb-floor-press', 'One-arm KB floor press', '4×8/side', 20, 'Elbow at about 45° to your body; pause lightly at the floor.'),
        e('db-bent-row', 'Bent-over DB row', '4×8–10', 'DB 2×30lb', 'Flat back, pull to your lower ribs, squeeze for a second.'),
        e('hammer-curl', 'Hammer curl', '3×10–12', 'DB 2×22.5lb'),
        e('close-grip-push-up', 'Close-grip push-up (on DB handles)', '3×max−2 reps', 'BW', 'Elbows brush your ribs. Stop when your chest is level with your fists.'),
        e('bottoms-up-press', 'Half-kneeling bottoms-up KB press', '3×6/side', 10, SHOULDER_NOTE + ' Light: the wobble is the point.'),
        e('rear-delt-raise', 'Bent-over DB rear-delt raise', '3×12–15', 'DB 2×10lb', 'Thumbs slightly down, lead with the elbows, no swinging.'),
        e('ring-row-fe', 'Ring row (feet elevated)', '3×8–10'),
        e('ring-face-pull', 'Ring face pull', '3×12'),
        e('supported-hang', 'Supported active hang', '3×15–20 s', 'BW', SHOULDER_NOTE)],
    };
    // ----- Taper -----
    case 'TaperM': return {
      title: 'Strength: light maintenance', mins: 25,
      note: 'Half the usual volume. Leave 3+ reps in reserve.',
      ex: [e('halos', 'Halos', '2×5/direction', 12), e('goblet-squat', 'Goblet squat', '2×5', 16),
        e('single-leg-rdl', 'Single-leg RDL', '2×6/side', 16), e('swings', 'KB swing', '2×10', 20),
        e('one-arm-kettlebell-row', 'One-arm KB row', '2×8/side', 20), e('dumbbell-floor-press', 'DB floor press', '2×8', 'DB 2×35lb')],
    };
    case 'TaperU': return {
      title: 'Upper body: light', mins: 20,
      note: 'Easy pump, nothing to failure.',
      ex: [e('dumbbell-floor-press', 'DB floor press', '2×10', 'DB 2×30lb'), e('one-arm-kettlebell-row', 'One-arm KB row', '2×10/side', 16),
        e('hammer-curl', 'Hammer curl', '2×12', 'DB 2×22.5lb'), e('band-external-rotation', 'Band external rotation', '2×15/side', 'band'),
        e('ring-rows', 'Ring rows', '2×10')],
    };
    case 'Mobility': return {
      title: 'Mobility & activation', mins: 15,
      note: 'Race is close. Move well, nothing heavy.',
      ex: [e('halos', 'Halos', '1×5/direction', 10), e('glute-bridge', 'Glute bridge', '2×12'), e('dead-bug', 'Dead bug', '2×8/side'), e('band-external-rotation', 'Band external rotation', '1×15/side', 'band')],
    };
  }
  return null;
}

// Which sessions a week gets, in priority order.
export function weekSessions(phase, taperStep, isRaceWeek, n) {
  if (isRaceWeek) return ['Mobility'];
  if (phase === 'Base') return ['BaseA', 'BaseB', 'C'].slice(0, n);
  if (phase === 'Build') return ['BuildA', 'BuildB', 'C'].slice(0, n);
  if (phase === 'Peak') return ['PeakM', 'Upper', 'C'].slice(0, Math.min(n, 2));
  if (taperStep === 0) return ['TaperM', 'TaperU'].slice(0, Math.min(n, 2));
  return ['TaperU'].slice(0, Math.min(n, 1));
}
export const isLegFree = (type) => ['Upper', 'UpperB', 'TaperU', 'Mobility'].includes(type);

export const PREHAB = {
  title: 'Runner prehab (8 min)',
  ex: [
    { id: 'clamshell', name: 'Clamshell', sets: '2×15/side', kg: 'mini band' },
    { id: 'monster-walk', name: 'Monster walk', sets: '2×10 steps each way', kg: 'mini band' },
    { id: 'heel-drop', name: 'Eccentric heel drop (straight + bent knee)', sets: '2×10/side each', kg: 'BW' },
    { id: 'band-external-rotation', name: 'Band external rotation', sets: '2×12/side', kg: 'band' },
  ],
};

export function mobilityFocus(d) {
  if (!d) return 'full body';
  if (d.kind === 'race' || d.kind === 'long') return 'hips, hamstrings and calves';
  if (['quality', 'mp'].includes(d.kind)) return 'calves, Achilles and hip flexors';
  if (d.strength && isLegFree(d.strength.type)) return 'shoulders and upper back';
  if (d.strength) return 'hips, glutes and shoulders';
  return 'full body';
}

// ---------- Warm-ups ----------
const W = (id, name, sets, kg = 'BW') => ({ id, name, sets, kg });
export const WARMUPS = {
  runEasy: { title: 'Pre-run drills · 3 min', note: 'Then start slower than easy pace for the first km.', ex: [
    W('ankle-circles', 'Ankle circles', '10/direction each foot'),
    W('leg-swing', 'Leg swings (front-back + side)', '10 each way/leg'),
    W('walking-lunge-reach', 'Walking lunge with reach', '4/side'),
  ] },
  runHard: { title: 'Pre-run drills · 8 min', note: 'Do this before the warm-up jog. Then jog the easy km in the workout.', ex: [
    W('leg-swing', 'Leg swings (front-back + side)', '10 each way/leg'),
    W('walking-lunge-reach', 'Walking lunge with reach', '6/side'),
    W('glute-bridge', 'Glute bridge', '10'),
    W('high-knees', 'High knees', '2×20 m'),
    W('butt-kicks', 'Butt kicks', '2×20 m'),
    W('a-skip', 'A-skips', '2×20 m'),
    W('pogo-hops', 'Pogo hops', '1×20'),
  ] },
  runFast: { title: 'Pre-run drills · 10 min', note: 'Drills before the jog; strides at the end of the warm-up jog, right before the first rep.', ex: [
    W('leg-swing', 'Leg swings (front-back + side)', '10 each way/leg'),
    W('walking-lunge-reach', 'Walking lunge with reach', '6/side'),
    W('glute-bridge', 'Glute bridge', '10'),
    W('high-knees', 'High knees', '2×20 m'),
    W('a-skip', 'A-skips', '2×20 m'),
    W('pogo-hops', 'Pogo hops', '1×20'),
    W('strides', 'Strides', '4×20 s'),
  ] },
  strengthLegs: { title: 'Warm-up · 6 min', note: 'Gets hips, ankles and shoulders ready before loading.', ex: [
    W('jump-rope', 'Skipping', '2 min easy'),
    W('worlds-greatest-stretch', "World's greatest stretch", '3/side'),
    W('glute-bridge', 'Glute bridge', '10'),
    W('goblet-pry', 'Goblet squat pry', '30 s', '12kg'),
    W('halos', 'Halos', '5/direction', '12kg'),
    W('band-pull-apart', 'Band pull-apart', '15', 'band'),
  ] },
  strengthUpper: { title: 'Warm-up · 6 min', note: 'Shoulder first: get it warm and stable before pressing.', ex: [
    W('jump-rope', 'Skipping', '2 min easy'),
    W('arm-circles', 'Arm circles', '10 each way'),
    W('band-pull-apart', 'Band pull-apart', '15', 'band'),
    W('scap-push-up', 'Scapular push-up', '10'),
    W('halos', 'Halos', '5/direction', '10kg'),
    W('band-external-rotation', 'Band external rotation', '12/side', 'band'),
  ] },
};
export function runWarmup(d) {
  if (!d || !d.km || d.kind === 'rest' || d.kind === 'strength') return null;
  if (d.kind === 'race' || /hill|interval|threshold|tempo|sharpener|strides/i.test(d.title)) return WARMUPS.runFast;
  if (['quality', 'mp', 'long'].includes(d.kind)) return WARMUPS.runHard;
  return WARMUPS.runEasy;
}
export function strengthWarmup(st) {
  if (!st || st.type === 'Mobility') return null;
  return isLegFree(st.type) ? WARMUPS.strengthUpper : WARMUPS.strengthLegs;
}

// Per-exercise time override: rewrite the time in a sets string, e.g. '2×25 s/side' → '2×35 s/side'
const TIME_RE = /(\d+)(?:[–-](\d+))?\s*(s|min)\b/;
export function applyTime(sets, secs) {
  if (!secs || !TIME_RE.test(String(sets))) return sets;
  return String(sets).replace(TIME_RE, secs >= 60 && secs % 60 === 0 ? `${secs / 60} min` : `${secs} s`);
}
export function stepTime(secs, dir) {
  const step = (secs + (dir < 0 ? -1 : 0)) < 60 ? 5 : secs < 180 || (dir < 0 && secs <= 180) ? 15 : 30;
  return Math.max(5, Math.min(600, secs + dir * step));
}

// Why do this session today? Benefits, not instructions. [tag, line]
export const WHY = {
  BaseA: { h: 'Legs that last. A back that shows.', pts: [
    ['Running', 'Your calves take about 40,000 landings in a marathon. Strong ones are the cramp and shin pain you never get.'],
    ['Looks', 'Rows and presses start the back and shoulders that fill out a T-shirt.'],
    ['Life', 'Carry the shopping, the bags or the kids up the stairs without thinking about it.']] },
  BaseB: { h: 'Power comes from the hips.', pts: [
    ['Power', 'Swings train the hip snap that drives you up {CLIMBS}.'],
    ['Running', 'Single-leg strength keeps your stride steady when you\'re tired. Less wasted energy, faster finish.'],
    ['Looks', 'Glutes and hamstrings at the start, chest and arms to finish.']] },
  C: { h: '20 minutes. Heart up, fat down.', pts: [
    ['Fat loss', 'A kettlebell circuit burns hard without pounding your legs like extra km would.'],
    ['Power', 'Swings and presses keep you athletic, not just enduring.'],
    ['Easy win', 'Short, done before you\'ve finished thinking about it.']] },
  BuildA: { h: 'Heavier legs. Springier stride.', pts: [
    ['Running', 'Pogo hops make your tendons springy. Free speed at the same effort.'],
    ['Power', 'Heavy squats now mean legs that don\'t fold at km 35.'],
    ['Looks', 'Heavy rows and presses keep adding size up top.']] },
  BuildB: { h: 'Climb like a trail runner.', pts: [
    ['Running', 'Step-ups and split squats are {HILLS}, done at home.'],
    ['Power', 'Explosive swings build hip drive for the climbs and the final km.'],
    ['Looks', 'Curls and pushdowns at the end. Leave with a pump.']] },
  PeakM: { h: 'Keep what you built.', pts: [
    ['Running', 'Two sets hold your leg strength without leaving your legs heavy for the long run.'],
    ['Looks', 'Your upper body keeps building while the mileage peaks.'],
    ['Smart', 'Strength fades fast if you stop. 35 minutes keeps it.']] },
  Upper: { h: 'Build the frame.', pts: [
    ['Looks', 'Chest, shoulders and arms. {FRAME}'],
    ['Strength', 'A shoulder you trust overhead, {KIDS}.'],
    ['Running', 'A strong upper back keeps you tall at km 35 while everyone around you slumps.']] },
  UpperB: { h: 'New angles. Same frame.', pts: [
    ['Looks', 'Rows and rear delts build the back and shoulders you see from behind; curls and close-grip push-ups finish the arms.'],
    ['Strength', 'Bottoms-up presses and halos teach the shoulder to stay centred under load.'],
    ['Running', 'A strong upper back and arm swing hold your form when your legs are cooked.']] },
  TaperM: { h: 'Stay sharp, stay fresh.', pts: [
    ['Running', 'Light lifting keeps your legs snappy for race day without any fatigue.'],
    ['Confidence', 'You go into race week feeling strong, not flat.']] },
  TaperU: { h: 'Stay pumped while you rest.', pts: [
    ['Looks', 'A quick pump keeps you feeling big while the running backs off.'],
    ['Running', 'Zero leg fatigue. All the freshness goes to race day.']] },
  Mobility: { h: 'Loose and ready.', pts: [
    ['Running', 'Hips and glutes switched on, so race day starts smooth.']] },
};

// ---------- Equipment ----------
// equip: { kb: bool, db: 'adjustable'|'none', dbUnit: 'lb'|'kg', dbMax: number, rings, bands, mini }
export function dbLadder(eq) {
  if (eq?.dbUnit === 'kg') return DB_KG.filter((x) => !eq.dbMax || x <= +eq.dbMax);
  return DB_LB.filter((x) => !eq?.dbMax || x <= +eq.dbMax);
}
const KB_IDS_TO_DB = {
  'goblet-squat': ['Goblet squat (DB)', 1], 'halo-goblet-squat': ['Halo goblet squat (DB)', 1], 'swings': ['DB swing', 1],
  'one-arm-kettlebell-row': ['One-arm DB row', 1], 'ballistic-row': ['DB row (fast up, slow down)', 1], 'half-kneeling-press': ['Half-kneeling DB press', 1],
  'suitcase-carry': ['Suitcase carry (DB)', 1], 'bottom-up-carry': ['DB waiter carry (arm overhead)', 1], 'turkish-get-up': ['Half Turkish get-up (DB)', 1],
  'single-leg-rdl': ['Single-leg RDL (DB)', 1], 'reverse-lunge': ['Reverse lunge (DBs)', 2], 'calf-raise': ['Single-leg calf raise (DB)', 1],
  'bent-knee-calf-raise': ['Seated calf raise (DB on knees)', 1], 'kb-floor-press': ['One-arm DB floor press', 1], 'bottoms-up-press': ['Half-kneeling DB press (light)', 1], 'step-down': ['Slow step-down (DB)', 1], 'around-the-world': ['DB around the world', 1], 'halos': ['DB halo', 1],
};
const KB_TO_BW = {
  'goblet-squat': 'Bodyweight squat (3 s down)', 'halo-goblet-squat': 'Bodyweight squat (3 s down)', 'swings': 'Single-leg glute bridge',
  'half-kneeling-press': 'Pike push-up', 'suitcase-carry': 'Side plank', 'bottom-up-carry': 'Prone T raise', 'turkish-get-up': 'Bird dog',
  'single-leg-rdl': 'Single-leg RDL (bodyweight)', 'reverse-lunge': 'Reverse lunge', 'calf-raise': 'Single-leg calf raise', 'bent-knee-calf-raise': 'Bent-knee calf raise',
  'step-down': 'Slow step-down', 'around-the-world': 'Dead bug', 'halos': 'Slow arm circles', 'kb-floor-press': 'Push-up', 'bottoms-up-press': 'Pike push-up',
};
export function adaptSession(sess, eq, kb) {
  const has = { kb: eq.kb !== false && kb?.length > 0, db: eq.db !== 'none', rings: !!eq.rings, bands: !!eq.bands, mini: !!eq.mini };
  const unit = eq.dbUnit === 'kg' ? 'kg' : 'lb';
  const L = dbLadder(eq);
  const near = (x) => L.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
  const dbFromKg = (kg, pair) => `DB ${pair ? '2×' : ''}${near(unit === 'kg' ? kg : kg * 2.2046)}${unit}`;
  const sub = (e, name, load = null, id = null) => ({ ...e, id: id || e.id, name, load, kg: load == null ? 'BW' : (typeof load === 'number' ? `${load}kg` : load), sub: true });
  const rowAlt = (e) => has.bands ? sub(e, 'Band row', 'band', 'band-row') : has.db ? sub(e, 'One-arm DB row', dbFromKg(16, false), 'db-row') : has.kb ? sub(e, 'One-arm KB row', pick(kb, 16), 'one-arm-kettlebell-row') : has.bands ? sub(e, 'Band row', 'band', 'band-row') : sub(e, 'Table row (under a sturdy table)', null, 'table-row');
  const ex = sess.ex.map((e) => {
    const isKb = typeof e.load === 'number';
    const isDb = /^DB/.test(String(e.load));
    if (isKb && !has.kb) {
      const m = KB_IDS_TO_DB[e.id];
      if (has.db && m) return sub(e, m[0], dbFromKg(e.load * (m[1] === 2 ? 0.5 : 1), m[1] === 2));
      if (/row/.test(e.id)) return rowAlt(e);
      return sub(e, KB_TO_BW[e.id] || e.name.replace(/\s*\(?KB\)?/i, ''), null);
    }
    if (isDb && !has.db) {
      if (/floor-press/.test(e.id)) return has.kb ? sub(e, 'KB floor press (one arm)', pick(kb, 16)) : sub(e, 'Push-up', null, 'push-up');
      if (/curl/.test(e.id)) return has.kb ? sub(e, 'KB curl', pick(kb, 12)) : has.bands ? sub(e, 'Band curl', 'band') : sub(e, 'Chin-up negatives (or towel curls)', null);
      if (e.id === 'lateral-raise') return has.bands ? sub(e, 'Band lateral raise', 'band') : sub(e, 'Prone Y raise', null);
      if (e.id === 'floor-fly') return sub(e, 'Wide push-up', null, 'push-up');
      if (/row/.test(e.id)) return rowAlt(e);
      if (e.id === 'rear-delt-raise') return has.bands ? sub(e, 'Band pull-apart', 'band', 'band-pull-apart') : sub(e, 'Prone T raise', null);
      if (e.id === 'floor-triceps') return has.bands ? sub(e, 'Band triceps pushdown', 'band', 'band-pushdown') : sub(e, 'Diamond push-up', null);
      if (/split-squat|step-up/.test(e.id)) return has.kb ? sub(e, `${e.name} (goblet KB)`, pick(kb, 16)) : sub(e, `${e.name} (bodyweight)`, null);
      return sub(e, e.name.replace(/^DB /, ''), null);
    }
    if (!has.rings && e.id === 'scap-pulls') return has.bands ? sub(e, 'Band pull-apart', 'band', 'band-pull-apart') : sub(e, 'Prone Y raise', null);
    if (!has.rings && e.id === 'ring-fallout') return sub(e, 'Long-lever plank', null, 'plank');
    if (!has.rings && e.id === 'ring-face-pull') return has.bands ? sub(e, 'Band face pull', 'band', 'face-pull') : sub(e, 'Prone Y-T raise', null);
    if (!has.rings && e.id === 'supported-hang') return sub(e, 'Prone Y-T-W raise', null);
    if (!has.rings && /\bring/i.test(e.name)) return rowAlt(e);
    if (!has.bands && e.kg === 'band') {
      if (e.id === 'face-pull') return sub(e, 'Prone Y-T raise', null);
      if (e.id === 'pallof-press') return sub(e, 'Dead bug', null, 'dead-bug');
      if (e.id === 'pallof-hold') return sub(e, 'Bird dog', null, 'bird-dog');
      if (e.id === 'band-pushdown') return has.db ? sub(e, 'DB floor triceps extension', dbFromKg(8, true), 'floor-triceps') : sub(e, 'Diamond push-up', null);
      if (e.id === 'band-external-rotation') return has.db ? sub(e, 'Side-lying DB external rotation', dbFromKg(2, false)) : sub(e, 'Prone T raise', null);
      return sub(e, e.name.replace(/band\s*/i, ''), null);
    }
    if (!has.mini && (e.kg === 'mini band' || /^Mini /.test(e.load))) return sub(e, e.name.replace(/\s*\(mini band\)/i, ''), null);
    if (!has.db && /on DB handles/.test(e.name)) return { ...e, name: 'Push-up' };
    return e;
  });
  const note = sess.note && !has.rings ? sess.note.replace(/ All ring work[^.]*\./, '') : sess.note;
  return { ...sess, ex, note };
}

// Express version for busy days: keep the lifts that matter most for running, 2 hard sets each, as a circuit.
// Short and hard keeps strength: studies show one or two hard sets per exercise maintain most of it for weeks.
const PRIORITY = [
  [/calf|soleus/i, 10], [/step-down|split-squat|bulgarian|lunge|single-leg|pistol|step-up/i, 9],
  [/squat|swing|deadlift|rdl|hinge|thruster/i, 8], [/tib-raise|tibialis/i, 6], [/leg-curl|hamstring|nordic/i, 6],
  [/copenhagen|abduction|clam|hip/i, 5], [/row|pull|chin/i, 5], [/press|push-up|dip/i, 5],
  [/pallof|dead-bug|plank|hollow|carry|fallout|leg-raise/i, 3], [/curl|pushdown|finisher/i, 1],
];
export function expressSession(sess, mins) {
  if (!sess?.ex?.length) return sess;
  const n = mins <= 10 ? 3 : mins <= 20 ? 5 : 7, maxSets = mins <= 20 ? 2 : 3;
  const score = (e) => { for (const [re, v] of PRIORITY) if (re.test(e.id + ' ' + e.name)) return v; return 4; };
  const picked = sess.ex.map((e, i) => ({ e, i, s: score(e) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).sort((a, b) => a.i - b.i)
    .map(({ e }) => ({ ...e, sets: String(e.sets).replace(/^(\d+)×/, (m, k) => `${Math.min(+k, maxSets)}×`) }));
  const groups = Array.from({ length: Math.ceil(picked.length / 2) }, (_, i) => (i === Math.ceil(picked.length / 2) - 1 && picked.length % 2 ? 1 : 2));
  return { ...sess, ex: picked, groups, mins, express: mins,
    title: `Express strength · ${mins} min`,
    note: `The ${picked.length} lifts that matter most for your running, ${maxSets} hard sets each, paired up with short rests. Make the last reps tough. Short and hard beats skipped: one or two hard sets keep most of your strength for weeks.` };
}
