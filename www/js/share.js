// Share a run debrief as an image. Three looks to pick from, previewed first; no branding on any of them.
//  - Full: the whole coach summary (verdict, stats, chart, next run, every insight), as tall as it needs
//  - Card: 4:5 (Messenger and Instagram show it uncropped): verdict, stats, chart, top points
//  - Stats: square: distance, time, pace, heart rate and the chart

const W = 1080, PAD = 72;
const C = { bg: '#0b0e13', panel: '#141922', line: '#232a36', text: '#eef2f6', soft: '#c3cad4', muted: '#7d8796', act: '#ff6b2c', good: '#2dd4bf', warn: '#fbbf24', info: '#60a5fa', hr: '#f87171' };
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
async function fonts() { try { await document.fonts.ready; await Promise.all([document.fonts.load(D(800, 40)), document.fonts.load(D(700, 40)), document.fonts.load(I(400, 20)), document.fonts.load(I(600, 20)), document.fonts.load(I(700, 20))]); } catch { /* system fonts */ } }
function canvas(h) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = h; const ctx = cv.getContext('2d'); ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, h);
  const g = ctx.createRadialGradient(W - 80, 60, 20, W - 80, 60, 700); g.addColorStop(0, 'rgba(255,107,44,.20)'); g.addColorStop(1, 'rgba(255,107,44,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.min(h, 900));
  return [cv, ctx];
}
function crop(cv, h) { const out = document.createElement('canvas'); out.width = W; out.height = h; out.getContext('2d').drawImage(cv, 0, 0); return out; }
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.fill(); };

function header(ctx, d, y) {
  ctx.fillStyle = C.soft; ctx.font = I(600, 34); ctx.fillText(d.title, PAD, y);
  ctx.fillStyle = C.muted; ctx.font = I(400, 30); ctx.textAlign = 'right'; ctx.fillText(d.date, W - PAD, y); ctx.textAlign = 'left';
  return y;
}
function verdict(ctx, d, y, size = 96, lines = 3) { ctx.fillStyle = C.text; ctx.font = D(800, size); return textBlock(ctx, String(d.verdict).toUpperCase(), PAD, y, W - PAD * 2, size * 0.96, lines); }
function stats(ctx, d, y, big = 180) {
  // Hill sessions are set by time, so time is the big number and the reps replace pace
  const bigTxt = d.hill ? String(d.mins) : String(d.km); const unit = d.hill ? 'min' : 'km';
  ctx.font = D(800, big); ctx.fillStyle = C.text; const base = y + big * 0.78; ctx.fillText(bigTxt, PAD - 6, base);
  const kw = ctx.measureText(bigTxt).width; ctx.font = D(700, Math.round(big * 0.31)); ctx.fillStyle = C.muted; ctx.fillText(unit, PAD + kw + 8, base);
  const st = (d.hill ? [(d.reps || []).length >= 3 ? ['Hill reps', String(d.reps.length)] : null, ['Distance', `${d.km} km`], d.hr ? ['Avg heart rate', String(d.hr)] : null]
    : [['Time', d.time], [d.paceLabel || 'Pace', d.pace], d.hr ? ['Avg heart rate', String(d.hr)] : null]).filter(Boolean); const colW = (W - PAD * 2) / 3; const sy = base + 92;
  st.forEach(([k, v], i) => { const x = PAD + i * colW; ctx.fillStyle = C.text; ctx.font = D(700, 60); ctx.fillText(v, x, sy); ctx.fillStyle = C.muted; ctx.font = I(400, 26); ctx.fillText(k, x, sy + 40); });
  return sy + 40;
}
function chart(ctx, d, y, ch = 150) {
  if (d.bars) {
    // One bar per effort: taller = quicker, optional target band, heart-rate line
    const B = d.bars; const rp = (B.items || []).slice(0, 30); if (rp.length < 2) return y;
    const cx = PAD, cw = W - PAD * 2, top = y + 28; const bw = cw / rp.length;
    ctx.fillStyle = C.muted; ctx.font = I(600, 24); ctx.fillText(String(B.title).toUpperCase(), cx, y + 10);
    const vs = rp.map((r) => r.v); let lo = Math.min(...vs), hi = Math.max(...vs); if (B.band) { lo = Math.min(lo, B.band[0]); hi = Math.max(hi, B.band[1]); }
    const span = Math.max(hi * 0.08, hi - lo); const yOf = (v) => top + ch - ch * (0.3 + 0.7 * ((v - lo) / span));
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    rp.forEach((r, i) => { const yy = yOf(r.v); rr(ctx, cx + i * bw + bw * 0.14, yy, bw * 0.72, top + ch - yy, 6); });
    if (B.band) { ctx.fillStyle = 'rgba(52,211,153,.28)'; ctx.fillRect(cx, yOf(B.band[1]), cw, Math.max(3, yOf(B.band[0]) - yOf(B.band[1]))); }
    const hrs = rp.map((r) => r.hr).filter(Boolean);
    if (hrs.length >= 2) {
      const hmin = Math.min(...hrs) - 3, hmax = Math.max(...hrs) + 3; ctx.strokeStyle = C.hr; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath(); let first = true;
      rp.forEach((r, i) => { if (!r.hr) return; const x = cx + i * bw + bw / 2, yy = top + ch - ch * ((r.hr - hmin) / (hmax - hmin)); if (first) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); first = false; }); ctx.stroke();
      ctx.fillStyle = C.hr; ctx.font = I(600, 24); ctx.textAlign = 'right'; ctx.fillText(String(B.hrLabel).toUpperCase(), W - PAD, y + 10); ctx.textAlign = 'left';
    }
    return top + ch;
  }
  if (d.hill) return y;
  const sp = (d.splits || []).filter((s) => s.sec > 0 && s.d >= 0.3).slice(0, 45); if (sp.length < 3) return y;
  const cx = PAD, cw = W - PAD * 2, top = y + 28;
  ctx.fillStyle = C.muted; ctx.font = I(600, 24); ctx.fillText('PACE PER KM', cx, y + 10);
  const paces = sp.map((s) => s.sec / s.d); const pmin = Math.min(...paces), pmax = Math.max(...paces); const rng = Math.max(20, pmax - pmin); const bw = cw / sp.length;
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  sp.forEach((s, i) => { const p = s.sec / s.d; const h = ch * (0.35 + 0.65 * (1 - (p - pmin) / rng)); rr(ctx, cx + i * bw + bw * 0.12, top + ch - h, bw * 0.76, h, 6); });
  const hrs = sp.map((s) => s.hr).filter(Boolean);
  if (hrs.length >= 3) {
    const hmin = Math.min(...hrs) - 3, hmax = Math.max(...hrs) + 3; ctx.strokeStyle = C.hr; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath(); let first = true;
    sp.forEach((s, i) => { if (!s.hr) return; const x = cx + i * bw + bw / 2, yy = top + ch - ch * ((s.hr - hmin) / (hmax - hmin)); if (first) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); first = false; }); ctx.stroke();
    ctx.fillStyle = C.hr; ctx.font = I(600, 24); ctx.textAlign = 'right'; ctx.fillText('HEART RATE', W - PAD, y + 10); ctx.textAlign = 'left';
  }
  return top + ch;
}
function rule(ctx, y) { ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke(); }
function dot(ctx, x, y, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); }

// ---------- The three looks ----------
async function full(d) {
  await fonts(); const [cv, ctx] = canvas(4200);
  let y = header(ctx, d, 110); y = verdict(ctx, d, y + 110) - 30; y = stats(ctx, d, y) + 40; y = chart(ctx, d, y) + 50;
  if (d.next) {
    ctx.font = I(400, 33); const lines = wrap(ctx, d.next, W - PAD * 2 - 56); const h = 84 + lines.length * 44; const top = y;
    ctx.fillStyle = 'rgba(255,107,44,.10)'; rr(ctx, PAD, top, W - PAD * 2, h, 22);
    ctx.fillStyle = C.act; ctx.font = I(700, 24); ctx.fillText(d.hill || d.work ? 'NEXT TIME' : 'NEXT RUN', PAD + 28, top + 46); ctx.fillStyle = C.text; ctx.font = I(400, 33); textBlock(ctx, d.next, PAD + 28, top + 92, W - PAD * 2 - 56, 44); y = top + h + 60;
  }
  for (const g of d.groups || []) {
    const col = { good: C.good, warn: C.warn, info: C.info }[g.tag] || C.soft;
    ctx.fillStyle = col; ctx.font = I(700, 26); ctx.fillText(g.title.toUpperCase(), PAD, y); y += 54;
    for (const it of g.list) {
      dot(ctx, PAD + 9, y - 11, col); ctx.fillStyle = C.text; ctx.font = I(700, 33); y = textBlock(ctx, it.h, PAD + 38, y, W - PAD * 2 - 38, 44) + 4;
      ctx.fillStyle = C.soft; ctx.font = I(400, 30); y = textBlock(ctx, it.long, PAD + 38, y + 6, W - PAD * 2 - 38, 41) + 30;
    }
    y += 16;
  }
  return crop(cv, Math.min(4200, y + 30));
}
async function card(d) {
  await fonts(); const H = 1350; const [cv, ctx] = canvas(H);
  let y = header(ctx, d, 110); y = verdict(ctx, d, y + 110) - 30; y = stats(ctx, d, y) + 40; y = chart(ctx, d, y) + 40;
  rule(ctx, y); y += 56;
  for (const pt of (d.points || []).slice(0, 3)) { if (y > H - 90) break; dot(ctx, PAD + 9, y - 11, C.good); ctx.fillStyle = C.soft; ctx.font = I(400, 33); y = textBlock(ctx, pt, PAD + 38, y, W - PAD * 2 - 38, 44, 2) + 22; }
  return cv;
}
async function square(d) {
  await fonts(); const [cv, ctx] = canvas(1080);
  let y = header(ctx, d, 110); ctx.fillStyle = C.text; ctx.font = D(800, 64); y = textBlock(ctx, String(d.verdict).toUpperCase(), PAD, y + 90, W - PAD * 2, 62, 2) - 20;
  y = stats(ctx, d, y + 20, 230) + 60; chart(ctx, d, y, Math.max(120, 1080 - y - 110));
  return cv;
}
export const LOOKS = [['full', 'Full debrief', full], ['card', 'Card', card], ['square', 'Stats', square]];

// ---------- Picker: previews of each look, tap one to share ----------
export async function sharePicker(d, fileBase) {
  const layer = document.createElement('div'); layer.className = 'pk-layer'; document.body.appendChild(layer);
  const close = () => layer.remove(); layer.addEventListener('click', (e) => { if (e.target === layer) close(); });
  layer.innerHTML = `<div class="pk-card"><div class="grab"></div><div class="sh-h">Share your run</div><div class="small muted">Pick a look. Tap it to share or save.</div><div class="sp-row">${LOOKS.map(([k, l]) => `<button class="sp-opt" data-look="${k}"><div class="sp-img"><span class="small muted">…</span></div><b>${l}</b></button>`).join('')}</div></div>`;
  const imgs = {};
  layer.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', async () => {
    const cv = imgs[b.dataset.look]; if (!cv) return; b.classList.add('on');
    try { const how = await shareCanvas(cv, `${fileBase}-${b.dataset.look}.png`, d.verdict); close(); if (how === 'downloaded') window.dispatchEvent(new CustomEvent('hy-toast', { detail: 'Image saved' })); }
    catch (e) { b.classList.remove('on'); if (!/cancel/i.test(e.message || '')) window.dispatchEvent(new CustomEvent('hy-toast', { detail: 'Couldn’t share: ' + (e.message || 'unknown') })); }
  }));
  for (const [k, , fn] of LOOKS) {
    try { const cv = await fn(d); imgs[k] = cv; const box = layer.querySelector(`[data-look="${k}"] .sp-img`); if (box) { box.innerHTML = ''; const im = new Image(); im.src = cv.toDataURL('image/jpeg', 0.7); box.appendChild(im); } }
    catch (e) { console.warn(e); }
  }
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
