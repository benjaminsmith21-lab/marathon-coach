// Push planned runs to Intervals.icu, which syncs them to Garmin Connect -> watch.
// API: Basic auth, username "API_KEY", athlete id 0 = the key's owner.
import { store, today, addDays, fmtPace, round1 } from './util.js';

const BASE = 'https://intervals.icu/api/v1/athlete/0';
const UA = 'Mozilla/5.0 (Linux; Android) MarathonCoach/1.0';

function auth() {
  const key = store.get('intervalsKey');
  if (!key) throw new Error('Add your Intervals.icu API key in Settings first.');
  return { Authorization: 'Basic ' + btoa('API_KEY:' + key), 'User-Agent': UA, Accept: 'application/json' };
}

// "4:51-4:57/km Pace" (fast-slow)
const pr = (range) => `${fmtPace(range[0])}-${fmtPace(range[1])}/km Pace`;
const p1 = (sec) => `${fmtPace(sec)}/km Pace`;
const km = (n) => `${round1(n)}km`;

function jogStep(txt, p) {
  // "2 min jog", "90 s jog", "2:30 jog", "3 min jog"
  let m;
  if ((m = txt.match(/(\d+):(\d\d)\s*jog/))) return `- Jog ${+m[1] * 60 + +m[2]}s ${pr(p.recovery)}`;
  if ((m = txt.match(/(\d+)\s*min\s*jog/))) return `- Jog ${m[1]}m ${pr(p.recovery)}`;
  if ((m = txt.match(/(\d+)\s*s\s*jog/))) return `- Jog ${m[1]}s ${pr(p.recovery)}`;
  return `- Jog 2m ${pr(p.recovery)}`;
}

// Heart-rate band as % of max HR (Intervals.icu can't take absolute bpm): cap at the top, ~10% below it at the bottom
// Cap only: the floor sits around 100 bpm so the watch never nags 'heart rate too low' (which pushes you to run faster)
const hrBand = (cap, max) => { const hi = Math.floor((cap / max) * 100); const lo = Math.max(40, Math.floor((100 / max) * 100)); return `${lo}-${hi}% HR`; };
const OPEN_WU = 'Warmup\n- Easy, no target 10m\n\n';
const OPEN_CD = '\n\nCooldown\n- Easy, no target 5m';
// Long easy runs over ~90 min become time steps so the watch beeps at every gel: each new step = gel + water
// Fuel steps are laid out in km (converted from minutes at the planned pace), so the steps add up to the
// planned distance exactly. The watch then ends the workout at the right distance, not at a guessed time.
// target can be a string or a function of the step's start km (used to hold the first half lower)
function fuelSteps(totalSec, target, fp, totalKm) {
  if (!fp || !totalKm) return null;
  const T = typeof target === 'function' ? target : () => target;
  const spk = totalSec / totalKm; const toKm = (min) => Math.max(0.5, Math.round((min * 60 / spk) * 10) / 10);
  const steps = []; let at = 0; const push = (label, k) => { steps.push(`- ${label} ${km(k)} ${T(at)}`); at = Math.round((at + k) * 10) / 10; };
  if (fp.diy) {
    const drinkEnd = (fp.first + fp.drinkMin) * 60; if (!fp.gels || drinkEnd > totalSec - 15 * 60) return null;
    const a = toKm(drinkEnd / 60), g = toKm(fp.every); if (totalKm - a - fp.gels * g < 0.5) return null;
    push('Drink + water', a); for (let n = 0; n < fp.gels; n++) push('Gel + water', g);
  } else {
    if (fp.gels < 1) return null;
    const a = toKm(fp.first), g = toKm(fp.every || fp.first); if (totalKm - a - (fp.gels - 1) * g < 0.5) return null;
    push('Settle in', a); for (let n = 1; n < fp.gels; n++) push('Gel + water', g);
  }
  const rest = Math.round((totalKm - at) * 10) / 10; push(fp.diy ? 'Finish' : 'Gel, then finish', rest);
  return steps.join('\n');
}
// Convert a plan day into Intervals.icu workout text. Returns null for non-runs.
// hr: { easy, long, max, mode: 'hr' | 'pace' }. In HR mode easy and long runs target heart rate instead of pace.
export function workoutText(d, p, hr = null) {
  if (!d || !d.km || d.kind === 'rest') return null;
  const useHr = hr && hr.mode !== 'pace' && hr.max;
  const det = d.detail || '';
  const wu = `Warmup\n- ${km(2)} ${pr(p.easy)}\n`;
  const cd = `\n\nCooldown\n- ${km(2)} ${pr(p.easy)}`;
  let m;

  if (d.kind === 'race') {
    if (/^B RACE/.test(d.title)) return `- ${km(d.km)} Z3 HR`;
    return `- ${km(d.km)} ${p1(p.mp)}`;
  }
  if (d.title === 'Trail long run') return `- ${km(d.km)} Z2 HR`;
  if (d.kind === 'long') {
    // Base phase: hold the first half a few beats lower than the cap, so the second half doesn't fade
    const half = d.km / 2; const lowFirst = useHr && hr.firstHalf;
    const tgt = useHr ? hrBand(hr.long, hr.max) : pr(p.long);
    if ((m = det.match(/finish with (\d+) km/))) {
      const mp = +m[1];
      return `- ${km(d.km - mp)} ${tgt}\n- Race pace ${km(mp)} ${p1(p.mp)}`;
    }
    const spk = (p.long[0] + p.long[1]) / 2; const est = d.km * spk;
    if (!useHr) return `- ${km(d.km)} ${tgt}`;
    // Warm-up 10 min and cool-down 5 min with no target; the capped main part fills the rest of the distance
    const mainKm = Math.round((d.km - 15 * 60 / spk) * 10) / 10; const mh = Math.round(mainKm / 2 * 10) / 10;
    const tgtMain = (k) => (lowFirst && k < mainKm / 2 ? hrBand(hr.long - 3, hr.max) : tgt);
    const fp = hr.fuelFor?.(d); const fpMain = fp && { ...fp, first: Math.max(5, (fp.first || 0) - 10) };
    const main = (est >= 90 * 60 && fuelSteps(mainKm * spk, tgtMain, fpMain, mainKm)) || (lowFirst ? `- First half ${km(mh)} ${tgtMain(0)}\n- Second half ${km(Math.round((mainKm - mh) * 10) / 10)} ${tgt}` : `- ${km(mainKm)} ${tgt}`);
    return `${OPEN_WU}${main}${OPEN_CD}`;
  }
  if (/strides/i.test(d.title) || /strides/i.test(det)) {
    return `- ${km(Math.max(1, d.km - 0.6))} ${pr(p.easy)}\n\nStrides 6x\n- Stride 20s ${pr(p.interval)}\n- Walk/jog 40s ${pr(p.recovery)}`;
  }
  if (/hill repeats/i.test(d.title)) {
    // Match the plan exactly: the watch total is the planned session length, not the club's full hour
    const total = d.min || Math.round(d.km * ((p.easy[0] + p.easy[1]) / 2) / 60);
    // No heart-rate target on the climbs: heart rate lags too far behind on short hills to steer by. Effort only.
    return `${OPEN_WU}- Hill repeats: hard up, walk down ${Math.max(10, total - 15)}m\n\nCooldown\n- Easy, then stop 5m`;
  }
  if (/\+ marathon pace/.test(d.title) && (m = det.match(/(\d+) km @ marathon pace/))) {
    const mp = +m[1]; return `- ${km(2)} ${pr(p.easy)}\n- Marathon pace ${km(mp)} ${p1(p.mp)}\n- ${km(Math.max(0.5, d.km - 2 - mp))} ${pr(p.easy)}`;
  }
  if (d.title === 'Hills') {
    const reps = (det.match(/(\d+)×60 s/) || [])[1] || 6;
    return `${OPEN_WU}Hills ${reps}x\n- Hard uphill 60s\n- Jog down 90s${OPEN_CD}`;
  }
  if (d.title === 'Race-week tune-up') {
    return `- ${km(3)} ${pr(p.easy)}\n\n4x\n- Marathon pace 1m ${p1(p.mp)}\n- Easy 1m ${pr(p.easy)}\n\n- ${km(1)} ${pr(p.easy)}`;
  }
  // Rep sessions: "N×X km @ ...", "N×800 m @ ..."
  if ((m = det.match(/(\d+)×([\d.]+)\s*(km|m)\s*@\s*(threshold|interval pace|marathon pace)/))) {
    const reps = m[1];
    const dist = m[3] === 'm' ? +m[2] / 1000 : +m[2];
    const target = m[4].startsWith('threshold') ? pr(p.tempo) : m[4].startsWith('interval') ? pr(p.interval) : p1(p.mp);
    return `${wu}\nMain set ${reps}x\n- ${km(dist)} ${target}\n${jogStep(det, p)}\n${cd}`;
  }
  if ((m = det.match(/(\d+)\s*min continuous @ threshold/))) return `${wu}\n- ${m[1]}m ${pr(p.tempo)}${cd}`;
  if ((m = det.match(/([\d.]+)\s*km continuous @ threshold/))) return `${wu}\n- ${km(+m[1])} ${pr(p.tempo)}${cd}`;
  if ((m = det.match(/([\d.]+)\s*km @ marathon pace/))) return `${wu}\n- Marathon pace ${km(+m[1])} ${p1(p.mp)}${cd}`;
  if (d.hillSprints) {
    // Same shape as an easy run: open warm-up, capped easy running, then the sprints (no target) and an open cool-down
    if (!useHr) return `- ${km(Math.max(1, d.km - 0.8))} ${pr(p.easy)}\n\nHill sprints 7x\n- Sprint uphill 10s\n- Walk back down 90s`;
    const spk = (p.easy[0] + p.easy[1]) / 2; const main = Math.round((d.km - 0.8 - 10 * 60 / spk) * 10) / 10;
    const body = main >= 2 ? `${OPEN_WU}- ${km(main)} ${hrBand(hr.easy, hr.max)}` : `- ${km(Math.max(1, d.km - 0.8))} ${hrBand(hr.easy, hr.max)}`;
    return `${body}\n\nHill sprints 7x\n- Sprint uphill 10s\n- Walk back down 90s${OPEN_CD}`;
  }
  // Easy / recovery / shake-out / anything else
  const rng = /recovery|shake/i.test(d.title) ? p.recovery : p.easy;
  if (useHr) {
    const band = hrBand(/recovery|shake/i.test(d.title) ? hr.easy - 5 : hr.easy, hr.max);
    const spk = (p.easy[0] + p.easy[1]) / 2; const main = Math.round((d.km - 15 * 60 / spk) * 10) / 10;
    // 10 min warm-up with no target (heart rate takes a while to settle), capped main run, 5 min cool-down
    return main >= 2 ? `${OPEN_WU}- ${km(main)} ${band}${OPEN_CD}` : `- ${km(d.km)} ${band}`;
  }
  return `- ${km(d.km)} ${pr(rng)}`;
}

// Push the next `days` days. Upserts by external_id; deletes events for days that are no longer runs.
export async function pushToIntervals(dayFor, paces, days = 14, log = () => {}, hr = null) {
  const headers = auth();
  // Heart-rate steps are sent as % of max HR, and Intervals turns them into bpm with its own max HR setting.
  // Work the % out against that number, so the watch shows the right bpm whatever Intervals has saved.
  if (hr && hr.mode === 'hr') {
    try { const r = await fetch(BASE, { headers }); if (r.ok) { const a = await r.json(); const ss = (a.sportSettings || []).find((x) => (x.types || []).includes('Run')); const im = +(ss?.max_hr || 0); if (im >= 140 && im <= 230) { hr = { ...hr, max: im }; store.set('intervalsMaxHr', im); } } } catch { /* keep the app's max */ }
  }
  const pushed = store.get('intervalsPushed', {}); // date -> event id
  const events = [];
  const toDelete = [];
  const t = today();
  for (let i = 0; i < days; i++) {
    const date = addDays(t, i);
    const d = dayFor(date);
    const text = workoutText(d, paces, hr);
    if (text) {
      events.push({
        category: 'WORKOUT', type: 'Run', start_date_local: `${date}T00:00:00`,
        name: d.title.replace(/^B RACE: /, 'RACE: '), description: text, external_id: `mc-${date}`,
      });
    } else if (pushed[date]) toDelete.push(date);
  }
  if (events.length) {
    log(`Sending ${events.length} runs…`);
    const res = await fetch(`${BASE}/events/bulk?upsert=true`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(events) });
    const txt = await res.text();
    if (!res.ok) throw new Error(`Intervals.icu ${res.status}: ${txt.slice(0, 200)}`);
    let out = []; try { out = JSON.parse(txt); } catch {}
    (Array.isArray(out) ? out : []).forEach((e) => { const dt = String(e.start_date_local || '').slice(0, 10); if (dt && e.id) pushed[dt] = e.id; });
  }
  for (const date of toDelete) {
    try { await fetch(`${BASE}/events/${pushed[date]}`, { method: 'DELETE', headers }); } catch {}
    delete pushed[date];
  }
  store.set('intervalsPushed', pushed);
  store.set('intervalsLastPush', { at: Date.now(), count: events.length, removed: toDelete.length });
  return { count: events.length, removed: toDelete.length };
}

// Threshold pace to enter in Intervals.icu (needed for pace targets to reach the watch)
export function thresholdPaceLabel(p) { return `${fmtPace((p.tempo[0] + p.tempo[1]) / 2)}/km`; }
