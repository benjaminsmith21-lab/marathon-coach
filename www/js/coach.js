// "From your coach": a short daily note. Acknowledge, give one insight, set one challenge,
// and call out patterns the athlete keeps repeating. Wording varies by day (seeded), never random on re-render.

function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const pick = (seed, arr) => arr[hash(seed) % arr.length];
const fmtP = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const ord = (n) => ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][n] || `${n}th`;

// Short lessons: what a term means and why it matters. Shown more or less depending on the coach detail setting.
export const LESSONS = {
  hr: ['Why heart rate, not pace', 'Heart rate shows effort better than pace, especially on hills or hot days. Under about {HRE} (around 75% of your max) you are building your aerobic engine: more blood vessels and better fat burning in your muscles. Above it you are in the "grey zone": too hard to recover from, too easy to make you faster.'],
  cad: ['What cadence is', 'Cadence is how many steps you take per minute; your watch measures it. {CADLINE}Slightly quicker, shorter steps land your foot closer under your body, which reduces the braking force through knees and hips with every stride. You don\'t need the famous 180, just a few percent more than now.'],
  easy: ['Why easy runs are so slow', 'About 80% of a distance runner\'s running is easy. It feels too slow, and that\'s the point: it builds endurance with little injury risk and leaves you fresh enough to make the hard days count.'],
  long: ['What the long run does', 'Long runs toughen tendons and bones, grow your fuel stores and teach your body to burn fat at pace. They also prove to your head that you can keep going for hours.'],
  fuel: ['Why you practise eating on runs', 'Your muscles and liver store roughly 90 minutes of fast fuel (carbohydrate). Gels top it up so you don\'t hit the wall. Your gut has to learn to absorb food while running, so you rehearse on long runs, not on race day.'],
  hills: ['Why hills', 'Hills are strength work disguised as running: more power per stride with less pounding than flat speedwork. Running down fast is what wrecks your quads and knees for days, so you walk the descents.'],
  mp: ['{MPNAME}', 'Race-pace running teaches your body and brain what {MP}/km feels like so race day isn\'t guesswork. It should feel controlled, like you could talk in short sentences.'],
  strides: ['What strides are', 'Strides are 15–20 second relaxed accelerations to about 90% effort, with full recovery between. They sharpen form and leg speed without making you tired.'],
  strength: ['Why runners lift', 'Strength training makes muscles and tendons more resilient, which cuts injury risk, and it holds your form together late in a race when you are tired.'],
  rest: ['Why rest days matter', 'You get fitter while you recover, not during the run. Training is the stimulus; rest is when your body adapts and comes back stronger.'],
  checkin: ['Why the morning check-in', 'A niggle logged early lets the plan back off before it becomes an injury. Your weight trend and drinks give context to how your runs feel.'],
  drinks: ['Alcohol and recovery', 'Alcohol keeps your heart rate up overnight and cuts deep sleep, which is when most repair happens. That\'s why your HRV dips the morning after.'],
  hrv: ['What HRV is', 'HRV (heart rate variability) is the tiny variation in time between heartbeats. Higher than your normal usually means you\'re recovered; a drop means stress, illness, alcohol or fatigue. Watch the trend, not single days.'],
  cutback: ['Why every 4th week is easier', 'Your body adapts in waves. An easier week every 3–4 weeks lets you absorb the training so you come back stronger, not more tired.'],
  ramp: ['How fast mileage should grow', 'Bones and tendons adapt more slowly than heart and lungs. Building weekly distance by no more than about 7–10% gives them time to catch up, which is how most running injuries are avoided.'],
  pliability: ['Why mobility', 'Running locks hips, calves and ankles into a small range of motion. Mobility work keeps them moving freely so your stride doesn\'t compensate somewhere else, often the knees.'],
  taper: ['What a taper is', 'In the last 2–3 weeks volume drops while some intensity stays. Fitness doesn\'t fade that fast, but fatigue does, so you arrive at the start line fresh.'],
  trail: ['Trail running basics', 'On trails, effort beats pace. Power-hike anything steep: it\'s often as fast as running and saves your legs. Short steps on descents, eyes 3–4 m ahead.'],
};
const LESSON_ORDER = ['easy', 'hr', 'cad', 'long', 'fuel', 'rest', 'strength', 'hills', 'ramp', 'cutback', 'hrv', 'drinks', 'checkin', 'strides', 'mp', 'pliability', 'trail', 'taper'];

// Patterns over the last 14 days the athlete keeps getting wrong
export function repeatOffences(A) {
  const t = A.today; const start = A.firstUse || t;
  const since = [A.addDays(t, -14), start].sort().pop();
  const runs = A.activities.filter((a) => a.type === 'run' && a.date >= since && a.date <= t);
  const easyRuns = runs.filter((a) => { const d = A.dayFor(a.date); return a.hr && (!d || ['easy', 'long', 'rest', 'strength'].includes(d.kind)); });
  const hrHigh = easyRuns.filter((a) => a.hr > (A.dayFor(a.date)?.kind === 'long' ? A.hr.long : A.hr.easy) + 2);
  const cadLow = runs.filter((a) => a.cad && a.cad < A.cadenceTarget(a.date) - 3);
  const over = runs.filter((a) => { const d = A.dayFor(a.date); return d?.km && a.km > d.km * 1.2; });
  const days14 = Array.from({ length: 14 }, (_, i) => A.addDays(t, -i - 1)).filter((d) => d >= start);
  const strMissed = days14.filter((d) => { const p = A.dayFor(d); return p?.strength && !A.sDone[d]; });
  const days7 = Array.from({ length: 7 }, (_, i) => A.addDays(t, -i - 1)).filter((d) => d >= start);
  const noCheckin = days7.filter((d) => A.weights[d] == null || A.niggles[d] == null || A.drinks[d] == null);
  const drinkNights = days7.filter((d) => A.drinks[d] > 0);
  const noPli = days7.filter((d) => !A.mobility[d]);
  // How many of the most recent occasions went right: a pattern that's already been broken isn't "on repeat"
  const streak = (items, ok) => { let n = 0; for (const x of items) { if (ok(x)) n++; else break; } return n; };
  const newest = (arr) => [...arr].sort((a, b) => (b.date || b).localeCompare(a.date || a));
  const strDays = days14.filter((d) => A.dayFor(d)?.strength);
  const out = [];
  const okStreak = {
    hr: streak(newest(easyRuns), (a) => !hrHigh.includes(a)), cad: streak(newest(runs.filter((a) => a.cad)), (a) => !cadLow.includes(a)),
    over: streak(newest(runs), (a) => !over.includes(a)), str: streak(newest(strDays), (d) => !!A.sDone[d]), ci: streak(newest(days7), (d) => !noCheckin.includes(d)),
  };
  if (hrHigh.length >= 2) out.push({ id: 'hr', n: hrHigh.length, of: easyRuns.length, label: 'Easy runs too hard', fix: `Slow down until HR is under ${A.hr.easy}. Walk the hills.` });
  if (cadLow.length >= 3) out.push({ id: 'cad', n: cadLow.length, of: runs.length, label: 'Cadence below target', fix: 'Metronome on for 3×2 min of your next easy run.' });
  if (over.length >= 2) out.push({ id: 'over', n: over.length, of: runs.length, label: 'Running more than planned', fix: 'Stop at the planned distance. Extra km is borrowed from race day.' });
  if (strMissed.length >= 2) out.push({ id: 'str', n: strMissed.length, of: days14.filter((d) => A.dayFor(d)?.strength).length, label: 'Strength sessions missed', fix: 'Short on time? Do the first two supersets only. Something beats nothing.' });
  if (noCheckin.length >= 3) out.push({ id: 'ci', n: noCheckin.length, of: days7.length, label: 'Morning check-ins skipped', fix: 'Three taps before coffee. I coach blind without it.' });
  if (!A.settings.afYear?.start && days7.length >= 4 && drinkNights.length > 7 - (+A.settings.dryTarget || 5)) out.push({ id: 'dr', n: drinkNights.length, of: days7.length, label: 'More drinking nights than you\'re aiming for', fix: (() => { const tg = +A.settings.dryTarget || 5; const lim = 7 - tg; const n = drinkNights.length; return `You drank on ${n} of the last ${days7.length} nights. Your goal of ${tg} alcohol-free nights a week leaves room for ${lim === 0 ? 'none' : lim === 1 ? 'one' : lim}. ${lim === 0 ? 'If you do drink, keep it away from the two nights before your long run: that\'s when it costs the most sleep and recovery.' : 'If you drink, make it a night that isn\'t one of the two before your long run: that\'s when it costs the most sleep and recovery.'}`; })() });
  if (days7.length >= 5 && noPli.length >= 5) out.push({ id: 'pli', n: days7.length - noPli.length, of: days7.length, label: `${A.settings.mobName || 'Mobility'} sessions done`, fix: 'Even 10 minutes counts. Do it while the TV\'s on.' });
  out.forEach((o) => { o.ok = okStreak[o.id] || 0; });
  return out;
}

function similarEasyHr(A, run) {
  // Average HR on easy runs at a similar pace (±20 s/km) in the 4 weeks before this run
  const pace = run.sec / run.km;
  const prev = A.activities.filter((a) => a.type === 'run' && a.hr && a.km >= 3 && a.date < run.date && a.date >= A.addDays(run.date, -35) && Math.abs(a.sec / a.km - pace) <= 20);
  if (prev.length < 3) return null;
  return Math.round(prev.reduce((s, a) => s + a.hr, 0) / prev.length);
}

export function coachNote(A) {
  const t = A.today; const seed = (k) => `${t}:${k}`;
  const d = A.dayFor(t);
  const tomorrow = A.dayFor(A.addDays(t, 1));
  // Run recaps belong to the day of the run. The day after, the note is about today.
  const recent = A.activities.filter((a) => a.type === 'run' && a.date === t).sort((a, b) => b.date.localeCompare(a.date))[0];
  const yday = A.activities.filter((a) => a.type === 'run' && a.date === A.addDays(t, -1)).sort((a, b) => b.km - a.km)[0];
  const offences = repeatOffences(A);
  const lines = [];
  const concepts = [];
  let headline = '';
  let tone = 'ok';

  if (recent) {
    const p = A.dayFor(recent.date); const kind = p?.kind || 'easy';
    const pace = recent.sec / recent.km;
    const cap = kind === 'long' ? A.hr.long : A.hr.easy;
    const easyDay = !p || ['easy', 'long', 'rest', 'strength'].includes(kind);
    const sim = recent.hr ? similarEasyHr(A, recent) : null;
    const longest = Math.max(0, ...A.activities.filter((a) => a.type === 'run' && a.date < recent.date).map((a) => a.km));
    const when = recent.date === t ? 'this morning' : 'yesterday';
    if (recent.km > longest && longest > 0) {
      headline = pick(seed('h'), [`Longest run of your life ${when}.`, `${recent.km} km. New personal best for distance.`, `That's further than you've ever run.`]);
    } else if (easyDay && recent.hr && recent.hr <= cap) {
      concepts.push('hr');
      headline = pick(seed('h'), ['That was easy running done right.', 'Disciplined. Exactly what I asked for.', `HR ${recent.hr}. That's the effort that builds distance runners.`, 'Controlled from start to finish. Good.']);
    } else if (easyDay && recent.hr && recent.hr > cap + 2) {
      tone = 'push'; concepts.push('hr');
      const hrOff = offences.find((o) => o.id === 'hr');
      headline = hrOff && hrOff.n >= 3
        ? pick(seed('h'), [hrOff.n === hrOff.of ? `Every easy run this fortnight was too hard. This is the one I keep asking for.` : `${hrOff.n} of your last ${hrOff.of} easy runs were too hard. This is the one I keep asking for.`, `Again, too hard. That's ${ord(hrOff.n)} time in two weeks.`, `I'll keep saying it: easy means under ${cap}. ${hrOff.n} misses this fortnight.`])
        : pick(seed('h'), [`Good run, wrong effort. HR ${recent.hr} on an easy day.`, `You ran ${when}, but not easy. HR ${recent.hr}.`, `${recent.km} km done, just ${recent.hr - cap} beats too hot.`]);
    } else if (kind === 'quality') {
      headline = pick(seed('h'), ['Hard session banked.', 'That one counts double. Recover well.', 'Quality work done. Now earn it back with easy days.']);
    } else {
      headline = pick(seed('h'), [`${recent.km} km in the bank.`, 'Another one done.', 'Run logged. Consistency is the whole game.']);
    }
    // One insight
    if (sim && recent.hr && easyDay) {
      const diff = sim - recent.hr;
      if (diff >= 3) lines.push(pick(seed('i'), [`Your heart rate was ${diff} bpm lower than similar-pace runs last month. That's fitness arriving.`, `${diff} beats lower than last month at the same pace. The aerobic engine is growing.`]));
      else if (diff <= -4) lines.push(pick(seed('i'), [`HR was ${-diff} bpm higher than usual for this pace. Heat, sleep or stress? Watch it tomorrow.`, `Higher HR than normal for this pace (+${-diff}). Could be fatigue; check your sleep.`]));
    }
    if (!lines.length && recent.cad) {
      concepts.push('cad');
      const tgt = A.cadenceTarget(recent.date);
      lines.push(recent.cad >= tgt ? pick(seed('c'), [`Cadence ${recent.cad}: on target.`, `${recent.cad} steps a minute. The quicker stride is sticking.`]) : pick(seed('c'), [`Cadence ${recent.cad}, target ${tgt}. Shorter, quicker steps.`, `Stride still a bit long (${recent.cad} spm). Aim for ${tgt}.`]));
    }
    if (!lines.length) lines.push(`${recent.km} km at ${fmtP(pace)}/km${recent.hr ? `, HR ${recent.hr}` : ''}.`);
  } else if (d?.kind === 'rest') {
    concepts.push('rest'); var restDay = true;
    const big = yday && (yday.km >= 15 || A.dayFor(yday.date)?.kind === 'long');
    headline = big ? pick(seed('h'), [`Yesterday's ${yday.km} km turns into fitness today.`, `${yday.km} km yesterday. Today your body does the building.`]) : pick(seed('h'), ['Do nothing well today.', 'Let the week\'s work soak in.']);
    lines.push(big ? pick(seed('r'), ['Eat normally, with protein at every meal: your legs are repairing.', 'A walk is fine and helps stiff legs. Anything harder slows the repair.'])
      : pick(seed('r'), ['A walk is fine. A sneaky run isn\'t.', 'Your muscles adapt between sessions, not during them.']));
    lines.push(pick(seed('r2'), ['Sleep is the biggest recovery tool you have tonight.', 'Get to bed on time tonight: that\'s when most repair happens.']));
  } else if (d?.kind === 'strength') {
    headline = pick(seed('h'), ['Strength day. Make the reps count.', 'No run today. Lift well.', 'The gym work is what keeps you running on race day.']);
  } else if (d?.km) {
    headline = pick(seed('h'), ['Today\'s run is waiting.', 'Lace up when you\'re ready.', 'One run today. Make it the right effort.']);
  } else headline = 'Ready when you are.';

  // Repeat offences: name the worst one (unless already the headline)
  const worst = offences.filter((o) => !(o.id === 'hr' && /bpm|easy|hard|under/.test(headline) && tone === 'push'))[0];
  let repeatLine = null;
  // A pattern is only "on repeat" if the latest occasion went wrong. Two or more right since = credit, one = back on track.
  const BACK = { hr: ['easy runs', 'under your cap'], cad: ['runs', 'on cadence'], over: ['runs', 'at the planned distance'], str: ['strength sessions', 'done'], ci: ['mornings', 'checked in'] };
  const fixed = offences.filter((o) => BACK[o.id] && o.ok >= 2).sort((a, b) => b.ok - a.ok)[0];
  const open = offences.filter((o) => !(BACK[o.id] && o.ok >= 1))[0];
  const back = offences.filter((o) => BACK[o.id] && o.ok === 1)[0];
  if (worst && open === worst) { concepts.push({ hr: 'hr', cad: 'cad', over: 'ramp', str: 'strength', ci: 'checkin', dr: 'drinks', pli: 'pliability' }[worst.id]); tone = tone === 'ok' ? 'warn' : tone; const w = worst, say = {
    hr: `${w.n} of your last ${w.of} easy runs went over your heart-rate cap, including the last one.`,
    cad: `${w.n} of your last ${w.of} runs were under your cadence target, including the last one.`,
    over: `${w.n} of your last ${w.of} runs went past the planned distance, including the last one.`,
    str: `You've missed ${w.n} of your last ${w.of} strength sessions, including the last one.`,
    ci: `You've skipped the morning check-in on ${w.n} of the last ${w.of} days, including yesterday.`,
    pli: `Only ${w.n} ${(A.settings.mobName || 'mobility').toLowerCase()} session${w.n === 1 ? '' : 's'} in the last ${w.of} days.`,
  }[w.id];
    repeatLine = w.id === 'dr' ? w.fix : `<b>${say}</b> ${w.fix}`; lines.push(repeatLine); }
  else if (fixed) { const k = fixed.ok, m = fixed.n; lines.push(repeatLine = {
    hr: `Easy runs are back under control: your last ${k} stayed under your cap, after ${m} ran too hot earlier in the fortnight.`,
    cad: `Cadence is sticking: your last ${k} runs were on target, after ${m} came in low earlier in the fortnight.`,
    over: `Good discipline: your last ${k} runs stopped at the planned distance, after ${m} ran long earlier in the fortnight.`,
    str: `Strength is back on track: you've done your last ${k} sessions, after missing ${m} earlier in the fortnight. That's the discipline that counts.`,
    ci: `Check-ins are back: the last ${k} mornings logged, after ${m} were skipped earlier in the week.` }[fixed.id]); }
  else if (back) { const one = { hr: 'easy run stayed under your cap', cad: 'run was on cadence', over: 'run stopped at the planned distance', str: 'strength session got done', ci: 'morning check-in got done' }[back.id]; lines.push(repeatLine = `Good: your last ${one}. Make it two in a row.`); }

  // Challenge for the next session
  // Only look ahead when the next session needs preparing for (long, race-pace, hills, quality, race)
  const prep = (x) => x && (['long', 'mp', 'quality', 'race'].includes(x.kind) || /hill repeats|\bhills\b/i.test(x.title || '')); // 'Olivers Hill RC' is a club name, not a hill session
  const next = d && d.km && !recent ? d : prep(tomorrow) ? tomorrow : null;
  if (next === d && d && ['easy', 'long'].includes(d.kind)) concepts.unshift('hr'); // explain heart-rate running before the run
  if (next) {
    const k = next.kind; const nextWhen = next === d ? 'Today' : 'Tomorrow';
    let c = '';
    concepts.push(/hill repeats|\bhills\b/i.test(next.title) ? 'hills' : k === 'long' ? 'fuel' : k === 'mp' ? 'mp' : k === 'rest' ? 'rest' : (k === 'strength' || next.strength) ? 'strength' : 'easy');
    if (/hill repeats|\bhills\b/i.test(next.title)) c = pick(seed('n'), ['walk every downhill, even when the group runs them.', 'same effort on the last climb as the first.', 'count your climbs and match the number next week.']);
    else if (k === 'long') c = pick(seed('n'), ['first 3 km slower than feels right. Gel at 40 minutes.', 'practise race fuel: a gel every 35–40 minutes.', `keep HR under ${A.hr.long} for the first hour, no matter the pace.`]);
    else if (k === 'easy') c = pick(seed('n'), [`keep it under ${A.hr.easy} the whole way. Walk if you must.`, 'start 30 s/km slower than you want to.', 'finish feeling like you could do it again.']);
    else if (k === 'mp') c = pick(seed('n'), [`lock onto ${A.mpPace}/km. Not faster.`, 'race pace should feel controlled. If it doesn\'t, back off.']);
    else if (k === 'strength' || next.strength) c = pick(seed('n'), ['tap ↑ on anything that felt easy last time.', 'beat one number from last session: a rep or a kilo.', 'warm-up first, every time.']);
    else if (k === 'rest') c = pick(seed('n'), ['rest properly: a walk is fine, a sneaky run isn\'t.', 'get to bed by 9:30.']);
    if (c) lines.push(`<b>${nextWhen}:</b> ${c}`);
  }
  // Teaching, scaled by the coach detail setting
  const detail = A.detail || 'more';
  let lesson = null;
  if (detail !== 'less') {
    const used = concepts.filter(Boolean);
    const daysIn = Math.max(0, A.daysBetween(A.firstUse || t, t));
    const key = detail === 'more'
      ? (used.find((c) => (A.seen?.[c] || 0) < 3) || LESSON_ORDER[daysIn % LESSON_ORDER.length])
      : used.find((c) => (A.seen?.[c] || 0) < 2);
    const fill = (x) => x.replace('{HRE}', A.hr.easy).replace('{CADLINE}', A.cadBase ? `Yours averages about ${A.cadBase}. ` : '').replace('{MP}', A.mpPace).replace('{MPNAME}', A.raceKm >= 30 ? 'Marathon pace' : 'Race pace');
    if (key && LESSONS[key] && !(typeof restDay !== 'undefined' && key !== 'rest')) lesson = { key, title: fill(LESSONS[key][0]), text: fill(LESSONS[key][1]) };
  }
  const maxLines = detail === 'less' ? 2 : 3;
  return { headline, lines: lines.slice(0, maxLines), tone, offences, lesson, open: detail === 'more', repeatLine };
}
