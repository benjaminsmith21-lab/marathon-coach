// One rule for what a session prescribes, used by every screen, the watch and the debrief.
// A run is set either by DISTANCE or by TIME, never both. Only the club hill-repeat session is set by time
// (it runs to the club's clock); everything else is distance. Fields left over from an earlier version of the
// day (moved, swapped or changed sessions copy the old day) are stripped here, so they can't leak into a check.

export const isTimed = (d) => !!d && /hill repeats/i.test(d.title || '');

export function normalizeSession(d) {
  if (!d) return d;
  const o = { ...d };
  const run = o.km > 0 && !['rest', 'strength'].includes(o.kind);
  if (!run) { delete o.min; delete o.hillSprints; return o; }
  if (isTimed(o)) {
    if (!(o.min > 0)) o.min = o.km <= 6 ? 35 : 45;
    // Plans saved before the warm-up became 5 minutes still describe 10: keep the words matching the watch
    if (o.detail) o.detail = o.detail.replace(/^(\d+) minutes in total: 10 easy, \d+ of hill repeats, 5 easy/, (_, t) => `${t} minutes in total: 5 easy, ${Math.max(10, t - 10)} of hill repeats, 5 easy`);
  } else delete o.min;
  if (o.kind !== 'easy') delete o.hillSprints;
  // Easy km around a club run ('2 km easy + club 7 km'): only valid on that club run, and only if the parts add up.
  // A copied or changed day (made easy, moved, shortened) loses them, so the watch never shows club steps on a plain run.
  if (o.clubKm != null || o.pre != null || o.post != null) {
    const ok = o.kind === 'easy' && /\bclub\b/i.test(o.title || '') && o.clubKm > 0 && Math.abs(o.clubKm + (o.pre || 0) + (o.post || 0) - o.km) < 0.05;
    if (!ok) { delete o.clubKm; delete o.pre; delete o.post; }
  }
  return o;
}

// What the session asks for, in the one unit it's set in
export function prescription(d) {
  if (!d || !(d.km > 0)) return null;
  return isTimed(d) ? { by: 'min', min: d.min, label: `${d.min} min` } : { by: 'km', km: d.km, label: `${d.km} km` };
}

// Did the run go meaningfully past what was prescribed? Judged in the same unit, with a floor so rounding
// and GPS wobble never trigger it (15% over AND at least 1 km or 8 min).
export function overPlan(d, run) {
  const pr = prescription(d); if (!pr || !run) return null;
  if (pr.by === 'min') {
    const mins = Math.round((run.moving || run.sec || 0) / 60); const extra = mins - pr.min;
    return mins > pr.min * 1.15 && extra >= 8 ? { by: 'min', extra, did: mins, plan: pr.min } : null;
  }
  const extra = Math.round((run.km - pr.km) * 10) / 10;
  return run.km > pr.km * 1.15 && extra >= 1 ? { by: 'km', extra, did: run.km, plan: pr.km } : null;
}
export function underPlan(d, run) {
  const pr = prescription(d); if (!pr || !run) return null;
  if (pr.by === 'min') { const mins = Math.round((run.moving || run.sec || 0) / 60); return mins < pr.min * 0.85 ? { by: 'min', did: mins, plan: pr.min } : null; }
  return run.km < pr.km * 0.85 && pr.km - run.km >= 0.5 ? { by: 'km', did: run.km, plan: pr.km } : null;
}
