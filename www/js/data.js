import { unzipFirst, parseFit, fitToDetails } from './fit.js';
// Data sources: Garmin Personal API, Strava API (optional), CSV import.
// In the Android app, CapacitorHttp patches fetch() so these calls go native (no CORS).
import { ymd, today, addDays, mondayOf, parseHms, round1, store } from './util.js';

const GARMIN_BASE = 'https://personal.connectapi.garmin.com';
const GARMIN_TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';

// ---------- Normalisation ----------
const RUN_HINTS = ['run', 'jog', 'treadmill'];
const STRENGTH_HINTS = ['strength', 'weight', 'kettlebell', 'hiit', 'crossfit'];
function classify(typeStr) {
  const t = String(typeStr || '').toLowerCase();
  if (RUN_HINTS.some((h) => t.includes(h))) return 'run';
  if (STRENGTH_HINTS.some((h) => t.includes(h))) return 'strength';
  return 'other';
}
function firstArray(json) {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    for (const v of Object.values(json)) if (Array.isArray(v)) return v;
  }
  return [];
}

export function normGarminActivity(a) {
  const typeStr = a.activityType?.typeKey ?? a.activityType ?? a.activityTypeDTO?.typeKey ?? a.sportType ?? '';
  let date = null;
  if (a.startTimeLocal) date = String(a.startTimeLocal).slice(0, 10);
  else if (a.startTimeInSeconds) date = ymd(new Date((a.startTimeInSeconds + (a.startTimeOffsetInSeconds || 0)) * 1000 + new Date().getTimezoneOffset() * 60000));
  else if (a.startTimeGMT) date = ymd(new Date(a.startTimeGMT + 'Z'));
  const meters = a.distance ?? a.distanceInMeters ?? a.summaryDTO?.distance ?? 0;
  const sec = a.duration ?? a.durationInSeconds ?? a.movingDuration ?? a.summaryDTO?.duration ?? 0;
  return {
    id: 'g' + (a.activityId ?? a.summaryId ?? `${date}-${meters}`),
    // Every numeric ID Garmin gave for this activity: if one isn't found for detail, the others are tried
    gids: [...new Set([a.activityId, a.summaryId, a.activityIdStr, a.parentId].filter((v) => v != null && /^\d+$/.test(String(v))).map(String))],
    src: 'garmin', date, name: a.activityName ?? typeStr,
    type: classify(typeStr), km: round1(meters / 1000), sec: Math.round(sec), trail: /trail/i.test(String(typeStr)) || undefined,
    hr: Math.round(a.averageHR ?? a.averageHeartRateInBeatsPerMinute ?? 0) || null,
    cad: Math.round(a.averageRunningCadenceInStepsPerMinute ?? a.averageRunCadenceInStepsPerMinute ?? a.averageRunCadence ?? a.avgRunCadence ?? 0) || null,
    gain: Math.round(a.elevationGain ?? a.totalElevationGainInMeters ?? 0) || null,
    maxHr: Math.round(a.maxHR ?? a.maxHeartRateInBeatsPerMinute ?? 0) || null,
    race: (a.eventType?.typeKey ?? a.eventTypeDTO?.typeKey) === 'race' || undefined,
    // Richer summary fields for the run debrief (all optional)
    ...pick({
      elapsed: num(a.elapsedDuration), moving: num(a.movingDuration), loss: num(a.elevationLoss),
      tmin: num(a.minTemperature, 1), tmax: num(a.maxTemperature, 1),
      te: num(a.aerobicTrainingEffect, 1), tean: num(a.anaerobicTrainingEffect, 1), teLabel: a.trainingEffectLabel || null, load: num(a.activityTrainingLoad),
      stride: num(a.avgStrideLength), gct: num(a.avgGroundContactTime), vo: num(a.avgVerticalOscillation, 1),
      fast1k: num(a.fastestSplit_1000), start: a.startTimeLocal ? String(a.startTimeLocal).slice(11, 16) : null,
      lat: a.startLatitude != null ? Math.round(a.startLatitude * 100) / 100 : null, lon: a.startLongitude != null ? Math.round(a.startLongitude * 100) / 100 : null,
      startUtc: a.startTimeGMT ? String(a.startTimeGMT).replace(' ', 'T') + 'Z' : null,
      zones: [1, 2, 3, 4, 5].some((z) => a[`hrTimeInZone_${z}`] != null) ? [1, 2, 3, 4, 5].map((z) => Math.round(a[`hrTimeInZone_${z}`] || 0)) : null,
    }),
  };
}
function num(v, dp = 0) { if (v == null || v === '' || isNaN(+v)) return null; const f = 10 ** dp; return Math.round(+v * f) / f; }
function pick(o) { return Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== 0)); }

// ---------- Per-km splits for the debrief ----------
// Tries the full time series first (true 1 km splits even when laps follow workout steps), then laps.
// full: structured sessions (reps, tempo, race-pace blocks) also keep a compact time series and the watch laps,
// so the debrief can find each effort and judge it against its own target.
export async function fetchRunDetail(gid, full = false, cap = null, altIds = []) {
  // Try the main ID, then any other ID Garmin listed for this activity, before reporting failure
  const ids = [...new Set([String(gid).replace(/^g/, ''), ...altIds.map(String)])];
  let lastErr = null;
  for (const id of ids) {
    try { return await fetchRunDetailOne(id, full, cap); }
    catch (e) { lastErr = e; if (!/ 404|not found|processing/i.test(e.message)) throw e; }
  }
  throw new Error(`${lastErr?.message || 'no detail'} (tried ID${ids.length > 1 ? 's' : ''} ${ids.join(', ')})`);
}
// TCX export (what Garmin Connect's "Export to TCX" downloads): every trackpoint with time, distance, heart rate,
// cadence and elevation. Converted into the same shape as the details response, so all the analysis is shared.
export function tcxToDetails(xml) {
  const pts = String(xml || '').split(/<Trackpoint>/).slice(1);
  if (pts.length < 30) return null;
  const tag = (blk, re) => { const m = blk.match(re); return m ? +m[1] : null; };
  let t0 = null; const rows = [];
  for (const b of pts) {
    const tm = (b.match(/<Time>([^<]+)<\/Time>/) || [])[1]; if (!tm) continue;
    const t = Date.parse(tm) / 1000; if (t0 == null) t0 = t;
    const dist = tag(b, /<DistanceMeters>([\d.]+)<\/DistanceMeters>/); if (dist == null) continue;
    const cad = tag(b, /<(?:\w+:)?RunCadence>(\d+)<\/(?:\w+:)?RunCadence>/) ?? tag(b, /<Cadence>(\d+)<\/Cadence>/);
    rows.push({ metrics: [t - t0, dist, tag(b, /<HeartRateBpm>\s*<Value>(\d+)<\/Value>/), tag(b, /<AltitudeMeters>(-?[\d.]+)<\/AltitudeMeters>/), cad] });
  }
  if (rows.length < 30) return null;
  return { metricDescriptors: [{ key: 'sumDuration', metricsIndex: 0 }, { key: 'sumDistance', metricsIndex: 1 }, { key: 'directHeartRate', metricsIndex: 2 }, { key: 'directElevation', metricsIndex: 3 }, { key: 'directRunCadence', metricsIndex: 4 }], activityDetailMetrics: rows, src: 'tcx' };
}
async function fetchRunDetailOne(id, full, cap) {
  try {
    // Garmin stopped serving the details route to the app in late Dec 2026: fall back to the TCX export, same data
    let j; try { j = await gget(`/activity-service/activity/${id}/details`, { maxChartSize: 3000 }); }
    catch (e) {
      if (!/ 404/.test(e.message)) throw e;
      // The original activity file (FIT, zipped) is the one source Garmin still serves: every second, plus the watch's laps
      const fit = parseFit(await unzipFirst(await ggetBin(`/download-service/files/activity/${id}`)));
      j = fitToDetails(fit); if (!j) throw new Error('activity file had no distance samples');
      j.fitLaps = fit.laps;
      // The work block, from the watch's laps: first to last lap that isn't warm-up, cool-down or rest
      const t0 = fit.records.find((r) => r.d != null)?.t; const work = fit.laps.filter((l) => l.start != null && !/WARMUP|COOLDOWN|REST/.test(l.type || ''));
      if (t0 && work.length && fit.laps.some((l) => /WARMUP/.test(l.type || ''))) j.workWin = [work[0].start - t0, work[work.length - 1].start + work[work.length - 1].elapsed - t0];
    }
    const sp = splitsFromDetails(j);
    if (sp && sp.length >= 2) {
      const out = { src: 'series', splits: sp, reps: repsFromDetails(j, j.workWin || null), climbs: repsFromDetails(j, j.workWin || null, true), hr: hrTimeFrom(j, cap) };
      if (full) {
        out.ser = seriesFromDetails(j);
        if (j.fitLaps) out.laps = j.fitLaps.filter((l) => l.m > 20).length ? j.fitLaps.filter((l) => l.m > 20) : null;
        else { try { const lj = await gget(`/activity-service/activity/${id}/splits`); out.laps = lapsFrom(lj); } catch { out.laps = null; } }
      }
      return out;
    }
    // Details came back but without usable distance/time samples (often: Garmin still processing the upload)
    var why = `details had ${j?.activityDetailMetrics?.length ?? 0} samples`;
  } catch (e) { var why = `details: ${String(e.message).slice(0, 60)}`; /* fall through to laps */ }
  // Both requests' reasons go into the error, so a failure says what Garmin actually returned for each
  let j; try { j = await gget(`/activity-service/activity/${id}/splits`); }
  catch (e) { const nf = / 404/.test(e.message) && / 404|samples/.test(why); throw new Error(nf ? 'Garmin returned "not found" for this run\'s detail' : `${why}; splits: ${String(e.message).slice(0, 60)}`); }
  const laps = (j?.lapDTOs || firstArray(j)).filter((l) => l && l.distance > 50);
  // A single lap (auto-lap off) can't give per-km detail either: report why rather than pretend
  if (laps.length < 2) throw new Error(`${why}; ${laps.length ? 'only one lap' : 'no laps'}`);
  return { src: 'laps', splits: laps.map((l) => ({ d: Math.round(l.distance) / 1000, sec: Math.round(l.movingDuration || l.duration || 0), hr: num(l.averageHR), gain: num(l.elevationGain) || 0, loss: num(l.elevationLoss) || 0, cad: num(l.averageRunCadence), gap: l.avgGradeAdjustedSpeed ? Math.round(1000 / l.avgGradeAdjustedSpeed) : null })).filter((x) => x.sec > 0) };
}
// Seconds spent at each heart rate, first and second half of the run separately, plus the longest unbroken
// stretch above the cap. Lets the check-in say how much of a run was over the cap and whether it was drift
// (second half) or short spikes (climbs).
export function hrTimeFrom(j, cap) {
  const desc = j?.metricDescriptors; const rows = j?.activityDetailMetrics;
  if (!Array.isArray(desc) || !Array.isArray(rows) || rows.length < 30) return null;
  const ix = Object.fromEntries(desc.map((m) => [m.key, m.metricsIndex]));
  const tKey = ix.sumMovingDuration != null ? 'sumMovingDuration' : ix.sumDuration != null ? 'sumDuration' : 'sumElapsedDuration';
  if (ix.directHeartRate == null || ix[tKey] == null) return null;
  const pts = rows.map((r) => [r.metrics[ix[tKey]], r.metrics[ix.directHeartRate]]).filter(([t, h]) => t != null && h > 40);
  if (pts.length < 30) return null;
  const mid = pts[pts.length - 1][0] / 2; const h1 = {}, h2 = {}; let run = 0, longest = 0;
  for (let i = 1; i < pts.length; i++) {
    const dt = pts[i][0] - pts[i - 1][0]; if (dt <= 0 || dt > 30) { run = 0; continue; }
    const b = Math.round(pts[i][1]); const H = pts[i][0] <= mid ? h1 : h2; H[b] = (H[b] || 0) + dt;
    if (cap && b > cap) { run += dt; longest = Math.max(longest, run); } else run = 0;
  }
  return { h1, h2, cap: cap || null, longest: Math.round(longest) };
}
function lapsFrom(j) {
  const laps = (j?.lapDTOs || firstArray(j) || []).filter((l) => l && l.distance > 20);
  return laps.length ? laps.map((l) => ({ m: Math.round(l.distance), sec: Math.round(l.movingDuration || l.duration || 0), hr: num(l.averageHR), hrMax: num(l.maxHR), type: l.intensityType || l.wktStepType || null })) : null;
}
// Compact series for effort detection: time (s, moving if available), distance (m), heart rate, about every 3 s
export function seriesFromDetails(j) {
  const desc = j?.metricDescriptors; const rows = j?.activityDetailMetrics;
  if (!Array.isArray(desc) || !Array.isArray(rows) || rows.length < 30) return null;
  const ix = Object.fromEntries(desc.map((m) => [m.key, m.metricsIndex]));
  const g = (r, k) => (ix[k] == null ? null : r.metrics[ix[k]]);
  const tKey = ix.sumMovingDuration != null ? 'sumMovingDuration' : ix.sumDuration != null ? 'sumDuration' : 'sumElapsedDuration';
  if (ix.sumDistance == null || ix[tKey] == null) return null;
  const t = [], d = [], hr = []; let lastT = -9;
  rows.forEach((r) => { const tt = g(r, tKey), dd = g(r, 'sumDistance'); if (tt == null || dd == null || tt - lastT < 3) return; lastT = tt; t.push(Math.round(tt)); d.push(Math.round(dd)); hr.push(Math.round(g(r, 'directHeartRate') || 0)); });
  return t.length >= 30 ? { t, d, hr } : null;
}
// Hill reps from the elevation trace: each climb of 5 m or more in the main part of the session (warm-up and cool-down
// trimmed off by time), with how long it took, how much it climbed and the heart rate it reached.
// win: [from, to] seconds of the work block (from the watch's laps when known); otherwise skip ~4 min of warm-up
// and the last 2 minutes
export function repsFromDetails(j, win = null, all = false) {
  const desc = j?.metricDescriptors; const rows = j?.activityDetailMetrics;
  if (!Array.isArray(desc) || !Array.isArray(rows) || rows.length < 60) return null;
  const ix = Object.fromEntries(desc.map((m) => [m.key, m.metricsIndex]));
  const g = (r, k) => (ix[k] == null ? null : r.metrics[ix[k]]);
  const tKey = ix.sumElapsedDuration != null ? 'sumElapsedDuration' : ix.sumDuration != null ? 'sumDuration' : 'sumMovingDuration';
  if (ix.directElevation == null || ix[tKey] == null) return null;
  const pts = rows.map((r) => ({ t: g(r, tKey), el: g(r, 'directElevation'), d: g(r, 'sumDistance'), hr: g(r, 'directHeartRate') })).filter((x) => x.t != null && x.el != null);
  if (pts.length < 60) return null;
  // light smoothing so GPS/barometer jitter doesn't make fake climbs
  const sm = pts.map((x, i) => { const w = pts.slice(Math.max(0, i - 2), i + 3); return { ...x, el: w.reduce((a, b) => a + b.el, 0) / w.length }; });
  const H = 3, climbs = []; let lo = 0, hi = 0, up = false;
  for (let i = 1; i < sm.length; i++) {
    // lo moves to the latest low point (<=), so a climb starts where the flat warm-up ends, not at the start of the run
    if (!up) { if (sm[i].el <= sm[lo].el) lo = i; else if (sm[i].el >= sm[lo].el + H) { up = true; hi = i; } }
    else if (sm[i].el > sm[hi].el) hi = i;
    else if (sm[i].el <= sm[hi].el - H) { climbs.push([lo, hi]); up = false; lo = i; }
  }
  if (up) climbs.push([lo, hi]);
  const end = sm[sm.length - 1].t;
  let reps = climbs.map(([a, b]) => {
    const seg = sm.slice(a, b + 1); const hrs = seg.map((x) => x.hr).filter(Boolean);
    // time spent moving: gaps over 15 s between samples are a paused watch, not climbing
    let mv = 0; for (let k = a + 1; k <= b; k++) { const dt = sm[k].t - sm[k - 1].t; if (dt <= 15) mv += dt; }
    return { t: Math.round(sm[a].t), sec: Math.round(mv), paused: Math.round(sm[b].t - sm[a].t - mv), gain: Math.round(sm[b].el - sm[a].el), m: sm[b].d != null && sm[a].d != null ? Math.round(sm[b].d - sm[a].d) : null, hrMax: hrs.length ? Math.max(...hrs) : null, hrStart: sm[a].hr || null };
  });
  if (all) return { climbs: reps, win, end: Math.round(end) };
  // A climb belongs to the reps block if its middle is inside it: a first rep started a little before the warm-up
  // step ended (or a last one finished after the block) still counts
  reps = reps.filter((r) => { const mid = r.t + r.sec / 2; return r.gain >= 5 && r.sec >= 10 && r.sec <= 720 && (win ? mid >= win[0] && mid <= win[1] + 60 : mid >= 4 * 60 && mid <= end - 60); });
  if (reps.length < 3) return reps.length ? reps : null;
  // Keep the climbs that look like the session's hill (similar height), dropping stray bumps
  const med = [...reps].sort((x, y) => x.gain - y.gain)[Math.floor(reps.length / 2)].gain;
  reps = reps.filter((r) => r.gain >= med * 0.6 && r.gain <= med * 1.6);
  return reps;
}
export function splitsFromDetails(j) {
  const desc = j?.metricDescriptors; const rows = j?.activityDetailMetrics;
  if (!Array.isArray(desc) || !Array.isArray(rows) || rows.length < 20) return null;
  const ix = Object.fromEntries(desc.map((m) => [m.key, m.metricsIndex]));
  const g = (r, k) => (ix[k] == null ? null : r.metrics[ix[k]]);
  const tKey = ix.sumMovingDuration != null ? 'sumMovingDuration' : ix.sumDuration != null ? 'sumDuration' : 'sumElapsedDuration';
  if (ix.sumDistance == null || ix[tKey] == null) return null;
  const out = []; let cur = null, lastEl = null, lastD = 0, lastT = 0;
  const open = (d, t) => ({ d0: d, t0: t, hr: [], cad: [], gas: [], gain: 0, loss: 0 });
  rows.forEach((r) => {
    const d = g(r, 'sumDistance'), t = g(r, tKey); if (d == null || t == null) return;
    if (!cur) cur = open(d, t);
    const hr = g(r, 'directHeartRate'); if (hr) cur.hr.push(hr);
    let cad = g(r, 'directDoubleCadence') ?? g(r, 'directRunCadence'); if (cad && cad < 120) cad *= 2; if (cad) cur.cad.push(cad);
    const gas = g(r, 'directGradeAdjustedSpeed'); if (gas > 0.5) cur.gas.push(gas);
    const el = g(r, 'directElevation');
    if (el != null) { if (lastEl != null) { const de = el - lastEl; if (Math.abs(de) >= 0.4) { if (de > 0) cur.gain += de; else cur.loss -= de; lastEl = el; } } else lastEl = el; }
    lastD = d; lastT = t;
    if (d - cur.d0 >= 1000) { out.push(close(cur, d, t)); cur = open(d, t); }
  });
  if (cur && lastD - cur.d0 >= 300) out.push(close(cur, lastD, lastT));
  return out;
  function close(c, d, t) {
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    const gas = avg(c.gas);
    return { d: Math.round(d - c.d0) / 1000, sec: Math.round(t - c.t0), hr: c.hr.length ? Math.round(avg(c.hr)) : null, cad: c.cad.length ? Math.round(avg(c.cad)) : null, gain: Math.round(c.gain), loss: Math.round(c.loss), gap: gas ? Math.round(1000 / gas) : null };
  }
}
export function normStravaActivity(a) {
  const typeStr = a.sport_type || a.type;
  return {
    id: 's' + a.id, src: 'strava', date: String(a.start_date_local).slice(0, 10), name: a.name,
    type: classify(typeStr === 'WeightTraining' ? 'strength' : typeStr), km: round1((a.distance || 0) / 1000),
    sec: a.moving_time || a.elapsed_time || 0, hr: a.average_heartrate ? Math.round(a.average_heartrate) : null, cad: a.average_cadence ? Math.round(a.average_cadence * 2) : null,
  };
}

// ---------- Garmin ----------
function jwtExp(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4))).exp * 1000;
  } catch { return Date.now() + 20 * 3600 * 1000; }
}
async function garminToken(force = false) {
  const key = store.get('garminKey');
  if (!key) throw new Error('Add your Garmin Personal API key in Settings first.');
  const cached = store.get('garminToken');
  if (!force && cached && cached.key === key.slice(-6) && cached.exp - Date.now() > 3600 * 1000) return cached.token;
  const res = await fetch(GARMIN_BASE + GARMIN_TOKEN_PATH, { method: 'POST', headers: { Accept: '*/*', Authorization: `ApiKey ${key}` } });
  const text = (await res.text()).trim();
  if (!res.ok) throw new Error(`Garmin token request failed (${res.status}). Check the API key hasn't expired. ${text.slice(0, 160)}`);
  let token = text;
  if (text.startsWith('{')) { try { const j = JSON.parse(text); token = j.access_token || j.token || text; } catch {} }
  store.set('garminToken', { token, exp: jwtExp(token), key: key.slice(-6) });
  return token;
}
// Binary download (the original activity file)
async function ggetBin(path) {
  let token = await garminToken();
  let res = await fetch(GARMIN_BASE + path, { headers: { Accept: '*/*', Authorization: `Bearer ${token}` } });
  if (res.status === 401) { token = await garminToken(true); res = await fetch(GARMIN_BASE + path, { headers: { Accept: '*/*', Authorization: `Bearer ${token}` } }); }
  if (!res.ok) throw new Error(`Garmin ${path} → ${res.status}`);
  return await res.arrayBuffer();
}
export async function gget(path, params, raw = false) {
  const url = new URL(GARMIN_BASE + path);
  if (params) Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  let token = await garminToken();
  const accept = raw ? '*/*' : 'application/json';
  let res = await fetch(url.toString(), { headers: { Accept: accept, Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    token = await garminToken(true);
    res = await fetch(url.toString(), { headers: { Accept: accept, Authorization: `Bearer ${token}` } });
  }
  if (res.status === 204) return null;
  const text = await res.text();
  if (!res.ok) throw new Error(`Garmin ${path} → ${res.status}: ${text.slice(0, 160)}`);
  if (raw) return text;
  return text ? JSON.parse(text) : null;
}
// Raw response, for probing which Garmin routes answer (status only)
export async function gprobe(path, params) { try { const t = await gget(path, params, true); return `OK (${(t || '').length} bytes)`; } catch (e) { return (String(e.message).match(/→ (\d+)/) || [])[1] || String(e.message).slice(0, 40); } }

// Resting heart rate: try each Garmin route that carries it until one answers. Returns [{date, v}] newest last.
export const RHR_ROUTES = (dn, d, from) => [
  ['wellness metric', dn && `/userstats-service/wellness/daily/${encodeURIComponent(dn)}`, { fromDate: from, untilDate: d, metricId: 60 }, 'range'],
  ['daily heart rate', dn && `/wellness-service/wellness/dailyHeartRate/${encodeURIComponent(dn)}`, { date: d }, 'day'],
  ['daily heart rate (no name)', '/wellness-service/wellness/dailyHeartRate', { date: d }, 'day'],
  ['daily summary', dn && `/usersummary-service/usersummary/daily/${encodeURIComponent(dn)}`, { calendarDate: d }, 'day'],
  ['daily summary (no name)', '/usersummary-service/usersummary/daily', { calendarDate: d }, 'day'],
  ['sleep data', dn && `/wellness-service/wellness/dailySleepData/${encodeURIComponent(dn)}`, { date: d }, 'day'],
].filter((r) => r[1]);
const rhrOf = (j) => j?.restingHeartRate ?? j?.restingHeartRateValue ?? j?.dailySleepDTO?.restingHeartRate ?? null;
export async function fetchRhr(end, dn) {
  const tried = [];
  for (const [name, path, q, kind] of RHR_ROUTES(dn, end, addDays(end, -34))) {
    try {
      if (kind === 'range') {
        const w = await gget(path, q); const arr = w?.allMetrics?.metricsMap?.WELLNESS_RESTING_HEART_RATE || [];
        const list = arr.map((x) => ({ date: x.calendarDate, v: Math.round(x.value) })).filter((x) => x.date && x.v);
        if (list.length) return { list, src: name, tried }; tried.push(`${name}: empty`); continue;
      }
      const first = rhrOf(await gget(path, q)); if (!first) { tried.push(`${name}: no value`); continue; }
      const list = [{ date: end, v: first }];
      for (let k = 1; k < 14; k++) { const d = addDays(end, -k); try { const v = rhrOf(await gget(path, { ...q, [Object.keys(q)[0]]: d })); if (v) list.unshift({ date: d, v }); } catch { break; } }
      return { list, src: name, tried };
    } catch (e) { tried.push(`${name}: ${(String(e.message).match(/→ (\d+)/) || [])[1] || 'failed'}`); }
  }
  return { list: [], src: null, tried };
}
export async function syncGarmin(log = () => {}) {
  const end = today();
  const start = addDays(end, -270); // 9 months: enough history to find recent races
  const raw = [];
  for (let page = 0; page < 10; page++) {
    const json = await gget('/activitylist-service/activities/search/activities', { start: page * 100, limit: 100, startDate: start, endDate: end });
    const arr = firstArray(json);
    raw.push(...arr);
    log(`Garmin: ${raw.length} activities…`);
    if (arr.length < 100) break;
  }
  const debug = { sampleActivity: raw[0] ?? null };
  const activities = raw.map(normGarminActivity).filter((a) => a.date);

  // Recovery signals: optional, never fatal
  const recovery = {};
  try {
    const hrv = await gget(`/hrv-service/hrv/daily/${addDays(end, -13)}/${end}`);
    debug.hrv = hrv;
    // baseline: Garmin's personal 'balanced' range for your HRV (from about 3 weeks of nights)
    const list = firstArray(hrv).map((h) => ({ date: h.calendarDate, lastNight: h.lastNightAvg ?? h.lastNight ?? null, weekly: h.weeklyAvg ?? null, status: h.status ?? null, base: h.baseline?.balancedLow != null ? [h.baseline.balancedLow, h.baseline.balancedUpper] : null })).filter((h) => h.date);
    list.sort((a, b) => a.date.localeCompare(b.date));
    recovery.hrv = list;
  } catch (e) { log('HRV unavailable: ' + e.message); }
  try {
    const sleep = await gget('/sleep-service/sleep/dailySleepSummariesByDate', { startDate: addDays(end, -13), endDate: end });
    debug.sleep = Array.isArray(sleep) ? sleep.slice(-1) : sleep;
    recovery.sleep = firstArray(sleep).map((s) => {
      const d = s.dailySleepDTO ?? s;
      const score = d.sleepScores?.overall?.value ?? d.overallSleepScore?.value ?? d.sleepScore ?? null;
      const secs = d.sleepTimeSeconds ?? d.durationInSeconds ?? null;
      return { date: d.calendarDate, score, hours: secs ? round1(secs / 3600) : null, rhr: s.restingHeartRate ?? d.restingHeartRate ?? null };
    }).filter((s) => s.date);
  } catch (e) { log('Sleep unavailable: ' + e.message); }
  try {
    // Resting heart rate, last 35 days (for 7-day vs 30-day)
    const rh = await gget(`/usersummary-service/stats/heartRate/daily/${addDays(end, -34)}/${end}`);
    debug.rhr = Array.isArray(rh) ? rh.slice(-1) : rh;
    recovery.rhr = firstArray(rh).map((x) => ({ date: x.calendarDate, v: x.values?.restingHR ?? x.restingHeartRate ?? null })).filter((x) => x.date && x.v);
  } catch (e) { log('Resting HR unavailable: ' + e.message); }
  // Fallbacks: the stats route doesn't answer for every account. The display name comes from the activity list
  // (ownerDisplayName), since the profile route doesn't answer for some accounts either.
  if (!(recovery.rhr || []).length) {
    const dn = raw.find((a) => a?.ownerDisplayName)?.ownerDisplayName || await (async () => { try { const p = await gget('/userprofile-service/socialProfile'); return p?.displayName || null; } catch { return null; } })();
    const r = await fetchRhr(end, dn); recovery.rhr = r.list; debug.rhrSrc = r.src; debug.rhrTried = r.tried;
  }

  try {
    // Shoes: Garmin gear with distance logged (needs the profile id first)
    const prof = await gget('/userprofile-service/socialProfile');
    const pk = prof?.profileId ?? prof?.userProfilePK ?? prof?.id;
    if (pk) {
      const gear = firstArray(await gget('/gear-service/gear/filterGear', { userProfilePk: pk }));
      debug.gear = gear.slice(0, 1);
      const shoes = gear.filter((g) => /shoe/i.test(g.gearTypeName || '') || !g.gearTypeName);
      recovery.gear = [];
      for (const g of shoes.slice(0, 8)) {
        let km = null;
        try { const st = await gget(`/gear-service/gear/stats/${g.uuid}`); km = st?.totalDistance != null ? Math.round(st.totalDistance / 1000) : null; } catch (e) { /* stats optional */ }
        recovery.gear.push({ id: g.uuid, name: g.displayName || g.customMakeModel || [g.gearMakeName, g.gearModelName].filter(Boolean).join(' ') || 'Shoes', km, maxKm: g.maximumMeters ? Math.round(g.maximumMeters / 1000) : null, active: (g.gearStatusName || 'active') === 'active', since: g.dateBegin ? String(g.dateBegin).slice(0, 10) : null });
      }
    }
  } catch (e) { log('Shoes unavailable: ' + e.message); }
  try {
    const vo2 = await gget(`/metrics-service/metrics/maxmet/daily/${addDays(end, -60)}/${end}`, { sport: 'RUNNING' });
    debug.vo2 = Array.isArray(vo2) ? vo2.slice(-1) : vo2;
    const vals = firstArray(vo2).map((v) => v.generic?.vo2MaxPreciseValue ?? v.generic?.vo2MaxValue ?? v.vo2MaxPreciseValue ?? v.vo2MaxValue).filter(Boolean);
    if (vals.length) recovery.vo2max = round1(vals[vals.length - 1]);
    recovery.vo2hist = firstArray(vo2).map((v) => ({ date: v.generic?.calendarDate ?? v.calendarDate ?? v.date, v: v.generic?.vo2MaxPreciseValue ?? v.generic?.vo2MaxValue ?? v.vo2MaxPreciseValue ?? v.vo2MaxValue })).filter((x) => x.date && x.v).map((x) => ({ date: String(x.date).slice(0, 10), v: round1(x.v) }));
  } catch (e) { log('VO2 max unavailable: ' + e.message); }

  // Max heart rate as Garmin uses it (its heart-rate zones; auto-detected by the watch if that's switched on)
  try {
    const z = await gget('/biometric-service/heartRateZones');
    const arr = Array.isArray(z) ? z : z ? [z] : []; debug.hrz = arr.slice(0, 3);
    const pick = arr.find((x) => /run/i.test(x.sport || '')) || arr.find((x) => /default/i.test(x.sport || '')) || arr[0];
    const mx = +(pick?.maxHeartRateUsed || pick?.maxHeartRate || 0);
    if (mx >= 140 && mx <= 230) recovery.maxHr = mx;
    const fl = [1, 2, 3, 4, 5].map((i) => +(pick?.[`zone${i}Floor`] || 0)); if (fl.every((x) => x > 40)) recovery.hrZones = fl;
  } catch (e) { log('Max HR unavailable: ' + e.message); }

  // Training status (what Garmin shows after a run): status phrase plus acute/chronic load
  try {
    const ts = await gget(`/metrics-service/metrics/trainingstatus/aggregated/${end}`);
    debug.ts = ts;
    const latest = ts?.mostRecentTrainingStatus?.latestTrainingStatusData;
    const devs = latest ? Object.values(latest) : [];
    const dev = devs.find((d) => d.primaryTrainingDevice) || devs[0];
    if (dev) {
      const atl = dev.acuteTrainingLoadDTO || {};
      recovery.trainStatus = { date: String(dev.calendarDate || end).slice(0, 10), phrase: String(dev.trainingStatusFeedbackPhrase || ''), acute: atl.dailyTrainingLoadAcute ?? null, chronic: atl.dailyTrainingLoadChronic ?? null, acwr: atl.dailyAcuteChronicWorkloadRatio ?? null };
      const bal = ts?.mostRecentTrainingLoadBalance?.metricsTrainingLoadBalanceDTOMap; const b = bal && Object.values(bal)[0];
      if (b?.trainingBalanceFeedbackPhrase) recovery.trainStatus.balance = String(b.trainingBalanceFeedbackPhrase);
    }
  } catch (e) { log('Training status unavailable: ' + e.message); }

  store.set('garminDebug', debug);
  return { activities, recovery };
}

// ---------- Strava (optional) ----------
export const STRAVA_REDIRECT = 'http://localhost/exchange_token';
export function stravaAuthUrl(clientId) {
  const u = new URL('https://www.strava.com/oauth/authorize');
  u.search = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: STRAVA_REDIRECT, approval_prompt: 'auto', scope: 'activity:read_all' }).toString();
  return u.toString();
}
async function stravaTokenRequest(params) {
  const u = new URL('https://www.strava.com/oauth/token');
  u.search = new URLSearchParams(params).toString();
  const res = await fetch(u.toString(), { method: 'POST', headers: { Accept: 'application/json' } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Strava auth failed (${res.status}): ${j.message || JSON.stringify(j).slice(0, 160)}`);
  store.set('stravaToken', { access: j.access_token, refresh: j.refresh_token, exp: j.expires_at * 1000 });
  return j.access_token;
}
export async function stravaExchange(pasted) {
  const cfg = store.get('strava') || {};
  const m = String(pasted).match(/[?&]code=([^&\s]+)/);
  const code = m ? m[1] : String(pasted).trim();
  return stravaTokenRequest({ client_id: cfg.clientId, client_secret: cfg.clientSecret, code, grant_type: 'authorization_code' });
}
async function stravaAccess() {
  const t = store.get('stravaToken');
  const cfg = store.get('strava') || {};
  if (!t) throw new Error('Connect Strava in Settings first.');
  if (t.exp - Date.now() > 5 * 60 * 1000) return t.access;
  return stravaTokenRequest({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: t.refresh, grant_type: 'refresh_token' });
}
export async function syncStrava(log = () => {}) {
  const token = await stravaAccess();
  const after = Math.floor(Date.now() / 1000) - 120 * 86400;
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100&page=${page}`, { headers: { Authorization: `Bearer ${token}` } });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Strava ${res.status}: ${j?.message || ''} ${res.status === 403 ? '(Strava may now require a subscription for API access)' : ''}`);
    all.push(...j);
    log(`Strava: ${all.length} activities…`);
    if (j.length < 100) break;
  }
  return { activities: all.map(normStravaActivity) };
}

// ---------- CSV import (Garmin Connect or Strava export) ----------
function splitCsvLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}
function toYmd(s) {
  s = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return isNaN(d) ? null : ymd(d);
}
export function parseCsv(text) {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (lines.length < 2) return [];
  const head = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.some((n) => h === n));
  const iType = col('activity type', 'type', 'sport');
  const iDate = col('date', 'activity date', 'start time');
  const iDist = col('distance', 'distance (km)');
  const iTime = col('time', 'moving time', 'elapsed time', 'duration');
  const iHr = col('avg hr', 'average heart rate', 'avg heart rate');
  const iName = col('title', 'activity name', 'name');
  const iCad = col('avg run cadence', 'average cadence');
  if (iDate < 0 || iDist < 0) throw new Error('CSV needs at least Date and Distance columns.');
  return lines.slice(1).map((l, k) => {
    const c = splitCsvLine(l);
    const date = toYmd(c[iDate]);
    let km = parseFloat(String(c[iDist]).replace(/,/g, ''));
    if (km > 300) km = km / 1000; // metres
    const t = iTime >= 0 ? c[iTime] : null;
    const sec = t && t.includes(':') ? parseHms(t) : parseFloat(t) || 0;
    return { id: `c${date}-${k}`, src: 'csv', date, name: iName >= 0 ? c[iName] : '', type: classify(iType >= 0 ? c[iType] : 'run'), km: round1(km || 0), sec: Math.round(sec), hr: iHr >= 0 ? parseInt(c[iHr]) || null : null, cad: iCad >= 0 ? parseInt(c[iCad]) || null : null };
  }).filter((a) => a.date);
}

// ---------- Merge & derived fitness ----------
export function mergeActivities(existing, incoming) {
  const map = new Map(existing.map((a) => [a.id, a]));
  incoming.forEach((a) => map.set(a.id, a));
  // De-dupe the same run arriving from two sources (same day, ~same distance)
  const list = [...map.values()].sort((a, b) => (b.date + b.src).localeCompare(a.date + a.src));
  const seen = new Set(); const out = [];
  const pri = { garmin: 0, strava: 1, csv: 2 };
  list.sort((a, b) => b.date.localeCompare(a.date) || pri[a.src] - pri[b.src]);
  for (const a of list) {
    const k = `${a.date}|${a.type}|${Math.round(a.km)}`;
    if (a.km > 0 && seen.has(k)) continue;
    seen.add(k); out.push(a);
  }
  return out;
}
export function fitnessFrom(activities, asOf = today()) {
  const runs = activities.filter((a) => a.type === 'run');
  const thisMon = mondayOf(asOf);
  const weeks = [];
  for (let i = 1; i <= 8; i++) {
    const mon = addDays(thisMon, -7 * i);
    const sun = addDays(mon, 6);
    weeks.push({ mon, km: round1(runs.filter((r) => r.date >= mon && r.date <= sun).reduce((s, r) => s + r.km, 0)) });
  }
  const last4 = weeks.slice(0, 4);
  const weeklyKm = round1(last4.reduce((s, w) => s + w.km, 0) / 4);
  const since = addDays(asOf, -42);
  const longestKm = round1(Math.max(0, ...runs.filter((r) => r.date >= since).map((r) => r.km)));
  const runsPerWeek = round1(runs.filter((r) => r.date >= addDays(thisMon, -28) && r.date < thisMon).length / 4);
  return { weeklyKm, longestKm, runsPerWeek, weeks: weeks.reverse() };
}
export function kmOnDate(activities, date) {
  return round1(activities.filter((a) => a.type === 'run' && a.date === date).reduce((s, a) => s + a.km, 0));
}
export function strengthOnDate(activities, date) {
  return activities.some((a) => a.type === 'strength' && a.date === date);
}

// Readiness from HRV + sleep: green / amber / red
export function readiness(recovery) {
  if (!recovery) return null;
  const reasons = []; let level = 'green';
  const h = recovery.hrv?.[recovery.hrv.length - 1];
  if (h) {
    const st = String(h.status || '').toUpperCase();
    if (st === 'LOW' || st === 'POOR') { level = 'red'; reasons.push(`HRV status ${st.toLowerCase()}`); }
    else if (st === 'UNBALANCED') { level = 'amber'; reasons.push('HRV unbalanced'); }
    if (h.lastNight && h.weekly && h.lastNight < h.weekly * 0.88) { level = level === 'red' ? 'red' : 'amber'; reasons.push(`HRV last night ${h.lastNight} vs 7-day ${h.weekly}`); }
  }
  const s = recovery.sleep?.[recovery.sleep.length - 1];
  if (s?.score != null && s.score < 60) { level = level === 'red' ? 'red' : 'amber'; reasons.push(`Sleep score ${s.score}`); }
  if (!h && !s) return null;
  return { level, reasons, hrv: h, sleep: s };
}
