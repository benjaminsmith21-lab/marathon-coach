// Unfiltered coach voice. Hidden and off by default. The lines themselves are encrypted with the owner's PIN,
// so the public code carries nothing readable; unlocking decrypts them onto this phone only.
import { isLegFree } from './strength.js';
import { store } from './util.js';

const PACK = {"salt":"arXmXoHgPkQFQ2YfQJNd5w==","iv":"DVNhGBwfhC87MLA0","data":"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"};

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function unlockPack(pin) {
  try {
    const { subtle } = crypto;
    const base = await subtle.importKey('raw', new TextEncoder().encode(String(pin).trim()), 'PBKDF2', false, ['deriveKey']);
    const key = await subtle.deriveKey({ name: 'PBKDF2', salt: b64(PACK.salt), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: b64(PACK.iv) }, key, b64(PACK.data));
    store.set('ufPack', JSON.parse(new TextDecoder().decode(plain)));
    return true;
  } catch { return false; }
}
export const hasPack = () => !!store.get('ufPack');
const pack = () => store.get('ufPack');

function pick(seed, arr) {
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  return arr[Math.abs(h) % arr.length];
}
const fill = (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

export function pliLine(t) { const p = pack(); return p ? pick(t + 'pliline', p.pli) : ''; }

// Real misses get called out first.
function callout(c, P) {
  const y = c.addDays(c.t, -1);
  const yd = c.dayFor(y);
  const off = (id) => c.offences.find((o) => o.id === id);
  const C = P.callouts; const pk = (k, key, v = {}) => { const l = pick(c.t + k, C[key]); return [fill(l[0], v), fill(l[1], v)]; };
  const str = off('str');
  if (str && str.n >= 2) return pk('str', 'str', { n: str.n });
  if (yd?.strength && !c.sDone[y]) return pk('sy', 'sy');
  // Drinks are logged the next morning: today's entry is last night
  if (c.drinks[c.t] >= 2) return pk('dr', 'dr');
  if (c.drinks[c.t] === 1) return pk('dr1', 'dr1');
  if (c.hour >= 10 && c.weights[c.t] == null) return pk('wt', 'wt');
  const pli = off('pli');
  if (pli) return pk('pli', 'pli', { n: pli.n, of: pli.of, mob: c.mobName || 'Mobility' });
  return null;
}

export function unfilteredLine(d, c) {
  const P = pack(); if (!P) return null;
  const hit = callout(c, P);
  if (hit) return { text: hit[0], sub: hit[1], callout: true };
  const s = c.t;
  if (c.daysToRace > 0 && (c.daysToRace <= 21 || pick(s + 'cd', [0, 0, 0, 0, 1]))) { const l = pick(s + 'cdl', P.countdown); return { text: fill(l[0], { n: c.daysToRace }), sub: fill(l[1], { n: c.daysToRace }) }; }
  let pool = P.easy;
  if (d.kind === 'strength') pool = isLegFree(d.strength?.type) ? P.upper : P.legs;
  else if (d.kind === 'rest') pool = P.rest;
  else if (/hill repeats|\bhills\b/i.test(d.title)) pool = P.hills;
  else if (d.kind === 'long') pool = P.long;
  else if (['quality', 'mp'].includes(d.kind)) pool = P.quality;
  const l = pick(s + 'p', pool); return { text: l[0], sub: l[1] };
}
