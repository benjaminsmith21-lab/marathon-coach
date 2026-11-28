// Backup and restore: everything the app stores, in one JSON file you keep somewhere safe.
import { BUILD } from './version.js';

const SECRET = ['garminKey', 'garminToken', 'intervalsKey', 'strava', 'stravaToken'];
const SKIP = ['garminDebug'];
const P = () => window.Capacitor?.Plugins || {};

export function collect(includeKeys = false) {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (SKIP.includes(k) || (!includeKeys && SECRET.includes(k))) continue;
    data[k] = localStorage.getItem(k);
  }
  return { app: 'marathon-coach', v: 1, at: new Date().toISOString(), build: BUILD, keys: includeKeys, data };
}

export async function exportBackup(includeKeys = false) {
  const json = JSON.stringify(collect(includeKeys));
  const name = `marathon-coach-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const { Filesystem, Share } = P();
  if (Filesystem && Share) {
    const w = await Filesystem.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' });
    await Share.share({ title: 'Marathon Coach backup', text: 'Marathon Coach backup', url: w.uri, dialogTitle: 'Save your backup' });
    return 'shared';
  }
  // Browser fallback
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  return 'downloaded';
}

export function readBackupFile(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const b = JSON.parse(r.result);
        if (b.app !== 'marathon-coach' || !b.data) throw new Error('That file isn\'t a Marathon Coach backup.');
        res(b);
      } catch (e) { rej(e.message ? e : new Error('Couldn\'t read that file.')); }
    };
    r.onerror = () => rej(new Error('Couldn\'t read that file.'));
    r.readAsText(file);
  });
}

export function summarise(b) {
  const get = (k) => { try { return JSON.parse(b.data[k]); } catch { return null; } };
  const s = get('settings') || {}; const acts = get('activities') || []; const plan = get('plan');
  return { at: b.at, race: s.raceName || (s.raceDate ? 'Race ' + s.raceDate : 'No race'), runs: acts.length, weeks: plan?.weeks?.length || 0, keys: !!b.keys };
}

// Replace app data with the backup. Connection keys on this phone are kept unless the backup has its own.
export function restore(b) {
  const keep = {}; SECRET.forEach((k) => { const v = localStorage.getItem(k); if (v != null) keep[k] = v; });
  localStorage.clear();
  Object.entries(b.data).forEach(([k, v]) => localStorage.setItem(k, v));
  Object.entries(keep).forEach(([k, v]) => { if (b.data[k] == null) localStorage.setItem(k, v); });
  localStorage.setItem('lastBackup', JSON.stringify(b.at));
}
