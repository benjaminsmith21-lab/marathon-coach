// App-styled pickers. Every native date, time and select control is swapped for a button that opens
// a bottom sheet in the app's own style. The original element stays (hidden) and keeps the value,
// so existing code that reads .value or listens for 'change' keeps working unchanged.
import { icon } from './icons.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayIso = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth(), d.getDate()); };
const escH = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function label(el) {
  if (el.tagName === 'SELECT') return el.options[el.selectedIndex]?.text || 'Choose';
  if (el.type === 'date') {
    if (!el.value) return el.dataset.ph || 'Choose a date';
    return new Date(el.value + 'T12:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  if (el.type === 'time') {
    if (!el.value) return 'Choose a time';
    const [h, m] = el.value.split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`;
  }
  return el.value;
}
function setValue(el, v) {
  el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el._pkBtn && (el._pkBtn.querySelector('span').textContent = label(el));
}

// ---------- Overlay (sits above sheets and setup) ----------
let layer;
function open(html, bind) {
  if (!layer) { layer = document.createElement('div'); layer.id = 'pkLayer'; layer.className = 'pk-layer hidden'; document.body.appendChild(layer); layer.addEventListener('click', (e) => { if (e.target === layer) close(); }); }
  layer.innerHTML = `<div class="pk-card"><div class="grab"></div>${html}</div>`;
  layer.classList.remove('hidden');
  const card = layer.querySelector('.pk-card'); bind(card);
  // Swipe down to dismiss, like every other sheet in the app
  let y0 = null, dy = 0;
  card.addEventListener('touchstart', (e) => { y0 = card.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  card.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); card.style.transform = dy ? `translateY(${dy}px)` : ''; }, { passive: true });
  card.addEventListener('touchend', () => { if (y0 == null) return; if (dy > 90) close(); card.style.transform = ''; y0 = null; });
}
function close() { layer?.classList.add('hidden'); }

// ---------- Calendar ----------
function dateSheet(el) {
  const min = el.min || '', max = el.max || '';
  const start = el.value || (max && max < todayIso() ? max : min && min > todayIso() ? min : todayIso());
  let y = +start.slice(0, 4), m = +start.slice(5, 7) - 1, sel = el.value, mode = 'days';
  const title = el.dataset.pkTitle || el.closest('div, label')?.previousElementSibling?.textContent || el.previousElementSibling?.textContent || 'Choose a date';
  const draw = () => open(`<div class="sh-h">${escH(title.replace(/\s*\(optional\)/i, ''))}</div>
    <div class="pk-cal-h"><button class="pk-nav" data-nav="-1" aria-label="Previous">${icon('chevron-left', 20)}</button>
      <button class="pk-title" data-mode>${mode === 'days' ? `${MONTHS[m]} ${y}` : mode === 'years' ? 'Pick a year' : `${y}`} ${icon('chevron-down', 14)}</button>
      <button class="pk-nav" data-nav="1" aria-label="Next">${icon('chevron-right', 20)}</button></div>
    ${mode === 'days' ? days() : mode === 'months' ? months() : years()}
    <div class="pk-btns">${el.required ? '' : '<button class="btn ghost" data-clear>Clear</button>'}<button class="btn" data-ok ${sel ? '' : 'disabled'}>${sel ? escH(new Date(sel + 'T12:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })) : 'Pick a day'}</button></div>`, (c) => {
    c.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => { const d = +b.dataset.nav;
      if (mode === 'days') { m += d; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } } else if (mode === 'months') y += d; else y += d * 20; draw(); }));
    c.querySelector('[data-mode]').addEventListener('click', () => { mode = mode === 'days' ? 'years' : 'days'; draw(); });
    c.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { sel = b.dataset.d; draw(); }));
    c.querySelectorAll('[data-y]').forEach((b) => b.addEventListener('click', () => { y = +b.dataset.y; mode = 'months'; draw(); }));
    c.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { m = +b.dataset.m; mode = 'days'; draw(); }));
    c.querySelector('[data-ok]')?.addEventListener('click', () => { if (sel) { setValue(el, sel); close(); } });
    c.querySelector('[data-clear]')?.addEventListener('click', () => { setValue(el, ''); close(); });
  });
  const ok = (d) => (!min || d >= min) && (!max || d <= max);
  function days() {
    const first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), t = todayIso();
    let cells = '<div class="pk-dow">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span>${d}</span>`).join('') + '</div><div class="pk-grid">';
    for (let i = 0; i < first; i++) cells += '<span></span>';
    for (let d = 1; d <= n; d++) { const v = iso(y, m, d); cells += `<button class="pk-day ${v === sel ? 'on' : ''} ${v === t ? 'today' : ''}" data-d="${v}" ${ok(v) ? '' : 'disabled'}>${d}</button>`; }
    return cells + '</div>';
  }
  function months() { return `<div class="pk-grid3">${MONTHS.map((n, i) => `<button class="pb ${i === m ? 'on' : ''}" data-m="${i}">${n.slice(0, 3)}</button>`).join('')}</div>`; }
  function years() { const base = Math.floor(y / 20) * 20; return `<div class="pk-grid4">${Array.from({ length: 20 }, (_, i) => base + i).map((v) => `<button class="pb ${v === y ? 'on' : ''}" data-y="${v}">${v}</button>`).join('')}</div>`; }
  draw();
}

// ---------- Time ----------
function timeSheet(el) {
  let [h, mi] = (el.value || '07:00').split(':').map(Number); mi = Math.round(mi / 5) * 5 % 60;
  const draw = () => open(`<div class="sh-h">Start time</div>
    <div class="pk-time-v">${((h + 11) % 12) + 1}:${pad(mi)} <span>${h < 12 ? 'am' : 'pm'}</span></div>
    <div class="pk-k">Hour</div><div class="pk-grid6">${Array.from({ length: 24 }, (_, i) => i).filter((i) => i >= 4 && i <= 21).map((i) => `<button class="pb ${i === h ? 'on' : ''}" data-h="${i}">${((i + 11) % 12) + 1}${i < 12 ? 'a' : 'p'}</button>`).join('')}</div>
    <div class="pk-k">Minutes</div><div class="pk-grid6">${Array.from({ length: 12 }, (_, i) => i * 5).map((v) => `<button class="pb ${v === mi ? 'on' : ''}" data-mi="${v}">:${pad(v)}</button>`).join('')}</div>
    <div class="pk-btns"><button class="btn" data-ok>Set ${((h + 11) % 12) + 1}:${pad(mi)} ${h < 12 ? 'am' : 'pm'}</button></div>`, (c) => {
    c.querySelectorAll('[data-h]').forEach((b) => b.addEventListener('click', () => { h = +b.dataset.h; draw(); }));
    c.querySelectorAll('[data-mi]').forEach((b) => b.addEventListener('click', () => { mi = +b.dataset.mi; draw(); }));
    c.querySelector('[data-ok]').addEventListener('click', () => { setValue(el, `${pad(h)}:${pad(mi)}`); close(); });
  });
  draw();
}

// ---------- Select ----------
function selectSheet(el) {
  const title = el.dataset.pkTitle || el.closest('div')?.querySelector('label')?.textContent || el.previousElementSibling?.textContent || 'Choose';
  open(`<div class="sh-h">${escH(title)}</div><div class="pk-list">${[...el.options].map((o, i) => `<button class="pk-opt ${i === el.selectedIndex ? 'on' : ''}" data-i="${i}" ${o.disabled ? 'disabled' : ''}><span>${escH(o.text)}</span>${i === el.selectedIndex ? icon('check', 18) : ''}</button>`).join('')}</div>`, (c) => {
    c.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { el.selectedIndex = +b.dataset.i; setValue(el, el.value); close(); }));
  });
}

// ---------- Swap native controls as they appear ----------
function enhance(el) {
  if (el._pkBtn || el.dataset.native != null) return;
  const kind = el.tagName === 'SELECT' ? 'select' : el.type;
  const b = document.createElement('button'); b.type = 'button'; b.className = `pk-field pk-${kind}`;
  b.innerHTML = `<span></span>${icon(kind === 'date' ? 'calendar' : kind === 'time' ? 'clock' : 'chevron-down', 16)}`;
  if (el.getAttribute('style')) b.setAttribute('style', el.getAttribute('style'));
  el._pkBtn = b; b.querySelector('span').textContent = label(el);
  el.classList.add('pk-hidden'); el.after(b);
  el.addEventListener('change', () => { b.querySelector('span').textContent = label(el); });
  b.addEventListener('click', () => (kind === 'date' ? dateSheet : kind === 'time' ? timeSheet : selectSheet)(el));
}
const SEL = 'input[type="date"], input[type="time"], select';
export function startPickers() {
  document.querySelectorAll(SEL).forEach(enhance);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; if (n.matches?.(SEL)) enhance(n); n.querySelectorAll?.(SEL).forEach(enhance); })))
    .observe(document.body, { childList: true, subtree: true });
}
