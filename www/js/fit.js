// Reads the activity file Garmin stores for a run (a FIT file, usually inside a ZIP). Since late Dec 2026 this is
// the only per-second source Garmin still serves to the app: the details, splits and TCX/GPX routes return 404.

// ---------- ZIP: return the first file inside, inflated ----------
export async function unzipFirst(buf) {
  const u8 = new Uint8Array(buf); const dv = new DataView(buf);
  if (u8.length < 30 || dv.getUint32(0, true) !== 0x04034b50) return buf; // not a ZIP: assume a bare FIT file
  // End-of-central-directory record gives the first entry's real sizes (local headers may defer them)
  let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  let method, csize, lho;
  if (eocd >= 0) { const cd = dv.getUint32(eocd + 16, true); method = dv.getUint16(cd + 10, true); csize = dv.getUint32(cd + 20, true); lho = dv.getUint32(cd + 42, true); }
  else { method = dv.getUint16(8, true); csize = dv.getUint32(18, true); lho = 0; }
  const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
  const data = u8.subarray(start, start + csize);
  if (method === 0) return data.slice().buffer;
  if (method !== 8) throw new Error(`ZIP compression ${method} not supported`);
  const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(ds).arrayBuffer();
}

// ---------- FIT ----------
const FIT_EPOCH = 631065600; // 1989-12-31T00:00:00Z in Unix seconds
const BASE = { 0x00: 1, 0x01: 1, 0x02: 1, 0x83: 2, 0x84: 2, 0x85: 4, 0x86: 4, 0x07: 1, 0x88: 4, 0x89: 8, 0x0a: 1, 0x8b: 2, 0x8c: 4, 0x0d: 1, 0x8e: 8, 0x8f: 8, 0x90: 8 };
const INTENSITY = ['ACTIVE', 'REST', 'WARMUP', 'COOLDOWN', 'RECOVERY', 'INTERVAL', 'OTHER'];

// Returns { records: [{ t, d, hr, alt, cad }], laps: [{ m, sec, hr, hrMax, type }] } with t in Unix seconds
export function parseFit(buf) {
  const dv = new DataView(buf); const n = buf.byteLength;
  const hsz = dv.getUint8(0); if (n < 12 || String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11)) !== '.FIT') throw new Error('Not a FIT file');
  const end = Math.min(n, hsz + dv.getUint32(4, true));
  const defs = {}; const records = []; const laps = []; let p = hsz, lastTs = 0;
  const read = (off, size, base, le) => {
    switch (size) {
      case 1: { const v = dv.getUint8(off); return base === 0x01 ? (v > 127 ? v - 256 : v) : v; }
      case 2: return base === 0x83 ? dv.getInt16(off, le) : dv.getUint16(off, le);
      case 4: return base === 0x85 ? dv.getInt32(off, le) : base === 0x88 ? dv.getFloat32(off, le) : dv.getUint32(off, le);
      default: return null;
    }
  };
  const invalid = (v, size) => v == null || (size === 1 && v === 0xff) || (size === 2 && v === 0xffff) || (size === 4 && v === 0xffffffff);
  while (p < end) {
    const h = dv.getUint8(p++);
    if (h & 0x80) { // compressed timestamp header: a data message with a 5-bit time offset
      const local = (h >> 5) & 3; const off = h & 0x1f; let ts = (lastTs & ~0x1f) + off; if (off < (lastTs & 0x1f)) ts += 0x20; lastTs = ts;
      p = dataMsg(defs[local], p, ts); continue;
    }
    const local = h & 0x0f;
    if (h & 0x40) { // definition message
      const dev = h & 0x20; const le = dv.getUint8(p + 1) === 0; const gnum = dv.getUint16(p + 2, le); const nf = dv.getUint8(p + 4); p += 5;
      const fields = []; for (let i = 0; i < nf; i++) { fields.push({ num: dv.getUint8(p), size: dv.getUint8(p + 1), base: dv.getUint8(p + 2) }); p += 3; }
      let devSize = 0; if (dev) { const nd = dv.getUint8(p++); for (let i = 0; i < nd; i++) { devSize += dv.getUint8(p + 1); p += 3; } }
      defs[local] = { gnum, le, fields, devSize };
    } else p = dataMsg(defs[local], p, null);
  }
  return { records, laps };

  function dataMsg(def, at, tsOverride) {
    if (!def) throw new Error('FIT data before its definition');
    const v = {}; let q = at;
    for (const f of def.fields) {
      if (f.size === BASE[f.base] || [1, 2, 4].includes(f.size)) { const x = read(q, f.size, f.base, def.le); if (!invalid(x, f.size)) v[f.num] = x; }
      q += f.size;
    }
    q += def.devSize;
    if (v[253] != null) lastTs = v[253];
    const ts = tsOverride ?? v[253];
    if (def.gnum === 20 && ts != null) { // record
      const alt = v[78] != null ? v[78] / 5 - 500 : v[2] != null ? v[2] / 5 - 500 : null;
      records.push({ t: ts + FIT_EPOCH, d: v[5] != null ? v[5] / 100 : null, hr: v[3] ?? null, alt, cad: v[4] != null ? v[4] * 2 + (v[53] != null ? v[53] / 64 : 0) : null });
    } else if (def.gnum === 19) { // lap
      laps.push({ m: v[9] != null ? Math.round(v[9] / 100) : 0, sec: v[8] != null ? Math.round(v[8] / 1000) : v[7] != null ? Math.round(v[7] / 1000) : 0, hr: v[15] ?? null, hrMax: v[16] ?? null, type: v[23] != null ? INTENSITY[v[23]] || null : null,
        start: v[2] != null ? v[2] + FIT_EPOCH : null, elapsed: v[7] != null ? Math.round(v[7] / 1000) : v[8] != null ? Math.round(v[8] / 1000) : 0 });
    }
    return q;
  }
}

// FIT records → the same shape as Garmin's details response, so splits, halves, reps and heart-rate time are shared
export function fitToDetails(fit) {
  const rs = fit.records.filter((r) => r.d != null); if (rs.length < 30) return null;
  const t0 = rs[0].t;
  return {
    metricDescriptors: [{ key: 'sumDuration', metricsIndex: 0 }, { key: 'sumDistance', metricsIndex: 1 }, { key: 'directHeartRate', metricsIndex: 2 }, { key: 'directElevation', metricsIndex: 3 }, { key: 'directRunCadence', metricsIndex: 4 }],
    activityDetailMetrics: rs.map((r) => ({ metrics: [r.t - t0, r.d, r.hr, r.alt, r.cad] })),
  };
}
