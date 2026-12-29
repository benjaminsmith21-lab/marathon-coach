// Rules-based race plan generator (10 km, half, marathon): running + strength.
import { strengthSession, weekSessions, isLegFree } from './strength.js';
import { addDays, mondayOf, daysBetween, dayIndex, round1, clamp, fmtPace, DAY_NAMES } from './util.js';

const MARATHON_KM = 42.195;

// ---------- Race distance profile ----------
export function raceProfile(km) {
  const k = +km || MARATHON_KM;
  if (k >= 30) return { km: k, kind: 'marathon', label: 'Marathon', paceName: 'marathon pace', longCap: 32, longCapClub: 30, timeCap: 180, timeCapClub: 195, peakScale: 1, finish: true };
  if (k >= 15) return { km: k, kind: 'half', label: 'Half marathon', paceName: 'race pace', longCap: 22, longCapClub: 21, timeCap: 150, timeCapClub: 160, peakScale: 0.72, finish: true };
  return { km: k, kind: '10k', label: `${round1(k)} km`, paceName: 'race pace', longCap: 16, longCapClub: 16, timeCap: 100, timeCapClub: 110, peakScale: 0.55, finish: false };
}
// Marathon-equivalent time (Riegel) so training paces come from the same physiology at any distance
export const marathonEquivalent = (goalSec, km) => goalSec * Math.pow(MARATHON_KM / (+km || MARATHON_KM), 1.06);

// ---------- Paces ----------
// mp = goal race pace (whatever the distance); training zones come from the marathon-equivalent pace
export function paces(goalSec, raceKm = MARATHON_KM) {
  const rp = goalSec / (+raceKm || MARATHON_KM);
  const mp = marathonEquivalent(goalSec, raceKm) / MARATHON_KM;
  return {
    mp: rp,
    easy: [mp * 1.18, mp * 1.28],
    long: [mp * 1.10, mp * 1.18],
    tempo: [mp * 0.93, mp * 0.95],
    interval: [mp * 0.87, mp * 0.89],
    recovery: [mp * 1.28, mp * 1.38],
  };
}
export function paceLabel(p, key) {
  if (!key) return '';
  if (key === 'mp') return `${fmtPace(p.mp)}/km`;
  const r = p[key];
  return r ? `${fmtPace(r[0])}–${fmtPace(r[1])}/km` : '';
}

// Rough marathon time from VO2max (Daniels VDOT table, interpolated).
const VDOT_TABLE = [[35, 4 * 3600 + 17 * 60], [40, 3 * 3600 + 49 * 60], [45, 3 * 3600 + 28 * 60], [50, 3 * 3600 + 10 * 60], [55, 2 * 3600 + 55 * 60], [60, 2 * 3600 + 43 * 60], [65, 2 * 3600 + 32 * 60]];
export function marathonFromVo2(v) {
  if (!v) return null;
  if (v <= VDOT_TABLE[0][0]) return VDOT_TABLE[0][1];
  for (let i = 1; i < VDOT_TABLE.length; i++) {
    const [v1, t1] = VDOT_TABLE[i - 1];
    const [v2, t2] = VDOT_TABLE[i];
    if (v <= v2) return Math.round(t1 + ((v - v1) / (v2 - v1)) * (t2 - t1));
  }
  return VDOT_TABLE[VDOT_TABLE.length - 1][1];
}

// ---------- Run workouts ----------
const WU = 2, CD = 2; // warm-up / cool-down km

function qualityWorkout(phase, weekInPhase, p, n, R = raceProfile()) {
  // n = progression counter within phase
  if (phase === 'Base') {
    if (n % 2 === 0) return { kind: 'quality', title: 'Hills', pace: null, detail: `${WU} km easy, ${6 + Math.min(4, n)}×60 s hard uphill (jog down), ${CD} km easy`, km: WU + CD + 2 + Math.min(4, n) * 0.3 };
    return { kind: 'quality', title: 'Easy + strides', pace: 'easy', detail: `Easy run with 6×20 s strides in the last km`, km: null };
  }
  if (phase === 'Build') {
    const sets = [
      ['3×2 km @ threshold, 2 min jog', 6], ['4×2 km @ threshold, 2 min jog', 8], ['2×4 km @ threshold, 3 min jog', 8],
      ['5×1.6 km @ threshold, 90 s jog', 8], ['3×3 km @ threshold, 2 min jog', 9], ['20 min continuous @ threshold', 5],
    ];
    const [d, k] = sets[n % sets.length];
    return { kind: 'quality', title: 'Threshold', pace: 'tempo', detail: `${WU} km easy, ${d}, ${CD} km easy`, km: WU + CD + k + 1 };
  }
  if (phase === 'Peak') {
    const sets = [['6×1 km @ interval pace, 2:30 jog', 6], ['5×1.2 km @ interval pace, 3 min jog', 6], ['4×1.6 km @ interval pace, 3 min jog', 6.4], ['8×800 m @ interval pace, 2 min jog', 6.4]];
    const [d, k] = sets[n % sets.length];
    return { kind: 'quality', title: 'Intervals', pace: 'interval', detail: `${WU} km easy, ${d}, ${CD} km easy`, km: WU + CD + k + 1.5 };
  }
  // Taper
  return { kind: 'quality', title: 'Sharpener', pace: 'mp', detail: `${WU} km easy, 3×${R.kind === '10k' ? '1' : '2'} km @ ${R.paceName} (2 min jog), ${CD} km easy`, km: WU + CD + (R.kind === '10k' ? 3 : 6) + 1 };
}
function mpWorkout(phase, n, R) {
  if (R.kind === '10k') {
    const reps = phase === 'Build' ? 4 + Math.min(2, n) : phase === 'Peak' ? 5 + Math.min(2, n) : 3;
    return { kind: 'mp', title: 'Race-pace reps', pace: 'mp', detail: `${WU} km easy, ${reps}×1 km @ race pace (90 s jog), ${CD} km easy`, km: WU + CD + reps * 1.25 };
  }
  const f = R.kind === 'half' ? 0.6 : 1;
  const mpKm = Math.round(f * (phase === 'Build' ? 6 + Math.min(6, n * 2) : phase === 'Peak' ? 12 + Math.min(4, n * 2) : 5));
  return { kind: 'mp', title: R.kind === 'marathon' ? 'Marathon-pace run' : 'Race-pace run', pace: 'mp', detail: `${WU} km easy, ${mpKm} km @ ${R.paceName}, ${CD} km easy`, km: WU + CD + mpKm };
}

// Weekly templates for a Sunday long run. Index = Mon..Sun.
const TEMPLATES = {
  3: ['rest', 'Q', 'rest', 'E', 'rest', 'rest', 'L'],
  4: ['rest', 'Q', 'E', 'rest', 'E', 'rest', 'L'],
  5: ['rest', 'Q', 'E', 'Q2', 'rest', 'E', 'L'],
  6: ['E', 'Q', 'E', 'Q2', 'rest', 'E', 'L'],
};
const STRENGTH_PREF = [1, 3, 0]; // Tue, Thu, Mon (relative to a Sunday long run)

function peakTarget(goalSec, runDays) {
  const m = goalSec / 60;
  const byGoal = m <= 180 ? 95 : m <= 200 ? 82 : m <= 215 ? 72 : m <= 240 ? 62 : 56;
  const byDays = { 3: 50, 4: 65, 5: 85, 6: 110 }[runDays] ?? 70;
  return Math.min(byGoal, byDays);
}

/**
 * settings: { raceDate, goalSec, runDays, strengthDays, longDay (0..6 Mon..Sun), kb: [..] }
 * fitness:  { weeklyKm, longestKm }
 * startDate: YYYY-MM-DD (plan starts the Monday of this week)
 */
// Bump when the generator's rules change: the app offers to re-apply them to the remaining weeks of an existing plan
export const PLAN_RULES = 2;
export function generatePlan(settings, fitness, startDate) {
  const { raceDate, goalSec, kb } = settings;
  const runDays = clamp(settings.runDays || 4, 3, 6);
  const strengthDays = clamp(settings.strengthDays ?? 2, 0, 3);
  const longDay = settings.longDay ?? 6;
  const shift = longDay - 6;
  const R = raceProfile(settings.raceKm);
  const p = paces(goalSec, R.km);
  const hrE = settings.hrEasy || 150, hrL = settings.hrLong || hrE + 5;
  const aName = settings.raceName || R.label;

  const start = mondayOf(startDate);
  const raceMon = mondayOf(raceDate);
  const nWeeks = Math.floor(daysBetween(start, raceMon) / 7) + 1;
  if (nWeeks < 4) throw new Error('The race is less than 4 weeks away. Pick a later race date.');
  const weeks = Math.min(nWeeks, 30);
  const firstWeekMon = addDays(raceMon, -(weeks - 1) * 7);

  const noRace = !!settings.noRace; // rolling base block: no taper, no race week, modest ceiling
  const taperWeeks = noRace ? 0 : R.kind === 'marathon' ? (weeks >= 12 ? 3 : 2) : R.kind === 'half' ? 2 : (weeks >= 8 ? 2 : 1);
  const trainWeeks = weeks - taperWeeks;
  const baseW = noRace ? trainWeeks : Math.max(1, Math.round(trainWeeks * 0.4));
  const buildW = noRace ? 0 : Math.max(1, Math.round(trainWeeks * 0.35));
  const peakW = noRace ? 0 : Math.max(1, trainWeeks - baseW - buildW);

  let peak = Math.max(peakTarget(marathonEquivalent(goalSec, R.km), runDays) * R.peakScale, R.kind === '10k' ? 20 : 26);
  if (noRace) peak = Math.min(peak, Math.max((fitness.weeklyKm || 20) * 1.3, 20));
  const hasClub = !!(settings.club && Object.values(settings.club.days || {}).some((c) => c?.type && c.type !== 'none'));
  // With club runs there's a floor (each club run >= ~4-6 km), so start from max(recent average, that floor)
  const startKm = clamp(hasClub ? Math.max(fitness.weeklyKm || 20, Math.min(28, peak * 0.75)) : (fitness.weeklyKm || 20), 12, peak);
  const longPct = { 3: 0.42, 4: 0.36, 5: 0.31, 6: 0.28 }[runDays];
  const longPaceSec = (p.long[0] + p.long[1]) / 2;
  const maxLongByTime = ((hasClub ? R.timeCapClub : R.timeCap) * 60) / longPaceSec; // time cap per distance
  const maxLong = Math.min(hasClub ? R.longCapClub : R.longCap, maxLongByTime, noRace ? 16 : 99);
  // First long run: no more than your recent longest, and no more than ~75% of a normal week
  let longBase = clamp(Math.min(fitness.longestKm || 99, Math.max(10, (fitness.weeklyKm || 20) * 0.75)), 8, maxLong);

  const out = [];
  let vol = startKm;
  let peakVolReached = startKm;
  let peakLong = longBase;
  const longHist = [];
  const counters = { Base: 0, Build: 0, Peak: 0, Taper: 0 };
  // Midweek build (club plans): easy km added around the club runs, one run per normal week, Fri first then Mon
  let friX = 0, monX = 0;

  for (let w = 0; w < weeks; w++) {
    const mon = addDays(firstWeekMon, w * 7);
    let phase, taperStep = 0;
    if (w < baseW) phase = 'Base';
    else if (w < baseW + buildW) phase = 'Build';
    else if (w < trainWeeks) phase = 'Peak';
    else { phase = 'Taper'; taperStep = w - trainWeeks; }
    const isRaceWeek = !noRace && w === weeks - 1;

    // Volume
    const cutback = phase !== 'Taper' && w > 0 && (w + 1) % 4 === 0 && w < trainWeeks - 1;
    const inWeek = (date, m) => date >= m && date <= addDays(m, 6);
    const hasB = (settings.bRaces || []).some((r) => r?.date && inWeek(r.date, mon));
    const postB = (settings.bRaces || []).some((r) => r?.date && inWeek(r.date, addDays(mon, -7)));
    let prevWasHold = out.length ? out[out.length - 1].hold : true;
    let weekKm, longKm;
    if (phase === 'Taper') {
      const f = taperWeeks === 3 ? [0.75, 0.58, 0.4][taperStep] : taperWeeks === 2 ? [0.65, 0.45][taperStep] : 0.55;
      weekKm = peakVolReached * f;
      longKm = isRaceWeek ? R.km : peakLong * (taperStep === 0 ? 0.7 : 0.5);
    } else {
      // Grow only from a normal week; cutback, B-race and post-race weeks hold the line (max +7%/week)
      if (w > 0 && !cutback && !hasB && !postB && !prevWasHold) vol = Math.min(peak, vol * 1.07, vol + 5);
      weekKm = cutback ? vol * 0.8 : postB ? vol * 0.85 : vol;
      peakVolReached = Math.max(peakVolReached, weekKm);
      if (!cutback && w > 0) longBase = Math.min(maxLong, longBase + 1.6);
      // With fixed club runs, the long run follows its own progression (capped at ~3 h) rather than a share of the week
      longKm = settings.club && Object.values(settings.club.days || {}).some((c) => c?.type && c.type !== 'none') ? longBase : Math.min(longBase, weekKm * Math.max(longPct, R.kind === 'marathon' ? 0.45 : 0.5));
      // Single-run spike guard (Frandsen et al., BJSM 2025): never more than 10% over the longest run of the last ~30 days
      const recent = longHist.slice(-4); if (w < 4 && fitness.longestKm) recent.push(fitness.longestKm);
      const spikeCap = recent.length ? Math.max(...recent) * 1.1 : Infinity;
      if (longKm > spikeCap) { longKm = spikeCap; if (!cutback) longBase = Math.min(longBase, spikeCap); }
      if (cutback) longKm *= 0.75;
      peakLong = Math.max(peakLong, longKm);
    }

    // Build days
    const days = [];
    const qn = counters[phase]++;
    const club = settings.club;
    const clubDays = club ? Object.entries(club.days || {}).filter(([i, c]) => c && c.type && c.type !== 'none' && +i !== longDay) : [];
    if (clubDays.length) {
      const slots = Array(7).fill('rest');
      slots[longDay] = 'L';
      clubDays.forEach(([i, c]) => { slots[+i] = c.type === 'hills' ? 'CH' : 'CE'; });
      let extra = runDays - clubDays.length - 1;
      const sdow = settings.oneSession ? (settings.strengthDow || []).map(Number) : [];
      for (const pass of [0, 1]) for (const i of [1, 3, 5, 0, 2, 4, 6]) { if (extra <= 0) break; if (slots[i] === 'rest' && i !== longDay && (pass || !sdow.includes(i))) { slots[i] = 'E'; extra--; } }
      for (let i = 0; i < 7; i++) days[i] = { slot: slots[i] };
    } else {
      const tpl = TEMPLATES[runDays];
      for (let i = 0; i < 7; i++) days[(i + shift + 7) % 7] = { slot: tpl[i] };
    }
    const clubName = club?.name || 'Run club';
    const mpFinishThisWeek = R.finish && ((phase === 'Peak' && !cutback) || (phase === 'Build' && qn % 2 === 1 && !cutback));
    const cmpIdx = (longDay + 5) % 7; // club run 2 days before the long run can carry MP work
    const ceIdx = days.map((x, i) => (x.slot === 'CE' ? i : -1)).filter((i) => i >= 0);
    // The club run before the long run gets the extras first, plus sprints/strides. It can never be the day after the long run.
    const afterLong = (longDay + 1) % 7; const okIdx = ceIdx.filter((i) => i !== afterLong);
    const friIdx = okIdx.includes(cmpIdx) ? cmpIdx : okIdx[okIdx.length - 1];
    const monIdx = ceIdx.find((i) => i !== friIdx);                                       // the other club run (easy km only)
    const friMp = phase === 'Build' && !cutback && !isRaceWeek && !mpFinishThisWeek && friIdx === cmpIdx;
    const normalWk = w > 0 && phase !== 'Taper' && !cutback && !hasB && !postB && !isRaceWeek;
    // One run grows per normal week, by 1 km: Fri to +3 (10 km), then Mon to +2 (9 km). Fri doesn't grow in a marathon-pace week.
    if (clubDays.length && normalWk) { if (friIdx != null && friX < 3 && !friMp) friX++; else if (monIdx != null && monX < 2) monX++; }
    const extrasOn = normalWk || (w > 0 && phase !== 'Taper' && !cutback && !hasB && !postB && !isRaceWeek);
    const ceCount = days.filter((x) => x.slot === 'CE').length;
    const eCount = days.filter((x) => x.slot === 'E').length;
    const hillsKm = clamp(Math.round(weekKm * 0.2), 6, 10);
    const longForBudget = isRaceWeek ? 0 : longKm;
    // Club flat runs: share of the week's budget, but never below a floor that ramps 5 km -> usual club distance by week 4
    const ceFloor = Math.min(7, 5 + w * 0.7);
    const ceKm = ceCount ? clamp(Math.round((weekKm - longForBudget - (days.some((x) => x.slot === 'CH') ? hillsKm : 0) - eCount * 5) / ceCount), Math.round(ceFloor), 10) : 0;
    const strideWeek = (phase === 'Base' && qn >= 2) || phase === 'Build';
    const EASY_DETAIL = `Truly easy: keep heart rate under ~${hrE} and walk the uphills if it climbs. Cadence: shorter, quicker steps.`;
    let fixedKm = 0;
    const easyIdx = [];
    days.forEach((d, i) => {
      const date = addDays(mon, i);
      d.date = date;
      if (d.slot === 'rest') Object.assign(d, { kind: 'rest', title: 'Rest', km: 0, pace: null, detail: 'Full rest or a gentle walk.' });
      else if (d.slot === 'CH') {
        const c = club.days[i];
        if (isRaceWeek || (phase === 'Taper' && taperStep >= 1)) Object.assign(d, { kind: 'easy', title: `${clubName}: easy jog`, km: 6, pace: 'easy', detail: 'Skip the hills this week. Jog with the group or 30–40 min easy solo.' });
        else {
          const half = cutback || phase === 'Taper';
          const eff = phase === 'Base' ? 'Strong but controlled, about 8/10: the last rep should feel like the first.' : 'Push the climbs a little harder (8–9/10), but stop a rep early if your form goes.';
          const short = hillsKm <= 6 && !half;
          const hKm = half ? 6 : hillsKm; const hMin = half ? 30 : short ? 35 : (c.min || 45);
          Object.assign(d, { kind: 'quality', title: `${clubName}: hill repeats`, km: hKm, min: hMin, pace: null, paceText: 'Effort, not pace', detail: `${hMin} minutes in total: 5 easy, ${Math.max(10, hMin - 10)} of hill repeats, 5 easy, then stop${hMin < (c.min || 45) ? ', even if the group keeps going' : ''}. ${half ? 'Lighter week: about half the reps. ' : ''}${eff} Walk the downhills (easier on the knees). Optional: 1–2 km easy before the club session.` });
        }
        fixedKm += d.km;
      } else if (d.slot === 'CE') {
        const c = club.days[i];
        const ckm = ceKm || +c.km || 7;
        if (i === cmpIdx && phase === 'Build' && !cutback && !isRaceWeek && !mpFinishThisWeek) {
          const mpKm = Math.max(3, Math.min(5, ckm - 3));
          Object.assign(d, { kind: 'mp', title: `${clubName} + ${R.paceName}`, km: ckm, pace: 'mp', detail: `With the club: 2 km easy, ${mpKm} km @ ${R.paceName} (${fmtPace(p.mp)}/km), then easy to finish.` });
        } else {
          // Hill sprints go on the club run before the long run (never the day after it), not in a marathon-pace week
          const sprints = settings.clubHills && ['Build', 'Peak'].includes(phase) && !cutback && !isRaceWeek && !postB && i === friIdx && !friMp;
          // Easy km around the club run: shown as separate steps (before first, up to 2 km; the rest after)
          const x = !extrasOn ? 0 : i === friIdx ? friX : i === monIdx ? monX : 0;
          const pre = Math.min(2, x), post = x - pre;
          const clubLbl = (k) => x ? `${pre} km easy + club ${ckm} km${post ? ` + ${post} km easy` : ''}` : `${k} km`;
          if (sprints) { Object.assign(d, { kind: 'easy', title: `${clubName}: ${clubLbl(ckm)} + hill sprints`, km: ckm + x, clubKm: x ? ckm : undefined, pre: pre || undefined, post: post || undefined, pace: 'easy', hillSprints: true, detail: `${EASY_DETAIL} Near the end: 6–8 × 10-second hill sprints, fast but relaxed, then walk all the way back down. Short enough not to tire you; great for power and tendon strength.` }); fixedKm += d.km; return; }
          // Strides on the club run before the long run (never the day after it), not in a marathon-pace week
          const strides = strideWeek && !cutback && !isRaceWeek && i === friIdx && !friMp;
          Object.assign(d, { kind: 'easy', title: `${clubName}: ${isRaceWeek ? `${Math.min(ckm, 5)} km` : clubLbl(ckm)}`, km: isRaceWeek ? Math.min(ckm, 5) : ckm + x, clubKm: x && !isRaceWeek ? ckm : undefined, pre: !isRaceWeek && pre ? pre : undefined, post: !isRaceWeek && post ? post : undefined, pace: 'easy', detail: `${EASY_DETAIL} Run your own pace, not the group's.${strides ? ' Finish with 4×20 s strides (relaxed, quick feet).' : ''}` });
        }
        fixedKm += d.km;
      }
      else if (d.slot === 'L') {
        if (isRaceWeek) Object.assign(d, { kind: 'race', title: 'RACE DAY', km: R.kind === 'marathon' ? R.km : round1(R.km), pace: 'mp', detail: `Goal pace ${fmtPace(p.mp)}/km. Start 5–10 s/km slower for the first 5 km.` });
        else {
          const mpFinish = !R.finish ? 0 : phase === 'Peak' && !cutback ? Math.round(longKm * (R.kind === 'half' ? 0.3 : 0.35)) : phase === 'Build' && qn % 2 === 1 && !cutback ? Math.round(longKm * 0.2) : 0;
          Object.assign(d, { kind: 'long', title: mpFinish ? (R.kind === 'marathon' ? 'Long run, MP finish' : 'Long run, race-pace finish') : 'Long run', km: round1(longKm), pace: 'long', detail: mpFinish ? `Easy for ${round1(longKm - mpFinish)} km, finish with ${mpFinish} km @ ${R.paceName} (${fmtPace(p.mp)}/km). Practise race fuelling.` : `Steady and conversational. Heart rate under ~${hrL}: the pace range is a ceiling, not a target (heat and hills will slow you, that's fine).${longKm >= 15 ? ' Take a gel every 30–40 min on runs over 90 min.' : ''}` });
        }
        fixedKm += d.km;
      } else if (d.slot === 'Q') {
        const q = isRaceWeek ? { kind: 'quality', title: 'Race-week tune-up', pace: 'mp', detail: `5 km easy with 4×1 min @ ${R.paceName}`, km: 5 } : cutback ? { kind: 'quality', title: 'Easy + strides', pace: 'easy', detail: 'Cutback week. Easy run with 6×20 s strides.', km: null } : qualityWorkout(phase, qn, p, qn, R);
        Object.assign(d, q);
        // Low-volume weeks: shrink the session so it stays ~1/3 of the week
        if (q.title === 'Hills') { /* short by design */ } else if (q.km && q.km > weekKm * 0.34 && q.pace !== 'interval') {
          const work = Math.max(3, Math.round(weekKm * 0.34 - WU - CD));
          Object.assign(d, { title: 'Tempo', pace: 'tempo', detail: `${WU} km easy, ${work} km continuous @ threshold, ${CD} km easy`, km: WU + CD + work });
          q.km = d.km;
        } else if (q.km && q.km > weekKm * 0.34) {
          const reps = Math.max(4, Math.round((weekKm * 0.34 - WU - CD) / 1.6));
          Object.assign(d, { detail: `${WU} km easy, ${reps}×800 m @ interval pace, 2 min jog, ${CD} km easy`, km: WU + CD + reps * 1.2 });
          q.km = d.km;
        }
        if (q.km) { d.km = round1(q.km); fixedKm += d.km; } else easyIdx.push(i);
      } else if (d.slot === 'Q2') {
        if (phase === 'Base' || cutback || isRaceWeek) { Object.assign(d, { kind: 'easy', title: 'Easy run', pace: 'easy', detail: 'Relaxed, conversational.' }); easyIdx.push(i); }
        else {
          const m = mpWorkout(phase, qn, R);
          const cap = weekKm * 0.25;
          if (m.km > cap && R.kind !== '10k') { const mpKm = Math.max(4, Math.round(cap - WU - CD)); m.km = WU + CD + mpKm; m.detail = `${WU} km easy, ${mpKm} km @ ${R.paceName}, ${CD} km easy`; }
          Object.assign(d, m, { km: round1(m.km) }); fixedKm += d.km;
        }
      } else {
        Object.assign(d, { kind: 'easy', title: 'Easy run', pace: 'easy', detail: hasClub ? EASY_DETAIL : 'Relaxed, conversational.' });
        easyIdx.push(i);
      }
    });
    // Race week: the total excludes the race itself for distribution
    const budget = isRaceWeek ? weekKm : weekKm;
    const remaining = Math.max(0, budget - fixedKm);
    const per = easyIdx.length ? Math.max(isRaceWeek ? 4 : weekKm < 20 ? 3 : 5, remaining / easyIdx.length) : 0;
    easyIdx.forEach((i) => { days[i].km = round1(Math.min(per, isRaceWeek ? 6 : 16)); });
    if (isRaceWeek) {
      const raceIdx = days.findIndex((d) => d.kind === 'race');
      // Day before the race: short shake-out if it's a run day, else leave
      if (raceIdx > 0 && days[raceIdx - 1].kind !== 'rest') Object.assign(days[raceIdx - 1], { kind: 'easy', title: 'Shake-out', km: 3, pace: 'easy', detail: '15–20 min very easy + 3 strides.' });
      // Anything after race day: rest
      for (let i = raceIdx + 1; i < 7; i++) Object.assign(days[i], { kind: 'rest', title: 'Recover', km: 0, pace: null, detail: 'Walk, eat, celebrate.' });
    }

    // Keep the week within ~5% of its volume target: trim MP run, then long run, then quality
    if (!isRaceWeek) {
      let over = days.reduce((a, d) => a + (d.km || 0), 0) - weekKm * 1.05;
      const mpDay = days.find((d) => d.kind === 'mp');
      if (over > 0 && mpDay) {
        const cut = Math.min(over, mpDay.km - (WU + CD + 4));
        if (cut > 0 && R.kind !== '10k') { const mpKm = Math.round(mpDay.km - cut - WU - CD); mpDay.km = WU + CD + mpKm; mpDay.detail = `${WU} km easy, ${mpKm} km @ ${R.paceName}, ${CD} km easy`; over -= cut; }
      }
      const longDay = days.find((d) => d.kind === 'long');
      if (over > 0 && longDay && !clubDays.length) { const floor = Math.max(0, ...days.filter((d) => d !== longDay && d.kind !== 'easy').map((d) => d.km || 0)); const cut = Math.max(0, Math.min(over, longDay.km * 0.15, longDay.km - floor)); longDay.km = round1(longDay.km - cut); over -= cut; }
    }
    // The long run is the longest run of the week: low-volume weeks shorten the easy runs rather than the long one
    { const L = days.find((d) => d.kind === 'long'); if (L && !isRaceWeek) days.forEach((d) => { if (d.kind === 'easy' && !d.club && d.km > L.km - 1) d.km = round1(Math.max(3, L.km - 1)); }); }

    // Strength (Athlete OS-based hybrid) + runner prehab
    const sessions = weekSessions(phase, taperStep, isRaceWeek, strengthDays).slice();
    const longIdx = days.findIndex((d) => d.slot === 'L');
    const clubOrder = clubDays.length ? [...days.map((d, i) => (d.kind === 'quality' ? i : -1)), ...days.map((d, i) => (d.kind === 'rest' ? i : -1)), ...days.map((d, i) => (d.kind === 'easy' ? i : -1))].filter((i) => i >= 0) : null;
    const candidates = (clubOrder || STRENGTH_PREF.map((i) => (i + shift + 7) % 7)).concat([0, 1, 2, 3, 4, 5, 6])
      .filter((i, k, arr) => arr.indexOf(i) === k)
      .filter((i) => i !== longIdx && i !== (longIdx + 6) % 7 && days[i].kind !== 'race' && !(isRaceWeek && i > longIdx) && (!settings.oneSession || days[i].kind === 'rest'));
    let dow = Array.isArray(settings.strengthDow) && settings.strengthDow.length ? settings.strengthDow.map(Number) : null;
    const freeDay = (i) => days[i] && days[i].kind === 'rest' && i !== longIdx;
    if (dow && settings.oneSession) {
      // One session a day: keep requested days that are free, slide the rest to the nearest free day
      const keep = dow.filter(freeDay), used = new Set(keep);
      dow.filter((i) => !freeDay(i)).forEach((i) => { const j = [1, -1, 2, -2, 3, -3].map((o) => (i + o + 7) % 7).find((k) => freeDay(k) && !used.has(k)); if (j != null) used.add(j); });
      dow = [...used].sort((a, b) => a - b);
    }
    // Keep at least one full rest day: drop the legs-free session next to the long run first (it costs running the least)
    const minRest = settings.oneSession ? (settings.minRest ?? 1) : 0;
    if (dow && minRest) {
      const restLeft = () => days.filter((d, i) => d.kind === 'rest' && i !== longIdx && !dow.includes(i)).length;
      while (dow.length && restLeft() < minRest) {
        const before = (longIdx + 6) % 7, after = (longIdx + 1) % 7;
        const drop = dow.includes(before) ? before : dow.includes(after) ? after : dow[dow.length - 1];
        dow = dow.filter((i) => i !== drop);
      }
    }
    if (!dow && minRest) { const rest = days.filter((d, i) => d.kind === 'rest' && i !== longIdx).length; sessions.splice(Math.max(0, rest - minRest)); }
    if (dow) {
      // Fixed strength days. Day before/after the long run (or race) gets a legs-free session.
      const legFreeFor = isRaceWeek ? 'Mobility' : phase === 'Taper' ? 'TaperU' : 'Upper';
      const pool = weekSessions(phase, taperStep, isRaceWeek, dow.length).slice();
      const ok = dow.filter((i) => days[i] && days[i].kind !== 'race' && !(isRaceWeek && i > longIdx));
      const near = (i) => i === (longIdx + 6) % 7 || i === (longIdx + 1) % 7;
      const assign = (i, type) => { days[i].strength = { type, ...strengthSession(type, kb) }; };
      // 1) days next to the long run get legs-free work; 2) other days get leg sessions; 3) leftovers fill remaining days
      ok.filter(near).forEach((i) => { const k = pool.findIndex(isLegFree); if (k >= 0) assign(i, pool.splice(k, 1)[0]); else if (pool.some((t) => !isLegFree(t)) && pool.length > ok.filter((x) => !near(x)).length) { pool.pop(); assign(i, legFreeFor); } });
      ok.filter((i) => !near(i)).forEach((i) => { const k = pool.findIndex((t) => !isLegFree(t)); if (k >= 0) assign(i, pool.splice(k, 1)[0]); });
      ok.filter((i) => !days[i].strength).forEach((i) => { if (pool.length) assign(i, pool.shift()); });
    } else sessions.forEach((type, k) => {
      const i = candidates[k]; if (i == null) return;
      days[i].strength = { type, ...strengthSession(type, kb) };
    });
    if (!isRaceWeek) days.filter((d) => d.kind === 'easy' && !d.strength).slice(0, 2).forEach((d) => { d.prehab = true; });

    days.forEach((d) => { delete d.slot; d.paceText = paceLabel(p, d.pace); });
    longHist.push(Math.max(0, ...days.filter((d) => d.kind === 'long' || d.kind === 'race').map((d) => d.km || 0)));
    const plannedKm = round1(days.reduce((a, d) => a + (d.km || 0), 0));
    out.push({ week: w + 1, mon, phase, cutback, plannedKm, days, hold: cutback || hasB || postB });
  }
  applyBRaces(out, settings.bRaces || [], p, aName);
  hillyEasyBefore(out, settings.bRaces || [], !!settings.clubHills);
  capPlannedKm(out, weeks, maxLong);
  out.flatMap((w) => w.days).forEach((d) => { if (d.hillSprints && !/hill sprints/.test(d.title)) delete d.hillSprints; if (d.hillyEasy && !/over the hill/.test(d.title)) delete d.hillyEasy; });
  if (!noRace) applyCourse(out, raceDate, R.km, +settings.raceGain || 0, settings.raceName || '');
  return { generatedAt: new Date().toISOString(), rules: PLAN_RULES, start: firstWeekMon, raceDate: noRace ? '' : raceDate, noRace, goalSec, raceKm: R.km, raceName: noRace ? 'Base' : aName, weeks: out, paces: p, inputs: { settings, fitness } };
}


// ---------- Main race course: hills or trail ----------
// Trail (15+ m of climbing per km, or 'trail' in the name): long runs in the 5 weeks before go off-road with climbing.
// Hilly road (6–15 m/km): long runs in the last 8 weeks pick hilly routes.
function applyCourse(weeks, raceDate, km, gain, name) {
  const perKm = km ? gain / km : 0;
  const trail = perKm >= 15 || /trail/i.test(name);
  if (!trail && perKm < 6) return;
  weeks.flatMap((w) => w.days).forEach((d) => {
    if (d.kind !== 'long') return;
    const back = daysBetween(d.date, raceDate);
    if (back <= 10) return;
    if (trail && back <= 35) {
      d.title = 'Trail long run'; d.pace = null; d.paceText = 'Effort: easy/steady';
      d.detail = `On trail with climbing (aim for ~${Math.round((perKm * d.km * 0.6) / 50) * 50} m of gain). Power-hike the steep bits, run the descents relaxed. Effort, not pace: keep it conversational.`;
    } else if (!trail && back <= 56) d.detail = `${d.detail} Race day is hilly (${gain} m): pick a route with rolling hills, about ${Math.round((perKm * d.km * 0.7) / 25) * 25} m of climbing.`;
  });
}

// ---------- B races (tune-up / secondary races) ----------
// Mini-taper before, race replaces the long run, structured recovery after,
// and trail-specific long runs in the 4 weeks before a trail race.
// ---------- Weekly cap on the km you actually see ----------
// Normal weeks: not cutback, not taper/race week, not a B-race week or the weeks either side of it.
// A week may be at most 12% above the last normal week. Over that, the long run is trimmed first (never below the
// last normal long run), then the easy km added around club runs (Mon, then Fri).
// The first normal week after a B race also keeps its long run to the longest pre-race long run.
const LIMIT = 1.15;
function capPlannedKm(out, n, maxLong) {
  const tot = (w) => round1(w.days.reduce((a, d) => a + (d.km || 0), 0));
  const longOf = (w) => w.days.find((d) => d.kind === 'long');
  const isB = (i) => !!out[i]?.bRace;
  let refTot = null, refLong = null, preRaceLong = 0, afterB = false;
  out.forEach((w, i) => {
    const special = w.phase === 'Taper' || i === n - 1 || isB(i) || isB(i - 1) || isB(i + 1);
    const L = longOf(w);
    const setLong = (km) => { if (!L) return; const old = L.km; L.km = round1(km); if (/Easy for [\d.]+ km/.test(L.detail)) L.detail = L.detail.replace(/Easy for [\d.]+ km/, `Easy for ${round1(L.km - (old - +(L.detail.match(/Easy for ([\d.]+) km/)[1])))} km`); };
    if (isB(i - 1)) afterB = true;
    if (!special && !w.cutback) {
      if (afterB && L && preRaceLong) { if (L.km > preRaceLong) setLong(preRaceLong); afterB = false; }
      if (refTot) {
        let over = tot(w) - refTot * LIMIT;
        if (over > 0 && L) { const cut = Math.min(over, L.km - (refLong || 0)); if (cut > 0) { setLong(L.km - cut); over -= cut; } }
        for (const d of [...w.days].reverse()) {
          if (over <= 0) break;
          if (d.clubKm) { const x = d.km - d.clubKm; const cut = Math.min(x, Math.ceil(over)); const nx = x - cut; d.km = d.clubKm + nx; over -= cut;
            d.pre = Math.min(2, nx) || undefined; d.post = nx - Math.min(2, nx) || undefined; if (!nx) { delete d.clubKm; }
            d.title = d.title.replace(/: [\d.]+ km easy \+ club ([\d.]+) km( \+ [\d.]+ km easy)?/, nx ? `: ${Math.min(2, nx)} km easy + club $1 km${nx > 2 ? ` + ${nx - 2} km easy` : ''}` : ': $1 km'); }
        }
      }
      refTot = tot(w); refLong = L?.km || refLong;
      if (L && out.slice(i + 1).some((x, k) => isB(i + 1 + k))) preRaceLong = Math.max(preRaceLong, L.km); // longest normal long run before a B race
    }
    w.plannedKm = tot(w);
  });
}
export function bRaceRecoveryDays(km, gain = 0) {
  return Math.max(2, Math.ceil(km / 8 + gain / 600));
}
function hillyEasyBefore(weeks, races, clubHills) {
  if (!clubHills) return;
  races.filter((r) => r.date && (+r.gain > 300 || /trail/i.test(r.name || ''))).forEach((r) => {
    weeks.flatMap((w) => w.days).forEach((d) => {
      const back = daysBetween(d.date, r.date);
      // The club run before the long run (Friday), never the day after the long run
      if (back > 7 && back <= 28 && d.kind === 'easy' && dayIdx(d.date) === 4 && !d.hillSprints && /: /.test(d.title)) {
        d.title = `${d.title}, over the hill`; d.hillyEasy = true;
        d.detail = `Route this easy run over the hill on purpose: one full climb at easy effort. Climbing practice for ${r.name || 'the trail race'} without a hard session. Easy heart rate the whole way; walk the steep bits if it climbs.`;
      }
    });
  });
}
const dayIdx = (date) => (new Date(date + 'T00:00:00').getDay() + 6) % 7;
function applyBRaces(weeks, races, p, aName = 'The marathon') {
  const allDays = weeks.flatMap((w) => w.days.map((d) => ({ d, w })));
  const find = (date) => allDays.find((x) => x.d.date === date);
  const easy = (km, title = 'Easy run', detail = 'Relaxed, conversational.') => ({ kind: 'easy', title, km: round1(km), pace: 'easy', detail, paceText: paceLabel(p, 'easy') });
  const rest = (title = 'Rest', detail = 'Full rest or a gentle walk.') => ({ kind: 'rest', title, km: 0, pace: null, detail, paceText: '' });

  for (const r of races) {
    if (!r?.date || !r.km) continue;
    const hit = find(r.date);
    if (!hit) continue;
    const km = +r.km, gain = +r.gain || 0;
    const trail = gain > 300 || /trail/i.test(r.name || '');
    const raceWeek = hit.w;

    // 4 weeks before a trail race: long runs become trail runs with climbing
    if (trail) {
      for (let back = 1; back <= 28; back++) {
        const x = find(addDays(r.date, -back));
        if (x && x.d.kind === 'long' && back > 6) {
          x.d.title = 'Trail long run';
          x.d.detail = `On trail with climbing (aim for ~${Math.round((gain / km) * x.d.km * 0.6 / 50) * 50} m of gain). A course practice run with a club is ideal; solo works too. Practise power-hiking steep climbs and running the descents relaxed. Effort, not pace: keep it conversational.`;
          x.d.pace = null; x.d.paceText = 'Effort: easy/steady';
        }
      }
    }

    // Race day replaces whatever was planned (usually the long run)
    const raceIdx = raceWeek.days.findIndex((d) => d.date === r.date);
    const removedLong = raceWeek.days.find((d) => d.kind === 'long' && d.date !== r.date);
    Object.assign(hit.d, {
      kind: 'race', title: `B RACE: ${r.name || 'Tune-up'}`, km: round1(km), pace: null, paceText: trail ? 'Effort: controlled' : '', strength: undefined,
      detail: trail
        ? `${km} km, ${gain} m gain. Run it as a hard long run, not an all-out race: walk the steep climbs, stay in control on the descents (they cost you the most recovery). Fuel every 30–40 min. ${aName} is the A race.`
        : `${km} km at controlled race effort. Fuel as you would on race day.`,
    });
    delete hit.d.strength;
    if (removedLong) Object.assign(removedLong, easy(Math.min(removedLong.km, 10), 'Easy run', 'Long run replaced by the race this week.'));

    // Mini-taper: no hard running or strength in the 3 days before; day before short or off
    for (let back = 1; back <= 3; back++) {
      const x = find(addDays(r.date, -back)); if (!x) continue;
      delete x.d.strength;
      if (x.d.kind === 'rest') continue;
      if (back === 1) Object.assign(x.d, easy(3, 'Shake-out', '15–20 min very easy + 3 strides. Lay out gear and fuel.'));
      else if (['quality', 'mp', 'long'].includes(x.d.kind)) Object.assign(x.d, easy(Math.min(x.d.km || 6, 6), 'Easy run', 'Pre-race week: keep it easy.'));
    }
    // Other easy days in race week: capped so the race carries the load
    raceWeek.days.forEach((d) => { if (d.date < r.date && d.kind === 'easy') d.km = Math.min(d.km, d.date >= addDays(r.date, -3) ? (d.title === 'Shake-out' ? 3 : 6) : 8); });
    // Long run in the week before: trimmed so you arrive fresh
    for (let back = 5; back <= 9; back++) {
      const x = find(addDays(r.date, -back));
      if (x && x.d.kind === 'long') { x.d.km = round1(x.d.km * 0.7); x.d.detail += ' Shortened: race next weekend.'; }
    }
    // The week's quality session, if earlier than that, is trimmed
    raceWeek.days.forEach((d) => {
      if (d.date < addDays(r.date, -3) && ['quality', 'mp'].includes(d.kind) && !/strides/i.test(d.title)) { d.km = round1(d.km * 0.75); d.detail += ' (Race week: do ~3/4 of the reps.)'; }
    });

    // Recovery after
    const recDays = bRaceRecoveryDays(km, gain);
    for (let fwd = 1; fwd <= recDays; fwd++) {
      const x = find(addDays(r.date, fwd)); if (!x) continue;
      const lower = x.d.strength && fwd <= 3;
      if (lower) delete x.d.strength;
      if (fwd === 1) Object.assign(x.d, rest('Recover', 'Walk 20–30 min, eat well, sleep. Legs up.'));
      else if (fwd === 2) Object.assign(x.d, x.d.kind === 'rest' ? {} : easy(Math.min(5, x.d.km || 5), 'Recovery jog', 'Optional. 30 min max, very easy, flat.'));
      else if (['quality', 'mp'].includes(x.d.kind)) Object.assign(x.d, easy(Math.min(x.d.km, 8), 'Easy run', `Recovering from ${r.name || 'the race'}: no hard efforts yet.`));
      else if (x.d.kind === 'long') { x.d.km = round1(x.d.km * 0.7); x.d.detail = 'Shortened: still recovering from the race. Easy throughout.'; }
    }
    // First long run after the recovery window: shorter, no marathon-pace finish, if within 10 days
    for (let fwd = recDays + 1; fwd <= 10; fwd++) {
      const x = find(addDays(r.date, fwd));
      if (x && x.d.kind === 'long') { Object.assign(x.d, { title: 'Long run', km: round1(x.d.km * 0.8), pace: 'long', paceText: paceLabel(p, 'long'), detail: 'First long run back after the race: easy throughout, no marathon-pace work yet.' }); break; }
    }
    [...weeks].forEach((w) => { w.plannedKm = round1(w.days.reduce((a, d) => a + (d.km || 0), 0)); });
    raceWeek.bRace = r.name || 'B race';
  }
}

export { DAY_NAMES, dayIndex };
