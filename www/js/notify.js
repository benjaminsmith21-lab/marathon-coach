// Phone reminders via Capacitor Local Notifications. Rescheduled for the next 7 days every time the app renders
// (debounced), so they always reflect the current plan and what's already done.
const LN = () => window.Capacitor?.Plugins?.LocalNotifications;
export const available = () => !!LN();

export const DEFAULT_NOTIFY = {
  on: false,
  weigh: { on: true, t: '06:30' },
  session: { on: true, t: '06:00' },
  mob: { on: true, t: '19:30' },
  checkin: { on: true, t: '19:00' },
  fuel: { on: true, t: '19:30' },
};
export const TYPES = [
  ['session', 'Today\'s session', 'What\'s on, first thing'],
  ['weigh', 'Morning weigh-in', 'Skipped once you\'ve logged it'],
  ['mob', 'Mobility nudge', 'Only if it isn\'t done yet'],
  ['checkin', 'Sunday check-in', 'Weekly review with your coach'],
  ['fuel', 'Carbs & caffeine', 'Before races and race-rehearsal long runs'],
];
const TYPE_N = { session: 1, weigh: 2, mob: 3, checkin: 4, fuel: 5, fuelAm: 6, test: 9 };
const BASE = 1000000;
const dayNum = (date) => Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse('2026-01-01T00:00:00Z')) / 86400000);
const idFor = (date, type) => BASE + dayNum(date) * 10 + TYPE_N[type];
const atFor = (date, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const d = new Date(date + 'T00:00:00'); d.setHours(h, m, 0, 0); return d; };

export async function ensurePermission() {
  const ln = LN(); if (!ln) return false;
  let p = await ln.checkPermissions();
  if (p.display !== 'granted') p = await ln.requestPermissions();
  return p.display === 'granted';
}

/** ctx: { cfg, today, addDays, dayFor, weights, mobility, sDone, activitiesOn(date)->km, mobName, sessionLine(d) } */
export async function reschedule(ctx) {
  const ln = LN(); if (!ln) return;
  try {
    const pending = await ln.getPending();
    const ours = (pending.notifications || []).filter((n) => n.id >= BASE && n.id < BASE * 2 && n.id % 10 !== 9);
    if (ours.length) await ln.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    const cfg = ctx.cfg || {};
    if (!cfg.on) return;
    const now = Date.now(); const list = [];
    for (let k = 0; k < 7; k++) {
      const date = ctx.addDays(ctx.today, k); const d = ctx.dayFor(date);
      const push = (type, title, body) => { const at = atFor(date, cfg[type].t); if (at.getTime() > now + 30000) list.push({ id: idFor(date, type), title, body, schedule: { at, allowWhileIdle: true } }); };
      if (cfg.session?.on && d && !d.paused && (d.km || d.strength) && !(ctx.sDone[date] || (d.km && ctx.kmOn(date) >= d.km * 0.6))) {
        const what = d.km ? `${d.title.replace(/: \d+(\.\d)? km$/, '')}${d.km ? ` · ${d.km} km` : ''}` : d.strength.title;
        push('session', `Today: ${what}`, ctx.sessionLine(d));
      }
      if (cfg.weigh?.on && ctx.weights[date] == null) push('weigh', 'Morning weigh-in', 'Before coffee, after the loo. Three seconds, then log it.');
      if (cfg.mob?.on && !ctx.mobility[date] && !d?.paused) push('mob', `${ctx.mobName} not done yet`, 'Even 10 minutes counts. Keeps the ring and your hips happy.');
      // Fuel alerts: { am: true } fire at 07:00 (carb-load days), others at the chosen evening time
      if ((cfg.fuel?.on ?? true) && ctx.fuelAlerts) ctx.fuelAlerts(date).forEach((a) => { const at = atFor(date, a.am ? '07:00' : (cfg.fuel?.t || '19:30')); if (at.getTime() > now + 30000) list.push({ id: idFor(date, a.am ? 'fuelAm' : 'fuel'), title: a.title, body: a.body, schedule: { at, allowWhileIdle: true } }); });
      if (cfg.checkin?.on && new Date(date + 'T00:00:00').getDay() === 0) push('checkin', 'Weekly check-in', 'Two minutes: how did the week go? It\'s at the top of the Progress tab.');
    }
    if (list.length) await ln.schedule({ notifications: list });
  } catch (e) { console.warn('notify', e); }
}

export async function sendTest() {
  const ln = LN(); if (!ln) return false;
  if (!(await ensurePermission())) return false;
  await ln.schedule({ notifications: [{ id: BASE + 9, title: 'Reminders are on', body: 'This is what they\'ll look like.', schedule: { at: new Date(Date.now() + 4000), allowWhileIdle: true } }] });
  return true;
}
