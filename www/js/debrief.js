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

export function buildDebrief(ctx) {
  ctx._v = {};
  const r = ctx.run; const p = ctx.plan || {};
  const kind = r.race ? 'race' : p.kind || 'easy';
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
    const over = sp.filter((x) => x.hr && x.hr > cap + 2);
    const share = sp.length ? sum(over, (x) => x.d) / sum(sp, (x) => x.d) : null;
    st.overShare = share;
    if (r.hr <= cap && (share == null || share < 0.2)) add({ k: 'plan-ok', h: `Under the ${cap} cap`, sec: 'Vs the plan', tag: 'good', score: 30,
      short: variant('plan-ok', [`Brief was under ${cap}. You averaged ${r.hr}. Done.`, `HR ${r.hr} against a ${cap} cap. Exactly the effort I asked for.`, `${r.hr} average, cap ${cap}. Disciplined.`], ctx),
      long: `The brief was to stay under ${cap} bpm and you averaged ${r.hr}${share != null ? `, with ${Math.round(share * 100)}% of the distance above it` : ''}. Easy running at this effort is what builds the engine without wearing you down.` });
    else if (r.hr > cap + 2 || (share != null && share >= 0.35)) add({ k: 'plan-hot', h: `Over the ${cap} cap`, sec: 'Vs the plan', tag: 'warn', score: 70,
      short: share != null ? `${Math.round(share * 100)}% of the run was over your ${cap} cap.` : `Averaged ${r.hr} against a ${cap} cap. Too hard for an easy day.`,
      long: `The cap was ${cap} bpm; you averaged ${r.hr}${share != null ? ` and spent ${Math.round(share * 100)}% of the distance above it` : ''}. Easy days run too hard leave you tired for the sessions that matter and don't build much extra fitness.`, fix: `Keep it under ${cap}: walk the hills if you have to.` });
  }
  if (p.km && r.km < p.km * 0.85 && kind !== 'race') add({ k: 'short', h: 'Cut short', sec: 'Vs the plan', tag: 'info', score: 35, short: `${r.km} of ${p.km} km planned. Don't tack the rest onto the next run.`, long: `You ran ${r.km} km of the ${p.km} planned. That's fine when life intervenes. Don't add it onto the next run: missing a bit is far better than doubling up.` });
  const overTime = p.min ? moving / 60 > p.min * 1.15 : null;
  if (p.km && (overTime ?? r.km > p.km * 1.15) && kind !== 'race') add({ k: 'long', h: 'Longer than planned', sec: 'Vs the plan', tag: 'warn', score: 45, short: p.min ? `${Math.round(moving / 60)} min vs ${p.min} planned. Extra time isn't free.` : `${r.km} km vs ${p.km} planned. Extra km aren't free.`, long: `You ran ${round1(r.km - p.km)} km more than planned. The plan ramps volume carefully; extras add up and that's where niggles come from.`, fix: 'Stick to the planned distance, even if you feel great.' });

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
    const weak = (st.split ?? 0) >= 12 || (st.drift ?? 0) >= 5;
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
  const hillReps = /hill repeats/i.test(p.title || '');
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
      add({ k: 'h-reps', h: `${reps.length} reps`, sec: 'The reps', tag: 'info', score: 50, short: `${reps.length} reps, about ${secA} s and ${gainA} m of climbing each.`,
        long: `${reps.length} climbs found in the main block, about ${secA} seconds and ${gainA} m up each. ${reps.map((x) => `${x.sec}s`).join(', ')}. Counted from your watch's elevation, so it can miss or merge the odd rep.` });
      if (slower <= 8) add({ k: 'h-even', h: 'Held your speed to the end', sec: 'The reps', tag: 'good', score: 60, short: `Your last reps were as quick as your first${slower > 0 ? ` (within ${slower}%)` : ''}.`,
        long: `Your last ${n3} reps were ${slower <= 0 ? 'as quick as or quicker than' : `within ${slower}% of`} your first ${n3}. That's the point of the session: every rep at the same quality, so your legs learn good form under load.` });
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
    } else if (ctx.splits) {
      add({ k: 'h-noreps', h: 'Reps not counted', sec: 'The reps', tag: 'info', score: 20, short: '', long: 'I couldn\'t pick out individual reps from your watch\'s elevation for this one, so this debrief only covers time and conditions.' });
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
  const fix = ins.filter((x) => x.tag === 'warn').find((x) => x.fix)?.fix || (hillReps && ins.some((x) => x.k === 'h-even') ? 'Next hill session: same again. Add one rep only if the last one still felt strong.' : null);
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
  return { verdict, short: shortPick, all: ins, fix, stats, splits: sp, reps: hillReps ? (st.reps || []) : null, hill: hillReps, planMin: p.min || null, cap, kind, keys: shortPick.map((x) => x.k), variants: ctx._v, askFuel: ins.some((x) => x.k === 'fuel-ask') };
}
function round1(x) { return Math.round(x * 10) / 10; }
