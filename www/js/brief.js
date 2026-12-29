// Pre-run session brief: what today is for, the session step by step (matching the watch workout), and a mindset line
// on key sessions. Detail level follows the coach setting: 'more' explains everything, 'balanced' gives the steps
// with short notes, 'less' gives the bare steps.
import { parseWork } from './debrief.js';

const fp = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const rngTxt = (r) => `${fp(r[0])}–${fp(r[1])}/km`;

// ---------- Read the watch workout text back into steps ----------
function parseWatch(txt) {
  if (!txt) return null;
  const blocks = txt.split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  return blocks.map((b) => {
    const head = b[0].startsWith('- ') ? '' : b[0];
    const reps = +(head.match(/(\d+)x$/) || [])[1] || 1;
    const steps = b.filter((l) => l.startsWith('- ')).map((l) => {
      const m = l.slice(2).match(/^(.*?)\s*\b(\d+(?:\.\d+)?)(km|m|s)\b\s*(.*)$/);
      return m ? { label: m[1].replace(/[,:]\s*$/, ''), v: +m[2], unit: m[3], target: m[4] } : { label: l.slice(2), v: null, unit: null, target: '' };
    });
    return { kind: /^warm/i.test(head) ? 'wu' : /^cool/i.test(head) ? 'cd' : 'main', head, reps, steps };
  });
}
const durTxt = (st) => (st.v == null ? '' : st.unit === 'km' ? `${st.v} km` : st.unit === 'm' ? `${st.v} min` : `${st.v} s`);
function targetTxt(t, o) {
  if (!t || /no target/i.test(t)) return 'no target';
  let m;
  if ((m = t.match(/(\d+)-(\d+)% HR/))) {
    const hi = +m[2]; const max = o.max || 186;
    const c = [o.caps.easy, o.caps.easy - 5, o.caps.long, o.caps.long - 3].find((x) => Math.floor((x / max) * 100) === hi);
    return `HR under ${c || Math.round((hi / 100) * max)}`;
  }
  if ((m = t.match(/Z(\d) HR/))) return `zone ${m[1]} heart rate`;
  if ((m = t.match(/(\d+:\d+)-(\d+:\d+)\/km/))) return `${m[1]}–${m[2]}/km`;
  if ((m = t.match(/(\d+:\d+)\/km/))) return `${m[1]}/km`;
  return t;
}

// ---------- What kind of session is this ----------
export function sessionKind(d) {
  if (!d || !d.km || d.kind === 'rest') return null;
  if (d.kind === 'race') return /^B RACE/.test(d.title || '') ? 'brace' : 'race';
  if (d.title === 'Trail long run') return 'trail';
  if (/hill repeats/i.test(d.title || '')) return 'hillreps';
  if (d.title === 'Hills') return 'hills';
  if (d.hillSprints) return 'sprints';
  if (d.hillyEasy) return 'hilly';
  const w = parseWork(d);
  if (w?.type === 'pickups') return /tune-up/i.test(d.title) ? 'tuneup' : /shake/i.test(d.title) ? 'shake' : 'strides';
  if (w?.type === 'reps') return w.key === 'tempo' ? 'thrReps' : w.key === 'interval' ? 'intervals' : 'mpReps';
  if (w?.type === 'cont') return w.finish ? 'longmp' : w.key === 'tempo' ? 'tempo' : 'mp';
  if (d.kind === 'long') return 'long';
  return /recovery/i.test(d.title || '') ? 'recovery' : 'easy';
}
const KEY = new Set(['hillreps', 'hills', 'thrReps', 'intervals', 'mpReps', 'tempo', 'mp', 'longmp', 'long', 'trail']);

// What each session builds, in plain English (Teach me only)
const WHY = {
  easy: 'Easy running builds your aerobic engine: more small blood vessels and more energy-making machinery in your muscles, plus tougher tendons, with very little fatigue. It\'s most of the plan for a reason.',
  recovery: 'A recovery run keeps blood moving through tired legs without adding any real training stress. Slower is better today.',
  hilly: 'An easy run with climbing in it. It builds climbing strength for the trail race without the fatigue of a hard session. The effort stays easy; only the route changes.',
  sprints: 'Easy running for the engine, then a few very short hill sprints for leg power and running economy. They\'re too short to tire you, so you get the benefit almost for free.',
  strides: 'Easy running for the engine, with a few short, quick strides at the end to keep your legs used to moving fast. They\'re too short to add fatigue.',
  hillreps: 'Hill reps are strength training on the move. They build leg power and running economy, and they get your legs ready for climbing.',
  hills: 'Hill reps are strength training on the move. They build leg power and running economy, and they get your legs ready for climbing.',
  thrReps: 'Threshold work raises the pace you can hold before fatigue starts building fast. For a marathon, that\'s one of the most useful things you can train.',
  tempo: 'A tempo run raises the pace you can hold before fatigue starts building fast, and practises holding a steady, honest effort.',
  intervals: 'Intervals raise your aerobic ceiling (VO2 max). A higher ceiling makes marathon pace a smaller share of what you can do, so it feels easier.',
  mp: 'Race-pace running teaches your legs, breathing and stomach exactly what race day feels like, so the pace becomes automatic.',
  mpReps: 'Race-pace reps teach your legs the exact pace of race day in manageable chunks.',
  long: 'The most important run of the week. It builds the endurance to finish strong and toughens your legs for the distance, and it\'s where you practise race-day fuelling.',
  longmp: 'Race pace on tired legs is the closest thing to the last 10 km of the marathon. The easy part is there to make the finish realistic.',
  trail: 'Time on feet over hilly ground, at easy effort. Climbing builds strength and the descents toughen your quads for race day.',
  tuneup: 'Keeps your legs sharp for race day without adding any fatigue.',
  shake: 'Loosens you up for tomorrow. Nothing to gain today, only something to lose by doing too much.',
  race: '', brace: '',
};

export function sessionBrief(d, o) {
  const kind = sessionKind(d); if (!kind || kind === 'race') return null;
  const lvl = o.detail || 'more'; const more = lvl === 'more'; const less = lvl === 'less';
  const P = o.paces; const caps = o.caps;
  const blocks = parseWatch(o.watchText);
  const wu = blocks?.find((b) => b.kind === 'wu'); const cd = blocks?.find((b) => b.kind === 'cd');
  const mains = blocks ? blocks.filter((b) => b.kind === 'main') : [];
  const w = parseWork(d) || {};
  const parts = [];
  const part = (k, meta, text, sub) => parts.push({ k, meta, text: less ? '' : text, sub: sub && !less ? sub : null });

  // ---------- Warm-up ----------
  const wuSt = wu?.steps[0];
  const wuMeta = wuSt ? `${durTxt(wuSt)} · ${targetTxt(wuSt.target, o)}` : '';
  const openWu = wuSt && /no target/i.test(wuSt.target || wuSt.label);
  const wuText = {
    hillreps: 'Jog easy to the hill. No target, so just settle in.',
    hills: 'Jog easy to the hill. No target, so just settle in.',
    long: 'About 5 minutes easy with no target while your heart rate settles. Start slower than feels right: the first kilometre should feel almost too easy.',
    trail: 'Ease in. On a trail, walk the first steep climb if it comes early.',
  }[kind] || (openWu
    ? (more ? 'About 5 minutes easy with no target while your heart rate settles. Start slower than feels right: the cap kicks in after this.' : 'Start slow. No target while your heart rate settles.')
    : (more ? 'Easy running to warm up. Over the last couple of minutes, lift the pace slightly so the first hard effort isn\'t a shock.' : 'Easy, lifting slightly at the end.'));
  if (wuSt) part('Warm-up', wuMeta, wuText);

  // ---------- Main set ----------
  const flat = mains.flatMap((b) => b.steps.map((s) => ({ ...s, reps: b.reps, head: b.head })));
  const firstMain = flat[0];
  const capTxt = firstMain ? targetTxt(firstMain.target, o) : '';
  if (d.clubKm > 0 && ['easy', 'sprints', 'hilly', 'strides'].includes(kind)) {
    // Club run with easy km added: each part as its own step, matching the watch
    const find = (re) => flat.find((x) => re.test(x.label));
    const bef = find(/before club/i), club = find(/^club run/i), aft = find(/after club/i);
    const cap = club ? targetTxt(club.target, o) : '';
    if (bef) part('Before the club', `${durTxt(bef)} · ${targetTxt(bef.target, o)}`, 'Easy running on your own before the group starts. Same cap: this is extra time on your feet, not a warm-up to get fast.');
    const hill = ((d.title || '').match(/^(.*?\bHill)\b/i) || [])[1] || 'the hill';
    if (club) part('Club run', `${durTxt(club)} · ${cap}`, kind === 'hilly' ? `With the club, routed over ${hill}: run the full climb once at easy effort. Walk the steep part if your heart rate goes over the cap.` : `With the club at easy effort. If the group pushes the pace, let them go: the cap matters more than staying with them.`);
    const sp = mains.find((b) => /sprint/i.test(b.head));
    if (sp) part('Hill sprints', `${sp.reps} × ${sp.steps[0]?.v || 10} s`, `${sp.reps} sprints of about ${sp.steps[0]?.v || 10} seconds up the steepest part: fast but relaxed, tall, quick arms. Walk all the way back down before the next one.`);
    const st = mains.find((b) => /strides/i.test(b.head));
    if (st) part('Strides', `${st.reps} × 20 s`, `${st.reps} strides of about 20 seconds: quick and smooth, not a sprint, with a walk or slow jog until you've fully recovered.`);
    if (aft) part('After the club', `${durTxt(aft)} · ${targetTxt(aft.target, o)}`, 'Easy running to finish. If anything hurts, skip this part: the club run is the session.');
  } else if (kind === 'easy' || kind === 'recovery') {
    const st = flat.find((s) => /HR|Pace/.test(s.target)) || firstMain;
    part('Main', st ? `${durTxt(st)} · ${targetTxt(st.target, o)}` : `${d.km} km`, kind === 'recovery'
      ? 'Very easy. If in doubt, slower. Walking a hill is fine.'
      : `Steady and conversational. ${/HR/.test(st?.target || '') ? 'The cap is a ceiling, not a target: anywhere under it is right.' : 'Pace is a guide; how it feels matters more.'}`);
  } else if (kind === 'hilly') {
    const st = flat.find((s) => /HR|Pace/.test(s.target)) || firstMain;
    const hill = ((d.title || '').match(/^(.*?\bHill)\b/i) || [])[1] || 'the hill';
    part('Main', st ? `${durTxt(st)} · ${targetTxt(st.target, o)}` : `${d.km} km`, `Plan your route to go over ${hill}: run the full climb once, rather than avoiding it. Keep it easy the whole way. On the climb, shorten your stride and slow right down, and walk the steep part if your heart rate goes over the cap. It's climbing practice, not a hill session, so don't push it. The rest of the run is normal easy running.`);
  } else if (kind === 'sprints') {
    const run = flat.find((s) => /HR|Pace/.test(s.target)); const sp = mains.find((b) => /sprint/i.test(b.head));
    part('Main', run ? `${durTxt(run)} · ${targetTxt(run.target, o)}` : '', 'Easy running under the cap, finishing near a short, steep hill.');
    if (sp) part('Hill sprints', `${sp.reps} × ${sp.steps[0]?.v || 10} s`, `${sp.reps} sprints of about ${sp.steps[0]?.v || 10} seconds up the steepest part: fast but relaxed, tall, quick arms. Walk all the way back down (about ${sp.steps[1]?.v || 90} s) before the next one. Smooth beats flat-out.`);
  } else if (kind === 'strides' || kind === 'shake' || kind === 'tuneup') {
    const sb = mains.find((b) => b.reps > 1);
    if (kind === 'tuneup') part('Main', sb ? `${sb.reps} × ${durTxt(sb.steps[0])} · ${targetTxt(sb.steps[0].target, o)}` : '', `${sb?.reps || 4} short pickups at race pace with ${sb ? durTxt(sb.steps[1]) : '1 min'} easy between. Just enough to remind your legs of the pace. Stop there.`);
    else part('Main', kind === 'shake' ? '15–20 min · very easy' : `${d.km} km · easy`, kind === 'shake' ? 'Very easy, then a few relaxed strides: 15–20 seconds quick and smooth, with a full walk back. You should finish feeling fresher than you started.' : 'Easy running. In the last kilometre, add the strides: about 20 seconds quick and smooth (not a sprint), with a walk or slow jog until you\'ve fully recovered.');
  } else if (kind === 'hillreps') {
    const st = flat[0];
    part('Hill repeats', st ? `${durTxt(st)} · effort, no target` : '', 'Run hard up the hill, about 8/10, then walk all the way down. Repeat until the block ends. There\'s no heart-rate target on purpose: the reps are too short for heart rate to catch up, so go by feel. If your form falls apart, the session\'s done.');
  } else if (kind === 'hills') {
    const b = mains.find((x) => x.reps > 1);
    part('Hill reps', b ? `${b.reps} × ${durTxt(b.steps[0])} · effort` : '', `${b?.reps || 8} × about ${b?.steps[0]?.v || 60} seconds hard uphill (about 8/10), jogging back down. Every rep the same effort. If one is clearly slower than your first few, stop there.`);
  } else if (['thrReps', 'intervals', 'mpReps'].includes(kind)) {
    const b = mains.find((x) => x.reps > 1); const work = b?.steps[0]; const rec = b?.steps[1];
    const feel = { thrReps: 'Threshold should feel comfortably hard: you could say a few words, but not hold a conversation. The first rep should feel slightly too easy. That\'s correct.', intervals: 'Hard but repeatable: breathing heavily, but every rep the same pace. If the last rep would be slower than the first, the first was too fast.', mpReps: 'Controlled and smooth. This is the pace you\'ll hold for hours on race day, so it should feel that way.' }[kind];
    part('Main set', b ? `${b.reps} × ${durTxt(work)} · ${targetTxt(work.target, o)}` : '', `${b?.reps || w.n} × ${durTxt(work) || `${w.km} km`} at ${targetTxt(work?.target, o)}, with ${rec ? durTxt(rec) : 'a short'} easy jog between. ${more ? feel : ''}`.trim(),
      rec ? [`Recoveries: jog, don't walk, unless you need to. They keep the session flowing.`] : null);
  } else if (kind === 'tempo') {
    part('Tempo', firstMain ? `${durTxt(firstMain)} · ${capTxt}` : '', `One steady block at ${capTxt}. Take the first few hundred metres to settle in rather than hitting the pace instantly. ${more ? 'Comfortably hard: a few words at a time, steady breathing. Even pace all the way.' : ''}`.trim());
  } else if (kind === 'mp') {
    const st = flat.find((s) => /marathon|race/i.test(s.label)) || firstMain;
    part('Race pace', st ? `${durTxt(st)} · ${targetTxt(st.target, o)}` : '', `${durTxt(st)} at goal race pace. It should feel controlled, like you could hold it far longer than today asks.${more ? ' Practise exactly what you\'ll do on race day: same drink, same gel, same shoes.' : ''}`);
  } else if (kind === 'long' || kind === 'trail' || kind === 'longmp') {
    const easySt = flat.filter((s) => !/race pace|marathon/i.test(s.label));
    const mp = flat.find((s) => /race pace|marathon/i.test(s.label));
    const kmE = easySt.reduce((a, s) => a + (s.unit === 'km' ? s.v : 0), 0);
    const tgt = easySt[0] ? targetTxt(easySt[easySt.length - 1].target, o) : '';
    const first = easySt[0] && easySt.length > 1 ? targetTxt(easySt[0].target, o) : null;
    const fuel = easySt.map((s) => s.label).filter((l) => /gel|drink|sip|water/i.test(l));
    const sub = [];
    if (first && first !== tgt) sub.push(`First half ${first}, then ${tgt}. Finishing with something left is the point.`);
    const F = o.fuel;
    if (F) {
      sub.push(`Fuel: ${F.how}`);
      if (more) sub.push(`Your watch won't prompt you for fuel. For a buzz on schedule, add a recurring Time alert every ${F.diy ? 15 : F.every || 35} min in your watch's Run alert settings.`);
    }
    part(kind === 'longmp' ? 'Easy part' : 'Main', kmE ? `${Math.round(kmE * 10) / 10} km · ${tgt}` : tgt,
      kind === 'trail' ? 'Easy effort on the trail. Walk the steep climbs, run the flats and gentle descents. Heart rate is your guide, not pace.' : 'Easy and steady under the cap for the rest of the distance. The workout ends exactly at the planned km.', sub.length ? sub : null);
    if (mp) part('Race-pace finish', `${durTxt(mp)} · ${targetTxt(mp.target, o)}`, 'Lift straight to goal race pace and hold it. It gets hard near the end: that\'s the race simulation working. Stay tall, quick steps, relaxed shoulders.');
  } else if (kind === 'brace') {
    part('Race', `${d.km} km · ${firstMain ? targetTxt(firstMain.target, o) : 'controlled effort'}`, 'A training race, not your main event. Run it controlled, at about your easy-to-steady effort on the climbs. Finish wanting more.');
  }

  // ---------- Cool-down ----------
  const cdSt = cd?.steps[0];
  if (cdSt) part('Cool-down', `${durTxt(cdSt)} · ${targetTxt(cdSt.target, o)}`, ['hillreps', 'hills'].includes(kind) ? 'Easy jog home, then stop.' : more ? 'Easy running to bring your heart rate down gradually. It won\'t stop next-day soreness, but it adds easy kilometres for free.' : 'Easy, then stop.');

  // ---------- Context line and mindset ----------
  const ctxBits = [];
  if (o.phase) ctxBits.push(`${o.phase.name} week ${o.phase.n} of ${o.phase.of}${o.phase.cutback ? ' (lighter week)' : ''}`);
  const nr = o.nextRace; if (nr && nr.days >= 0) ctxBits.push(`${nr.days} days to ${nr.name}`);
  let mindset = null;
  if (!less && KEY.has(kind)) {
    const trail = o.trailRace && o.trailRace.days <= 100 ? o.trailRace : null;
    if ((kind === 'hillreps' || kind === 'hills') && trail) mindset = `Every climb today is practice for ${trail.name}'s ${trail.gain} m of climbing.`;
    else if (kind === 'hillreps' || kind === 'hills') mindset = 'Quality, not quantity: the best rep is one you could repeat.';
    else if (kind === 'long') mindset = 'Long runs are banked, not tested: finish feeling like you could do a bit more.';
    else if (kind === 'trail') mindset = 'Patience on the climbs. Walking them is a race skill, not a failure.';
    else if (kind === 'longmp') mindset = 'When the finish gets hard, think about race day: this is exactly the feeling you\'re rehearsing. Hold your form and hold the pace.';
    else if (kind === 'mp' || kind === 'mpReps') mindset = o.goal ? `This is the pace that gets you ${o.goal}. Learn exactly how it feels, because on race day you'll need to find it without looking.` : 'Learn exactly how this pace feels, because on race day you\'ll need to find it without looking.';
    else mindset = 'Control, not heroics. Hitting the prescribed pace is the win. Going faster just costs you recovery.';
  }
  return { kind, why: more ? WHY[kind] || '' : '', context: ctxBits.join(' · '), parts, mindset };
}
