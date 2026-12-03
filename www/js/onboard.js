// First-run setup: race, week, kit, you, connections. Kept short on purpose.
import { icon } from './icons.js';
import { esc, DAY_NAMES } from './util.js';

// ---------- Equipment form (shared with Settings) ----------
export function equipForm(s) {
  const e = s.equip || {};
  const chip = (k, label, ic) => `<button class="eq-chip ${e[k] ? 'on' : ''}" data-eq="${k}">${icon(e[k] ? 'check' : ic, 16)} ${label}</button>`;
  const db = e.db || 'none';
  return `<div class="eq-grid">${chip('kb', 'Kettlebells', 'dumbbell')}${chip('rings', 'Gym rings', 'circle')}${chip('bands', 'Long bands', 'minus')}${chip('mini', 'Mini bands', 'minus')}</div>
    ${e.mini ? `<label>Which mini bands?</label><div class="seg3">${['light', 'medium', 'strong'].map((m) => `<button class="pb ${(e.minis || ['light', 'medium', 'strong']).includes(m) ? 'on' : ''}" data-mini="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>` : ''}
    ${e.kb ? `<label>Kettlebell weights (kg)</label><input id="eqKb" value="${esc(s.kb || '')}" placeholder="8, 12, 16" inputmode="decimal">` : ''}
    <label>Dumbbells</label>
    <div class="seg3">${[['none', 'None'], ['lb', 'Adjustable · lb'], ['kg', 'Adjustable · kg']].map(([v, l]) => `<button class="pb ${(db === 'none' ? 'none' : e.dbUnit || 'lb') === v ? 'on' : ''}" data-eqdb="${v}">${l}</button>`).join('')}</div>
    ${db !== 'none' ? `<label>Heaviest per hand (${e.dbUnit || 'lb'})</label><input id="eqMax" inputmode="decimal" value="${esc(e.dbMax || '')}" placeholder="${(e.dbUnit || 'lb') === 'kg' ? '24' : '52.5'}">` : ''}
    <div class="small muted" style="margin-top:8px">No kit at all is fine. Every session swaps to bodyweight or band versions.</div>`;
}
export function bindEquip(root, s, save, rerender) {
  const e = (s.equip ||= { kb: false, db: 'none', dbUnit: 'kg', rings: false, bands: false, mini: false, light: true });
  root.querySelectorAll('[data-eq]').forEach((b) => b.addEventListener('click', () => { e[b.dataset.eq] = !e[b.dataset.eq]; save(); rerender(); }));
  root.querySelectorAll('[data-eqdb]').forEach((b) => b.addEventListener('click', () => { const v = b.dataset.eqdb; if (v === 'none') e.db = 'none'; else { e.db = 'adjustable'; e.dbUnit = v; } save(); rerender(); }));
  root.querySelectorAll('[data-mini]').forEach((b) => b.addEventListener('click', () => { const all = e.minis || ['light', 'medium', 'strong']; const m = b.dataset.mini; e.minis = all.includes(m) ? (all.length > 1 ? all.filter((x) => x !== m) : all) : ['light', 'medium', 'strong'].filter((x) => all.includes(x) || x === m); save(); rerender(); }));
  root.querySelector('#eqKb')?.addEventListener('change', (ev) => { s.kb = ev.target.value.trim(); save(); });
  root.querySelector('#eqMax')?.addEventListener('change', (ev) => { e.dbMax = +ev.target.value || ''; save(); });
}

// ---------- Profile: sex, life stage, what matters (shared with Settings) ----------
export const MOTIVES = [['run', 'Run strong'], ['injury', 'Stay injury-free'], ['strong', 'Get stronger'], ['looks', 'Look fit'], ['bones', 'Bones & long-term health'], ['energy', 'Energy & mood']];
export const STAGES = [['cycles', 'Regular periods'], ['peri', 'Perimenopause'], ['post', 'Post-menopause'], ['na', 'Rather not say']];
export function profileForm(s) {
  const m = new Set(s.motives || []);
  return `<label>First name</label><input id="pfName" value="${esc(s.name || '')}" placeholder="So the coach can use it now and then" autocomplete="given-name">
    <label>Date of birth</label><input type="date" id="obDob" data-pk-title="Date of birth" data-ph="Choose your birthday" max="${new Date(Date.now() - 10 * 365.25 * 864e5).toISOString().slice(0, 10)}" value="${esc(s.birthday || '')}">
    <label>Sex</label><div class="seg3 seg2">${[['m', 'Male'], ['f', 'Female']].map(([v, l]) => `<button class="pb ${s.sex === v ? 'on' : ''}" data-obsex="${v}">${l}</button>`).join('')}</div>
    ${s.sex === 'f' ? `<label>Stage of life</label><div class="seg4 seg2x2">${STAGES.map(([v, l]) => `<button class="pb ${s.stage === v ? 'on' : ''}" data-stage="${v}">${l}</button>`).join('')}</div>
      ${['cycles', 'peri'].includes(s.stage) ? `<button class="ob-toggle ${s.symTrack !== false ? 'on' : ''}" id="obSym">${icon(s.symTrack !== false ? 'check' : 'plus', 16)} Log cycle symptoms in the morning check-in</button>` : ''}
      <button class="ob-toggle ${s.leaks ? 'on' : ''}" id="obLeak">${icon(s.leaks ? 'check' : 'plus', 16)} Leaks when running or jumping</button>
      <div class="small muted" style="margin-top:6px">${s.stage === 'peri' || s.stage === 'post' ? 'Used to put more weight on strength and sleep, adjust on rough days and, if you tick leaks, add pelvic floor training. It all stays on this phone.' : 'Used to adjust on rough days and, if you tick leaks, add pelvic floor training. It all stays on this phone.'}</div>` : ''}
    <label>What matters most? <span class="muted small">(pick any)</span></label>
    <div class="eq-grid">${MOTIVES.map(([v, l]) => `<button class="eq-chip ${m.has(v) ? 'on' : ''}" data-motive="${v}">${icon(m.has(v) ? 'check' : 'plus', 16)} ${l}</button>`).join('')}</div>
    <div class="small muted" style="margin-top:6px">Changes how the coach explains each session, not the training itself.</div>`;
}
export function ageFrom(b0) { const b = new Date(b0 + 'T12:00'), n = new Date(); return n.getFullYear() - b.getFullYear() - ((n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) ? 1 : 0); }
export function bindProfile(root, s, save, rerender, before = () => {}) {
  root.querySelectorAll('[data-obsex]').forEach((b) => b.addEventListener('click', () => { before(); s.sex = b.dataset.obsex; if (s.sex !== 'f') delete s.stage; save(); rerender(); }));
  root.querySelectorAll('[data-stage]').forEach((b) => b.addEventListener('click', () => { before(); s.stage = b.dataset.stage; save(); rerender(); }));
  root.querySelector('#pfName')?.addEventListener('change', (ev) => { s.name = ev.target.value.trim(); save(); });
  root.querySelector('#obDob')?.addEventListener('change', (ev) => { s.birthday = ev.target.value; if (s.birthday) s.age = ageFrom(s.birthday); save(); });
  root.querySelector('#obLeak')?.addEventListener('click', () => { before(); s.leaks = !s.leaks; save(); rerender(); });
  root.querySelector('#obSym')?.addEventListener('click', () => { before(); s.symTrack = s.symTrack === false; save(); rerender(); });
  root.querySelectorAll('[data-motive]').forEach((b) => b.addEventListener('click', () => { before(); const m = new Set(s.motives || []); const v = b.dataset.motive; m.has(v) ? m.delete(v) : m.add(v); s.motives = [...m]; save(); rerender(); }));
}

// ---------- Connection guides (shared with Settings) ----------
export const GARMIN_STEPS = [
  'On a computer or your phone\'s browser, sign in at <b>connect.garmin.com</b>.',
  'Open your account settings and find <b>Personal API</b>.',
  'Create a key (it lasts a year) and copy it.',
  'Paste it below. It stays on this phone and is only used to read your runs, sleep and HRV.',
];
export const INTERVALS_STEPS = (threshold) => [
  'Sign up free at <b>intervals.icu</b> and connect your Garmin account when it asks.',
  'In intervals.icu Settings, under Garmin, turn on <b>Upload planned workouts</b>.',
  `Settings → Developer settings → create an <b>API key</b> and paste it below.${threshold ? ` Then set your Run threshold pace to <b>${threshold}</b> so pace targets reach the watch.` : ''}`,
];
export const stepsHtml = (steps) => `<ol class="ob-steps">${steps.map((x) => `<li>${x}</li>`).join('')}</ol>`;

// ---------- Wizard ----------
const STEPS = ['welcome', 'race', 'week', 'kit', 'you', 'connect'];

export function openOnboarding(ctx) {
  const { S, save, store, toast } = ctx;
  const st = (S.onb ||= { step: 0 });
  let root = document.getElementById('onb');
  if (!root) { root = document.createElement('div'); root.id = 'onb'; document.body.appendChild(root); }
  const s = S.settings;
  const step = STEPS[st.step];
  const dist = +s.raceKm || 21.0975;
  const dots = `<div class="ob-dots">${STEPS.slice(1).map((_, i) => `<i class="${i < st.step ? 'on' : ''}"></i>`).join('')}</div>`;
  let body = '';
  if (step === 'welcome') body = `<div class="ob-hero"><div class="ob-k">Welcome</div><h1>Train for your race. Get strong doing it.</h1>
      <p>A running plan built around your race, your week and the kit you own, with strength sessions and a coach who tells you the truth. Setup takes about two minutes.</p></div>`;
  if (step === 'race') body = `<div class="ob-k">1 · Your race</div><h1>What are you training for?</h1>
      <button class="ob-toggle ${s.noRace ? 'on' : ''}" id="obNoRace">${icon(s.noRace ? 'check' : 'plus', 16)} No race yet</button>
      ${s.noRace ? '<div class="small muted" style="margin-top:8px">You\'ll get a rolling base plan: easy runs, a long run that builds towards 90 minutes, strength, and an easier week every fourth week. Add a race whenever you\'re ready.</div>' : `<label>Race name</label><input id="obName" value="${esc(s.raceName || '')}" placeholder="e.g. Melbourne Half"><button type="button" class="find-race" data-findrace="#obName">${icon('search', 14)} Look up the date and course</button>
      <label>Distance</label><div class="seg3">${[[42.195, 'Marathon'], [21.0975, 'Half'], [10, '10 km']].map(([k, l]) => `<button class="pb ${Math.abs(dist - k) < 0.5 ? 'on' : ''}" data-obkm="${k}">${l}</button>`).join('')}</div>
      <label>Race date</label><input type="date" id="obDate" min="${new Date().toISOString().slice(0, 10)}" value="${esc(s.raceDate || '')}">
      <label>Goal time (${dist < 15 ? 'mm:ss' : 'h:mm'})</label><input id="obGoal" value="${esc(s.goal || '')}" placeholder="${dist < 15 ? '55:00' : dist < 30 ? '2:00' : '4:30'}">
      <div class="small muted" style="margin-top:6px">Not sure? Pick something realistic. You can change it any time.</div>`}`;
  if (step === 'week') {
    const club = s.club || { name: '', days: {} };
    const sd = new Set(s.strengthDow || []);
    body = `<div class="ob-k">2 · Your week</div><h1>When do you train?</h1>
      <label>Runs per week</label><div class="seg4">${[3, 4, 5, 6].map((n) => `<button class="pb ${+s.runDays === n ? 'on' : ''}" data-obrun="${n}">${n}</button>`).join('')}</div>
      <label>Long run day</label><div class="seg7">${DAY_NAMES.map((d, i) => `<button class="pb ${+s.longDay === i ? 'on' : ''}" data-oblong="${i}">${d[0]}</button>`).join('')}</div>
      <label>Strength days</label><div class="seg7">${DAY_NAMES.map((d, i) => `<button class="pb ${sd.has(i) ? 'on' : ''}" data-obstr="${i}">${d[0]}</button>`).join('')}</div>
      <button class="ob-toggle ${club.on ? 'on' : ''}" id="obClub">${icon(club.on ? 'check' : 'plus', 16)} I run with a club</button>
      ${club.on ? `<label>Club name</label><input id="obClubName" value="${esc(club.name || '')}" placeholder="e.g. Parkrun crew">
        <div class="ob-club">${DAY_NAMES.map((d, i) => { const c = club.days?.[i]?.type || 'none'; return `<div class="row between"><span>${d}</span><select data-obcd="${i}">${[['none', '–'], ['easy', 'Easy run'], ['hills', 'Hills']].map(([v, l]) => `<option value="${v}" ${c === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`; }).join('')}</div>` : ''}`;
  }
  if (step === 'kit') body = `<div class="ob-k">3 · Your kit</div><h1>What can you lift at home?</h1>${equipForm(s)}`;
  if (step === 'you') body = `<div class="ob-k">4 · You</div><h1>A few numbers.</h1>
      ${profileForm(s)}
      <div class="grid2"><div style="display:none"><input id="obAge" value="${esc(s.age || '')}"></div><div><label>Max HR (if known)</label><input id="obMax" inputmode="numeric" value="${esc(s.maxHr || '')}" placeholder="optional"></div></div>
      <div class="grid2"><div><label>Running now (km/week)</label><input id="obWk" inputmode="decimal" value="${esc(s.weeklyOverride || '')}" placeholder="e.g. 15"></div><div><label>Longest recent run (km)</label><input id="obLong" inputmode="decimal" value="${esc(s.longOverride || '')}" placeholder="e.g. 8"></div></div>
      <label>Before early sessions you usually…</label>
      <div class="seg3 seg2">${[['fasted', 'Just coffee or nothing'], ['eat', 'Eat something']].map(([v, l]) => `<button class="pb ${(s.fasted ? 'fasted' : 'eat') === v ? 'on' : ''}" data-obfast="${v}">${l}</button>`).join('')}</div>
      <div class="small muted" style="margin-top:8px">Your age sets your easy heart-rate cap, and the coach marks your birthday. Age and sex rate your VO2 max. If Garmin connects next, your real running history replaces the km guesses.</div>`;
  if (step === 'connect') body = `<div class="ob-k">5 · Connect</div><h1>Link your watch.</h1>
      <div class="ob-card"><b>${icon('watch', 16)} Garmin: reads your runs</b>${stepsHtml(GARMIN_STEPS)}
        <input id="obG" type="password" placeholder="${store.get('garminKey') ? '•••••• saved' : 'Garmin Personal API key'}"></div>
      <div class="ob-card"><b>${icon('send', 16)} Intervals.icu: sends workouts to your watch</b>${stepsHtml(INTERVALS_STEPS(null))}
        <input id="obI" type="password" placeholder="${store.get('intervalsKey') ? '•••••• saved' : 'Intervals.icu API key'}"></div>
      <div class="small muted">Both are optional and can be added later in Settings → Connections.</div>`;
  const last = st.step === STEPS.length - 1;
  root.innerHTML = `<div class="ob-wrap">${st.step ? `<div class="ob-top"><button class="icon" data-ob="back">${icon('chevron-left', 20)}</button>${dots}<span style="width:40px"></span></div>` : ''}
    <div class="ob-body">${body}</div>
    <div class="ob-foot"><button class="btn" data-ob="next">${st.step === 0 ? 'Let\'s go' : last ? 'Build my plan' : 'Next'}</button>${last ? '<button class="btn ghost" data-ob="skip">Skip for now</button>' : ''}</div></div>`;
  root.classList.remove('hidden');
  const rerender = () => openOnboarding(ctx);
  const $ = (q) => root.querySelector(q);
  const grab = () => {
    if (step === 'race' && !s.noRace) { s.raceName = $('#obName').value.trim(); s.raceDate = $('#obDate').value; s.goal = $('#obGoal').value.trim(); }
    if (step === 'week' && s.club?.on) s.club.name = $('#obClubName')?.value.trim() || 'Run club';
    if (step === 'you') { if ($('#pfName')) s.name = $('#pfName').value.trim(); s.birthday = $('#obDob')?.value || s.birthday || ''; if (s.birthday) s.age = ageFrom(s.birthday); else s.age = +$('#obAge').value || ''; s.maxHr = +$('#obMax').value || ''; s.weeklyOverride = $('#obWk').value.trim(); s.longOverride = $('#obLong').value.trim(); }
    save();
  };
  $('#obNoRace')?.addEventListener('click', () => { grab(); s.noRace = !s.noRace; save(); rerender(); });
  root.querySelectorAll('[data-obkm]').forEach((b) => b.addEventListener('click', () => { grab(); s.raceKm = +b.dataset.obkm; save(); rerender(); }));
  root.querySelectorAll('[data-obrun]').forEach((b) => b.addEventListener('click', () => { s.runDays = +b.dataset.obrun; save(); rerender(); }));
  root.querySelectorAll('[data-oblong]').forEach((b) => b.addEventListener('click', () => { s.longDay = +b.dataset.oblong; save(); rerender(); }));
  root.querySelectorAll('[data-obstr]').forEach((b) => b.addEventListener('click', () => { const set = new Set(s.strengthDow || []); const i = +b.dataset.obstr; set.has(i) ? set.delete(i) : set.add(i); s.strengthDow = [...set].sort(); s.strengthDays = s.strengthDow.length; save(); rerender(); }));
  $('#obClub')?.addEventListener('click', () => { s.club = { ...(s.club || { name: '', days: {} }), on: !s.club?.on }; if (!s.club.on) s.club.days = {}; save(); rerender(); });
  root.querySelectorAll('[data-obcd]').forEach((el) => el.addEventListener('change', () => { const i = el.dataset.obcd; s.club.days ||= {}; s.club.days[i] = el.value === 'none' ? { type: 'none' } : el.value === 'hills' ? { type: 'hills', min: 45 } : { type: 'easy', km: 6 }; save(); }));
  if (step === 'you') bindProfile(root, s, save, rerender, grab);
  root.querySelectorAll('[data-obfast]').forEach((b) => b.addEventListener('click', () => { grab(); s.fasted = b.dataset.obfast === 'fasted'; save(); rerender(); }));
  if (step === 'kit') bindEquip(root, s, save, rerender);
  root.querySelector('[data-ob="back"]')?.addEventListener('click', () => { grab(); st.step = Math.max(0, st.step - 1); rerender(); });
  const finish = async () => {
    const g = $('#obG')?.value.trim(), ik = $('#obI')?.value.trim();
    if (g) { store.set('garminKey', g); store.del('garminToken'); }
    if (ik) store.set('intervalsKey', ik);
    s.profileV = 1; s.mobName ||= 'Mobility'; save();
    root.classList.add('hidden'); S.onb = null;
    await ctx.finish({ garmin: !!g });
  };
  root.querySelector('[data-ob="skip"]')?.addEventListener('click', () => { $('#obG').value = ''; $('#obI').value = ''; finish(); });
  root.querySelector('[data-ob="next"]').addEventListener('click', () => {
    grab();
    if (step === 'race' && !s.noRace) {
      if (!s.raceDate) return toast('Add your race date, or tap No race yet');
      if (!/^\d+:\d{2}(:\d{2})?$/.test(s.goal)) return toast(`Goal time should look like ${dist < 15 ? '55:00' : '2:00'}`);
    }
    if (step === 'week' && !(+s.runDays)) s.runDays = 4;
    if (last) return finish();
    st.step++; rerender(); root.scrollTo?.(0, 0);
  });
}
