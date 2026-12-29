import { overPlan, underPlan } from './session.js';
// Run debrief: turns a run (+ optional per-km splits) into a blunt verdict, a few ranked insights and one fix.
// Insights are scored for relevance, then penalised if the same angle was used in recent debriefs, so it doesn't repeat itself.

const fmtP = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtDur = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}:${String(m).padStart(2, '0')} h` : `${m} min`; };
const hash = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

// Pick a phrasing, avoiding the one used last time for this key
function variant(key, list, ctx) {
  const last = ctx.hist?.v?.[key];
  let i = hash(`${ctx.run.date}:${key}`) % list.length;
  if (list.length > 1 && i === last) i = (i + 1) % list.length;
  ctx._v[key] = i;
  return list[i];
}

// Distance-weighted averages over a slice of splits
function seg(sp) {
  const d = sum(sp, (x) => x.d), t = sum(sp, (x) => x.sec);
  const hrW = sp.filter((x) => x.hr); const hrD = sum(hrW, (x) => x.d);
  const gapW = sp.filter((x) => x.gap); const gapD = sum(gapW, (x) => x.d);
  const cadW = sp.filter((x) => x.cad); const cadD = sum(cadW, (x) => x.d);
  return {
    d, t, pace: d ? t / d : null,
    hr: hrD ? sum(hrW, (x) => x.hr * x.d) / hrD : null,
    gap: gapD ? sum(gapW, (x) => x.gap * x.d) / gapD : null,
    cad: cadD ? sum(cadW, (x) => x.cad * x.d) / cadD : null,
    gain: sum(sp, (x) => x.gain || 0), loss: sum(sp, (x) => x.loss || 0),
  };
}
function halves(sp) {
  const total = sum(sp, (x) => x.d); let acc = 0; const a = [], b = [];
  sp.forEach((x) => { (acc + x.d / 2 <= total / 2 ? a : b).push(x); acc += x.d; });
  return [seg(a), seg(b)];
}

// ---------- What the session prescribed ----------
// reps: n × distance at a target; cont: one block at a target (tempo, race-pace run, race-pace finish);
// pickups: an easy run with short fast bits (strides, sprints, a tune-up) that shouldn't count against easy-day checks.
export function parseWork(p) {
  if (!p || !p.km) return null;
  const det = p.detail || ''; const ttl = p.title || '';
  const key = (name) => (/threshold/i.test(name) ? 'tempo' : /interval/i.test(name) ? 'interval' : 'mp');
  const nameOf = (k, raw) => (k === 'tempo' ? 'threshold' : k === 'interval' ? 'interval pace' : (raw || 'race pace').trim());
  let m;
  if (p.hillSprints || /strides|×\s*\d+\s*min @|×1 min @/i.test(det) || /strides|tune-up|shake-out/i.test(ttl)) return { type: 'pickups' };
  if ((m = det.match(/(\d+)×([\d.]+)\s*(km|m)\s*@\s*([a-z0-9 -]*?pace|threshold)/i))) { const k = key(m[4]); return { type: 'reps', n: +m[1], km: m[3] === 'm' ? +m[2] / 1000 : +m[2], key: k, name: nameOf(k, m[4]) }; }
  if ((m = det.match(/(\d+)\s*min continuous @ threshold/i))) return { type: 'cont', min: +m[1], key: 'tempo', name: 'threshold' };
  if ((m = det.match(/([\d.]+)\s*km continuous @ threshold/i))) return { type: 'cont', km: +m[1], key: 'tempo', name: 'threshold' };
  if ((m = det.match(/finish with ([\d.]+)\s*km @\s*([a-z -]*?pace)/i))) return { type: 'cont', km: +m[1], key: 'mp', name: m[2].trim(), finish: true };
  if ((m = det.match(/([\d.]+)\s*km @\s*([a-z -]*?pace)/i))) { const k = key(m[2]); return { type: 'cont', km: +m[1], key: k, name: nameOf(k, m[2]) }; }
  return null;
}
// The prescribed range itself (race pace gets ±3 s/km). Judging adds its own small tolerance on top.
const workRange = (w, P) => (!P ? null : w.key === 'mp' ? [P.mp - 3, P.mp + 3] : P[w.key] ? [P[w.key][0], P[w.key][1]] : null);

// ---------- What you actually did ----------
// Prefers watch laps marked as work steps; otherwise finds the fast stretches in the time series.
export function findEfforts(det, w, P) {
  const R = workRange(w, P); if (!det || !R || !P) return null;
  const tgt = (R[0] + R[1]) / 2; const easy = (P.easy[0] + P.easy[1]) / 2;
  const thr = (tgt + easy) / 2; // s/km: anything quicker than halfway between target and easy counts as effort
  const expSec = w.km ? w.km * tgt : w.min * 60; const expM = w.km ? w.km * 1000 : (w.min * 60 / tgt) * 1000;
  const planned = w.type === 'reps' ? w.n * expM : expM;
  const mk = (sec, m, hr, hrMax, d0) => ({ sec, m, pace: m > 0 ? sec / (m / 1000) : null, hr: hr || null, hrMax: hrMax || null, d0 });
  // 1. Watch laps from the structured workout
  const laps = (det.laps || []).filter((l) => l.sec > 0 && l.m > 0);
  if (laps.some((l) => l.type)) {
    let acc = 0; const work = [];
    laps.forEach((l) => { if (!/warm|cool|rest|recov/i.test(l.type || '') && l.sec / (l.m / 1000) < thr) work.push(mk(l.sec, l.m, l.hr, l.hrMax, acc)); acc += l.m; });
    const tot = sum(work, (x) => x.m);
    if (work.length && tot >= planned * 0.5 && tot <= planned * 1.6) return { src: 'laps', list: w.type === 'cont' ? [merge(work)] : work, R };
  }
  // 2. Time series: smoothed speed over ~30 s, stretches quicker than the threshold
  const S = det.ser; if (!S || S.t.length < 30) return { src: null, list: [], R };
  const n = S.t.length; const v = new Array(n); let a = 0, b = 0;
  for (let i = 0; i < n; i++) { while (S.t[i] - S.t[a] > 15) a++; while (b < n - 1 && S.t[b + 1] - S.t[i] <= 15) b++; v[i] = S.t[b] > S.t[a] ? (S.d[b] - S.d[a]) / (S.t[b] - S.t[a]) : 0; }
  const vThr = 1000 / thr; const gap = w.type === 'cont' ? 90 : 15;
  let segs = []; let st = -1;
  for (let i = 0; i < n; i++) { const on = v[i] >= vThr; if (on && st < 0) st = i; if ((!on || i === n - 1) && st >= 0) { segs.push([st, on ? i : i - 1]); st = -1; } }
  segs = segs.reduce((o, sg) => { const l = o[o.length - 1]; if (l && S.t[sg[0]] - S.t[l[1]] < gap) l[1] = sg[1]; else o.push([...sg]); return o; }, []);
  const minSec = w.type === 'cont' ? expSec * 0.3 : Math.max(30, expSec * 0.5);
  let list = segs.filter(([i, j]) => S.t[j] - S.t[i] >= minSec).map(([i, j]) => {
    const hs = S.hr.slice(i, j + 1).filter(Boolean);
    return { ...mk(S.t[j] - S.t[i], S.d[j] - S.d[i], hs.length ? Math.round(hs.reduce((x, y) => x + y, 0) / hs.length) : null, hs.length ? Math.max(...hs) : null, S.d[i]), i, j };
  });
  if (w.type === 'cont' && list.length) {
    // one block: the longest stretch, with first and second half for evenness and drift
    const e = list.reduce((x, y) => (y.sec > x.sec ? y : x));
    const mid = S.d[e.i] + e.m / 2; let k = e.i; while (k < e.j && S.d[k] < mid) k++;
    const half = (i, j) => { const hs = S.hr.slice(i, j + 1).filter(Boolean); return { pace: (S.t[j] - S.t[i]) / ((S.d[j] - S.d[i]) / 1000), hr: hs.length ? hs.reduce((x, y) => x + y, 0) / hs.length : null }; };
    e.h1 = half(e.i, k); e.h2 = half(k, e.j); list = [e];
  }
  if (w.type === 'reps' && list.length > w.n + 2) list = [...list].sort((x, y) => y.sec - x.sec).slice(0, w.n).sort((x, y) => x.d0 - y.d0);
  return { src: 'series', list, R };
  function merge(ws) { const sec = sum(ws, (x) => x.sec), m = sum(ws, (x) => x.m); const hrs = ws.filter((x) => x.hr); return mk(sec, m, hrs.length ? Math.round(sum(hrs, (x) => x.hr * x.sec) / sum(hrs, (x) => x.sec)) : null, Math.max(0, ...ws.map((x) => x.hrMax || 0)) || null, ws[0].d0); }
}

export function buildDebrief(ctx) {
  ctx._v = {};
  const r = ctx.run; const p = ctx.plan || {};
  const work = parseWork(p); const pickups = work?.type === 'pickups';
  // An easy run with strides or a tune-up is an easy run: judge it like one
  const kind = r.race ? 'race' : pickups && p.kind === 'quality' ? 'easy' : p.kind || 'easy';
  const isHill = /hill repeats/i.test(p.title || '') || p.title === 'Hills';
  const isWork = !isHill && work && (work.type === 'reps' || work.type === 'cont');
  const easyDay = ['easy', 'long', 'rest', 'strength'].includes(kind);
  const cap = kind === 'long' ? ctx.caps.long : ctx.caps.easy;
  const moving = r.moving || r.sec; const pace = moving / r.km;
  const sp = (ctx.splits || []).filter((x) => x.d >= 0.3 && x.sec > 0);
  const full = sp.filter((x) => x.d >= 0.9);
  const hilly = (r.gain || 0) / r.km >= 9 || (r.gain || 0) >= 150;
  const gapAll = sp.length && sp.some((x) => x.gap) ? seg(sp).gap : null;
  const ins = [];
  const add = (o) => o && ins.push(o);
  const st = { pace, cap, kind, hilly, gapAll };
  // Easy runs are judged on effort, not pacing: slowing down on an easy day is not a fault
  const paced = kind === 'long' || kind === 'race' || kind === 'quality' || moving >= 75 * 60;
  const short = moving < 60 * 60;

  // ---------- Pacing ----------
  if (sp.length >= 4 && paced) {
    const [h1, h2] = halves(sp);
    const use = hilly && h1.gap && h2.gap ? 'gap' : 'pace';
    const diff = Math.round(h2[use] - h1[use]); st.split = diff;
    const paces = full.map((x) => x.sec / x.d);
    const fast = full.reduce((m, x) => (x.sec / x.d < m.sec / m.d ? x : m), full[0]);
    const slow = full.reduce((m, x) => (x.sec / x.d > m.sec / m.d ? x : m), full[0]);
    const fi = full.indexOf(fast) + 1, si = full.indexOf(slow) + 1;
    const spread = paces.length ? Math.round(Math.max(...paces) - Math.min(...paces)) : 0;
    const adj = use === 'gap' ? ' (hill-adjusted)' : '';
    if (diff <= -5) add({ k: 'neg', h: 'Negative split', sec: 'Pacing', tag: 'good', score: kind === 'long' || kind === 'race' ? 70 : 50,
      short: variant('neg', [`Negative split: second half ${-diff} s/km quicker${adj}.`, `Finished ${-diff} s/km faster than you started${adj}. Control.`, `Back half ${-diff} s/km quicker${adj}. That's how races are won.`], ctx),
      long: `First half ${fmtP(h1[use])}/km, second half ${fmtP(h2[use])}/km${adj}. Speeding up at the end means you started at the right effort and still had fuel and legs left. It's the single best habit for race day.` });
    else if (diff >= 12) add({ k: 'fade', h: `Faded ${diff} s/km after halfway`, sec: 'Pacing', tag: 'warn', score: 60 + Math.min(25, diff - 12),
      short: variant('fade', [`Faded ${diff} s/km in the second half${adj}.`, `Second half ${diff} s/km slower${adj}. Started too keen or ran low on fuel.`, `You paid for the first half: ${diff} s/km slower after halfway${adj}.`], ctx),
      long: `First half ${fmtP(h1[use])}/km, second half ${fmtP(h2[use])}/km${adj}. Slowing by more than 10 seconds per km usually means the start was too quick, fuel ran short, or heat caught up with you. ${slow ? `Slowest was km ${si} at ${fmtP(slow.sec / slow.d)}${slow.gain >= 15 ? `, with ${slow.gain} m of climbing` : ''}.` : ''}` , fix: 'Start 10–15 s/km slower than feels right for the first 3 km.' });
    else if (full.length >= 5 && spread <= (hilly ? 40 : 25)) add({ k: 'even', h: 'Even pacing', sec: 'Pacing', tag: 'good', score: 40,
      short: variant('even', [`Even all the way: every km within ${spread} s.`, `Metronome pacing: ${spread} s between your fastest and slowest km.`, `${full.length} km, ${spread} s of spread. Very controlled.`], ctx),
      long: `Your km splits ranged ${fmtP(Math.min(...paces))} to ${fmtP(Math.max(...paces))}. Even pacing wastes the least energy, which matters most in the last 10 km of a marathon.` });
    if (full.length >= 6 && slow && slow.gain >= 20) add({ k: 'slowkm', h: 'Slowest km was a climb', sec: 'Hills & effort', tag: 'info', score: 25,
      short: `Slowest km was ${si} (${fmtP(slow.sec / slow.d)}) with ${slow.gain} m of climbing. That's fine.`,
      long: `Km ${si} took ${fmtP(slow.sec / slow.d)} with ${slow.gain} m of climbing. Slowing on climbs is correct: it keeps the effort steady. Fastest was km ${fi} at ${fmtP(fast.sec / fast.d)}${fast.loss >= 15 ? `, downhill (${fast.loss} m drop)` : ''}.` });
  }

  // ---------- Weather (actual conditions at the run's place and hour) ----------
  if (ctx.wx && (ctx.wx.t >= 22 || ctx.wx.dp >= 16)) {
    const w = ctx.wx; const sticky = w.dp >= 20 ? 'very humid' : w.dp >= 16 ? 'humid' : 'warm';
    add({ k: 'heat', h: `Hot run: ${Math.round(w.t)}°C, dew point ${Math.round(w.dp)}`, sec: 'Conditions', tag: 'info', score: 50,
      short: `${Math.round(w.t)}°C and ${sticky}. Heat alone pushes heart rate up 5–10 beats, so judge this one by effort.`,
      long: `It was ${Math.round(w.t)}°C with a dew point of ${Math.round(w.dp)}°C. Dew point is the best guide to how hard heat is on a runner: above 16 feels sticky, above 20 is properly hard. Your body sends more blood to the skin to cool down, so your heart beats faster at the same pace. Expect heart rate 5 to 10 beats higher, and pace slower at the same heart rate. That isn't lost fitness.`, fix: 'On warm days, slow down to keep heart rate on target. Run early, and drink to thirst.' });
  }
  // ---------- Heart-rate drift (aerobic decoupling) ----------
  if (sp.length >= 4 && moving >= 60 * 60 && sp.filter((x) => x.hr).length >= 4) {
    const [h1, h2] = halves(sp);
    const s1 = 1000 / (h1.gap || h1.pace), s2 = 1000 / (h2.gap || h2.pace);
    const dec = h1.hr && h2.hr ? ((h2.hr / s2) / (h1.hr / s1) - 1) * 100 : null;
    if (dec != null) {
      st.drift = Math.round(dec * 10) / 10;
      const hrUp = Math.round(h2.hr - h1.hr); st.hrUp = hrUp;
      const heat = ctx.wx ? (ctx.wx.t >= 22 || ctx.wx.dp >= 16) : (r.tmin ?? 0) >= 20;
      const veryHilly = (r.gain || 0) / r.km >= 15;
      const nums = `${Math.round(h1.hr)} in the first half, ${Math.round(h2.hr)} in the second`;
      if (dec < 3.5) add({ k: 'drift-ok', h: 'Heart rate stayed steady', sec: 'Heart rate', tag: 'good', score: kind === 'long' ? 65 : 35,
        short: variant('drift-ok', [`Heart rate stayed steady all the way. Your endurance covers this distance.`, `Steady heart rate to the end: you're ready for longer runs.`, `No heart-rate creep in the second half. That's real endurance.`], ctx),
        long: `Your heart rate averaged ${nums}, for the same effort (pace, adjusted for hills). When it stays this steady, your endurance comfortably covers the distance. You're ready to go longer.` });
      else if (dec >= 5 && hrUp >= 5) add({ k: 'drift-hi', h: 'Heart rate rose in the second half', sec: 'Heart rate', tag: veryHilly || heat ? 'info' : 'warn', score: (veryHilly || heat ? 35 : 55) + Math.min(25, dec * 2),
        short: variant('drift-hi', [`Heart rate rose ${hrUp} beats in the second half for the same effort.`, `The second half cost you more: heart rate up ${hrUp} beats at the same effort.`, `Heart rate crept up ${hrUp} beats late in the run. ${heat ? 'Heat' : kind === 'long' ? 'That\'s the edge of your endurance right now' : 'Tired legs'} showing.`], ctx),
        long: `Your heart rate averaged ${nums}, while your effort (pace, adjusted for hills) stayed about the same. A rise like this means your endurance was running short near the end. ${heat ? 'It was warm, which explains a lot of it. ' : ''}${veryHilly ? 'On a run this hilly it\'s a rough guide only: where the big climbs fall changes the numbers. ' : ''}${kind === 'long' ? 'It\'s normal when a long run is near the longest you\'ve done. Stretching that edge is exactly what long runs are for. ' : ''}Fuel from early on and start slower, and it will shrink as your fitness grows.`, fix: heat ? 'On warm days, slow down to keep your heart rate on target, not your pace.' : ctx.fuel === 'all' ? 'Start slower than feels right for the first 3 km.' : 'Take your first gel at 40 minutes and start slower for the first 3 km.' });
      else if (hrUp >= 3) add({ k: 'drift-mid', h: 'Heart rate rose a little', sec: 'Heart rate', tag: 'info', score: 20,
        short: `Heart rate rose a little in the second half. Fine, but close to the line.`,
        long: `Your heart rate averaged ${nums}, for about the same effort. A small rise is normal. When it stays almost flat, your body has fully adapted to this distance.` });
    }
  }

  // ---------- Vs the plan ----------
  if (easyDay && r.hr) {
    // Strides, sprints or pickups put the fastest km over the cap on purpose: leave that km out of the check
    const fastest = pickups && sp.length >= 3 ? sp.reduce((m, x) => (x.sec / x.d < m.sec / m.d ? x : m), sp[0]) : null;
    const spc = fastest ? sp.filter((x) => x !== fastest) : sp;
    const hrC = fastest && spc.some((x) => x.hr) ? Math.round(seg(spc).hr) : r.hr;
    const over = spc.filter((x) => x.hr && x.hr > cap + 2);
    const share = spc.length ? sum(over, (x) => x.d) / sum(spc, (x) => x.d) : null;
    st.overShare = share;
    if (hrC <= cap && (share == null || share < 0.2)) add({ k: 'plan-ok', h: `Under the ${cap} cap`, sec: 'Vs the plan', tag: 'good', score: 30,
      short: variant('plan-ok', [`Brief was under ${cap}. You averaged ${hrC}. Done.`, `HR ${hrC} against a ${cap} cap. Exactly the effort I asked for.`, `${hrC} average, cap ${cap}. Disciplined.`], ctx),
      long: `The brief was to stay under ${cap} bpm and you averaged ${hrC}${fastest ? ', not counting the km with your fast bits' : ''}${share != null ? `, with ${Math.round(share * 100)}% of the distance above it` : ''}. Easy running at this effort is what builds the engine without wearing you down.` });
    else if (hrC > cap + 2 || (share != null && share >= 0.35)) add({ k: 'plan-hot', h: `Over the ${cap} cap`, sec: 'Vs the plan', tag: 'warn', score: 70,
      short: share != null ? `${Math.round(share * 100)}% of the run was over your ${cap} cap.` : `Averaged ${hrC} against a ${cap} cap. Too hard for an easy day.`,
      long: `The cap was ${cap} bpm; you averaged ${hrC}${share != null ? ` and spent ${Math.round(share * 100)}% of the distance above it` : ''}. Easy days run too hard leave you tired for the sessions that matter and don't build much extra fitness.`, fix: `Keep it under ${cap}: walk the hills if you have to.` });
  }
  // Over or under the plan, judged in the unit the session was set in (session.js), never a mix
  const under = kind !== 'race' ? underPlan(p, r) : null, over = kind !== 'race' ? overPlan(p, r) : null;
  if (under) add({ k: 'short', h: 'Cut short', sec: 'Vs the plan', tag: 'info', score: 35, short: `${under.did} of ${under.plan} ${under.by} planned. Don't tack the rest onto the next run.`, long: `You ran ${under.did} ${under.by} of the ${under.plan} planned. That's fine when life intervenes. Don't add it onto the next run: missing a bit is far better than doubling up.` });
  if (over) add({ k: 'long', h: 'Longer than planned', sec: 'Vs the plan', tag: 'warn', score: 45, short: `${over.did} ${over.by} vs ${over.plan} planned. Extra ${over.by === 'min' ? 'time' : 'km'} isn't free.`, long: `You ran ${over.extra} ${over.by} more than planned. The plan ramps volume carefully; extras add up and that's where niggles come from.`, fix: `Stick to the planned ${over.by === 'min' ? 'time' : 'distance'}, even if you feel great.` });

  // ---------- Hills & effort ----------
  if (hilly) {
    const trail = (ctx.bRaces || []).find((b) => b.date >= r.date && +b.gain >= 300);
    const climbs = sp.filter((x) => x.gain >= 15 && x.hr), flats = sp.filter((x) => x.gain < 8 && x.hr);
    const hrClimb = climbs.length && flats.length ? Math.round(seg(climbs).hr - seg(flats).hr) : null;
    add({ k: 'hills', h: trail ? `${Math.round(r.gain / trail.gain * 100)}% of the ${trail.name || 'trail race'} climb` : `${r.gain} m of climbing`, sec: 'Hills & effort', tag: 'info', score: trail ? 50 : 35,
      short: gapAll ? `${r.gain} m of climbing. On flat ground, that effort would have been ${fmtP(gapAll)}/km.` : `${r.gain} m of climbing (${Math.round(r.gain / r.km)} m per km).`,
      long: `${r.gain} m up${r.loss ? `, ${r.loss} m down` : ''}, about ${Math.round(r.gain / r.km)} m per km. ${gapAll ? `Adjusted for the hills, your ${fmtP(pace)}/km was worth ${fmtP(gapAll)}/km on flat ground. ` : ''}${hrClimb != null ? `On the climbing kilometres your heart rate was ${hrClimb} beats higher than on the flat ones${hrClimb > 12 ? ': ease off more on the way up' : ': well controlled'}. ` : ''}${trail ? `${trail.name || 'Your trail race'} has ${trail.gain} m in total.` : ''}` });
  }

  // ---------- Vs past runs ----------
  const pastLike = (ctx.acts || []).filter((a) => a.type === 'run' && a.id !== r.id && a.hr && a.km && a.date < r.date && Math.abs(a.km - r.km) <= Math.max(2, r.km * 0.25)
    && ctx.daysBetween(a.date, r.date) >= 14 && ctx.daysBetween(a.date, r.date) <= 70 && Math.abs((a.gain || 0) / a.km - (r.gain || 0) / r.km) < 5 && !a.race && r.hr && Math.abs(a.hr - r.hr) <= 4)
    .sort((x, y) => y.date.localeCompare(x.date)).slice(0, 3);
  if (pastLike.length >= 2) {
    const eff = (1000 / pace) / r.hr;
    const ds = pastLike.map((a) => Math.round((eff / ((1000 / ((a.moving || a.sec) / a.km)) / a.hr) - 1) * 100));
    const allUp = ds.every((x) => x >= 3), allDown = ds.every((x) => x <= -5);
    const a = pastLike[0]; const ap = (a.moving || a.sec) / a.km; const dp = Math.round(ap - pace);
    const avgD = Math.round(ds.reduce((x, y) => x + y, 0) / ds.length);
    if (allUp) add({ k: 'past-up', h: 'Fitter than last month', sec: 'Vs past runs', tag: 'good', score: 60,
      short: `Quicker at the same heart rate than ${ds.length} similar runs a few weeks ago.`,
      long: `Compared with ${ds.length} similar runs (same distance, climbing and heart rate, within 4 beats) from a few weeks ago, you covered about ${avgD}% more ground per heartbeat.${dp > 0 ? ` That's ${dp} s/km quicker than ${ctx.fmtDate(a.date, { day: 'numeric', month: 'short' })}.` : ''} Fitness you can measure.` });
    else if (allDown) add({ k: 'past-down', h: 'A bit slower at the same effort', sec: 'Vs past runs', tag: 'info', score: 30,
      short: `Slower at the same heart rate than ${ds.length} similar recent runs. Watch it, don't worry yet.`,
      long: `Against ${ds.length} similar runs (same distance, climbing and heart rate), you covered about ${-avgD}% less ground per heartbeat. Sleep, stress, heat and tired legs all do this. If it keeps happening for a week, take an extra easy day.` });
  }
  const longest = Math.max(0, ...(ctx.acts || []).filter((a) => a.type === 'run' && a.date < r.date).map((a) => a.km));
  if (r.km >= 10 && r.km > longest && longest > 0) add({ k: 'pb-dist', h: 'Furthest ever', sec: 'Milestones', tag: 'good', score: 75, short: `Furthest you've ever run. ${round1(r.km - longest)} km past your old best.`, long: `Previous longest was ${longest} km. Every long run from here is new territory, so fuel and pace them like it.` });
  else if (r.km >= 12) {
    const since = (ctx.acts || []).filter((a) => a.type === 'run' && a.date < r.date && a.km >= r.km).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (since && ctx.daysBetween(since.date, r.date) >= 60) add({ k: 'since', h: `Longest since ${ctx.fmtDate(since.date, { month: 'long' })}`, sec: 'Milestones', tag: 'good', score: 45, short: `Longest run since ${ctx.fmtDate(since.date, { month: 'long', year: 'numeric' })}.`, long: `You haven't gone this far since ${ctx.fmtDate(since.date, { day: 'numeric', month: 'long' })} (${since.km} km).` });
  }

  // ---------- Conditions ----------
  if (r.tmin != null && r.tmin >= 20) add({ k: 'heat', h: 'Warm conditions', sec: 'Conditions', tag: 'info', score: (st.drift ?? 0) >= 5 || (r.hr && r.hr > cap) ? 55 : 30,
    short: `Warm one: about ${Math.round(r.tmin)}°C+. Heat pushes your heart rate up.`,
    long: `Your watch logged ${Math.round(r.tmin)}–${Math.round(r.tmax || r.tmin)}°C (wrist sensors read a few degrees warm). Heat diverts blood to your skin, so HR rises at the same pace. On warm days, go by heart rate and let the pace drop.` });
  else if (r.tmax != null && r.tmax <= 8) add({ k: 'cold', h: 'Cold start', sec: 'Conditions', tag: 'info', score: 15, short: `Cold start (${Math.round(r.tmax)}°C). Give the first 2 km to warm up.`, long: 'Cold muscles and tendons are stiffer. A slower first 2 km lowers the injury risk.' });

  // ---------- Fuel ----------
  if (moving >= 75 * 60) {
    const f = ctx.fuel;
    // On a session with a fast block, whole-run splits and drift reflect the plan, not fuel: judge fuel on the block instead (below)
    const weak = isWork ? false : (st.split ?? 0) >= 12 || (st.drift ?? 0) >= 5;
    if (!f) add({ k: 'fuel-ask', h: 'Fuel', sec: 'Fuel', tag: 'info', score: weak ? 50 : 20, ask: true, short: weak ? 'Did you fuel? The second half suggests you ran low.' : 'Did you take your fuel as planned?', long: `Runs over 75 minutes need carbs on the go. Tell me what you took and I'll factor it in.` });
    else if (f === 'none' && weak) add({ k: 'fuel-miss', h: 'No fuel, and it showed', sec: 'Fuel', tag: 'warn', score: 70, short: (st.drift ?? 0) >= 5 ? 'Ran it with no fuel. That explains most of the HR drift.' : 'Ran it with no fuel. That explains the fade.', long: 'Your fade lines up with running out of carbs. From about 75 minutes, your stored glycogen runs low and your body has to work harder for the same pace.', fix: 'First gel at 40–45 min, then every 30–40 min.' });
    else if (f === 'all' && !weak) add({ k: 'fuel-ok', h: 'Fuelled to plan', sec: 'Fuel', tag: 'good', score: 30, short: 'Fuelled as planned, and no fade. That\'s the pattern for race day.', long: 'Taking fuel early and regularly is why the second half held. Keep rehearsing it: your gut trains just like your legs.' });
    else if (f !== 'all' && weak) add({ k: 'fuel-part', h: 'Part fuelled', sec: 'Fuel', tag: 'warn', score: 50, short: 'Part fuelled and the back half slipped. Probably linked.', long: 'Skipped or late gels and a second-half slowdown usually go together.', fix: 'Set the watch fuel alerts and take every gel, even when you feel fine.' });
  }

  // ---------- Form ----------
  if (r.cad) {
    const tgt = ctx.cadTarget;
    let late = null;
    if (full.length >= 6 && full.filter((x) => x.cad).length >= 6) { const n = Math.max(2, Math.floor(full.length / 3)); late = Math.round(seg(full.slice(-n)).cad - seg(full.slice(0, n)).cad); }
    if (late != null && late <= -4) add({ k: 'cad-drop', h: 'Your steps slowed near the end', sec: 'Form', tag: short ? 'info' : 'warn', score: short ? 30 : 45, short: `Near the end you took ${-late} fewer steps a minute. A sign of tired legs.`, long: `In the last third of the run you took ${-late} fewer steps per minute than at the start. Tired legs take longer, heavier strides. Each landing then hits harder, and that extra load on shins and knees is where niggles start.`, fix: 'When your legs start to feel heavy, think "quick, light feet" for a minute.' });
    else if (r.cad >= tgt) add({ k: 'cad-ok', h: 'Step rate on target', sec: 'Form', tag: 'good', score: 20, short: variant('cad-ok', [`${r.cad} steps a minute: on target.`, `${r.cad} steps a minute. The quicker, shorter stride is sticking.`], ctx), long: `You averaged ${r.cad} steps a minute against a target of ${tgt}. Shorter, quicker steps land under your body, which is easier on knees and shins.` });
    else add({ k: 'cad-low', h: 'Steps still a little long', sec: 'Form', tag: 'info', score: 25 + Math.min(15, tgt - r.cad), short: variant('cad-low', [`${r.cad} steps a minute; the target is ${tgt}. Shorter, quicker steps.`, `Your stride is still a bit long: ${r.cad} steps a minute, target ${tgt}.`], ctx), long: `You took ${r.cad} steps a minute; the target is ${tgt}. Shorter, quicker steps land under your body instead of out in front, which is easier on knees and shins. The target rises by about 1 step every 10 days, so it never feels forced.` });
    if (r.gct && r.gct >= 330) add({ k: 'gct', h: 'Feet stay down a little long', sec: 'Form', tag: 'info', score: 15, short: `Each foot stays on the ground a little long (${(r.gct / 1000).toFixed(2)} s).`, long: `Each foot stayed on the ground for ${(r.gct / 1000).toFixed(2)} seconds on average${r.stride ? `, with a ${(r.stride / 100).toFixed(2)} m stride` : ''}. Stronger calves and hips push you off the ground faster. The 8-minute prehab after easy runs builds exactly that.` });
  }

  // ---------- Training effect ----------
  if (r.te) {
    const lab = String(r.teLabel || '').toLowerCase().replace(/_/g, ' ');
    if (easyDay && kind !== 'long' && r.te >= 3.8) add({ k: 'te-hi', h: 'Too hard for an easy day', sec: 'Training effect', tag: 'warn', score: 45, short: `Garmin rated this ${r.te} out of 5 for effort. Too much for an easy day.`, long: `Garmin's Training Effect score was ${r.te} out of 5. Easy days should sit around 2 to 3, so you recover for the sessions that matter. Too many hard "easy" days pile up tiredness.` });
    else if (r.te < 2 || r.te >= 3.5 || kind === 'long') add({ k: 'te', h: r.te >= 3 ? 'This run built fitness' : 'This run kept fitness ticking over', sec: 'Training effect', tag: 'info', score: 15, short: `Garmin rated this run ${r.te} out of 5 for building fitness.`, long: `Garmin's Training Effect score was ${r.te} out of 5 for endurance${lab ? ` (it calls it "${lab}")` : ''}. ${r.te >= 3 ? 'Between 3 and 4 means the run improved your endurance.' : 'Under 3 keeps your fitness ticking over while you recover, which is the job of an easy day.'}` });
  }

  // ---------- Context: countdowns, birthday, weekend ----------
  const days = (d) => ctx.daysBetween(r.date, d);
  const nextB = (ctx.bRaces || []).filter((b) => b.date > r.date).sort((a, b) => a.date.localeCompare(b.date))[0];
  const ctxOpts = [];
  // Birthday: race on (or within a week of) it, the day itself, a milestone coming up, or one in the next fortnight
  if (ctx.birthday) {
    const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
    const ageOnD = (d) => { const b = ctx.birthday; let a = +d.slice(0, 4) - +b.slice(0, 4); if (d.slice(5) < b.slice(5)) a--; return a; };
    const nextBday = (() => { let y = +r.date.slice(0, 4); let d = `${y}${ctx.birthday.slice(4)}`; if (d < r.date) d = `${y + 1}${ctx.birthday.slice(4)}`; return d; })();
    const turning = ageOnD(nextBday) ; const toB = days(nextBday);
    const race = ctx.raceKm >= 40 ? 'a marathon' : ctx.raceKm >= 20 ? 'a half marathon' : ctx.raceName || 'your race';
    const raceNear = ctx.raceDate && Math.abs(ctx.daysBetween(nextBday, ctx.raceDate)) <= 7;
    if (r.date.slice(5) === ctx.birthday.slice(5)) ctxOpts.push({ k: 'bday', short: `Happy birthday. ${ord(ageOnD(r.date))} birthday, ${r.km} km before the cake.`, long: '' });
    else if (raceNear) { const wk = Math.ceil(days(ctx.raceDate) / 7); ctxOpts.push({ k: 'bday', short: kind === 'long' ? `${wk} weeks until you turn ${turning} running ${race}. This is how you get there.` : turning % 10 === 0 ? `${wk} weeks to a ${ord(turning)} birthday most people won't have: ${race} finish.` : `${wk} weeks to ${race} on your ${ord(turning)} birthday.`, long: '' }); }
    else if (turning % 10 === 0 && toB <= 120) ctxOpts.push({ k: 'bday', short: `${Math.ceil(toB / 7)} weeks until you turn ${turning}. Runs like this one decide how fit you arrive.`, long: '' });
    else if (toB <= 14) ctxOpts.push({ k: 'bday', short: `${toB} day${toB === 1 ? '' : 's'} until you turn ${turning}. Good way to head into it.`, long: '' });
  }
  if (nextB && days(nextB.date) <= 60) ctxOpts.push({ k: 'brace', short: kind === 'long' ? `${days(nextB.date)} days to ${nextB.name || 'your B race'}. About ${Math.max(1, Math.floor((days(nextB.date) - 10) / 7))} long runs left before you ease off.` : `${days(nextB.date)} days to ${nextB.name || 'your B race'}.`, long: '' });
  const dow = new Date(r.date + 'T12:00').getDay();
  if (kind === 'long' && (dow === 0 || dow === 6)) ctxOpts.push({ k: 'weekend', short: variant('weekend', r.start && r.start < '09:30' ? [`Long run done by ${r.start.replace(/^0/, '')} plus change. The rest of the weekend is yours.`, 'Biggest run of the week done before most people are up.', 'Weekend long run banked early. Enjoy the rest of the day.'] : ['Weekend long run banked. Enjoy the rest of the day.', 'Biggest run of the week, done. Everything else is a bonus.'], ctx), long: '' });
  if (ctx.week && ctx.week.lastRun) ctxOpts.push({ k: 'week', short: `${ctx.week.phase} week ${ctx.week.n} done: ${ctx.week.actual} of ${ctx.week.planned} km.`, long: '' });
  ctxOpts.forEach((o, i) => add({ ...o, sec: 'Context', tag: 'info', score: 28 - i * 2, ctx: true }));

  // ---------- Hill repeats: judged on the reps, not on distance or pacing ----------
  // Walking down between reps makes pace, cadence and the second half look bad on purpose, and the session is set by time.
  const hillReps = /hill repeats/i.test(p.title || '') || p.title === 'Hills';
  if (hillReps) {
    const drop = new Set(['neg', 'fade', 'even', 'slowkm', 'drift-ok', 'drift-hi', 'drift-mid', 'plan-ok', 'plan-hot', 'short', 'long', 'past-up', 'past-down', 'pb-dist', 'cad-drop', 'cad-ok', 'cad-low', 'gct', 'te-hi']);
    for (let i = ins.length - 1; i >= 0; i--) if (drop.has(ins[i].k)) ins.splice(i, 1);
    // Climbing still counts toward trail-race prep, but pace on a walk-down session means nothing
    const hl = ins.find((x) => x.k === 'hills');
    if (hl) { const trail = (ctx.bRaces || []).find((b) => b.date >= r.date && +b.gain >= 300); hl.score = 25;
      hl.short = `${r.gain} m of climbing.`; hl.long = `${r.gain} m up${r.loss ? ` and ${r.loss} m down` : ''}.${trail ? ` ${trail.name || 'Your trail race'} has ${trail.gain} m in total, and hill sessions like this are the best way to get your legs ready for it.` : ''}`; }
    const mins = Math.round(moving / 60); const el = r.elapsed ? Math.round(r.elapsed / 60) : mins;
    const done = Math.max(mins, el);
    if (p.min) {
      if (done >= p.min * 0.85) add({ k: 'h-done', h: 'Session done', sec: 'Vs the plan', tag: 'good', score: 40, short: `${done} of ${p.min} minutes. Session done.`, long: `The session was ${p.min} minutes, not a distance, and you did ${done}. Distance doesn't matter on a hill day: it depends on the hill and how much walking down there is.` });
      else add({ k: 'h-short', h: 'Stopped early', sec: 'Vs the plan', tag: 'info', score: 35, short: `${done} of ${p.min} minutes.`, long: `${done} of ${p.min} minutes. If you stopped because your form went, that was the right call. Don't make it up on another day.` });
    }
    const reps = (ctx.reps || []).filter((x) => x.sec > 0);
    st.reps = reps;
    if (reps.length >= 3) {
      const avg = (a, f) => a.reduce((x, y) => x + f(y), 0) / a.length;
      const secA = Math.round(avg(reps, (x) => x.sec)); const gainA = Math.round(avg(reps, (x) => x.gain));
      const n3 = Math.min(3, Math.floor(reps.length / 2));
      // Compare plain times using medians: elevation is too noisy per rep to adjust for height, and one odd rep shouldn't swing it
      const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
      const first = med(reps.slice(0, n3).map((x) => x.sec)); const last = med(reps.slice(-n3).map((x) => x.sec));
      const slower = Math.round((last / first - 1) * 100);
      const slowSec = Math.round(last - first);
      const planN = +((p.detail || '').match(/(\d+)×\d+\s*s hard uphill/) || [])[1] || null;
      add({ k: 'h-reps', h: `${reps.length} reps`, sec: 'The reps', tag: 'info', score: 50, short: `${reps.length}${planN ? ` of ${planN}` : ''} reps, about ${secA >= 90 ? `${Math.round(secA / 6) / 10} min` : `${secA} s`} and ${gainA} m of climbing each.`,
        long: `${reps.length} climbs found in the main block, about ${secA >= 90 ? `${Math.round(secA / 6) / 10} minutes` : `${secA} seconds`} and ${gainA} m up each: ${reps.map((x) => (x.sec >= 90 ? `${Math.round(x.sec / 6) / 10} min` : `${x.sec}s`)).join(', ')}. Counted from your watch's elevation, so it can miss or merge the odd rep.` });
      if (slower <= 8) add({ k: 'h-even', h: 'Held your speed to the end', sec: 'The reps', tag: 'good', score: 60, short: `${n3 === 1 ? 'Your last rep was' : 'Your last reps were'} as quick as your first${slower > 0 ? ` (within ${slower}%)` : ''}.`,
        long: `${n3 === 1 ? 'Your last rep was' : `Your last ${n3} reps were`} ${slower <= 0 ? 'as quick as or quicker than' : `within ${slower}% of`} your first${n3 === 1 ? '' : ` ${n3}`}. That's the point of the session: every rep at the same quality, so your legs learn good form under load.` });
      else if (slower <= 15) add({ k: 'h-mid', h: 'Slowed a little at the end', sec: 'The reps', tag: 'info', score: 45, short: `Your last reps were a few seconds slower than your first.`,
        long: `Your last ${n3} reps took about ${slower}% longer than your first ${n3}. That's normal for the end of a set. If it gets any bigger, stop sooner.` });
      else add({ k: 'h-fade', h: 'Reps slowed down', sec: 'The reps', tag: 'warn', score: 60, short: `Your reps slowed from about ${Math.round(first)} s to ${Math.round(last)} s.`,
        long: `Your early reps took about ${Math.round(first)} seconds; your last ${n3} took about ${Math.round(last)}. Reps that slow down this much are tired reps: they add fatigue without adding much. Stopping when they start to slow makes a better session. Rep times come from your watch's elevation, so any single rep can be a few seconds out, but the trend is clear.`,
        fix: 'Next hill session: stop when a rep is clearly slower than your first few, even if the block isn\'t finished.' });
      const peaks = reps.map((x) => x.hrMax).filter(Boolean);
      if (peaks.length >= 3 && ctx.maxHr) {
        const pk = Math.round(avg(peaks.slice(-Math.max(3, Math.floor(peaks.length / 2))), (x) => x)); const pc = Math.round(pk / ctx.maxHr * 100);
        if (pc >= 85) add({ k: 'h-hr', h: 'Hard enough', sec: 'The reps', tag: 'good', score: 30, short: `Heart rate reached about ${pk} at the top of the later reps.`, long: `By the top of the later reps your heart rate reached about ${pk}, ${pc}% of your max. Heart rate lags on short efforts, so this is a reasonable sign the reps were genuinely hard.` });
        else if (pc < 78) add({ k: 'h-hr', h: 'Reps may have been easy', sec: 'The reps', tag: 'info', score: 30, short: `Heart rate only reached about ${pk} on the reps.`, long: `Your heart rate reached about ${pk} at the top of the reps, ${pc}% of your max. Short reps don't always push it high, because it lags behind the effort. But if they felt comfortable, push harder up the hill next time: about 8/10.` });
      }
    } else if (reps.length) {
      const secA = Math.round(reps.reduce((a, x) => a + x.sec, 0) / reps.length), gainA = Math.round(reps.reduce((a, x) => a + x.gain, 0) / reps.length);
      add({ k: 'h-reps', h: `${reps.length} climb${reps.length > 1 ? 's' : ''}`, sec: 'The reps', tag: 'info', score: 50, short: `${reps.length} climb${reps.length > 1 ? 's' : ''}, about ${secA >= 90 ? `${Math.round(secA / 6) / 10} min` : `${secA} s`} and ${gainA} m up each.`,
        long: `${reps.length} climb${reps.length > 1 ? 's' : ''} found in the main block: ${reps.map((x) => `${x.sec >= 90 ? `${Math.round(x.sec / 6) / 10} min` : `${x.sec} s`} for ${x.gain} m`).join(', ')}. ${secA >= 90 ? 'Long climbs like these are the strength-endurance version of hill work: two or three good ones is the session.' : 'Too few to judge whether your speed held, so this one is just the count.'}` });
    } else if (ctx.splits) {
      add({ k: 'h-noreps', h: 'Reps not counted', sec: 'The reps', tag: 'info', score: 20, short: '', long: 'I couldn\'t pick out individual reps from your watch\'s elevation for this one, so this debrief only covers time and conditions.' });
    }
  }

  // ---------- Structured sessions: judge the efforts against their own target ----------
  // Whole-run pacing, drift and cadence mix warm-up, recoveries and the fast work together, so they say nothing here.
  const structured = !hillReps && work && (work.type === 'reps' || work.type === 'cont');
  let eff = null;
  if (structured) {
    const P = ctx.paces;
    const drop = new Set(['neg', 'fade', 'even', 'slowkm', 'drift-ok', 'drift-hi', 'drift-mid', 'plan-ok', 'plan-hot', 'short', 'long', 'past-up', 'past-down', 'cad-drop', 'cad-ok', 'cad-low', 'gct', 'te-hi']);
    for (let i = ins.length - 1; i >= 0; i--) if (drop.has(ins[i].k)) ins.splice(i, 1);
    eff = findEfforts(ctx.detail, work, P);
    const R = eff?.R; const L = eff?.list || [];
    const nm = work.name; const sess = { tempo: 'threshold session', interval: 'interval session', mp: 'race-pace session' }[work.key]; const rng = R ? `${fmtP(R[0])}–${fmtP(R[1])}/km` : '';
    const hot = ctx.wx ? (ctx.wx.t >= 22 || ctx.wx.dp >= 16) : (r.tmin ?? 0) >= 20;
    const why = { tempo: 'Threshold should feel comfortably hard: a pace you could hold for about an hour. Faster turns it into a harder session than planned, with more fatigue and no extra benefit, and it eats into your next runs.',
      interval: 'Interval reps are meant to be hard but repeatable. Going quicker than prescribed usually means the last reps fall apart, and it costs more recovery than the session is worth.',
      mp: 'Race pace should feel controlled. Running it quicker teaches your legs the wrong pace for race day and costs more recovery.' }[work.key];
    if (!R || !L.length) {
      add({ k: 'w-none', h: 'Efforts not found', sec: 'The session', tag: 'info', score: 30, short: '', long: ctx.detail?.ser || ctx.detail?.laps ? `I couldn't pick out the ${nm} efforts from your watch data, so I can't judge them. Running the workout from your watch makes this reliable: its laps mark each effort.` : 'Effort detail arrives with the next Garmin sync.' });
    } else {
      const avgP = sum(L, (x) => x.sec) / (sum(L, (x) => x.m) / 1000);
      const fastBy = Math.round(R[0] - avgP), slowBy = Math.round(avgP - R[1]); const inside = fastBy <= 1 && slowBy <= 1;
      st.workPace = avgP;
      if (work.type === 'reps') {
        const n = L.length, N = work.n;
        if (n >= N) add({ k: 'w-all', h: `All ${N} reps done`, sec: 'The session', tag: 'good', score: 40, short: `All ${N} reps done.`, long: `${N} × ${work.km >= 1 ? `${work.km} km` : `${Math.round(work.km * 1000)} m`} at ${nm}, all done.` });
        else add({ k: 'w-few', h: `${n} of ${N} reps`, sec: 'The session', tag: 'info', score: 45, short: `${n} of ${N} reps.`, long: `I found ${n} of the ${N} reps. If you stopped because the pace was going, that was the right call. If you felt fine, do the full set next time. (If you did them all, the watch data may have merged two.)` });
        const inR = L.filter((x) => x.pace >= R[0] && x.pace <= R[1]).length;
        if (fastBy > 3) add({ k: 'w-fast', h: `Reps ${fastBy} s/km too quick`, sec: 'The session', tag: 'warn', score: 70, short: `Reps averaged ${fmtP(avgP)}/km against ${rng}.`, long: `Your reps averaged ${fmtP(avgP)}/km; the target was ${rng}. ${why}`, fix: `Next ${sess}: hold ${rng}, even if the first rep feels too easy.` });
        else if (slowBy > 4) add({ k: 'w-slow', h: `Reps ${slowBy} s/km off the target`, sec: 'The session', tag: 'info', score: 55, short: `Reps averaged ${fmtP(avgP)}/km against ${rng}.`, long: `Your reps averaged ${fmtP(avgP)}/km; the target was ${rng}. ${hot ? 'It was warm, which explains some of that: heat slows you at the same effort. ' : ''}${st.hilly ? 'The climbing explains some of it too. ' : ''}One slow session isn't a trend. If the next one is the same, your target paces may be ahead of your current fitness.` });
        else if (!inside) add({ k: 'w-on', h: 'Close to target', sec: 'The session', tag: 'good', score: 55, short: `Reps averaged ${fmtP(avgP)}/km, a few seconds ${fastBy > 1 ? 'quick of' : 'off'} ${rng}.`, long: `Your reps averaged ${fmtP(avgP)}/km against a target of ${rng}: close enough that it's the session as prescribed.` });
        else add({ k: 'w-on', h: 'On target', sec: 'The session', tag: 'good', score: 60, short: `Reps averaged ${fmtP(avgP)}/km, right in ${rng}.`, long: `Your reps averaged ${fmtP(avgP)}/km against a target of ${rng}, with ${inR} of ${n} inside the range. That's the session as prescribed.` });
        if (n >= 3) {
          const k = Math.min(3, Math.floor(n / 2)); const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
          const f = med(L.slice(0, k).map((x) => x.pace)), l = med(L.slice(-k).map((x) => x.pace));
          const rest = med(L.slice(1).map((x) => x.pace));
          if (l > f * 1.03) add({ k: 'w-fade', h: 'Reps faded', sec: 'The session', tag: 'warn', score: 62, short: `Reps slowed from about ${fmtP(f)} to ${fmtP(l)}/km.`, long: `Your first reps averaged about ${fmtP(f)}/km and your last about ${fmtP(l)}. The usual cause is starting too fast. Even reps get more out of the session than fast ones that fade.`, fix: `Next ${sess}: run the first rep at the slow end of ${rng}.` });
          else if (L[0].pace < rest * 0.97) add({ k: 'w-first', h: 'First rep too keen', sec: 'The session', tag: 'info', score: 40, short: `First rep ${fmtP(L[0].pace)}/km, the rest about ${fmtP(rest)}.`, long: `Your first rep was ${fmtP(L[0].pace)}/km and the rest settled around ${fmtP(rest)}. A quick first rep is the most common pacing mistake. It got away with it today, but it's the rep that sets up a fade.` });
          else { const ps = L.map((x) => x.pace); add({ k: 'w-even', h: 'Even reps', sec: 'The session', tag: 'good', score: 50, short: `Every rep within ${Math.round(Math.max(...ps) - Math.min(...ps))} s/km of each other.`, long: `Your reps were all within ${Math.round(Math.max(...ps) - Math.min(...ps))} s/km of each other. Even pacing is the skill these sessions train.` }); }
          const h1 = L[0].hr, hN = L[n - 1].hr;
          if (h1 && hN && ctx.maxHr) add({ k: 'w-hr', h: 'Heart rate across the reps', sec: 'The session', tag: 'info', score: 25, short: `Heart rate ${h1} on the first rep, ${hN} on the last.`, long: `Your heart rate averaged ${h1} on the first rep and ${hN} on the last (${Math.round(hN / ctx.maxHr * 100)}% of max). A steady rise across reps is normal: it's fatigue and heat building up, not a problem in itself.${work.key === 'tempo' && hN / ctx.maxHr > 0.93 ? ' Above about 92% of max is past threshold, though, so the last reps were harder than the session asks.' : ''}` });
        }
      } else {
        const e = L[0]; const plannedM = work.km ? work.km * 1000 : null; const plannedS = work.min ? work.min * 60 : null;
        const doneTxt = plannedM ? `${round1(e.m / 1000)} of ${work.km} km` : `${Math.round(e.sec / 60)} of ${work.min} min`;
        const short = plannedM ? e.m < plannedM * 0.8 : e.sec < plannedS * 0.8;
        if (short) add({ k: 'w-few', h: 'Block cut short', sec: 'The session', tag: 'info', score: 45, short: `${doneTxt} at ${nm}.`, long: `You held ${nm} for ${doneTxt}. If you eased off because it felt too hard, that's fine. If something else got in the way, there's no need to make it up.` });
        else add({ k: 'w-all', h: `${work.finish ? 'Finish' : 'Block'} done`, sec: 'The session', tag: 'good', score: 40, short: `${doneTxt} at ${nm}.`, long: `The ${nm} block was ${plannedM ? `${work.km} km` : `${work.min} minutes`} and you held it for ${doneTxt}.` });
        if (fastBy > 3) add({ k: 'w-fast', h: `${fastBy} s/km too quick`, sec: 'The session', tag: 'warn', score: 70, short: `${fmtP(avgP)}/km against ${rng}.`, long: `The block averaged ${fmtP(avgP)}/km; the target was ${rng}. ${why}`, fix: `Next time: settle into ${rng} from the first kilometre.` });
        else if (slowBy > 4) add({ k: 'w-slow', h: `${slowBy} s/km off the target`, sec: 'The session', tag: 'info', score: 55, short: `${fmtP(avgP)}/km against ${rng}.`, long: `The block averaged ${fmtP(avgP)}/km; the target was ${rng}. ${hot ? 'It was warm, which explains some of that. ' : ''}${st.hilly ? 'The climbing explains some too. ' : ''}${work.finish ? 'Hitting race pace on tired legs at the end of a long run is hard, and it gets easier with practice. ' : ''}If it keeps happening, your target may be ahead of your current fitness.` });
        else if (!inside) add({ k: 'w-on', h: 'Close to target', sec: 'The session', tag: 'good', score: 55, short: `${fmtP(avgP)}/km, a few seconds ${fastBy > 1 ? 'quick of' : 'off'} ${rng}.`, long: `The block averaged ${fmtP(avgP)}/km against a target of ${rng}: close enough that it's the session as prescribed.` });
        else add({ k: 'w-on', h: 'On target', sec: 'The session', tag: 'good', score: 60, short: `${fmtP(avgP)}/km, right in ${rng}.`, long: `The block averaged ${fmtP(avgP)}/km against a target of ${rng}. That's the session as prescribed.` });
        if (e.h1 && e.h2) {
          const dp = Math.round(e.h2.pace - e.h1.pace);
          if (dp >= 8) add({ k: 'w-fade', h: 'Slowed in the second half', sec: 'The session', tag: 'warn', score: 58, short: `${fmtP(e.h1.pace)} then ${fmtP(e.h2.pace)}/km.`, long: `First half of the block ${fmtP(e.h1.pace)}/km, second half ${fmtP(e.h2.pace)}. Usually that means the start was too quick${work.finish ? ' or fuel ran short earlier in the run' : ''}.`, fix: work.finish ? 'Next time: take your fuel on schedule from early on, and start the finish at the slow end of the range.' : `Next time: start the block at the slow end of ${rng}.` });
          else if (dp <= -5) add({ k: 'w-neg', h: 'Finished stronger', sec: 'The session', tag: 'good', score: 50, short: `${fmtP(e.h1.pace)} then ${fmtP(e.h2.pace)}/km.`, long: `Second half of the block ${-dp} s/km quicker than the first. Controlled start, strong finish: exactly how to race.` });
          else add({ k: 'w-even', h: 'Even pacing', sec: 'The session', tag: 'good', score: 48, short: `Both halves within ${Math.abs(dp)} s/km.`, long: `Both halves of the block were within ${Math.abs(dp)} s/km. Even pacing is what race day needs.` });
          if (e.h1.hr && e.h2.hr && work.key === 'mp' && !work.finish) { const dr = (e.h2.hr - e.h1.hr) / e.h1.hr * 100; add({ k: 'w-drift', h: dr <= 5 ? 'Heart rate held steady' : 'Heart rate crept up', sec: 'The session', tag: dr <= 5 ? 'good' : 'info', score: 35, short: `Heart rate ${Math.round(e.h1.hr)} then ${Math.round(e.h2.hr)} at ${nm}.`, long: `Heart rate averaged ${Math.round(e.h1.hr)} in the first half of the block and ${Math.round(e.h2.hr)} in the second (${dr >= 0 ? '+' : ''}${round1(dr)}%). ${dr <= 5 ? 'Under 5% means race pace is sitting comfortably in your aerobic range.' : 'Over 5% means race pace is still costing you more as you tire. More long runs and race-pace work bring it down.'}` }); }
        }
        if (work.finish && ins.some((x) => x.k === 'w-fade')) { const fa = ins.find((x) => x.k === 'fuel-ask'); if (fa) { fa.score = 50; fa.short = 'Did you fuel? The finish faded, which often means you ran low.'; } else if (ctx.fuel && ctx.fuel !== 'all') add({ k: 'fuel-part', h: 'Fuel and the fade', sec: 'Fuel', tag: 'warn', score: 50, short: 'Not fully fuelled, and the finish faded. Probably linked.', long: 'Skipped or late gels and a fading finish usually go together. Race-pace finishes on long runs are where race-day fuelling gets practised.' }); }
        // Race-pace finish on a long run: the easy part still has a cap
        if (work.finish && ctx.caps?.long && sp.length) {
          const easySp = sp.filter((x, i) => sum(sp.slice(0, i + 1), (y) => y.d) * 1000 <= e.d0 + 200);
          const hrs = easySp.filter((x) => x.hr);
          if (hrs.length >= 3) { const h = Math.round(seg(easySp).hr); const c = ctx.caps.long;
            if (h <= c) add({ k: 'w-easyok', h: `Easy part under ${c}`, sec: 'Vs the plan', tag: 'good', score: 35, short: `Easy part averaged ${h}, cap ${c}.`, long: `Before the ${nm} finish you averaged ${h} against a cap of ${c}. Keeping the first part easy is what makes a strong finish possible.` });
            else if (h > c + 2) add({ k: 'w-easyhot', h: `Easy part over ${c}`, sec: 'Vs the plan', tag: 'warn', score: 60, short: `Easy part averaged ${h} against a ${c} cap.`, long: `Before the ${nm} finish you averaged ${h}; the cap was ${c}. Running the easy part too hard leaves less for the finish, which is the part that matters.`, fix: `Next long run: keep the easy part under ${c}, so you have something left for the finish.` }); }
        }
      }
    }
  }

  // ---------- Rank, de-duplicate angles, penalise recent repeats ----------
  const recent = (ctx.hist?.runs || []).filter((h) => h.date < r.date).slice(-3).flatMap((h) => h.keys);
  ins.forEach((x) => { const n = recent.filter((k) => k === x.k).length; x.rank = x.score - (x.tag === 'warn' ? n * 10 : n * 25); });
  ins.sort((a, b) => b.rank - a.rank);

  // Verdict: blunt, from what matters most
  const warns = ins.filter((x) => x.tag === 'warn');
  const goods = ins.filter((x) => x.tag === 'good');
  let verdict;
  const easyBrief = ['easy', 'rest', 'strength'].includes(kind) && kind !== 'long';
  const passed = ins.some((x) => x.k === 'plan-ok');
  const serious = warns.filter((x) => ['plan-hot', 'fade', 'fuel-miss', 'long', 'te-hi', 'drift-hi'].includes(x.k));
  if (hillReps) {
    const hf = ins.find((x) => x.k === 'h-fade'); const he = ins.find((x) => x.k === 'h-even'); const hs = ins.find((x) => x.k === 'h-short');
    verdict = hf ? variant('v-hill-f', ['Hard work. The last few reps were extra.', 'Good session. Stop a rep or two sooner next time.'], ctx)
      : he ? variant('v-hill-a', ['Quality reps, start to finish.', 'Strong hills. Every rep counted.', 'That\'s how hill reps should look.'], ctx)
        : hs ? 'Short session. Fine if your form called it.' : variant('v-hill', ['Hill session done.', 'Hills in the bank.'], ctx);
  } else if (structured) {
    const k = (x) => ins.some((y) => y.k === x);
    verdict = k('w-none') ? 'Session logged.' : k('w-fast') ? variant('v-w-fast', ['Strong legs, wrong pace.', 'Too quick for the brief.', 'Fit enough, but faster than prescribed.'], ctx)
      : k('w-easyhot') ? 'Good finish, but the easy part was too hard.'
        : k('w-fade') ? variant('v-w-fade', ['Good work. Pace it more evenly.', 'Solid session that faded at the end.'], ctx)
          : k('w-on') && (k('w-even') || k('w-neg')) && !k('w-few') ? variant('v-w-a', ['Nailed the session.', 'Exactly what was prescribed.', 'Textbook session.'], ctx)
            : k('w-slow') ? variant('v-w-slow', ['Session done, a bit off the pace.', 'Work done, just short of the target pace.'], ctx)
              : variant('v-w-b', ['Solid session.', 'Good work today.'], ctx);
  } else if (kind === 'race') verdict = variant('v-race', ['Race done. Recover like it mattered.', 'That\'s a race in the legs. Now earn it back.'], ctx);
  else if (ins.some((x) => x.k === 'pb-dist')) verdict = variant('v-pb', ['New territory. Furthest you\'ve ever gone.', 'Longest run of your life. Let that sink in.'], ctx);
  else if (easyBrief && passed && !serious.length) verdict = ctx.readiness && ctx.readiness !== 'green'
    ? variant('v-easy-r', ['Exactly what today needed.', 'Right run for a go-easier day.', 'Easy, on a day your body asked for easy. Smart.'], ctx)
    : variant('v-easy', ['Exactly what today needed.', 'Easy done right. That\'s the job.', 'Disciplined and easy. Good.'], ctx);
  else if (!warns.length && goods.length >= 2) verdict = variant('v-a', kind === 'long' ? ['Textbook long run.', 'That\'s how a long run should look.', 'Controlled start to finish. Nailed it.'] : ['Easy running done right.', 'Exactly what I asked for.', 'Disciplined and controlled. Good.'], ctx);
  else if (warns.length === 1 || (!warns.length)) verdict = warns[0]?.k === 'plan-hot' ? variant('v-hot', ['Good run, wrong effort.', 'Strong legs, too much heart rate.'], ctx) : warns[0] ? variant('v-b', ['Solid, with one thing to fix.', 'Good work. One leak to plug.', 'Mostly right. Here\'s the bit that wasn\'t.'], ctx) : variant('v-ok', ['Banked. Consistency is the whole game.', 'Another brick in the wall.', 'Done and dusted.'], ctx);
  else if (!warns.some((x) => ['plan-hot', 'fade', 'fuel-miss', 'long', 'te-hi'].includes(x.k))) verdict = variant('v-b2', ['Good run. A couple of things to tidy.', 'Solid work, with two small fixes.', 'Job done. Two things to sharpen.'], ctx);
  else verdict = variant('v-c', ['That one got away from you a bit.', 'Tough day out there. Learn from it.', 'Not your best, and that\'s fine. Here\'s why.'], ctx);

  if (easyBrief) {
    let w = 0, i = 0;
    const keep = []; ins.forEach((x) => { if (x.tag === 'warn') { if (w++ < 1) keep.push(x); } else if (x.tag === 'info' && !x.ctx && x.k !== 'fuel-ask') { if (i++ < 2) keep.push(x); } else keep.push(x); });
    ins.length = 0; ins.push(...keep);
  }
  const fix = ins.filter((x) => x.tag === 'warn').find((x) => x.fix)?.fix || (hillReps && ins.some((x) => x.k === 'h-even') ? 'Next hill session: same again. Add one rep only if the last one still felt strong.' : structured && ins.some((x) => x.k === 'w-on') ? 'Next session: same control. The target paces move up as your fitness does.' : null);
  const shortPick = [];
  for (const x of ins) { if (shortPick.length >= 2) break; if (x.ctx && shortPick.some((y) => y.ctx)) continue; if (!x.short || x.k === 'fuel-ask' || (x.k === 'pb-dist' && /furthest|longest/i.test(verdict))) continue; shortPick.push(x); }

  // Stats for the full view
  const stats = [
    ['Distance', `${r.km} km`], ['Moving time', fmtDur(moving)], ['Avg pace', `${fmtP(pace)}/km`],
    ...(gapAll && hilly ? [['Hill-adjusted', `${fmtP(gapAll)}/km`]] : []),
    ...(r.hr ? [['Avg HR', `${r.hr}${r.maxHr ? ` · max ${r.maxHr}` : ''}`]] : []),
    ...(st.hrUp != null ? [['HR drift', `${st.hrUp > 0 ? '+' : ''}${st.hrUp} bpm`]] : []),
    ...(r.gain ? [['Climbing', `${r.gain} m`]] : []),
    ...(r.cad ? [['Cadence', `${r.cad} spm`]] : []),
    ...(r.te ? [['Aerobic TE', `${r.te}`]] : []),
    ...(r.tmin != null ? [['Temp', `${Math.round(r.tmin)}–${Math.round(r.tmax ?? r.tmin)}°C`]] : []),
    ...(r.elapsed && r.moving && r.elapsed - r.moving >= 300 ? [['Stopped', fmtDur(r.elapsed - r.moving)]] : []),
  ].slice(0, 9);
  return { verdict, short: shortPick, all: ins, fix, stats, splits: sp, reps: hillReps ? (st.reps || []) : null, hill: hillReps, work: structured ? work : null, workPace: structured ? st.workPace || null : null,
    bars: hillReps && (st.reps || []).length >= 3 ? { title: 'Your climbs', hrLabel: 'Peak heart rate', note: 'Longer bar = faster climbing (metres up per minute), so climbs of different heights compare fairly.', items: st.reps.map((x) => ({ v: x.gain / x.sec, lab: `${Math.floor(x.sec / 60)}:${String(x.sec % 60).padStart(2, '0')}`, sub: `${x.gain} m up`, hr: x.hrMax })) }
      : structured && work.type === 'reps' && (eff?.list || []).length >= 2 ? { title: `Your reps · pace against ${work.name}`, hrLabel: 'Heart rate', band: eff.R ? [1000 / eff.R[1], 1000 / eff.R[0]] : null, note: eff.R ? `Longer bar = quicker. Green means on target (${fmtP(eff.R[0])}–${fmtP(eff.R[1])}/km), amber means off it.` : 'Longer bar = quicker.', items: eff.list.map((x) => ({ v: 1000 / x.pace, lab: `${fmtP(x.pace)}/km`, hr: x.hr })) } : null, planMin: p.min || null, cap, kind, keys: shortPick.map((x) => x.k), variants: ctx._v, askFuel: ins.some((x) => x.k === 'fuel-ask') };
}
function round1(x) { return Math.round(x * 10) / 10; }
