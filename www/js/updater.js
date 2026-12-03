// Live updates: new app code downloads in the background and applies on next launch.
// No reinstall unless the native shell itself changes (rare).
import { BUILD } from './version.js';

const META = 'https://github.com/benjaminsmith21-lab/marathon-coach/releases/latest/download/meta.json';
const plugin = () => window.Capacitor?.Plugins?.CapacitorUpdater;

export async function appReady() {
  try { await plugin()?.notifyAppReady(); } catch (e) { console.warn('notifyAppReady', e); }
}

export async function nativeVersion() {
  try { const v = await plugin().getBuiltinVersion(); return parseInt(String(v.version).replace(/\D/g, ''), 10) || 0; } catch { return 0; }
}

// onStatus(kind, info): kind = 'none' | 'ready' | 'native'
export async function checkForUpdate(onStatus, manual = false, onDownloading = () => {}) {
  const up = plugin();
  if (!up) { if (manual) onStatus('error', { message: 'Live updates only work in the Android app.' }); return; }
  try {
    const res = await fetch(META + '?t=' + Date.now(), { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('update check ' + res.status);
    const meta = await res.json();
    const nat = await nativeVersion();
    if (meta.native > nat) return onStatus('native', meta);
    if (!(meta.build > BUILD)) return onStatus('none', meta);
    const version = `build-${meta.build}`;
    const list = await up.list().catch(() => ({ bundles: [] }));
    let bundle = (list.bundles || []).find((b) => b.version === version && b.status === 'success');
    if (!bundle) onDownloading();
    if (!bundle) bundle = await up.download({ url: meta.web, version, checksum: meta.checksum });
    await up.next({ id: bundle.id }); // applies next time the app restarts / goes to background
    onStatus('ready', { ...meta, apply: () => up.set({ id: bundle.id }) });
  } catch (e) { if (manual) onStatus('error', e); console.warn('update', e); }
}
