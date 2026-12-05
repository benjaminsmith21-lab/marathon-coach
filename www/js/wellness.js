// Body alerts: sleep trends, recurring niggles and worn shoes. Each returns null or a card { key, level, title, body, why, src, action }.
// Wording says "raises your risk", never "will injure you": the research shows links, not certainties.

const SHORT_H = 6.5;

export function sleepAlert(ctx) {
  const { t, sleepHist, acts, daysBetween, addDays, niggles, sensitive, symptoms } = ctx;
  // Perimenopause: a night logged as broken sleep or night sweats counts as short even if the watch says otherwise
  const nights = (n) => Array.from({ length: n }, (_, i) => addDays(t, -i)).map((d) => ({ d, ...(sleepHist[d] || {}) }))
    .map((x) => (symptoms?.[x.d] || []).some((k) => k === 'sleep' || k === 'flush') ? { ...x, hours: Math.min(x.hours || SHORT_H - 0.1, SHORT_H - 0.1) } : x).filter((x) => x.hours);
  const last5 = nights(5), last7 = nights(7), last14 = nights(14);
  if (last5.length < 3) return null;
  const short = (a) => a.filter((x) => x.hours < SHORT_H);
  const avg = (a) => Math.round(a.reduce((s, x) => s + x.hours, 0) / a.length * 10) / 10;
  const s5 = short(last5).length, s7 = short(last7).length, s14 = short(last14).length;
  let level = 0;
  const k = sensitive ? 1 : 0; // perimenopause / post-menopause: flag one night sooner
  if (s5 >= 3 - k) level = 1;
  if (s7 >= 5 - k) level = 2;
  // Ramp up: a second short week, or short sleep while the training load is climbing or a niggle is active
  const runs = (acts || []).filter((a) => a.type === 'run');
  const km = (from, to) => Math.round(runs.filter((a) => a.date > from && a.date <= to).reduce((s, a) => s + (a.km || 0), 0));
  const thisWk = km(addDays(t, -7), t), prevWk = km(addDays(t, -14), addDays(t, -7));
  const longest = runs.filter((a) => daysBetween(a.date, t) <= 7).sort((a, b) => b.km - a.km)[0];
  const nig = Object.entries(niggles || {}).filter(([d, n]) => n.pain >= 3 && daysBetween(d, t) <= 7).sort((a, b) => b[0].localeCompare(a[0]))[0];
  if (level >= 2 && (s14 >= 9 || (prevWk && thisWk > prevWk * 1.1) || nig)) level = 3;
  if (!level) return null;
  const a7 = avg(last7.length ? last7 : last5), worst = [...last7].sort((a, b) => a.hours - b.hours)[0];
  const load = `${thisWk} km in the last 7 days${longest && longest.km >= 14 ? `, including ${longest.km} km on ${ctx.fmtDate(longest.date, { weekday: 'long' })}` : ''}`;
  const card = {
    1: { title: 'Sleep has been light', body: `${s5} of your last 5 nights were under ${SHORT_H} hours. Your body does most of its repair while you sleep, so an earlier night this week will pay off on the road.` },
    2: { title: 'Short sleep is adding up', body: `${s7} of your last 7 nights were under ${SHORT_H} hours (average ${a7} h, worst ${worst.hours} h). You're still putting in ${load}. Running hard on short sleep is a combination linked to more injuries. Aim for 30–60 minutes earlier tonight.` },
    3: { title: 'Sleep or mileage: one has to give', body: `This is the pattern most linked to running injuries. ${s14 >= 9 ? `${s14} of the last 14 nights were short` : `${s7} of the last 7 nights were short`} (average ${a7} h), on top of ${load}${nig ? `, and you logged ${nig[1].area.toLowerCase()} pain at ${nig[1].pain}/10` : ''}. Fix the sleep this week, or keep every run easy until it improves. Don't add hard sessions on top of tired legs.` },
  }[level];
  return { key: `sleep${level}`, level, ...card,
    why: 'Muscles, tendons and bones repair mostly during deep sleep, and short sleep also slows your reactions and makes hard efforts feel harder. In a 2025 University of South Australia study of 425 runners, poor sleepers were 1.78 times more likely to report an injury. Another 2025 study followed 339 runners for six months and linked poor sleep quality to more running injuries. The evidence shows a link, not a guarantee, and a 2020 review found the adult research mixed, which is why the coach ramps up slowly instead of panicking after one bad night.',
    src: 'Research: University of South Australia, Applied Sciences 2025; Scand J Med Sci Sports 2025 (339 runners); Sports Med 2020 systematic review.' };
}

export function niggleAlert(ctx) {
  const { t, niggles, daysBetween, seen } = ctx;
  const recent = Object.entries(niggles || {}).filter(([d, n]) => n.pain >= 2 && n.area && n.area !== 'None' && daysBetween(d, t) <= 28).sort((a, b) => a[0].localeCompare(b[0]));
  const byArea = {};
  recent.forEach(([d, n]) => { (byArea[n.area] ||= []).push({ d, p: n.pain }); });
  for (const [area, logs] of Object.entries(byArea)) {
    const days = logs.length, span = daysBetween(logs[0].d, logs[logs.length - 1].d), last = logs[logs.length - 1];
    const rising = days >= 2 && last.p >= logs[0].p + 2;
    const stillThere = daysBetween(last.d, t) <= 7;
    // Not just "logged 3 times": it has to have hung around. Real pain (3+/10) across 10+ days, any pain across 14+ days,
    // getting worse, or one bad day (5+/10). Mild one-offs don't trigger it.
    const real = logs.filter((x) => x.p >= 3), realSpan = real.length >= 2 ? daysBetween(real[0].d, real[real.length - 1].d) : 0;
    if (!stillThere || !(realSpan >= 10 || span >= 14 || rising || last.p >= 5)) continue;
    const key = `physio:${area}`;
    if (seen[key] && daysBetween(seen[key], t) < 14) return null; // "Booked it" snoozes for 2 weeks
    const a = area.toLowerCase();
    return { key, level: rising || last.p >= 5 ? 3 : 2, title: `Get your ${a} looked at`,
      body: `It's been coming back for ${span + 1} days (logged ${days} time${days > 1 ? 's' : ''})${rising ? `, and it's getting worse (${logs[0].p} → ${last.p}/10)` : ''}. A niggle that keeps coming back usually has a cause that rest alone won't fix. Book a physio before it becomes the thing that ends your build.`,
      why: `See a physio first: they can work out what's actually going on, check how you run and give you a rehab plan, and they'll tell you if it's something more serious. A myotherapist is good for tight, overworked muscles, but they don't diagnose. If the physio says it's muscular, a myo is a good next step. Go sooner, or see a GP, if there's swelling, pain at night, pain that changes how you walk, or you can't put weight on it. Getting it checked early is common sense in sports medicine: small problems are quicker to fix than full injuries.`,
      src: 'Clinical practice guidance; not based on a single study.', action: { id: 'booked', label: 'Booked it' } };
  }
  return null;
}

export function shoeAlert(ctx) {
  const { gear, seen, t, daysBetween } = ctx;
  const shoes = (gear || []).filter((g) => g.active && g.km != null);
  for (const g of shoes.sort((a, b) => b.km - a.km)) {
    const limit = g.maxKm || 800; const soon = g.maxKm ? g.maxKm * 0.85 : 600;
    if (g.km < soon) continue;
    const due = g.km >= limit; const key = `shoe:${g.id}:${due ? 'due' : 'soon'}`;
    if (seen[key] && daysBetween(seen[key], t) < (due ? 14 : 30)) continue;
    return { key, level: due ? 2 : 1, title: due ? `${g.name}: time for a new pair` : `${g.name}: ${g.km} km and counting`,
      body: `${due ? `They've done ${g.km} km${g.maxKm ? `, past the ${g.maxKm} km you set in Garmin` : ''}.` : `They're at ${g.km} km.`} Check them: press your thumb into the midsole (it should spring back), look for deep creases in the foam and worn-through rubber, and notice any new aches that only show up in these shoes. ${due ? 'If two of those are true, retire them to walking duty.' : 'Start breaking in the next pair now, so they\'re ready, not brand new, on race day.'}`,
      why: 'Foam wears out with use. In a lab study, heel cushioning dropped 16–33% after 480 km, and the runners couldn\'t feel the difference. The link between worn shoes and injury is still unclear in the research, so treat mileage as a reminder to check, not a hard expiry date. Rotating two pairs spreads the wear.',
      src: 'Research: Int J Sports Phys Ther 2017 (midsole cushioning after 480–640 km); expert reviews note the injury link is unproven.', action: { id: 'checked', label: 'Checked them' } };
  }
  return null;
}

// ---------- Cycle and perimenopause symptoms ----------
export const SYMPTOMS = [['period', 'Period'], ['heavy', 'Heavy flow'], ['cramps', 'Cramps'], ['flush', 'Hot flushes / night sweats'], ['sleep', 'Broken sleep'], ['tired', 'Low energy'], ['mood', 'Low mood'], ['head', 'Headache']];
const ROUGH = ['heavy', 'cramps', 'flush', 'sleep', 'tired', 'mood', 'head'];
export const symLabel = (k) => (SYMPTOMS.find(([x]) => x === k) || [k, k])[1].toLowerCase();
// A rough morning (2+ symptoms) on a hard day: offer to make it easy. Never changes the plan on its own.
export function symptomAlert(ctx) {
  const { t, symptoms, day, seen } = ctx;
  const today = (symptoms?.[t] || []).filter((k) => ROUGH.includes(k));
  if (today.length < 2 || !day || seen[`sym:${t}`]) return null;
  const hard = ['quality', 'mp', 'long'].includes(day.kind) || /hill repeats|\bhills\b/i.test(day.title || '');
  const list = today.slice(0, 3).map(symLabel); const said = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0];
  if (hard && !day.overridden) return { key: `sym:${t}`, level: 2, title: 'Rough morning? Today can be easy', body: `You logged ${said}. Today's ${day.title.toLowerCase()} can become an easy run, and the hard session can move later in the week if you feel better. Your call: if you feel fine once you're moving, go ahead.`,
    why: 'A large 2020 review of 78 studies found performance changes across the menstrual cycle are small on average, but vary a lot between women. The researchers recommend adjusting to how you actually feel, not to a calendar. In perimenopause, cycles are irregular, so how you feel on the day is the most reliable guide.',
    src: 'McNulty KL et al. Sports Med 2020;50:1813–1827 (systematic review and meta-analysis).', action: { id: 'easy', label: 'Make today easy' } };
  if (day.strength) return { key: `sym:${t}`, level: 1, title: 'Lift, but keep it comfortable', body: `You logged ${said}. Lift as planned, but stop each set two reps short and skip anything that feels grindy. Strength work often helps on a flat day.`,
    why: 'Strength gains come from consistent sessions over months, not from one heavy day. Doing a lighter session keeps the habit and the progress going.', src: 'Common coaching practice.' };
  return null;
}
// Heavy periods are a common cause of low iron, which makes running feel much harder.
export function ironAlert(ctx) {
  const { t, symptoms, daysBetween, seen } = ctx;
  const heavy = Object.entries(symptoms || {}).filter(([d, ks]) => ks.includes('heavy') && daysBetween(d, t) <= 60 && daysBetween(d, t) >= 0);
  if (heavy.length < 3) return null;
  if (seen.iron && daysBetween(seen.iron, t) < 90) return null;
  return { key: 'iron', level: 2, title: 'Worth asking your GP about iron', body: `You've logged heavy flow on ${heavy.length} days in the last two months. Heavy periods are a common cause of low iron, and low iron makes easy runs feel hard and recovery slow. A simple blood test (ferritin) checks it. Don't start iron tablets without a test: too much is harmful too.`,
    why: 'Iron carries oxygen in your blood. Women who run lose iron through periods, sweat and foot strike, so low iron is common in female runners. Heavy menstrual bleeding is one of the strongest risk factors. Perimenopause often brings heavier or longer periods. Only a blood test can tell you if your levels are low.',
    src: 'Clinical guidance (e.g. Sim M et al., Eur J Appl Physiol 2019, on iron in athletes). Not a diagnosis.', action: { id: 'booked', label: 'Got it' } };
}

// ---------- Leaks when running (stress urinary incontinence) ----------
export function pfPhysioAlert(ctx) {
  if (ctx.seen.pfphysio) return null;
  return { key: 'pfphysio', level: 1, title: 'Start with a pelvic health physio', body: 'Leaks when running are very common, especially after giving birth, and very treatable. A pelvic health physio can check that you are squeezing the right muscles and whether they need strengthening or relaxing. The daily routine in this app works best once you know your technique is right.',
    why: 'In a Cochrane review of 31 trials (1,817 women), women with stress leaks who did pelvic floor training were about eight times more likely to report being cured than women who did not. But many women squeeze the wrong way from written instructions alone, and some have muscles that are too tight rather than too weak, which more squeezing makes worse. A physio check sorts that out quickly.',
    src: 'Dumoulin C et al. Cochrane Database Syst Rev 2018;CD005654. Bump RC et al. Am J Obstet Gynecol 1991 (technique from verbal instruction).', action: { id: 'booked', label: 'Got it' } };
}
// Trend over the last logged runs: 0 = no leaks, 1 = a little, 2 = a lot
export function leakTrend(log, t, daysBetween) {
  const e = Object.entries(log || {}).filter(([d]) => daysBetween(d, t) >= 0).sort((a, b) => b[0].localeCompare(a[0]));
  const recent = e.slice(0, 5), older = e.slice(5, 10);
  const free = (a) => a.filter(([, v]) => v === 0).length;
  return { n: e.length, recentFree: free(recent), recentN: recent.length, olderFree: free(older), olderN: older.length, leakFree: recent.length >= 3 && recent.slice(0, 3).every(([, v]) => v === 0) };
}
