// Strength history: what you lifted last time, and personal bests.
// exHist: { [exerciseId]: [{ date, load, done, n, secs }] }
export function loadKg(load) {
  if (typeof load === 'number') return load;
  const m = String(load || '').match(/^(?:DB )?(?:2×)?([\d.]+)\s*(kg|lb)$/i);
  if (!m) return null;
  return m[2].toLowerCase() === 'lb' ? +m[1] * 0.4536 : +m[1];
}
export const setCount = (sets) => { const m = String(sets).match(/^(\d+)\s*×/); return m ? Math.min(8, +m[1]) : 1; };

export function lastTime(hist, id, before) {
  const h = (hist[id] || []).filter((x) => x.date < before);
  return h.length ? h[h.length - 1] : null;
}
// Best full-completion load before a date
export function bestBefore(hist, id, before) {
  const v = (hist[id] || []).filter((x) => x.date < before && x.done >= x.n).map((x) => loadKg(x.load)).filter((x) => x != null);
  return v.length ? Math.max(...v) : null;
}
// Session entries from the current ticks
export function sessionEntries(session, ticks, date, times = {}) {
  return session.ex.map((e, i) => ({ id: e.id, name: e.name, entry: { date, name: e.name.replace(/^Arm finisher: /, ''), load: e.kg, done: (ticks[`m${i}`] || []).filter(Boolean).length, n: setCount(e.sets), secs: times[e.id] || null } }));
}
// PBs: a heavier load than ever before, with every set completed (first time doing an exercise doesn't count)
export function findPBs(hist, entries) {
  return entries.filter(({ id, entry }) => {
    const kg = loadKg(entry.load); if (kg == null || entry.done < entry.n) return false;
    const best = bestBefore(hist, id, entry.date);
    return best != null && kg > best + 0.01;
  });
}
export function record(hist, entries) {
  entries.forEach(({ id, entry }) => {
    if (!entry.done) return;
    const h = (hist[id] ||= []);
    const k = h.findIndex((x) => x.date === entry.date);
    if (k >= 0) h[k] = entry; else h.push(entry);
    if (h.length > 60) h.splice(0, h.length - 60);
  });
  return hist;
}
