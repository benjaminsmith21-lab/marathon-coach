// Sick / away pauses and the gradual ramp back afterwards.
// pauses: [{ from, to (null while ongoing), reason: 'sick' | 'away' | 'injured' }]
import { daysBetween, addDays, round1 } from './util.js';

export const REASONS = { sick: 'Sick', away: 'Away', injured: 'Injured' };

export function activePause(pauses, date) {
  return (pauses || []).find((p) => p.from <= date && (!p.to || p.to >= date)) || null;
}

// How far into the return are we, and how much to hold back
export function returnInfo(pauses, date) {
  const done = (pauses || []).filter((p) => p.to && p.to < date).sort((a, b) => b.to.localeCompare(a.to))[0];
  if (!done) return null;
  const off = daysBetween(done.from, done.to) + 1;
  const dayN = daysBetween(done.to, date); // 1 = first day back
  // Ramp length and weekly volume factors by time off
  const plan = off <= 3 ? { weeks: [done.reason === 'sick' ? 0.85 : 1], qualityFreeDays: done.reason === 'sick' ? 3 : 0 }
    : off <= 7 ? { weeks: [0.8], qualityFreeDays: 4 }
    : off <= 14 ? { weeks: [0.7, 0.85], qualityFreeDays: 7 }
    : { weeks: [0.55, 0.7, 0.85], qualityFreeDays: 14 };
  const w = Math.floor((dayN - 1) / 7);
  if (w >= plan.weeks.length && dayN > plan.qualityFreeDays) return null;
  return { off, dayN, reason: done.reason, f: plan.weeks[w] ?? 1, noQuality: dayN <= plan.qualityFreeDays, longCap: off > 7 && w === 0 ? 0.6 : off > 7 && w === 1 ? 0.8 : 1, rebuild: off > 28, endsOn: addDays(done.to, Math.max(plan.weeks.length * 7, plan.qualityFreeDays)) };
}

export function pauseAdjust(d, date, pauses, easyPace) {
  if (!d) return d;
  const p = activePause(pauses, date);
  if (p) {
    const why = p.reason === 'sick' ? 'Rest and get well. Nothing scheduled.' : p.reason === 'injured' ? 'Paused while you recover. Get it checked if it isn\'t improving.' : 'Paused while you\'re away. A walk or easy jog is a bonus, not a requirement.';
    return { ...d, kind: 'rest', title: `Paused: ${REASONS[p.reason] || 'break'}`, km: 0, pace: null, paceText: '', strength: undefined, prehab: false, detail: why, paused: true };
  }
  const r = returnInfo(pauses, date);
  if (!r || d.kind === 'race' || d.kind === 'rest') return d;
  const note = `Easing back in after ${r.off} day${r.off > 1 ? 's' : ''} off (day ${r.dayN}).`;
  let out = { ...d, returning: r };
  if (r.noQuality && ['quality', 'mp'].includes(d.kind)) out = { ...out, kind: 'easy', title: 'Easy run (easing back)', pace: 'easy', paceText: easyPace, km: round1(Math.min((d.km || 6) * r.f, 8)), detail: `${note} No hard efforts yet: relaxed and conversational.` };
  else if (d.km) {
    const cap = d.kind === 'long' ? r.longCap : 1;
    out = { ...out, km: round1(Math.max(3, d.km * Math.min(r.f, cap === 1 ? r.f : cap))), detail: `${note} ${d.detail || ''}`.trim() };
  }
  if (r.reason === 'sick' && r.dayN <= 2 && out.strength) out.strength = undefined;
  return out;
}

// Unplanned gap: planned runs missed for 7+ days with no pause logged
export function detectGap({ activities, pauses, today, dayFor, firstUse }) {
  const runs = activities.filter((a) => a.type === 'run').map((a) => a.date).sort();
  const last = runs[runs.length - 1];
  if (!last) return null;
  const gap = daysBetween(last, today) - 1;
  if (gap < 7) return null;
  const from = addDays(last, 1);
  if (firstUse && from < firstUse) return null;
  if ((pauses || []).some((p) => p.from <= today && (!p.to || p.to >= from))) return null;
  let planned = 0; for (let k = 0; k < gap; k++) { const d = dayFor(addDays(from, k)); if (d?.km) planned++; }
  return planned >= 3 ? { from, to: addDays(today, -1), days: gap, planned } : null;
}
