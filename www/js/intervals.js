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

// Recovery jogs carry no target: a pace alert during a jog only nags
function jogStep(txt) {
  // "2 min jog", "90 s jog", "2:30 jog", "3 min jog"
  let m;
  if ((m = txt.match(/(\d+):(\d\d)\s*jog/))) return `- Jog, no target ${+m[1] * 60 + +m[2]}s`;
  if ((m = txt.match(/(\d+)\s*min\s*jog/))) return `- Jog, no target ${m[1]}m`;
  if ((m = txt.match(/(\d+)\s*s\s*jog/))) return `- Jog, no target ${m[1]}s`;
  return '- Jog, no target 2m';
}

// Heart-rate band as % of max HR (Intervals.icu can't take absolute bpm): cap at the top, ~10% below it at the bottom
// Cap only: the floor sits around 100 bpm so the watch never nags 'heart rate too low' (which pushes you to run faster)
const hrBand = (cap, max) => { const hi = Math.floor((cap / max) * 100); const lo = Math.max(40, Math.floor((100 / max) * 100)); return `${lo}-${hi}% HR`; };
// ---------- How runs are laid out on the watch ----------
// Every step is a distance, so the workout ends exactly at the planned km (time steps made the total drift with pace).
// Warm-ups have no target: heart rate takes a few minutes to settle, and an early alert only pushes you faster.
// Easy and long runs are just warm-up + one capped step, no extra stages. Fuel timings live in the app's session brief
// (and the watch's own recurring time alert), not as workout steps.
const easyMid = (p) => (p.easy[0] + p.easy[1]) / 2;
const wuKm = (p) => Math.max(0.5, Math.round((300 / easyMid(p)) * 10) / 10); // about 5 minutes of easy running
const openWu = (k) => `Warmup\n- Easy, no target ${km(k)}\n\n`;
const hardWu = (k = 2) => `Warmup\n- Easy, no target ${km(k)}\n`;
const hardCd = (k = 2) => `\n\nCooldown\n- Easy, no target ${km(k)}`;

// Convert a plan day into Intervals.icu workout text. Returns null for non-runs.
// hr: { easy, long, max, mode: 'hr' | 'pace' }. In HR mode easy and long runs target heart rate instead of pace.
export function workoutText(d, p, hr = null) {
  if (!d || !d.km || d.kind === 'rest') return null;
  const useHr = hr && hr.mode !== 'pace' && hr.max;
  const det = d.detail || '';
  const w = wuKm(p);
  // Capped main step: warm-up first, the cap for the rest of the distance (short runs stay one step)
  const capped = (total, tgt) => (total - w >= 2 ? `${openWu(w)}- ${km(total - w)} ${tgt}` : `- ${km(total)} ${tgt}`);
  let m;

  if (d.kind === 'race') {
    if (/^B RACE/.test(d.title)) return `- ${km(d.km)} Z3 HR`;
    return `- ${km(d.km)} ${p1(p.mp)}`;
  }
  if (d.title === 'Trail long run') return capped(d.km, 'Z2 HR');
  if (d.kind === 'long') {
    const tgt = useHr ? hrBand(hr.long, hr.max) : pr(p.long);
    if ((m = det.match(/finish with (\d+) km/))) {
      const mp = +m[1];
      return `${openWu(w)}- ${km(d.km - mp - w)} ${tgt}\n- Race pace ${km(mp)} ${p1(p.mp)}`;
    }
    return capped(d.km, tgt);
  }
  const easyT = (rec) => (useHr ? hrBand(rec ? hr.easy - 5 : hr.easy, hr.max) : pr(rec ? p.recovery : p.easy));
  if (d.clubKm > 0) {
    // Club run with easy km added: warm-up, easy before, the club run as its own step, sprints (if any), easy after
    const T = easyT(false); const pre = d.pre || 0, post = d.post || 0;
    const wu = Math.min(w, pre || w); const before = Math.round((pre - wu) * 10) / 10;
    const club = Math.round((d.clubKm - (pre ? 0 : wu) - (d.hillSprints ? 0.8 : 0)) * 10) / 10;
    let t = `${openWu(wu)}${before >= 0.1 ? `- Easy before club ${km(before)} ${T}\n` : ''}- Club run ${km(club)} ${T}`;
    if (d.hillSprints) t += `\n\nHill sprints 7x\n- Sprint uphill 10s\n- Walk back down 90s`;
    else if (/strides/i.test(det)) { const n = +((det.match(/(\d+)\s*×\s*20 s strides/) || [])[1]) || 4; t += `\n\nStrides ${n}x\n- Stride, quick and relaxed 20s\n- Walk or jog back 40s`; }
    if (post) t += `${d.hillSprints ? '\n\n' : '\n'}- Easy after club ${km(post)} ${T}`;
    return t;
  }
  if (/strides/i.test(d.title) || /strides/i.test(det)) {
    // Easy running, then the strides at the very end (short and quick: no target)
    const n = +((det.match(/(\d+)\s*×\s*20 s strides/) || det.match(/\+\s*(\d+)\s*strides/) || [])[1]) || 6;
    const main = Math.max(1, Math.round((d.km - n * 0.12) * 10) / 10);
    return `${capped(main, easyT(/shake/i.test(d.title)))}\n\nStrides ${n}x\n- Stride, quick and relaxed 20s\n- Walk or jog back 40s`;
  }
  if (/hill repeats/i.test(d.title)) {
    // Club hill session: set by time to match the club. No target on the climbs: heart rate lags too far behind.
    const total = d.min || Math.round(d.km * easyMid(p) / 60);
    return `Warmup\n- Easy, no target 5m\n\n- Hill repeats: hard up, walk down ${Math.max(10, total - 10)}m\n\nCooldown\n- Easy, then stop 5m`;
  }
  if (/\+ marathon pace/.test(d.title) && (m = det.match(/(\d+) km @ marathon pace/))) {
    const mp = +m[1]; return `${hardWu(2)}\n- Marathon pace ${km(mp)} ${p1(p.mp)}\n\nCooldown\n- Easy, no target ${km(Math.max(0.5, d.km - 2 - mp))}`;
  }
  if (d.title === 'Hills') {
    const reps = (det.match(/(\d+)×60 s/) || [])[1] || 6;
    return `${hardWu(2)}\nHills ${reps}x\n- Hard uphill 60s\n- Jog down 90s${hardCd(2)}`;
  }
  if (d.title === 'Race-week tune-up') {
    return `${hardWu(3)}\n4x\n- Marathon pace 1m ${p1(p.mp)}\n- Easy 1m\n\nCooldown\n- Easy, no target ${km(1)}`;
  }
  // Rep sessions: "N×X km @ ...", "N×800 m @ ..."
  if ((m = det.match(/(\d+)×([\d.]+)\s*(km|m)\s*@\s*(threshold|interval pace|marathon pace|race pace)/))) {
    const reps = m[1];
    const dist = m[3] === 'm' ? +m[2] / 1000 : +m[2];
    const target = m[4].startsWith('threshold') ? pr(p.tempo) : m[4].startsWith('interval') ? pr(p.interval) : p1(p.mp);
    return `${hardWu()}\nMain set ${reps}x\n- ${km(dist)} ${target}\n${jogStep(det)}${hardCd()}`;
  }
  if ((m = det.match(/(\d+)\s*min continuous @ threshold/))) return `${hardWu()}\n- ${m[1]}m ${pr(p.tempo)}${hardCd()}`;
  if ((m = det.match(/([\d.]+)\s*km continuous @ threshold/))) return `${hardWu()}\n- ${km(+m[1])} ${pr(p.tempo)}${hardCd()}`;
  if ((m = det.match(/([\d.]+)\s*km @ marathon pace/))) return `${hardWu()}\n- Marathon pace ${km(+m[1])} ${p1(p.mp)}${hardCd()}`;
  if (d.hillSprints) {
    // Easy run under the cap, finishing with the sprints (no target), then the workout ends
    return `${capped(Math.max(1, Math.round((d.km - 0.8) * 10) / 10), easyT(false))}\n\nHill sprints 7x\n- Sprint uphill 10s\n- Walk back down 90s`;
  }
  // Easy / recovery / shake-out / anything else
  return capped(d.km, easyT(/recovery|shake/i.test(d.title)));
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
