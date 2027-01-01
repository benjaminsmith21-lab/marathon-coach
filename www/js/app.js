import { BUILD } from './version.js';
import { openWorkout } from './workout.js';
import { icon } from './icons.js';
import { coachNote, repeatOffences } from './coach.js';
import { fuelPlan as fuelPlanRaw, drinkRecipe, DRINK_G, caffeinePlan, longRunFuel } from './fuel.js';
import { activePause, returnInfo, pauseAdjust, detectGap, REASONS } from './pause.js';
import { exportBackup, readBackupFile, summarise, restore } from './backup.js';
import { predict, fmtRace } from './predict.js';
import { racePlan, fmtClock } from './raceweek.js';
import { DEFAULT_NOTIFY, TYPES as NOTIFY_TYPES, reschedule, ensurePermission, sendTest, available as notifyAvailable } from './notify.js';
import { lastTime, sessionEntries, findPBs, record, loadKg } from './history.js';
import { band, thresholds, ageOn, bracketLabel, trend as vo2Trend, vo2Moment, TOP } from './vo2.js';
import { openOnboarding, equipForm, bindEquip, GARMIN_STEPS, INTERVALS_STEPS, stepsHtml, profileForm, bindProfile } from './onboard.js';
import { unfilteredLine, pliLine, unlockPack, hasPack } from './unfiltered.js';
import { LIB } from './exlib.js';
import { PREHAB, mobilityFocus, isLegFree, strengthSession, expressSession, runWarmup, strengthWarmup, stepLoad, DB_LB, applyTime, WHY, dbLadder, stepTime, MINI, miniLabel, setMiniOwned, miniFor } from './strength.js';
import { appReady, checkForUpdate, nativeVersion } from './updater.js';
import { pushToIntervals, thresholdPaceLabel, workoutText } from './intervals.js';
import { sessionBrief } from './brief.js';
import { normalizeSession, prescription, overPlan, underPlan } from './session.js';
import { recoveryRead } from './recovery.js';
// The session amount as it's prescribed: '35 min' for timed sessions, '6 km' otherwise
const amt = (d) => prescription(d)?.label || '';
import { store, today, addDays, mondayOf, fmtDate, daysBetween, fmtDuration, parseHms, round1, esc, DAY_NAMES, dayIndex, tap, buzz } from './util.js';
import { generatePlan, marathonFromVo2, paces, paceLabel, raceProfile, marathonEquivalent, PLAN_RULES } from './plan.js';
import { buildDebrief, parseWork } from './debrief.js';
const structured = (d) => ['reps', 'cont'].includes(parseWork(d)?.type);
import { scienceHtml } from './science.js';
import { buildFocus, buildStrengthFocus } from './focus.js';
import { sleepAlert, niggleAlert, shoeAlert, symptomAlert, ironAlert, SYMPTOMS, symLabel, pfPhysioAlert, leakTrend } from './wellness.js';
import { fetchRunDetail, gprobe, gget, RHR_ROUTES, syncGarmin, syncStrava, parseCsv, mergeActivities, fitnessFrom, kmOnDate, strengthOnDate, readiness, stravaAuthUrl, stravaExchange, STRAVA_REDIRECT } from './data.js';
import { startPickers } from './picker.js';
import { sharePicker } from './share.js';
import { SCENES } from './scenes.js';
// Living hero: the day's scene inline, with its loops kept in phase across re-renders (negative delay from the clock)
function sceneHtml(kind) { const svg = SCENES[kind]; return svg ? `<div class="p-art" style="--t:-${((Date.now() / 1000) % 600).toFixed(2)}s">${svg}</div>` : ''; }
// Depth on scroll, and nothing moves while the hero is off screen or the app is in the background
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let raf = 0; const onScroll = () => { if (raf || still.matches) return; raf = requestAnimationFrame(() => { raf = 0; const a = document.querySelector('.poster .p-art'); if (!a) return; const y = window.scrollY || document.scrollingElement?.scrollTop || 0; a.style.transform = y < 600 ? `translate3d(0, ${(y * 0.35).toFixed(1)}px, 0)` : ''; document.querySelector('.poster')?.classList.toggle('p-off', y > 520); }); };
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', () => document.body.classList.toggle('bg-hidden', document.hidden));
})();

// Defaults for a new install (setup fills in the rest)
const DEFAULTS = { strengthDow: [1, 3], dryTarget: 5, club: { name: '', days: {} }, bRaces: [], raceDate: '', goal: '', raceKm: 21.0975, runDays: 4, strengthDays: 2, longDay: 6, kb: '', weeklyOverride: '', longOverride: '' };
const S = {
  settings: { ...DEFAULTS, ...store.get('settings', {}) },
  activities: store.get('activities', []),
  recovery: store.get('recovery', null),
  plan: store.get('plan', null),
  overrides: store.get('overrides', {}),
  lastSync: store.get('lastSync', null),
  niggles: store.get('niggles', {}),
  weights: store.get('weights', {}),
  loads: store.get('loads', {}),
  loadLog: store.get('loadLog', []),
  exNotes: store.get('exNotes', {}),
  times: store.get('exTimes', {}),
  fueled: store.get('fueled', {}),
  prehabDone: store.get('prehabDone', {}),
  runDetail: store.get('runDetail', {}),
  runFuel: store.get('runFuel', {}),
  dbHist: store.get('dbHist', { runs: [] }),
  sleepHist: store.get('sleepHist', {}),
  express: store.get('express', {}),
  alertsSeen: store.get('alertsSeen', {}),
  sDone: store.get('sDone', {}),
  busy: store.get('busy', {}),
  milestones: store.get('milestones', {}),
  wo: store.get('wo', {}),
  feel: store.get('feel', {}),
  repAdj: store.get('repAdj', {}),
  setPage: null,
  drinks: store.get('drinks', {}),
  symptoms: store.get('symptoms', {}),
  runWx: store.get('runWx', {}),
  fuelLog: store.get('fuelLog', {}),
  pfDone: store.get('pfDone', {}),
  leakLog: store.get('leakLog', {}),
  hrvHist: store.get('hrvHist', {}),
  vo2Hist: store.get('vo2Hist', {}), waist: store.get('waist', {}),
  rhrHist: store.get('rhrHist', {}), rpe: store.get('rpe', {}), missWhy: store.get('missWhy', {}), sleepFeel: store.get('sleepFeel', {}), unwell: store.get('unwell', {}), runPain: store.get('runPain', {}),
  pauses: store.get('pauses', []),
  predHist: store.get('predHist', {}),
  weekFeel: store.get('weekFeel', {}),
  exHist: store.get('exHist', {}),
  raceKit: store.get('raceKit', {}),
  pbs: store.get('pbs', []),
  sleepNights: store.get('sleepNights', {}),
  mobility: store.get('mobility', {}),
  tab: 'today',
  openWeek: null,
};
let pushTimer = null;
function schedulePush() {
  if (!store.get('intervalsKey') || !S.plan) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => doPush(false), 2500);
}
async function doPush(manual) {
  try {
    const r = await pushToIntervals(dayFor, planPaces(), 14, () => {}, watchHr());
    if (manual) toast(`Sent ${r.count} runs to Intervals.icu${r.removed ? `, removed ${r.removed}` : ''}. Sync Garmin Connect to get them on your watch.`, 5000);
  } catch (e) { if (manual) toast(e.message, 6000); console.warn(e); }
}
const save = () => {
  schedulePush();
  store.set('settings', S.settings); store.set('activities', S.activities); store.set('recovery', S.recovery);
  store.set('rhrHist', S.rhrHist); store.set('rpe', S.rpe); store.set('missWhy', S.missWhy); store.set('sleepFeel', S.sleepFeel); store.set('unwell', S.unwell); store.set('waist', S.waist); store.set('runPain', S.runPain);
  store.set('plan', S.plan); store.set('overrides', S.overrides); store.set('feel', S.feel); store.set('symptoms', S.symptoms); store.set('runWx', S.runWx); store.set('fuelLog', S.fuelLog); store.set('pfDone', S.pfDone); store.set('leakLog', S.leakLog); store.set('repAdj', S.repAdj); store.set('lastSync', S.lastSync); store.set('niggles', S.niggles); store.set('weights', S.weights); store.set('loads', S.loads); store.set('loadLog', S.loadLog); store.set('exNotes', S.exNotes); store.set('exTimes', S.times); store.set('fueled', S.fueled); store.set('prehabDone', S.prehabDone); store.set('runDetail', S.runDetail); store.set('runFuel', S.runFuel); store.set('dbHist', S.dbHist); store.set('sleepHist', S.sleepHist); store.set('alertsSeen', S.alertsSeen); store.set('sleepNights', S.sleepNights); store.set('express', S.express); store.set('sDone', S.sDone); store.set('busy', S.busy); store.set('drinks', S.drinks); store.set('hrvHist', S.hrvHist); store.set('vo2Hist', S.vo2Hist); store.set('pauses', S.pauses); store.set('predHist', S.predHist); store.set('weekFeel', S.weekFeel); store.set('exHist', S.exHist); store.set('raceKit', S.raceKit); store.set('pbs', S.pbs); store.set('sleepHist', S.sleepHist); store.set('mobility', S.mobility);
};
const $ = (sel, el = document) => el.querySelector(sel);
const view = $('#view');

// Toast: toast('text') or toast({ t, s, ic, tone, action: { label, fn } })
window.addEventListener('hy-toast', (e) => toast(e.detail));
function toast(msg, ms = 2600) {
  const o = typeof msg === 'string' ? { t: msg } : msg;
  const bad = o.tone === 'bad' || (!o.tone && /fail|error|couldn|nope|can't|not /i.test(o.t));
  const ic = o.ic || (bad ? 'triangle-alert' : 'check');
  const el = $('#toast');
  el.className = `toast ${bad ? 'bad' : ''}`;
  el.innerHTML = `<span class="tst-ic">${icon(ic, 16)}</span><span class="tst-t"><b>${esc(o.t)}</b>${o.s ? `<span>${esc(o.s)}</span>` : ''}</span>${o.action ? `<button class="tst-a">${esc(o.action.label)}</button>` : ''}`;
  if (o.action) el.querySelector('.tst-a').onclick = () => { el.classList.add('hidden'); o.action.fn(); };
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toast._t); toast._t = setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.classList.add('hidden'), 250); }, o.action ? Math.max(ms, 4500) : ms);
}

// ---------- Plan helpers ----------
// Half-marathon-equivalent goal from recent easy runs (easy pace ≈ 1.23 × marathon-equivalent pace), else 2:15
function noRaceGoal() {
  const cap = hrCaps().easy;
  const ps = S.activities.filter((a) => a.type === 'run' && a.km >= 3 && a.sec && daysBetween(a.date, today()) <= 42 && (!a.hr || a.hr <= cap + 3)).map((a) => a.sec / a.km).sort((a, b) => a - b);
  if (ps.length < 3) return 2 * 3600 + 15 * 60;
  const easy = ps[Math.floor(ps.length / 2)]; const marEq = easy / 1.23 * 42.195;
  return Math.round(marEq / Math.pow(42.195 / 21.0975, 1.06));
}
function settingsForPlan() {
  const s = S.settings;
  const out = { clubHills: S.settings.club?.hillAccess ?? !!S.settings.owner, oneSession: S.settings.oneSession ?? true, minRest: S.settings.minRest ?? 1, raceGain: +S.settings.raceGain || 0, raceKm: raceKm(), raceName: raceName(), hrEasy: hrCaps().easy, hrLong: hrCaps().long, raceDate: s.raceDate, goalSec: goalSeconds(), runDays: +s.runDays, strengthDays: (s.strengthDow || []).length || +s.strengthDays || 0, strengthDow: s.strengthDow, longDay: +s.longDay, kb: String(s.kb).split(/[,\s]+/).map(Number).filter(Boolean).sort((a, b) => a - b), club: s.club, bRaces: (s.bRaces || []).filter((r) => r.date && r.km && r.date < s.raceDate) };
  // No race yet: a rolling 12-week base block, paced from your own recent easy running
  if (s.noRace) Object.assign(out, { noRace: true, raceDate: addDays(mondayOf(today()), 12 * 7 - 1), raceKm: 21.0975, goalSec: noRaceGoal(), raceName: 'Base', raceGain: 0, bRaces: (s.bRaces || []).filter((r) => r.date && r.km) });
  return out;
}
if (S.settings.owner && !S.settings.name) S.settings.name = 'Ben';
// The coach says your first name now and then, like a person would: about 3 cards in 10, fixed for the day so it doesn't flicker
// Birthday: a short line on the day itself, for anyone who gave a date of birth
const ORD = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
function isBirthday(d = today()) { return !!S.settings.birthday && S.settings.birthday.slice(5) === d.slice(5); }
function bdayHead() { const n = String(S.settings.name || '').trim().split(/\s+/)[0]; return `Happy birthday${n ? `, ${n}` : ''}.`; }
function bdayLine() {
  if (!isBirthday()) return '';
  const age = ageOn(today(), S.settings); const d = dayFor(today());
  const what = d?.kind === 'race' ? 'and you get to race on it' : d?.kind === 'rest' ? 'and the plan gives you the day off. Enjoy it' : d?.strength && !d.km ? 'and you\'re marking it by getting stronger' : d?.km ? 'and you\'re marking it with a run' : '';
  return `${age ? `${ORD(age)} today` : 'Your birthday today'}${what ? `, ${what}` : ''}.`;
}
// Garmin training status, read back in plain words against where you are in the plan. No spin.
// Shown when the status changes, then at most weekly (bad statuses every 3 days) so it never becomes wallpaper.
function trainStatusLine() {
  const ts = S.recovery?.trainStatus; if (!ts?.phrase || daysBetween(ts.date, today()) > 1) return '';
  const k = ts.phrase.split('_')[0].toUpperCase(); if (!k || k === 'NO') return '';
  const seen = store.get('tsShown', null); const bad = ['UNPRODUCTIVE', 'STRAINED', 'OVERREACHING', 'DETRAINING'].includes(k);
  if (seen && seen.k === k && seen.date !== today() && daysBetween(seen.date, today()) < (bad ? 3 : 7)) return '';
  if (!seen || seen.date !== today()) store.set('tsShown', { k, date: today() });
  // How long it's been like this, and whether VO2 max agrees
  const hist = store.get('tsHist', {}); let streak = 0;
  for (let i = 0; i < 120; i++) { const v = hist[addDays(today(), -i)]; if (v === undefined) continue; if (v !== k) break; streak = i; }
  const wks = Math.floor(streak / 7);
  const vh = (S.recovery?.vo2hist || []).filter((x) => daysBetween(x.date, today()) <= 35); const v0 = vh[0]?.v, v1 = vh[vh.length - 1]?.v;
  const vo2 = v0 && v1 && vh.length > 3 ? ` VO2 max ${v0} → ${v1} this month.` : '';
  const wk = S.plan?.weeks.find((w) => w.mon <= today() && addDays(w.mon, 6) >= today()); const phase = wk?.phase || ''; const cut = !!wk?.cutback;
  const unlogged = Object.keys(S.sDone).some((d) => S.sDone[d] && daysBetween(d, today()) <= 7 && daysBetween(d, today()) >= 0) && !S.activities.some((a) => /strength|training/i.test(a.type || '') && daysBetween(a.date, today()) <= 7);
  const bal = String(ts.balance || '').toUpperCase();
  const focus = /AEROBIC_HIGH.*SHORT|HIGH_AEROBIC.*SHORT/.test(bal) ? (phase === 'Base' || !phase ? ' It wants more moderate-to-hard running: your hill session covers that until Build adds tempo runs.' : ' It wants more moderate-to-hard running: make the tempo and hill sessions count.')
    : /ANAEROBIC.*SHORT/.test(bal) ? ' It wants more very hard efforts. A marathon needs little of that; strides cover it.'
      : /AEROBIC_LOW.*SHORT|LOW_AEROBIC.*SHORT/.test(bal) ? ' It wants more easy volume: that’s the easy runs and the long run.' : '';
  const note = unlogged ? ' It also can’t see strength you don’t record on the watch.' : '';
  const dur = wks >= 1 ? ` for ${wks} week${wks > 1 ? 's' : ''}` : '';
  const L = {
    MAINTAINING: phase === 'Build' || phase === 'Peak'
      ? (wks >= 4 ? `Garmin has said Maintaining${dur}, well into ${phase}.${vo2} That’s a real signal: check that easy runs are easy and the hard sessions are actually happening.${focus}` : (ts.acwr || 0) > 1.05 ? `Garmin says Maintaining${dur}. Your load is rising, and fitness usually follows 3 to 6 weeks after load.${vo2}${focus}` : `Garmin says Maintaining${dur}: load has been flat lately.${vo2} The coming weeks in the plan add to it.${focus}`)
      : `Garmin says Maintaining${dur}. Expected in base: load stays steady on purpose.${vo2}${focus || note}`,
    PRODUCTIVE: `Garmin says Productive: load and fitness are both going up.${vo2} This is the plan working.`,
    UNPRODUCTIVE: `Garmin says Unproductive${dur}: load is up but fitness isn’t following.${vo2} Usual causes are short sleep, stress, or easy runs creeping too hard. Protect the easy days this week.`,
    RECOVERY: cut ? 'Garmin says Recovery. Lighter load this week, which is what a cutback week is for.' : `Garmin says Recovery${dur}: your load has dropped. Fine for a few days, not for weeks.`,
    DETRAINING: `Garmin says Detraining${dur}: load has dropped enough to start losing fitness.${vo2} Getting the planned runs in fixes it.${note}`,
    PEAKING: 'Garmin says Peaking: fitness is high and fatigue is dropping. That’s what a taper is for.',
    OVERREACHING: 'Garmin says Overreaching: your load is very high for you right now. Keep the next few days genuinely easy.',
    STRAINED: 'Garmin says Strained: training isn’t landing, often from fatigue, illness or poor sleep. An easy day or rest is the right call.',
  };
  return L[k] || '';
}
function named(text, slot, date = today()) {
  const n = String(S.settings.name || '').trim().split(/\s+/)[0]; if (!n || !text) return text;
  const h = [...`${date}|${slot}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  if (h % 10 >= 3) return text;
  const m = text.match(/^([^.!?]*?)([.!?])([\s\S]*)$/);
  if (!m || /[,:\d]/.test(m[1]) || m[1].split(' ').length > 8) return `${n}, ${/^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text}`;
  return `${m[1]}, ${n}${m[2]}${m[3]}`;
}
if (/pliability/i.test(S.settings.mobName || '')) S.settings.mobName = 'Mobility'; // generic name, not a brand
const mobName = () => S.settings.mobName || 'Mobility';
const fuelStyle = () => S.settings.fuelStyle || (S.settings.owner ? 'diy' : 'gels');
const gelG = () => +S.settings.gelCarbs || 25;
const drinkG = () => +S.settings.drinkCarbs || DRINK_G; // sugar per bottle of drink mix
const DIY_DRINK_NOW = () => drinkRecipe(drinkG());
// Drink carbs logged for a run: grams if logged that way, else bottles × the bottle's sugar (older logs)
const loggedDrinkG = (f) => (f?.drinkG != null ? f.drinkG : (f?.drinks || 0) * drinkG());
const longPaceSec = () => (S.plan ? (planPaces().long[0] + planPaces().long[1]) / 2 : 420);
// Race-day carry/fuel setup. No vest means gels from a pocket and water at aid stations.
function raceSetup(race) {
  const src = race.isB ? (S.settings.bRaces || [])[race.idx] || {} : { carry: S.settings.raceCarry, fuel: S.settings.raceFuelType };
  const trail = +race.gain > 300 || /trail/i.test(race.name || '');
  const carry = src.carry || (trail ? 'vest' : 'none');
  return { carry, fuel: carry === 'none' ? 'gels' : (src.fuel || fuelStyle()), race: race.name };
}
// Long runs copy the setup of the next race; race-rehearsal runs copy the main race
function fuelSetupFor(date) {
  if (date && rehearsalDates().has(date)) { const m = allRaces().find((r) => !r.isB); if (m) return raceSetup(m); }
  const next = allRaces().find((r) => r.date >= (date || today()));
  return next ? raceSetup(next) : { carry: 'vest', fuel: fuelStyle() };
}
function runFuel(d) { return d && d.km ? longRunFuel(d.km * longPaceSec(), fuelSetupFor(d.date), gelG(), drinkG()) : null; }
const fuelPlan = (d, w) => fuelPlanRaw(d, w, { drinkG: drinkG(), fasted: !!S.settings.fasted, raceKm: raceKm(), fuelStyle: fuelStyle(), longPace: longPaceSec(), rehearsal: !!d?.date && rehearsalDates().has(d.date), setup: fuelSetupFor(d?.date), gelG: gelG() });
const raceKm = () => +S.settings.raceKm || 42.195;
const raceName = () => S.settings.raceName || raceProfile(raceKm()).label;
// Training paces come from the pace basis (current fitness, once you accept a suggestion) or the goal.
// Race pace always stays at the goal.
const planPaces = () => { const rk = S.plan.raceKm || 42.195; const basis = +S.settings.paceBasis || S.plan.goalSec; const p = paces(basis, rk); p.mp = S.plan.goalSec / rk; return p; };
function watchHr() { const c = hrCaps(); return { easy: c.easy, long: c.long, max: maxHrEst(), mode: S.settings.watchTargets || 'hr', fuel: fuelStyle(), fuelFor: runFuel, firstHalf: !!c.held }; }
// Max HR: what you typed in, else what Garmin uses (refreshed every sync), else an estimate raised to the highest you've hit
function maxHrEst() { const s = S.settings; const ag = ageOn(today(), s); const seen = Math.max(0, ...S.activities.filter((x) => x.maxHr && x.date >= addDays(today(), -365)).map((x) => x.maxHr)); if (+s.maxHr) return +s.maxHr; if (+S.recovery?.maxHr) return Math.max(+S.recovery.maxHr, seen); return Math.max(seen, ag ? Math.round(208 - 0.7 * ag) : 0, +s.hrEasy ? Math.round(+s.hrEasy / 0.75) : 0) || null; }
function prediction() {
  if (!S.plan) return null;
  const f = fitnessFrom(S.activities);
  const pr = predict({ raceKm: S.plan.raceKm || 42.195, today: today(), addDays, results: S.settings.results || [], activities: S.activities, vo2: vo2Now(), maxHr: maxHrEst(), weeklyKm: f.weeklyKm, longestKm: f.longestKm });
  // Course climbing: roughly 45 s per 100 m of gain on a road course (rule of thumb)
  const gain = +S.settings.raceGain || 0;
  if (pr && gain >= 100) { const add = Math.round((gain / 100) * 45); pr.sec += add; pr.lo += add; pr.hi += add; pr.hillAdd = add; }
  return pr;
}
function hrCaps() {
  const s = S.settings; let c;
  if (+s.hrEasy) c = { easy: +s.hrEasy, long: +s.hrLong || +s.hrEasy + 5, set: !!+s.hrLong && +s.hrLong !== +s.hrEasy + 5 }; // easy+5 was the old automatic value, not a choice
  else { const max = maxHrEst() || 190; const e = Math.round(max * 0.77 / 5) * 5; c = { easy: e, long: e + 5, max }; }
  // The higher long-run cap is earned: in base, or until a long run holds steady (decoupling under 5%), it stays at the easy cap
  if (!c.set && !longCapEarned()) c = { ...c, long: c.easy, held: true };
  return c;
}
function lastLongDecoupling() {
  const runs = S.activities.filter((a) => a.type === 'run' && (a.moving || a.sec) >= 75 * 60).sort((a, b) => b.date.localeCompare(a.date));
  for (const a of runs.slice(0, 3)) { const h = halvesOf(a); if (h?.dec != null) return { dec: h.dec, date: a.date }; }
  return null;
}
function longCapEarned() {
  const wk = S.plan?.weeks.find((w) => w.mon <= today() && addDays(w.mon, 6) >= today());
  if (!wk || wk.phase === 'Base') return false;
  const d = lastLongDecoupling(); return !!d && d.dec < 5;
}
function goalSeconds() {
  // Marathon/half: "3:45" = h:mm. 10 km: "52:00" = mm:ss. Three parts = h:mm:ss
  const parts = String(S.settings.goal).split(':').map(Number);
  if (parts.length === 2 && raceKm() < 15) return parts[0] * 60 + parts[1];
  if (parts.length === 2) return parts[0] * 3600 + parts[1] * 60;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 4 * 3600;
}
function currentFitness() {
  const f = fitnessFrom(S.activities);
  return {
    ...f,
    weeklyKm: S.settings.weeklyOverride !== '' ? +S.settings.weeklyOverride : (f.weeklyKm || 25),
    longestKm: S.settings.longOverride !== '' ? +S.settings.longOverride : (f.longestKm || 12),
  };
}
function buildPlan({ keepHistory = false } = {}) {
  const st = settingsForPlan();
  const fresh = generatePlan(st, currentFitness(), today());
  if (keepHistory && S.plan) {
    const old = S.plan.weeks.filter((w) => w.mon < fresh.weeks[0].mon);
    fresh.weeks = old.concat(fresh.weeks).map((w, i) => ({ ...w, week: i + 1 }));
    fresh.start = fresh.weeks[0].mon;
    // drop overrides for regenerated dates
    Object.keys(S.overrides).forEach((d) => { if (d >= fresh.weeks[old.length].mon) delete S.overrides[d]; });
  } else S.overrides = {};
  S.plan = fresh; save();
}
function baseDay(date) {
  if (!S.plan) return null;
  if (S.overrides[date]) return strengthDayLabel(freshStrength({ ...S.overrides[date], date, overridden: true }));
  const w = S.plan.weeks.find((w) => date >= w.mon && date <= addDays(w.mon, 6));
  if (!w) return null;
  const d = { ...w.days[daysBetween(w.mon, date)], phase: w.phase };
  if (d.pace) d.paceText = paceLabel(planPaces(), d.pace);
  return strengthDayLabel(freshStrength(d));
}
// Stored plans keep old session text; rebuild titles/exercises from the session type at read time.
function weekInfo(date) {
  const ws = S.plan?.weeks || []; const i = ws.findIndex((w) => date >= w.mon && date <= addDays(w.mon, 6));
  if (i < 0) return { idx: 0, phaseWeek: 0 };
  let k = 0; while (i - k - 1 >= 0 && ws[i - k - 1].phase === ws[i].phase) k++;
  return { idx: i, phaseWeek: k };
}
function freshStrength(d) {
  if (d?.strength?.type && d.date) {
    const wi = weekInfo(d.date);
    // Upper alternates A/B week to week
    const type = d.strength.type === 'Upper' && wi.idx % 2 === 1 ? 'UpperB' : d.strength.type === 'UpperB' && wi.idx % 2 === 0 ? 'Upper' : d.strength.type;
    const f = strengthSession(type, kbList(), S.loads, equip(), { phaseWeek: wi.phaseWeek });
    if (f) d = { ...d, strength: { type, phaseWeek: wi.phaseWeek, ...f } };
  }
  return d;
}
// A non-running day with a strength session is a training day, not a rest day.
function strengthDayLabel(d) {
  if (d && d.kind === 'rest' && d.strength) return { ...d, kind: 'strength', title: d.strength.title, detail: 'No run today. Strength is the session.' };
  return d;
}
// Injury guardrail: a niggle >= 4/10 (or one getting worse) downgrades the next 3 days.
const NIGGLE_AREAS = ['Calf / Achilles', 'Knee', 'Shin', 'Foot', 'Hip / glute', 'Hamstring', 'Back', 'Shoulder', 'Other'];
function activeNiggle() {
  const t = today();
  const entries = Object.entries(S.niggles).sort((a, b) => a[0].localeCompare(b[0]));
  const last = entries[entries.length - 1];
  if (!last || daysBetween(last[0], t) > 2) return null;
  const [date, n] = last;
  const prev = entries.slice(0, -1).reverse().find(([, x]) => x.area === n.area);
  const worse = prev && daysBetween(prev[0], date) <= 7 && n.pain >= prev[1].pain + 2 && n.pain >= 3;
  if (n.pain >= 4 || worse) return { date, ...n, worse };
  return null;
}
function busyAdjust(d) {
  if (!d || d.overridden) return d;
  const w = weekFor(d.date); if (!w || !S.busy[w.mon]) return d;
  const days = w.days;
  const firstLegIdx = days.findIndex((x) => x.strength && !isLegFree(x.strength.type));
  const idx = days.findIndex((x) => x.date === d.date);
  let out = { ...d, busy: true };
  if (out.kind === 'easy' && !/shake/i.test(out.title)) out = { ...out, title: `Optional: ${out.title.replace(/: \d+(\.\d)? km$/, '')}`, km: Math.min(out.km || 5, 5), detail: 'Busy week: optional 30 min easy. Skip it guilt-free if time is tight.' };
  if (out.kind === 'long') out = { ...out, km: round1(out.km * 0.85), detail: out.detail + ' (Busy week: shortened ~15%.)' };
  if (out.strength && idx !== firstLegIdx) {
    if (out.kind === 'strength') out = { ...out, kind: 'rest', title: 'Rest', detail: 'Busy week: strength trimmed to one session.', strength: undefined };
    else out = { ...out, strength: undefined };
  }
  return out;
}
function flattenIfSore(d, date) {
  if (!d || !(d.hillSprints || d.hillyEasy)) return d;
  const recent = [0, 1, 2].map((k) => S.niggles[addDays(date, -k)]).find((n) => n);
  if (!recent || !(recent.pain >= 3) || date < today()) return d;
  return { ...d, hillSprints: false, hillyEasy: false, title: d.title.replace(/ \+ hill sprints|, over the hill/, ''), detail: `Flat today: you logged ${recent.area || 'pain'} at ${recent.pain}/10, so the hill extras are off until it settles. Easy and relaxed.` };
}
// Garmin colours heart-rate zones grey, blue, green, orange, red. Say where the cap sits so green doesn't read as 'the target'.
const ZONE_COL = ['grey', 'blue', 'green', 'orange', 'red'];
function zoneHint(cap) {
  const mx = maxHrEst(); if (!cap || !mx) return '';
  const fl = S.recovery?.hrZones || [0.5, 0.6, 0.7, 0.8, 0.9].map((f) => Math.round(mx * f));
  let z = 0; fl.forEach((f, i) => { if (cap >= f) z = i; });
  const top = z < 4 ? fl[z + 1] : 999; const where = cap >= top - 3 ? `the top of ${ZONE_COL[z]}` : cap - fl[z] <= 4 ? `the bottom of ${ZONE_COL[z]}` : `the middle of ${ZONE_COL[z]}`;
  return `On your watch's colours, ${cap} is ${where}. Anywhere in ${z >= 2 ? `${ZONE_COL[z - 1]} up to there` : 'that zone or lower'} is right: ${ZONE_COL[z]} is a ceiling, not a target to reach.`;
}
// What to steer by: heart rate on easy and long runs (when the watch gets HR targets), pace otherwise
function targetText(d) {
  if (!d?.km) return d?.paceText || '';
  const hrMode = (S.settings.watchTargets || 'hr') === 'hr';
  if (hrMode && ['easy', 'long'].includes(d.kind) && !/race-pace|MP/.test(d.title || '')) return `HR under ${d.kind === 'long' ? hrCaps().long : hrCaps().easy}`;
  return d.paceText || '';
}
function dayFor(date) {
  const d0 = flattenIfSore(dayForInner(date), date);
  const d1 = S.plan ? pauseAdjust(d0, date, S.pauses, paceLabel(planPaces(), 'easy')) : d0;
  // Every day passes through normalizeSession: one prescription (distance or time), no leftovers from a changed day
  const d2 = normalizeSession(expressAdjust(d1, date));
  // A timed session's km is only an estimate for weekly totals: base it on your own past sessions of that kind
  if (d2?.min && /hill repeats/i.test(d2.title || '')) d2.km = timedKm(d2.min); // dates outside the plan have no day
  // The day after a long run: hold the added easy km (club run only) if that long run felt hard (effort 7+) or a knee hurts
  if (d2?.clubKm && baseDay(addDays(date, -1))?.kind === 'long') {
    const lr = S.activities.find((a) => a.type === 'run' && a.date === addDays(date, -1));
    const knee = [0, 1].some((k) => { const n = S.niggles[addDays(date, -k)]; return n?.pain > 0 && /knee/i.test(n.area || ''); }) || (lr && S.runPain[lr.id] > 0 && [0, 1].some((k) => /knee/i.test(S.niggles[addDays(date, -k)]?.area || '')));
    const hard = lr && S.rpe[lr.id] >= 7;
    if (hard || knee) {
      const ck = d2.clubKm;
      Object.assign(d2, { km: ck, title: d2.title.replace(/: [\d.]+ km easy \+ club ([\d.]+) km( \+ [\d.]+ km easy)?/, ': $1 km'), detail: `${d2.detail || ''} Held at the club run today: ${hard ? `yesterday's long run felt hard (effort ${S.rpe[lr.id]}/10)` : 'you logged knee pain'}.`.trim() });
      delete d2.clubKm; delete d2.pre; delete d2.post;
    }
  }
  // Hill sprints always show up in the title, so they're never a surprise on the watch
  if (d2?.hillSprints && !/hill sprints/i.test(d2.title || '')) return { ...d2, title: `${d2.title} + hill sprints`, detail: /sprint/i.test(d2.detail || '') ? d2.detail : `${d2.detail || ''} Near the end: 6–8 × 10-second hill sprints, fast but relaxed, walking all the way back down.`.trim() };
  return d2;
}
// Short on time: same day, smaller dose. Strength keeps the key lifts; runs shrink to fit the minutes.
function shortOnTimeSheet(date) {
  const d0 = dayFor(date); const cur = S.express?.[date];
  const what = (m) => { const x = expressAdjust({ ...dayForBase(date) }, date, m); return [x.strength ? `${x.strength.ex.length} key lifts` : '', x.km ? `${x.km} km` : ''].filter(Boolean).join(' + '); };
  sheet(`<div class="sh-h">How long have you got?</div>
    <p class="small muted" style="margin:-4px 0 12px">A short session beats a skipped one. The app keeps what matters most and cuts the rest, and it still counts as done.</p>
    <div class="sot">${[10, 20, 30].map((m) => `<button class="sot-o ${cur === m ? 'on' : ''}" data-sot="${m}"><b>${m} min</b><span>${esc(what(m))}</span></button>`).join('')}</div>
    ${cur ? '<button class="btn ghost" id="sotFull">Back to the full session</button>' : ''}
    <button class="btn ghost" id="sotNo">Cancel</button>`);
  document.querySelectorAll('[data-sot]').forEach((b) => b.addEventListener('click', () => { (S.express ||= {})[date] = +b.dataset.sot; if (S.wo?.[date]) delete S.wo[date]; save(); $('#sheet').classList.add('hidden'); render(); toast({ t: `${b.dataset.sot}-minute version`, s: 'Short and hard beats skipped' }); }));
  $('#sotFull')?.addEventListener('click', () => { delete S.express[date]; save(); $('#sheet').classList.add('hidden'); render(); });
  $('#sotNo').addEventListener('click', () => $('#sheet').classList.add('hidden'));
}
function dayForBase(date) { const d0 = flattenIfSore(dayForInner(date), date); return S.plan ? pauseAdjust(d0, date, S.pauses, paceLabel(planPaces(), 'easy')) : d0; }
function expressAdjust(d, date, override) {
  const mins = override || S.express?.[date]; if (!d || !mins) return d;
  let out = { ...d, express: mins };
  if (d.strength) { out.strength = { ...d.strength, ...expressSession(d.strength, mins) }; if (d.kind === 'strength') out.title = out.strength.title; }
  if (d.km && !['race', 'rest', 'strength'].includes(d.kind)) {
    const pace = (planPaces().easy[0] + planPaces().easy[1]) / 2; const fit = Math.round((mins * 60 / pace) * 10) / 10;
    if (fit < d.km) out = { ...out, km: fit, title: d.kind === 'quality' ? `Short ${d.title.toLowerCase()}` : `Short ${d.kind === 'long' ? 'long' : 'easy'} run`,
      detail: d.kind === 'quality' ? `${mins} minutes: 10 minutes easy, then half the reps of today's session, and skip the cool-down jog. Keeping the intensity keeps the fitness.` : `${mins} minutes easy. Shorter keeps the habit and the legs ticking over. Don't add the missing distance onto another day.` };
  }
  return out;
}
function dayForInner(date) {
  const d = busyAdjust(baseDay(date));
  const n = activeNiggle();
  if (!d || !n || d.kind === 'race' || date < today() || date > addDays(n.date, 3)) return d;
  const shoulderOnly = n.area === 'Shoulder';
  if (shoulderOnly) {
    if (d.strength && !isLegFree(d.strength.type)) return d; // legs fine
    if (d.strength) return { ...d, strength: undefined, niggleNote: 'Upper-body session skipped: shoulder niggle.' };
    return d;
  }
  if (n.pain >= 7 && d.kind !== 'rest') return { ...d, kind: 'rest', title: 'Rest (niggle)', km: 0, pace: null, paceText: '', strength: d.strength && isLegFree(d.strength.type) ? d.strength : undefined, detail: `${n.area} at ${n.pain}/10. No running until it's 3/10 or less. If it's not improving in 3–4 days, see a physio.`, niggleAdjusted: true };
  if (['quality', 'mp', 'long'].includes(d.kind)) {
    const km = round1(Math.min(d.km || 6, d.kind === 'long' ? d.km * 0.6 : 8));
    return { ...d, kind: 'easy', title: 'Easy run (niggle)', km, pace: 'easy', paceText: paceLabel(planPaces(), 'easy'), detail: `Downgraded: ${n.area} ${n.pain}/10${n.worse ? ' and getting worse' : ''}. Flat route, stop if it hurts more as you run.`, strength: d.strength && !isLegFree(d.strength.type) ? undefined : d.strength, niggleAdjusted: true };
  }
  if (d.strength && !isLegFree(d.strength.type)) return { ...d, strength: undefined, niggleNote: 'Leg strength skipped while the niggle settles.' };
  return d;
}
function weekFor(date) { return S.plan?.weeks.find((w) => date >= w.mon && date <= addDays(w.mon, 6)) || null; }
function weekDays(w) { return w.days.map((d) => dayFor(d.date)); }
// km you typically cover per minute on club hill nights (warm-up, reps with walk-downs, cool-down).
// From your last 6 such runs; until there are 2, about 80% of easy pace (the walk-downs slow it).
let _tk = null;
function timedKm(min) {
  if (!_tk || _tk.n !== S.activities.length) {
    const hill = (S.plan?.weeks || []).flatMap((w) => w.days).filter((x) => /hill repeats/i.test(x.title || '')).map((x) => x.date);
    const rates = S.activities.filter((a) => a.type === 'run' && hill.includes(a.date) && a.km > 1 && (a.moving || a.sec) > 900).slice(-6).map((a) => a.km / ((a.moving || a.sec) / 60));
    const P = S.plan ? planPaces() : null; const easy = P ? (P.easy[0] + P.easy[1]) / 2 : 470;
    _tk = { n: S.activities.length, r: rates.length >= 2 ? rates.sort((x, y) => x - y)[Math.floor(rates.length / 2)] : (60 / easy) * 0.8 };
  }
  return Math.round(min * _tk.r * 10) / 10;
}
function plannedKm(w) { return round1(weekDays(w).reduce((s, d) => s + (d.km || 0), 0)); }
function actualKm(w) { return round1(w.days.reduce((s, d) => s + kmOnDate(S.activities, d.date), 0)); }

// ---------- Render: shared bits ----------
function prehabEx() { setMiniOwned(equip()); return PREHAB.ex.map((e) => e.kg !== 'mini band' ? e : { ...e, kg: miniLabel(miniFor(e.id, S.loads[e.id])) }); }
function exRows(list, progress = false) {
  return list.map((e) => {
    let prog = '';
    if (progress && e.load != null) {
      const isKb = typeof e.load === 'number'; const isMini = /^Mini /.test(e.load);
      const pre = isKb ? '' : (String(e.load).match(/^DB (2×)?/) || ['DB '])[0];
      const opts = isMini ? (equip()?.minis?.length ? MINI.filter((x) => equip().minis.includes(x)) : MINI).map((x) => [`Mini ${x}`, miniLabel(`Mini ${x}`)]) : isKb ? kbList().map((k) => [k, `${k}kg`]) : (() => { const u = equip()?.dbUnit === 'kg' ? 'kg' : 'lb'; return dbLadder(equip()).map((k) => [`${pre}${k}${u}`, `${pre}${k}${u}`]); })();
      prog = `<div class="ldset"><label class="small muted" style="margin:0">${isMini ? 'Set band' : 'Set weight'}</label><select data-setload="${e.id}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(e.load) ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="ldrow"><button class="pb" data-ld="-1" data-id="${e.id}" data-cur="${esc(e.load)}">Too heavy ↓</button><button class="pb" data-ld="1" data-id="${e.id}" data-cur="${esc(e.load)}">Easy: all reps, 2+ left ↑</button></div>`;
    }
    const c = LIB[e.id];
    const vid = `https://www.youtube.com/results?search_query=${encodeURIComponent((c?.name || e.name) + ' exercise form')}`;
    const pics = c?.img ? `<div class="pics"><img loading="lazy" src="img/${c.img}_0.jpg" alt=""><img loading="lazy" src="img/${c.img}_1.jpg" alt=""></div>${c.similar ? '<div class="small muted">Shows the movement pattern; set up with your own kit as described.</div>' : ''}` : '';
    const media = `${pics}<a class="vid" href="${vid}" data-ext="1">▶ Watch a video</a>`;
    const cues = c ? `<div class="cues">${c.setup ? `<p>${esc(c.setup)}</p>` : ''}<ul>${c.cues.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${c.mistakes?.length ? `<p class="muted">Avoid: ${esc(c.mistakes.join(' · '))}</p>` : ''}${e.note ? `<p class="warn">${esc(e.note)}</p>` : ''}${media}</div>` : `<div class="cues">${e.note ? `<p class="warn">${esc(e.note)}</p>` : ''}${media}</div>`;
    const myNote = S.exNotes[e.id];
    const noteEd = progress ? `<div class="ex-note"><label class="small muted" style="margin:6px 0 4px">${icon('pencil', 13)} My note</label><textarea data-exnote="${e.id}" placeholder="Anything to remember next time">${esc(myNote || '')}</textarea></div>` : '';
    const kit = !e.kg || e.kg === 'BW' ? '' : e.kg === 'band' ? 'Band' : e.kg;
    return `<details class="exd"><summary><span class="exn">${esc(e.name)}${myNote ? `<span class="exnote-s small muted">${icon('pencil', 12)} ${esc(myNote)}</span>` : ''}</span><span class="exm">${esc([applyTime(e.sets, S.times[e.id]), kit].filter(Boolean).join(' · '))}</span><span class="exc">${icon('chevron-right', 16)}</span></summary>${cues}${prog}${noteEd}</details>`;
  }).join('');
}
function equip() { return S.settings.equip || null; }
function kbList() { if (S.settings.equip && S.settings.equip.kb === false) return []; return String(S.settings.kb).split(/[,\s]+/).map(Number).filter(Boolean).sort((a, b) => a - b); }
function warmupHtml(w) {
  if (!w) return ''; w = { ...w, ex: lowImpact(w.ex) };
  return `<details class="wu"><summary><b>${esc(w.title)}</b><span class="muted small">tap to open</span></summary><div class="small muted" style="margin:4px 0">${esc(w.note)}</div>${exRows(w.ex)}</details>`;
}
const DISTS = [[5, '5 km'], [10, '10 km'], [21.0975, 'Half'], [42.195, 'Marathon']];
// Distance chips + Other. kind: 'a' (main race) or 'b' (B race index)
function distPicker(km, key, other) {
  const k = +km || 0;
  const known = DISTS.some(([v]) => Math.abs(k - v) < 0.05);
  const isOther = other || (k > 0 && !known);
  return `<div class="dist">${DISTS.map(([v, l]) => `<button class="pb ${!isOther && Math.abs(k - v) < 0.05 ? 'on' : ''}" data-dist="${key}" data-v="${v}">${l}</button>`).join('')}<button class="pb ${isOther ? 'on' : ''}" data-dist="${key}" data-v="other">Other</button></div>
    ${isOther ? `<input class="dist-other" data-distin="${key}" inputmode="decimal" placeholder="Distance in km, e.g. 28" value="${k && !known ? k : ''}" style="margin-top:8px">` : ''}
    ${k > 50 ? `<p class="inline-warn">${icon('triangle-alert', 15)} ${k} km is beyond what this app plans well. Training tops out at marathon level (long runs to 32 km, no back-to-back long days). Up to ~50 km that's workable; beyond it, use an ultra-specific plan.</p>` : k > 0 && k < 5 ? `<p class="inline-warn">${icon('triangle-alert', 15)} Under 5 km trains like a 10 km plan: plenty of endurance, less of the short, sharp speed work a ${k} km race rewards.</p>` : ''}`;
}
// Alternative "why" lines: neutral wording, bone health (perimenopause/post-menopause or picked), everyday strength
const WHY_ALT = {
  head: { BaseA: 'Legs that last. A strong back.', Upper: 'Build real strength up top.', TaperU: 'Stay strong while you rest.' },
  looks: { BaseA: 'Rows and presses build a strong, defined back and shoulders.', BaseB: 'Glutes and hamstrings first, then chest and arms. Strong from top to bottom.',
    BuildA: 'Heavy rows and presses keep building strength up top.', BuildB: 'Curls and pushdowns at the end for strong, toned arms.',
    PeakM: 'Your upper body keeps getting stronger while the mileage peaks.', UpperB: 'Rows and rear delts build a strong back and shoulders; curls and close-grip push-ups finish the arms.',
    TaperU: 'A quick session keeps you feeling strong while the running backs off.' },
  bones: { BaseA: 'Loaded squats tell your hips and spine to hold their density as oestrogen drops.', BaseB: 'Swings and single-leg work load the hips, where bone strength matters most later in life.',
    BuildA: 'Heavy squats and pogo hops: load and impact, the two things bone responds to best.', BuildB: 'Step-ups and split squats load each hip on its own. Good for bone and for balance.',
    PeakM: 'Even two heavy sets keep the bone signal going while the mileage peaks.', C: 'Swings add the quick, jolting load that bone responds to, without extra km.',
    Upper: 'Presses and rows load the wrists, arms and spine, common fracture sites later in life.', UpperB: 'Heavy rows and presses keep the upper spine and wrists strong for decades.' },
  life: { BaseA: 'Carry the shopping, the bags or the kids up the stairs without thinking about it.', Upper: 'Lift the suitcase into the overhead locker without a second thought.', UpperB: 'Strong arms and back make lifting kids, bags and furniture easy.',
    BuildA: 'Getting up off the floor, carrying, climbing: everyday things stay easy.', BuildB: 'Stairs, hills and carrying loads feel lighter.', BaseB: 'Strong hips protect your lower back when you lift and twist.', PeakM: 'Stay strong for everything outside running too.', TaperU: 'Nothing heavy. Just enough to keep the habit.' },
  energy: 'Lifting is one of the most reliable mood lifts there is, and it helps you sleep.',
};
function whyHtml(type) {
  const w0 = WHY[type]; if (!w0) return '';
  const trail = (S.settings.bRaces || []).find((r) => r.date >= today() && (+r.gain > 300 || /trail/i.test(r.name || '')));
  const swap = (x) => x.replace('{CLIMBS}', trail ? `the ${trail.name} climbs` : 'the hills').replace('{HILLS}', trail ? `the ${trail.name} hills` : 'hill running')
    .replace('{FRAME}', S.settings.owner ? 'The 40-year-old who obviously lifts.' : 'Look like you train.')
    .replace('{KIDS}', S.settings.owner ? 'on the rings and when you\'re throwing the kids around' : 'and under load');
  const st = S.settings; const half = (S.plan?.raceKm || st.raceKm || 42.2) < 30;
  const fem = st.sex === 'f' && !st.owner; const mot = st.motives?.length ? new Set(st.motives) : null;
  const bones = ['peri', 'post'].includes(st.stage) || mot?.has('bones');
  const race = (x) => half ? x.replace(/km 35/g, 'km 18').replace('about 40,000 landings in a marathon', 'about 20,000 landings in a half marathon') : x;
  let pts = w0.pts.map(([k, l]) => [k, race(swap(fem && k === 'Looks' && WHY_ALT.looks[type] ? WHY_ALT.looks[type] : l))]);
  if (fem) pts = pts.map(([k, l]) => [k, l.replace('Look like you train.', 'Strong, defined shoulders and arms.')]);
  // Swap in what this person said matters: bone health first, then "Looks" only if they picked it
  const bi = pts.findIndex(([k]) => k === 'Looks' && mot && !mot.has('looks'));
  if (bones && WHY_ALT.bones[type]) { const i = bi >= 0 ? bi : pts.findIndex(([k]) => k === 'Looks'); pts[i >= 0 ? i : pts.length - 1] = ['Bones', WHY_ALT.bones[type]]; }
  else if (bi >= 0) pts[bi] = mot.has('energy') ? ['Energy', WHY_ALT.energy] : ['Life', WHY_ALT.life[type] || WHY_ALT.life.BaseA];
  const w = { h: fem && WHY_ALT.head[type] ? WHY_ALT.head[type] : w0.h, pts };
  return `<div class="why"><div class="why-h">${esc(w.h)}</div>${w.pts.map(([k, l]) => `<div class="why-r"><span class="why-k">${esc(k)}</span><span>${esc(l)}</span></div>`).join('')}</div>`;
}
function strengthHtml(st0, prehab, niggleNote, date, hideTitle = false) {
  let h = '';
  const early = date && S.plan && date < addDays(S.plan.weeks[0].mon, 14);
  // Rebuild from the session type so improvements apply without regenerating the plan
  const st = st0 && st0.type ? { type: st0.type, ...((x) => x && { ...x, ex: lowImpact(x.ex) })(withRepAdj(strengthSession(st0.type, kbList(), S.loads, equip(), { phaseWeek: st0.phaseWeek }))) || st0 } : st0;
  if (st) h += `<div class="strength">${warmupHtml(strengthWarmup(st))}</div>`;
  if (st) h += `<div class="strength">${hideTitle ? '' : `<div class="st">${esc(st.title)}${st.mins ? ` <span class="muted small">· ~${st.mins} min</span>` : ''}</div>${whyHtml(st.type)}`}${early && !isLegFree(st.type) ? '<div class="note">First 2 weeks: do 2 sets of each leg exercise, not the full number. Soreness from new leg work wrecks the next run.</div>' : ''}${exRows(st.ex, true)}${date ? `<button class="btn ${S.sDone[date] ? '' : 'sec'}" data-sdone="${date}">${S.sDone[date] ? 'Strength done ✓' : 'Mark strength done'}</button>` : ''}</div>`;
  if (niggleNote) h += `<div class="note">${esc(niggleNote)}</div>`;
  return h;
}
function readinessChip(r) {
  if (!r) return '';
  const label = { green: 'Ready to train', amber: 'Go easier', red: 'Recovery day' }[r.level];
  return `<span class="chip ${r.level}"><span class="dot"></span>${label}</span>`;
}
function countdownText() {
  if (S.settings.noRace) { const b = (S.settings.bRaces || []).filter((r) => r.date >= today()).sort((a, c) => a.date.localeCompare(c.date))[0]; return b ? `${daysBetween(today(), b.date)} days to ${b.name || 'your race'}` : 'No race yet · building your base'; }
  if (!S.settings.raceDate) return '';
  const races = [...(S.settings.bRaces || []).map((r) => ({ ...r, b: true })), { date: S.settings.raceDate, name: raceName() }]
    .filter((r) => r.date && r.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  if (!races.length) return '';
  const n = races[0]; const name = n.b ? (n.name || 'B race') : (S.settings.raceShort || raceName());
  const days = daysBetween(today(), n.date);
  return days === 0 ? `${name}. Today.` : days === 1 ? `${name} tomorrow` : `${days} days to ${name}`;
}

// ---------- Cadence + post-run review ----------
function cadenceBaseline() {
  const v = S.activities.filter((a) => a.type === 'run' && a.cad && a.cad > 120 && a.date < (S.plan?.weeks[0].mon || today())).map((a) => a.cad).sort((a, b) => a - b);
  return v.length >= 3 ? v[Math.floor(v.length / 2)] : 153;
}
function cadenceTarget(date) {
  // +1 step/min every ~10 days from your baseline, capped at 162: small changes stick and don't overload anything
  const base = cadenceBaseline();
  const start = S.plan?.weeks[0].mon || today();
  return Math.min(162, Math.max(base, base + Math.floor(Math.max(0, daysBetween(start, date)) / 10)));
}
function runReview(a) {
  const d = dayFor(a.date);
  const kind = d?.kind || 'easy';
  const out = [];
  let good = 0, total = 0;
  const cap = kind === 'long' ? hrCaps().long : ['easy', 'rest', 'strength'].includes(kind) ? hrCaps().easy : null;
  if (cap && a.hr) {
    total++;
    if (a.hr <= cap) { good++; out.push(`✅ Heart rate ${a.hr} (cap ${cap}): that's genuinely easy. This is how fitness gets built without breaking you.`); }
    else if (a.hr <= cap + 6) out.push(`🟡 Heart rate ${a.hr}, just over the ${cap} cap. Slow the first 2 km and walk the steeper bits.`);
    else out.push(`🔴 Heart rate ${a.hr} vs ${cap} cap: this was a moderate run, not an easy one. Next time aim for about ${fmtPaceStr((a.sec / a.km) + 30)}/km or slower and walk the hills.`);
  } else if (a.hr && kind === 'quality') out.push(`Hard session: average HR ${a.hr}. Effort is what counts here, not pace.`);
  if (a.cad) {
    total++;
    const tgt = cadenceTarget(a.date);
    if (a.cad >= tgt) { good++; out.push(`✅ Cadence ${a.cad} steps/min (target ${tgt}).`); }
    else if (a.cad >= tgt - 3) out.push(`🟡 Cadence ${a.cad} (target ${tgt}). Close: think "quick, quiet feet".`);
    else out.push(`🔴 Cadence ${a.cad} (target ${tgt}). On your next easy run, use your watch's metronome set to ${tgt} for 3×2 min and match it. Shorter steps, same effort; don't force it.`);
  } else out.push('No cadence data on this run yet (sync again after the next run).');
  { const u = kind !== 'race' && underPlan(d, a); if (u) out.push(`Ran ${u.did} of ${u.plan} ${u.by} planned. Fine if life got in the way; just don't add it to the next run.`); }
  { const o = kind !== 'race' && overPlan(d, a); if (o) out.push(`Ran ${o.did} vs ${o.plan} ${o.by} planned. Extra ${o.by === 'min' ? 'time adds' : 'kilometres add'} up; stick to the plan, it's built to keep you healthy.`); }
  return { d, out, score: total ? good / total : null };
}
function reviewHtml() {
  const t = today();
  const runs = S.activities.filter((a) => a.type === 'run' && daysBetween(a.date, t) <= 1).sort((a, b) => b.date.localeCompare(a.date));
  if (!runs.length) return '';
  const a = runs[0]; const r = runReview(a);
  return `<h2>Last run</h2><div class="card"><div class="row between"><b>${esc(a.name || 'Run')}</b><span class="small muted">${fmtDate(a.date, { weekday: 'short' })}</span></div>
    <div class="small muted">${fmtRun(a)}${r.d?.title ? ' · planned: ' + esc(r.d.title) : ''}</div>
    <ul class="review">${r.out.map((x) => { const m = x.match(/^(✅|🟡|🔴)\s*/); const c = m ? { '✅': 'ok', '🟡': 'mid', '🔴': 'bad' }[m[1]] : ''; return `<li class="${c}">${esc(m ? x.slice(m[0].length) : x)}</li>`; }).join('')}</ul></div>`;
}
function cadenceChartHtml() {
  const t = today(); const mon = mondayOf(t);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(mon, -7 * (7 - i)));
  const vals = weeks.map((m) => { const c = S.activities.filter((a) => a.type === 'run' && a.cad && a.date >= m && a.date <= addDays(m, 6)).map((a) => a.cad); return c.length ? Math.round(c.reduce((p, q) => p + q, 0) / c.length) : null; });
  if (vals.filter(Boolean).length < 2) return `<h2>Cadence</h2><div class="card small muted">Sync Garmin to see your cadence trend.</div>`;
  const tgt = cadenceTarget(t); const lo = Math.min(...vals.filter(Boolean), tgt) - 3, hi = Math.max(...vals.filter(Boolean), tgt) + 2;
  return `<h2>Cadence · weekly average</h2><div class="card"><div class="small muted">Target now: <b>${tgt}</b> steps/min (rising ~1 every 10 days to ~160). Baseline ${cadenceBaseline()}.</div>
    <div class="bars">${vals.map((v, i) => `<div style="height:${v ? ((v - lo) / (hi - lo)) * 100 : 2}%;background:${v && v >= tgt ? 'var(--green)' : 'var(--blue)'}"><span>${v || '–'}</span></div>`).join('')}</div></div>`;
}

// ---------- Coach note ----------
function coachApi() {
  let fu = store.get('firstUse'); if (!fu) { fu = today(); store.set('firstUse', fu); }
  return { hr: hrCaps(), mpPace: S.plan ? fmtPaceStr(planPaces().mp) : '', raceKm: raceKm(), cadBase: S.activities.filter((a) => a.type === 'run' && a.cad > 120).length >= 3 ? cadenceBaseline() : null, detail: S.settings.coachDetail || 'more', seen: store.get('lessonSeen', {}), firstUse: fu, today: today(), addDays, daysBetween, dayFor, activities: S.activities, cadenceTarget, sDone: S.sDone, weights: S.weights, niggles: S.niggles, drinks: S.drinks, mobility: S.mobility, settings: S.settings };
}
// ---------- Run debrief ----------
function debriefFor(run, record = false) {
  if (!run || run.type !== 'run' || !run.km || !run.sec) return null;
  const prior = (S.dbHist.runs || []).filter((h) => h.date < run.date);
  const v = Object.assign({}, ...prior.map((h) => h.v || {}));
  const w = weekFor(run.date);
  const lastRun = w && !weekDays(w).some((x) => x.date > run.date && x.km > 0);
  const db = buildDebrief({
    run: { ...run, cad: runCad(run) }, plan: dayFor(run.date), splits: S.runDetail[run.id]?.splits || null, reps: S.runDetail[run.id]?.reps || null, detail: S.runDetail[run.id] || null, paces: S.plan ? planPaces() : null, maxHr: maxHrEst(), acts: S.activities, caps: hrCaps(), cadTarget: cadenceTarget(run.date),
    raceDate: S.settings.raceDate, raceName: raceName(), raceKm: raceKm(), birthday: S.settings.birthday || '', bRaces: (S.settings.bRaces || []).filter((b) => b.date),
    fuel: S.runFuel[run.date], wx: wxOf(run), hist: { runs: prior, v }, daysBetween, fmtDate, readiness: run.date === today() ? readiness(S.recovery)?.level : null,
    week: w && lastRun ? { phase: w.phase, n: w.week, actual: actualKm(w), planned: plannedKm(w), lastRun } : null,
  });
  if (record && db && !(S.dbHist.runs || []).some((h) => h.date === run.date)) {
    (S.dbHist.runs ||= []).push({ date: run.date, keys: db.keys, v: db.variants });
    S.dbHist.runs = S.dbHist.runs.slice(-12); store.set('dbHist', S.dbHist);
  }
  return db;
}
// One tap after a run: how hard did it feel (RPE 1–10)? Goes into the check-in next to the numbers.
const RPE_WORD = ['', 'very easy', 'easy', 'easy', 'comfortable', 'steady', 'somewhat hard', 'hard', 'very hard', 'near max', 'max'];
// Post-run log: effort 1–10 and pain 0–10, one tap each (carbs sit just below on long runs, pre-filled from the plan)
function rpeRow(runId) {
  const v = S.rpe[runId], p = S.runPain[runId];
  return `<div class="rpe" data-rpebox="${runId}"><div class="rpe-h"><b>How hard did it feel?</b><span>${v ? `${v}/10 · ${RPE_WORD[v]}` : 'tap 1–10'}</span></div>
    <div class="rpe-row">${Array.from({ length: 10 }, (_, i) => `<button class="${v === i + 1 ? 'on' : ''}" data-rpe="${runId}" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>
    <div class="rpe-h" style="margin-top:12px"><b>Any pain?</b><span>${p != null ? (p ? `${p}/10` : 'none') : 'tap 0–10'}</span></div>
    <div class="rpe-row mc-pain">${Array.from({ length: 11 }, (_, i) => `<button class="${p === i ? 'on' : ''}" data-rpain="${runId}" data-v="${i}">${i}</button>`).join('')}</div>
    ${p >= 4 ? '<div class="small muted" style="margin-top:8px">Log where in tomorrow\'s morning check. 4 or more makes the next 3 days easy.</div>' : ''}</div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rpe], [data-rpain]'); if (!b) return;
  const id = b.dataset.rpe || b.dataset.rpain;
  if (b.dataset.rpe) S.rpe[id] = +b.dataset.v; else S.runPain[id] = +b.dataset.v;
  save(); tap();
  document.querySelectorAll(`[data-rpebox="${id}"]`).forEach((box) => { box.outerHTML = rpeRow(id); });
});
// A planned strength day from the last 3 days that wasn't done and has no reason yet: ask once, one tap
const planDay = (date) => S.plan?.weeks.flatMap((w) => w.days).find((x) => x.date === date);
// The plan's rules changed since this plan was built: offer once to re-apply them to the remaining weeks.
// Same start date and starting fitness as the original, so phases and taper stay put; past weeks and your day changes are kept.
function planRulesHtml() {
  if (!S.plan || (S.plan.rules || 1) >= PLAN_RULES || S.settings.rulesSeen === PLAN_RULES || !S.plan.inputs) return '';
  return `<section class="card miss-q"><b>Plan update available</b><div class="small muted" style="margin-top:4px">Midweek runs now grow (easy km around Friday's then Monday's club run, to about 25 km midweek), sprints move to Friday, weekly jumps are capped at 15%, and the long run after Two Bays starts at 25 km. Peak weeks reach about 55 km. Your past weeks, logged runs and day changes stay as they are.</div>
    <div class="btns" style="margin-top:10px"><button class="btn" id="rulesGo">Update my remaining weeks</button><button class="btn ghost" id="rulesNo">Not now</button></div></section>`;
}
function applyPlanRules() {
  const old = S.plan; const keepTo = mondayOf(today());
  const fresh = generatePlan(settingsForPlan(), old.inputs.fitness, old.start);
  const past = old.weeks.filter((w) => w.mon < keepTo);
  fresh.weeks = past.concat(fresh.weeks.filter((w) => w.mon >= keepTo)).map((w, i) => ({ ...w, week: i + 1 }));
  fresh.start = old.start;
  // Saved day changes from this week on: where only the strength was moved (the run is the old plan's run), take the new
  // run and keep the strength placement. Where you changed the run itself, your change stays as it is.
  const oldDay = (dt) => old.weeks.flatMap((w) => w.days).find((x) => x.date === dt);
  const newDay = (dt) => fresh.weeks.flatMap((w) => w.days).find((x) => x.date === dt);
  Object.entries(S.overrides).forEach(([dt, ov]) => {
    if (dt < keepTo) return; const o = oldDay(dt), n = newDay(dt); if (!o || !n) return;
    if (ov.kind === o.kind && ov.title === o.title && (ov.km || 0) === (o.km || 0)) {
      const merged = { ...n, strength: ov.strength, prehab: ov.prehab };
      if (JSON.stringify(merged.strength || null) === JSON.stringify(n.strength || null) && !!merged.prehab === !!n.prehab) delete S.overrides[dt]; else S.overrides[dt] = merged;
    }
  });
  S.plan = fresh; S.settings.rulesSeen = PLAN_RULES; save();
}
document.addEventListener('click', (e) => {
  if (e.target.closest('#rulesGo')) { try { applyPlanRules(); toast('Plan updated from this week on'); render(); } catch (err) { toast(err.message, 5000); } }
  if (e.target.closest('#rulesNo')) { S.settings.rulesSeen = PLAN_RULES; save(); render(); toast('You can rebuild any time in Settings'); }
});
function missedStrengthHtml() {
  const t = today();
  // A planned run with nothing logged that day comes first
  const rd = [1, 2, 3].map((k) => addDays(t, -k)).find((dt) => { const d = dayFor(dt); return d?.km > 0 && d.kind !== 'race' && !S.activities.some((a) => a.type === 'run' && a.date === dt) && !S.missWhy['r:' + dt] && dt >= (S.plan?.weeks[0]?.mon || dt); });
  if (rd) { const d = dayFor(rd); return `<section class="card miss-q"><div class="small muted">${fmtDate(rd, { weekday: 'long' })}'s run (${esc(d.title)}, ${amt(d)}) wasn't logged. What happened?</div>
    <div class="chips" style="margin-top:8px">${['sick', 'time', 'tired', 'skipped'].map((k) => `<button class="chip" data-misswhy="r:${rd}" data-k="${k}">${WHY_MISS[k][0].toUpperCase() + WHY_MISS[k].slice(1)}</button>`).join('')}</div><div class="small muted" style="margin-top:8px">Ran it without the watch? Add it in Garmin Connect and it'll appear here.</div></section>`; }
  const date = [1, 2, 3].map((k) => addDays(t, -k)).find((dt) => (planDay(dt)?.strength || dayFor(dt)?.strength) && !S.sDone[dt] && !strengthOnDate(S.activities, dt) && !S.missWhy[dt] && dt >= (S.plan?.weeks[0]?.mon || dt));
  if (!date) return '';
  const st = dayFor(date)?.strength || planDay(date)?.strength;
  return `<section class="card miss-q"><div class="small muted">${fmtDate(date, { weekday: 'long' })}'s strength (${esc(st?.title || 'strength')}) wasn't logged. What happened?</div>
    <div class="chips" style="margin-top:8px">${['sick', 'time', 'tired', 'skipped'].map((k) => `<button class="chip" data-misswhy="${date}" data-k="${k}">${WHY_MISS[k][0].toUpperCase() + WHY_MISS[k].slice(1)}</button>`).join('')}<button class="chip" data-didit="${date}">I did it</button></div></section>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-misswhy]'); const d = e.target.closest('[data-didit]');
  if (b) { S.missWhy[b.dataset.misswhy] = b.dataset.k; save(); render(); toast('Noted for your check-in'); }
  if (d) { S.sDone[d.dataset.didit] = true; save(); render(); toast('Marked done'); }
});
function fuelChips(date) {
  // Log exactly what went in, so carbs per hour can be tracked toward 60 g. Starts from the plan's amounts.
  const f = S.fuelLog[date]; const pd = dayFor(date); const plan = runFuel(pd) || {};
  const gels = f?.gels ?? plan.gels ?? 0, dg = f ? loggedDrinkG(f) : (plan.diy ? drinkG() : 0);
  const run = S.activities.find((a) => a.date === date && a.type === 'run' && a.km >= 10);
  const g = gels * gelG() + dg; const ph = run ? Math.round(g / ((run.moving || run.sec) / 3600)) : null;
  const step = (k, v, l) => `<div class="fl-step"><span>${l}</span><button class="pb" data-fl="${k}" data-dv="-1" data-rdate="${date}">−</button><b>${v}</b><button class="pb" data-fl="${k}" data-dv="1" data-rdate="${date}">+</button></div>`;
  return `<div class="db-fuel fl"><div class="fl-h"><span>What did you take?</span>${ph != null ? `<b class="fl-ph">${ph} g/hr</b>` : ''}</div>${step('gels', gels, `Gels (${gelG()} g)`)}${step('drinkG', `${dg} g`, 'Sugar in your drink')}
    ${f ? '<div class="small muted">Logged. Adjust any time.</div>' : `<button class="btn ghost sm" data-flsave="${date}" data-g="${gels}" data-dk="${dg}">That's right</button>`}</div>`;
}
// The chart changes with the run: easy runs show heart rate against the cap (the brief), paced runs show pace on an honest scale.
// One row per effort (hill climbs or session reps): a horizontal bar for speed, the number that matters written next to it
function barsChart(db) {
  const B = db.bars; const rp = B?.items || []; if (rp.length < 2) return '';
  const vs = rp.map((r) => r.v); const hi = Math.max(...vs, ...(B.band ? [B.band[1]] : [])), lo = Math.min(...vs) * 0.6;
  const pct = (v) => Math.max(18, Math.round(100 * (v - lo) / (hi - lo)));
  const best = vs.indexOf(Math.max(...vs));
  const col = (r, i) => (B.band ? (r.v >= B.band[0] * 0.99 && r.v <= B.band[1] * 1.01 ? 'var(--done)' : 'var(--warn)') : i === best ? 'var(--act)' : 'color-mix(in srgb, var(--act) 55%, var(--panel2))');
  const rows = rp.map((r, i) => `<div class="rb-row"><span class="rb-n">${i + 1}</span><div class="rb-track"><div class="rb-bar" style="width:${pct(r.v)}%;background:${col(r, i)}"></div></div>
    <div class="rb-v"><b>${esc(r.lab)}</b><span>${[r.sub ? esc(r.sub) : '', r.hr ? `<i class="rb-hr">♥</i> ${r.hr}` : ''].filter(Boolean).join(' · ')}</span></div></div>`).join('');
  return `<div class="db-chart"><div class="db-ck"><span>${esc(B.title)}</span></div><div class="rb">${rows}</div>${B.note ? `<p class="db-cap">${esc(B.note)}${rp.some((r) => r.hr) ? ` <i class="rb-hr">♥</i> ${esc(B.hrLabel.toLowerCase())}.` : ''}</p>` : ''}</div>`;
}
function splitsChart(db) {
  if (db.bars) return barsChart(db);
  if (db.hill) return '';
  const sp = db.splits; if (!sp || sp.length < 2) return '';
  const W = 340, H = 150, top = 14, bot = 22, ih = H - top - bot;
  const n = sp.length, gap = 4, bw = (W - gap * (n - 1)) / n, cx = (i) => i * (bw + gap) + bw / 2;
  const P = (x) => x.sec / x.d; const fp = (sec) => fmtPaceStr(sec);
  let el = 0; const elev = sp.map((x) => (el += (x.gain || 0) - (x.loss || 0)));
  const eLo = Math.min(0, ...elev), eHi = Math.max(1, ...elev), hasHills = sp.some((x) => (x.gain || 0) >= 10);
  const hills = hasHills ? `<path d="M0 ${H - bot} ${elev.map((e, i) => `L${cx(i).toFixed(1)} ${(H - bot - 6 - (ih * 0.3) * (e - eLo) / (eHi - eLo)).toFixed(1)}`).join(' ')} L${W} ${H - bot} Z" fill="var(--line)" opacity=".55"/>` : '';
  const labels = sp.map((x, i) => (n <= 10 || (i + 1) % (n > 20 ? 5 : 2) === 0 || i === 0 ? `<text x="${cx(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--muted)">${i + 1}</text>` : '')).join('');
  const slowI = sp.reduce((m, x, i) => (x.d >= 0.9 && P(x) > P(sp[m]) ? i : m), 0), fastI = sp.reduce((m, x, i) => (x.d >= 0.9 && P(x) < P(sp[m]) ? i : m), 0);
  const easy = ['easy', 'rest', 'strength'].includes(db.kind) && sp.filter((x) => x.hr).length >= 2;
  let svg, title, caption;
  if (easy) {
    const hrs = sp.map((x) => x.hr || null), have = hrs.filter(Boolean), cap = db.cap;
    const lo = Math.min(cap - 15, ...have) - 2, hi = Math.max(cap + 4, ...have) + 2, y = (v) => top + ih * (1 - (v - lo) / (hi - lo));
    const pts = hrs.map((v, i) => (v ? [cx(i), y(v), v] : null)).filter(Boolean);
    const over = sp.map((x, i) => (x.hr > cap ? i + 1 : null)).filter(Boolean);
    svg = `${hills}<line x1="0" x2="${W}" y1="${y(cap).toFixed(1)}" y2="${y(cap).toFixed(1)}" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="5 4"/>
      <text x="${W - 2}" y="${(y(cap) - 5).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--warn)">${cap} cap</text>
      <polyline fill="none" stroke="var(--done)" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>
      ${pts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="${p[2] > cap ? 'var(--warn)' : 'var(--done)'}"/>`).join('')}${labels}`;
    title = 'Heart rate per km';
    const hrLo = Math.min(...have), hrHi = Math.max(...have);
    const climbSlow = (sp[slowI].gain || 0) >= 12;
    caption = over.length
      ? `Over your ${cap} cap on km ${over.join(', ')}${over.every((k) => (sp[k - 1].gain || 0) >= 12) ? ', all on climbs. Walk the steep bits next time' : '. Ease off sooner when it creeps up'}.`
      : `Heart rate held ${hrLo}–${hrHi}, under your ${cap} cap the whole way.${climbSlow ? ` Your pace dropped on the km ${slowI + 1} climb (${fp(P(sp[slowI]))}) to keep it there, which is exactly right.` : hasHills ? ' Shaded area: the hills.' : ''}`;
  } else {
    // Speed bars on a fair baseline (85% of slowest speed), so small differences don't look dramatic
    const spd = sp.map((x) => 1000 / P(x)), base = Math.min(...spd) * 0.85, sHi = Math.max(...spd);
    const bars = sp.map((x, i) => { const h = ih * (spd[i] - base) / (sHi - base); return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(H - bot - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="var(--blue)" opacity=".55"/>`; }).join('');
    const have = sp.filter((x) => x.hr); let hrLine = '';
    if (have.length >= 2) { const lo = Math.min(...have.map((x) => x.hr)) - 4, hi = Math.max(...have.map((x) => x.hr)) + 4; const y = (v) => top + ih * (1 - (v - lo) / (hi - lo));
      hrLine = `<polyline fill="none" stroke="var(--act)" stroke-width="2.5" stroke-linejoin="round" points="${sp.map((x, i) => (x.hr ? `${cx(i).toFixed(1)},${y(x.hr).toFixed(1)}` : '')).filter(Boolean).join(' ')}"/>`; }
    svg = `${hills}${bars}${hrLine}${labels}`;
    title = `Pace per km${have.length >= 2 ? ' <span class="db-leg"><i style="background:var(--blue)"></i>pace <i style="background:var(--act)"></i>heart rate</span>' : ''}`;
    const half = Math.floor(n / 2), avgP = (a) => a.reduce((s, x) => s + x.sec, 0) / a.reduce((s, x) => s + x.d, 0);
    const diff = Math.round(avgP(sp.slice(half)) - avgP(sp.slice(0, half)));
    const hrA = (a) => { const h = a.filter((x) => x.hr); return h.length ? h.reduce((s, x) => s + x.hr, 0) / h.length : null; };
    const hrUp = hrA(sp.slice(half)) && hrA(sp.slice(0, half)) ? Math.round(hrA(sp.slice(half)) - hrA(sp.slice(0, half))) : null;
    const full = sp.filter((x) => x.d >= 0.9).map(P), spread = full.length ? Math.round(Math.max(...full) - Math.min(...full)) : 0;
    caption = diff <= -5 ? `Second half ${-diff} s/km quicker than the first: a negative split${hrUp != null && hrUp < 5 ? ', with heart rate barely moving' : ''}.`
      : diff >= 12 ? `You slowed ${diff} s/km after halfway${hrUp >= 5 ? ` while heart rate rose ${hrUp} beats: the tank was running low` : (sp[slowI].gain || 0) >= 15 ? `, mostly on the climbs` : ''}.`
        : `Steady: every km within ${spread} s${hrUp != null ? `, heart rate ${hrUp >= 5 ? `up ${hrUp} beats by the end` : 'flat throughout'}` : ''}.${(sp[slowI].gain || 0) >= 15 ? ` Slowest was the km ${slowI + 1} climb.` : ''}`;
  }
  if (db.work) caption = `Per-km splits for the whole run, warm-up and cool-down included. The quicker bars are the ${db.work.name} ${db.work.type === 'reps' ? 'reps' : 'block'}.`;
  return `<div class="db-chart"><div class="db-ck"><span>${title}</span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="none">${svg}</svg>
    <p class="db-cap">${esc(caption)}</p></div>
    <details class="p-more db-tbl"><summary>${icon('list', 15)} Km splits</summary><table><tr><th>Km</th><th>Pace</th><th>HR</th><th>Elev</th></tr>${sp.map((x, i) => `<tr><td>${i + 1}${x.d < 0.9 ? ` <span class="muted">(${x.d})</span>` : ''}</td><td>${fp(P(x))}</td><td>${x.hr || '–'}</td><td>${x.gain || x.loss ? `+${x.gain || 0}/−${x.loss || 0}` : '–'}</td></tr>`).join('')}</table></details>`;
}
function debriefSheet(runId) {
  const run = S.activities.find((a) => a.id === runId); const db = debriefFor(run); if (!db) return;
  const moving = run.moving || run.sec; const st = Object.fromEntries(db.stats);
  const easyRun = ['easy', 'rest', 'strength'].includes(db.kind); const te = parseFloat(st['Aerobic TE']);
  const minor = [['Climbing', st.Climbing], ['Steps / min', st.Cadence && st.Cadence.replace(' spm', '')], ['Max HR', !easyRun && run.maxHr], ['HR rise, 2nd half', st['HR drift']], ['Flat-ground pace', st['Hill-adjusted'] && st['Hill-adjusted'].replace('/km', '')], ['Training effect', st['Aerobic TE'] && (!easyRun || te >= 3.5) && st['Aerobic TE'] + ' / 5'], ['Temp', st.Temp && (!easyRun || parseFloat(st.Temp) >= 20) && st.Temp]].filter(([, v]) => v).slice(0, easyRun ? 3 : 6);
  if (db.hill || db.work) for (let i = minor.length - 1; i >= 0; i--) if (['Steps / min', 'Flat-ground pace', 'HR rise, 2nd half'].includes(minor[i][0])) minor.splice(i, 1);
  const items = db.all.filter((x) => !x.ctx && x.long && x.k !== 'fuel-ask');
  const groups = [['good', 'What went well', 'check'], ['warn', 'To work on', 'triangle-alert'], ['info', 'Worth knowing', 'info']]
    .map(([tag, title, ic]) => ({ title, ic, tag, list: items.filter((x) => x.tag === tag) })).filter((g) => g.list.length);
  const f = S.runFuel[run.date]; const showFuel = db.askFuel || f;
  const noSplits = !db.splits.length && run.src === 'garmin';
  sheet(`<div class="db-kick">${icon('chart-line', 14)} Run debrief · ${fmtDate(run.date, { weekday: 'short', day: 'numeric', month: 'short' })}${run.start ? ' · ' + run.start : ''}</div>
    <div class="db-v">${esc(db.verdict)}</div>
    <div class="db-hero"><div class="db-big">${db.hill ? `${Math.round(Math.max(moving, run.elapsed || 0) / 60)}<span>min</span>` : `${run.km}<span>km</span>`}</div>
      <div class="db-sub">${db.hill ? `<span>${run.km} km</span>${(db.reps || []).length >= 3 ? `<span>${db.reps.length} reps</span>` : ''}` : `<span>${Math.floor(moving / 3600) ? `${Math.floor(moving / 3600)}:${String(Math.floor(moving % 3600 / 60)).padStart(2, '0')} h` : `${Math.round(moving / 60)} min`}</span><span>${db.workPace ? `${fmtPaceStr(db.workPace)}/km ${db.work.type === 'reps' ? 'reps' : 'block'}` : `${fmtPaceStr(moving / run.km)}/km`}</span>`}${run.hr ? `<span>${icon('heart-pulse', 14)} ${run.hr}</span>` : ''}</div></div>
    ${minor.length ? `<div class="db-grid">${minor.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>` : ''}
    ${splitsChart(db)}
    ${db.fix ? `<div class="db-next"><div class="db-next-k">${icon('flag', 14)} ${db.hill || db.work ? 'Next time' : 'Next run'}</div><p>${esc(db.fix)}</p></div>` : ''}
    ${groups.map((g) => `<div class="db-group ${g.tag}"><h4>${g.title}</h4>${g.list.map((x) => `<div class="db-item"><span class="db-ic">${icon(g.ic, 14)}</span><div><b>${esc(x.h || x.sec)}</b><p>${esc(x.long)}</p></div></div>`).join('')}</div>`).join('')}
    ${rpeRow(run.id)}
    ${showFuel ? fuelChips(run.date) : ''}
    <button class="btn ghost db-share" id="dbShare">${icon('share', 16)} Share this debrief</button>
    ${noSplits ? `<div class="db-foot">${S.runDetail[run.id]?.fail ? `Per-km detail hasn't come through from Garmin, so this read uses the summary only. It retries by itself, or fetch it now.${S.runDetail[run.id].err ? `<div class="small muted" style="margin-top:4px;user-select:text">Garmin said: ${esc(S.runDetail[run.id].err)}</div>` : ''}` : 'Per-km splits, pacing and heart-rate drift appear after the next Garmin sync.'}
      ${run.src === 'garmin' && store.get('garminKey') ? `<button class="btn ghost" id="dbRefetch" style="margin-top:10px">${icon('refresh-cw', 16)} Fetch per-km detail now</button>` : ''}</div>` : run.src === 'garmin' && store.get('garminKey') ? `<div class="db-foot"><button class="btn ghost" id="dbRefetch">${icon('refresh-cw', 16)} Re-read this run from Garmin</button></div>` : ''}`);
  bindFuelChips(() => debriefSheet(runId));
  $('#dbRefetch')?.addEventListener('click', async (e) => {
      const b = e.currentTarget; b.disabled = true; b.innerHTML = `${icon('refresh-cw', 16)} Fetching…`;
      try { const r = await fetchRunDetail(run.id, structured(dayFor(run.date)), capFor(run), run.gids || []); S.runDetail[run.id] = { ...r, at: Date.now() }; save(); debriefSheet(run.id); toast(noSplits ? 'Per-km detail added' : 'Re-read from Garmin'); }
      catch (err) { S.runDetail[run.id] = { fail: true, tries: (S.runDetail[run.id]?.tries || 0) + 1, at: Date.now(), err: String(err.message).slice(0, 120) }; save(); debriefSheet(run.id); toast('Garmin still isn\'t sharing it. Details below.', 4000); }
    });
    $('#dbShare')?.addEventListener('click', async () => {
    const pd = dayFor(run.date); const ttl = /long/i.test(pd?.kind || '') || run.km >= 15 ? 'Long run' : pd?.title && pd.km ? pd.title.replace(/\s*\(.*\)$/, '') : 'Run';
    const data = { verdict: db.verdict, title: ttl, date: fmtDate(run.date, { weekday: 'short', day: 'numeric', month: 'short' }), km: run.km,
      time: Math.floor(moving / 3600) ? `${Math.floor(moving / 3600)}:${String(Math.floor(moving % 3600 / 60)).padStart(2, '0')}` : `${Math.round(moving / 60)} min`, pace: `${fmtPaceStr(db.workPace || moving / run.km)}/km`, paceLabel: db.workPace ? (db.work.type === 'reps' ? 'Rep pace' : 'Block pace') : null, work: !!db.work, hr: run.hr,
      splits: db.splits, hill: db.hill, reps: db.reps, bars: db.bars, mins: Math.round(Math.max(moving, run.elapsed || 0) / 60), next: db.fix || '', groups: groups.map((g) => ({ title: g.title, tag: g.tag, list: g.list.map((x) => ({ h: x.h || x.sec, long: x.long })) })),
      points: [...db.short.map((x) => x.short), ...items.filter((x) => x.tag === 'good').map((x) => x.h)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3) };
    try { await sharePicker(data, `run-${run.date}`); } catch (e) { toast('Couldn\'t share: ' + (e.message || 'unknown')); }
  });
}
function bindFuelChips(after) {
  const sync = (date) => { const f = S.fuelLog[date]; const plan = runFuel(dayFor(date)) || {}; const want = (plan.gels || 0) * gelG() + (plan.diy ? drinkG() : 0); const got = (f.gels || 0) * gelG() + loggedDrinkG(f); S.runFuel[date] = got === 0 ? 'none' : got >= want * 0.9 ? 'all' : 'some'; };
  document.querySelectorAll('[data-fl]').forEach((b) => b.addEventListener('click', () => { const d = b.dataset.rdate; const plan = runFuel(dayFor(d)) || {};
    const f = (S.fuelLog[d] ||= { gels: plan.gels || 0, drinkG: plan.diy ? drinkG() : 0 });
    if (f.drinkG == null) { f.drinkG = loggedDrinkG(f); delete f.drinks; }
    // Drink sugar steps in 5 g; gels in ones
    if (b.dataset.fl === 'drinkG') f.drinkG = f.drinkG === 0 && +b.dataset.dv > 0 ? drinkG() : Math.max(0, Math.min(300, f.drinkG + 5 * +b.dataset.dv)); else f[b.dataset.fl] = Math.max(0, Math.min(12, (f[b.dataset.fl] || 0) + +b.dataset.dv)); sync(d); save(); after(); }));
  document.querySelectorAll('[data-flsave]').forEach((b) => b.addEventListener('click', () => { const d = b.dataset.flsave; S.fuelLog[d] = { gels: +b.dataset.g, drinkG: +b.dataset.dk }; sync(d); save(); after(); }));
  document.querySelectorAll('[data-rfuel]').forEach((b) => b.addEventListener('click', () => { S.runFuel[b.dataset.rdate] = b.dataset.rfuel; save(); after(); }));
}
// Weather for each run: the actual temperature and dew point at its start point and hours, from Open-Meteo
// (free, no account; national weather-model data). Location is rounded to about 1 km before it's sent.
async function syncWeather(log = () => {}) {
  const want = S.activities.filter((a) => a.type === 'run' && a.lat != null && a.lon != null && a.startUtc && !S.runWx[a.id] && daysBetween(a.date, today()) <= 60 && daysBetween(a.date, today()) >= 0).slice(0, 8);
  for (const a of want) {
    try {
      const day = a.startUtc.slice(0, 10);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${a.lat}&longitude=${a.lon}&hourly=temperature_2m,dew_point_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m&timezone=GMT&start_date=${addDays(day, -1)}&end_date=${addDays(day, 1)}`;
      let r = await fetch(url);
      if (!r.ok) r = await fetch(url.replace(/&start_date=[^&]+&end_date=[^&]+/, `&past_days=${Math.min(92, daysBetween(day, today()) + 2)}&forecast_days=1`)); // fallback form
      if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); const h = j.hourly; if (!h?.time) throw new Error('no data');
      const t0 = new Date(a.startUtc).getTime(), t1 = t0 + (a.sec || 3600) * 1000;
      const idx = h.time.map((x, i) => [new Date(x + ':00Z').getTime(), i]).filter(([t]) => t >= t0 - 1800e3 && t <= t1 + 1800e3).map(([, i]) => i);
      if (!idx.length) throw new Error('no hours');
      const avg = (k) => Math.round(idx.reduce((s2, i) => s2 + (h[k][i] ?? 0), 0) / idx.length * 10) / 10;
      S.runWx[a.id] = { t: avg('temperature_2m'), dp: avg('dew_point_2m'), rh: Math.round(avg('relative_humidity_2m')), feels: avg('apparent_temperature'), wind: Math.round(avg('wind_speed_10m')) };
    } catch (e) { log('Weather unavailable: ' + e.message); S.runWx[a.id] = { fail: true, at: Date.now() }; }
  }
  Object.keys(S.runWx).forEach((k) => { if (S.runWx[k].fail && Date.now() - S.runWx[k].at > 864e5) delete S.runWx[k]; });
  save();
}
const wxOf = (a) => { const w = S.runWx[a?.id]; return w && !w.fail ? w : null; };
// First half vs second half from the per-km splits: pace, heart rate and aerobic decoupling (Pa:HR)
function halvesOf(a) {
  const sp = (S.runDetail[a?.id]?.splits || []).filter((x) => x.sec > 0 && x.d > 0); if (sp.length < 4) return null;
  const tot = sp.reduce((s2, x) => s2 + x.d, 0); let acc = 0; const H = [{ d: 0, sec: 0, hrs: 0 }, { d: 0, sec: 0, hrs: 0 }];
  sp.forEach((x) => { const h = acc + x.d / 2 < tot / 2 ? H[0] : H[1]; h.d += x.d; h.sec += x.sec; h.gain = (h.gain || 0) + (x.gain || 0); h.hrs += (x.hr || 0) * x.sec; h.cads = (h.cads || 0) + (x.cad || 0) * x.sec; h.cs = (h.cs || 0) + (x.cad ? x.sec : 0); acc += x.d; });
  const f = H.map((h) => ({ pace: h.sec / h.d, hr: h.hrs ? h.hrs / h.sec : null, cad: h.cs ? Math.round(h.cads / h.cs) : null, gain: Math.round(h.gain || 0) }));
  const dec = f[0].hr && f[1].hr ? (((f[1].hr * f[1].pace) / (f[0].hr * f[0].pace)) - 1) * 100 : null;
  return { a: f[0], b: f[1], dec: dec == null ? null : Math.round(dec * 10) / 10 };
}
// Carbs per hour on long runs, from what you logged (gels + bottles of your drink mix)
function carbsPerHour(a) { const f = S.fuelLog[a?.date]; if (!f || !a?.sec) return null; const g = (f.gels || 0) * gelG() + loggedDrinkG(f); return { g, perH: Math.round(g / ((a.moving || a.sec) / 3600)) }; }
// The heart-rate cap a run was meant to stay under (easy or long), or null for sessions without one
// One-time: runs that failed while Garmin's details route was down get fetched again (now via the TCX fallback)
if (store.get('detailRetryV') == null || store.get('detailRetryV') < 3) { Object.keys(S.runDetail).forEach((k) => { if (S.runDetail[k]?.fail) delete S.runDetail[k]; }); store.set('runDetail', S.runDetail); store.set('detailRetryV', 3); }
// One-time: turn on the alcohol-free year, starting the day after the last logged drink (editable in Settings → Habits)
if (!S.settings.afYear && !store.get('afYearSet')) { const lastWet = Object.keys(S.drinks || {}).filter((d) => S.drinks[d] > 0).sort().pop(); if (lastWet && lastWet >= '2026-12-01') { S.settings.afYear = { start: addDays(lastWet, 1) }; store.set('settings', S.settings); } store.set('afYearSet', 1); }
// v4: re-read the last 3 weeks so hill reps use the new climb finder
if (store.get('detailRetryV') < 4) { const cut = Date.now() - 21 * 864e5; (S.activities || []).forEach((r) => { if (new Date(r.date).getTime() >= cut) delete S.runDetail[r.id]; }); store.set('runDetail', S.runDetail); store.set('detailRetryV', 4); }
function capFor(a) { const d = dayFor(a.date); if (!d || !['easy', 'long'].includes(d.kind) || /hill repeats/i.test(d.title || '')) return null; const c = hrCaps(); return d.kind === 'long' ? c.long : c.easy; }
// Share of a run's time above its cap, overall and by half, from the stored heart-rate histogram
function timeAbove(a) {
  const h = S.runDetail[a.id]?.hr; const cap = capFor(a); if (!h || !cap) return null;
  const sumH = (H, f) => Object.entries(H).reduce((t, [b, s]) => t + (f(+b) ? s : 0), 0);
  const tot1 = sumH(h.h1, () => true), tot2 = sumH(h.h2, () => true); const o1 = sumH(h.h1, (b) => b > cap), o2 = sumH(h.h2, (b) => b > cap);
  if (tot1 + tot2 < 300) return null;
  return { cap, pct: Math.round((o1 + o2) / (tot1 + tot2) * 100), p1: tot1 ? Math.round(o1 / tot1 * 100) : 0, p2: tot2 ? Math.round(o2 / tot2 * 100) : 0, longest: h.cap === cap ? h.longest : null };
}
// Garmin often hasn't finished processing a run right after upload: retry soon (15 min, then 30, 60…), daily after 6 tries
const retryGap = (r) => ((r.tries || 1) >= 6 ? 864e5 : 15 * 60e3 * 2 ** Math.max(0, (r.tries || 1) - 1));
async function syncRunDetails(log = () => {}) {
  const want = S.activities.filter((a) => a.src === 'garmin' && a.type === 'run' && a.km >= 2 && daysBetween(a.date, today()) <= 21
    && (!S.runDetail[a.id] || (S.runDetail[a.id].fail && Date.now() - S.runDetail[a.id].at > retryGap(S.runDetail[a.id]))
      // hill sessions fetched before rep detection existed: fetch once more to find the reps
      || (S.runDetail[a.id].src === 'series' && !('reps' in S.runDetail[a.id]) && /hill repeats/i.test(dayFor(a.date)?.title || ''))
      // structured sessions fetched before effort detection existed: fetch once more for the series and laps
      || (S.runDetail[a.id].src === 'series' && !('ser' in S.runDetail[a.id]) && structured(dayFor(a.date)))
      // runs from the last 2 weeks fetched before time-above-cap existed: fetch once more for the heart-rate detail
      || (S.runDetail[a.id].src === 'series' && !('hr' in S.runDetail[a.id]) && daysBetween(a.date, today()) <= 14))).slice(0, 8);
  for (const a of want) {
    const tries = (S.runDetail[a.id]?.tries || 0) + 1;
    try { const r = await fetchRunDetail(a.id, structured(dayFor(a.date)), capFor(a), a.gids || []); S.runDetail[a.id] = r ? { ...r, at: Date.now() } : { fail: true, tries, at: Date.now() }; }
    catch (e) { S.runDetail[a.id] = { fail: true, tries, at: Date.now(), err: String(e.message).slice(0, 120) }; log('Splits unavailable: ' + e.message); }
  }
  // keep storage small: drop detail older than 120 days
  const ids = new Set(S.activities.filter((a) => daysBetween(a.date, today()) <= 120).map((a) => a.id));
  Object.keys(S.runDetail).forEach((k) => { if (!ids.has(k)) delete S.runDetail[k]; });
  if (want.length) save();
}
// ---------- Recovery: one Coach card from HRV, resting HR and sleep ----------
function recoveryNow() {
  const t = today();
  (S.recovery?.sleep || []).forEach((n) => { if (n.date && n.hours && !S.sleepNights[n.date]) S.sleepNights[n.date] = { hours: n.hours, score: n.score }; });
  const last = (S.recovery?.hrv || []).slice(-1)[0];
  const bRace = (S.settings.bRaces || []).filter((r) => r.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0];
  return recoveryRead({ t, addDays, daysBetween, fmtDate, hrvHist: S.hrvHist, hrvBase: last?.base, hrvStatus: last?.date === t ? last.status : null, rhrHist: S.rhrHist, sleepNights: S.sleepNights,
    acts: S.activities, drinks: S.drinks, unwell: S.unwell, missWhy: S.missWhy, pauses: S.pauses, niggles: S.niggles, rpe: S.rpe, dayFor, bRace: bRace ? { date: bRace.date, name: bRace.name || 'your B race' } : null });
}
function recTrendHtml(R) {
  const T = R.trend; const lbl = T.days.map((d) => fmtDate(d, { weekday: 'short' }));
  const W = 320, H = 90, xs = (i) => 14 + i * (W - 28) / 6;
  const days = `<div class="rs-d">${lbl.map((l) => `<span>${l}</span>`).join('')}</div>`;
  const line = (vals, band, col, unit, lowBad) => {
    const have = vals.filter((v) => v != null); if (have.length < 2) return '<p class="small muted">Not enough nights yet.</p>';
    const lo = Math.min(...have, ...(band || [])) - 4, hi = Math.max(...have, ...(band || [])) + 4, y = (v) => 10 + (H - 20) * (1 - (v - lo) / (hi - lo));
    const pts = vals.map((v, i) => (v == null ? null : [xs(i), y(v), v])).filter(Boolean); const lastP = pts[pts.length - 1];
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${band ? `<rect x="0" y="${y(band[1]).toFixed(1)}" width="${W}" height="${(y(band[0]) - y(band[1])).toFixed(1)}" rx="6" fill="var(--done)" opacity=".16"/>` : ''}
      <polyline fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>
      ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 5 : 3.5}" fill="${lowBad && band && p[2] < band[0] ? 'var(--warn)' : col}"/>`).join('')}
      <text x="${(lastP[0] - 9).toFixed(1)}" y="${(lastP[1] - 9).toFixed(1)}" text-anchor="end" font-size="12" font-weight="700" fill="var(--text)">${lastP[2]} ${unit}</text></svg>${days}`;
  };
  const sl = T.sleep, max = Math.max(9, ...sl.filter(Boolean)), bw = (W - 6 * 8) / 7, yb = (v) => 10 + (H - 14) * (1 - v / max);
  const bars = sl.some(Boolean) ? `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${yb(7.5).toFixed(1)}" y2="${yb(7.5).toFixed(1)}" stroke="var(--muted)" stroke-dasharray="4 4"/>${sl.map((v, i) => (v ? `<rect x="${(i * (bw + 8)).toFixed(1)}" y="${yb(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - 4 - yb(v)).toFixed(1)}" rx="4" fill="${v >= 7.5 ? 'var(--blue)' : 'color-mix(in srgb, var(--blue) 45%, var(--panel2))'}"/>` : '')).join('')}</svg>${days}` : '<p class="small muted">No sleep data yet.</p>';
  return `<div class="rs-ch"><div class="h">HRV overnight <span>${R.now.base ? `green = your normal (${R.now.base[0]}–${R.now.base[1]})` : 'ms'}</span></div>${line(T.hrv, R.now.base, 'var(--text)', 'ms', true)}</div>
    <div class="rs-ch"><div class="h">Resting heart rate <span>${R.now.rhrBase ? `normal ${R.now.rhrBase} · lower is better` : 'lower is better'}</span></div>${line(T.rhr, null, 'var(--bad)', 'bpm')}</div>
    <div class="rs-ch"><div class="h">Sleep <span>dashed line = 7.5 h</span></div>${bars}</div>`;
}
function recoveryHtml() {
  const R = recoveryNow(); if (!R) return '';
  const N = R.now; const t = today(); const seen = S.alertsSeen?.recovery === t;
  const m = (v, unit, cls, lab) => `<div><b class="${cls}">${v ?? '–'}${v != null && unit ? ` ${unit}` : ''}</b><span>${lab}</span></div>`;
  const metrics = `<div class="rc-m">${m(N.hrv, 'ms', N.base && N.hrv != null && N.hrv < N.base[0] ? 'down' : '', N.base ? `HRV · normal ${N.base[0]}–${N.base[1]}` : 'HRV')}
    ${m(N.rhr, '', N.rhrDelta >= 5 ? 'down' : '', N.rhr == null ? 'Resting HR · not synced' : `Resting HR${N.rhrDelta != null ? ` · ${N.rhrDelta > 0 ? '+' : ''}${N.rhrDelta}` : ''}`)}
    ${m(N.sleep, 'h', N.sleep == null ? '' : N.sleep >= 7 ? 'ok' : N.sleep < 6.5 ? 'down' : '', 'Sleep last night')}</div>`;
  const details = `<details class="ba-why rc-more"><summary>${icon('info', 15)} Trend and reasons</summary>${recTrendHtml(R)}
    ${R.reasons.length ? `<h4 class="rs-h">Likely reasons</h4>${R.reasons.map((x) => `<div class="rs-r"><i class="${x.good ? 'good' : 'bad'}">${icon(x.good ? 'check' : 'arrow-up', 14)}</i><div><b>${esc(x.h)}</b><span>${esc(x.p)}</span></div></div>`).join('')}` : ''}
    <p class="fc-src">Sleep stages (REM, deep) are left out on purpose: watches estimate them from pulse and movement, and they're not reliable night to night. Total sleep is. HRV is read against your own normal range, never against other people.</p></details>`;
  if (R.level === 'good' || seen) {
    return `<section class="card body-alert rc-slim"><div class="ba-k">${icon('heart-pulse', 14)} Coach · recovery</div>
      <div class="rc-line"><b>${R.level === 'good' ? 'Recovery is normal' : esc(R.title)}</b>${R.level !== 'good' ? `<span>${esc(R.call)}</span>` : ''}</div>${metrics}${details}</section>`;
  }
  return `<section class="card body-alert rc lv${R.level === 'watch' ? 1 : R.level === 'easy' ? 2 : 3}"><div class="ba-k">${icon('heart-pulse', 14)} Coach · recovery</div>
    <b class="ba-t">${esc(R.title)}</b>${metrics}
    <p class="ba-b"><b class="rc-call">${esc(R.call)}.</b> ${esc(R.detail)}</p>
    ${R.why ? `<p class="ba-b">${esc(R.why)}</p>` : ''}${R.ifThen ? `<p class="ba-b rc-if">${esc(R.ifThen)}</p>` : ''}
    ${details}
    <div class="ba-btns">${R.swap ? `<button class="btn sm" data-rcswap="1">Make it easy</button>` : ''}<button class="btn ghost sm" id="rcOk">Got it</button></div>
    ${R.swap ? '<button id="swapEasy" class="hidden"></button>' : ''}</section>`;
}
// ---------- Body alerts: sleep, recurring niggles, shoes ----------
function bodyAlertsHtml() {
  const t = today(); const seen = S.alertsSeen || {};
  (S.recovery?.sleep || []).forEach((n) => { if (n.date && n.hours && !S.sleepNights[n.date]) S.sleepNights[n.date] = { hours: n.hours, score: n.score }; });
  const ctx = { t, sleepHist: S.sleepNights, acts: S.activities, niggles: S.niggles, daysBetween, addDays, fmtDate, seen, gear: S.recovery?.gear, symptoms: symOn() ? S.symptoms : null, sensitive: ['peri', 'post'].includes(S.settings.stage), day: dayFor(t) };
  const list = [symOn() && symptomAlert(ctx), leaksOn() && pfPhysioAlert(ctx), niggleAlert(ctx), symOn() && ironAlert(ctx), shoeAlert(ctx)].filter((a) => a && seen[a.key] !== t).slice(0, 2);
  return list.map((a) => `<section class="card body-alert lv${a.level}"><div class="ba-k">${icon(a.key.startsWith('sleep') ? 'moon' : a.key.startsWith('shoe') ? 'footprints' : a.key.startsWith('sym') ? 'heart-pulse' : a.key === 'iron' || a.key === 'pfphysio' ? 'droplet' : 'triangle-alert', 14)} Coach</div>
    <b class="ba-t">${esc(a.title)}</b><p class="ba-b">${esc(a.body)}</p>
    <details class="ba-why"><summary>${icon('info', 15)} Why this matters</summary><p>${esc(a.why)}</p><p class="fc-src">${esc(a.src)}</p></details>
    ${a.action?.id === 'easy' ? `<div class="ba-btns"><button class="btn sm" data-symeasy="${esc(a.key)}">${esc(a.action.label)}</button><button class="btn ghost sm" data-alert="${esc(a.key)}">Keep the plan</button></div>` : `<button class="btn ghost sm" data-alert="${esc(a.key)}">${esc(a.action?.label || 'Got it')}</button>`}</section>`).join('');
}
// ---------- Session brief: the walkthrough before a run ----------
function briefFor(d, date) {
  if (!S.plan || !d || !d.km) return null;
  const w = weekFor(date); const inPhase = w ? S.plan.weeks.filter((x) => x.phase === w.phase) : [];
  const races = [...(S.settings.bRaces || []).filter((b) => b.date).map((b) => ({ date: b.date, name: b.name || 'your B race', gain: +b.gain || 0 })),
    ...(S.settings.raceDate && !S.settings.noRace ? [{ date: S.settings.raceDate, name: raceName(), gain: 0 }] : [])].filter((r) => r.date >= date).sort((a, b) => a.date.localeCompare(b.date));
  const toR = (r) => r && { ...r, days: daysBetween(date, r.date) };
  let txt = null; try { txt = workoutText(d, planPaces(), watchHr()); } catch { /* fall back to the plan text */ }
  return sessionBrief(d, { watchText: txt, caps: hrCaps(), max: maxHrEst(), paces: planPaces(), detail: S.settings.coachDetail || 'more',
    phase: w ? { name: w.phase, n: inPhase.indexOf(w) + 1, of: inPhase.length, cutback: !!w.cutback } : null,
    fuel: d.kind === 'long' ? runFuel(d) : null, nextRace: toR(races[0]), trailRace: toR(races.find((r) => r.gain >= 300)), goal: S.settings.goal ? String(S.settings.goal).replace(/:00$/, '') : '' });
}
function briefHtml(b) {
  if (!b || !b.parts.length) return '';
  return `<div class="sb">${b.context ? `<div class="sb-ctx">${esc(b.context)}</div>` : ''}${b.why ? `<p class="sb-why">${esc(b.why)}</p>` : ''}
    <ol class="sb-steps">${b.parts.map((p) => `<li><div class="sb-h"><b>${esc(p.k)}</b><span>${esc(p.meta)}</span></div>${p.text ? `<p>${esc(p.text)}</p>` : ''}${p.sub ? `<ul>${p.sub.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>
    ${b.mindset ? `<div class="sb-mind">${icon('sparkles', 14)}<span>${esc(b.mindset)}</span></div>` : ''}</div>`;
}
function errCard(e, where) {
  const msg = `${where}: ${e?.message || e}${e?.stack ? ` @ ${String(e.stack).split('\n').slice(1, 3).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+\//, '')).join(' < ')}` : ''}`;
  return `<section class="card body-alert lv1"><b class="ba-t">Something broke on this card</b><p class="ba-b small">Screenshot this and send it to me. The rest of the app still works.</p><p class="small muted" style="word-break:break-word;user-select:text">${esc(msg)} · build ${BUILD}</p></section>`;
}
function safeHtml(fn, where) { try { return fn(); } catch (e) { console.error(e); return errCard(e, where); } }
function coachHtml() {
  if (!S.plan) return '';
  // A run still to do today: the coach card becomes a short pre-run focus, not yesterday's debrief
  { const t = today(); const d = dayFor(t);
    if (d && d.km && d.kind !== 'rest' && kmOnDate(S.activities, t) < d.km * 0.6) {
      const br = briefFor(d, t); const skip = [...(br?.kind === 'sprints' ? ['sprints'] : []), ...(br?.parts.some((p) => (p.sub || []).some((x) => /^Fuel:/.test(x))) ? ['fuel'] : [])];
      const f = buildFocus({ skip, d, t, zoneHint: zoneHint(d.kind === 'long' ? hrCaps().long : hrCaps().easy), acts: S.activities, splits: (id) => S.runDetail[id]?.splits || null, caps: hrCaps(), cadTarget: cadenceTarget(t),
        niggles: S.niggles, readiness: readiness(S.recovery)?.level, kindOf: (dt) => dayFor(dt)?.kind, daysBetween, fuel: runFuel(d) && (d.km * longPaceSec()) >= 75 * 60 ? runFuel(d) : null });
      if (d.kind === 'long' && hrCaps().held) { const ld = lastLongDecoupling(); const hz = zoneHint(hrCaps().long); f.cues = f.cues.filter((c) => c.k !== 'hr'); f.cues.unshift({ k: 'hr', icon: 'heart-pulse', title: 'Hold back', line: `First half under ${hrCaps().long - 3}, then under ${hrCaps().long}. Aim to finish with the second half no harder than the first. Talk test: if you can't say a full sentence, ease off.${hz ? ` ${hz}` : ''}`, why: `On a well-paced long run your heart rate barely rises in the second half. The gap between halves (decoupling) under 5% means your aerobic system handles the distance. ${ld ? `Your last long run was ${ld.dec}%. ` : ''}Until you're under 5%, your long-run cap stays at your easy cap, and the higher cap comes back once you've earned it.`, src: 'Pa:HR decoupling, a common endurance-coaching guide (Friel). Under 5% is a rule of thumb, not a tested cut-off.' }); }
      if (S.settings.leaks && S.settings.sex === 'f') f.cues.push({ icon: 'droplet', title: 'Bladder', line: 'Toilet just before you leave, and drink as normal. Squeeze before steep downhills.', why: 'Cutting back on water makes urine more concentrated, which irritates the bladder and can make leaks worse, not better. Leaks are most common late in a run when the pelvic floor tires, so a quick squeeze before a downhill or a cough (the knack) helps.', src: 'Continence Foundation of Australia guidance; Dumoulin et al., Cochrane 2018.' });
      return `<section class="coach focus"><div class="coach-k">${icon('sparkles', 14)} Coach · before you run</div>
        <div class="coach-h">${esc(isBirthday() ? bdayHead() : named(f.headline, 'focus'))}</div>${isBirthday() ? `<p>${esc(bdayLine())}</p>` : ''}
        ${briefHtml(br)}${br && f.cues.length ? '<div class="sb-fk">What to focus on</div>' : ''}
        ${f.cues.map((c) => `<details class="fc"><summary><span class="fc-ic">${icon(c.icon, 16)}</span><span class="fc-t"><b>${esc(c.title)}</b><span>${esc(c.line)}</span></span><span class="fc-i" aria-label="Why">${icon('info', 16)}</span></summary>
          <div class="fc-why"><p>${esc(c.why)}</p><p class="fc-src">${esc(c.src)}</p></div></details>`).join('')}</section>`;
    } }
  // Strength day still to do: link the last run to today's exercises
  { const t = today(); const d = dayFor(t);
    if (d && d.kind === 'strength' && d.strength && !S.sDone[t]) {
      const f = buildStrengthFocus({ d, t, acts: S.activities, splits: (id) => S.runDetail[id]?.splits || null, niggles: S.niggles, daysBetween, fmtDate });
      return `<section class="coach focus"><div class="coach-k">${icon('sparkles', 14)} Coach · before you lift</div>
        <div class="coach-h">${esc(isBirthday() ? bdayHead() : named(f.headline, 'lift'))}</div>${isBirthday() ? `<p>${esc(bdayLine())}</p>` : ''}
        ${f.cues.map((c) => `<details class="fc"><summary><span class="fc-ic">${icon(c.icon, 16)}</span><span class="fc-t"><b>${esc(c.title)}</b><span>${esc(c.line)}</span></span><span class="fc-i" aria-label="Why">${icon('info', 16)}</span></summary>
          <div class="fc-why"><p>${esc(c.why)}</p><p class="fc-src">${esc(c.src)}</p></div></details>`).join('')}</section>`;
    } }
  // Strength done today: what you did, what it does for your running, what it means for tomorrow
  { const t = today(); const d = dayFor(t);
    if (d && d.kind === 'strength' && S.sDone[t]) {
      const ents = Object.values(S.exHist).map((h) => h.filter((x) => x.date === t).pop()).filter(Boolean);
      const sets = ents.reduce((a, x) => a + (x.done || 0), 0), total = ents.reduce((a, x) => a + (x.n || 0), 0);
      const pbs = S.pbs.filter((p) => p.date === t); const ups = [...new Set(S.loadLog.filter((l) => l.date === t).map((l) => l.id))];
      const nameOf = (id) => (S.exHist[id]?.slice(-1)[0]?.name || id.replace(/-/g, ' ')).replace(/\s*\(.*?\)/g, '');
      const f = d.strength ? buildStrengthFocus({ d, t, acts: S.activities, splits: (id) => S.runDetail[id]?.splits || null, niggles: S.niggles, daysBetween, fmtDate }) : null;
      const k = f?.cues[0]?.k;
      const legs = d.strength && !isLegFree(d.strength.type);
      const tmr = dayFor(addDays(t, 1));
      // Headline: about this workout, never a repeat of the hero line
      const exNames = f?.cues[0]?.title ? f.cues[0].title.split(':')[0] : '';
      const pick = (arr) => arr[[...t].reduce((h, c) => h + c.charCodeAt(0), 0) % arr.length];
      const head = pbs.length ? `New best on ${nameOf(pbs[0].id).toLowerCase()}: ${pbs[0].load}.${pbs.length > 1 ? ` Plus ${pbs.length - 1} more.` : ''}`
        : ups.length ? `Up a weight on ${nameOf(ups[0]).toLowerCase()}. Strength is moving.`
          : ({ cad: pick(['Calf work in the bank for those tired last kilometres.', 'Springier calves, one session at a time.']),
            knee: pick(['Controlled, knee-friendly work: done.', 'The work that keeps your knee on side: done.']),
            hills: pick(['Hill legs in the bank.', 'Strength for the climbs, and the descents.']),
            econ: pick(['Squats in the bank. Cheaper kilometres ahead.', 'Stronger legs, cheaper kilometres.']),
            upper: pick(['Upper back done: posture for the late kilometres.', 'Strong back, tall running.']) }[k] || pick(['Session banked.', 'Strength in the bank.']));
      const lines = [];
      if (total && sets < total) { const skipped = ents.filter((x) => (x.done || 0) < (x.n || 0)).map((x) => (x.name || '').replace(/\s*\(.*?\)/g, '').toLowerCase()); lines.push(`${total - sets} set${total - sets > 1 ? 's' : ''} skipped${skipped.length ? ` (${skipped.slice(0, 2).join(', ')})` : ''}. Fine on a busy day; the weights stay where they are.`); }
      const w = `Today's ${exNames.toLowerCase()} work`;
      const why = { cad: `${w} keeps your stride springy when you tire, like the slowdown at the end of your last run.`, knee: `${w} teaches your knee to track straight under load, which takes pressure off the kneecap.`, hills: `${w} builds the strength your quads need on climbs and, even more, on descents.`, econ: `${w} makes every kilometre cheaper: same pace, lower heart rate.`, upper: `${w} helps you hold your posture deep into long runs.` }[k];
      if (why && exNames) lines.push(why);
      if (tmr && tmr.km && legs) lines.push(`<b>Tomorrow:</b> your legs may feel heavy after today. That's normal. Keep it to effort, not pace${/hill repeats|\bhills\b/i.test(tmr.title || '') || tmr.hillSprints ? ', and walk the steep downhills: your quads did their work today' : ''}.`);
      return `<section class="coach"><div class="coach-k">${icon('sparkles', 14)} Coach</div><div class="coach-h">${esc(named(head, 'done'))}</div>${lines.map((l) => `<p>${l.startsWith('<b>') ? l : esc(l)}</p>`).join('')}</section>`;
    } }
  const n = coachNote(coachApi());
  // The run debrief belongs to the day of the run
  const lastRun = S.activities.filter((a) => a.type === 'run' && a.km && a.date === today()).sort((a, b) => b.date.localeCompare(a.date))[0];
  const db = lastRun ? debriefFor(lastRun, true) : null;
  if (db) {
    n.headline = named(db.verdict, 'debrief');
    // Only flag tomorrow when it needs something from you tonight (a long run, race or hard session)
    const tmr = dayFor(addDays(today(), 1)); const prep = tmr && (['long', 'race', 'quality'].includes(tmr.kind) || rehearsalDates().has(tmr.date));
    n.lines = [...db.short.map((x) => esc(x.short)), ...n.lines.filter((l) => l === n.repeatLine || (prep && /^<b>Tomorrow/.test(l)))];
    n.debrief = lastRun; n.lesson = null; // explainers belong before the run, not after
  }
  { const mon = mondayOf(today()); const now = S.predHist[mon], then = S.predHist[addDays(mon, -28)];
    if (now && then && then - now >= 180) n.lines.splice(1, 0, `<b>Race prediction:</b> ${Math.round((then - now) / 60)} minutes quicker than a month ago (${fmtRace(now)} now). The training is landing.`); }
  const m = vo2Moment({ hist: S.vo2Hist, today: today(), addDays, settings: S.settings, raceDate: S.settings.raceDate });
  if (m) {
    const seen = store.get('vo2Seen', {}); if (!seen[m.key]) { seen[m.key] = today(); store.set('vo2Seen', seen); }
    if (daysBetween(seen[m.key], today()) <= 2) { if (m.big) { n.headline = m.head; n.lines.unshift(m.line); } else n.lines.splice(1, 0, m.line); n.lines = n.lines.slice(0, 4); }
  }
  { const tl = db ? trainStatusLine() : ''; if (tl) n.lines.push(esc(tl)); }
  if (isBirthday() && !db) { n.headline = bdayHead(); n.lines.unshift(esc(bdayLine())); n.lines = n.lines.slice(0, 3); n.bday = true; }
  else if (isBirthday() && db) n.lines.unshift(esc(`${bdayHead()} ${bdayLine()}`));
  if (n.lesson) { const seen = store.get('lessonSeen', {}); const day = store.get('lessonDay', {}); if (day[n.lesson.key] !== today()) { seen[n.lesson.key] = (seen[n.lesson.key] || 0) + 1; day[n.lesson.key] = today(); store.set('lessonSeen', seen); store.set('lessonDay', day); } }
  return `<section class="coach ${n.tone}"><div class="coach-k">${icon('sparkles', 14)} Coach</div>
    <div class="coach-h">${esc(db || n.bday ? n.headline : named(n.headline, 'note'))}</div>
    ${n.lines.map((l) => `<p>${l}</p>`).join('')}
    ${n.debrief && (!S.rpe[n.debrief.id] || S.runPain[n.debrief.id] == null) ? rpeRow(n.debrief.id) : ''}
    ${n.debrief && (db?.askFuel || ((n.debrief.moving || n.debrief.sec) >= 3600 && !S.fuelLog[n.debrief.date])) ? fuelChips(n.debrief.date) : ''}
    ${n.debrief ? `<button class="db-open" data-debrief="${n.debrief.id}">${icon('chart-line', 15)} Full debrief${icon('chevron-right', 15)}</button>` : ''}
    ${n.lesson ? `<details class="lesson"><summary>${icon('info', 15)} ${esc(n.lesson.title)}</summary><p>${esc(n.lesson.text)}</p></details>` : ''}</section>`;
}

// ---------- Weekly check-in export ----------
// Running cadence: time-weighted over the km splits, leaving out walking (under 120 steps/min). Garmin's own
// average counts walk breaks and stops, which is why it can sit below both halves.
function runCad(a) {
  const sp = (S.runDetail[a?.id]?.splits || []).filter((x) => x.cad >= 120 && x.sec > 0);
  if (sp.length < 2) return a?.cad || null;
  return Math.round(sp.reduce((t, x) => t + x.cad * x.sec, 0) / sp.reduce((t, x) => t + x.sec, 0));
}
const isLongRun = (a) => (a.moving || a.sec) >= 3600 || dayFor(a.date)?.kind === 'long';
function runTag(a) {
  const d = dayFor(a.date) || {};
  if (a.trail || /trail/i.test(`${d.title || ''} ${a.name || ''}`)) return 'trail';
  if (/hill/i.test(d.title || '') || (a.km && (a.gain || 0) / a.km >= 15)) return 'hills';
  return 'road';
}
// Resting HR for a date: nearest earlier reading in the last week
function rhrOn(date) { for (let k = 0; k < 7; k++) { const v = S.rhrHist[addDays(date, -k)]; if (v) return v; } return null; }
// Fitness benchmark on flat runs (under 50 m of climbing): pace at the average HR, and an estimate at HR 145
// using heart-rate reserve (speed scales with HR above resting). Only when the run's HR is within 15 bpm of 145.
function benchmark(a) {
  if (!a.km || !a.hr || (a.gain || 0) >= 50 || runTag(a) !== 'road') return null;
  const pace = (a.moving || a.sec) / a.km; const rhr = rhrOn(a.date);
  let at = null;
  if (rhr && Math.abs(a.hr - 145) <= 15 && a.hr > rhr + 20) at = pace * (a.hr - rhr) / (145 - rhr);
  return { pace, hr: a.hr, at145: at };
}
function fmtRun(a) {
  const pace = a.km && a.sec ? fmtPaceStr((a.moving || a.sec) / a.km) : '';
  const dur = a.sec ? (a.sec >= 3600 ? `${Math.floor(a.sec / 3600)}:${String(Math.floor(a.sec % 3600 / 60)).padStart(2, '0')}` : `${Math.round(a.sec / 60)} min`) : '';
  const w = wxOf(a); const h = halvesOf(a); const c = carbsPerHour(a); const long = isLongRun(a); const rc = runCad(a);
  const rpe = S.rpe[a.id];
  const bits = [`[${runTag(a)}] ${a.km} km${dur ? ' in ' + dur : ''}${pace ? ' @ ' + pace + '/km' : ''}`, a.hr ? `HR ${a.hr}${a.maxHr ? ' (max ' + a.maxHr + ')' : ''}` : '', a.gain ? `+${a.gain} m climb` : '', rc ? `cadence ${rc}${a.cad && Math.abs(a.cad - rc) >= 4 ? ` running (Garmin avg ${a.cad} includes walking/stops)` : ''}` : '', a.start ? `start ${a.start}` : '',
    w ? `${Math.round(w.t)}°C, dew point ${Math.round(w.dp)}, humidity ${w.rh}%${w.wind >= 20 ? `, wind ${w.wind} km/h` : ''}` : '',
    long ? (h ? `1st half ${fmtPaceStr(h.a.pace)}/km${h.a.hr ? ' HR ' + Math.round(h.a.hr) : ''}${h.a.cad ? ' cad ' + h.a.cad : ''} +${h.a.gain} m, 2nd half ${fmtPaceStr(h.b.pace)}/km${h.b.hr ? ' HR ' + Math.round(h.b.hr) : ''}${h.b.cad ? ' cad ' + h.b.cad : ''} +${h.b.gain} m${h.dec != null ? `, decoupling ${h.dec}%` : ''}` : 'halves: run detail not synced yet') : '',
    long ? (c ? `fuel ${c.g} g carbs = ${c.perH} g/hr` : 'fuel grams not logged') : '',
    (() => { const ta = timeAbove(a); return ta ? `${ta.pct}% of time above the ${ta.cap} cap (1st half ${ta.p1}%, 2nd half ${ta.p2}%${ta.longest != null ? `, longest stretch ${ta.longest >= 60 ? Math.round(ta.longest / 60) + ' min' : ta.longest + ' s'}` : ''})` : ''; })(),
    a.te ? `aerobic TE ${a.te}` : '', rpe ? `RPE ${rpe}/10` : 'RPE not logged', S.runPain[a.id] != null ? `post-run pain ${S.runPain[a.id]}/10` : 'post-run pain not logged'];
  return bits.filter(Boolean).join(', ');
}
// Strength line for the check-in: which session, full or express, sets done, weight changes that day
function fmtStrength(d) {
  const done = S.sDone[d.date] || strengthOnDate(S.activities, d.date); const ex = S.express?.[d.date];
  const ents = Object.values(S.exHist).flatMap((h) => h.filter((x) => x.date === d.date));
  const sets = ents.length ? `${ents.reduce((s2, x) => s2 + (x.done || 0), 0)}/${ents.reduce((s2, x) => s2 + (x.n || 0), 0)} sets` : '';
  const ch = Object.values(Object.fromEntries(S.loadLog.filter((x) => x.date === d.date).map((x) => [x.id, x]))).map((x) => `${x.id} → ${typeof x.load === 'number' ? x.load + 'kg' : x.load}`); // last change per exercise only
  const base = (typeof dayForBase === 'function' ? dayForBase(d.date)?.strength?.title : null) || d.strength.title;
  return `${base.replace(/^Express strength.*$/, 'Strength')}${ex ? ` · Express ${ex} min` : ' · Full'}${done ? ` ✓ done${sets ? ' ' + sets : ''}` : d.date <= today() ? ` ✗ missed (${S.missWhy[d.date] ? WHY_MISS[S.missWhy[d.date]] : 'no reason logged'})` : ' (planned)'}${ch.length ? ` · ${ch.join(', ')}` : ''}`;
}
const WHY_MISS = { sick: 'sick', time: 'no time', tired: 'too tired', skipped: 'skipped', rest: 'swapped for rest' };
function fmtPaceStr(s) { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
// What the check-in can't show yet: data Garmin hasn't given us (worth a resync) and things not logged
function checkinGaps(mon) {
  const sun = addDays(mon, 6); const t = today(); const data = [], log = [];
  const runs = S.activities.filter((a) => a.type === 'run' && a.date >= mon && a.date <= sun);
  const dn = (d) => DAY_NAMES[(new Date(d + 'T00:00').getDay() + 6) % 7];
  const noHalves = runs.filter((a) => isLongRun(a) && !halvesOf(a)).map((a) => dn(a.date)); if (noHalves.length) data.push(`long-run halves (${noHalves.join(', ')})`);
  const noHr = runs.filter((a) => a.src === 'garmin' && capFor(a) && !timeAbove(a)).map((a) => dn(a.date)); if (noHr.length) data.push(`time above cap (${noHr.join(', ')})`);
  const inWk = (o) => Object.keys(o || {}).some((d) => d >= mon && d <= sun);
  if (!inWk(S.rhrHist)) data.push('resting HR'); if (!inWk(S.hrvHist)) data.push('HRV');
  if (!Object.entries(S.sleepNights).some(([d, v]) => d >= mon && d <= sun && v?.hours)) data.push('sleep hours');
  const past = Array.from({ length: 7 }, (_, k) => addDays(mon, k)).filter((d) => d <= t);
  const lst = (xs) => xs.map(dn).join(', ');
  const noRpe = runs.filter((a) => !S.rpe[a.id]).map((a) => a.date); if (noRpe.length) log.push(`RPE (${lst(noRpe)})`);
  const noRp = runs.filter((a) => S.runPain[a.id] == null).map((a) => a.date); if (noRp.length) log.push(`post-run pain (${lst(noRp)})`);
  const noW = past.filter((d) => S.weights[d] == null); if (noW.length) log.push(`weight (${lst(noW)})`);
  const noP = past.filter((d) => S.niggles[d] == null); if (noP.length) log.push(`morning pain (${lst(noP)})`);
  const noS = past.filter((d) => !S.sleepFeel[d]); if (noS.length) log.push(`sleep feel (${lst(noS)})`);
  const noWhy = past.filter((d) => d < t && ((dayFor(d)?.km > 0 && !runs.some((a) => a.date === d) && !S.missWhy['r:' + d]) || ((planDay(d)?.strength || dayFor(d)?.strength) && !S.sDone[d] && !strengthOnDate(S.activities, d) && !S.missWhy[d])));
  if (noWhy.length) log.push(`reason for missed sessions (${lst(noWhy)})`);
  return { data, log };
}
function nextWeekLines(mon) {
  const nm = addDays(mon, 7); const w = weekFor(nm); if (!w) return [];
  const days = weekDays(w); const runs = days.filter((d) => d.km > 0);
  const long = runs.filter((d) => d.kind === 'long').reduce((m, d) => Math.max(m, d.km), 0);
  return [`NEXT WEEK · ${w.phase}${w.cutback ? ' (lighter week)' : ''} · ${plannedKm(w)} km planned${long ? `, long run ${long} km` : ''}`,
    ...days.map((d, i) => `${DAY_NAMES[i]}: ${d.km ? `${d.title}${/\d\s*km/i.test(d.title) ? '' : ` ${amt(d)}`}` : d.strength ? 'Strength day' : d.title}${d.km && d.strength ? ` + ${d.strength.title}` : ''}`)];
}
// Key lifts: top working weight per week over 4 weeks (all sets done)
const KEY_LIFTS = [['bulgarian-split-squat', 'Split squat'], ['single-leg-rdl', 'Single-leg RDL'], ['step-down', 'Step-down'], ['calf-raise', 'Calf raise (straight knee)'], ['bent-knee-calf-raise', 'Calf raise (seated)']];
function strengthTrend(mon) {
  const weeks = [3, 2, 1, 0].map((k) => addDays(mon, -7 * k));
  const ids = [...KEY_LIFTS, ...Object.keys(S.exHist).filter((id) => /(^|-)rdl$|deadlift/.test(id) && id !== 'single-leg-rdl').map((id) => [id, S.exHist[id].slice(-1)[0]?.name || id])];
  return ids.map(([id, name]) => {
    const h = S.exHist[id] || []; if (!h.length) return null;
    const cells = weeks.map((m) => { const kg = h.filter((x) => x.date >= m && x.date <= addDays(m, 6) && x.done >= x.n).map((x) => loadKg(x.load)).filter((v) => v != null); return kg.length ? `${Math.max(...kg)}` : '–'; });
    return cells.some((c) => c !== '–') ? `${name}: ${cells.join(' → ')} kg` : null;
  }).filter(Boolean);
}
function checkinText(mon) {
  const w = weekFor(mon); if (!w) return 'No plan week found.';
  const sun = addDays(mon, 6);
  const L = [];
  L.push(`MARATHON COACH CHECK-IN · Week ${w.week}/${S.plan.weeks.length} (${w.phase}${w.cutback ? ', cutback' : ''}${S.busy[mon] ? ', BUSY WEEK' : ''}) · ${fmtDate(mon, { day: 'numeric', month: 'short' })}–${fmtDate(sun, { day: 'numeric', month: 'short' })}`);
  L.push(S.settings.noRace ? `Goal: no race yet (base building). Planned ${plannedKm(w)} km, done ${actualKm(w)} km.` : `Goal: ${raceName()} ${S.settings.goal} on ${S.settings.raceDate}. Planned ${plannedKm(w)} km, done ${actualKm(w)} km.`);
  { const races = [...(S.settings.bRaces || []).filter((b) => b.date), ...(S.settings.raceDate && !S.settings.noRace ? [{ date: S.settings.raceDate, name: raceName() }] : [])].filter((r) => r.date > sun).sort((a, b) => a.date.localeCompare(b.date));
    if (races.length) L.push(`Countdown: ${races.map((r) => { const dd = daysBetween(sun, r.date); return `${r.name}: ${dd >= 14 ? `${Math.round(dd / 7)} weeks` : `${dd} days`}`; }).join(' · ')}`); }
  { const m = checkinGaps(mon); if (m.data.length) L.push(`MISSING DATA (resync before trusting these): ${m.data.join('; ')}`); if (m.log.length) L.push(`NOT LOGGED: ${m.log.join('; ')}`); }
  { const a = afStats(); if (a.year) L.push(`Alcohol-free year: day ${a.year.day} of 365, current streak ${a.streak}, longest ${a.longest}${a.year.slips ? `, ${a.year.slips} slip${a.year.slips > 1 ? 's' : ''} so far` : ', no slips'}.`); }
  L.push('(Drinks are logged the morning after; they are shown against the night they were drunk.)');
  L.push('');
  weekDays(w).forEach((d, i) => {
    const runs = S.activities.filter((a) => a.date === d.date && a.type === 'run');
    const plan = d.km ? (/\d\s*km/i.test(d.title) ? d.title : `${d.title} ${amt(d)}`) : d.strength && !d.km ? 'Strength day' : d.title;
    const did = runs.length ? runs.map(fmtRun).join(' + ') : (d.km && d.date < today() ? `MISSED (${S.missWhy['r:' + d.date] ? WHY_MISS[S.missWhy['r:' + d.date]] : 'no reason logged'})` : '');
    const pd = planDay(d.date); const st = d.strength ? ` | Strength: ${fmtStrength(d)}` : pd?.strength ? ` | Strength: ${pd.strength.title} ✗ missed (${S.missWhy[d.date] ? WHY_MISS[S.missWhy[d.date]] : 'no reason logged'})` : '';
    const nb = S.niggles[d.date]; const dr = S.drinks[addDays(d.date, 1)]; // logged the next morning
    L.push(`${DAY_NAMES[i]}: ${plan}${did ? ' → ' + did : ''}${st}${nb ? ` | Pain ${nb.pain || 0}/10${nb.pain ? ' ' + nb.area : ''}` : d.date <= today() ? ' | Pain not logged' : ''}${dr != null ? ` | Drinks that night: ${dr === 0 ? 'none' : dr === 1 ? '1–2' : '3+'}` : ''}${S.sleepFeel[d.date] ? ` | Slept: ${SLEEP_FEEL[S.sleepFeel[d.date]].toLowerCase()} (${S.sleepFeel[d.date]}/5)` : ''}${S.mobility[d.date] ? ` | ${mobName()} ✓` : ''}`);
  });
  const wkRuns = S.activities.filter((a) => a.type === 'run' && a.date >= mon && a.date <= sun);
  const wxs = wkRuns.map(wxOf).filter(Boolean);
  if (wxs.length) { const hot = wxs.filter((w) => w.t >= 22 || w.dp >= 16).length; L.push(`Conditions: runs averaged ${Math.round(wxs.reduce((s2, w) => s2 + w.t, 0) / wxs.length)}°C, dew point ${Math.round(wxs.reduce((s2, w) => s2 + w.dp, 0) / wxs.length)}${hot ? `. ${hot} of ${wxs.length} runs were hot or humid (22°C+ or dew point 16+): heat alone adds roughly 5–10 bpm at the same pace, so read heart rate on those runs with that in mind` : '. No heat effect on heart rate this week'}.`); }
  const tg = wkRuns.reduce((s2, a) => s2 + (a.gain || 0), 0); if (tg) L.push(`Total climbing: ${tg} m`);
  const fuelHist = S.activities.filter((a) => a.type === 'run' && (a.moving || a.sec) >= 75 * 60 && carbsPerHour(a) && a.date <= sun).sort((a, b) => a.date.localeCompare(b.date)).slice(-5);
  if (fuelHist.length) L.push(`Long-run fuelling trend (g carbs/hr): ${fuelHist.map((a) => `${a.date.slice(5)} ${carbsPerHour(a).perH}`).join(' → ')}. Race target 60 g/hr.`);
  { const c = hrCaps(); const ld = lastLongDecoupling(); L.push(`Easy HR cap ${c.easy}, long-run cap ${c.long}${c.held ? ` (held at the easy cap until a long run's decoupling is under 5% outside base${ld ? `; last long run ${ld.dec}%` : ''}). Watch long runs: first half under ${c.long - 3}` : ''}.`); }
  const extra = S.activities.filter((a) => a.date >= mon && a.date <= sun && a.type !== 'run');
  if (extra.length) L.push(`Other activities: ${extra.map((a) => `${a.date.slice(5)} ${a.name || a.type}`).join(', ')}`);
  L.push('');
  const ws = Object.entries(S.weights).filter(([d]) => d >= mon && d <= sun).map(([, v]) => v);
  const st = weightStats();
  if (ws.length) L.push(`Weight: ${ws.length}/7 weigh-ins, week avg ${(ws.reduce((a, b) => a + b, 0) / ws.length).toFixed(1)} kg${st.delta != null ? `, ${st.delta > 0 ? '+' : ''}${st.delta.toFixed(1)} vs previous week` : ''}`);
  if (symOn()) { const sy = Object.entries(S.symptoms).filter(([d, v]) => d >= mon && d <= sun && v.length); if (sy.length) L.push(`Symptoms: ${sy.map(([d, v]) => `${d.slice(5)} ${v.map(symLabel).join('/')}`).join(', ')}`); }
  // ---------- Recovery: numbers with their context ----------
  const avg = (xs) => (xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null);
  const inWk = (obj) => Object.entries(obj || {}).filter(([d]) => d >= mon && d <= sun);
  L.push('');
  L.push('RECOVERY');
  { const hv = inWk(S.hrvHist).map(([, v]) => v); const rec = (S.recovery?.hrv || []).filter((h) => h.date <= sun).slice(-1)[0];
    L.push(hv.length ? `HRV: 7-night avg ${Math.round(avg(hv))} ms (${hv.length} nights)${rec?.base ? `, Garmin baseline ${rec.base[0]}–${rec.base[1]} ms` : ''}${rec?.status ? `, status ${String(rec.status).toLowerCase()}` : ''}` : 'HRV: no data this week'); }
  { const ns = inWk(S.sleepNights).map(([, v]) => v).filter((v) => v && (v.hours || v.score)); const hs = ns.map((v) => v.hours).filter(Boolean); const sc = ns.map((v) => v.score).filter((x) => x != null);
    L.push(ns.length ? `Sleep: ${hs.length ? `avg ${avg(hs).toFixed(1)} h/night (${hs.filter((h) => h < 6.5).length} of ${hs.length} under 6.5 h, shortest ${Math.min(...hs).toFixed(1)} h)` : 'hours not synced'}${sc.length ? `, score avg ${Math.round(avg(sc))}` : ''}` : 'Sleep: no data this week'); }
  { const r7 = Array.from({ length: 7 }, (_, k) => S.rhrHist[addDays(sun, -k)]).filter(Boolean); const r30 = Array.from({ length: 30 }, (_, k) => S.rhrHist[addDays(sun, -k)]).filter(Boolean);
    L.push(r7.length ? `Resting HR: 7-day avg ${Math.round(avg(r7))}${r30.length >= 14 ? ` vs 30-day avg ${Math.round(avg(r30))} (${Math.round(avg(r7)) - Math.round(avg(r30)) >= 0 ? '+' : ''}${Math.round(avg(r7)) - Math.round(avg(r30))})` : ''}` : 'Resting HR: not synced yet'); }
  L.push('');

  // ---------- Fitness benchmark ----------
  L.push('FITNESS');
  const bm = wkRuns.map((a) => [a, benchmark(a)]).filter(([, b]) => b);
  L.push(bm.length ? `Flat runs (under 50 m climb): ${bm.map(([a, b]) => `${DAY_NAMES[(new Date(a.date + 'T00:00').getDay() + 6) % 7]} ${a.km} km ${fmtPaceStr(b.pace)}/km at HR ${b.hr}${b.at145 ? ` (≈ ${fmtPaceStr(b.at145)}/km at HR 145)` : ''}`).join('; ')}` : 'Flat runs (under 50 m climb): none this week');
  { const vs = Object.entries(S.vo2Hist).sort((x, y) => x[0].localeCompare(y[0])); const now = vs.filter(([d]) => d <= sun).slice(-1)[0]; const prev = vs.filter(([d]) => d <= addDays(sun, -7)).slice(-1)[0];
    if (now) L.push(`Garmin VO2 max: ${now[1]}${prev ? ` (${now[1] - prev[1] >= 0 ? '+' : ''}${Math.round((now[1] - prev[1]) * 10) / 10} vs a week earlier)` : ''}`); }
  L.push('');

  // ---------- 4-week trend ----------
  L.push('4-WEEK TREND (oldest first)');
  L.push('Week of | phase | km | vs prev | long run | long % of week | sleep h | HRV | weight');
  const wk = (m) => { const e = addDays(m, 6); const rs = S.activities.filter((a) => a.type === 'run' && a.date >= m && a.date <= e);
    const km = Math.round(rs.reduce((t, a) => t + a.km, 0) * 10) / 10; const lr = rs.reduce((x, a) => Math.max(x, a.km), 0);
    const sl = Object.entries(S.sleepNights).filter(([d]) => d >= m && d <= e).map(([, v]) => v?.hours).filter(Boolean);
    const hv = Object.entries(S.hrvHist).filter(([d]) => d >= m && d <= e).map(([, v]) => v);
    const wt = Object.entries(S.weights).filter(([d]) => d >= m && d <= e).map(([, v]) => v);
    return { m, km, lr, sl: avg(sl), hv: avg(hv), wt: avg(wt) }; };
  const rows = [4, 3, 2, 1, 0].map((k) => wk(addDays(mon, -7 * k)));
  rows.slice(1).forEach((r, i) => { const pv = rows[i].km;
    L.push(`${fmtDate(r.m, { day: 'numeric', month: 'short' })} | ${weekFor(r.m)?.phase || '–'}${weekFor(r.m)?.cutback ? ' (lighter)' : ''} | ${r.km} | ${pv ? `${r.km >= pv ? '+' : ''}${Math.round((r.km / pv - 1) * 100)}%` : '–'} | ${r.lr ? r.lr + ' km' : '–'} | ${r.km ? Math.round(r.lr / r.km * 100) + '%' : '–'} | ${r.sl ? r.sl.toFixed(1) : '–'} | ${r.hv ? Math.round(r.hv) : '–'} | ${r.wt ? r.wt.toFixed(1) : '–'}`); });
  { const sl = strengthTrend(mon); if (sl.length) { L.push(''); L.push('STRENGTH: top working weight, last 4 weeks (all sets done)'); sl.forEach((x) => L.push(x)); } }
  { const sh = (S.recovery?.gear || []).filter((g) => g.active !== false && g.km != null).sort((a, b) => b.km - a.km);
    if (sh.length) { L.push(''); L.push(`SHOES (replace around 650–700 km): ${sh.map((g) => `${g.name} ${g.km} km${g.km >= 650 ? ' (due)' : ` (${650 - g.km} km to go)`}`).join('; ')}`); } }
  { const nx = nextWeekLines(mon); if (nx.length) { L.push(''); nx.forEach((x) => L.push(x)); } }
  L.push('');
  const feel = (S.weekFeel || {})[mon]; L.push(`How the week felt: ${feel || '(add a line)'}`);
  return L.join('\n');
}
// Ask how the week felt first: the coach gets things from your words (a sore knee, chafing) the numbers can't show
function copyCheckin(mon) {
  sheet(`<div class="sh-h">Weekly check-in</div><div class="small muted">How did the week feel? Niggles, energy, sleep, life. A line or two is plenty.</div>
    <textarea id="wkFeel" placeholder="e.g. Left knee a bit sore after Saturday. Chafing under the vest. Slept badly Thursday." style="min-height:120px;margin-top:10px">${esc((S.weekFeel || {})[mon] || '')}</textarea>
    <button class="btn" id="wkCopy">${icon('copy', 16)} Copy check-in</button><button class="wo-link" id="wkSkip">Copy without a note</button>`, () => {
    const go = async (withNote) => {
      if (withNote) { (S.weekFeel ||= {})[mon] = $('#wkFeel').value.trim(); save(); }
      // Sync first: a fresh Garmin pull (runs, resting HR, HRV, sleep), then any run detail still missing.
      // Whatever is still missing after that is listed at the top of the check-in, not silently left out.
      if (store.get('garminKey')) {
        const btn = $('#wkCopy'); if (btn) { btn.disabled = true; btn.innerHTML = `${icon('refresh-cw', 16)} Syncing with Garmin…`; }
        const cap = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
        try { await cap(doSync('garmin', () => {}, true), 25000); } catch { /* use what we have */ }
        try { await cap(syncRunDetails(), 15000); } catch { /* use what we have */ }
        save();
      }
      const txt = checkinText(mon);
      try { await navigator.clipboard.writeText(txt); closeSheet(); toast('Copied. Paste it into your chat with your coach.', 4000); }
      catch { $('#sheet-card').innerHTML = `<b>Weekly check-in</b><div class="small muted">Copy all of this and share it with your coach.</div><textarea style="min-height:320px;margin-top:8px">${esc(txt)}</textarea><button class="btn" id="close">Done</button>`; $('#close').addEventListener('click', closeSheet); }
    };
    $('#wkCopy').addEventListener('click', () => go(true)); $('#wkSkip').addEventListener('click', () => go(false));
  });
}

// ---------- Weigh-in ----------
function weightStats() {
  const t = today();
  const avg = (from, to) => { const v = []; for (let i = from; i <= to; i++) { const x = S.weights[addDays(t, -i)]; if (x) v.push(x); } return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  let streak = 0; for (let i = S.weights[t] ? 0 : 1; S.weights[addDays(t, -i)]; i++) streak++;
  const a7 = avg(0, 6), p7 = avg(7, 13);
  return { a7, delta: a7 != null && p7 != null ? a7 - p7 : null, streak, n7: Array.from({ length: 7 }, (_, i) => S.weights[addDays(t, -i)]).filter(Boolean).length };
}
function weighInHtml() {
  const t = today(); const w = S.weights[t]; const st = weightStats();
  const rate = st.delta == null ? '' : st.delta < -0.8 ? ' · faster than ideal while training (aim −0.25 to −0.5/wk)' : st.delta <= -0.2 ? ' · good rate' : '';
  const trend = st.a7 != null ? `7-day avg <b>${st.a7.toFixed(1)} kg</b>${st.delta != null ? ` (${st.delta > 0 ? '+' : ''}${st.delta.toFixed(1)} vs last week${rate})` : ''}` : 'Your trend shows after a few days';
  if (w) return `<div class="card row between weigh"><div><b>${w.toFixed(1)} kg</b> <span class="muted small">today</span><div class="small muted">${trend} · 🔥 ${st.streak}-day streak</div></div><button class="btn sec" id="wEdit" style="width:auto;margin:0">Edit</button></div>`;
  return `<div class="card weigh due"><div class="row between"><b>Morning weigh-in</b><span class="small muted">${st.streak ? `🔥 ${st.streak}-day streak, keep it going` : 'Start your streak'}</span></div>
    <div class="small muted" style="margin:4px 0 8px">After the toilet, before food or drink, same scale. Watch the 7-day average, not single days.</div>
    <div class="row"><input id="wIn" inputmode="decimal" placeholder="kg" style="flex:1"><button class="btn" id="wSave" style="width:auto;margin:0">Save</button></div></div>`;
}
function bindWeighIn() {
  const t = today();
  $('#wSave')?.addEventListener('click', () => {
    const v = parseFloat(String($('#wIn').value).replace(',', '.'));
    if (!(v > 30 && v < 250)) return toast('Enter your weight in kg, e.g. 82.4');
    S.weights[t] = Math.round(v * 10) / 10; save(); render();
  });
  $('#wEdit')?.addEventListener('click', () => { delete S.weights[t]; save(); render(); });
}

// ---------- Daily ring, race progress, milestones ----------
function sessionDone(d, date) {
  if (!d) return true;
  const runOk = !d.km || kmOnDate(S.activities, date) >= d.km * 0.6;
  const strOk = !d.strength || !!S.sDone[date] || strengthOnDate(S.activities, date);
  return runOk && strOk;
}
function checkinDone(date) { return S.weights[date] != null && S.niggles[date] != null && S.drinks[date] != null; }
function sessionLabel(d) {
  if (!d) return 'Session';
  if (d.paused) return 'Paused';
  if (d.kind === 'race') return 'Race';
  if (d.kind === 'long') return /trail/i.test(d.title) ? 'Trail long run' : 'Long run';
  if (d.kind === 'easy') return /club/i.test(d.title) || S.settings.club?.name && d.title.includes(S.settings.club.name) ? 'Club run' : 'Easy run';
  if (/hill repeats|\bhills\b/i.test(d.title)) return 'Hill session';
  if (['quality', 'mp'].includes(d.kind)) return 'Run session';
  if (d.kind === 'strength' || d.strength) return isLegFree(d.strength?.type) ? 'Upper body workout' : 'Strength workout';
  return 'Rest day';
}
function ringParts(date) {
  const d = dayFor(date);
  return [
    { k: sessionLabel(d), ok: sessionDone(d, date), c: 'var(--done)' },
    { k: 'Morning log', ok: checkinDone(date), c: 'var(--blue)' },
    { k: mobName(), ok: !!S.mobility[date], c: 'var(--long)' },
  ];
}
function ringSvg(parts, size = 64) {
  // Each part is its own arc path. Round caps stick out half the stroke width at each end,
  // so the gap between arcs is measured from cap edge to cap edge: they can never overlap or bite.
  const r = 26, sw = 7, gapPx = 4, n0 = parts.length;
  const gapAng = (sw + gapPx) / r; const segAng = (2 * Math.PI) / n0;
  const pt = (a) => `${(32 + r * Math.sin(a)).toFixed(2)} ${(32 - r * Math.cos(a)).toFixed(2)}`;
  const arcs = parts.map((p, i) => {
    const a0 = i * segAng + gapAng / 2, a1 = (i + 1) * segAng - gapAng / 2;
    return `<path d="M ${pt(a0)} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${pt(a1)}" fill="none" stroke="${p.ok ? p.c : 'var(--line)'}" stroke-width="${sw}" stroke-linecap="round"/>`;
  }).join('');
  const n = parts.filter((p) => p.ok).length;
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" class="ring">${arcs}<text x="32" y="37" text-anchor="middle" font-size="15" font-weight="800" fill="var(--text)">${n}/${n0}</text></svg>`;
}
function streak(fn) { let n = 0; const t = today(); for (let i = fn(t) ? 0 : 1; i < 400 && fn(addDays(t, -i)); i++) n++; return n; }
function raceProgressHtml() {
  if (!S.plan || S.settings.noRace) return '';
  const t = today(); const W = S.plan.weeks; const start = W[0].mon; const end = S.settings.raceDate;
  const span = Math.max(1, daysBetween(start, end)); const pos = Math.min(1, Math.max(0, daysBetween(start, t) / span));
  const pastWeeks = W.filter((w) => addDays(w.mon, 6) < t);
  const ran = Math.round(W.reduce((a, w) => a + (w.mon <= t ? actualKm(w) : 0), 0));
  const planned = Math.round(W.reduce((a, w) => a + plannedKm(w), 0));
  const marks = (S.settings.bRaces || []).filter((r) => r.date >= start && r.date <= end).map((r) => `<span class="rp-mark b" style="left:${(daysBetween(start, r.date) / span) * 100}%"><em>${esc(r.name || 'B race')}</em></span>`).join('');
  return `<div class="card rp"><div class="row between"><b>${icon('flag', 16)} ${esc(raceName())}</b><span class="small muted">Week ${Math.min(W.length, pastWeeks.length + 1)} of ${W.length}</span></div>
    <div class="rp-track"><i style="width:${pos * 100}%"></i>${marks}<span class="rp-mark a" style="left:100%"><em>${esc(S.settings.raceShort || 'Race')}</em></span><span class="rp-you" style="left:${pos * 100}%"></span></div>
    ${predictHtml()}
    <div class="rp-stats"><div><b>${ran}</b><span>km run</span></div><div><b>${planned}</b><span>km planned</span></div><div><b>${Object.keys(S.sDone).length}</b><span>strength sessions</span></div></div></div>`;
}
const MILESTONES = [
  { id: 'long15', label: 'First 15 km run of the block', test: () => maxRun() >= 15 },
  { id: 'long20', label: 'First 20 km run', test: () => maxRun() >= 20 },
  { id: 'long25', label: '25 km long run', test: () => maxRun() >= 25 },
  { id: 'long28', label: 'Longest run ever (28 km+)', test: () => maxRun() >= 28 },
  { id: 'wk30', label: 'First 30 km week', test: () => maxWeek() >= 30 },
  { id: 'wk40', label: 'First 40 km week', test: () => maxWeek() >= 40 },
  { id: 'wk50', label: '50 km week', test: () => maxWeek() >= 50 },
  { id: 'str10', label: '10 strength sessions', test: () => Object.keys(S.sDone).length >= 10 },
  { id: 'str25', label: '25 strength sessions', test: () => Object.keys(S.sDone).length >= 25 },
  { id: 'wi7', label: '7-day weigh-in streak', test: () => streak((d) => S.weights[d] != null) >= 7 },
  { id: 'wi30', label: '30-day weigh-in streak', test: () => streak((d) => S.weights[d] != null) >= 30 },
  { id: 'pli7', label: `${mobName()} every day for a week`, test: () => streak((d) => S.mobility[d]) >= 7 },
  { id: 'kg3', label: '3 kg down (7-day average)', test: () => weightDrop() >= 3 },
  { id: 'kg5', label: '5 kg down (7-day average)', test: () => weightDrop() >= 5 },
];
function planRuns() { const s = S.plan?.weeks[0].mon || '0000'; return S.activities.filter((a) => a.type === 'run' && a.date >= s); }
function maxRun() { return Math.max(0, ...planRuns().map((a) => a.km)); }
function maxWeek() { return Math.max(0, ...(S.plan?.weeks || []).filter((w) => w.mon <= today()).map(actualKm)); }
function weightDrop() {
  const ks = Object.keys(S.weights).sort(); if (ks.length < 10) return 0;
  const avg = (arr) => arr.reduce((a, k) => a + S.weights[k], 0) / arr.length;
  return round1(avg(ks.slice(0, 7)) - avg(ks.slice(-7)));
}
function newMilestones() {
  const seen = S.milestones || (S.milestones = {});
  return MILESTONES.filter((m) => !seen[m.id] && m.test());
}

// ---------- Sheets (bottom drawers) ----------
function runCoach(d, date) {
  if (!d?.km) return null;
  if (d.kind === 'race') { const rc = raceCoach(date); if (rc) return rc; }
  const cat = (x) => !x ? 'easy' : /hill repeats|\bhills\b/i.test(x.title) ? 'hills' : x.kind === 'long' || x.kind === 'race' ? 'long' : ['quality', 'mp'].includes(x.kind) ? 'quality' : 'easy';
  const mine = cat(d);
  const label = { long: 'long run', hills: 'hill session', quality: 'hard session', easy: 'easy run' }[mine];
  const runs = S.activities.filter((a) => a.type === 'run' && a.date < date && a.date <= today() && a.km >= 3).sort((a, b) => b.date.localeCompare(a.date));
  const same = runs.filter((a) => { const p = dayFor(a.date); return p ? cat(p) === mine : (mine === 'long' ? a.km >= Math.max(12, d.km * 0.6) : mine === 'easy' && a.km < 12); });
  const last = same[0];
  const cap = mine === 'long' ? hrCaps().long : hrCaps().easy;
  const P = planPaces();
  const lines = [];
  const dayWord = date === today() ? 'Today' : date === addDays(today(), 1) ? 'Tomorrow' : 'On the day';
  let head = { long: `${d.km} km. Slow is the point.`, hills: 'Push up, walk down.', quality: 'Controlled hard. Not a race.', easy: 'Easy means easy.' }[mine];
  if (last) {
    const when = fmtDate(last.date, { weekday: 'short', day: 'numeric', month: 'short' });
    const pace = last.sec / last.km;
    const bits = [];
    if (mine !== 'quality' && mine !== 'hills' && last.hr) {
      if (last.hr > cap + 2) { bits.push(`HR averaged ${last.hr}, ${last.hr - cap} over the ${cap} cap`); head = `Last ${label} was too hot. Fix it ${date === today() ? 'today' : 'this time'}.`; }
      else bits.push(`HR ${last.hr}, right where it should be`);
    }
    if (['easy', 'long'].includes(mine)) {
      const lo = mine === 'long' ? P.long[0] : P.easy[0];
      // Heart rate is the brief. Faster at the right heart rate is fitness, not a mistake: only flag pace when there's no HR.
      if (pace < lo - 10 && !last.hr) bits.push(`pace ${fmtPaceStr(pace)}/km, faster than it needed to be`);
      else if (pace < lo - 10 && last.hr <= cap + 2) bits.push(`and ${fmtPaceStr(pace)}/km at that heart rate, a good sign your fitness is building`);
    }
    const tgt = cadenceTarget(last.date);
    if (last.cad && last.cad < tgt - 3) bits.push(`cadence ${last.cad} against a target of ${tgt}`);
    lines.push(`<b>Last ${label}</b> (${esc(when)}, ${last.km} km): ${bits.length ? esc(bits.join('; ').replace('; and ', ', and ')) + '.' : 'solid.'}`);
    // What to do differently
    if (last.hr && last.hr > cap + 2 && ['easy', 'long'].includes(mine)) lines.push(`<b>${dayWord}:</b> start a full 20–30 s/km slower than feels right and walk any steep hill. The first 5 km decide your heart rate for the rest.`);
    else if (last.cad && last.cad < tgt - 3) lines.push(`<b>${dayWord}:</b> quicker, shorter steps, especially in the second half when you tire and start to overstride. Aim for ${cadenceTarget(date)}.`);
    else if (last.hr && last.hr <= cap) lines.push(`<b>${dayWord}:</b> repeat that. Boring and disciplined is exactly how races are built.`);
    // Trend, not a tally: read the runs newest first. A run of good ones after bad ones is progress and gets said as progress.
    if (['easy', 'long'].includes(mine)) {
      const withHr = same.filter((a) => a.hr).slice(0, 6);
      const isHot = (a) => a.hr > cap + 2;
      let streak = 0; while (streak < withHr.length && !isHot(withHr[streak])) streak++;
      const before = withHr.slice(streak, streak + 4); const hotBefore = before.filter(isHot).length;
      const plural = (n) => `${n} ${label}${n > 1 ? 's' : ''}`;
      if (streak >= 1 && hotBefore >= 2) {
        head = streak >= 2 ? 'Easy is sticking. Keep it there.' : 'That\'s the fix. Do it again.';
        lines.push(`<b>Progress:</b> your last ${streak > 1 ? plural(streak) : label} ${streak > 1 ? 'were' : 'was'} under the cap, after ${hotBefore === before.length ? `all ${before.length}` : `${hotBefore} of the ${before.length}`} before ${streak > 1 ? 'them' : 'it'} went over. That's the habit changing. ${streak >= 2 ? 'Keep stacking them.' : 'One more makes it a pattern.'}`);
      } else if (streak >= 3) {
        lines.push(`${streak} ${label}s in a row under the cap. This is what builds the engine for race day.`);
      } else if (streak === 0) {
        const hot = withHr.slice(0, 4).filter(isHot).length;
        if (hot >= 2) lines.push(`That's ${hot} of your last ${Math.min(4, withHr.length)} ${label}s over the cap. Slowing down early is the whole fix.`);
      }
    }
  } else if (mine === 'long') {
    lines.push('No recent long run to compare against. Treat this one as the baseline.');
  }
  if (mine === 'long') {
    const longest = Math.max(0, ...runs.map((a) => a.km));
    if (longest && d.km > longest) lines.push(`<b>New ground:</b> ${d.km} km beats anything in your recent history (${longest} km). The last 3 km will feel long; that's the adaptation happening.`);
    if (d.km >= 14) lines.push(`<b>Fuel:</b> gel at 45 min, then every 30–40 min. You're training your gut as much as your legs. By race day this needs to be automatic.`);
  }
  // Hill sessions: the step-by-step lives in the session brief below the coach card
  return { head: named(head, 'run', date), lines, hasHistory: !!last };
}
function pliDone(t) {
  S.mobility[t] = true; save(); render();
  const st = streak((x) => S.mobility[x]);
  toast({ t: `${mobName()} done`, s: st > 1 ? `${st} days in a row` : 'Ring segment closed', ic: 'flame', action: { label: 'Undo', fn: () => { delete S.mobility[t]; save(); render(); } } });
}
function raceSetupPicker(key, race) {
  const st = raceSetup(race);
  const b = (k, v, l) => `<button class="pb ${st[k] === v ? 'on' : ''}" data-rset="${key}" data-rk="${k}" data-rv="${v}">${l}</button>`;
  return `<label>On race day</label><div class="seg3 seg2">${b('carry', 'vest', 'Wearing a vest')}${b('carry', 'none', 'No vest')}</div>
    ${st.carry === 'vest' ? `<div class="seg3 seg2" style="margin-top:8px">${b('fuel', 'diy', 'Sugar drink')}${b('fuel', 'gels', 'Gels')}</div>` : ''}
    <div class="small muted" style="margin-top:6px">${st.carry === 'none' ? 'Gels in a pocket, water at the aid stations. Long runs before this race train the same way.' : st.fuel === 'diy' ? 'Sugar drink + water in the vest, gels once the drink runs out.' : 'Gels and a water bottle in the vest.'}</div>`;
}
function allRaces() {
  const s = S.settings; const out = [];
  if (s.raceDate) out.push({ date: s.raceDate, name: raceName(), km: raceKm(), gain: +s.raceGain || 0, goalSec: goalSeconds(), start: s.raceStart || '07:00', isB: false });
  (s.bRaces || []).forEach((r, i) => { if (r.date && r.km) out.push({ date: r.date, name: r.name || 'B race', km: +r.km, gain: +r.gain || 0, goalSec: parseHms(r.goal || '') || null, start: r.start || '07:00', isB: true, idx: i }); });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function raceWeekRace(t = today()) { return allRaces().find((r) => r.date >= t && daysBetween(t, r.date) <= 7) || null; }
// Race day coach: nothing about past training runs. Pacing and fuel come from the same race plan as the Race plan sheet.
function raceCoach(date) {
  const race = allRaces().find((r) => r.date === date); if (!race) return null;
  let plan = null; try { plan = racePlan(race, { weight: latestWeight(), fasted: !!S.settings.fasted, maxHr: maxHrEst(), fuelStyle: raceSetup(race).fuel, carry: raceSetup(race).carry, diy: DIY_DRINK_NOW() }); } catch { /* plan needs a goal */ }
  const A = allRaces().filter((r) => !r.isB && r.date > date)[0] || allRaces().find((r) => !r.isB);
  const lines = [];
  const head = race.isB ? 'A hard day out, not the main event.' : 'The work is done. Run the plan.';
  if (race.isB) lines.push(`<b>The point:</b> practise race morning, pacing and fuel under pressure${A ? `. ${esc(A.name)} is in ${Math.round(daysBetween(date, A.date) / 7)} weeks` : ''}, so finish feeling you had more to give. Walk the steep climbs; everyone around you will too.`);
  else lines.push('<b>The first 10 km</b> should feel too easy. Almost every blown marathon is lost here, not in the last 10.');
  if (plan?.pacing?.note) lines.push(`<b>Pacing:</b> ${esc(plan.pacing.note)}`);
  const mins = (x) => { const p = String(x).split(':').map(Number); return p.length === 3 ? p[0] * 60 + p[1] : p[0]; };
  const gels = (plan?.fuel?.rows || []).filter((r) => /gel/i.test(r[2] || '') && /^\d/.test(r[0])).map((r) => mins(r[0]));
  const gap = gels.length > 1 ? Math.round((gels[gels.length - 1] - gels[0]) / (gels.length - 1)) : null;
  lines.push(`<b>Fuel:</b> ${gels.length ? `first gel at ${gels[0]} min${gap ? `, then about every ${gap} min (${gels.length} in all)` : ''}, with a few mouthfuls of water. ` : ''}Exactly what you practised on long runs: take it on time, before you feel you need it. Full timings are under Race plan.`);
  lines.push('<b>Nothing new today.</b> Shoes, socks, breakfast, gels and drink have all been tested in training. Keep it that way.');
  if (!race.isB) lines.push('<b>After 30 km</b> it will hurt, and that\'s normal, not a signal to stop. Tall, quick steps, relaxed hands, one kilometre at a time.');
  return { head, lines, hasHistory: true };
}
function racePlanSheet(race, tab = 'pace') {
  const plan = racePlan(race, { weight: latestWeight(), fasted: !!S.settings.fasted, maxHr: maxHrEst(), fuelStyle: raceSetup(race).fuel, carry: raceSetup(race).carry, diy: DIY_DRINK_NOW() });
  const kitDone = S.raceKit[race.date] || {};
  const tabs = [['pace', 'Pacing'], ['fuel', 'Fuel'], ['morning', 'Morning'], ['kit', `Kit ${Object.values(kitDone).filter(Boolean).length}/${plan.kit.length}`]];
  let body = '';
  if (tab === 'pace') body = `<p class="rp-note">${esc(plan.pacing.note)}</p>
    ${plan.pacing.segments.map(([k, v]) => `<div class="rp-seg"><b>${esc(k)}</b><span>${esc(v)}</span></div>`).join('')}
    ${plan.pacing.rows.length ? `<div class="rp-table"><div class="rp-tr h"><span>Split</span><span>Pace</span><span>Clock</span></div>${plan.pacing.rows.map(([a, b, c]) => `<div class="rp-tr"><span>${a}</span><span>${b ? b + '/km' : ''}</span><b>${c}</b></div>`).join('')}</div>` : ''}
    ${!race.goalSec ? `<button class="btn ghost" data-go="settings" id="rpGoal">Add a goal time</button>` : ''}`;
  if (tab === 'fuel') body = `${plan.fuel.rows.length ? `<div class="rp-table">${plan.fuel.rows.map(([a, b, c]) => `<div class="rp-fu"><b>${a}</b><span class="muted">${b}</span><span>${c}</span></div>`).join('')}</div>` : ''}
    <p class="rp-note">${esc(plan.fuel.note)}</p>
    <div class="rp-seg"><b>Carb load · ${esc(plan.carbs.when)}</b><span>${esc(plan.carbs.text)}</span></div>`;
  if (tab === 'morning') body = `<div class="small muted" style="margin-bottom:8px">Start time <input type="time" id="rpStart" value="${race.start}" style="width:120px;display:inline-block;margin-left:6px"></div>
    ${plan.morning.map(([t, k, v]) => `<div class="rp-mo"><b>${t}</b><div><span class="rp-k">${esc(k)}</span><span>${esc(v)}</span></div></div>`).join('')}
    <div class="rp-seg" style="margin-top:12px"><b>This week</b><span>${plan.week.map(esc).join('<br>')}</span></div>`;
  if (tab === 'kit') body = plan.kit.map((k, i) => `<label class="rp-kit ${kitDone[k] ? 'on' : ''}"><input type="checkbox" data-kit="${esc(k)}" ${kitDone[k] ? 'checked' : ''}><span>${esc(k)}</span></label>`).join('');
  const days = daysBetween(today(), race.date);
  sheet(`<div class="small muted">${fmtDate(race.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}</div>
    <div class="sh-h">${esc(race.name)}</div><div class="small muted">${Math.round(race.km * 10) / 10} km${race.gain ? ` · ${race.gain} m gain` : ''}${race.goalSec ? ` · goal ${fmtClock(race.goalSec)}` : ''}</div>
    <div class="seg4 rp-tabs">${tabs.map(([k, l]) => `<button class="pb ${tab === k ? 'on' : ''}" data-rpt="${k}">${l}</button>`).join('')}</div>
    <div class="rp-body">${body}</div><button class="btn" id="close">Done</button>`, () => {
    $('#close').addEventListener('click', () => { $('#sheet').classList.add('hidden'); render(); });
    document.querySelectorAll('[data-rpt]').forEach((b) => b.addEventListener('click', () => racePlanSheet(race, b.dataset.rpt)));
    document.querySelectorAll('[data-kit]').forEach((el) => el.addEventListener('change', () => { (S.raceKit[race.date] ||= {})[el.dataset.kit] = el.checked; save(); racePlanSheet(race, 'kit'); }));
    $('#rpStart')?.addEventListener('change', (e) => { const v = e.target.value; if (!v) return; if (race.isB) S.settings.bRaces[race.idx].start = v; else S.settings.raceStart = v; save(); racePlanSheet({ ...race, start: v }, 'morning'); });
    $('#rpGoal')?.addEventListener('click', () => { S.setPage = 'races'; $('#sheet').classList.add('hidden'); });
  });
}
function pauseSheet(from) {
  let reason = 'sick';
  const draw = () => sheet(`<div class="sh-h">Pause the plan</div><div class="detail">Everything stops until you tap "I'm back". Then the plan eases you back in, more gradually the longer you were off.</div>
    <label>Why</label><div class="seg3">${Object.entries(REASONS).map(([k, l]) => `<button class="pb ${reason === k ? 'on' : ''}" data-rsn="${k}">${l}</button>`).join('')}</div>
    <label>From</label><input type="date" id="pzFrom" value="${from}">
    <label>Back on (optional)</label><input type="date" id="pzTo" value="">
    <div class="small muted" style="margin-top:6px">Leave it blank if you don't know yet.</div>
    <button class="btn" id="pzGo" style="margin-top:14px">Pause</button><button class="btn ghost" id="close">Cancel</button>`, () => {
    document.querySelectorAll('[data-rsn]').forEach((b) => b.addEventListener('click', () => { from = $('#pzFrom').value || from; reason = b.dataset.rsn; draw(); }));
    $('#close').addEventListener('click', () => $('#sheet').classList.add('hidden'));
    $('#pzGo').addEventListener('click', () => {
      const f = $('#pzFrom').value || today(); const back = $('#pzTo').value;
      S.pauses = S.pauses.filter((p) => p.to && p.to < f);
      S.pauses.push({ from: f, to: back ? addDays(back, -1) : null, reason });
      save(); $('#sheet').classList.add('hidden'); render(); if (store.get('intervalsKey')) doPush(false);
      toast({ t: 'Plan paused', s: reason === 'sick' ? 'Rest up. Tap "I\'m back" when you\'re ready.' : 'Tap "I\'m back" when you return.', ic: 'pause' });
    });
  });
  draw();
}
function endPause() {
  const p = activePause(S.pauses, today()); if (!p) return;
  if (p.from >= today()) S.pauses = S.pauses.filter((x) => x !== p);
  else p.to = addDays(today(), -1);
  save(); render(); if (store.get('intervalsKey')) doPush(false);
  const r = returnInfo(S.pauses, today());
  if (r?.rebuild) {
    sheet(`<div class="sh-h">Welcome back</div><div class="detail">${r.off} days is long enough that the old plan doesn't fit any more. Rebuild it from where you are now? Your history stays.</div>
      <button class="btn" id="rbGo">Rebuild my plan</button><button class="btn ghost" id="close">Not now</button>`, () => {
      $('#close').addEventListener('click', () => $('#sheet').classList.add('hidden'));
      $('#rbGo').addEventListener('click', () => { try { buildPlan({ keepHistory: true }); toast({ t: 'Plan rebuilt', s: 'Starting from your current fitness' }); } catch (e) { toast(e.message, 5000); } $('#sheet').classList.add('hidden'); render(); });
    });
  } else toast({ t: 'Welcome back', s: r ? `Easing you in until ${fmtDate(r.endsOn, { day: 'numeric', month: 'short' })}` : 'Straight back into the plan', ic: 'play' });
}
function watchTipsHtml(d) {
  const hrMode = (S.settings.watchTargets || 'hr') === 'hr' && store.get('intervalsKey');
  const easyish = ['easy', 'long'].includes(d.kind) && !/trail|race-pace|MP/i.test(d.title);
  const c = hrCaps(); const cap = d.kind === 'long' ? c.long : c.easy; const mx = maxHrEst();
  const est = d.kind === 'long' && planPaces() ? d.km * ((planPaces().long[0] + planPaces().long[1]) / 2) : 0;
  const tips = []; const screensSet = S.settings.screensSet ?? !!S.settings.owner;
  if (easyish) {
    tips.push(['Target', hrMode && mx ? `Heart rate ${Math.round(Math.floor(cap / mx * 100 - 10) * mx / 100)}–${cap} bpm. Your watch beeps if you drift above it; slow down or walk until it settles.` : `Heart rate under ${cap}. Pace is only a ceiling.`]);
    if (!screensSet) tips.push(['Data screen (set once on your watch)', 'Heart rate (big), heart-rate zone gauge, distance, time. Leave pace off this screen so it can\'t tempt you. Garmin Connect app → your watch → Activities & Apps → Run → Data Screens. <button class="linkbtn" id="scrDone">Done, I\'ve set it</button>']);
  } else if (['quality', 'mp', 'race'].includes(d.kind)) {
    if (!screensSet) tips.push(['Data screen (set once on your watch)', 'A second screen with lap pace (big), lap distance, heart rate, time. During a workout the watch also adds its own step screen with the target.']);
  }
  { const f = runFuel(d); if (f && est >= 75 * 60) tips.push(['Fuel', f.diy
      ? `Take ${f.what}. Set a recurring time alert every 15:00 (Run settings → Alerts → Time) for sips.${f.gels ? ` From about ${f.drinkMin + 20} min, switch to a gel every ${f.every} min.` : ''}`
      : `Take ${f.what}. ${hrMode ? `The workout beeps at ${f.first} min and then every ${f.every || f.first} min: that's your gel.` : `Set a recurring time alert every ${f.every || f.first}:00 (Run settings → Alerts → Time) and take the first gel at ${f.first} min.`} ${f.water}`]); }
  if (d.km >= 14 && !(runFuel(d) && est >= 75 * 60)) tips.push(['Drink', 'Carry 500 ml if it\'s over about 20°C or longer than 90 minutes. Sip to thirst.']);
  return `<details class="adjust watch"><summary>${icon('watch', 16)} Watch setup for this run</summary>${tips.map(([k, v]) => `<div class="rp-seg"><b>${k}</b><span>${v}</span></div>`).join('')}</details>`;
}
function readinessSheet(t, d, r) {
  const h = r.hrv, sl = r.sleep; const lines = [];
  if (h?.lastNight && h?.weekly) { const pct = Math.round((1 - h.lastNight / h.weekly) * 100); lines.push(`<b>HRV ${h.lastNight} ms</b> last night, against your 7-day average of ${h.weekly}${pct > 0 ? ` (${pct}% lower)` : ''}. Lower HRV usually means your body is still busy recovering: from training, stress, poor sleep or alcohol.`); }
  if (h?.status && /low|poor|unbalanced/i.test(h.status)) lines.push(`Garmin rates your HRV <b>${esc(String(h.status).toLowerCase())}</b>.`);
  if (sl?.score != null && sl.score < 60) lines.push(`<b>Sleep score ${sl.score}</b>${sl.hours ? ` (${sl.hours} h)` : ''}. Under 60 is a rough night.`);
  const y = addDays(t, -1);
  if (S.drinks[t] >= 1) lines.push(`You had drinks last night. Alcohol is one of the most reliable ways to flatten HRV.`);
  const hard = d && (['quality', 'mp', 'long'].includes(d.kind) || /hill repeats|\bhills\b/i.test(d.title || ''));
  const what = !d ? '' : d.kind === 'rest' ? 'It\'s a rest day anyway, so you\'re on the right track. Sleep early.'
    : hard && !d.overridden ? 'Today\'s session is a hard one. Swap it for an easy run and move the hard work later in the week if you bounce back.'
    : d.km ? 'Keep today\'s run truly easy: heart rate well under your cap, walk the hills if you need to.'
    : d.strength ? 'Lift as planned but stop each set a rep or two short, and skip anything that feels grindy.' : '';
  sheet(`<div class="sh-h">${r.level === 'red' ? 'Recovery day' : 'Go easier today'}</div>
    <div class="rd-list">${lines.map((l) => `<p>${l}</p>`).join('') || '<p>Your Garmin recovery numbers are down today.</p>'}</div>
    ${what ? `<div class="rp-seg"><b>What to do</b><span>${what}</span></div>` : ''}
    <p class="small muted">One night's numbers from your watch. If you feel genuinely good once you're moving, easy running is still fine.</p>
    ${hard && !d.overridden ? '<button class="btn" id="rdSwap">Make today easy</button>' : ''}<button class="btn ghost" id="close">Got it</button>`, () => {
    $('#close').addEventListener('click', () => $('#sheet').classList.add('hidden'));
    $('#rdSwap')?.addEventListener('click', () => { $('#sheet').classList.add('hidden'); $('#swapEasy')?.click() || (S.overrides[t] = { kind: 'easy', title: 'Easy run (recovery swap)', km: round1((d.km || 8) * 0.7), pace: 'easy', paceText: paceLabel(planPaces(), 'easy'), detail: 'Swapped for recovery. Move the hard session later in the week if you feel good.', strength: d.strength }, save(), render(), toast('Today switched to easy')); });
  });
}
function morningLogSheet(t) {
  const tw = S.weights[t], tn = S.niggles[t] || {}, td = S.drinks[t];
  sheet(`<div class="sh-h">Morning log</div><div class="small muted">Tap anything to change it.</div>
    <div class="rs-list" style="margin-top:12px">
      <button class="rs-row" data-ml="w" style="--c:var(--blue)"><span class="rs-ic">${icon('scale', 18)}</span><span class="rs-t"><b>Weight</b><span>${tw != null ? tw.toFixed(1) + ' kg' : 'Not logged'}</span></span>${icon('chevron-right', 16)}</button>
      <button class="rs-row" data-ml="b" style="--c:var(--blue)"><span class="rs-ic">${icon('heart-pulse', 18)}</span><span class="rs-t"><b>Body</b><span>${tn.pain ? `${esc(tn.area)} ${tn.pain}/10` : 'All good'}</span></span>${icon('chevron-right', 16)}</button>
      ${symOn() ? `<button class="rs-row" data-ml="s" style="--c:var(--long)"><span class="rs-ic">${icon('droplet', 18)}</span><span class="rs-t"><b>${S.settings.stage === 'post' ? 'Symptoms' : 'Cycle & symptoms'}</b><span>${S.symptoms[t] ? (S.symptoms[t].length ? S.symptoms[t].map(symLabel).join(', ').replace(/^./, (c) => c.toUpperCase()) : 'All good') : 'Not logged'}</span></span>${icon('chevron-right', 16)}</button>` : ''}
      <button class="rs-row" data-ml="d" style="--c:var(--blue)"><span class="rs-ic">${icon('wine', 18)}</span><span class="rs-t"><b>Drinks last night</b><span>${td === 0 ? 'None' : td === 1 ? '1–2' : td >= 2 ? '3+' : 'Not logged'}</span></span>${icon('chevron-right', 16)}</button>
    </div>`, () => {
    document.querySelectorAll('[data-ml]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.ml; $('#sheet').classList.add('hidden'); if (k === 'w') weightSheet(); if (k === 'b') bodySheet(); if (k === 'd') drinksSheet(); if (k === 's') symptomSheet(); }));
  });
}
function ringSheet(t, d) {
  const parts = ringParts(t); const n = parts.filter((x) => x.ok).length;
  const miss = [S.weights[t] == null && 'weight', S.niggles[t] == null && 'pain', !S.sleepFeel[t] && 'sleep', S.drinks[t] == null && 'drinks'].filter(Boolean);
  const sess = d ? (d.kind === 'rest' && !d.strength ? 'Counts as done' : d.km ? `${amt(d)}${targetText(d) ? ' · ' + targetText(d) : ''}` : `~${d.strength?.mins || 45} min`) : '';
  const st = streak((x) => S.mobility[x]);
  const rows = [
    { k: sessionLabel(d), sub: sess, ic: d?.km ? 'footprints' : 'dumbbell', act: 'session' },
    { k: 'Morning check', sub: miss.length ? `${miss.join(', ').replace(/^./, (c) => c.toUpperCase())} to log` : 'Weight, pain, sleep and drinks', ic: 'scale', act: 'checkin' },
    { k: mobName(), sub: S.mobility[t] ? 'Done' : st > 1 ? `${st}-day streak going` : '', ic: 'flame', act: 'pli' },
  ];
  const left = parts.filter((x) => !x.ok).map((x) => x.k);
  const msg = n === 3 ? 'Ring closed.' : n === 2 ? 'One to go.' : n === 1 ? 'Two to go.' : 'Close the ring.';
  const sub = n === 3 ? 'That\'s a day done properly.' : `${left.length > 1 ? left.slice(0, -1).join(', ') + ' and ' + left[left.length - 1] : left[0]} left. Plenty of day.`;
  sheet(`<div class="rs-top">${ringSvg(parts, 88)}<div><div class="sh-h" style="margin:0">${msg}</div><div class="muted">${esc(sub)}</div></div></div>
    <div class="rs-list">${rows.map((r, i) => `<button class="rs-row ${parts[i].ok ? 'ok' : ''}" data-rs="${r.act}" style="--c:${parts[i].c}"><span class="rs-ic">${icon(parts[i].ok ? 'check' : r.ic, 18)}</span><span class="rs-t"><b>${r.k}</b><span>${esc(r.sub)}</span></span>${parts[i].ok ? '' : icon('chevron-right', 16)}</button>`).join('')}</div>`, () => {
    document.querySelectorAll('[data-rs]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.rs; $('#sheet').classList.add('hidden');
      if (b.classList.contains('ok') && a === 'session') return;
      if (a === 'session') { if (d?.strength && !S.sDone[t] && d.kind === 'strength') startWorkout(t); else openDay(t); }
      if (a === 'checkin') { if (S.weights[t] == null || S.niggles[t] == null || S.drinks[t] == null || !S.sleepFeel[t]) morningSheet(); else if (symOn() && !S.symptoms[t]) symptomSheet(); else morningLogSheet(t); }
      if (a === 'pli') { if (S.mobility[t]) { delete S.mobility[t]; save(); render(); } else pliDone(t); }
    }));
  });
}
function sheet(html, after) {
  $('#sheet-card').innerHTML = `<div class="grab"></div>${html}`;
  $('#sheet').classList.remove('hidden');
  after?.();
}
function closeSheet() { $('#sheet').classList.add('hidden'); render(); }
function weightSheet() {
  const t = today(); const st = weightStats();
  const prevKey = Object.keys(S.weights).filter((k) => k < t).sort().pop();
  const prev = prevKey ? S.weights[prevKey] : null;
  const init = S.weights[t] ?? prev ?? 80;
  const lo = Math.max(30, Math.floor(init) - 20), hi = Math.min(250, Math.ceil(init) + 20), STEP = 12; // px per 0.1 kg
  let ticks = '';
  for (let i = 0, n = Math.round((hi - lo) * 10); i <= n; i++) {
    const v = lo + i / 10, whole = i % 10 === 0, half = i % 5 === 0;
    ticks += `<i class="${whole ? 'w' : half ? 'h' : ''}">${whole ? `<span>${Math.round(v)}</span>` : ''}</i>`;
  }
  const prevLbl = prevKey ? (addDays(t, -1) === prevKey ? 'yesterday' : new Date(prevKey + 'T00:00').toLocaleDateString('en-AU', { weekday: 'short' })) : '';
  sheet(`<div class="sh-h">Morning weigh-in</div><div class="muted small">After the toilet, before food or drink. The 7-day average is what counts.</div>
    <div class="wd">
      <div class="wd-read"><button class="wd-nudge" data-n="-1" aria-label="Down 0.1 kg">−</button><div><b id="wdV">${init.toFixed(1)}</b><span>kg</span></div><button class="wd-nudge" data-n="1" aria-label="Up 0.1 kg">+</button></div>
      <div class="wd-diff small muted" id="wdD">&nbsp;</div>
      <div class="wd-tape"><div class="wd-scroll" id="wdS"><div class="wd-ticks" style="--s:${STEP}px">${ticks}</div></div><div class="wd-needle"></div></div>
    </div>
    <button class="btn" id="wSave">${S.weights[t] != null ? 'Update' : 'Save'}</button>
    ${st.a7 != null ? `<div class="muted small" style="margin-top:10px;text-align:center">7-day avg ${st.a7.toFixed(1)} kg${st.delta != null ? ` · ${st.delta > 0 ? '+' : ''}${st.delta.toFixed(1)} vs last week` : ''} · ${st.streak}-day streak</div>` : ''}`, () => {
    const sc = $('#wdS'); let val = init, last = init;
    const show = () => {
      $('#wdV').textContent = val.toFixed(1);
      if (prev != null) { const d = Math.round((val - prev) * 10) / 10; $('#wdD').textContent = d === 0 ? `Same as ${prevLbl}` : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} vs ${prevLbl}`; }
    };
    const toX = (v) => Math.round((v - lo) * 10) * STEP;
    sc.scrollLeft = toX(init); show();
    sc.addEventListener('scroll', () => {
      val = Math.round((lo + Math.round(sc.scrollLeft / STEP) / 10) * 10) / 10;
      val = Math.min(hi, Math.max(lo, val));
      if (val !== last) { last = val; show(); tap(); }
    }, { passive: true });
    document.querySelectorAll('.wd-nudge').forEach((b) => b.addEventListener('click', () => {
      val = Math.min(hi, Math.max(lo, Math.round((val + +b.dataset.n / 10) * 10) / 10)); sc.scrollTo({ left: toX(val), behavior: 'smooth' });
    }));
    $('#wSave').addEventListener('click', () => { S.weights[t] = val; save(); closeSheet(); });
  });
}
// ---------- Morning check: one screen, about 10 seconds ----------
// Weight (dial), pain 0–10 (where, if any), how you slept 1–5, drinks last night. One Save.
const SLEEP_FEEL = ['', 'Awful', 'Poor', 'OK', 'Good', 'Great'];
function morningSheet() {
  const t = today(); const prevKey = Object.keys(S.weights).filter((k) => k < t).sort().pop();
  const init = S.weights[t] ?? (prevKey ? S.weights[prevKey] : 80);
  const lo = Math.max(30, Math.floor(init) - 20), hi = Math.min(250, Math.ceil(init) + 20), STEP = 12;
  let ticks = ''; for (let i = 0, n = Math.round((hi - lo) * 10); i <= n; i++) { const whole = i % 10 === 0, half = i % 5 === 0; ticks += `<i class="${whole ? 'w' : half ? 'h' : ''}">${whole ? `<span>${Math.round(lo + i / 10)}</span>` : ''}</i>`; }
  const n0 = S.niggles[t]; let pain = n0?.pain ?? 0, area = n0?.area && n0.area !== 'None' ? n0.area : '', feel = S.sleepFeel[t] || 0, dr = S.drinks[t], val = init, ill = S.unwell[t] ?? 0;
  sheet(`<div class="sh-h">Morning check</div><div class="muted small">Weigh after the toilet, before food or drink.</div>
    <div class="mc-k">Weight</div>
    <div class="wd"><div class="wd-read"><button class="wd-nudge" data-n="-1">−</button><div><b id="wdV">${init.toFixed(1)}</b><span>kg</span></div><button class="wd-nudge" data-n="1">+</button></div>
      <div class="wd-tape"><div class="wd-scroll" id="wdS"><div class="wd-ticks" style="--s:${STEP}px">${ticks}</div></div><div class="wd-needle"></div></div></div>
    <div class="mc-k">Pain or niggles <span id="pv">${pain}</span>/10</div>
    <div class="rpe-row mc-pain mc-sheet">${Array.from({ length: 11 }, (_, i) => `<button class="${pain === i ? 'on' : ''}" data-mp="${i}">${i}</button>`).join('')}</div>
    <div id="mcArea" class="${pain ? '' : 'hidden'}"><div class="chips">${NIGGLE_AREAS.map((a) => `<button class="chip ${area === a ? 'on' : ''}" data-area="${a}">${a}</button>`).join('')}</div></div>
    <div class="mc-k">Feeling unwell?</div>
    <div class="seg3">${[[0, 'No'], [1, 'Run-down'], [2, 'Sick']].map(([v, l]) => `<button class="pb ${ill === v ? 'on' : ''}" data-ill="${v}">${l}</button>`).join('')}</div>
    <div class="mc-k">How did you sleep?</div>
    <div class="seg5">${[1, 2, 3, 4, 5].map((v) => `<button class="pb ${feel === v ? 'on' : ''}" data-sf="${v}">${SLEEP_FEEL[v]}</button>`).join('')}</div>
    <div class="mc-k">Drinks last night</div>
    <div class="seg3">${[[0, 'None'], [1, '1–2'], [3, '3+']].map(([v, l]) => `<button class="pb ${dr === v ? 'on' : ''}" data-dr="${v}">${l}</button>`).join('')}</div>
    <button class="btn" id="mcSave" style="margin-top:16px">Save</button>`, () => {
    const card = $('#sheet-card'); const sc = $('#wdS'); let last = val;
    const toX = (v) => Math.round((v - lo) * 10) * STEP; sc.scrollLeft = toX(init);
    sc.addEventListener('scroll', () => { val = Math.min(hi, Math.max(lo, Math.round((lo + Math.round(sc.scrollLeft / STEP) / 10) * 10) / 10)); if (val !== last) { last = val; $('#wdV').textContent = val.toFixed(1); tap(); } }, { passive: true });
    card.querySelectorAll('.wd-nudge').forEach((b) => b.addEventListener('click', () => { val = Math.min(hi, Math.max(lo, Math.round((val + +b.dataset.n / 10) * 10) / 10)); sc.scrollTo({ left: toX(val), behavior: 'smooth' }); }));
    const pick = (sel, attr, fn) => card.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => { card.querySelectorAll(sel).forEach((x) => x.classList.toggle('on', x === b)); fn(b.dataset[attr]); tap(); }));
    pick('[data-mp]', 'mp', (v) => { pain = +v; $('#pv').textContent = pain; $('#mcArea').classList.toggle('hidden', !pain); });
    pick('[data-area]', 'area', (v) => { area = v; });
    pick('[data-sf]', 'sf', (v) => { feel = +v; });
    pick('[data-dr]', 'dr', (v) => { dr = +v; });
    pick('[data-ill]', 'ill', (v) => { ill = +v; });
    $('#mcSave').addEventListener('click', () => {
      if (pain && !area) return toast('Pick where it hurts');
      S.weights[t] = val; S.niggles[t] = pain ? { pain, area } : { pain: 0, area: 'None' };
      if (feel) S.sleepFeel[t] = feel; if (dr != null) S.drinks[t] = dr; if (ill != null) S.unwell[t] = ill;
      save(); closeSheet(); render();
      if (pain >= 4) toast('Logged. Hard sessions for the next 3 days are now easy.', 4000);
      else if (symOn() && !S.symptoms[t]) symptomSheet();
    });
  });
}
function bodySheet() {
  // One tap when all is well; only if something's off do you pick more
  const t = today(); const n = S.niggles[t];
  let ill = S.unwell[t] || 0, sore = !!(n && n.pain > 0), area = sore ? n.area : '', pain = sore ? n.pain : 3;
  sheet(`<div class="sh-h">How's your body?</div>
    <button class="btn bd-ok ${ill || sore ? 'ghost' : ''}" id="bOk">${icon('check', 18)} All good</button>
    <div class="bd-k">Something off?</div>
    <div class="seg3">
      <button class="pb ${ill === 1 ? 'on' : ''}" data-ill="1">Run-down</button>
      <button class="pb ${ill === 2 ? 'on' : ''}" data-ill="2">Sick</button>
      <button class="pb ${sore ? 'on' : ''}" id="bSore">Sore spot</button></div>
    <div id="bMore" class="${sore ? '' : 'hidden'}"><div class="bd-k">Where?</div>
      <div class="chips">${NIGGLE_AREAS.map((a) => `<button class="chip ${area === a ? 'on' : ''}" data-area="${a}">${a}</button>`).join('')}</div>
      <div class="bd-k">How bad? <b id="pv">${pain}</b>/10 <span class="muted">(4+ makes the next 3 days' hard sessions easy)</span></div>
      <input type="range" min="1" max="10" value="${pain}" id="pain" class="range"></div>
    <button class="btn ${ill || sore ? '' : 'hidden'}" id="bSave">Save</button>`, () => {
    const card = $('#sheet-card'); const upd = () => { $('#bSave').classList.toggle('hidden', !ill && !sore); $('#bOk').classList.toggle('ghost', !!(ill || sore)); }; upd();
    $('#bOk').addEventListener('click', () => { S.unwell[t] = 0; S.niggles[t] = { pain: 0, area: 'None' }; save(); tap(); closeSheet(); });
    card.querySelectorAll('[data-ill]').forEach((b) => b.addEventListener('click', () => { ill = ill === +b.dataset.ill ? 0 : +b.dataset.ill; card.querySelectorAll('[data-ill]').forEach((x) => x.classList.toggle('on', +x.dataset.ill === ill)); tap(); upd(); }));
    $('#bSore').addEventListener('click', () => { sore = !sore; $('#bSore').classList.toggle('on', sore); $('#bMore').classList.toggle('hidden', !sore); tap(); upd(); });
    card.querySelectorAll('[data-area]').forEach((c) => c.addEventListener('click', () => { area = c.dataset.area; card.querySelectorAll('[data-area]').forEach((x) => x.classList.toggle('on', x === c)); }));
    $('#pain').addEventListener('input', (e) => { pain = +e.target.value; $('#pv').textContent = pain; });
    $('#bSave').addEventListener('click', () => {
      if (sore && !area) return toast('Pick where it hurts');
      S.unwell[t] = ill; S.niggles[t] = sore ? { pain, area } : { pain: 0, area: 'None' }; save(); closeSheet();
      if (sore && pain >= 4) toast('Logged. Hard sessions for the next 3 days are now easy.', 4000);
      else if (ill) toast(ill === 2 ? 'Logged. The recovery card will factor it in.' : 'Logged. Take it easy today.');
    });
  });
}
// Cycle / perimenopause symptoms: only shown for women who turned it on in Settings → You
function symOn() { const st = S.settings; return st.sex === 'f' && st.symTrack !== false && ['cycles', 'peri', 'post'].includes(st.stage); }
function symptomSheet() {
  const t = today(); let cur = new Set(S.symptoms[t] || []);
  const opts = SYMPTOMS.filter(([k]) => S.settings.stage !== 'post' || !['period', 'heavy', 'cramps'].includes(k));
  const draw = () => {
    sheet(`<div class="sh-h">How's your body today?</div><div class="muted small">Tap any that apply. Two or more on a hard day and the coach offers to make it easy.</div>
      <div class="sym-grid">${opts.map(([k, l]) => `<button class="pb ${cur.has(k) ? 'on' : ''}" data-sym="${k}">${l}</button>`).join('')}</div>
      <button class="btn" id="symSave">${cur.size ? 'Save' : 'All good'}</button>`, () => {
      document.querySelectorAll('[data-sym]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.sym; cur.has(k) ? cur.delete(k) : cur.add(k); if (k === 'heavy' && cur.has('heavy')) cur.add('period'); draw(); }));
      $('#symSave').addEventListener('click', () => { S.symptoms[t] = [...cur]; save(); closeSheet(); });
    });
  };
  draw();
}
function drinksSheet() {
  const t = today();
  sheet(`<div class="sh-h">Drinks last night?</div>
    <div class="seg3" style="margin-top:12px">${[[0, 'None'], [1, '1–2'], [3, '3+']].map(([v, l]) => `<button class="pb big ${S.drinks[t] === v ? 'on' : ''}" data-dr="${v}">${l}</button>`).join('')}</div>
    <div class="muted small" style="margin-top:12px">${dryHtml()}</div>`, () => {
    $('#sheet-card').querySelectorAll('[data-dr]').forEach((b) => b.addEventListener('click', () => { S.drinks[t] = +b.dataset.dr; save(); closeSheet();
      if (S.settings.afYear?.start && +b.dataset.dr > 0) toast('Logged, honestly. One night doesn\'t undo the year: pick it back up today.', 5000); }));
  });
}
function warmupSheet(w) {
  sheet(`<div class="sh-h">${esc(w.title)}</div><div class="muted small">${esc(w.note)}</div>${exRows(w.ex)}<button class="btn" id="close">Done</button>`, () => $('#close').addEventListener('click', () => $('#sheet').classList.add('hidden')));
}

// ---------- Workout mode ----------
// "How did it feel?" after the last set. Target is 2–3 reps left in the tank (RIR-based autoregulation).
// Too light: up one weight next time (or +2 reps / more time if there's nowhere to go). Too heavy: the reverse.
const REPS_RE = /^(\d+)×(\d+)(?:[–-](\d+))?/;
const TIME_RX = /(\d+)(?:[–-]\d+)?\s*(s|min)\b/;
function feelPlan(snap, v) {
  if (!v) return { text: 'Staying here. That’s the target.', apply: () => {} };
  const tm = String(snap.sets).match(TIME_RX);
  if (tm) {
    const cur = S.times[snap.id] || (tm[2] === 'min' ? +tm[1] * 60 : +tm[1]); const nx = stepTime(cur, v);
    return { text: `Next time: ${nx >= 60 && nx % 60 === 0 ? nx / 60 + ' min' : nx + ' s'}`, apply: () => { S.times[snap.id] = nx; } };
  }
  const repStep = () => {
    const m = String(snap.sets).match(REPS_RE); if (!m) return null;
    const cur = S.repAdj[snap.id] || 0; const nx = Math.max(-4, Math.min(6, cur + 2 * v));
    if (nx === cur || +m[2] + nx < 3) return null;
    return { text: `Next time: ${v > 0 ? '2 more' : '2 fewer'} reps a set`, apply: () => { if (nx) S.repAdj[snap.id] = nx; else delete S.repAdj[snap.id]; } };
  };
  if (snap.load != null) {
    const r = stepLoad(snap.load, v, kbList(), equip()?.dbUnit === 'kg' ? dbLadder(equip()) : null);
    if (!r.capped) {
      const kg = typeof r.load === 'number' ? `${r.load} kg` : /^Mini /.test(r.load) ? miniLabel(r.load).toLowerCase() : r.load.replace(/^DB /, '');
      return { text: `Next time: ${kg}${S.repAdj[snap.id] ? ', back to the base reps' : ''}`, apply: () => { S.loads[snap.id] = r.load; S.loadLog.push({ date: today(), id: snap.id, load: r.load }); delete S.repAdj[snap.id]; } };
    }
    return repStep() || { text: v > 0 ? 'Heaviest you own: slow the lowering to 3 s instead.' : 'Lightest you own: cut 2 reps and slow down.', apply: () => {} };
  }
  return repStep() || { text: v > 0 ? 'Slow the lowering to 3 s next time.' : 'Shorter range or fewer reps next time.', apply: () => {} };
}
// Apply ratings once the session is over (on finish, or when a later session starts)
function applyFeel(upTo) {
  let n = 0;
  Object.entries(S.feel).forEach(([dt, m]) => { if (dt > upTo) return; Object.values(m).forEach((f) => { if (f.done) return; feelPlan(f, f.v).apply(); f.done = true; n++; }); });
  Object.keys(S.feel).filter((dt) => dt < addDays(today(), -60)).forEach((dt) => delete S.feel[dt]);
  if (n) save();
}
// Leaks: hops and skipping swap for low-impact moves until 3 leak-free runs in a row; heavy lifts get a breathing cue
function leaksOn() { return S.settings.sex === 'f' && !!S.settings.leaks; }
function lowImpact(list) {
  if (!leaksOn() || !list) return list;
  const free = leakTrend(S.leakLog, today(), daysBetween).leakFree;
  return list.map((e) => {
    if (!free && e.id === 'pogo-hops') return { ...e, id: 'fast-calf-raise', name: 'Fast calf raises (no hopping)', load: null, kg: 'BW', note: 'Quick up, slow down. Hops come back after 3 leak-free runs in a row.' };
    if (!free && e.id === 'jump-rope') return { ...e, id: 'march-in-place', name: 'Brisk marching on the spot' };
    if (['swings', 'goblet-squat', 'single-leg-rdl', 'reverse-lunge', 'bulgarian-split-squat', 'suitcase-carry'].includes(e.id)) return { ...e, note: [e.note, 'Squeeze your pelvic floor and breathe out as you lift.'].filter(Boolean).join(' ') };
    return e;
  });
}
const PF_EX = [{ id: 'pf-slow', name: 'Slow holds', sets: '10 × up to 10 s hold, 10 s rest', kg: '' }, { id: 'pf-quick', name: 'Quick squeezes', sets: '10 × 1 s', kg: '' }, { id: 'pf-knack', name: 'The knack', sets: '5 practice coughs', kg: '' }];
function withRepAdj(sess) {
  if (!sess) return sess;
  return { ...sess, ex: sess.ex.map((e) => { const a = S.repAdj[e.id]; if (!a) return e; const m = String(e.sets).match(REPS_RE); if (!m) return e;
    return { ...e, sets: String(e.sets).replace(REPS_RE, `${m[1]}×${Math.max(3, +m[2] + a)}${m[3] ? '–' + Math.max(3, +m[3] + a) : ''}`) }; }) };
}
function startWorkout(date) {
  applyFeel(addDays(date, -1));
  const d = dayFor(date); if (!d?.strength) return;
  const make = () => { const f0 = withRepAdj(strengthSession(d.strength.type, kbList(), S.loads, equip(), { phaseWeek: d.strength.phaseWeek })); const f = f0 && { ...f0, ex: lowImpact(f0.ex) }; return S.express?.[date] ? expressSession(f, S.express[date]) : f; };
  S.wo = S.wo || {}; const state = (S.wo[date] ||= { block: 0, ticks: {} });
  openWorkout({
    date, session: make(), refresh: make, refuel: (() => { const w = latestWeight(); if (w) return `About ${Math.round(w * 0.3 / 5) * 5} g of protein in the next 2 hours. That's about 0.3 g per kilo of body weight.`; const dd = dayFor(date); const f = dd && fuelPlan(dd, null); return f ? f.short[1].replace(/^Now: /, '') : ''; })(),
    named: (t) => named(t, 'wodone', date),
    autosave: (session, ticks) => { record(S.exHist, sessionEntries(session, ticks, date, S.times)); S.sDone[date] = true; save(); },
    progress: (items) => { // biggest real gain since the earliest logged session (up to ~4 months back)
      let best = null;
      items.forEach((e) => { const h = (S.exHist[e.id] || []).filter((x) => x.date < date && daysBetween(x.date, date) <= 130); const first = h[0]; const a = loadKg(first?.load), b = loadKg(e.kg);
        if (a && b && b > a * 1.08 && (!best || b / a > best.r)) best = { r: b / a, txt: `${e.name.replace(/^Arm finisher: /, '').replace(/\s*\(.*?\)/g, '')}: ${first.load} → ${e.kg} since ${fmtDate(first.date, { month: 'long' })}.` }; });
      return best?.txt || ''; }, times: S.times, setTime: (id, secs) => { S.times[id] = secs; save(); }, notes: S.exNotes, setNote: (id, txt) => { if (txt) S.exNotes[id] = txt; else delete S.exNotes[id]; save(); }, warmup: (() => { const w0 = strengthWarmup({ type: d.strength.type }); const w = w0 && { ...w0, ex: lowImpact(w0.ex) }; return w && S.express?.[date] ? { ...w, title: 'Warm-up · 2 min', note: 'Quick version: just enough to get moving before the first set.', ex: w.ex.filter((x) => !/jump-rope|skipping/i.test(x.id + x.name)).slice(0, 2) } : w; })(), lib: LIB, state, kb: kbList(),
    save: () => { store.set('wo', S.wo); },
    setLoad: (id, cur, dir) => {
      const c = /^\d+(\.\d+)?$/.test(cur) ? +cur : cur;
      const { load, capped } = stepLoad(c, dir, kbList(), equip()?.dbUnit === 'kg' ? dbLadder(equip()) : null);
      if (capped) { toast(dir > 0 ? 'Heaviest option: add a set, a pause, or slower lowering instead.' : 'Already the lightest option.', 3500); return false; }
      S.loads[id] = load; S.loadLog.push({ date: today(), id, load }); save(); return true;
    },
    feel: (S.feel[date] ||= {}),
    feelText: (snap, v) => feelPlan(snap, v).text,
    setFeel: (snap, v) => { const m = (S.feel[date] ||= {}); if (m[snap.id]?.v === v && !m[snap.id].done) delete m[snap.id]; else if (!m[snap.id]?.done) m[snap.id] = { ...snap, v }; save(); },
    last: (id) => lastTime(S.exHist, id, date),
    previewPBs: (session, ticks) => findPBs(S.exHist, sessionEntries(session, ticks, date, S.times)),
    onFinish: (_st, session, ticks) => {
      const entries = sessionEntries(session, ticks, date, S.times);
      const pbs = findPBs(S.exHist, entries);
      record(S.exHist, entries);
      pbs.forEach((p) => { S.pbs = S.pbs.filter((x) => !(x.id === p.id && x.date === date)); S.pbs.push({ id: p.id, name: p.name, load: p.entry.load, date }); });
      S.sDone[date] = true; save(); applyFeel(date);
      toast(pbs.length ? { t: `${pbs.length} new best${pbs.length > 1 ? 's' : ''}`, s: pbs.map((p) => `${p.name} ${p.entry.load}`).join(' · '), ic: 'trophy' } : 'Strength logged. Nice work.');
    },
    onClose: () => render(),
  });
}

// ---------- Coach voice ----------
const unfilteredOn = () => S.settings.unfilteredUnlocked && S.settings.tone === 'unfiltered' && hasPack();
function headline(d) {
  if (!unfilteredOn() || d.niggleAdjusted || d.paused || d.returning || d.kind === 'race') return { text: coachLine(d) };
  const u = unfilteredLine(d, { mobName: mobName(), t: today(), addDays, dayFor, sDone: S.sDone, drinks: S.drinks, weights: S.weights, mobility: S.mobility, offences: repeatOffences(coachApi()), hour: new Date().getHours(), daysToRace: S.settings.raceDate ? daysBetween(today(), S.settings.raceDate) : 0 });
  return u || { text: coachLine(d) };
}
function latestWeight() { const ks = Object.keys(S.weights).sort(); return ks.length ? S.weights[ks[ks.length - 1]] : null; }
function openFuel(d) {
  const f = fuelPlan(d, latestWeight()); if (!f) return;
  sheet(`<div class="sh-h">${esc(f.title)}</div><div class="fuel">${f.rows.map(([k, when, what, why]) => `<div class="fuel-row open"><div class="fk">${esc(k)}</div><div class="fw"><b>${esc(when)}</b><span>${esc(what)}</span><p class="small muted">${esc(why)}</p></div></div>`).join('')}</div><button class="btn" id="close">Done</button>`, () => $('#close').addEventListener('click', () => $('#sheet').classList.add('hidden')));
}
function coachLine(d) {
  const km = d.km ? Math.round(d.km) : 0;
  if (d.paused) return /Sick/.test(d.title) ? 'Paused. Rest and get well.' : /Injured/.test(d.title) ? 'Paused. Let it heal.' : 'Paused. Enjoy the break.';
  if (d.niggleAdjusted) return 'Easy today. Look after that niggle.';
  if (d.busy && d.kind === 'easy') return 'Busy week. This one\'s optional.';
  if (d.kind === 'race') return /^B RACE/.test(d.title) ? `${d.title.replace(/^B RACE: /, '')}. Run it as training.` : 'Race day. Start slow, finish proud.';
  if (d.kind === 'rest') return 'Rest day. Recovery is training too.';
  if (d.kind === 'strength') return isLegFree(d.strength?.type) ? 'Upper body day. Build the frame.' : 'Strength day. Strong legs run longer.';
  if (/hill repeats|\bhills\b/i.test(d.title)) return 'Hill day. Push up, walk down.';
  if (d.kind === 'long') return /MP|race-pace finish/.test(d.title) ? `Long ${km} with a race-pace finish.` : /Trail/.test(d.title) ? `Trail long run. ${km} km of hills.` : `Long ${km} today. Slow is the point.`;
  if (d.kind === 'mp') return 'Practise race pace today.';
  if (d.kind === 'quality') return /Threshold|Tempo/.test(d.title) ? 'Threshold day. Comfortably hard.' : /Interval/.test(d.title) ? 'Intervals. Quick and controlled.' : 'Quality session today.';
  if (/shake/i.test(d.title)) return 'Shake-out. Short and loose.';
  if (d.hillSprints) return `Easy ${km}, then hill sprints.`;
  return `Easy ${km} today. Keep it chatty.`;
}

// ---------- Today ----------
function renderToday() {
  if (!S.plan) {
    view.innerHTML = `<div class="card hero"><div class="t">Let's build your plan</div><div class="detail">Set your race, goal and schedule. The plan starts from your real training.</div><button class="btn" data-go="settings">Set up</button></div>`;
    return;
  }
  const t = today(); const d = dayFor(t); const w = weekFor(t); const r = readiness(S.recovery);
  const done = kmOnDate(S.activities, t);
  const fresh = newMilestones();
  let html = '';
  let celebrateHtml = '';
  if (fresh.length) celebrateHtml = `<div class="celebrate"><div class="burst">${icon('trophy', 28)}</div><div><b>${esc(fresh[0].label)}</b><div class="small muted">Milestone unlocked${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}</div></div><button class="icon" id="msOk">${icon('check', 18)}</button></div>`;
  // Hero: full-bleed poster
  const cd = countdownText();
  const dateLine = `${esc(fmtDate(t, { weekday: 'long', day: 'numeric', month: 'short' }))}${d?.phase ? ` · ${d.phase} week ${w ? w.week : ''}` : ''}${cd ? `<span class="p-count">${esc(cd)}</span>` : ''}`;
  const ring = `<button class="ringbtn" id="ringBtn" aria-label="Today's progress">${ringSvg(ringParts(t), 56)}</button>`;
  if (!d) {
    const first = S.plan.weeks[0].mon;
    html += `<section class="poster k-rest-art">${sceneHtml('rest')}<div class="p-top"><span>${dateLine}</span>${ring}</div><h1>${t < first ? 'Plan starts ' + fmtDate(first, { day: 'numeric', month: 'short' }) : 'Plan complete. Well run.'}</h1><p class="p-sub">${t < first ? 'Easy running until then.' : 'Recover and enjoy it.'}</p>${t >= first ? '<button class="btn" data-go="settings" id="nextRace" style="margin-top:14px">Set your next race</button>' : ''}</section>`;
  } else {
    const isHard = ['quality', 'mp'].includes(d.kind) || (d.kind === 'long' && /MP|race-pace finish/.test(d.title));
    const runDone = d.km && done >= d.km * 0.6;
    const wu = d.km ? runWarmup(d) : null;
    const strDone = d.strength && S.sDone[t];
    // Everything planned today is done: the hero becomes the result, not the instruction
    const allDone = (d.km || d.strength) && (!d.km || runDone) && (!d.strength || strDone);
    const runsToday = S.activities.filter((a) => a.date === t && a.type === 'run');
    const main = runsToday.sort((a, b) => b.km - a.km)[0];
    const doneHead = (() => { const pool = d.km ? [`${done} km banked.`, `${done} km. Job done.`, `That's ${done} km in the legs.`] : ['Strength banked.', 'Session done. Frame built.', 'Done. That\'s how it\'s built.']; let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return pool[Math.abs(h) % pool.length]; })();
    const justDone = allDone && store.get('doneShimmer') !== t; if (justDone) store.set('doneShimmer', t);
    html += `<section class="poster k-${d.kind}-art${allDone ? ' is-done' : ''}${justDone ? ' just-done' : ''}">${sceneHtml(d.kind)}
      <div class="p-top"><span>${dateLine}</span>${ring}</div>

      ${allDone ? `<h1>${esc(doneHead)}</h1>` : (() => { const h = headline(d); return `<h1${h.callout ? ' class="callout"' : ''}>${esc(h.text)}</h1>${h.sub ? `<p class="p-hsub">${esc(h.sub)}</p>` : ''}`; })()}
      ${allDone ? `<div class="p-meta done">${icon('check', 16)}<span>${esc(sessionLabel(d))}</span>${d.km ? `<b>${done} km</b>${main?.sec && main?.km ? `<span class="muted">${fmtPaceStr(main.sec / main.km)}/km</span>` : ''}${main?.hr ? `<span class="muted">HR ${main.hr}</span>` : ''}` : ''}${d.km && d.strength ? `<span class="muted">+ strength</span>` : ''}</div>`
      : `<div class="p-meta"><span class="dot k-${d.kind}"></span><span>${esc(d.title)}</span>${d.km ? `<b>${amt(d)}</b>` : ''}${targetText(d) ? `<span class="muted">${esc(targetText(d))}</span>` : ''}</div>`}
      ${d.detail && !allDone && !['strength', 'rest'].includes(d.kind) ? `<details class="p-more"><summary>${icon('info', 15)} Details</summary><p>${esc(d.detail)}</p></details>` : ''}
      ${d.niggleNote ? `<p class="p-warn">${icon('triangle-alert', 15)} ${esc(d.niggleNote)}</p>` : ''}
      ${d.returning ? `<p class="p-sub2">${icon('play', 14)} Easing back in after ${d.returning.off} days off · until ${fmtDate(d.returning.endsOn, { day: 'numeric', month: 'short' })}</p>` : ''}
      <div class="p-actions">${d.paused ? `<button class="btn" id="backBtn">${icon('play', 16)} I'm back</button>` : ''}
        ${d.strength && !strDone ? `<button class="btn" id="startWo">${icon('play', 16)} ${S.wo?.[t] ? 'Resume' : 'Start'} ${d.kind === 'strength' ? 'session' : 'strength'} · ${d.strength.mins || 40} min</button>` : ''}
        ${((d.strength && !strDone) || (d.km && !runDone)) && !d.paused && d.kind !== 'race' ? `<button class="btn ghost" id="sotBtn">${icon('timer', 16)} ${d.express ? `${d.express}-min version · change` : 'Short on time?'}</button>` : ''}
        ${wu && !runDone ? `<button class="btn ghost" id="wuBtn">${icon('timer', 16)} Drills</button>` : ''}
        ${runDone && !allDone ? `<span class="donepill">${icon('check', 15)} ${done} km run</span>` : ''}
        ${strDone && !allDone ? `<span class="donepill">${icon('check', 15)} Strength done</span>` : ''}
      </div>
      ${(() => { const f = fuelPlan(d, latestWeight()); if (!f) return ''; const after = runDone || strDone; if (after && S.fueled[t]) return ''; return `<div class="p-fuel">${icon('utensils', 15)}<button class="p-fuel-t" id="fuelBtn"><b>${after ? 'Refuel' : 'Fuel'}</b> ${esc(f.short[after ? 1 : 0])}</button>${after ? `<button class="p-fuel-ok" id="ateBtn">${icon('check', 15)} Eaten</button>` : icon('chevron-right', 15)}</div>`; })()}
      ${d.strength && d.kind !== 'strength' && !allDone ? `<p class="p-sub2">${icon('dumbbell', 14)} Plus ${esc(d.strength.title)}</p>` : ''}
    </section>`;
  }
  html += celebrateHtml;
  html += safeHtml(recoveryHtml, 'recovery');
  if (leaksOn()) {
    const tr = leakTrend(S.leakLog, t, daysBetween);
    const ranToday = S.activities.some((a) => a.type === 'run' && a.date === t && a.km >= 2);
    if (ranToday && S.leakLog[t] == null) html += `<div class="card leak"><b>Any leaks on today's run?</b><div class="small muted" style="margin:2px 0 10px">Private, on this phone. It tracks your progress over the next few months.</div><div class="seg3">${[[0, 'None'], [1, 'A little'], [2, 'A lot']].map(([v, l]) => `<button class="pb" data-leak="${v}">${l}</button>`).join('')}</div></div>`;
    if (!S.pfDone[t]) { let st = 0; for (let i = 1; S.pfDone[addDays(t, -i)]; i++) st++;
      const trendLine = tr.recentN >= 3 ? (tr.olderN >= 3 && tr.recentFree > tr.olderFree ? `Leak-free runs: ${tr.recentFree} of your last ${tr.recentN}, up from ${tr.olderFree} of ${tr.olderN} before. It's working.` : `Leak-free runs: ${tr.recentFree} of your last ${tr.recentN}.`) : 'Pelvic floor training usually takes about 12 weeks to show. Daily is what counts.';
      html += `<div class="card prehab"><div class="row between"><div><div class="rw-k">${icon('sparkles', 13)} Coach</div><b>Pelvic floor · 5 min</b></div><button class="btn ghost sm" id="pfDoneBtn">Done</button></div>
        <p class="ph-why">${esc(trendLine)}${st >= 2 ? ` ${st} days in a row.` : ''} Lying down is easiest to start; standing is the goal, because that's how you run.</p>
        <details class="p-more"><summary>${icon('list', 15)} The 3 exercises</summary>${exRows(PF_EX)}<p class="small muted">If your physio gave you a different routine, do theirs and tap Done.</p></details></div>`; }
  }
  if (d?.prehab && d.km && kmOnDate(S.activities, t) >= d.km * 0.6 && !S.prehabDone?.[t]) {
    html += `<div class="card prehab"><div class="row between"><div><div class="rw-k">${icon('sparkles', 13)} Coach</div><b>Runner prehab · 8 min</b></div><button class="btn ghost sm" id="phDone">Done</button></div>
      <p class="ph-why">That run put about ${(() => { const rs = S.activities.filter((a) => a.date === t && a.type === 'run'); const st = rs.reduce((n, a) => n + (a.cad && a.sec ? a.cad * a.sec / 60 : a.km * 1000), 0); return (Math.round(st / 100) * 100).toLocaleString(); })()} steps through your calves, hips and feet. Eight minutes now, while they're warm, builds the strength that keeps Achilles and shin niggles from showing up at 30 km. Cheapest injury insurance you'll buy.</p>
      <details class="p-more"><summary>${icon('list', 15)} The ${PREHAB.ex.length} exercises</summary>${exRows(prehabEx())}</details></div>`;
  }
  // Race week
  { const rw = raceWeekRace(t); if (rw) { const dd = daysBetween(t, rw.date); const plan = racePlan(rw, {}); const kd = Object.values(S.raceKit[rw.date] || {}).filter(Boolean).length;
    html += `<button class="rw-card" id="rwOpen"><div><div class="rw-k">${dd === 0 ? 'Race day' : 'Race week'}</div><b>${esc(rw.name)}${dd === 0 ? '' : dd === 1 ? ' tomorrow' : ` in ${dd} days`}</b><span>Pacing · fuel · race morning · kit ${kd}/${plan.kit.length}</span></div>${icon('chevron-right', 18)}</button>`; S._rw = rw; } }
  // Unplanned break detected
  if (d && !d.paused) {
    const g = detectGap({ activities: S.activities, pauses: S.pauses, today: t, dayFor, firstUse: store.get('firstUse') });
    if (g && store.get('gapDismissed') !== g.from) { S._gap = g; html += `<div class="line-item gap"><div><b>No runs for ${g.days} days</b><div class="small muted">Sick or away? I'll ease you back in instead of picking up where the plan left off.</div></div><div class="col-btns"><button class="btn" id="gapYes">Ease me back</button><button class="btn ghost" id="gapNo">I'm fine</button></div></div>`; }
  }
  // Backup nudge: after a week of use, then monthly
  { const lb = store.get('lastBackup'); const fu = store.get('firstUse'); const snooze = store.get('bkSnooze');
    const due = fu && daysBetween(fu, t) >= 7 && (!lb || daysBetween(lb.slice(0, 10), t) >= 30) && (!snooze || daysBetween(snooze, t) >= 7);
    if (due) html += `<div class="line-item"><div><b>Back up your data</b><div class="small muted">${lb ? 'Last backup over a month ago.' : 'Your plan and history only live on this phone.'}</div></div><div class="col-btns"><button class="btn ghost" id="bkNudge">Back up</button><button class="pb" id="bkLater">Later</button></div></div>`; }
  // Morning check-in
  const tw = S.weights[t], tn = S.niggles[t], td = S.drinks[t];
  const an = activeNiggle();
  if (!(tw != null && tn != null && td != null)) html += `<h2>Morning check-in</h2><div class="checkin">
    <button class="ci ${tw != null ? 'ok' : ''}" id="ciW">${icon('scale', 20)}<span class="ci-k">Weight</span><b>${tw != null ? tw.toFixed(1) : 'Log'}</b></button>
    <button class="ci ${tn != null ? (tn.pain >= 4 || S.unwell[today()] === 2 ? 'bad' : 'ok') : ''}" id="ciB">${icon('heart-pulse', 20)}<span class="ci-k">Body</span><b>${tn == null ? 'Check' : tn.pain ? `${esc(tn.area.split(' ')[0])} ${tn.pain}` : S.unwell[today()] === 2 ? 'Sick' : S.unwell[today()] === 1 ? 'Run-down' : 'Good'}</b></button>
    <button class="ci ${td != null ? 'ok' : ''}" id="ciD">${icon('wine', 20)}<span class="ci-k">Drinks</span><b>${td == null ? 'Log' : td === 0 ? (S.settings.afYear?.start ? `Day ${afStats().year.day}` : 'None') : td === 1 ? '1–2' : '3+'}</b></button>
  </div>`;
  if (an && !(tn && tn.pain >= 4)) html += `<p class="inline-warn">${icon('triangle-alert', 15)} ${esc(an.area)} ${an.pain}/10 logged recently. The next few days are adjusted.</p>`;
  html += safeHtml(bodyAlertsHtml, 'alerts');
  html += safeHtml(coachHtml, 'coach');
  html += safeHtml(planRulesHtml, 'rules');
  html += safeHtml(missedStrengthHtml, 'missed');
  // This week
  // Mobility
  if (!S.mobility[t]) {
  const pStreak = streak((x) => S.mobility[x]);
  html += `<div class="line-item"><div><b>${esc(mobName())}</b>${unfilteredOn() && !S.mobility[t] ? `<div class="pli-uf">${esc(pliLine(t))}</div>` : ''}<div class="small muted">Focus on ${esc(mobilityFocus(d))}${pStreak ? ` · ${icon('flame', 13, 'flame')} ${pStreak} days` : ''}</div></div><button class="btn ${S.mobility[t] ? 'done' : 'ghost'}" id="mobDone">${S.mobility[t] ? icon('check', 16) + ' Done' : 'Mark done'}</button></div>`;
  }
  // Monthly waist: appears once a month has passed since the last measurement and stays until it's logged
  if (waistDue()) { const wl = Object.keys(S.waist || {}).sort().pop();
    html += `<div class="line-item"><div><b>Waist check</b><div class="small muted">${wl ? `Monthly. Last: ${S.waist[wl]} cm on ${fmtDate(wl, { day: 'numeric', month: 'short' })}` : 'Once a month, same spot and time of day'}</div></div><button class="btn ghost" id="waistToday" style="width:auto;margin:0">Measure</button></div>`; }
  // Weekly check-in
  const dow = dayIndex(t);
  // (weekly check-in now lives at the top of Progress on Sundays and Mondays)
  if (w) {
    const pk = plannedKm(w), ak = actualKm(w);
    const stripHtml = (wk) => { let h = `<div class="week7">`; weekDays(wk).forEach((x, i) => {
        const ok = x.date <= t && sessionDone(x, x.date) && x.kind !== 'rest';
        const missed = x.date < t && !ok && x.kind !== 'rest';
        h += `<button class="d7 ${x.date === t ? 'today' : ''} ${ok ? 'ok' : ''} ${missed ? 'miss' : ''}" data-day="${x.date}"><span class="n">${DAY_NAMES[i][0]}</span><span class="bub k-${x.kind}-soft">${ok ? icon('check', 16) : x.km ? (prescription(x)?.by === 'min' ? `${x.min}′` : Math.round(x.km)) : x.strength ? icon('dumbbell', 15) : ''}</span></button>`; });
      const pk2 = plannedKm(wk), ak2 = actualKm(wk);
      return h + `</div><div class="vol"><div class="prog"><i style="width:${Math.min(100, (ak2 / (pk2 || 1)) * 100)}%"></i></div><span><b>${ak2}</b> / ${pk2} km</span></div>`; };
    const nw = weekFor(addDays(w.mon, 7));
    html += `<div class="wk-head"><h2 id="wkTitle">This week</h2>${nw ? '<div class="wk-dots"><i class="on"></i><i></i></div>' : ''}</div>
      <div class="wk-swipe" id="wkSwipe"><div class="wk-pane">${stripHtml(w)}</div>${nw ? `<div class="wk-pane">${stripHtml(nw)}</div>` : ''}</div>`;
    const lw = weekFor(addDays(w.mon, -1));
    if (lw && S.activities.length) {
      const ratio = actualKm(lw) / (plannedKm(lw) || 1);
      if (ratio < 0.7) html += `<div class="line-item"><div><b>Last week: ${Math.round(ratio * 100)}% of plan</b><div class="small muted">If that's a pattern, rebuild from your real training.</div></div><button class="btn ghost" id="rebuild">Rebuild</button></div>`;
      else if (ratio > 1.15) html += `<p class="inline-warn">${icon('triangle-alert', 15)} Last week: ${Math.round(ratio * 100)}% of plan. Extra km is how injuries start.</p>`;
    }
  }
  view.innerHTML = html;
  const p = planPaces();
  { const n = ringParts(t).filter((x) => x.ok).length; if (S._ringPrev != null && n > S._ringPrev) $('#ringBtn svg')?.classList.add('bump'); S._ringPrev = n; }
  $('#ringBtn')?.addEventListener('click', () => ringSheet(t, d));
  $('#msOk')?.addEventListener('click', () => { fresh.forEach((m) => { S.milestones[m.id] = today(); }); store.set('milestones', S.milestones); render(); });
  $('#readyBtn')?.addEventListener('click', () => readinessSheet(t, d, r));
  document.querySelectorAll('[data-rcswap]').forEach((b) => b.addEventListener('click', () => $('#swapEasy').click()));
  $('#rcOk')?.addEventListener('click', () => { (S.alertsSeen ||= {}).recovery = today(); save(); render(); });
  $('#swapEasy')?.addEventListener('click', () => {
    S.overrides[t] = { kind: 'easy', title: 'Easy run (recovery swap)', km: round1((d.km || 8) * 0.7), pace: 'easy', paceText: paceLabel(p, 'easy'), detail: 'Swapped for recovery. Move the hard session later in the week if you feel good.', strength: d.strength };
    save(); render(); toast('Today switched to easy');
  });
  $('#wuBtn')?.addEventListener('click', () => warmupSheet(runWarmup(d)));
  $('#startWo')?.addEventListener('click', () => startWorkout(t));
  $('#sotBtn')?.addEventListener('click', () => shortOnTimeSheet(t));
  $('#backBtn')?.addEventListener('click', endPause);
  bindFuelChips(render);
  document.querySelectorAll('[data-alert]').forEach((b) => b.addEventListener('click', () => { (S.alertsSeen ||= {})[b.dataset.alert] = today(); save(); render(); }));
  document.querySelectorAll('[data-symeasy]').forEach((b) => b.addEventListener('click', () => { const d = dayFor(t); (S.alertsSeen ||= {})[b.dataset.symeasy] = t;
    S.overrides[t] = { kind: 'easy', title: 'Easy run (rough-day swap)', km: round1(Math.min(d.km || 6, 8) * 0.8), pace: 'easy', paceText: paceLabel(planPaces(), 'easy'), detail: 'Swapped because of how you felt this morning. Keep it truly easy. If you feel good later in the week, move the hard session there.', strength: d.strength };
    save(); render(); if (store.get('intervalsKey')) doPush(false); toast('Today switched to easy'); }));
  $('#pfDoneBtn')?.addEventListener('click', () => { S.pfDone[t] = true; save(); toast({ t: 'Pelvic floor done', s: 'Small daily work, big payoff' }); render(); });
  document.querySelectorAll('[data-leak]').forEach((b) => b.addEventListener('click', () => { S.leakLog[t] = +b.dataset.leak; save(); const tr = leakTrend(S.leakLog, t, daysBetween);
    toast(tr.recentN >= 3 ? { t: `Leak-free: ${tr.recentFree} of your last ${tr.recentN} runs`, s: tr.leakFree ? 'Hops and skipping are back in your sessions' : 'Keep up the daily routine' } : 'Logged. Trend shows after 3 runs.'); render(); }));
  $('#phDone')?.addEventListener('click', () => { (S.prehabDone ||= {})[t] = true; save(); toast({ t: 'Prehab done', s: 'Legs looked after' }); render(); });
  { const sw = $('#wkSwipe'); if (sw) sw.addEventListener('scroll', () => { const n = Math.round(sw.scrollLeft / sw.clientWidth); $('#wkTitle').textContent = n ? 'Next week' : 'This week'; document.querySelectorAll('.wk-dots i').forEach((d, k) => d.classList.toggle('on', k === n)); }, { passive: true }); }
  $('#rwOpen')?.addEventListener('click', () => racePlanSheet(S._rw));
  $('#gapYes')?.addEventListener('click', () => { const g = S._gap; S.pauses.push({ from: g.from, to: g.to, reason: 'away' }); save(); render(); if (store.get('intervalsKey')) doPush(false); toast({ t: 'Got it', s: 'The next couple of weeks ease you back in', ic: 'play' }); });
  $('#gapNo')?.addEventListener('click', () => { store.set('gapDismissed', S._gap.from); render(); });
  $('#bkNudge')?.addEventListener('click', () => { S.setPage = 'app'; go('settings'); });
  $('#bkLater')?.addEventListener('click', () => { store.set('bkSnooze', today()); render(); });
  $('#fuelBtn')?.addEventListener('click', () => openFuel(d));
  $('#ateBtn')?.addEventListener('click', () => { S.fueled[t] = true; save(); toast('Nice. Protein in, recovery on.'); render(); });
  $('#ciW')?.addEventListener('click', weightSheet);
  $('#ciB')?.addEventListener('click', bodySheet);
  $('#ciD')?.addEventListener('click', drinksSheet);
  $('#waistToday')?.addEventListener('click', waistSheet);
  view.querySelectorAll('[data-checkin2]').forEach((b) => b.addEventListener('click', () => copyCheckin(b.dataset.checkin2)));
  $('#mobDone')?.addEventListener('click', () => pliDone(t));
  $('#rebuild')?.addEventListener('click', () => { buildPlan({ keepHistory: true }); render(); toast('Plan rebuilt from current fitness'); });
}

// ---------- Plan ----------
function predictHtml() {
  const pr = prediction(); if (!pr) return '';
  const mon = mondayOf(today()); if (S.predHist[mon] !== pr.sec) { S.predHist[mon] = pr.sec; store.set('predHist', S.predHist); }
  const goal = S.plan.goalSec;
  const status = goal < pr.lo ? { k: 'behind', t: `${Math.round((pr.sec - goal) / 60)} min off your goal today` } : goal > pr.hi ? { k: 'ahead', t: 'Ahead of your goal' } : { k: 'on', t: 'Your goal is within range' };
  const hist = Array.from({ length: 8 }, (_, i) => addDays(mon, -7 * (7 - i))).map((m) => ({ m, v: S.predHist[m] ? Math.floor(S.predHist[m] / 60) : null }));
  const nPts = hist.filter((x) => x.v).length;
  const basis = +S.settings.paceBasis || goal;
  const strong = pr.sources.some((x) => x.kind !== 'vo2');
  const diff = (pr.sec - basis) / basis;
  const snooze = store.get('paceSnooze');
  const suggest = Math.abs(diff) > (strong ? 0.05 : 0.08) && !(diff < 0 && !strong) && (!snooze || daysBetween(snooze, today()) >= 14);
  const easyNow = paceLabel(planPaces(), 'easy'); const easyNew = (() => { const p = paces(pr.sec, S.plan.raceKm || 42.195); return paceLabel(p, 'easy'); })();
  return `<div class="pred"><div class="row between"><b>If you raced today</b><span class="pred-tag ${status.k}">${status.k === 'on' ? 'On track' : status.k === 'ahead' ? 'Ahead' : 'Building'}</span></div>
    <div class="pred-v">${fmtRace(pr.lo)}–${fmtRace(pr.hi)}</div>
    <div class="small muted">Best guess ${fmtRace(pr.sec)} · goal ${esc(S.settings.goal)} · ${status.t}</div>
    ${nPts >= 2 ? lineChart(hist, { color: 'var(--act)', unit: ' min', fmt: (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, note: 'lower is faster' }) : ''}
    <details class="lesson"><summary>${icon('info', 15)} How this is worked out</summary>
      <p>Based on:</p><ul class="simple">${pr.sources.map((x) => `<li>${esc(x.label)}${x.date ? ` on ${fmtDate(x.date, { day: 'numeric', month: 'short' })}` : ''}${x.actual ? ` (${fmtRace(x.actual)})` : ''} → about <b>${fmtRace(x.sec)}</b></li>`).join('')}</ul>
      ${pr.hillAdd ? `<p>The course climbs ${S.settings.raceGain} m, which adds about ${Math.round(pr.hillAdd / 60)} min.</p>` : ''}
      ${pr.vf > 1.01 ? `<p>You're running about ${Math.round(fitnessFrom(S.activities).weeklyKm)} km a week and your longest recent run is ${Math.round(fitnessFrom(S.activities).longestKm)} km, which adds some time for now. As those grow, this number comes down.</p>` : ''}
      <p class="muted">Races and hard runs come straight from Garmin. It's a guide, not a promise.</p></details>
    ${suggest ? `<div class="pace-sug"><b>${diff > 0 ? 'Your paces may be too quick' : 'You may be ready for quicker paces'}</b><div class="small muted">Training paces are set from ${fmtRace(basis)}. Your running says about ${fmtRace(pr.sec)}. Easy pace would go from ${easyNow} to ${easyNew}. Race pace stays at your goal.</div>
      <div class="btns"><button class="btn" id="paceYes">Update training paces</button><button class="btn ghost" id="paceNo">Keep</button></div></div>` : ''}
  </div>`;
}
function pacesHtml() {
  const p = planPaces();
  const basis = +S.settings.paceBasis;
  return `<details class="card info paces"><summary><b>Training paces</b><span class="small muted">${basis ? `training from ${fmtRace(basis)}` : `goal ${esc(S.settings.goal)}`}</span></summary>
    ${basis ? `<div class="small muted" style="margin-bottom:8px">Easy, long, threshold and interval paces are set from your current fitness (${fmtRace(basis)}). Race pace stays at your ${esc(S.settings.goal)} goal. <button class="linkbtn" id="paceReset">Use goal paces instead</button></div>` : ''}
    <div class="pace-grid"><span class="k-easy-text">Easy</span><b>${paceLabel(p, 'easy')}</b><span class="k-long-text">Long</span><b>${paceLabel(p, 'long')}</b>
    <span class="k-mp-text">${raceKm() >= 30 ? 'Marathon' : 'Race'}</span><b>${paceLabel(p, 'mp')}</b><span class="k-quality-text">Threshold</span><b>${paceLabel(p, 'tempo')}</b><span class="k-quality-text">Interval</span><b>${paceLabel(p, 'interval')}</b></div>
    <div class="small muted">These are the targets on your watch. Easy and long runs: heart rate comes first (under ~${hrCaps().easy}/${hrCaps().long}); pace is just a ceiling.</div></details>`;
}
function renderPlan() {
  if (!S.plan) { view.innerHTML = '<div class="card">No plan yet. Generate one in Settings.</div>'; return; }
  const t = today(); const cur = weekFor(t);
  if (S.openWeek == null) S.openWeek = cur ? cur.week : 1;
  const lp = store.get('intervalsLastPush');
  let html = raceProgressHtml();
  S.plan.weeks.forEach((w) => {
    const pk = plannedKm(w); const isPast = addDays(w.mon, 6) < t;
    const ak = isPast || w === cur ? actualKm(w) : null;
    const pct = ak != null ? Math.min(100, (ak / (pk || 1)) * 100) : 0;
    html += `<div class="week ${w === cur ? 'current' : ''} ${isPast ? 'pastw' : ''}"><div class="week-h" data-week="${w.week}">
      <div><span class="wn">Week ${w.week}</span><span class="phase ph-${w.phase}">${w.phase}${w.cutback ? ' · easier' : ''}</span>${w.bRace ? `<span class="phase ph-B">${esc(w.bRace)}</span>` : ''}${S.busy[w.mon] ? '<span class="phase ph-busy">busy</span>' : ''}<div class="small muted">${fmtDate(w.mon, { day: 'numeric', month: 'short' })}</div></div>
      <div class="wk-r"><b>${pk} km</b>${ak != null ? `<div class="mini"><i style="width:${pct}%"></i></div>` : ''}</div></div>`;
    if (S.openWeek === w.week) {
      const soon = cur && (w === cur || w.week === cur.week + 1);
      html += `${soon ? `<div class="weekbar"><button class="pb ${S.busy[w.mon] ? 'on' : ''}" data-busy="${w.mon}">${S.busy[w.mon] ? 'Busy week ✓' : 'Busy week? Lighten it'}</button></div>` : ''}<div class="week-b">`;
      weekDays(w).forEach((d, i) => {
        const k = kmOnDate(S.activities, d.date); const past = d.date < t;
        const ok = d.date <= t && sessionDone(d, d.date) && d.kind !== 'rest';
        html += `<div class="day ${past ? 'past' : ''} ${d.date === t ? 'isToday' : ''}" data-day="${d.date}"><div class="dn"><b>${DAY_NAMES[i]}</b>${fmtDate(d.date, { day: 'numeric' })}</div><div class="stripe k-${d.kind}"></div>
          <div><div class="ti">${esc(d.title)}${d.overridden ? ' ✎' : ''}</div><div class="sub">${d.kind === 'strength' ? `No run · ~${d.strength.mins || 40} min` : d.strength ? '+ ' + esc(d.strength.title.replace(/^Strength:? ?/, '')) : esc(d.paceText || '')}</div></div>
          <div class="kmcol">${d.km ? `<div class="kmv">${d.km}</div>` : ''}${ok ? `<div class="act">✓${k ? ' ' + k : ''}</div>` : past && d.kind !== 'rest' ? '<div class="act miss">missed</div>' : ''}</div></div>`;
      });
      html += '</div>';
    }
    html += '</div>';
  });
  html += pacesHtml();
  view.innerHTML = html;
  view.querySelectorAll('[data-busy]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const m = b.dataset.busy; if (S.busy[m]) delete S.busy[m]; else S.busy[m] = true; save(); renderPlan(); toast(S.busy[m] ? 'Busy week: long run, hills and one strength session kept.' : 'Back to the full week.', 4000); }));
  view.querySelectorAll('[data-checkin]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); copyCheckin(b.dataset.checkin); }));
  $('#paceYes')?.addEventListener('click', () => { const pr = prediction(); S.settings.paceBasis = pr.sec; save(); if (store.get('intervalsKey')) doPush(false); toast({ t: 'Training paces updated', s: `Easy now ${paceLabel(planPaces(), 'easy')}` }); renderPlan(); });
  $('#paceNo')?.addEventListener('click', () => { store.set('paceSnooze', today()); renderPlan(); });
  $('#paceReset')?.addEventListener('click', (e) => { e.preventDefault(); S.settings.paceBasis = ''; save(); if (store.get('intervalsKey')) doPush(false); toast('Back to goal paces'); renderPlan(); });
  $('#pushNow')?.addEventListener('click', () => { toast('Sending…'); doPush(true).then(() => renderPlan()); });
  view.querySelectorAll('.week-h').forEach((el) => el.addEventListener('click', () => { const n = +el.dataset.week; S.openWeek = S.openWeek === n ? -1 : n; renderPlan(); }));
}

// Day picker in the app's own style (replaces the native dropdown)
function pickDaySheet(date, title, withBlock, onPick) {
  const w = weekFor(date); const t = today();
  const days = weekDays(w).filter((x) => x.date !== date && x.date >= t);
  let block = false;
  const draw = () => sheet(`<div class="sh-h">${esc(title)}</div>
    <div class="rs-list" style="margin-top:12px">${days.map((x) => `<button class="rs-row pick" data-pick="${x.date}" style="--c:var(--${x.kind === 'rest' ? 'rest' : x.kind === 'strength' ? 'strength' : x.kind === 'long' ? 'long' : ['quality', 'mp'].includes(x.kind) ? 'quality' : 'easy'})"><span class="pk-day"><b>${fmtDate(x.date, { weekday: 'short' })}</b><span>${fmtDate(x.date, { day: 'numeric' })}</span></span><span class="rs-t"><b>${esc(x.title)}</b><span>${x.km ? x.km + ' km' : ''}${x.km && x.strength ? ' · ' : ''}${x.strength && x.kind !== 'strength' ? 'plus strength' : ''}</span></span>${icon('chevron-right', 16)}</button>`).join('') || '<p class="muted">No days left this week.</p>'}</div>
    ${withBlock ? `<label class="chk" style="margin-top:12px"><input type="checkbox" id="pkBlock" ${block ? 'checked' : ''}> I can't train on ${fmtDate(date, { weekday: 'long' })} at all</label>` : ''}
    <button class="btn ghost" id="close" style="margin-top:10px">Cancel</button>`, () => {
    $('#close').addEventListener('click', () => { $('#sheet').classList.add('hidden'); openDay(date); });
    $('#pkBlock')?.addEventListener('change', (e) => { block = e.target.checked; });
    document.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => onPick(b.dataset.pick, block)));
  });
  draw();
}
// Move the long run within its week and reshuffle around it:
// the displaced session takes the old long-run day (or is dropped if you can't train then),
// a hard run the day before the new long run is eased, and leg strength next to it becomes upper body.
// One session a day: any upcoming day with a run AND strength gets the strength moved to a free day that week (or dropped)
function fixDoubles() {
  if (!S.plan || !(S.settings.oneSession ?? true)) return [];
  const notes = [], t0 = today();
  const strip = (x) => { const { date: _d, overridden: _o, phase: _p, busy: _b, ...rest } = x; return rest; };
  S.plan.weeks.filter((w) => addDays(w.mon, 6) >= t0).forEach((w) => {
    weekDays(w).filter((d) => d && d.date >= t0 && d.km > 0 && d.strength).forEach((d) => {
      const days = weekDays(w), longD = days.find((x) => x.kind === 'long' || x.kind === 'race')?.date;
      const near = (dt) => longD && Math.abs(daysBetween(dt, longD)) <= 1;
      const home = days.filter((x) => x.date >= t0 && !x.km && !x.strength && x.kind !== 'race')
        .sort((a, b) => near(a.date) - near(b.date) || Math.abs(daysBetween(a.date, d.date)) - Math.abs(daysBetween(b.date, d.date)))[0];
      let st = d.strength;
      S.overrides[d.date] = { ...strip(d), strength: undefined };
      if (!home) { notes.push(`${fmtDate(d.date, { weekday: 'short' })} strength dropped (no free day)`); return; }
      if (near(home.date) && !isLegFree(st.type)) st = { type: 'Upper', ...strengthSession('Upper', kbList()) };
      S.overrides[home.date] = { ...strip(home), kind: 'strength', title: st.title, detail: '', km: 0, pace: null, paceText: '', strength: st };
      notes.push(`${fmtDate(d.date, { weekday: 'short' })} strength → ${fmtDate(home.date, { weekday: 'short' })}`);
    });
  });
  return notes;
}
function moveLongRun(from, to, block) {
  const before = JSON.parse(JSON.stringify(S.overrides));
  const strip = (x) => { const { date: _d, overridden: _o, phase: _p, busy: _b, ...rest } = x; return rest; };
  const L = strip(dayFor(from)), T = strip(dayFor(to));
  const notes = [];
  const lStr = L.strength; delete L.strength;
  S.overrides[to] = { ...L };
  const displacedStr = T.strength || lStr;
  if (block) {
    S.overrides[from] = { kind: 'rest', title: 'Rest (unavailable)', km: 0, pace: null, paceText: '', detail: 'You can\'t train today. Nothing scheduled.' };
    if (T.km) notes.push(`${fmtDate(to, { weekday: 'short' })}'s ${T.kind === 'strength' ? 'session' : 'run'} dropped`);
  } else {
    const moved = { ...T }; if (moved.kind === 'strength' || !moved.km) delete moved.strength;
    S.overrides[from] = T.km ? { ...moved, strength: undefined } : { kind: 'rest', title: 'Rest', km: 0, pace: null, paceText: '', detail: 'Rest day.' };
    if (T.km) notes.push(`${T.title.replace(/:.*/, '')} → ${fmtDate(from, { weekday: 'short' })}`);
  }
  // Re-home any strength that was on the new long-run day (or came with the long run)
  if (displacedStr) {
    const w = weekFor(to);
    const one = S.settings.oneSession ?? true;
    const free = weekDays(w).map((x) => (x.date === from ? { ...x, ...S.overrides[from] } : x)).filter((x) => x.date !== to && x.date >= today() && !x.strength && x.kind !== 'long' && x.kind !== 'race' && (!one || !x.km) && (x.date !== from || one) && (one || Math.abs(daysBetween(x.date, to)) > 1))
      .sort((a, b) => (Math.abs(daysBetween(a.date, to)) <= 1) - (Math.abs(daysBetween(b.date, to)) <= 1) || Math.abs(daysBetween(b.date, to)) - Math.abs(daysBetween(a.date, to)));
    const home = free[0];
    if (home) { const h = strip(dayFor(home.date)); S.overrides[home.date] = { ...h, ...(h.kind === 'rest' ? { kind: 'strength', title: displacedStr.title, detail: '' } : {}), strength: displacedStr }; notes.push(`strength → ${fmtDate(home.date, { weekday: 'short' })}`); }
    else notes.push('strength dropped this week');
  }
  // Day before the new long run: no hard running, no leg strength. Day after: no leg strength.
  const prev = addDays(to, -1), next = addDays(to, 1);
  [prev, next].forEach((dt) => {
    if (weekFor(dt) !== weekFor(to) && !weekFor(dt)) return;
    const x = dayFor(dt); if (!x || dt < today()) return;
    const y = strip(x); let changed = false;
    if (dt === prev && ['quality', 'mp'].includes(y.kind) || (dt === prev && /hill repeats|\bhills\b/i.test(y.title || ''))) {
      Object.assign(y, { kind: 'easy', title: 'Easy run (long run tomorrow)', km: round1(Math.max(4, (y.km || 6) * 0.8)), pace: 'easy', paceText: paceLabel(planPaces(), 'easy'), detail: 'Eased because the long run moved to tomorrow. Relaxed and conversational.' });
      changed = true; notes.push(`${fmtDate(dt, { weekday: 'short' })} eased`);
    }
    if (y.strength && !isLegFree(y.strength.type)) { y.strength = { type: 'Upper', title: 'Upper body + shoulder' }; if (y.kind === 'strength') y.title = 'Upper body + shoulder'; changed = true; notes.push(`${fmtDate(dt, { weekday: 'short' })} strength → upper body`); }
    if (changed) S.overrides[dt] = y;
  });
  notes.push(...fixDoubles());
  save(); $('#sheet').classList.add('hidden'); render();
  toast({ t: `Long run moved to ${fmtDate(to, { weekday: 'long' })}`, s: notes.join(' · ') || 'Nothing else needed to change', ic: 'calendar', action: { label: 'Undo', fn: () => { S.overrides = before; save(); render(); } } }, 6000);
}
// If building a day's view ever fails, show what broke instead of silently doing nothing
function openDay(date) {
  try { openDayInner(date); }
  catch (e) { console.error(e); sheet(`<div class="sh-h">${fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</div>${errCard(e, 'day ' + date)}`); }
}
function openDayInner(date) {
  S._openDay = date;
  const d = dayFor(date); if (!d) return;
  const w = weekFor(date);
  const acts = S.activities.filter((a) => a.date === date);
  const others = weekDays(w).filter((x) => x.date !== date);
  const p = planPaces();
  sheet(`
    <div class="small muted">${fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })} · Week ${w.week} · ${w.phase}</div>
    <div class="sh-h">${esc(d.title)}</div>
    ${d.km ? `<div class="m small-m">${prescription(d).by === 'min' ? `${d.min}<small>min</small>` : `${d.km}<small>km</small>`}${targetText(d) ? `<span class="pace">${esc(targetText(d))}</span>` : ''}${targetText(d) !== d.paceText && d.paceText ? `<span class="pace soft">≈ ${esc(d.paceText)}</span>` : ''}</div>` : ''}
    ${d.kind === 'strength' ? whyHtml(d.strength?.type) : (() => { const rc = runCoach(d, date); return rc ? `<section class="coach sheet-coach"><div class="coach-k">${icon('sparkles', 14)} Coach</div><div class="coach-h">${esc(rc.head)}</div>${d.detail && !rc.hasHistory && !briefFor(d, date) ? `<p>${esc(d.detail.replace(/ Take a gel every[^.]*\./, ''))}</p>` : ''}${rc.lines.map((l) => `<p>${l}</p>`).join('')}</section>${(() => { const b = briefFor(d, date); return b ? `<section class="sheet-brief"><div class="coach-k">${icon('list', 14)} The session</div>${briefHtml(b)}</section>` : ''; })()}` : `<div class="detail">${esc(d.detail || '')}</div>`; })()}
    ${d.km ? `<div class="strength">${warmupHtml(runWarmup(d))}</div>` : ''}
    ${d.km ? watchTipsHtml(d) : ''}
    ${d.strength ? `<div class="str-row" style="margin-top:12px"><div>${d.kind === 'strength' ? '' : `<b>${esc(d.strength.title)}</b>`}<div class="small muted">~${d.strength.mins || 40} min</div></div>${S.sDone[date] ? '<div class="donepill">✓ Done</div>' : `<button class="btn" id="sheetWo" style="width:auto;margin:0">Start</button>`}</div>` : ''}
    ${strengthHtml(d.strength, d.prehab, d.niggleNote, d.date, d.kind === 'strength')}
    ${acts.length ? `<h2>Logged</h2>${acts.map((a) => a.type === 'run' && a.km ? `<button class="act-row act-btn" data-debrief="${a.id}"><span class="muted">${icon('chart-line', 14)}</span><span>${esc(a.name || 'Run')}</span><b>${a.km} km</b>${icon('chevron-right', 15)}</button>` : `<div class="act-row"><span class="muted">${a.type}</span><span>${esc(a.name || '')}</span><b>${a.km ? a.km + ' km' : fmtDuration(a.sec)}</b></div>`).join('')}` : ''}
    ${(() => { const rr = allRaces().find((r) => r.date === date); return rr ? `<button class="btn" id="rpOpen" style="margin-top:12px">${icon('flag', 16)} Race plan</button>` : ''; })()}
    <details class="adjust"><summary>${icon('sliders-horizontal', 16)} Adjust this day</summary>
    ${(() => { const row = (id, ic, t, sub, cls = '') => `<button class="srow ${cls}" id="${id}"><span class="srow-ic">${icon(ic, 18)}</span><span class="srow-t"><b>${t}</b><span>${sub}</span></span>${icon('chevron-right', 16)}</button>`;
      const isRest = d.kind === 'rest' && !d.strength; const future = date >= today();
      return `<div class="sgroup-l adj-list">${[
        !isRest && d.kind !== 'race' ? row('mkRest', 'moon', 'Rest instead', d.strength && !d.km ? 'Skip this session. Nothing else moves.' : 'Take the day off. Nothing else moves.') : '',
        d.kind !== 'easy' && d.kind !== 'race' ? row('mkEasy', 'footprints', d.km ? 'Make it an easy run' : 'Easy run instead', 'Relaxed and conversational') : '',
        (d.strength || d.km) && d.kind !== 'race' && future ? row('sotDay', 'timer', 'Short on time?', 'A 10, 20 or 30-minute version') : '',
        d.kind === 'long' ? row('mvLong', 'calendar', 'Move the long run', 'Pick another day this week') : '',
        row('swapBtn', 'arrow-left-right', 'Swap with another day', 'Trade this day for another'),
        d.strength && d.km ? row('rmStr', 'dumbbell', 'Drop the strength session', 'Keep the run') : !d.km ? row('rmStr', 'dumbbell', 'Add a strength session', 'Uses this phase\'s session') : '',
        d.overridden ? row('reset', 'refresh-cw', 'Back to the plan', 'Undo changes to this day') : '',
        row('pauseBtn', 'pause', 'Sick or away?', 'Pause the plan and pick up after'),
      ].join('')}</div>`; })()}
    </details>
    <button class="btn" id="close">Done</button>`);
  const close = () => { $('#sheet').classList.add('hidden'); render(); };
  const strip = (x) => { const { date: _d, overridden: _o, phase: _p, busy: _b, ...rest } = x; if (rest.kind === 'strength') { rest.kind = 'rest'; rest.title = 'Rest'; rest.detail = 'Full rest or a gentle walk.'; } return rest; };
  $('#sheetWo')?.addEventListener('click', () => { $('#sheet').classList.add('hidden'); startWorkout(date); });
  $('#swapBtn')?.addEventListener('click', () => pickDaySheet(date, `Swap ${fmtDate(date, { weekday: 'long' })} with…`, false, (other) => {
    const a = strip(dayFor(date)), b = strip(dayFor(other));
    S.overrides[date] = b; S.overrides[other] = a; save(); $('#sheet').classList.add('hidden'); render(); toast({ t: 'Days swapped', s: `${fmtDate(date, { weekday: 'short' })} ↔ ${fmtDate(other, { weekday: 'short' })}` });
  }));
  $('#sotDay')?.addEventListener('click', () => shortOnTimeSheet(date));
  $('#scrDone')?.addEventListener('click', () => { S.settings.screensSet = true; save(); toast('Got it. No more screen tips.'); openDay(date); });
  $('#mvLong')?.addEventListener('click', () => pickDaySheet(date, 'Move the long run to…', true, (to, block) => moveLongRun(date, to, block)));
  // Rest and easy replace the whole day, strength included: one session a day, and a rest day means rest
  $('#mkEasy')?.addEventListener('click', () => { const { strength: _s, prehab: _p, min: _m, hillSprints: _h, clubKm: _c, pre: _pr, post: _po, ...base } = strip(d); S.overrides[date] = { ...base, kind: 'easy', title: 'Easy run', km: d.km || 6, pace: 'easy', paceText: paceLabel(p, 'easy'), detail: 'Relaxed, conversational.' }; save(); close(); toast('Switched to an easy run'); });
  $('#mkRest')?.addEventListener('click', () => { if (d.strength) S.missWhy[date] = 'rest'; if (d.km > 0) S.missWhy['r:' + date] = 'rest'; const { strength: _s, prehab: _p, ...base } = strip(d); S.overrides[date] = { ...base, kind: 'rest', title: 'Rest', km: 0, pace: null, paceText: '', detail: 'Rest day. Recovery is training too.' }; save(); close(); toast({ t: 'Rest day', s: 'Nothing else in the plan moves' }); });
  $('#rpOpen')?.addEventListener('click', () => racePlanSheet(allRaces().find((r) => r.date === date)));
  $('#pauseBtn')?.addEventListener('click', () => pauseSheet(date >= today() ? today() : date));
  $('#rmStr')?.addEventListener('click', () => {
    const base = strip(d);
    if (d.strength) delete base.strength;
    else { const src = S.plan.weeks.filter((x) => x.phase === w.phase).flatMap((x) => x.days).find((x) => x.strength); base.strength = src?.strength || null; }
    S.overrides[date] = base; save(); close();
  });
  $('#reset')?.addEventListener('click', () => { delete S.overrides[date]; save(); close(); toast('Back to the plan'); });
  $('#close').addEventListener('click', close);
}

// ---------- Data ----------
function easyHrTrend() {
  const mon = mondayOf(today()); const p = S.plan ? planPaces() : null;
  return Array.from({ length: 8 }, (_, i) => addDays(mon, -7 * (7 - i))).map((m) => {
    const runs = S.activities.filter((a) => a.type === 'run' && a.hr && a.km >= 3 && a.date >= m && a.date <= addDays(m, 6))
      .filter((a) => { const d = dayFor(a.date); if (d && ['easy', 'long'].includes(d.kind)) return true; return !d && p && a.sec / a.km > p.mp * 1.08; });
    return { m, v: runs.length ? Math.round(runs.reduce((s, a) => s + a.hr, 0) / runs.length) : null };
  });
}
function lineChart(points, { target, lo, hi, color = 'var(--blue)', unit = '', fmt = (v) => v, note = '' }) {
  const vals = points.map((p) => p.v).filter((v) => v != null);
  if (vals.length < 2) return '';
  lo = lo ?? Math.min(...vals, target ?? Infinity) - 3; hi = hi ?? Math.max(...vals, target ?? -Infinity) + 3;
  const W = 320, H = 132, n = points.length;
  const x = (i) => 18 + (i / (n - 1)) * (W - 36), y = (v) => 18 + (1 - (v - lo) / (hi - lo)) * (H - 48);
  const pts = points.map((p, i) => (p.v != null ? `${x(i)},${y(p.v)}` : null)).filter(Boolean).join(' ');
  const step = n > 8 ? 2 : 1;
  const lab = (m) => fmtDate(m, { day: 'numeric', month: 'short' });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" class="chart">
    ${target != null ? `<line x1="10" x2="${W - 10}" y1="${y(target)}" y2="${y(target)}" stroke="var(--done)" stroke-dasharray="4 4" stroke-width="1.5"/>` : ''}
    <line x1="10" x2="${W - 10}" y1="${H - 24}" y2="${H - 24}" stroke="var(--line)" stroke-width="1"/>
    <polyline fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>
    ${points.map((p, i) => `${p.v != null ? `<circle cx="${x(i)}" cy="${y(p.v)}" r="3.5" fill="${color}"/><text x="${x(i)}" y="${y(p.v) - 8}" text-anchor="middle" font-size="9.5" fill="var(--soft)">${fmt(p.v)}</text>` : ''}${p.m && i % step === (n - 1) % step ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="9" fill="var(--muted)">${lab(p.m)}</text>` : ''}`).join('')}
  </svg>${points.some((p) => p.m) ? `<div class="axis-cap">Week starting${note ? ` · ${note}` : ''}${target != null ? ` · <span style="color:var(--done)">dashed line = target ${target}${unit}</span>` : ''}</div>` : ''}`;
}
// ---------- Engine (VO2 max) ----------
function vo2Now() { const ds = Object.keys(S.vo2Hist).sort(); return ds.length ? S.vo2Hist[ds[ds.length - 1]] : (S.recovery?.vo2max || null); }
function engineHtml() {
  const v = vo2Now(); const s = S.settings; const age = ageOn(today(), s);
  if (!v) return `<h2>Engine</h2><div class="card"><div class="small muted">Your VO2 max shows here once Garmin syncs it. No Garmin? Enter the number from your watch or app.</div><input id="vo2In" inputmode="decimal" placeholder="e.g. 44.5" style="margin-top:8px"></div>`;
  if (!s.sex || !age) return `<h2>Engine</h2><div class="card"><div class="eng-v">${v}<small> VO2 max</small></div><div class="small muted">Add your age and sex in Settings → Fitness to see how it rates.</div></div>`;
  const b = band(v, age, s.sex); const th = b.th;
  const lo = th.Fair - 6, hi = th.Superior + 4; const pos = (x) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100));
  const t = vo2Trend(S.vo2Hist, today(), addDays);
  const ws = weightStats(); const wNow = ws.a7 || latestWeight();
  const perKg = wNow ? Math.round((v / wNow) * 100) / 100 : null;
  // Weekly averages, last 12 weeks
  const mon0 = mondayOf(today());
  const hist = Array.from({ length: 12 }, (_, i) => addDays(mon0, -7 * (11 - i))).map((m) => { const v = Object.entries(S.vo2Hist).filter(([d]) => d >= m && d <= addDays(m, 6)).map(([, x]) => x); return { m, v: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null }; });
  while (hist.length && hist[0].v == null) hist.shift();
  const mon = (() => { const b2 = s.birthday ? (() => { for (let k = 1; k <= 120; k++) { const d = addDays(today(), k); if (ageOn(d, s) !== age && Math.floor(ageOn(d, s) / 10) !== Math.floor(age / 10)) return { d, a: ageOn(d, s) }; } return null; })() : null; return b2 ? band(v, b2.a, s.sex).name !== b.name ? `On ${fmtDate(b2.d, { day: 'numeric', month: 'short' })} you move to the ${bracketLabel(b2.a)} group: the same ${v} rates <b>${band(v, b2.a, s.sex).name}</b>.` : '' : ''; })();
  return `<h2>Engine</h2><div class="card eng">
    <div class="row between"><div class="eng-v">${v}<small> VO2 max</small></div><span class="eng-band b-${b.name.toLowerCase()}">${b.name}</span></div>
    <div class="small muted">${TOP[b.name][0].toUpperCase() + TOP[b.name].slice(1)} for ${s.sex === 'f' ? 'women' : 'men'} ${bracketLabel(age)}${t ? ` · ${t.diff > 0 ? '+' : ''}${t.diff} vs a month ago` : ''}</div>
    <div class="eng-scale">${['Fair', 'Good', 'Excellent', 'Superior'].map((k) => `<i style="left:${pos(th[k])}%"><em>${k}</em></i>`).join('')}<b style="left:${pos(v)}%"></b></div>
    ${b.next ? `<p class="eng-next">Next: <b>${b.next.name}</b> at ${b.next.at} (+${b.next.gap})</p>` : '<p class="eng-next">Top band for your age. Now it\'s about holding it.</p>'}
    ${mon ? `<p class="eng-next">${mon}</p>` : ''}
    ${hist.filter((x) => x.v != null).length >= 3 ? `<div class="small muted" style="margin-top:10px">Weekly average</div>${lineChart(hist, { color: 'var(--long)', lo: Math.min(...hist.filter((x) => x.v).map((x) => x.v)) - 1, hi: Math.max(...hist.filter((x) => x.v).map((x) => x.v)) + 1 })}` : ''}
    <details class="lesson"><summary>${icon('info', 15)} What moves it</summary>
      <p><b>Body weight.</b> Garmin's VO2 max is per kilo. ${perKg ? `Right now every kilo lost is worth about +${perKg} with no fitness change at all.` : 'Lose weight and the number rises with no fitness change at all.'}</p>
      <p><b>Consistent easy running.</b> Most of the gain comes from weeks of easy aerobic volume, which is what the plan gives you.</p>
      <p><b>Intervals.</b> 3–5 minute hard repeats push it fastest, but they cost the most recovery. They're in your peak phase; more than that raises injury risk for little race benefit.</p>
      <p class="muted">It's an estimate from heart rate vs pace. Heat, fatigue, poor sleep and alcohol drag it down for a few days. Watch the monthly trend, not the daily number.</p></details>
  </div>`;
}
function strengthProgressHtml() {
  const t = today(); const from = addDays(t, -27);
  let planned = 0, done = 0; for (let k = 0; k < 28; k++) { const dt = addDays(from, k); if (dt > t) break; const d = dayFor(dt); if (d?.strength) { planned++; if (S.sDone[dt]) done++; } }
  const ids = Object.keys(S.exHist).filter((id) => S.exHist[id].length);
  if (!ids.length && !planned) return '';
  const rows = ids.map((id) => { const h = S.exHist[id]; const last = h[h.length - 1]; const full = h.filter((x) => x.done >= x.n && loadKg(x.load) != null); const best = full.sort((a, b) => loadKg(b.load) - loadKg(a.load))[0]; return { id, name: last.name || id.replace(/-/g, ' '), last, best, n: h.length }; })
    .filter((r) => r.best).sort((a, b) => b.n - a.n).slice(0, 8);
  const recent = S.pbs.filter((p) => p.date >= addDays(t, -60)).slice(-5).reverse();
  return `<h2>Strength</h2><div class="card">
    <div class="row between"><div><div class="eng-v" style="font-size:34px">${done}<small> of ${planned} sessions</small></div><div class="small muted">Last 4 weeks</div></div>${recent.length ? `<span class="eng-band b-superior">${recent.length} new best${recent.length > 1 ? 's' : ''}</span>` : ''}</div>
    ${recent.length ? `<div class="pb-list">${recent.map((p) => `<div class="pb-row">${icon('trophy', 14)}<span>${esc(p.name)}</span><b>${esc(p.load)}</b><em>${fmtDate(p.date, { day: 'numeric', month: 'short' })}</em></div>`).join('')}</div>` : ''}
    ${rows.length ? `<div class="lift-h"><span>Exercise</span><span>Last</span><span>Best</span></div>${rows.map((r) => `<div class="lift-row"><span>${esc(r.name)}</span><span>${esc(r.last.load)}</span><b>${esc(r.best.load)}</b></div>`).join('')}` : '<div class="small muted" style="margin-top:8px">Finish a session in workout mode and your lifts start showing here.</div>'}
  </div>`;
}
// ---------- Progress: four questions, one trend each ----------
// A small line chart: optional faint daily dots under a bold trend line, last value labelled
function pqChart(line, { dots = null, col = 'var(--text)', fmt = (v) => v, labels = [] } = {}) {
  const have = line.filter((v) => v != null); if (have.length < 2) return '';
  const all = [...have, ...(dots || []).filter((v) => v != null)];
  const span = Math.max(1, Math.max(...all) - Math.min(...all)); const lo = Math.min(...all) - span * 0.15, hi = Math.max(...all) + span * 0.25;
  const W = 320, H = 96, n = line.length, x = (i, m = n) => 10 + i * (W - 20) / Math.max(1, m - 1), y = (v) => 8 + (H - 16) * (1 - (v - lo) / (hi - lo));
  const pts = line.map((v, i) => (v == null ? null : [x(i), y(v), v])).filter(Boolean); const L = pts[pts.length - 1];
  return `<svg class="pq-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    ${dots ? dots.map((v, i) => (v == null ? '' : `<circle cx="${x(i, dots.length).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.2" fill="var(--muted)" opacity=".65"/>`)).join('') : ''}
    <polyline fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>
    <circle cx="${L[0].toFixed(1)}" cy="${L[1].toFixed(1)}" r="4.5" fill="${col}"/><text x="${(L[0] - 8).toFixed(1)}" y="${(L[1] - 9).toFixed(1)}" text-anchor="end" font-size="12" font-weight="700" fill="var(--text)">${fmt(L[2])}</text></svg>
    ${labels.length ? `<div class="pq-ax">${labels.map((l) => `<span>${l}</span>`).join('')}</div>` : ''}`;
}
const monthTicks = (first, last) => { const out = []; const a = new Date(first + 'T12:00'), b = new Date(last + 'T12:00'); const k = Math.max(1, Math.round((b - a) / 864e5 / 30)); for (let i = 0; i <= Math.min(k, 4); i++) { const d = new Date(a.getTime() + (b - a) * i / Math.min(k, 4)); out.push(d.toLocaleDateString('en-AU', { month: 'short' })); } return [...new Set(out)]; };

// Engine: heart rate at one fixed easy pace, week by week. Each easy run is adjusted to that pace using the slope of
// your own HR-vs-speed data, so a faster or slower day doesn't fake a trend.
function easyEfficiency() {
  const t = today(); const mon = mondayOf(t); const from = addDays(mon, -7 * 11);
  const runs = S.activities.filter((a) => a.type === 'run' && a.hr && a.km >= 4 && a.sec && a.date >= from && a.date <= t).filter((a) => { const d = dayFor(a.date); return !d || ['easy', 'long'].includes(d.kind) || (d.kind === 'rest' || d.strength); })
    .filter((a) => a.hr < (hrCaps().easy || 150) + 15);
  if (runs.length < 6) return null;
  const sp = runs.map((a) => a.km / (a.sec / 3600)); const hr = runs.map((a) => a.hr);
  const mx = sp.reduce((p, q) => p + q, 0) / sp.length, my = hr.reduce((p, q) => p + q, 0) / hr.length;
  let num = 0, den = 0; sp.forEach((v, i) => { num += (v - mx) * (hr[i] - my); den += (v - mx) ** 2; });
  const slope = Math.max(4, Math.min(20, den ? num / den : 10)); // bpm per km/h, kept in a sensible range
  const refSp = [...sp].sort((a, b) => a - b)[Math.floor(sp.length / 2)]; const refPace = 3600 / refSp;
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(from, 7 * i));
  const wk = weeks.map((m) => { const r = runs.filter((a) => a.date >= m && a.date <= addDays(m, 6)); if (!r.length) return null; return Math.round(r.reduce((s2, a) => s2 + a.hr + slope * (refSp - a.km / (a.sec / 3600)), 0) / r.length); });
  const vals = wk.filter((v) => v != null); if (vals.length < 3) return null;
  const head = vals.slice(0, 3), tail = vals.slice(-3); const avg = (a) => a.reduce((p, q) => p + q, 0) / a.length;
  return { wk, weeks, refPace, now: vals[vals.length - 1], diff: Math.round(avg(tail) - avg(head)) };
}
function pqEngineHtml(f, thisKm) {
  const e = easyEfficiency(); const v = vo2Now(); const vt = vo2Trend(S.vo2Hist, today(), addDays);
  const mon = mondayOf(today());
  // Average of the 4 full weeks before this one, from runs actually logged
  const avg4 = Math.round(S.activities.filter((a) => a.type === 'run' && a.date >= addDays(mon, -28) && a.date < mon).reduce((x, a) => x + (a.km || 0), 0) / 4);
  const cad = Array.from({ length: 8 }, (_, i) => addDays(mon, -7 * (7 - i))).map((m) => { const c = S.activities.filter((a) => a.type === 'run' && a.cad && a.date >= m && a.date <= addDays(m, 6)).map((a) => a.cad); return { m, v: c.length ? Math.round(c.reduce((p, q) => p + q, 0) / c.length) : null }; });
  const max = Math.max(10, ...f.weeks.map((x) => x.km));
  const head = e ? `<div class="pq-big"><b>${e.now}</b><span class="u">bpm at ${fmtPaceStr(e.refPace)}/km</span>${Math.abs(e.diff) >= 2 ? `<span class="tr ${e.diff < 0 ? 'up' : 'flat'}">${e.diff < 0 ? '↓' : '↑'} ${Math.abs(e.diff)} bpm</span>` : '<span class="tr flat">steady</span>'}</div>
      <p class="pq-sub">${e.diff <= -2 ? `The same easy pace costs ${-e.diff} fewer beats than ${fmtDate(e.weeks[e.wk.findIndex((x) => x != null)], { month: 'long' })}. That's aerobic fitness arriving.` : e.diff >= 3 ? 'Your easy pace is costing more beats lately. Heat, fatigue and short sleep all do this; look at the recovery card before reading it as lost fitness.' : 'Holding steady. Fitness gains show here over months, not weeks.'}</p>
      ${pqChart(e.wk, { fmt: (x) => x, labels: monthTicks(e.weeks[0], today()) })}`
    : `<p class="pq-sub">Shows after about 6 easy runs with heart rate. It tracks your heart rate at one fixed easy pace, so it falls as you get fitter.</p>`;
  return `<section class="pq"><div class="pq-k">Engine <span>12 weeks</span></div><div class="pq-q">Is my engine getting bigger?</div>${head}
    <div class="pq-split"><div><b>${v ?? '–'}</b><span>VO₂ max · Garmin estimate${vt ? ` · ${vt.diff > 0 ? '+' : ''}${vt.diff} in a month` : ''}</span></div><div><b>${thisKm} km</b><span>This week · 4-week average ${avg4}</span></div></div>
    <details class="pq-more"><summary>${icon('chevron-right', 15)} Weekly distance, cadence and VO₂ max detail</summary>
      <h3 class="pq-h3">Weekly distance</h3><div class="bars2">${f.weeks.map((x, i, arr) => `<div class="b2"><span class="b2v">${Math.round(x.km)}</span><div class="b2bar" style="height:${Math.max(2, Math.round((x.km / max) * 88))}px"></div><span class="b2d">${(arr.length > 8 ? i % 2 === (arr.length - 1) % 2 : true) && x.mon ? fmtDate(x.mon, { day: 'numeric', month: 'short' }) : ''}</span></div>`).join('')}</div>
      <h3 class="pq-h3">Cadence · target ${cadenceTarget(today())}</h3>${lineChart(cad, { target: cadenceTarget(today()), color: 'var(--strength)' }) || '<div class="small muted">Sync Garmin to see cadence.</div>'}
      <div class="small muted">Steps per minute. Slightly quicker, shorter steps reduce the load on knees and hips.</div>
      ${engineHtml().replace(/^<h2>Engine<\/h2>/, '<h3 class="pq-h3">VO₂ max</h3>')}
    </details></section>`;
}
// Strength: best full set in the last 12 weeks per lift, against where the window started
function pqStrengthHtml() {
  const t = today(); const from = addDays(t, -83); const from4 = addDays(t, -27);
  let planned = 0, done = 0; for (let k = 0; k < 28; k++) { const dt = addDays(from4, k); if (dt > t) break; const d = dayFor(dt); if (d?.strength) { planned++; if (S.sDone[dt]) done++; } }
  const key = KEY_LIFTS.map(([id]) => id);
  const ids = Object.keys(S.exHist).filter((id) => (S.exHist[id] || []).some((x) => x.date >= from && x.done >= x.n && loadKg(x.load) != null))
    .sort((a, b) => ((key.indexOf(a) + 1 || 99) - (key.indexOf(b) + 1 || 99)) || (S.exHist[b].length - S.exHist[a].length)).slice(0, 6);
  const rows = ids.map((id) => {
    const h = S.exHist[id].filter((x) => x.date >= from && x.done >= x.n && loadKg(x.load) != null);
    const best = [...h].sort((a, b) => loadKg(b.load) - loadKg(a.load) || b.date.localeCompare(a.date))[0]; const first = h[0];
    const d = loadKg(best.load) - loadKg(first.load); const name = (best.name || id.replace(/-/g, ' ')).replace(/\s*\(.*?\)/g, '');
    return `<div class="pq-row"><div>${esc(name[0].toUpperCase() + name.slice(1))}<small>best ${fmtDate(best.date, { day: 'numeric', month: 'short' })}</small></div><div class="v">${esc(best.load)}</div><div class="d ${d > 0.01 ? 'up' : ''}">${h.length < 2 ? 'new' : d > 0.01 ? `↑ ${Math.round(d * 10) / 10} kg` : 'same'}</div></div>`;
  });
  const recent = S.pbs.filter((p) => p.date >= addDays(t, -60)).slice(-5).reverse();
  return `<section class="pq"><div class="pq-k">Strength <span>best set in 12 weeks</span></div><div class="pq-q">Am I getting stronger?</div>
    ${rows.length ? rows.join('') : '<p class="pq-sub">Finish a session in workout mode and your lifts show here.</p>'}
    <p class="pq-sub" style="margin-top:10px">${done} of ${planned} strength sessions in the last 4 weeks${recent.length ? ` · ${recent.length} new best${recent.length > 1 ? 's' : ''} in 2 months` : ''}.</p>
    ${strengthProgressHtml() ? `<details class="pq-more"><summary>${icon('chevron-right', 15)} Every lift, last vs best</summary>${strengthProgressHtml().replace(/^<h2>Strength<\/h2><div class="card">/, '<div>')}</details>` : ''}</section>`;
}
// Body: 7-day average weight over 12 weeks, the rate in plain words, and a monthly waist check
function pqBodyHtml() {
  const t = today(); const N = 84; const days = Array.from({ length: N }, (_, i) => addDays(t, -(N - 1 - i)));
  const daily = days.map((d) => S.weights[d] ?? null);
  const avg = days.map((d, k) => { const w = daily.slice(Math.max(0, k - 6), k + 1).filter((v) => v != null); return w.length >= 3 ? Math.round(w.reduce((a, b) => a + b, 0) / w.length * 10) / 10 : null; });
  const firstI = avg.findIndex((v) => v != null); const now = avg[N - 1] ?? [...avg].reverse().find((v) => v != null);
  const ago28 = avg[N - 29] ?? null; const rate = now != null && ago28 != null ? (now - ago28) / 4 : null; const pct = rate != null ? rate / now * 100 : null;
  const since = firstI >= 0 && now != null ? Math.round((now - avg[firstI]) * 10) / 10 : null;
  const words = pct == null ? 'Weigh in most mornings: the 7-day average needs a few weeks to show a trend.'
    : pct <= -1 ? `About ${Math.abs(Math.round(rate * 10) / 10)} kg a week, over 1% of body weight. That's faster than a marathon build can usually afford: watch your long runs and recovery.`
    : pct <= -0.25 ? `About ${Math.abs(Math.round(rate * 10) / 10)} kg a week: a steady loss that shouldn't cost you training.`
    : pct < 0.25 ? 'Holding steady. That\'s fine during a marathon build; the bigger body push fits best after race day.'
    : `Up about ${Math.round(rate * 10) / 10} kg a week lately. Worth a look at food on rest days.`;
  const wDates = Object.keys(S.waist || {}).sort(); const wLast = wDates[wDates.length - 1]; const wPrev = wDates[wDates.length - 2];
  const due = waistDue();
  return `<section class="pq"><div class="pq-k">Body <span>7-day average</span></div><div class="pq-q">Is my body moving the right way?</div>
    ${now != null ? `<div class="pq-big"><b>${now.toFixed(1)}</b><span class="u">kg</span>${since != null && firstI < N - 14 ? `<span class="tr flat">${since > 0 ? '+' : since < 0 ? '−' : '±'}${Math.abs(since).toFixed(1)} kg since ${fmtDate(days[firstI], { month: 'short' })}</span>` : ''}</div>` : ''}
    <p class="pq-sub">${words}${now != null ? ' Dots are daily weigh-ins; the line is what counts.' : ''}</p>
    ${(() => { const k0 = Math.max(0, daily.findIndex((v) => v != null)); return pqChart(avg.slice(k0), { dots: daily.slice(k0), col: 'var(--blue)', fmt: (v) => v.toFixed(1), labels: monthTicks(days[k0], t) }); })()}
    <div class="pq-nudge ${due ? 'due' : ''}"><span><b>Waist${wLast ? ` · ${S.waist[wLast]} cm` : ''}</b><br><span class="small muted">${wLast ? `Measured ${fmtDate(wLast, { day: 'numeric', month: 'short' })}${wPrev ? ` · ${S.waist[wLast] - S.waist[wPrev] > 0 ? '+' : ''}${Math.round((S.waist[wLast] - S.waist[wPrev]) * 10) / 10} cm since ${fmtDate(wPrev, { month: 'short' })}` : ''}. ` : ''}${due ? 'Once a month is enough.' : 'Next one next month.'}</span></span>${due ? '<button id="waistBtn">Measure</button>' : ''}</div></section>`;
}
// Due when there's no measurement yet, or it's been a calendar month since the last one (2 Jan → 2 Feb)
function waistDue() {
  const last = Object.keys(S.waist || {}).sort().pop(); if (!last) return true;
  const d = new Date(last + 'T12:00'); const m = new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate()), 12);
  return today() >= m.toISOString().slice(0, 10);
}
function waistSheet() {
  // Same dial as the morning weigh-in: drag the tape or nudge in 0.5 cm steps, with a tick of haptic feedback
  const t = today(); const last = Object.keys(S.waist || {}).sort().pop();
  const init = S.waist?.[t] ?? (last ? S.waist[last] : 100);
  const lo = Math.max(50, Math.floor(init) - 25), hi = Math.min(200, Math.ceil(init) + 25), STEP = 14;
  let ticks = ''; for (let i = 0, n = Math.round((hi - lo) * 2); i <= n; i++) { const v = lo + i / 2; const big = v % 5 === 0, whole = v % 1 === 0; ticks += `<i class="${big ? 'w' : whole ? 'h' : ''}">${big ? `<span>${v}</span>` : ''}</i>`; }
  let val = init;
  sheet(`<div class="sh-h">Waist</div><div class="muted small">Relaxed, after a normal breath out, tape level at your belly button. Same spot and time each month.</div>
    <div class="wd"><div class="wd-read"><button class="wd-nudge" data-n="-1">−</button><div><b id="wdV">${init.toFixed(1)}</b><span>cm</span></div><button class="wd-nudge" data-n="1">+</button></div>
      <div class="wd-tape"><div class="wd-scroll" id="wdS"><div class="wd-ticks" style="--s:${STEP}px">${ticks}</div></div><div class="wd-needle"></div></div></div>
    ${last ? `<div class="muted small" style="text-align:center;margin-top:8px">Last: ${S.waist[last]} cm on ${fmtDate(last, { day: 'numeric', month: 'short' })}</div>` : ''}
    <button class="btn" id="waistSave" style="margin-top:16px">Save</button>`, () => {
    const sc = $('#wdS'); let prev = val;
    const toX = (v) => Math.round((v - lo) * 2) * STEP; sc.scrollLeft = toX(init);
    sc.addEventListener('scroll', () => { val = Math.min(hi, Math.max(lo, lo + Math.round(sc.scrollLeft / STEP) / 2)); if (val !== prev) { prev = val; $('#wdV').textContent = val.toFixed(1); tap(); } }, { passive: true });
    $('#sheet-card').querySelectorAll('.wd-nudge').forEach((b) => b.addEventListener('click', () => { val = Math.min(hi, Math.max(lo, val + +b.dataset.n / 2)); sc.scrollTo({ left: toX(val), behavior: 'smooth' }); }));
    $('#waistSave').addEventListener('click', () => { (S.waist ||= {})[t] = val; save(); tap(); closeSheet(); render(); });
  });
}
// Consistency: sessions done against plan, week by week, and the alcohol-free streak
function pqConsistencyHtml() {
  const t = today(); const mon = mondayOf(t);
  const weeks = [3, 2, 1, 0].map((k) => addDays(mon, -7 * k)).map((m) => {
    const r = [], st = [];
    for (let i = 0; i < 7; i++) { const dt = addDays(m, i); if (dt > t) break; const d = dayFor(dt); const ran = S.activities.some((a) => a.type === 'run' && a.date === dt);
      if (d?.km > 0 && (dt < t || ran)) r.push(ran); if (d?.strength && (dt < t || S.sDone[dt])) st.push(!!S.sDone[dt]); }
    return { m, r, st };
  });
  const all = weeks.flatMap((w) => [...w.r, ...w.st]); const did = all.filter(Boolean).length;
  const dots = (w) => `<div class="pq-dots">${w.r.filter(Boolean).map(() => '<i></i>').join('')}${w.st.filter(Boolean).map(() => '<i class="s"></i>').join('')}${[...w.r, ...w.st].filter((x) => !x).map(() => '<i class="m"></i>').join('')}</div>`;
  const af = afStats(); const { streak, longest } = af;
  const y0 = t.slice(0, 4) + '-01-01'; const yDays = daysBetween(y0, t) + 1; const yDry = Array.from({ length: yDays }, (_, i) => addDays(y0, i)).filter((d) => S.drinks[d] === 0).length;
  return `<section class="pq"><div class="pq-k">Consistency <span>last 4 weeks</span></div><div class="pq-q">Am I doing the work?</div>
    <div class="pq-big"><b>${did}</b><span class="u">of ${all.length} sessions done</span></div>
    <div class="pq-wk">${weeks.map((w, i) => `<div>${dots(w)}<span>${i === 3 ? 'this week' : fmtDate(w.m, { day: 'numeric', month: 'short' })}</span></div>`).join('')}</div>
    <p class="pq-sub pq-key"><i></i> runs <i class="s"></i> strength <i class="m"></i> missed</p>
    <div class="pq-split">${af.year ? `<div><b>Day ${af.year.day}</b><span>of 365 alcohol-free · ${af.year.left} to go</span></div>
      ${af.year.slips ? `<div><b>${streak} day${streak === 1 ? '' : 's'}</b><span>Current streak · longest ${longest} · ${af.year.slips} slip${af.year.slips > 1 ? 's' : ''}</span></div>` : `<div><b>No slips</b><span>Finishes ${fmtDate(af.year.end, { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>`}`
      : `<div><b>${streak} day${streak === 1 ? '' : 's'}</b><span>Alcohol-free streak · longest ${longest}</span></div><div><b>${yDry} of ${yDays}</b><span>Alcohol-free days in ${t.slice(0, 4)}</span></div>`}</div>
    ${af.year ? `<div class="af-bar"><i style="width:${Math.round(af.year.day / 365 * 100)}%"></i></div>` : ''}
    ${drinkImpactHtml() ? `<details class="pq-more"><summary>${icon('chevron-right', 15)} Alcohol vs your recovery</summary>${drinkImpactHtml().replace(/^<h2>[^<]*<\/h2>/, '')}</details>` : ''}</section>`;
}
function renderData() {
  const f = fitnessFrom(S.activities); const r = readiness(S.recovery);
  const hasGarmin = !!store.get('garminKey'), hasStrava = !!store.get('stravaToken');
  const w = weekFor(today()); const lw = w ? weekFor(addDays(w.mon, -1)) : null;
  const thisKm = w ? actualKm(w) : 0, lastKm = lw ? actualKm(lw) : f.weeks[f.weeks.length - 1]?.km || 0;
  const hr = easyHrTrend(); const hrNow = [...hr].reverse().find((x) => x.v)?.v;
  const cad = (() => { const mon = mondayOf(today()); return Array.from({ length: 8 }, (_, i) => addDays(mon, -7 * (7 - i))).map((m) => { const c = S.activities.filter((a) => a.type === 'run' && a.cad && a.date >= m && a.date <= addDays(m, 6)).map((a) => a.cad); return { m, v: c.length ? Math.round(c.reduce((p, q) => p + q, 0) / c.length) : null }; }); })();
  const cadNow = [...cad].reverse().find((x) => x.v)?.v;
  const ws = weightStats();
  const max = Math.max(10, ...f.weeks.map((x) => x.km));
  const allActs = S.activities;
  const earned = MILESTONES.filter((m) => S.milestones?.[m.id] || m.test());
  view.innerHTML = `
    ${(() => { const td = today(); const dw = dayIndex(td); if (dw !== 6 && dw !== 0) return ''; const ckMon = dw === 6 ? mondayOf(td) : addDays(mondayOf(td), -7);
      return `<div class="rw-card ck"><div><div class="rw-k">Weekly check-in</div><b>How did the week go?</b><span>Copy your week and share it with your coach for review</span></div><button class="btn" data-checkin2="${ckMon}" style="width:auto;margin:0">Copy</button></div>`; })()}
    ${safeHtml(() => pqEngineHtml(f, thisKm), 'engine')}
    ${safeHtml(pqStrengthHtml, 'strength')}
    ${safeHtml(pqBodyHtml, 'body')}
    ${safeHtml(pqConsistencyHtml, 'consistency')}
    ${earned.length ? `<h2>Milestones</h2><div class="chips">${earned.map((m) => `<span class="chip on">${icon('trophy', 14)} ${esc(m.label)}</span>`).join('')}</div>` : ''}
    <h2>Activities</h2>
    <div class="card" id="actList">${allActs.slice(0, 5).map(actRow).join('') || '<span class="muted">No activities yet.</span>'}${allActs.length > 5 ? `<button class="btn ghost" id="showAll">Show all ${allActs.length}</button>` : ''}</div>
    <div class="syncbar foot"><span class="small muted">${S.lastSync ? 'Synced ' + new Date(S.lastSync).toLocaleString('en-AU', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'Not synced yet'}</span>
      <span id="syncLog" class="small muted"></span>${hasGarmin ? `<button class="btn ghost" id="syncG" style="width:auto;margin:0">${icon('refresh-cw', 15)} Sync</button>` : '<button class="btn ghost" data-go="settings" style="width:auto;margin:0">Connect Garmin</button>'}</div>
    <details class="card info"><summary><b>Advanced</b><span>ⓘ</span></summary>
      <div class="small muted">Import a CSV from Garmin Connect (Activities → Export CSV) or Strava's bulk export.</div>
      <input type="file" id="csv" accept=".csv,text/csv" style="margin-top:10px">
      ${hasStrava ? '<button class="btn ghost" id="syncS">Sync Strava</button>' : ''}
      ${hasGarmin ? `<button class="btn ghost" id="detailTest" style="margin-top:10px">${icon('search', 15)} Test run-detail access</button><div id="detailOut" class="small muted" style="margin-top:8px;user-select:text;white-space:pre-wrap"></div>` : ''}
      <details style="margin-top:10px"><summary class="small muted">Raw Garmin response</summary><pre>${esc(JSON.stringify(store.get('garminDebug'), null, 2) || 'none')}</pre></details>
    </details>`;
  const log = (m) => { const el = $('#syncLog'); if (el) el.textContent = m; };
  // Diagnostic: ask Garmin for detail on the newest run and on an older run that worked before. If both fail, Garmin has
  // stopped sharing detail with the app (key or API change); if only the new one fails, it's that run's ID.
  $('#detailTest')?.addEventListener('click', async () => {
    const out = $('#detailOut'); out.textContent = 'Asking Garmin…';
    const runs = S.activities.filter((a) => a.src === 'garmin' && a.type === 'run').sort((a, b) => b.date.localeCompare(a.date));
    const newest = runs[0]; const older = runs.find((a) => S.runDetail[a.id]?.src === 'series' && a !== newest);
    const sa = store.get('garminDebug')?.sampleActivity || {};
    const lines = [`Newest activity in Garmin's list: activityId ${sa.activityId ?? '–'}, summaryId ${sa.summaryId ?? '–'}, ${sa.activityName || ''} ${String(sa.startTimeLocal || '').slice(0, 16)}`];
    for (const [label, a] of [['Newest run', newest], ['Older run that worked before', older]]) {
      if (!a) { lines.push(`${label}: none found`); continue; }
      try { const r = await fetchRunDetail(a.id, false, null, a.gids || []); lines.push(`${label} (${a.date}, ID ${a.id.slice(1)}): OK, ${r.splits?.length || 0} km splits${r.climbs ? `\n  Climbs (start min, length, gain): ${r.climbs.climbs.filter((c) => c.gain >= 5).map((c) => `${Math.round(c.t / 6) / 10}m ${Math.round(c.sec / 6) / 10}min ${c.gain}m`).join(' | ') || 'none'}${r.climbs.win ? ` · reps block ${Math.round(r.climbs.win[0] / 6) / 10}–${Math.round(r.climbs.win[1] / 6) / 10} min` : ''}` : ''}`); }
      catch (e) { lines.push(`${label} (${a.date}, ID ${a.id.slice(1)}): FAILED, ${e.message}`); }
    }
    if (newest) {
      const id = newest.id.slice(1); lines.push('', 'Which Garmin routes answer for the newest run:');
      for (const [nm, path, q] of [['summary', `/activity-service/activity/${id}`], ['details', `/activity-service/activity/${id}/details`, { maxChartSize: 100 }], ['splits', `/activity-service/activity/${id}/splits`], ['typed splits', `/activity-service/activity/${id}/typedsplits`], ['TCX export', `/download-service/export/tcx/activity/${id}`], ['GPX export', `/download-service/export/gpx/activity/${id}`], ['original file', `/download-service/files/activity/${id}`]])
        lines.push(`${nm}: ${await gprobe(path, q)}`);
    }
    { const dn = store.get('garminDebug')?.sampleActivity?.ownerDisplayName || null; const e = today(), b = addDays(e, -6);
      lines.push('', `Resting heart rate (days on phone: ${Object.keys(S.rhrHist).length}${store.get('garminDebug')?.rhrSrc ? `, from ${store.get('garminDebug').rhrSrc}` : ''}). Display name: ${dn ? 'found' : 'not in activity list'}`);
      lines.push(`stats: ${await gprobe(`/usersummary-service/stats/heartRate/daily/${b}/${e}`)}`);
      for (const [nm, path, q] of RHR_ROUTES(dn, e, b)) lines.push(`${nm}: ${await gprobe(path, q)}`); }
    out.textContent = lines.join('\n') + '\n\nScreenshot this for Claude.';
  });
  $('#waistBtn')?.addEventListener('click', waistSheet);
  $('#vo2In')?.addEventListener('change', (e) => { const v = parseFloat(e.target.value.replace(',', '.')); if (v > 15 && v < 90) { S.vo2Hist[today()] = Math.round(v * 10) / 10; save(); renderData(); } });
  $('#syncG')?.addEventListener('click', () => doSync('garmin', log));
  view.querySelectorAll('[data-checkin2]').forEach((b) => b.addEventListener('click', () => copyCheckin(b.dataset.checkin2)));
  $('#syncS')?.addEventListener('click', () => doSync('strava', log));
  $('#showAll')?.addEventListener('click', () => { $('#actList').innerHTML = allActs.map(actRow).join(''); });
  $('#csv').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { const acts = parseCsv(await file.text()); S.activities = mergeActivities(S.activities, acts); save(); toast(`Imported ${acts.length} activities`); render(); }
    catch (err) { toast(err.message, 5000); }
  });
}
function actRow(a) {
  return `<div class="act-row"><span class="muted">${fmtDate(a.date, { day: 'numeric', month: 'short' })}</span><span>${esc(a.name || a.type)}${a.hr ? ` <span class="muted small">· HR ${a.hr}</span>` : ''}</span><b>${a.km ? a.km + ' km' : fmtDuration(a.sec)}</b></div>`;
}
// Alcohol-free year: streak, longest, and progress towards 365 days from the chosen start.
// A streak counts logged dry days; a day not logged neither breaks nor extends it.
function afStats() {
  const t = today(); const yr = S.settings.afYear; const dry = (d) => S.drinks[d] === 0, wet = (d) => S.drinks[d] > 0;
  let streak = 0; for (let i = S.drinks[t] == null ? 1 : 0; i < 800; i++) { const d = addDays(t, -i); if (wet(d)) break; if (dry(d)) streak++; else if (i > 1) break; }
  let longest = 0, run = 0; for (let i = 730; i >= 0; i--) { const d = addDays(t, -i); if (wet(d)) run = 0; else if (dry(d)) { run++; longest = Math.max(longest, run); } }
  if (!yr?.start) return { streak, longest, year: null };
  const day = Math.max(0, daysBetween(yr.start, t) + 1); const end = addDays(yr.start, 364);
  const span = Array.from({ length: Math.min(day, 365) }, (_, i) => addDays(yr.start, i));
  return { streak, longest, year: { start: yr.start, end, day: Math.min(day, 365), dry: span.filter(dry).length, slips: span.filter(wet).length, left: Math.max(0, daysBetween(t, end)) } };
}
function dryHtml() {
  const a = afStats(); if (a.year) return `Day <b>${a.year.day}</b> of 365 · streak ${a.streak} · finishes ${fmtDate(a.year.end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const mon = mondayOf(today()); const tgt = +S.settings.dryTarget || 5;
  let dry = 0;
  for (let i = 0; i < 7; i++) { const dt = addDays(mon, i); if (dt > today()) break; if (S.drinks[dt] === 0) dry++; }
  return `Alcohol-free nights this week: <b>${dry}</b> / ${tgt}`;
}
function drinkImpactHtml() {
  const rows = (hist) => {
    const dry = [], wet = [];
    Object.entries(S.drinks).forEach(([dt, v]) => { const x = hist[dt]; if (x == null) return; (v === 0 ? dry : wet).push(x); });
    const avg = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : null);
    return { dry: avg(dry), wet: avg(wet), nd: dry.length, nw: wet.length };
  };
  const h = rows(S.hrvHist), sl = rows(S.sleepHist);
  if (h.nd < 3 || h.nw < 3) return '';
  const pct = h.dry ? Math.round(((h.wet - h.dry) / h.dry) * 100) : 0;
  return `<h2>Alcohol vs recovery</h2><div class="card"><div class="grid2">
    <div class="stat"><div class="l">HRV after dry nights</div><div class="v">${h.dry.toFixed(0)}</div></div>
    <div class="stat"><div class="l">HRV after drinking</div><div class="v">${h.wet.toFixed(0)}</div></div>
    ${sl.dry != null && sl.wet != null ? `<div class="stat"><div class="l">Sleep score, dry</div><div class="v">${sl.dry.toFixed(0)}</div></div><div class="stat"><div class="l">Sleep score, drinking</div><div class="v">${sl.wet.toFixed(0)}</div></div>` : ''}
    </div><div class="small muted" style="margin-top:8px">${pct < 0 ? `Your HRV runs ${Math.abs(pct)}% lower after drinking.` : 'No clear HRV drop yet.'} (${h.nd} dry, ${h.nw} drinking nights)</div></div>`;
}
function weightChartHtml() {
  const t = today(); const days = 30;
  const pts = Array.from({ length: days }, (_, i) => { const dt = addDays(t, -(days - 1 - i)); return { i, v: S.weights[dt] ?? null }; });
  const vals = pts.filter((p) => p.v != null).map((p) => p.v);
  if (vals.length < 2) return '';
  const lo = Math.floor(Math.min(...vals) - 0.5), hi = Math.ceil(Math.max(...vals) + 0.5);
  const W = 320, H = 110, x = (i) => 10 + (i / (days - 1)) * (W - 20), y = (v) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 20);
  const avgPts = pts.map((p, k) => { const win = pts.slice(Math.max(0, k - 6), k + 1).filter((q) => q.v != null); return win.length ? { i: p.i, v: win.reduce((a, q) => a + q.v, 0) / win.length } : null; }).filter(Boolean);
  return `<h2>Weight · 30 days</h2><div class="card">
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" class="chart">
      <text x="${W - 4}" y="12" text-anchor="end" fill="var(--muted)" font-size="10">${hi}</text><text x="${W - 4}" y="${H - 2}" text-anchor="end" fill="var(--muted)" font-size="10">${lo}</text>
      <text x="10" y="${H - 2}" fill="var(--muted)" font-size="9">${fmtDate(addDays(t, -(days - 1)), { day: 'numeric', month: 'short' })}</text><text x="${W / 2}" y="${H - 2}" text-anchor="middle" fill="var(--muted)" font-size="9">${fmtDate(addDays(t, -15), { day: 'numeric', month: 'short' })}</text>
      ${pts.filter((p) => p.v != null).map((p) => `<circle cx="${x(p.i)}" cy="${y(p.v)}" r="2.5" fill="var(--muted)" opacity=".7"/>`).join('')}
      <polyline fill="none" stroke="var(--blue)" stroke-width="3" stroke-linecap="round" points="${avgPts.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')}"/>
    </svg><div class="small muted">Dots daily · line = 7-day average · aim −0.25 to −0.5 kg/week</div></div>`;
}
async function doSync(src, log = () => {}, quiet = false) {
  try {
    log('Syncing…');
    const res = src === 'garmin' ? await syncGarmin(log) : await syncStrava(log);
    const before = new Set(S.activities.map((a) => `${a.date}|${a.km}|${a.type}`));
    S.activities = mergeActivities(S.activities, res.activities);
    const fresh = S.activities.filter((a) => a.type === 'run' && a.date >= addDays(today(), -1) && !before.has(`${a.date}|${a.km}|${a.type}`));
    if (res.recovery) {
      S.recovery = { ...(S.recovery || {}), ...res.recovery };
      if (res.recovery?.trainStatus?.phrase) { const h = store.get('tsHist', {}); h[res.recovery.trainStatus.date] = res.recovery.trainStatus.phrase.split('_')[0].toUpperCase(); Object.keys(h).filter((d) => daysBetween(d, today()) > 120).forEach((d) => delete h[d]); store.set('tsHist', h); }
      (res.recovery?.sleep || []).forEach((n) => { if (n.date && (n.hours || n.score)) S.sleepNights[n.date] = { hours: n.hours, score: n.score }; });
      (res.recovery.vo2hist || []).forEach((x) => { S.vo2Hist[x.date] = x.v; });
      if (res.recovery.vo2max && !(res.recovery.vo2hist || []).length) S.vo2Hist[today()] = res.recovery.vo2max;
      (res.recovery.hrv || []).forEach((h) => { if (h.date && h.lastNight) S.hrvHist[h.date] = h.lastNight; });
      (res.recovery.sleep || []).forEach((x) => { if (x.date && x.rhr && !S.rhrHist[x.date]) S.rhrHist[x.date] = x.rhr; });
      (res.recovery.rhr || []).forEach((x) => { S.rhrHist[x.date] = x.v; });
      (res.recovery.sleep || []).forEach((x) => { if (x.date && x.score != null) S.sleepHist[x.date] = x.score; });
    }
    S.lastSync = Date.now(); save();
    if (src === 'garmin') await syncRunDetails(log);
    await syncWeather(log);
    if (fresh.length) toast({ t: `Run logged: ${fresh[0].km} km`, s: 'Ticked off from Garmin' });
    else if (!quiet) toast(`Synced ${res.activities.length} activities`);
    render();
  } catch (e) { log(''); if (!quiet) toast(e.message, 6000); console.error(e); }
}

// ---------- Settings (short pages) ----------
// Settings menu: grouped, each row shows what it's set to now so most visits end at the list
const SET_PAGES = [
  ['races', 'Races', 'flag', 'plan'], ['schedule', 'Schedule', 'calendar', 'plan'], ['fitness', 'Heart rate & fitness', 'heart-pulse', 'plan'],
  ['profile', 'Profile', 'user', 'you'], ['equipment', 'Equipment', 'dumbbell', 'you'], ['habits', 'Habits', 'wine', 'you'],
  ['coach', 'Coach style', 'sparkles', 'coach'], ['reminders', 'Reminders', 'bell', 'coach'],
  ['connections', 'Connections', 'link', 'data'], ['app', 'Backup & app', 'download', 'data'],
  ['science', 'How this app works', 'book-open', 'about'],
];
const SET_GROUPS = [['plan', 'Your plan'], ['you', 'You & your kit'], ['coach', 'Coaching'], ['data', 'Data'], ['about', 'About']];
function setSummary(k) {
  const s = S.settings; const d = (x) => fmtDate(x, { day: 'numeric', month: 'short' });
  if (k === 'races') { const b = (s.bRaces || []).filter((r) => r.date >= today()).length; const main = s.noRace ? 'No race yet' : s.raceDate ? `${s.raceName || raceName()} · ${d(s.raceDate)}` : 'Add your race';
    return `${main}${b ? ` · +${b} B race${b > 1 ? 's' : ''}` : ''}`; }
  if (k === 'schedule') { const n = (s.strengthDow || []).length || s.strengthDays || 0; return `${s.runDays || 4} runs, ${n} strength · long run ${DAY_NAMES[s.longDay ?? 6]}`; }
  if (k === 'fitness') { try { return `Easy runs under ${hrCaps().easy} bpm`; } catch { return 'Heart rate and baseline'; } }
  if (k === 'profile') { const a = ageOn(today(), s); return [s.name, a ? `${a}` : '', s.sex === 'f' ? 'Female' : s.sex === 'm' ? 'Male' : ''].filter(Boolean).join(' · ') || 'Name, age, what matters'; }
  if (k === 'equipment') { const kb = kbList(); const e = s.equip || {}; return [kb.length ? `Kettlebells ${kb[0]}–${kb[kb.length - 1]} kg` : '', e.db ? 'dumbbells' : '', e.mini || e.bands ? 'bands' : ''].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) || 'What you train with'; }
  if (k === 'habits') return s.afYear?.start ? `Alcohol-free year · day ${afStats().year.day} of 365` : `${s.dryTarget || 5} alcohol-free nights a week`;
  if (k === 'coach') return `${{ more: 'Teach me', balanced: 'Balanced', less: 'Essentials' }[s.coachDetail || 'more']}${(s.tone || 'standard') === 'unfiltered' ? ' · Unfiltered' : ''}`;
  if (k === 'reminders') { const n = { ...DEFAULT_NOTIFY, ...(s.notify || {}) }; return n.on ? `On · ${NOTIFY_TYPES.filter(([t]) => n[t]?.on).length} types` : 'Off'; }
  if (k === 'connections') { const c = [store.get('garminKey') && 'Garmin', store.get('intervalsKey') && 'Intervals.icu'].filter(Boolean); return c.length ? `${c.join(' + ')} connected` : 'Connect Garmin'; }
  if (k === 'app') { const lb = store.get('lastBackup'); return `Build ${BUILD || 'dev'} · ${lb ? `backed up ${d(lb.slice(0, 10))}` : 'never backed up'}`; }
  if (k === 'science') return 'The research behind every decision';
  return '';
}
function renderSettings() {
  const s = S.settings; const pg = S.setPage;
  const f = fitnessFrom(S.activities);
  const opt = (v, cur, label) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
  let body = '';
  if (!pg) {
    const row = ([k, t, ic]) => `<button class="srow" data-page="${k}"><span class="srow-ic">${icon(ic, 18)}</span><span class="srow-t"><b>${t}</b><span>${esc(setSummary(k))}</span></span>${icon('chevron-right', 16)}</button>`;
    body = `<div class="pg-h">Settings</div>${SET_GROUPS.map(([g, gl]) => `<div class="sgroup"><div class="sgroup-k">${gl}</div><div class="sgroup-l">${SET_PAGES.filter((p) => p[3] === g).map(row).join('')}
      ${g === 'plan' ? `<button class="srow srow-act" id="gen"><span class="srow-ic">${icon('refresh-cw', 18)}</span><span class="srow-t"><b>${S.plan ? 'Rebuild plan' : 'Build my plan'}</b><span>${S.plan ? 'After changing races, schedule or fitness' : 'Uses everything above'}</span></span>${icon('chevron-right', 16)}</button>` : ''}</div></div>`).join('')}`;
  } else {
    const title = SET_PAGES.find((x) => x[0] === pg)[1];
    body = `<button class="back" data-page="">‹ Settings</button><div class="pg-h">${title}</div>`;
    if (pg === 'science') body += scienceHtml(esc, S.settings.sex);
    if (pg === 'races') {
      const vo2Goal = marathonFromVo2(S.recovery?.vo2max);
      const rk = raceKm();
      const vo2For = vo2Goal ? Math.round(vo2Goal / Math.pow(42.195 / rk, 1.06)) : null;
      body += `<div class="card"><button class="ob-toggle ${s.noRace ? 'on' : ''}" id="noRace" style="margin-top:0">${icon(s.noRace ? 'check' : 'plus', 16)} No race yet</button>
        <div class="small muted" style="margin-top:6px">${s.noRace ? 'Your plan is a rolling base block: easy runs, a long run that builds towards 90 minutes, strength, and an easier week every fourth week. When you pick a race, untick this, add it below and rebuild. The base you\'ve built carries straight into the race plan.' : 'Between races or just keeping fit? This builds and holds your base until you choose one.'}</div></div>
        ${s.noRace ? '' : `<div class="card"><b>Main race</b><div class="small muted">The whole plan builds to this one. When it's done, put your next race here and rebuild.</div>
        <label>Name</label><input id="raceName" value="${esc(s.raceName || '')}" placeholder="e.g. Melbourne Half"><button type="button" class="find-race" data-findrace="#raceName">${icon('search', 14)} Look up the date and course</button>
        <label>Distance</label>${distPicker(rk, 'a', S._distOther?.a)}
        <label>Date</label><input type="date" id="raceDate" data-pk-title="Race date" min="${today()}" value="${esc(s.raceDate)}">
        <label>Goal time (${rk < 15 ? 'mm:ss' : 'h:mm'})</label><input id="goal" value="${esc(s.goal)}" placeholder="${rk < 15 ? '52:00' : rk < 30 ? '1:55' : '4:20'}">
        <div class="grid2"><div><label>Start time</label><input type="time" id="raceStart" value="${esc(s.raceStart || '07:00')}"></div><div><label>Elevation gain (m)</label><input id="raceGain" inputmode="numeric" value="${esc(s.raceGain || '')}" placeholder="optional"></div></div>
        <div class="small muted" style="margin-top:6px">Hilly courses get hilly long runs; trail courses get trail long runs in the last 5 weeks. Rebuild the plan after changing it.</div>
        ${s.raceDate ? raceSetupPicker('main', allRaces().find((r) => !r.isB) || { name: s.raceName, gain: +s.raceGain || 0 }) : ''}
        ${vo2For ? `<div class="small muted" style="margin-top:6px">VO2 max ${S.recovery.vo2max} suggests ~${fmtDuration(vo2For).replace(/:\d\d$/, '')} if fully trained (upper bound).</div>` : ''}</div>`}
        <div class="card"><b>B races</b><div class="small muted">Tapered for, used as that week's long run, recovery built in.</div>
        ${(s.bRaces || []).map((r, i) => `<div class="subcard"><div class="grid2"><div><label>Name</label><input data-b="${i}" data-f="name" value="${esc(r.name)}"></div><div><label>Date</label><input type="date" data-b="${i}" data-f="date" value="${esc(r.date)}"></div>
          </div>
          <label>Distance</label>${distPicker(r.km, i, S._distOther?.[i])}
          <label>Elevation gain (m)</label><input data-b="${i}" data-f="gain" inputmode="numeric" value="${esc(r.gain)}" placeholder="optional · trail races get hill prep">
          <div class="grid2"><div><label>Goal time (optional)</label><input data-b="${i}" data-f="goal" value="${esc(r.goal || '')}" placeholder="3:15:00"></div><div><label>Start time</label><input type="time" data-b="${i}" data-f="start" value="${esc(r.start || '07:00')}"></div></div>
          ${raceSetupPicker(String(i), { name: r.name, gain: +r.gain || 0, isB: true, idx: i })}
          <button class="btn danger" data-brm="${i}">Remove</button></div>`).join('')}
        <button class="btn ghost" id="bAdd">+ Add B race</button></div>
        <div class="card"><b>Your fuel</b><div class="grid2"><div><label>Carbs per gel (g)</label><input id="gelCarbs" inputmode="numeric" value="${esc(s.gelCarbs || 25)}"></div><div><label>Sugar per drink bottle (g)</label><input id="drinkCarbs" inputmode="numeric" value="${esc(s.drinkCarbs || DRINK_G)}"></div></div>
        <div class="small muted" style="margin-top:6px">Both are on the label (PURE fluid gels are about 25 g). Used to plan what to carry. After each long run you log what you actually took, so varying the drink is fine.</div></div>`;
    }
    if (pg === 'schedule') {
      body += `<div class="card"><label style="margin-top:0">Run days per week (incl. club + long run)</label><select id="runDays">${[3, 4, 5, 6].map((n) => opt(n, s.runDays, n + ' runs')).join('')}</select>
        <label>Long run day</label><select id="longDay">${DAY_NAMES.map((dn, i) => opt(i, s.longDay, dn)).join('')}</select>
        <label>Strength days</label><div class="dowrow">${DAY_NAMES.map((dn, i) => `<button class="pb ${(s.strengthDow || []).includes(i) ? 'on' : ''}" data-sdow="${i}">${dn}</button>`).join('')}</div>
        <div class="small muted" style="margin-top:6px">Days next to your long run get an upper-body session.</div>
        <label class="chk"><input type="checkbox" id="oneSession" ${(s.oneSession ?? true) ? 'checked' : ''}> One session a day (never a run and strength on the same day)</label>
        <label class="chk"><input type="checkbox" id="minRest" ${(s.minRest ?? 1) ? 'checked' : ''}> At least one full rest day a week</label>
        ${(s.oneSession ?? true) && (+s.runDays + (s.strengthDow || []).length > 7 - ((s.minRest ?? 1) ? 1 : 0)) ? `<div class="inline-warn">${+s.runDays} runs + ${(s.strengthDow || []).length} strength days leaves no rest day, so the plan drops the strength session next to your long run. Tendons rebuild over the 1–3 days after hard loading; a full rest day lets that happen.</div>` : ''}</div>
        <div class="card"><b>Club runs</b><label>Club name</label><input id="clubName" value="${esc(s.club?.name || '')}">
        <label class="chk"><input type="checkbox" id="clubHill" ${(s.club?.hillAccess ?? !!s.owner) ? 'checked' : ''}> I can use a hill on any club day</label>
        <div class="small muted">Adds short hill sprints to one easy club run a week from the Build phase, and easy runs over the hill before a trail race. They switch off when you log pain at 3/10 or more. Rebuild the plan after changing.</div>
        ${DAY_NAMES.map((dn, i) => { const c = s.club?.days?.[i] || { type: 'none' }; return `<div class="grid2" style="align-items:end"><div><label>${dn}</label><select data-cd="${i}" data-cf="type"><option value="none" ${c.type === 'none' ? 'selected' : ''}>None</option><option value="easy" ${c.type === 'easy' ? 'selected' : ''}>Flat run (km)</option><option value="hills" ${c.type === 'hills' ? 'selected' : ''}>Hills (min)</option></select></div><div>${c.type === 'easy' ? `<input data-cd="${i}" data-cf="km" inputmode="decimal" value="${esc(c.km ?? 7)}">` : c.type === 'hills' ? `<input data-cd="${i}" data-cf="min" inputmode="numeric" value="${esc(c.min ?? 45)}">` : ''}</div></div>`; }).join('')}</div>`;
    }
    if (pg === 'profile') body += `<div class="card">${profileForm(s)}</div>`;
    if (pg === 'equipment') body += `<div class="card">${equipForm(s)}</div><div class="small muted" style="padding:0 4px">Missing kit gets swapped for the closest alternative automatically.</div>`;
    if (pg === 'fitness') body += `<div class="card"><b>Heart rate</b><div class="small muted">Easy runs stay under your cap: ${hrCaps().easy} (long runs ${hrCaps().long}).</div>
        <div class="grid2"><div><label>Age</label><input id="fAge" inputmode="numeric" value="${esc(s.birthday ? ageOn(today(), s) : (s.age || ''))}" ${s.birthday ? 'disabled title="From your date of birth in Settings → You"' : ''}></div><div><label>Max HR</label><input id="fMax" inputmode="numeric" value="${esc(s.maxHr || '')}" placeholder="${S.recovery?.maxHr ? `Garmin: ${S.recovery.maxHr}` : 'optional'}"></div></div>
        <label>Easy cap override</label><input id="fCap" inputmode="numeric" value="${esc(s.hrEasy || '')}" placeholder="auto from age / max"></div>
      <div class="card"><b>Long-run fuel</b><div class="small muted">Long runs copy the race-day setup of your next race (Settings → Races). This is used when no race is coming up.</div><div class="seg3 seg2" style="margin-top:8px">${[['diy', 'DIY drink + water'], ['gels', 'Gels']].map(([v, l]) => `<button class="pb ${fuelStyle() === v ? 'on' : ''}" data-fuel="${v}">${l}</button>`).join('')}</div>
        <div class="small muted" style="margin-top:8px">${fuelStyle() === 'diy' ? `Two bottles: ${DIY_DRINK_NOW()}, plus one of water. Road race day still uses gels (no vest).` : 'A gel every 30–40 minutes on runs over about 90 minutes.'}</div></div>
      <div class="card"><b>Before early sessions</b><div class="seg3 seg2" style="margin-top:8px">${[['1', 'Coffee or nothing'], ['0', 'Eat something']].map(([v, l]) => `<button class="pb ${(s.fasted ? '1' : '0') === v ? 'on' : ''}" data-fast="${v}">${l}</button>`).join('')}</div></div>
      <div class="card"><div class="small muted">From your data: ${f.weeklyKm} km/week, longest ${f.longestKm} km. Override only if that's wrong.</div>
      <div class="grid2"><div><label>Weekly km</label><input id="weeklyOverride" inputmode="decimal" value="${esc(s.weeklyOverride)}" placeholder="${f.weeklyKm || 25}"></div><div><label>Longest recent run</label><input id="longOverride" inputmode="decimal" value="${esc(s.longOverride)}" placeholder="${f.longestKm || 12}"></div></div></div>`;
    if (pg === 'connections') {
      const sv = store.get('strava') || {};
      body += `<div class="card"><div class="row between"><b>Garmin</b><span class="tag ${store.get('garminKey') ? 'ok' : ''}">${store.get('garminKey') ? 'Connected' : 'Not connected'}</span></div>
        <details class="info"><summary>How to get the key<span>ⓘ</span></summary>${stepsHtml(GARMIN_STEPS)}</details>
        <input id="gkey" type="password" placeholder="${store.get('garminKey') ? '•••••• saved' : 'Personal API key'}"><div class="btns"><button class="btn" id="saveG">Save & sync</button><button class="btn ghost" id="clrG">Remove</button></div></div>
      <div class="card"><div class="row between"><b>Intervals.icu → watch</b><span class="tag ${store.get('intervalsKey') ? 'ok' : ''}">${store.get('intervalsKey') ? 'Connected' : 'Not connected'}</span></div>
        <details class="info"><summary>Setup<span>ⓘ</span></summary>${stepsHtml(INTERVALS_STEPS(S.plan ? thresholdPaceLabel(planPaces()) : null))}</details>
        <label>Easy and long runs on the watch target</label>
        <div class="seg3 seg2">${[['hr', 'Heart rate'], ['pace', 'Pace']].map(([v, l]) => `<button class="pb ${(s.watchTargets || 'hr') === v ? 'on' : ''}" data-wt="${v}">${l}</button>`).join('')}</div>
        ${(s.watchTargets || 'hr') === 'hr' ? `<div class="info-box">Heart-rate targets are worked out against the max HR saved in Intervals.icu${store.get('intervalsMaxHr') ? ` (${store.get('intervalsMaxHr')})` : ''}, so your watch shows your real caps: ${hrCaps().easy} bpm easy, ${hrCaps().long} bpm long. Nothing to match by hand.</div>` : ''}
        ${store.get('intervalsKey') ? (() => { const lp = store.get('intervalsLastPush'); const ago = lp ? Math.round((Date.now() - lp.at) / 60000) : null; const when = ago == null ? 'Not sent yet' : ago < 2 ? 'Sent just now' : ago < 60 ? `Sent ${ago} min ago` : ago < 1440 ? `Sent ${Math.round(ago / 60)} h ago` : `Sent ${Math.round(ago / 1440)} days ago`; return `<div class="info-box" style="margin-top:10px"><b>${when}</b>${lp ? ` · your next ${lp.count} runs` : ''}. Garmin Connect passes them to your watch next time it syncs.</div><div class="btns"><button class="btn ghost" id="pushNow">Send now</button></div>`; })() : ''}
        <input id="ikey" type="password" placeholder="${store.get('intervalsKey') ? '•••••• saved' : 'API key'}"><div class="btns"><button class="btn" id="saveI">Save & send</button><button class="btn ghost" id="clrI">Remove</button></div></div>
      <details class="card info"><summary><b>Strava (optional)</b><span>ⓘ</span></summary>
        <p class="small muted">Reportedly subscriber-only since Oct 2026. Create an app at strava.com/settings/api (callback domain: localhost), authorise, then paste the URL you land on.</p>
        <div class="grid2"><div><label>Client ID</label><input id="sid" value="${esc(sv.clientId || '')}"></div><div><label>Secret</label><input id="ssec" type="password" value="${esc(sv.clientSecret || '')}"></div></div>
        <button class="btn ghost" id="sauth">Authorise in browser</button><input id="scode" placeholder="${STRAVA_REDIRECT}?...code=..." style="margin-top:8px"><button class="btn" id="sx">Connect</button></details>`;
    }
    if (pg === 'coach') body += `<div class="card"><label style="margin-top:0">Coach detail</label>
      <div class="seg3">${[['more', 'Teach me'], ['balanced', 'Balanced'], ['less', 'Essentials']].map(([v, l]) => `<button class="pb ${(s.coachDetail || 'more') === v ? 'on' : ''}" data-cdet="${v}">${l}</button>`).join('')}</div>
      <div class="small muted" style="margin-top:10px">${{ more: 'Explains the why behind every note, plus a short lesson each day. Best while you\'re learning.', balanced: 'Explains new ideas the first couple of times, then trusts you to know.', less: 'Just the headline, one insight and your challenge.' }[s.coachDetail || 'more']}</div></div>${s.unfilteredUnlocked ? `<div class="card"><label style="margin-top:0">Coach tone</label>
      <div class="seg3 seg2">${[['standard', 'Standard'], ['unfiltered', 'Unfiltered']].map(([v, l]) => `<button class="pb ${(s.tone || 'standard') === v ? 'on' : ''}" data-tone="${v}">${l}</button>`).join('')}</div>
      <div class="small muted" style="margin-top:10px">${(s.tone || 'standard') === 'unfiltered' ? 'No filter. Calls out real misses: skipped sessions, drinks, no weigh-in.' : 'Encouraging and direct.'}</div>
      ${!hasPack() ? `<div class="small muted" style="margin-top:10px">Enter your PIN once more to load the lines on this phone.</div><input id="pinRe" type="password" inputmode="numeric" placeholder="PIN" style="margin-top:6px"><button class="btn" id="pinReGo" style="margin-top:8px">Load</button>` : ''}
      <button class="btn ghost" id="relock" style="margin-top:12px">Hide and lock on this phone</button></div>` : ''}`;
    if (pg === 'reminders') { const n = { ...DEFAULT_NOTIFY, ...(s.notify || {}) };
      body += `<div class="card"><div class="row between"><div><b>Reminders</b><div class="small muted">${notifyAvailable() ? 'Notifications on this phone' : 'Only works in the Android app'}</div></div><button class="toggle ${n.on ? 'on' : ''}" id="ntOn" aria-label="Reminders on"><i></i></button></div></div>
      ${n.on ? `<div class="card">${NOTIFY_TYPES.map(([k, l, sub]) => `<div class="nt-row"><button class="toggle sm ${n[k].on ? 'on' : ''}" data-nt="${k}"><i></i></button><div class="nt-t"><b>${l}</b><span>${sub}</span></div><input type="time" data-ntt="${k}" value="${n[k].t}"></div>`).join('')}</div>
      <button class="btn ghost" id="ntTest">Send a test notification</button>` : ''}`; }
    if (pg === 'habits') body += `<div class="card"><label style="margin-top:0">Alcohol goal</label>
      <div class="seg" style="margin-top:8px"><button class="pb ${s.afYear?.start ? 'on' : ''}" id="afYearOn">A full year</button><button class="pb ${s.afYear?.start ? '' : 'on'}" id="afYearOff">Weekly target</button></div>
      ${s.afYear?.start ? `<label>Started</label><input type="date" id="afStart" value="${s.afYear.start}"><div class="small muted" style="margin-top:6px">Finishes ${fmtDate(addDays(s.afYear.start, 364), { day: 'numeric', month: 'long', year: 'numeric' })}. A drink you log resets the streak but not the year.</div>`
        : `<label>Alcohol-free nights per week</label><select id="dryTarget">${[3, 4, 5, 6, 7].map((n) => `<option ${+s.dryTarget === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`}</div>`;
    if (pg === 'app') body += `<div class="card"><b>Backup</b><div class="small muted">Your plan, weights, notes and history live only on this phone. Back up to Google Drive, email or your files so a new phone or a reinstall doesn't wipe them.</div>
      <div class="small muted" style="margin-top:6px">Last backup: ${store.get('lastBackup') ? fmtDate(store.get('lastBackup').slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' }) : 'never'}</div>
      <label class="chk"><input type="checkbox" id="bkKeys"> Include Garmin and Intervals keys (keep the file private)</label>
      <div class="btns"><button class="btn" id="bkNow">${icon('upload', 16)} Back up now</button><button class="btn ghost" id="bkRestore">${icon('download', 16)} Restore</button></div>
      <input type="file" id="bkFile" accept="application/json,.json" hidden></div>
      <div class="card"><div class="row between" id="verRow"><b>Version</b><span>build ${BUILD || 'dev'}</span></div><div class="small muted" id="natRow" style="margin-top:4px"></div><div id="pinBox"></div><button class="btn ghost" id="chkUpd">Check for updates</button></div>
      <button class="btn danger" id="wipe">Erase all app data</button>`;
  }
  view.innerHTML = body;
  const val = (id) => $('#' + id)?.value.trim();
  const setDist = (key, km) => {
    if (key === 'a') { const before = raceKm(); S.settings.raceKm = km; save(); if (Math.abs(before - km) > 0.05) toast({ t: 'Distance changed', s: 'Rebuild the plan to apply it' }); }
    else { S.settings.bRaces[+key].km = km; save(); }
  };
  view.querySelectorAll('[data-dist]').forEach((b) => b.addEventListener('click', () => {
    saveSettings(); const key = b.dataset.dist; S._distOther ||= {};
    if (b.dataset.v === 'other') { S._distOther[key] = true; renderSettings(); setTimeout(() => view.querySelector(`[data-distin="${key}"]`)?.focus(), 30); return; }
    S._distOther[key] = false; setDist(key, +b.dataset.v); renderSettings();
  }));
  view.querySelectorAll('[data-distin]').forEach((el) => el.addEventListener('change', () => { const v = parseFloat(el.value.replace(',', '.')); if (v > 0 && v < 400) setDist(el.dataset.distin, v); }));
  $('#minRest')?.addEventListener('change', (e) => { S.settings.minRest = e.target.checked ? 1 : 0; save(); toast({ t: e.target.checked ? 'Rest day kept' : 'No rest day', s: 'Rebuild the plan to apply it' }); renderSettings(); });
  $('#oneSession')?.addEventListener('change', (e) => { S.settings.oneSession = e.target.checked; save(); toast({ t: e.target.checked ? 'One session a day' : 'Doubles allowed', s: 'Rebuild the plan to apply it' }); renderSettings(); });
  const saveSettings = () => { ['raceName', 'raceDate', 'raceStart', 'raceGain', 'goal', 'runDays', 'longDay', 'kb', 'weeklyOverride', 'longOverride'].forEach((k) => { const v = val(k); if (v !== undefined) S.settings[k] = v; }); save(); };
  view.querySelectorAll('#raceName,#raceDate,#raceStart,#raceGain,#goal,#runDays,#longDay,#kb,#weeklyOverride,#longOverride').forEach((el) => el.addEventListener('change', saveSettings));
  view.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => { S.setPage = b.dataset.page || null; renderSettings(); window.scrollTo(0, 0); }));
  view.querySelectorAll('[data-sdow]').forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.sdow; const set = new Set(S.settings.strengthDow || []);
    set.has(i) ? set.delete(i) : set.add(i);
    S.settings.strengthDow = [...set].sort((a, c) => a - c); S.settings.strengthDays = S.settings.strengthDow.length; save(); renderSettings();
  }));
  view.querySelectorAll('[data-cdet]').forEach((b) => b.addEventListener('click', () => { S.settings.coachDetail = b.dataset.cdet; save(); renderSettings(); }));
  $('#dryTarget')?.addEventListener('change', (e) => { S.settings.dryTarget = +e.target.value; save(); });
  $('#afYearOn')?.addEventListener('click', () => { const lastWet = Object.keys(S.drinks).filter((d) => S.drinks[d] > 0).sort().pop(); S.settings.afYear = { start: lastWet ? addDays(lastWet, 1) : today() }; save(); renderSettings(); });
  $('#afYearOff')?.addEventListener('click', () => { delete S.settings.afYear; save(); renderSettings(); });
  $('#afStart')?.addEventListener('change', (e) => { if (e.target.value) { S.settings.afYear = { start: e.target.value }; save(); renderSettings(); } });
  $('#clubHill')?.addEventListener('change', (e) => { (S.settings.club ||= { days: {} }).hillAccess = e.target.checked; save(); });
  $('#clubName')?.addEventListener('change', (e) => { (S.settings.club ||= { days: {} }).name = e.target.value.trim(); save(); });
  view.querySelectorAll('[data-cd]').forEach((el) => el.addEventListener('change', () => {
    const club = (S.settings.club ||= { name: '', days: {} }); club.days ||= {};
    const i = el.dataset.cd; const c = (club.days[i] ||= { type: 'none' });
    c[el.dataset.cf] = el.dataset.cf === 'type' ? el.value : +el.value; save();
    if (el.dataset.cf === 'type') renderSettings();
  }));
  view.querySelectorAll('[data-rset]').forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.rset, k = b.dataset.rk, v = b.dataset.rv;
    if (key === 'main') S.settings[k === 'carry' ? 'raceCarry' : 'raceFuelType'] = v; else (S.settings.bRaces[+key] ||= {})[k] = v;
    save(); renderSettings();
  }));
  $('#drinkCarbs')?.addEventListener('change', (e) => { const v = Math.round(+e.target.value); if (v >= 0 && v <= 150) { S.settings.drinkCarbs = v; save(); toast(`${v} g of sugar per bottle`); render(); } else toast('Between 0 and 150 g'); });
  $('#gelCarbs')?.addEventListener('change', (e) => { const v = Math.round(+e.target.value); if (v >= 10 && v <= 120) { S.settings.gelCarbs = v; save(); toast(`${v} g per gel`); } });
  $('#noRace')?.addEventListener('click', () => { saveSettings(); S.settings.noRace = !S.settings.noRace; save(); renderSettings(); toast(S.settings.noRace ? 'Rebuild the plan to switch to base building' : 'Add your race, then rebuild the plan'); });
  view.querySelectorAll('[data-b]').forEach((el) => el.addEventListener('change', () => { S.settings.bRaces[+el.dataset.b][el.dataset.f] = el.value.trim(); save(); }));
  view.querySelectorAll('[data-brm]').forEach((el) => el.addEventListener('click', () => { S.settings.bRaces.splice(+el.dataset.brm, 1); save(); renderSettings(); }));
  $('#bAdd')?.addEventListener('click', () => { saveSettings(); (S.settings.bRaces ||= []).push({ name: '', date: '', km: '', gain: '' }); save(); renderSettings(); });
  $('#gen')?.addEventListener('click', () => {
    if (!S.settings.raceDate && !S.settings.noRace) { S.setPage = 'races'; renderSettings(); return toast('Set your race date, or choose No race yet'); }
    if (!S.settings.noRace && !/^\d+:\d{2}(:\d{2})?$/.test(S.settings.goal)) return toast('Goal time should look like 4:20');
    const run = () => { try { $('#sheet').classList.add('hidden'); buildPlan({ keepHistory: !!S.plan }); S.openWeek = null; toast('Plan ready'); go('plan'); } catch (e) { toast(e.message, 5000); } };
    if (!S.plan) return run();
    const moved = Object.keys(S.overrides).filter((d) => d >= mondayOf(today())).length;
    sheet(`<div class="sh-h">Rebuild your plan?</div>
      <div class="rd-list"><p>The app builds your plan again from your current settings and your latest Garmin fitness. Use this after you change a race, your run days or your strength days.</p>
      <p><b>What stays:</b> every week before this one, and every run you have logged.</p>
      <p><b>What changes:</b> this week and every week after it.${moved ? ` You moved or changed ${moved} day${moved > 1 ? 's' : ''} from this week on. Those go back to the plan's normal days, so move them again after the rebuild.` : ''}</p></div>
      <button class="btn" id="genGo">Rebuild plan</button><button class="btn ghost" id="genNo">Cancel</button>`);
    $('#genGo').addEventListener('click', run);
    $('#genNo').addEventListener('click', () => $('#sheet').classList.add('hidden'));
  });
  $('#saveG')?.addEventListener('click', async () => {
    const k = val('gkey'); if (k) { store.set('garminKey', k); store.del('garminToken'); }
    if (!store.get('garminKey')) return toast('Paste your key first');
    toast('Syncing Garmin…'); await doSync('garmin');
  });
  $('#clrG')?.addEventListener('click', () => { store.del('garminKey'); store.del('garminToken'); toast('Garmin key removed'); render(); });
  $('#sauth')?.addEventListener('click', () => {
    store.set('strava', { clientId: val('sid'), clientSecret: val('ssec') });
    if (!val('sid')) return toast('Add the Client ID first');
    window.location.href = stravaAuthUrl(val('sid'));
  });
  $('#sx')?.addEventListener('click', async () => {
    store.set('strava', { clientId: val('sid'), clientSecret: val('ssec') });
    try { await stravaExchange(val('scode')); toast('Strava connected'); await doSync('strava'); } catch (e) { toast(e.message, 6000); }
  });
  $('#saveI')?.addEventListener('click', async () => {
    const k = val('ikey'); if (k) store.set('intervalsKey', k);
    if (!store.get('intervalsKey')) return toast('Paste your key first');
    if (!S.plan) return toast('Key saved. Generate your plan, then runs will be sent.');
    toast('Sending to Intervals.icu…'); await doPush(true);
  });
  $('#clrI')?.addEventListener('click', () => { store.del('intervalsKey'); store.del('intervalsPushed'); toast('Intervals.icu key removed'); render(); });
  $('#chkUpd')?.addEventListener('click', () => checkUpdate(true));
  if ($('#natRow')) nativeVersion().then((n) => { const own = !!window.Capacitor?.Plugins?.HyHaptics; $('#natRow').textContent = `App shell ${n || '?'}${!own && n && n < 6 ? ' · vibration needs the app update' : ''}`; });
  $('#bkNow')?.addEventListener('click', async () => { try { const r = await exportBackup($('#bkKeys').checked); store.set('lastBackup', new Date().toISOString()); toast({ t: r === 'shared' ? 'Backup ready' : 'Backup downloaded', s: r === 'shared' ? 'Pick Drive, email or Files to keep it' : '' }); renderSettings(); } catch (e) { if (!/cancel/i.test(e.message || '')) toast({ t: 'Backup failed', s: e.message, tone: 'bad' }); } });
  $('#bkRestore')?.addEventListener('click', () => $('#bkFile').click());
  $('#bkFile')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const b = await readBackupFile(f); const sm = summarise(b);
      sheet(`<div class="sh-h">Restore this backup?</div><div class="detail">From ${fmtDate(sm.at.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' })}: ${esc(sm.race)}, ${sm.weeks} plan weeks, ${sm.runs} runs.${sm.keys ? ' Includes connection keys.' : ''}</div>
        <p class="inline-warn">${icon('triangle-alert', 15)} This replaces everything currently in the app on this phone.</p>
        <button class="btn" id="rsGo">Restore</button><button class="btn ghost" id="close">Cancel</button>`, () => {
        $('#close').addEventListener('click', () => $('#sheet').classList.add('hidden'));
        $('#rsGo').addEventListener('click', () => { restore(b); location.reload(); });
      });
    } catch (err) { toast({ t: 'Couldn\'t restore', s: err.message, tone: 'bad' }); }
    e.target.value = '';
  });
  if (S.setPage === 'equipment') bindEquip(view, S.settings, save, renderSettings);
  if (S.setPage === 'profile') bindProfile(view, S.settings, save, renderSettings);
  [['fAge', 'age'], ['fMax', 'maxHr'], ['fCap', 'hrEasy']].forEach(([id, k]) => $('#' + id)?.addEventListener('change', (e) => { S.settings[k] = +e.target.value || ''; save(); renderSettings(); }));
  const ncfg = () => (S.settings.notify = { ...DEFAULT_NOTIFY, ...(S.settings.notify || {}) });
  $('#ntOn')?.addEventListener('click', async () => { const n = ncfg(); if (!n.on && notifyAvailable() && !(await ensurePermission())) return toast({ t: 'Notifications are blocked', s: 'Allow them for Hard Yards in Android settings', tone: 'bad' }); n.on = !n.on; save(); renderSettings(); toast(n.on ? { t: 'Reminders on', s: 'Scheduled for the next 7 days' } : 'Reminders off'); });
  view.querySelectorAll('[data-nt]').forEach((b) => b.addEventListener('click', () => { const n = ncfg(); n[b.dataset.nt] = { ...n[b.dataset.nt], on: !n[b.dataset.nt].on }; save(); renderSettings(); }));
  view.querySelectorAll('[data-ntt]').forEach((el) => el.addEventListener('change', () => { const n = ncfg(); n[el.dataset.ntt] = { ...n[el.dataset.ntt], t: el.value || n[el.dataset.ntt].t }; save(); scheduleReminders(); }));
  $('#ntTest')?.addEventListener('click', async () => { const ok = await sendTest(); toast(ok ? { t: 'Test on its way', s: 'Arrives in a few seconds' } : { t: 'Couldn\'t send', s: notifyAvailable() ? 'Notifications are blocked in Android settings' : 'Only works in the Android app', tone: 'bad' }); });
  view.querySelector('#pushNow')?.addEventListener('click', async () => { toast('Sending…'); await doPush(true); renderSettings(); });
  view.querySelectorAll('[data-wt]').forEach((b) => b.addEventListener('click', () => { S.settings.watchTargets = b.dataset.wt; save(); renderSettings(); toast({ t: b.dataset.wt === 'hr' ? 'Heart-rate targets' : 'Pace targets', s: 'Re-sending your next 2 weeks to the watch' }); }));
  view.querySelectorAll('[data-sex]').forEach((b) => b.addEventListener('click', () => { S.settings.sex = b.dataset.sex; save(); renderSettings(); }));
  $('#fBday')?.addEventListener('change', (e) => { S.settings.birthday = e.target.value; if (e.target.value) S.settings.age = ageOn(today(), S.settings); save(); renderSettings(); });
  view.querySelectorAll('[data-fuel]').forEach((b) => b.addEventListener('click', () => { S.settings.fuelStyle = b.dataset.fuel; save(); renderSettings(); }));
  view.querySelectorAll('[data-fast]').forEach((b) => b.addEventListener('click', () => { S.settings.fasted = b.dataset.fast === '1'; save(); renderSettings(); }));
  view.querySelectorAll('[data-tone]').forEach((b) => b.addEventListener('click', () => { S.settings.tone = b.dataset.tone; save(); renderSettings(); }));
  $('#pinReGo')?.addEventListener('click', async () => { if (await unlockPack($('#pinRe').value)) { toast('Loaded'); renderSettings(); } else toast({ t: 'Wrong PIN', tone: 'bad' }); });
  $('#relock')?.addEventListener('click', () => { S.settings.unfilteredUnlocked = false; S.settings.tone = 'standard'; store.del('ufPack'); save(); toast('Locked'); renderSettings(); });
  let vt = 0;
  $('#verRow')?.addEventListener('click', () => {
    if (++vt < 7 || $('#pinIn')) return;
    $('#pinBox').innerHTML = `<input id="pinIn" type="password" inputmode="numeric" placeholder="PIN" style="margin-top:10px"><button class="btn" id="pinGo" style="margin-top:8px">Unlock</button>`;
    $('#pinIn').focus();
    $('#pinGo').addEventListener('click', async () => {
      if (await unlockPack($('#pinIn').value)) { S.settings.unfilteredUnlocked = true; S.settings.tone = 'unfiltered'; save(); toast('Unfiltered unlocked'); S.setPage = 'coach'; renderSettings(); }
      else { $('#pinBox').innerHTML = ''; vt = 0; toast('Nope'); }
    });
  });
  $('#wipe')?.addEventListener('click', () => { if (confirmWipe()) { localStorage.clear(); location.reload(); } });
}
function confirmWipe() {
  const b = $('#wipe');
  if (b.dataset.armed) return true;
  b.dataset.armed = '1'; b.textContent = 'Tap again to erase everything'; setTimeout(() => { b.dataset.armed = ''; b.textContent = 'Erase all app data'; }, 4000);
  return false;
}

// ---------- Router ----------
function go(tab) { S.tab = tab; if (tab !== 'settings') S.setPage = null; $('#toast').classList.add('hidden'); render(); window.scrollTo(0, 0); }
let _nt = null;
// Carb-load and caffeine nudges: race carb-load mornings, the night before a long road race, and the night before race-rehearsal long runs
function rehearsalDates() {
  if (!S.plan || raceKm() < 30) return new Set();
  const longs = S.plan.weeks.filter((w) => ['Build', 'Peak'].includes(w.phase) && !w.cutback).flatMap((w) => w.days.map((d) => dayFor(d.date))).filter((d) => d && d.kind === 'long' && d.km >= 18);
  return new Set(longs.sort((a, b) => b.km - a.km || b.date.localeCompare(a.date)).slice(0, 3).map((d) => d.date));
}
function fuelAlertsFor(date) {
  const out = []; const w = latestWeight(); const caf = caffeinePlan(w);
  allRaces().forEach((race) => {
    const dd = daysBetween(date, race.date); if (dd < 1 || dd > 2) return;
    const plan = racePlan(race, { weight: w }); const two = /2 days/.test(plan.carbs.when);
    const g = w ? Math.round(w * (two ? 8 : 6) / 50) * 50 : null;
    if (two || dd === 1) out.push({ am: true, title: two ? `Carb load: day ${3 - dd} of 2` : `${race.name}: carb up today`, body: `${g ? `About ${g} g of carbs today` : 'Carb-heavy meals today'}: rice, pasta, bread, potatoes, bagels, juice. Easy on fibre and fat. The scale will jump a kilo or two; that's fuel.` });
    if (dd === 1 && race.km >= 30 && !plan.trail && caf.top) out.push({ title: `${race.name} tomorrow: caffeine plan`, body: `${caf.text} Pack the tablet${caf.top > 100 ? 's' : ''} with your gels tonight.` });
  });
  const tmr = addDays(date, 1);
  if (rehearsalDates().has(tmr)) { const d = dayFor(tmr); out.push({ title: `Tomorrow: race rehearsal (${d.km} km)`, body: `Carb-heavy dinner tonight. Run it on gels, not the drink. Caffeine: ${caf.text}` }); }
  return out;
}
function scheduleReminders() {
  clearTimeout(_nt);
  _nt = setTimeout(() => { if (!S.plan) return; reschedule({ cfg: S.settings.notify, today: today(), addDays, dayFor, weights: S.weights, mobility: S.mobility, sDone: S.sDone, kmOn: (d) => kmOnDate(S.activities, d), mobName: mobName(), sessionLine: (d) => headline(d).text, fuelAlerts: fuelAlertsFor }); }, 1200);
}
function render() {
  scheduleReminders();
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  // A bug in one screen should never leave a blank page: show what broke so it can be reported
  try { ({ today: renderToday, plan: renderPlan, data: renderData, settings: renderSettings })[S.tab](); }
  catch (e) { console.error(e); view.innerHTML = errCard(e, S.tab) + view.innerHTML; }
}
document.querySelectorAll('.ti-ic').forEach((el) => { el.innerHTML = icon(el.dataset.ic, 22); });
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
document.addEventListener('click', (e) => { const dbEl = e.target.closest('[data-debrief]'); if (dbEl) debriefSheet(dbEl.dataset.debrief); });
view.addEventListener('click', (e) => {
  const dayEl = e.target.closest('[data-day]'); if (dayEl) return openDay(dayEl.dataset.day);
  const goEl = e.target.closest('[data-go]'); if (goEl) { if (goEl.id === 'nextRace') S.setPage = 'races'; return go(goEl.dataset.go); }
});
document.addEventListener('change', (ev) => {
  const ta = ev.target.closest('[data-exnote]');
  if (ta) { const v = ta.value.trim(); if (v) S.exNotes[ta.dataset.exnote] = v; else delete S.exNotes[ta.dataset.exnote]; save(); toast('Note saved'); return; }
  const sel = ev.target.closest('[data-setload]'); if (!sel) return;
  const v = /^\d+$/.test(sel.value) ? +sel.value : sel.value;
  S.loads[sel.dataset.setload] = v; S.loadLog.push({ date: today(), id: sel.dataset.setload, load: v }); save();
  toast(`Set to ${typeof v === 'number' ? v + 'kg' : v}`);
  const open = !$('#sheet').classList.contains('hidden'); if (open && S._openDay) openDay(S._openDay); else render();
});
document.addEventListener('click', (ev) => {
  // Race lookup: no reliable public race API exists, so search the web for the typed name (dates change every year)
  const fr = ev.target.closest('[data-findrace]');
  if (fr) { const q = (document.querySelector(fr.dataset.findrace)?.value || '').trim(); if (!q) return toast('Type the race name first');
    window.location.href = `https://www.google.com/search?q=${encodeURIComponent(`${q} ${new Date().getFullYear() + (new Date().getMonth() > 8 ? 1 : 0)} date distance elevation`)}`; return; }
  const ext = ev.target.closest('a[data-ext]');
  if (ext) { ev.preventDefault(); window.location.href = ext.href; return; }
  const sd = ev.target.closest('[data-sdone]');
  if (sd) { const dt = sd.dataset.sdone; if (S.sDone[dt]) delete S.sDone[dt]; else S.sDone[dt] = true; save(); const open = !$('#sheet').classList.contains('hidden'); if (open && S._openDay) openDay(S._openDay); else render(); return; }
  const b = ev.target.closest('[data-ld]'); if (!b) return;
  ev.preventDefault();
  const id = b.dataset.id; const dir = +b.dataset.ld;
  const cur = /^\d+(\.\d+)?$/.test(b.dataset.cur) ? +b.dataset.cur : b.dataset.cur;
  const { load, capped } = stepLoad(cur, dir, kbList(), equip()?.dbUnit === 'kg' ? dbLadder(equip()) : null);
  if (capped && dir > 0) { toast('That\'s your heaviest option. Progress with an extra set, a 3 s pause at the bottom, or slower lowering.', 5000); return; }
  if (capped) { toast('Already at the lightest option.'); return; }
  S.loads[id] = load; S.loadLog.push({ date: today(), id, load }); save();
  toast(`${dir > 0 ? 'Up' : 'Down'} to ${typeof load === 'number' ? load + 'kg' : load} from next session`);
  const sheetOpen = !$('#sheet').classList.contains('hidden');
  if (sheetOpen && S._openDay) openDay(S._openDay); else render();
});
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') { $('#sheet').classList.add('hidden'); render(); } });
// Swipe down to dismiss any sheet: drag from the handle, or anywhere once the sheet is scrolled to the top
(() => {
  const wrap = $('#sheet'), card = $('#sheet-card'); let y0 = null, t0 = 0, dy = 0, dragging = false, fromGrab = false;
  const reset = () => { card.style.transition = 'transform .2s ease-out'; card.style.transform = ''; wrap.style.background = ''; };
  card.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || e.target.closest?.('.wd-tape')) { y0 = null; return; }
    const r = card.getBoundingClientRect(); fromGrab = e.touches[0].clientY - r.top < 44;
    if (card.scrollTop > 0 && !fromGrab) { y0 = null; return; }
    y0 = e.touches[0].clientY; t0 = Date.now(); dy = 0; dragging = false; card.style.transition = 'none';
  }, { passive: true });
  card.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (!dragging && (dy < 6 || (card.scrollTop > 0 && !fromGrab))) { if (dy < -6) y0 = null; return; }
    dragging = true; if (e.cancelable) e.preventDefault();
    card.style.transform = `translateY(${Math.max(0, dy)}px)`;
    wrap.style.background = `rgba(0,0,0,${0.6 * Math.max(0, 1 - dy / (card.offsetHeight || 1))})`;
  }, { passive: false });
  card.addEventListener('touchend', () => {
    if (y0 == null || !dragging) { y0 = null; return; }
    const v = dy / Math.max(1, Date.now() - t0); y0 = null;
    if (dy > Math.min(140, card.offsetHeight * 0.3) || v > 0.6) {
      card.style.transition = 'transform .18s ease-in'; card.style.transform = `translateY(${card.offsetHeight}px)`;
      setTimeout(() => { wrap.classList.add('hidden'); card.style.transform = ''; card.style.transition = ''; wrap.style.background = ''; render(); }, 170);
    } else reset();
  });
  card.addEventListener('touchcancel', () => { if (dragging) reset(); y0 = null; });
})();

if (!S.plan) S.tab = S.settings.raceDate || S.settings.noRace ? 'today' : 'settings';
// No race yet: keep the base block rolling. With 4 weeks left, rebuild from this Monday (history kept, volume from your latest running).
if (S.plan?.noRace && S.settings.noRace && daysBetween(today(), S.plan.weeks[S.plan.weeks.length - 1].mon) < 28) { try { buildPlan({ keepHistory: true }); } catch (e) { console.warn(e); } }
if (!S.settings.profileV) openOnboarding({ S, save, store, toast, finish: async ({ garmin }) => {
  if (garmin) { toast('Syncing Garmin…'); try { await doSync('garmin'); } catch {} }
  try { buildPlan(); toast({ t: 'Plan ready', s: S.plan.noRace ? 'Base building. Add a race any time.' : `${S.plan.weeks.length} weeks to ${raceName()}` }); } catch (e) { toast(e.message, 5000); }
  go('today');
} });
Object.entries(S.sleepHist).forEach(([d, v]) => { if (v && typeof v === 'object') { S.sleepNights[d] ||= v; if (v.score != null) S.sleepHist[d] = v.score; else delete S.sleepHist[d]; } });
// Hill sessions: give each one a planned length so the watch workout and the plan agree
if (S.plan) { let n = 0;
  S.plan.weeks.forEach((w) => w.days.forEach((d) => { if (/hill repeats/i.test(d.title || '') && d.km && !d.min) { d.min = d.km <= 6 ? 35 : 45; d.detail = `${d.min} minutes in total: 10 easy, ${Math.max(10, d.min - 15)} of hill repeats, 5 easy, then stop${d.min < 45 ? ', even if the group keeps going' : ''}. ${(d.detail || '').replace(/^.*?(Strong but|Push the climbs|Lighter week)/, '$1')}`; n++; } }));
  if (n) save(); }
(function restDayMigration() {
  if (!S.plan || S.settings.restMigrated || (S.settings.minRest ?? 1) === 0) return;
  const nextMon = addDays(mondayOf(today()), 7); let changed = 0;
  S.plan.weeks.filter((w) => w.mon >= nextMon).forEach((w) => {
    const ds = w.days; const free = (d) => !d.km && !d.strength && d.kind !== 'race';
    if (ds.some((d) => free(d) && !S.overrides[d.date])) return;
    const longI = ds.findIndex((d) => d.kind === 'long' || d.kind === 'race');
    const cand = ds.map((d, i) => ({ d, i })).filter(({ d }) => !d.km && d.strength && !S.overrides[d.date]);
    if (!cand.length) return;
    const pick = cand.find(({ i }) => i === longI - 1 && isLegFree(ds[i].strength.type)) || cand.find(({ d }) => isLegFree(d.strength.type)) || cand.find(({ i }) => i === longI - 1) || cand[cand.length - 1];
    delete pick.d.strength; pick.d.kind = 'rest'; pick.d.title = 'Rest'; pick.d.detail = 'Full rest. Your tendons and muscles rebuild today.'; changed++;
  });
  S.settings.restMigrated = true; if (changed) save(); else store.set('settings', S.settings);
})();
if (fixDoubles().length) save();
try { render(); } catch (e) { console.error('startup render', e); }
// ---------- Live updates ----------
function updateStatus(kind, info, manual) {
  if (kind === 'ready') { showBar(`Update ready (build ${info.build})`, 'Restart now', info.apply); if (manual) toast({ t: `Build ${info.build} is ready`, s: 'Tap Restart now at the bottom, or close and reopen the app' }); }
  else if (kind === 'native') showBar('A full app update is needed (one-off)', 'Download', () => { location.href = info.apk; });
  else if (manual && kind === 'none') toast(`You're on the latest version (build ${BUILD})`);
  else if (manual && kind === 'error') toast("Couldn't check for updates: " + (info?.message || info), 5000);
}
function showBar(text, label, fn) {
  let bar = $('#updateBar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'updateBar'; document.body.insertBefore(bar, $('#view')); }
  bar.className = 'update';
  bar.innerHTML = `<span>${esc(text)}</span><button class="btn">${esc(label)}</button>`;
  bar.querySelector('button').addEventListener('click', fn);
}
// A function declaration, so the Settings button works even if something earlier in startup failed
function checkUpdate(manual = false) { if (manual) toast('Checking for updates…'); return checkForUpdate((k, i) => updateStatus(k, i, manual), manual, () => manual && toast('Downloading update…', 6000)); }
appReady();
startPickers();
setTimeout(() => checkUpdate(false), 2000);

// Auto-sync Garmin on open if it's been > 3 h
// Sync on open and whenever the app comes back to the front (at most every 15 min), so finished runs tick themselves off
const autoSync = () => { if (store.get('garminKey') && (!S.lastSync || Date.now() - S.lastSync > 15 * 60 * 1000)) doSync('garmin', () => {}, true); };
autoSync();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoSync(); });

export { dayIndex, mondayOf };
