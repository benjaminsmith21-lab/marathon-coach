// The original activity file is the app's only per-second source from Garmin (late Dec 2026 on).
// Reads a zipped FIT hill session (made with fit-tool, Garmin's layout) and checks the whole chain.
import fs from 'fs';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { addEventListener() {}, visibilityState: 'visible' };
globalThis.window = globalThis;
const F = await import('../www/js/fit.js');
const D = await import('../www/js/data.js');
const b = fs.readFileSync(new URL('./fixtures/hill-session.zip', import.meta.url));
const fit = F.parseFit(await F.unzipFirst(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
const det = F.fitToDetails(fit); const sp = D.splitsFromDetails(det); const reps = D.repsFromDetails(det);
const fails = [];
if (fit.records.length !== 2160) fails.push(`records ${fit.records.length}, expected 2160`);
if (new Date(fit.records[0].t * 1000).toISOString() !== '2026-12-29T18:35:08.000Z') fails.push('first timestamp wrong');
if (fit.laps.map((l) => l.type).join() !== 'WARMUP,ACTIVE,COOLDOWN') fails.push(`laps ${fit.laps.map((l) => l.type)}`);
if (!sp || sp.length !== 5 || !sp[0].hr || !(sp[0].cad >= 150)) fails.push(`splits ${JSON.stringify(sp?.[0])}`);
if (!reps || reps.length < 12) fails.push(`reps ${reps?.length}`);
if (fails.length) { console.error('✗ FIT reader:\n' + fails.join('\n')); process.exit(1); }
console.log(`✓ FIT reader: ${fit.records.length} records, ${fit.laps.length} laps, ${sp.length} km splits, ${reps.length} reps`);
