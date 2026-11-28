// VO2 max context: Cooper Institute ratings by age and sex (the same table Garmin uses),
// trend detection and coach moments. Garmin's value is an estimate, so we only talk about trends.

const BRACKETS = [20, 30, 40, 50, 60, 70]; // 20–29 … 70–79
const TABLE = {
  m: { Superior: [55.4, 54, 52.5, 48.9, 45.7, 42.1], Excellent: [51.1, 48.3, 46.4, 43.4, 39.5, 36.7], Good: [45.4, 44, 42.4, 39.2, 35.5, 32.3], Fair: [41.7, 40.5, 38.5, 35.6, 32.3, 29.4] },
  f: { Superior: [49.6, 47.4, 45.3, 41.1, 37.8, 36.7], Excellent: [43.9, 42.4, 39.7, 36.7, 33, 30.9], Good: [39.5, 37.8, 36.3, 33, 30, 28.1], Fair: [36.1, 34.4, 33, 30.1, 27.5, 25.9] },
};
const ORDER = ['Poor', 'Fair', 'Good', 'Excellent', 'Superior'];
export const TOP = { Fair: 'top 60%', Good: 'top 40%', Excellent: 'top 20%', Superior: 'top 5%', Poor: 'bottom 40%' };

export function bracketIdx(age) { const a = Math.max(20, Math.min(79, +age || 40)); return BRACKETS.filter((b) => a >= b).length - 1; }
export const bracketLabel = (age) => { const b = BRACKETS[bracketIdx(age)]; return `${b}–${b + 9}`; };
export function thresholds(age, sex) {
  const t = TABLE[sex === 'f' ? 'f' : 'm']; const i = bracketIdx(age);
  return { Fair: t.Fair[i], Good: t.Good[i], Excellent: t.Excellent[i], Superior: t.Superior[i] };
}
export function band(v, age, sex) {
  const th = thresholds(age, sex);
  let name = 'Poor';
  for (const k of ['Fair', 'Good', 'Excellent', 'Superior']) if (v >= th[k]) name = k;
  const nextName = ORDER[ORDER.indexOf(name) + 1];
  return { name, th, next: nextName ? { name: nextName, at: th[nextName], gap: Math.round((th[nextName] - v) * 10) / 10 } : null };
}

export function ageOn(date, s) {
  if (s.birthday) {
    const [by, bm, bd] = s.birthday.split('-').map(Number); const [y, m, d] = date.split('-').map(Number);
    return y - by - ((m < bm || (m === bm && d < bd)) ? 1 : 0);
  }
  return +s.age || null;
}

// Average of values within [from, to] dates
const avg = (hist, from, to) => { const v = Object.entries(hist).filter(([d]) => d >= from && d <= to).map(([, x]) => x); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

export function trend(hist, today, addDays) {
  const now = avg(hist, addDays(today, -10), today);
  const then = avg(hist, addDays(today, -38), addDays(today, -24));
  if (now == null || then == null) return null;
  return { now: Math.round(now * 10) / 10, then: Math.round(then * 10) / 10, diff: Math.round((now - then) * 10) / 10 };
}

// One coach moment at a time, biggest first. Returns { key, big, head, line } or null.
export function vo2Moment({ hist, today, addDays, settings: s, raceDate }) {
  const dates = Object.keys(hist).sort(); if (!dates.length) return null;
  const v = hist[dates[dates.length - 1]];
  const sex = s.sex; const age = ageOn(today, s);
  if (!sex || !age) return null;
  // Birthday bracket change (e.g. 39 → 40): same engine, better rating
  if (s.birthday) {
    for (let k = 0; k <= 14; k++) {
      const day = addDays(today, k); const a1 = ageOn(day, s), a0 = ageOn(addDays(day, -1), s);
      if (a1 !== a0 && bracketIdx(a1) !== bracketIdx(a0)) {
        const before = band(v, a0, sex).name, after = band(v, a1, sex).name;
        if (after === before) break;
        const race = raceDate === day ? ' On race day.' : '';
        return k === 0
          ? { key: `bday-${day}`, big: true, head: `${a1} today. Your VO2 max is now ${after}.`, line: `Same ${v}, new age group (${bracketLabel(a1)}). That's the ${TOP[after]} of ${sex === 'f' ? 'women' : 'men'} your age.${race}` }
          : { key: `bday-pre-${day}`, big: false, head: '', line: `<b>VO2 max:</b> in ${k} day${k > 1 ? 's' : ''} you turn ${a1}. Same ${v}, but it rates <b>${after}</b> in the ${bracketLabel(a1)} group (${before} now).${race}` };
      }
    }
  }
  const t = trend(hist, today, addDays); if (!t) return null;
  const b0 = band(t.then, age, sex).name, b1 = band(t.now, age, sex).name;
  if (ORDER.indexOf(b1) > ORDER.indexOf(b0)) return { key: `band-${b1}-${t.now}`, big: true, head: `VO2 max ${t.now}. You're ${b1} now.`, line: `Up from ${t.then} a month ago, which moves you from ${b0} to ${b1} for ${bracketLabel(age)}. The easy kilometres are doing their job.` };
  if (t.diff >= 1) return { key: `up-${t.now}`, big: false, head: '', line: `<b>VO2 max:</b> ${t.now}, up ${t.diff} in a month. That's real aerobic fitness, not noise.` };
  if (t.diff <= -1) return { key: `down-${t.now}`, big: false, head: '', line: `<b>VO2 max:</b> ${t.now}, down ${-t.diff} over a month. Usually heat, fatigue, bad sleep or drinks pushing heart rate up, not lost fitness. Easy runs truly easy, sleep, and it comes back.` };
  return null;
}
