// Share a run debrief as an image (1080×1350, the 4:5 size Messenger and Instagram show uncropped).
// Drawn straight onto a canvas in the app's style, then handed to the phone's share sheet.

const W = 1080, H = 1350, PAD = 72;
const C = { bg: '#0b0e13', panel: '#141922', line: '#232a36', text: '#eef2f6', soft: '#c3cad4', muted: '#7d8796', act: '#ff6b2c', good: '#2dd4bf', warn: '#fbbf24', hr: '#f87171' };
const D = (w, s) => `${w} ${s}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
const I = (w, s) => `${w} ${s}px Inter, system-ui, sans-serif`;

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  words.forEach((w) => { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur); return lines;
}
function textBlock(ctx, text, x, y, maxW, lh, maxLines = 99) {
  let lines = wrap(ctx, text, maxW);
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '…'); }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh)); return y + lines.length * lh;
}

export async function debriefImage({ verdict, title, date, km, time, pace, hr, splits = [], points = [], next = '', name = '' }) {
  try { await document.fonts.ready; await Promise.all([document.fonts.load(D(800, 40)), document.fonts.load(I(400, 20)), document.fonts.load(I(600, 20))]); } catch { /* system fonts */ }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  // Background with a soft orange glow top right
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W - 80, 60, 20, W - 80, 60, 700); g.addColorStop(0, 'rgba(255,107,44,.22)'); g.addColorStop(1, 'rgba(255,107,44,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';
  // Header
  ctx.fillStyle = C.act; ctx.font = D(800, 38); ctx.fillText('HARD YARDS', PAD, 112);
  ctx.fillStyle = C.muted; ctx.font = I(400, 30); ctx.textAlign = 'right'; ctx.fillText(date, W - PAD, 110); ctx.textAlign = 'left';
  ctx.fillStyle = C.soft; ctx.font = I(600, 34); ctx.fillText(title, PAD, 176);
  // Verdict
  ctx.fillStyle = C.text; ctx.font = D(800, 96);
  let y = textBlock(ctx, String(verdict).toUpperCase(), PAD, 286, W - PAD * 2, 92, 3) - 30;
  // Stats: big distance, then time · pace · HR in a row underneath
  ctx.font = D(800, 180); ctx.fillStyle = C.text; const kmTxt = String(km); ctx.fillText(kmTxt, PAD - 6, y + 140);
  const kw = ctx.measureText(kmTxt).width; ctx.font = D(700, 56); ctx.fillStyle = C.muted; ctx.fillText('km', PAD + kw + 8, y + 140);
  const stats = [['Time', time], ['Pace', pace], hr ? ['Avg heart rate', String(hr)] : null].filter(Boolean);
  const colW = (W - PAD * 2) / 3;
  stats.forEach(([k, v], i) => { const x = PAD + i * colW; ctx.fillStyle = C.text; ctx.font = D(700, 60); ctx.fillText(v, x, y + 232); ctx.fillStyle = C.muted; ctx.font = I(400, 26); ctx.fillText(k, x, y + 272); });
  y += 320;
  // Per-km chart: pace bars (taller = faster) with the heart-rate line over them
  const sp = splits.filter((s) => s.sec > 0 && s.d >= 0.3).slice(0, 45);
  if (sp.length >= 3) {
    const cx = PAD, cw = W - PAD * 2, ch = 150, top = y + 28;
    ctx.fillStyle = C.muted; ctx.font = I(600, 24); ctx.fillText('PER KM', cx, y + 10);
    const paces = sp.map((s) => s.sec / s.d); const pmin = Math.min(...paces), pmax = Math.max(...paces); const rng = Math.max(20, pmax - pmin);
    const bw = cw / sp.length;
    sp.forEach((s, i) => { const p = s.sec / s.d; const h = ch * (0.35 + 0.65 * (1 - (p - pmin) / rng)); ctx.fillStyle = 'rgba(255,255,255,.14)'; const x = cx + i * bw + bw * 0.12; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, top + ch - h, bw * 0.76, h, 6) : ctx.rect(x, top + ch - h, bw * 0.76, h); ctx.fill(); });
    const hrs = sp.map((s) => s.hr).filter(Boolean);
    if (hrs.length >= 3) {
      const hmin = Math.min(...hrs) - 3, hmax = Math.max(...hrs) + 3;
      ctx.strokeStyle = C.hr; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath(); let first = true;
      sp.forEach((s, i) => { if (!s.hr) return; const x = cx + i * bw + bw / 2, yy = top + ch - ch * ((s.hr - hmin) / (hmax - hmin)); first ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); first = false; }); ctx.stroke();
      ctx.fillStyle = C.hr; ctx.font = I(600, 24); ctx.textAlign = 'right'; ctx.fillText('HEART RATE', W - PAD, y + 10); ctx.textAlign = 'left';
    }
    y = top + ch + 40;
  }
  // Coach points
  ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke(); y += 54;
  const room = H - 120;
  for (const pt of points.slice(0, 3)) {
    if (y > room - 40) break;
    ctx.fillStyle = C.good; ctx.beginPath(); ctx.arc(PAD + 9, y - 11, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.soft; ctx.font = I(400, 33); y = textBlock(ctx, pt, PAD + 38, y, W - PAD * 2 - 38, 44, 2) + 22;
  }
  if (next && y < room - 40) { ctx.fillStyle = C.act; ctx.font = I(700, 26); ctx.fillText('NEXT RUN', PAD, y + 4); ctx.fillStyle = C.text; ctx.font = I(400, 33); textBlock(ctx, next, PAD, y + 50, W - PAD * 2, 44, 2); }
  // Footer
  ctx.fillStyle = C.muted; ctx.font = I(400, 26); ctx.fillText(name ? `${name}'s run · coached by Hard Yards` : 'Coached by Hard Yards', PAD, H - 64);
  return cv;
}

// Hand the image to the share sheet (app shell 7+), else save it as a download.
export async function shareCanvas(cv, fileName, title) {
  const b64 = cv.toDataURL('image/png').split(',')[1];
  const P = window.Capacitor?.Plugins || {};
  if (P.Filesystem && P.Share) {
    const r = await P.Filesystem.writeFile({ path: fileName, data: b64, directory: 'CACHE' });
    await P.Share.share({ title, files: [r.uri], dialogTitle: 'Share your run' });
    return 'shared';
  }
  const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  return 'downloaded';
}
