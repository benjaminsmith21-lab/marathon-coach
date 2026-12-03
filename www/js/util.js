// Small date / format helpers. All dates are local "YYYY-MM-DD" strings.
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function ymd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s, n) {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
export function today() { return ymd(new Date()); }
export function mondayOf(s) {
  const d = parseYmd(s);
  const dow = (d.getDay() + 6) % 7; // Mon=0
  d.setDate(d.getDate() - dow);
  return ymd(d);
}
export function dayIndex(s) { return (parseYmd(s).getDay() + 6) % 7; }
export function daysBetween(a, b) {
  return Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
}
export function fmtDate(s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return parseYmd(s).toLocaleDateString('en-AU', opts);
}
export function fmtPace(secPerKm) {
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function fmtDuration(sec) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
export function parseHms(str) {
  if (str == null) return null;
  if (typeof str === 'number') return str;
  const parts = String(str).trim().split(':').map(Number);
  if (parts.some(isNaN)) return null;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}
export const round1 = (n) => Math.round(n * 10) / 10;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const store = {
  get(k, fallback = null) {
    try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('store', e); } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

// Haptics: our own plugin (app shell 6+) classes vibrations as media, so they work with the phone's
// touch feedback switched off. Falls back to the stock plugin, then the browser.
const HY = () => window.Capacitor?.Plugins?.HyHaptics;
const HP = () => window.Capacitor?.Plugins?.Haptics;
const AMP = { LIGHT: [12, 110], MEDIUM: [20, 180], HEAVY: [35, 255] };
export function tap(style = 'LIGHT') {
  try { const [ms, amp] = AMP[style] || AMP.LIGHT; const y = HY(); if (y) return y.vibrate({ duration: ms, amplitude: amp }).catch(() => {});
    const h = HP(); if (h) h.impact({ style }); else navigator.vibrate?.(ms); } catch {}
}
export function buzz(pattern) {
  try {
    const ps = Array.isArray(pattern) ? pattern : [pattern]; const y = HY(), h = HP();
    if (!y && !h) return navigator.vibrate?.(pattern);
    let t = 0; ps.forEach((ms, i) => { if (i % 2 === 0) setTimeout(() => (y ? y.vibrate({ duration: ms, amplitude: 255 }).catch(() => {}) : h.vibrate({ duration: ms })), t); t += ms; });
  } catch {}
}
export const hapticsReady = () => !!(HY() || HP());
export const hapticsOwn = () => !!HY();
// Keep the screen on during timed work (Screen Wake Lock API, supported by the Android WebView)
let wl = null, wantWake = false;
export async function keepAwake(on) {
  wantWake = on;
  try { if (on && !wl && navigator.wakeLock) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } else if (!on && wl) { await wl.release(); wl = null; } } catch {}
}
document.addEventListener('visibilitychange', () => { if (wantWake && document.visibilityState === 'visible') keepAwake(true); });
