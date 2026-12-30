// Recovery read: one verdict from HRV, resting heart rate and sleep, with the likely reasons drawn from what the app
// already knows (training load, recent hard sessions, illness, drinks, pain). Advisory only: it never changes the plan.
//
// Evidence behind the rules:
// - HRV is read against the person's own normal range (Garmin's baseline), never population numbers.
// - A single low night means little; several nights below normal, or low HRV together with resting HR up ~5 bpm or more,
//   is the pattern linked to real fatigue or illness (Plews et al. 2013, Sports Med; Buchheit 2014, Front Physiol).
// - Alcohol lowers overnight HRV the same night, dose-dependently, even at low intake (Pietilä et al. 2018, JMIR Ment Health).
// - Wrist sleep staging (REM/deep) is only moderately accurate against polysomnography, so it's left out; total sleep is used.

const SHORT_H = 6.5;
const HARD = (d) => !!d && (['quality', 'mp', 'long', 'race'].includes(d.kind) || /hill repeats|\bhills\b|tempo|interval/i.test(d.title || ''));

export function recoveryRead(ctx) {
  const { t, addDays, daysBetween, fmtDate, hrvHist = {}, hrvBase, hrvStatus, rhrHist = {}, sleepNights = {}, acts = [], drinks = {},
    unwell = {}, missWhy = {}, pauses = [], niggles = {}, rpe = {}, dayFor, bRace } = ctx;
  const back = (n) => Array.from({ length: n }, (_, i) => addDays(t, -(n - 1 - i))); // oldest → today
  const days7 = back(7);

  // ---- HRV: last night against the personal normal range
  const hrv7 = days7.map((d) => hrvHist[d] ?? null);
  const hrvNow = hrvHist[t] ?? null;
  let base = Array.isArray(hrvBase) && hrvBase[0] ? hrvBase : null;
  if (!base) { // no Garmin baseline yet: use the median of the last 3 weeks ± 10%
    const v = back(21).map((d) => hrvHist[d]).filter(Boolean).sort((a, b) => a - b);
    if (v.length >= 10) { const m = v[Math.floor(v.length / 2)]; base = [Math.round(m * 0.9), Math.round(m * 1.1)]; }
  }
  let lowStreak = 0;
  if (base) for (let i = 0; i < 14; i++) { const v = hrvHist[addDays(t, -i)]; if (v == null) { if (i === 0) break; continue; } if (v < base[0]) lowStreak++; else break; }
  const hrvLow = hrvNow != null && base && hrvNow < base[0];
  const garminLow = /low|poor/i.test(hrvStatus || '');

  // ---- Resting HR: today vs the 30 days before last week
  const rhrNow = [0, 1].map((k) => rhrHist[addDays(t, -k)]).find(Boolean) ?? null;
  const rhrBaseVals = Array.from({ length: 28 }, (_, i) => rhrHist[addDays(t, -(i + 7))]).filter(Boolean).sort((a, b) => a - b);
  const rhrBase = rhrBaseVals.length >= 7 ? rhrBaseVals[Math.floor(rhrBaseVals.length / 2)] : null;
  const rhrDelta = rhrNow != null && rhrBase != null ? rhrNow - rhrBase : null;
  const rhr7 = days7.map((d) => rhrHist[d] ?? null);

  // ---- Sleep: last night's total, and short nights lately
  const sleep7 = days7.map((d) => sleepNights[d]?.hours ?? null);
  const sleepNow = sleepNights[t]?.hours ?? null;
  const last5 = back(5).map((d) => sleepNights[d]?.hours).filter((h) => h != null);
  const short5 = last5.filter((h) => h < SHORT_H).length;

  if (hrvNow == null && rhrNow == null && sleepNow == null) return null;

  // ---- What the app knows that could explain it
  const runs = acts.filter((a) => a.type === 'run');
  const km = (from, to) => runs.filter((a) => a.date > from && a.date <= to).reduce((s, a) => s + (a.km || 0), 0);
  const km7 = km(addDays(t, -7), t), avg28 = km(addDays(t, -35), addDays(t, -7)) / 4;
  const loadPct = avg28 >= 10 ? Math.round(km7 / avg28 * 100) : null;
  const hardRun = [...runs].filter((a) => daysBetween(a.date, t) >= 0 && daysBetween(a.date, t) <= 2 && a.date !== t)
    .filter((a) => HARD(dayFor(a.date)) || (rpe[a.id] ?? 0) >= 7 || a.km >= 18).sort((a, b) => b.date.localeCompare(a.date))[0];
  const sickDates = [
    ...Object.entries(unwell).filter(([, v]) => v).map(([d]) => d),
    ...Object.entries(missWhy).filter(([, v]) => v === 'sick').map(([k]) => k.replace(/^r:/, '')),
    ...pauses.filter((p) => p.reason === 'sick').map((p) => p.to || t),
  ].filter((d) => d <= t && daysBetween(d, t) <= 14).sort();
  const lastSick = sickDates[sickDates.length - 1];
  const sickAgo = lastSick ? daysBetween(lastSick, t) : null;
  const drankLast = (drinks[t] ?? 0) >= 1;
  let dry = 0; for (let i = 0; i < 30; i++) { const v = drinks[addDays(t, -i)]; if (v === 0) dry++; else break; }
  const pain = Object.entries(niggles).filter(([d, n]) => n?.pain >= 3 && daysBetween(d, t) <= 3 && daysBetween(d, t) >= 0).sort((a, b) => b[0].localeCompare(a[0]))[0];

  // ---- Verdict
  let level = 'good';
  const flags = [hrvLow, rhrDelta != null && rhrDelta >= 5, short5 >= 3, sickAgo != null && sickAgo <= 3].filter(Boolean).length;
  if (hrvLow || garminLow || (rhrDelta != null && rhrDelta >= 4) || short5 >= 3) level = 'watch';
  if ((lowStreak >= 2 || garminLow) && rhrDelta != null && rhrDelta >= 5) level = 'easy';
  if (sickAgo != null && sickAgo <= 2 && (hrvLow || (rhrDelta ?? 0) >= 3)) level = 'easy';
  if (flags >= 3 || (garminLow && (rhrDelta ?? 0) >= 7)) level = 'rest';

  // ---- Reasons, ranked: what's working against you first, then what's in your favour
  const bad = [], good = [];
  if (loadPct != null && loadPct >= 110) bad.push({ w: loadPct >= 130 ? 5 : 3, k: 'load', h: `Training load ${loadPct}% of normal`, p: `${Math.round(km7)} km in the last 7 days against a ${Math.round(avg28)} km weekly average.${bRace && daysBetween(t, bRace.date) <= 28 && daysBetween(t, bRace.date) > 0 ? ` Expected ${daysBetween(t, bRace.date)} days out from ${bRace.name}.` : ''}`, cause: `your training: ${loadPct}% of your normal load` });
  if (hardRun) { const hrs = Math.round(((ctx.nowMs ?? Date.now()) - new Date(hardRun.date + 'T' + (hardRun.start || '06:00'))) / 36e5); const ttl = (dayFor(hardRun.date)?.title || (hardRun.km >= 18 ? 'Long run' : 'Hard run')).replace(/^.*?:\s*/, '').replace(/\s*\(.*\)$/, ''); bad.push({ w: 4, k: 'hard', h: `Hard session ${hrs <= 36 ? `${hrs} hours` : `${Math.round(hrs / 24)} days`} ago`, p: `${ttl[0].toUpperCase() + ttl.slice(1)}${hardRun.maxHr ? `, peak HR ${hardRun.maxHr}` : ''}. HRV usually dips for 24–48 hours after a hard session.`, cause: `${daysBetween(hardRun.date, t) === 1 ? 'yesterday\'s' : 'a recent'} ${ttl.toLowerCase()}` }); }
  if (sickAgo != null) bad.push({ w: sickAgo <= 3 ? 6 : 3, k: 'sick', h: sickAgo === 0 ? 'Unwell today' : `Unwell ${sickAgo} day${sickAgo > 1 ? 's' : ''} ago`, p: 'Recovery can lag the symptoms by a week or two, so low numbers now are normal.', cause: 'being unwell recently' });
  if (drankLast) bad.push({ w: 4, k: 'drinks', h: 'Drinks last night', p: 'Alcohol lowers HRV the same night, even at low amounts. Expect it back up after a dry night.', cause: 'last night\'s drinks' });
  if (short5 >= 3) bad.push({ w: 3, k: 'sleep', h: `Short sleep: ${short5} of the last ${last5.length} nights under ${SHORT_H} h`, p: 'Most repair happens during sleep, and a run of short nights adds up.', cause: 'a run of short nights' });
  if (rhrDelta != null && rhrDelta >= 5) bad.push({ w: 5, k: 'rhr', h: `Resting HR up ${rhrDelta} bpm`, p: `Against your normal of ${rhrBase}. Low HRV plus a higher resting HR is the pattern that points to real fatigue or a bug coming on.` });
  if (pain) bad.push({ w: 3, k: 'pain', h: `${pain[1].area} ${pain[1].pain}/10 logged`, p: 'Pain is a stress on the body too, and it can pull HRV down.', cause: 'the niggle you logged' });
  if (dry >= 3 && !drankLast) good.push({ k: 'dry', h: `${dry} dry nights`, p: 'Helping. Alcohol mainly hits HRV the night you drink, so it isn\'t the cause now.' });
  if (sleepNow != null && sleepNow >= 7.5) good.push({ k: 'slept', h: `Good sleep last night (${sleepNow} h)`, p: 'Total sleep is the sleep number that matters, and that one counts in your favour.' });
  if (rhrDelta != null && Math.abs(rhrDelta) <= 2) good.push({ k: 'rhrok', h: 'Resting HR steady', p: 'That\'s the reassuring part: low HRV with a normal resting HR usually means ordinary training fatigue.' });
  if (!pain && Object.keys(niggles).some((d) => daysBetween(d, t) <= 3 && daysBetween(d, t) >= 0)) good.push({ k: 'nopain', h: 'No pain logged', p: 'Nothing sore, so there\'s no injury signal behind this.' });
  if (loadPct != null && loadPct <= 80) good.push({ k: 'light', h: `Light week (${loadPct}% of normal)`, p: 'Training isn\'t what\'s holding your numbers down.' });
  bad.sort((a, b) => b.w - a.w);

  // ---- Headline
  const title = level === 'good' ? 'Recovery is normal'
    : lowStreak >= 2 ? `HRV below your normal for ${lowStreak} nights`
    : hrvLow ? 'HRV below your normal last night'
    : garminLow ? `Garmin rates your HRV ${String(hrvStatus).toLowerCase()}`
    : rhrDelta >= 4 ? `Resting HR up ${rhrDelta} bpm`
    : short5 >= 3 ? 'Short sleep is adding up' : 'Recovery is down';

  // ---- Today's call, fitted to today's session
  const d = dayFor(t); const hard = HARD(d) && !d?.overridden; const run = d?.km > 0; const str = !!d?.strength || d?.kind === 'strength';
  let call, detail = '', swap = false;
  if (level === 'good') call = 'Train as planned';
  else if (level === 'watch') {
    call = 'Train as planned, keep it controlled';
    detail = hard ? 'Hit the targets but don\'t beat them, and stop early if your legs are flat after the first reps.'
      : run ? 'Keep it truly easy, heart rate well under your cap.'
      : str ? 'Strength as written, but stop each set 2 reps short of hard.' : 'A rest day today is good timing.';
  } else if (level === 'easy') {
    call = hard ? 'Make today easy' : run ? 'Keep today short and easy' : str ? 'Lift light today' : 'Rest today, as planned';
    detail = hard ? 'Swap the hard session for an easy run and move it later in the week if your numbers bounce back.'
      : run ? 'Cut it short if you feel flat. Walking the hills is fine.'
      : str ? 'Half the sets, nothing grindy. Skip jumps and heavy lifts.' : 'Sleep early. Tomorrow\'s numbers will show if it\'s passing.';
    swap = hard;
  } else {
    call = d?.kind === 'rest' && !str ? 'Rest today, as planned' : 'Rest today, or 20 minutes very easy at most';
    detail = 'Several signals are down together. One easy day costs nothing; training through a bug can cost a week.';
    swap = hard || run;
  }

  // ---- What would change the call: the next hard session in the next 4 days
  let ifThen = '';
  if (level === 'watch' || level === 'easy') {
    for (let i = 1; i <= 4; i++) { const dt = addDays(t, i); const nd = dayFor(dt); if (HARD(nd) && !nd.overridden) {
      const nm = (nd.title || '').replace(/^.*?:\s*/, '').replace(/\s*\(.*\)$/, '');
      ifThen = `If HRV is still under ${base ? base[0] : 'your normal'}${rhrBase ? ` and resting HR is ${rhrBase + 5}+` : ''} on ${fmtDate(dt, { weekday: 'long' })} morning, make ${fmtDate(dt, { weekday: 'long' })}'s ${nm.toLowerCase()} easy.`; break; } }
  }

  // ---- One-line likely cause for the card
  const top = bad.find((b) => b.cause); const second = bad.find((b) => b.cause && b !== top && b.k !== top?.k);
  let why = '';
  if (level !== 'good') {
    why = top ? `Most likely ${top.cause}${second ? `, plus ${second.cause}` : ''}.` : 'No obvious cause in what the app can see: worth an early night.';
    if (rhrDelta != null && rhrDelta >= 5) why += ' Resting HR is up too, so take it seriously.';
    else if (rhrDelta != null && Math.abs(rhrDelta) <= 2) why += ' Resting HR is steady, so this looks like normal training fatigue.';
    if (sleepNow != null && sleepNow >= 7.5 && short5 < 3) why += ' Last night\'s sleep was good.';
  }

  return { level, title, call, detail, swap, ifThen, why, reasons: [...bad, ...good].slice(0, 6).map(({ k, h, p }) => ({ k, h, p, good: good.some((g) => g.k === k) })),
    now: { hrv: hrvNow, base, rhr: rhrNow, rhrBase, rhrDelta, sleep: sleepNow }, trend: { days: days7, hrv: hrv7, rhr: rhr7, sleep: sleep7 } };
}
