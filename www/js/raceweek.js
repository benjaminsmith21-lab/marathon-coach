import { caffeinePlan } from './fuel.js';
// Race-week mode: pacing, fuel, carb load, race-morning timeline and kit, for the main race and B races.
const pad = (n) => String(n).padStart(2, '0');
export const fmtClock = (sec) => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`; };
const fmtPace = (s) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;
const tod = (start, offsetMin) => { const [h, m] = (start || '07:00').split(':').map(Number); let t = h * 60 + m + offsetMin; t = ((t % 1440) + 1440) % 1440; const H = Math.floor(t / 60), M = t % 60; return `${H % 12 || 12}:${pad(M)} ${H < 12 ? 'am' : 'pm'}`; };

/** race: { name, km, gain, goalSec, start, isB, date }, me: { weight, fasted, maxHr } */
export function racePlan(race, me = {}) {
  const km = +race.km; const perKm = km ? (+race.gain || 0) / km : 0; const trail = perKm >= 15 || /trail/i.test(race.name || ''); const hilly = !trail && perKm >= 6;
  const T = race.goalSec || null;
  const long = km >= 30, half = km >= 15 && km < 30;
  // ---------- Pacing ----------
  let pacing = { note: '', rows: [], segments: [] };
  if (trail) {
    pacing.note = 'Run it on effort, not pace: hills make pace meaningless.';
    pacing.segments = [
      ['Climbs', 'Power-hike anything you can\'t run while chatting. Hands on thighs on the steep stuff. Everyone around you will be walking too.'],
      ['Descents', 'Light, quick steps; let gravity do it. Don\'t brake hard: that\'s what wrecks your quads for the second half.'],
      ['First third', 'Feels too easy. That\'s right. Most people lose the race here by going out with the crowd.'],
      ['Last third', 'If you\'ve got legs left, this is where you pass people.'],
    ];
    if (T) pacing.rows = [0.25, 0.5, 0.75, 1].map((f) => [`${Math.round(km * f * 10) / 10} km`, '', fmtClock(T * f)]);
    if (T) pacing.note += ` Checkpoint times assume an even spread, so use them as a rough guide only.`;
  } else if (T) {
    const g = T / km;
    const [a, b, fast, slow] = long ? [5, 30, -2, 8] : half ? [3, 16, -3, 8] : [2, 8, -5, 5];
    const mid = (km * g - a * (g + slow) - (km - b) * (g + fast)) / (b - a);
    const paceAt = (d) => (d <= a ? g + slow : d <= b ? mid : g + fast);
    const step = long ? 5 : half ? 3 : 2;
    let t = 0; let d = 0; const marks = [];
    for (let x = step; x < km; x += step) marks.push(x);
    marks.push(km);
    for (const m of marks) { while (d < m - 1e-9) { const nd = Math.min(m, Math.floor(d) + 1); t += (nd - d) * paceAt(d + 1e-6); d = nd; } pacing.rows.push([m === km ? 'Finish' : `${m} km`, fmtPace(paceAt(m - 0.01)), fmtClock(t)]); }
    pacing.segments = [
      [`0–${a} km`, `${fmtPace(g + slow)}/km. Slower than goal on purpose. Banking time early costs double later.`],
      [`${a}–${b} km`, `${fmtPace(mid)}/km. Settle in. It should feel controlled; talk in short sentences.`],
      [`${b} km–finish`, `${fmtPace(g + fast)}/km if you feel good. ${long ? 'The race starts at 30 km.' : 'Squeeze.'}`],
    ];
    pacing.note = `${hilly ? `Hilly course (${race.gain} m): run even effort, not even pace. Let the climbs be slower and take it back on the descents; the splits below are averages. ` : ''}Goal ${fmtClock(T)} = ${fmtPace(g)}/km average.${me.maxHr && long ? ` Guardrail: if heart rate sits above ${Math.round(me.maxHr * 0.87)} before 30 km, ease off. It will cost you more later than it saves now.` : ''} Watch distance drifts long on course, so trust the km markers over your watch.`;
  } else pacing.note = 'Add a goal time to get a pacing plan with split times.';
  // ---------- Fuel ----------
  const dur = T || (km / 10) * 3600;
  const fuel = { rows: [], note: '' };
  if (long || (trail && dur > 100 * 60)) {
    const startAt = long ? 30 : 40, every = trail ? 38 : 32;
    for (let m = startAt; m * 60 < dur - 15 * 60; m += every) fuel.rows.push([fmtClock(m * 60), long && !trail ? `~${Math.round((m * 60) / g0(T, km))} km` : '', 'Gel + a few mouthfuls of water']);
    if (trail && me.fuelStyle === 'diy') {
      fuel.rows = [['Start', '', `Bottle 1: ${me.diy}. Bottle 2: water.`], ['Every 15 min', '', 'A few mouthfuls of drink, then water'], ...(() => { const out = []; for (let m = 95; m * 60 < dur - 15 * 60; m += 35) out.push([fmtClock(m * 60), '', 'Gel + water (drink bottle is done)']); return out; })()];
      fuel.note = 'Refill at aid stations: water bottle every time, drink bottle if they have a sports drink. Your two-bottle setup, exactly as you trained it.';
    } else fuel.note = `${fuel.rows.length} gels on course, plus 1 spare. ${trail ? 'Carry fluids: about 500 ml an hour, more if it\'s hot. Add electrolytes after 2 hours.' : 'Take water at most aid stations; sip, don\'t gulp.'} Only use gels you\'ve trained with.${long && !trail ? ` Caffeine (only if rehearsed): ${caffeinePlan(me.weight).text}` : ''}`;
  } else if (half || dur > 75 * 60) {
    fuel.rows.push(['0:45', '', 'Gel + water']); if (dur > 100 * 60) fuel.rows.push(['1:20', '', 'Gel + water']);
    fuel.note = 'One or two gels is plenty for a half. Water at aid stations if it\'s warm.';
  } else fuel.note = 'No gels needed. Water if it\'s hot.';
  // ---------- Carb load ----------
  const w = me.weight;
  const carbs = long || (trail && dur > 150 * 60)
    ? { when: 'The 2 days before', text: `Aim for about 8 g of carbs per kg of body weight each day${w ? ` (about ${Math.round(w * 8 / 50) * 50} g)` : ''}: rice, pasta, bread, potatoes, bagels, juice. Cut back on fibre and fat so it doesn't sit heavy. Pause the calorie deficit for these days: the scale will jump 1–2 kg from stored carbs and water. That's fuel, not fat.` }
    : half || trail ? { when: 'The day before', text: `Carb-heavy meals, around 6 g per kg${w ? ` (about ${Math.round(w * 6 / 50) * 50} g)` : ''}. Nothing new, nothing spicy, an early dinner.` }
    : { when: 'The day before', text: 'Eat normally. A carb-based dinner and nothing new.' };
  // ---------- Race morning ----------
  const s = race.start || '07:00';
  const bf = km < 15 ? -150 : -180;
  const morning = [
    [tod(s, bf - 15), 'Wake up', 'Toilet, water, dress (kit laid out last night).'],
    [tod(s, bf), 'Breakfast', km < 15 ? 'Light: toast with honey or a banana.' : `Your practised race breakfast: toast or a bagel with honey, a banana${long ? ', a sports drink' : ''}.`],
    [tod(s, -60), (me.fasted ? 'Your usual 300 ml black coffee' : 'Coffee if you usually have one') + (long && !trail && caffeinePlan(me.weight).pre ? ', plus 1 caffeine tablet (if rehearsed)' : ''), 'Then get moving: leave time for parking and queues.'],
    [tod(s, -45), 'Arrive', 'Bag drop, then join the toilet queue straight away. It gets long.'],
    [tod(s, long ? -15 : -25), 'Warm-up', long ? '5 min walk, 3 min very easy jog, a few leg swings. Save everything else.' : half || trail ? '10 min easy jog, 4 relaxed strides.' : '10 min jog, drills, 4 strides building to race pace.'],
    ...(km >= 15 ? [[tod(s, -15), 'Gel', 'One gel with a few sips of water.']] : []),
    [tod(s, 0), 'Start', trail ? 'Start near the back of your wave. The first climb sorts everyone out.' : 'Start in your goal-time pen. Hold back for the first km while everyone else sprints off.'],
  ];
  // ---------- Kit ----------
  const kit = ['Bib + pins (or belt)', 'Watch charged, workout loaded', ...(trail ? [] : ['Race shoes (worn in, not new)']), 'Socks you\'ve run long in', 'Shorts + top you\'ve run long in', 'Anti-chafe', 'Sunscreen, cap, sunglasses',
    ...(km >= 15 ? [trail && me.fuelStyle === 'diy' ? `DIY drink bottle + water bottle, gels × ${Math.max(fuel.rows.filter((r) => /Gel/.test(r[2])).length + 1, 1)}` : `Gels × ${Math.max(fuel.rows.length + 1, 2)}`] : []),
    ...(long && !trail ? [`Caffeine tablets: ${caffeinePlan(me.weight).tabs || 1} (only if rehearsed)`] : []),
    ...(trail ? ['Trail shoes', 'Flask or hydration vest (filled)', 'Electrolytes', 'Any mandatory gear on the race list'] : []),
    'Phone + card', 'Warm layer for the start', 'Post-race clothes + snack', 'Transport / parking sorted'];
  // ---------- Week notes ----------
  const week = [
    'Sleep is the big one this week: two nights before matters more than the night before.',
    'Nothing new: shoes, food, gels, clothes. Race day is a rerun of your long runs.',
    'Short runs will feel sluggish. That\'s the taper working, not lost fitness.',
    'Lay everything out the night before and pin your bib on.',
  ];
  return { trail, pacing, fuel, carbs, morning, kit, week };
}
// Average pace helper for fuel km estimates
function g0(T, km) { return T ? T / km : 420; }
function toSec(c) { const p = String(c).split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : 0; }
