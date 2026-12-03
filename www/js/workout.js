// Full-screen strength workout mode: one block (warm-up, or a superset pair) at a time,
// set checkboxes, auto rest timer, inline weight changes, summary at the end.
import { esc, tap, buzz, keepAwake } from './util.js';
import { icon } from './icons.js';
import { applyTime, stepTime } from './strength.js';

let ctx = null;
const fmtShort = (d) => { const [y, m, dd] = d.split('-').map(Number); return `${dd} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]}`; };   // { date, session, warmup, lib, state, save, setLoad, kb, onFinish, onClose }
let timer = null; // rest timer { end, total, iv }
let work = null;  // exercise timer { key, k, total, left, side, sides, running, iv, last }

// "2 min", "3×40 s/side", "15–20 s", "1×5/direction" -> seconds per set (and sides), or null
function timedSpec(sets) {
  const m = String(sets).match(/(\d+)(?:[–-](\d+))?\s*(s|min)\b/);
  if (!m) return null;
  const n = +(m[2] || m[1]);
  return { secs: m[3] === 'min' ? n * 60 : n, sides: /\/side/.test(sets) ? 2 : 1 };
}
let actx = null;
function beep(freq = 880, ms = 160) {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.25, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + ms / 1000);
    o.start(); o.stop(actx.currentTime + ms / 1000);
  } catch {}
}

const setCount = (sets) => { const m = String(sets).match(/^(\d+)\s*×/); return m ? Math.min(8, +m[1]) : 1; };

function blocks() {
  const b = [];
  if (ctx.warmup) b.push({ title: ctx.warmup.title.replace(' · ', ' · '), warm: true, items: ctx.warmup.ex.map((e, i) => ({ ...e, key: `w${i}`, n: 1 })) });
  const main = ctx.session.ex.map((e, i) => ({ ...e, key: `m${i}`, n: setCount(e.sets) }));
  const sizes = ctx.session.groups || [];
  for (let i = 0, g = 0; i < main.length; g++) { const n = sizes[g] || 2; b.push({ title: n > 1 && main[i + 1] ? `Superset ${b.length + (ctx.warmup ? 0 : 1)}` : 'Finisher', items: main.slice(i, i + n) }); i += n; }
  return b;
}

function stats() {
  const all = blocks().filter((x) => !x.warm).flatMap((x) => x.items);
  const total = all.reduce((a, e) => a + e.n, 0);
  const done = all.reduce((a, e) => a + (ctx.state.ticks[e.key] || []).filter(Boolean).length, 0);
  return { total, done };
}

function fmt(s) { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

function startRest(sec) {
  clearInterval(timer?.iv);
  timer = { end: Date.now() + sec * 1000, total: sec };
  const tick = () => {
    const left = (timer.end - Date.now()) / 1000;
    const el = document.getElementById('woRest');
    if (el) {
      el.classList.remove('hidden');
      el.querySelector('b').textContent = fmt(left);
      el.querySelector('i').style.width = `${Math.max(0, (left / timer.total) * 100)}%`;
    }
    if (left <= 0) {
      clearInterval(timer.iv); timer = null;
      buzz([200, 100, 200]);
      if (el) { el.querySelector('b').textContent = 'Go'; setTimeout(() => el.classList.add('hidden'), 1500); }
    }
  };
  timer.iv = setInterval(tick, 250); tick();
}

// Subtle rating once every set is ticked: feeds next session's weight, reps or time
function feelHtml(e, blk, ticks, setsTxt) {
  if (blk.warm || !ctx.setFeel || !Array.from({ length: e.n }, (_, k) => ticks[k]).every(Boolean)) return '';
  const loaded = e.load != null; const f = ctx.feel?.[e.id]; const v = f?.v;
  if (f?.done) return `<div class="wo-feel"><span class="wo-feel-note">${esc(ctx.feelText(f, v))}</span></div>`;
  const snap = { id: e.id, load: e.load, sets: setsTxt };
  const b = (val, lbl) => `<button class="${v === val ? 'on' : ''}" data-wo="feel" data-id="${e.id}" data-v="${val}" data-load="${esc(e.load ?? '')}" data-sets="${esc(setsTxt)}">${lbl}</button>`;
  return `<div class="wo-feel"><div class="wo-feel-row">${b(1, loaded ? 'Too light' : 'Too easy')}${b(0, 'Right')}${b(-1, loaded ? 'Too heavy' : 'Too hard')}</div>
    <span class="wo-feel-note">${v == null ? 'Target: 2–3 reps left at the end of each set.' : esc(ctx.feelText(snap, v))}</span></div>`;
}
function render() {
  const B = blocks();
  const st = ctx.state;
  st.block = Math.min(st.block || 0, B.length); // B.length = summary screen
  const root = document.getElementById('wo');
  const s = stats();
  const top = `<div class="wo-top"><button class="icon" data-wo="close" aria-label="Close">${icon('x', 20)}</button>
    <div class="wo-segs">${B.map((b, i) => { const n = b.items.reduce((a, e) => a + e.n, 0); const d = b.items.reduce((a, e) => a + (st.ticks[e.key] || []).slice(0, e.n).filter(Boolean).length, 0);
      const f = n ? d / n : 0; return `<button class="wo-seg ${i === st.block ? 'cur' : ''} ${b.warm ? 'warm' : ''}" data-wo="jump" data-b="${i}" aria-label="Block ${i + 1}"><i style="width:${Math.round(f * 100)}%"></i></button>`; }).join('')}</div>
    <span class="wo-togo">${(() => { const left = B.filter((b) => !b.warm && !b.items.every((e) => (st.ticks[e.key] || []).slice(0, e.n).filter(Boolean).length >= e.n)).length; return left === 0 ? 'All done' : left === 1 ? 'Last one' : `${left} to go`; })()}</span></div>
    <div id="woRest" class="wo-rest ${timer ? '' : 'hidden'}"><span>Rest</span><b>0:00</b><div class="wo-bar"><i></i></div><button class="pb" data-wo="skiprest">Skip</button></div>`;

  if (st.block >= B.length) {
    ctx.autosave?.(ctx.session, st.ticks); // logged the moment you get here, however you leave
    const pb = ctx.previewPBs ? ctx.previewPBs(ctx.session, st.ticks) : [];
    const items = B.filter((b) => !b.warm).flatMap((b) => b.items);
    const doneSets = (e) => (st.ticks[e.key] || []).slice(0, e.n).filter(Boolean).length;
    const short = s.done < s.total * 0.6;
    const ups = [...new Set(st.changes || [])];
    const nameOf = (id) => (items.find((e) => e.id === id)?.name || id).replace(/^Arm finisher: /, '').replace(/\s*\(.*?\)/g, '');
    const head = pb.length ? `New best: ${pb[0].name.replace(/^Arm finisher: /, '').replace(/\s*\(.*?\)/g, '').toLowerCase()}, ${pb[0].entry.load}.`
      : short ? 'Short session. It still counts.'
        : ups.length ? `Up a weight on ${nameOf(ups[0]).toLowerCase()}.` : `${(ctx.session.title || 'Session').split(':')[0]} done.`;
    // Next session: ratings first, then rep-wave hints for anything not rated
    const next = [];
    items.forEach((e) => {
      const f = ctx.feel?.[e.id]; const setsTxt = applyTime(e.sets, ctx.times?.[e.id]);
      if (f && f.v) next.push(`<li><b>${esc(nameOf(e.id))}</b><span>${esc(ctx.feelText({ id: e.id, load: e.load, sets: setsTxt }, f.v).replace(/^Next time: /, ''))}</span></li>`);
      else if (!f && e.wave === 2 && e.load != null && doneSets(e) >= e.n) next.push(`<li><b>${esc(nameOf(e.id))}</b><span>Top of the wave: go up a weight</span></li>`);
    });
    const seen = new Set(); const unrated = items.filter((e) => e.load != null && doneSets(e) > 0 && !ctx.feel?.[e.id] && !seen.has(e.id) && seen.add(e.id)); // weighted lifts only: that's where a rating changes something
    const rateRow = (e) => { const setsTxt = applyTime(e.sets, ctx.times?.[e.id]); const loaded = e.load != null;
      const b = (v, l) => `<button data-wo="feel" data-id="${e.id}" data-v="${v}" data-load="${esc(e.load ?? '')}" data-sets="${esc(setsTxt)}">${l}</button>`;
      return `<div class="wo-rate"><span>${esc(nameOf(e.id))}</span><div class="wo-feel-row">${b(1, loaded ? 'Light' : 'Easy')}${b(0, 'Right')}${b(-1, loaded ? 'Heavy' : 'Hard')}</div></div>`; };
    const prog = ctx.progress ? ctx.progress(items.filter((e) => !pb.some((p) => p.id === e.id))) : ''; // never repeat the new best
    root.innerHTML = `${top}<div class="wo-body wo-done">
      ${pb.length ? `<div class="wo-burst">${icon('trophy', 56)}</div>` : `<div class="wo-check">${icon('check', 34)}</div>`}
      <div class="wo-h">${esc(ctx.named ? ctx.named(head) : head)}</div>
      ${pb.length > 1 ? `<p class="muted">Plus ${pb.slice(1).map((p) => `${esc(p.name.replace(/\s*\(.*?\)/g, '').toLowerCase())} ${esc(p.entry.load)}`).join(', ')}.</p>` : ''}
      ${prog ? `<p class="wo-prog-line">${icon('trending-up', 15)} ${esc(prog)}</p>` : ''}
      <div class="wo-next"><div class="wo-next-k">Next session</div>${next.length ? `<ul>${next.join('')}</ul>` : '<p>Same weights next time. Aim for cleaner reps.</p>'}</div>
      ${unrated.length ? `<div class="wo-next wo-rest-rate"><div class="wo-next-k">Rate the rest <span>optional</span></div>${unrated.slice(0, 5).map(rateRow).join('')}</div>` : ''}
      ${ctx.refuel ? `<div class="wo-refuel">${icon('utensils', 18)}<div><b>Refuel</b><span>${esc(ctx.refuel)}</span></div></div>` : ''}
      <button class="btn" data-wo="finish">Done</button>
      <button class="wo-link" data-wo="back">Back to exercises</button></div>`;
    return;
  }

  const blk = B[st.block];
  const items = blk.items.map((e) => {
    const c = ctx.lib[e.id];
    const ticks = st.ticks[e.key] || [];
    const loadCtl = e.load != null ? `<div class="wo-load"><button class="icon" data-wo="ld" data-dir="-1" data-id="${e.id}" data-cur="${esc(e.load)}">${icon('minus', 18)}</button><b>${esc(e.kg)}</b><button class="icon" data-wo="ld" data-dir="1" data-id="${e.id}" data-cur="${esc(e.load)}">${icon('plus', 18)}</button></div>` : (e.kg && e.kg !== 'BW' ? `<div class="wo-load"><b>${esc(e.kg)}</b></div>` : '');
    const dots = Array.from({ length: e.n }, (_, k) => `<button class="wo-set ${ticks[k] ? 'on' : ''}" data-wo="tick" data-key="${e.key}" data-k="${k}">${blk.warm ? '✓' : k + 1}</button>`).join('');
    const setsTxt = applyTime(e.sets, ctx.times?.[e.id]);
    const spec = timedSpec(setsTxt);
    let tctl = '';
    if (spec) {
      const nextK = Array.from({ length: e.n }, (_, k) => k).find((k) => !ticks[k]);
      if (work && work.key === e.key) {
        tctl = `<div class="wo-timer ${work.pre > 0 ? 'pre' : ''}"><div class="wo-tbig">${work.pre > 0 ? Math.ceil(work.pre) : fmt(work.left)}</div><div class="wo-tlab">${work.pre > 0 ? (work.side > 1 ? 'Switch sides' : 'Get ready') : work.sides > 1 ? `Side ${work.side} of 2` : 'Go'}${e.n > 1 ? ` · set ${work.k + 1}` : ''}</div>
          <div class="wo-tbtns"><button class="pb" data-wo="wpause">${work.running ? 'Pause' : 'Resume'}</button><button class="pb" data-wo="wstop">Stop</button></div></div>`;
      } else if (nextK != null) {
        tctl = `<div class="wo-trow"><div class="wo-load wo-time"><button class="icon" data-wo="tm" data-dir="-1" data-id="${e.id}" data-cur="${spec.secs}" aria-label="Less time">${icon('minus', 18)}</button><b>${fmt(spec.secs)}</b><button class="icon" data-wo="tm" data-dir="1" data-id="${e.id}" data-cur="${spec.secs}" aria-label="More time">${icon('plus', 18)}</button></div><button class="btn ghost wo-tstart" data-wo="wstart" data-key="${e.key}" data-k="${nextK}" data-secs="${spec.secs}" data-sides="${spec.sides}">${icon('timer', 16)} Start${e.n > 1 ? ` set ${nextK + 1}` : ''}${spec.sides > 1 ? ' · each side' : ''}</button></div>`;
      }
    }
    const pics = c?.img ? `<div class="pics"><img src="img/${c.img}_0.jpg" alt=""><img src="img/${c.img}_1.jpg" alt=""></div>` : '';
    const cues = c ? `<details class="wo-cues"><summary>How to</summary>${pics}${c.setup ? `<p>${esc(c.setup)}</p>` : ''}<ul>${(c.cues || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul><a class="vid" data-ext="1" href="https://www.youtube.com/results?search_query=${encodeURIComponent(c.name + ' exercise form')}">▶ Watch a video</a></details>` : '';
    const note = ctx.notes?.[e.id];
    const editing = ctx.state.editNote === e.id;
    const noteHtml = editing
      ? `<div class="wo-noteedit"><textarea id="woNoteTa" placeholder="e.g. 10 kg for press until shoulder settles; seat height 3">${esc(note || '')}</textarea><div class="btns"><button class="btn ghost" data-wo="notecancel">Cancel</button><button class="btn" data-wo="notesave" data-id="${e.id}">Save note</button></div></div>`
      : note ? `<button class="wo-mynote" data-wo="noteedit" data-id="${e.id}">${icon('pencil', 13)} ${esc(note)}</button>` : '';
    return `<div class="wo-ex ${blk.warm ? 'warm' : ''}"><div class="wo-exh"><div><div class="wo-name">${esc(e.name)}${blk.warm || note || editing ? '' : ` <button class="wo-pencil" data-wo="noteedit" data-id="${e.id}" aria-label="Add note">${icon('pencil', 15)}</button>`}</div><div class="muted">${esc(setsTxt)}</div>${(() => { const l = !blk.warm && ctx.last ? ctx.last(e.id) : null; return l ? `<div class="wo-last">Last: ${esc(l.load && l.load !== 'BW' ? l.load + ' · ' : '')}${l.done}/${l.n} sets${l.secs ? ` · ${l.secs} s` : ''} · ${fmtShort(l.date)}</div>` : ''; })()}</div>${loadCtl}</div>${noteHtml}
      ${e.note ? `<div class="wo-note">${esc(e.note)}</div>` : ''}${e.waveHint ? `<div class="wo-wave">${icon('trending-up', 14)} ${esc(e.waveHint)}</div>` : ''}<div class="wo-sets">${dots}</div>${tctl}${feelHtml(e, blk, ticks, setsTxt)}${cues}</div>`;
  }).join('');
  root.innerHTML = `${top}<div class="wo-body" id="woBody">
    <div class="wo-kicker">${blk.warm ? 'Warm-up' : blk.items.every((x) => x.core) ? 'Core finisher · 5 min' : `Block ${st.block + (ctx.warmup ? 0 : 1)} of ${B.length - (ctx.warmup ? 1 : 0)}`}</div>
    <div class="wo-h">${esc(blk.warm ? ctx.warmup.title : blk.items.map((x) => x.name).join(' + '))}</div>
    ${!blk.warm && blk.items.every((x) => /\bring/i.test(x.name) || ['supported-hang', 'scap-pulls'].includes(x.id)) ? `<div class="wo-where">${icon('map-pin', 14)} Rings: all together, so you only set up once.</div>` : ''}
    ${blk.items.length > 2 && !blk.warm ? '<div class="muted small">Circuit: one set of each, then rest.</div>' : blk.items.length > 1 && !blk.warm ? '<div class="muted small">Alternate: one set of each, then rest.</div>' : ''}
    ${items}</div>
    <div class="wo-nav"><button class="btn ghost" data-wo="prev" ${st.block === 0 ? 'disabled' : ''}>Back</button><button class="btn" data-wo="next">${st.block === B.length - 1 ? 'Finish' : 'Next'}</button></div>`;
  if (timer) startRest((timer.end - Date.now()) / 1000);
}

// When every set in the block is ticked, move on automatically (rest timer keeps running)
let advT = null;
function maybeAdvance() {
  const st = ctx.state; const B = blocks(); const bi = st.block; const blk = B[bi];
  if (!blk) return;
  const done = blk.items.every((e) => { const t = st.ticks[e.key] || []; return Array.from({ length: e.n }, (_, k) => t[k]).every(Boolean); });
  if (!done) return;
  clearTimeout(advT);
  advT = setTimeout(() => {
    const B2 = blocks(); const b2 = B2[ctx.state.block];
    if (ctx.state.block !== bi || !b2.items.every((e) => { const t = ctx.state.ticks[e.key] || []; return Array.from({ length: e.n }, (_, k) => t[k]).every(Boolean); })) return;
    ctx.state.block = Math.min(B2.length, bi + 1); ctx.save(); render(); window.scrollTo?.(0, 0);
  }, blk.warm || blk.items.every((e) => ctx.feel?.[e.id]) ? 900 : 4000); // a few seconds to rate it
}
function finishSet(key, k) {
  const st = ctx.state; const B = blocks(); const blk = B[st.block];
  const arr = (st.ticks[key] ||= []); arr[k] = true;
  if (blk && !blk.warm) {
    const last = blk.items[blk.items.length - 1];
    const allDone = blk.items.every((e) => (st.ticks[e.key] || [])[k] || e.n <= k);
    if (key === last.key || allDone) startRest(blk.items.length > 1 ? 90 : 75);
  }
  ctx.save(); maybeAdvance();
}
function workTick() {
  if (!work || !work.running) return;
  const now = Date.now(), dt = (now - work.last) / 1000; work.last = now;
  // 3-second count-in before the clock starts (and before the second side), so every second counts
  if (work.pre > 0) {
    work.pre = Math.max(0, work.pre - dt);
    const n = Math.ceil(work.pre);
    const el = document.querySelector('.wo-tbig'); if (el) el.textContent = n || 'Go';
    if (n > 0 && n !== work.beeped) { work.beeped = n; beep(520, 110); tap('MEDIUM'); if (el) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; } }
    if (work.pre <= 0) { work.beeped = null; beep(880, 220); buzz(180); render(); }
    return;
  }
  work.left = Math.max(0, work.left - dt);
  const el = document.querySelector('.wo-tbig'); if (el) el.textContent = fmt(work.left);
  const sec = Math.ceil(work.left);
  if (sec <= 3 && sec > 0 && sec !== work.beeped) { work.beeped = sec; beep(660, 90); tap(); }
  if (work.left <= 0) {
    if (work.side < work.sides) { work.side++; work.left = work.total; work.pre = 3; work.beeped = null; beep(990, 250); buzz([150, 80, 150]); render(); return; }
    clearInterval(work.iv); const { key, k } = work; work = null; beep(1100, 400); buzz([300, 100, 300]);
    finishSet(key, k); render();
  }
}
function startWork(key, k, secs, sides) {
  clearInterval(work?.iv); clearInterval(timer?.iv); timer = null;
  work = { key, k, total: secs, left: secs, side: 1, sides, running: true, last: Date.now(), beeped: null, pre: 3 };
  keepAwake(true);
  work.iv = setInterval(workTick, 100); workTick();
}

function onClick(ev) {
  const b = ev.target.closest('[data-wo]'); if (!b) return;
  const st = ctx.state; const B = blocks();
  const a = b.dataset.wo;
  if (a === 'close') { ctx.save(); if (st.block >= B.length) ctx.onFinish(stats(), ctx.session, ctx.state.ticks); close(); return; }
  if (a === 'noteedit') { st.editNote = b.dataset.id; render(); setTimeout(() => document.getElementById('woNoteTa')?.focus(), 50); return; }
  if (a === 'notecancel') { st.editNote = null; render(); return; }
  if (a === 'notesave') { ctx.setNote(b.dataset.id, document.getElementById('woNoteTa').value.trim()); st.editNote = null; ctx.save(); render(); return; }
  if (a === 'wstart') { startWork(b.dataset.key, +b.dataset.k, +b.dataset.secs, +b.dataset.sides); render(); return; }
  if (a === 'wpause' && work) { work.running = !work.running; work.last = Date.now(); render(); return; }
  if (a === 'wstop' && work) { clearInterval(work.iv); work = null; render(); return; }
  if (a === 'skiprest') { clearInterval(timer?.iv); timer = null; document.getElementById('woRest')?.classList.add('hidden'); return; }
  if (a === 'jump') { st.block = +b.dataset.b; clearInterval(work?.iv); work = null; ctx.save(); render(); window.scrollTo?.(0, 0); return; }
  if (a === 'prev') { st.block = Math.max(0, st.block - 1); }
  if (a === 'next') { st.block = Math.min(B.length, st.block + 1); clearInterval(work?.iv); work = null; }
  if (a === 'prev') { clearInterval(work?.iv); work = null; }
  if (a === 'back') { st.block = B.length - 1; }
  if (a === 'finish') { ctx.save(); ctx.onFinish(stats(), ctx.session, ctx.state.ticks); close(); return; }
  if (a === 'tick') {
    const key = b.dataset.key, k = +b.dataset.k;
    const arr = (st.ticks[key] ||= []); arr[k] = !arr[k];
    const blk = B[st.block];
    if (arr[k] && !blk.warm) {
      // Rest after the last exercise of the pair has done this set number
      const last = blk.items[blk.items.length - 1];
      const allDone = blk.items.every((e) => (st.ticks[e.key] || [])[k] || e.n <= k);
      if (key === last.key || allDone) startRest(blk.items.length > 1 ? 90 : 75);
    }
    if (arr[k]) maybeAdvance();
  }
  if (a === 'feel') { const ld = b.dataset.load; ctx.setFeel({ id: b.dataset.id, load: ld === '' ? null : /^\d+(\.\d+)?$/.test(ld) ? +ld : ld, sets: b.dataset.sets }, +b.dataset.v); render(); maybeAdvance(); return; }
  if (a === 'tm') { ctx.setTime(b.dataset.id, stepTime(+b.dataset.cur, +b.dataset.dir)); }
  if (a === 'ld') {
    const res = ctx.setLoad(b.dataset.id, b.dataset.cur, +b.dataset.dir);
    if (res) { (st.changes ||= []).push(b.dataset.id); ctx.session = ctx.refresh(); }
  }
  ctx.save(); render();
}

let touchX = null;
function onTouchStart(e) { touchX = e.touches[0].clientX; }
function onTouchEnd(e) {
  if (touchX == null) return;
  const dx = e.changedTouches[0].clientX - touchX; touchX = null;
  if (Math.abs(dx) < 70 || e.target.closest('.wo-cues')) return;
  const st = ctx.state; const n = blocks().length;
  st.block = dx < 0 ? Math.min(n, st.block + 1) : Math.max(0, st.block - 1);
  ctx.save(); render();
}

export function openWorkout(c) {
  ctx = c;
  ctx.state.start ||= Date.now();
  ctx.state.ticks ||= {};
  let root = document.getElementById('wo');
  if (!root) {
    root = document.createElement('div'); root.id = 'wo'; root.className = 'wo';
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('touchstart', onTouchStart, { passive: true });
    root.addEventListener('touchend', onTouchEnd);
  }
  root.classList.remove('hidden');
  document.body.classList.add('wo-open');
  keepAwake(true);
  render();
}
function close() {
  clearInterval(timer?.iv); timer = null; clearInterval(work?.iv); work = null;
  document.getElementById('wo')?.classList.add('hidden');
  document.body.classList.remove('wo-open');
  keepAwake(false);
  ctx?.onClose?.();
}
