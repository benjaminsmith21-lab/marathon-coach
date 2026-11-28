// "If you raced today" estimate for the main race, from three kinds of evidence:
//  1. race results you've entered (strongest)
//  2. hard efforts Garmin recorded (5 km+, high heart rate)
//  3. VO2 max, discounted for how much endurance training you've actually done (weakest)
// Every source is converted to the race distance with Riegel's formula. First-timers fade more, so long
// races get a bigger exponent. This is an estimate with a range, not a promise.
import { marathonFromVo2 } from './plan.js';

const riegel = (t, d1, d2, e) => t * Math.pow(d2 / d1, e);
const expFor = () => 1.06;

// Endurance discount: low weekly volume and short long runs cost time in longer races
function volumeFactor(raceKm, weeklyKm, longestKm) {
  if (raceKm < 15) return 1;
  const scale = raceKm >= 30 ? 1 : 0.45;
  const vol = weeklyKm < 30 ? 0.10 : weeklyKm < 45 ? 0.06 : weeklyKm < 60 ? 0.035 : 0.015;
  const need = raceKm >= 30 ? 28 : 16;
  const lr = longestKm >= need ? 0 : longestKm >= need * 0.75 ? 0.025 : 0.05;
  return 1 + (vol + lr) * scale;
}

/**
 * ctx: { raceKm, today, addDays, results:[{date, km, sec, name}], activities, vo2, maxHr, weeklyKm, longestKm }
 * returns { sec, lo, hi, sources:[{kind, label, sec}] } or null
 */
export function predict(ctx) {
  const { raceKm, today, addDays } = ctx;
  const vf = volumeFactor(raceKm, ctx.weeklyKm || 0, ctx.longestKm || 0);
  const vfp = 1 + (vf - 1) * 0.6; // real race/effort data already carries some of your endurance
  const sources = [];
  // Races found in your Garmin history: marked as a race, or named like one. Hilly ones are skipped.
  const RACE_NAME = /\b(race|parkrun|half|marathon|10k|5k|fun run|pb|time trial)\b/i;
  const auto = (ctx.activities || []).filter((a) => a.type === 'run' && a.km >= 3 && a.sec > 0 && (a.race || RACE_NAME.test(a.name || '')) && !((a.gain || 0) / a.km > 15) && !/trail/i.test(a.name || ''))
    .map((a) => ({ name: a.name, date: a.date, km: a.km, sec: a.sec }));
  const seen = new Set((ctx.results || []).map((r) => r.date));
  ctx = { ...ctx, results: [...(ctx.results || []), ...auto.filter((r) => !seen.has(r.date))] };
  // 1. Results in the last 9 months (flat races only: big elevation makes them unreliable)
  const since = addDays(today, -270);
  (ctx.results || []).filter((r) => r.date >= since && r.km >= 3 && r.sec > 0 && !(+r.gain > 300)).forEach((r) => {
    const t = riegel(r.sec, r.km, raceKm, expFor(raceKm, r.km)) * (r.km < raceKm ? vfp : 1);
    sources.push({ kind: 'result', label: r.name || `${r.km} km race`, date: r.date, actual: r.sec, sec: t, w: 3 });
  });
  // 2. Hard efforts: 5 km+, average HR at least 88% of max, last 8 weeks. Take the best two.
  if (ctx.maxHr) {
    const eff = (ctx.activities || []).filter((a) => a.type === 'run' && a.date >= addDays(today, -56) && a.km >= 5 && a.hr && a.hr >= ctx.maxHr * 0.88 && a.sec > 0)
      .map((a) => ({ a, t: riegel(a.sec, a.km, raceKm, expFor(raceKm, a.km)) * (a.km < raceKm ? vfp : 1) })).sort((x, y) => x.t - y.t).slice(0, 2);
    eff.forEach(({ a, t }) => sources.push({ kind: 'effort', label: `A hard ${a.km} km run`, date: a.date, actual: a.sec, sec: t, w: 1.5 }));
  }
  // 3. VO2 max: race potential if fully trained, discounted by real training
  if (ctx.vo2) {
    const m = marathonFromVo2(ctx.vo2);
    if (m) sources.push({ kind: 'vo2', label: `Your VO2 max (${ctx.vo2})`, sec: riegel(m, 42.195, raceKm, 1.06) * vf * (raceKm >= 30 ? 1.04 : 1.02), w: 1 });
  }
  if (!sources.length) return null;
  const W = sources.reduce((a, s) => a + s.w, 0);
  const sec = sources.reduce((a, s) => a + s.sec * s.w, 0) / W;
  const spread = Math.max(...sources.map((s) => Math.abs(s.sec - sec) / sec));
  const band = Math.min(0.08, Math.max(sources.some((s) => s.kind === 'result') ? 0.025 : 0.04, spread * 0.6));
  return { sec: Math.round(sec), lo: Math.round(sec * (1 - band)), hi: Math.round(sec * (1 + band)), sources: sources.map(({ w, ...s }) => ({ ...s, sec: Math.round(s.sec) })), vf };
}

export function fmtRace(sec) {
  sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
