// Consistency checks: every session the plan can produce, and every way a day can be changed, must tell the
// same story on every surface: the plan's words, the watch workout, the session brief and the debrief.
// Runs in CI before the app is built; any failure stops the build.
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { addEventListener() {}, visibilityState: 'visible' };
globalThis.window = globalThis;

const { generatePlan, paces } = await import('../www/js/plan.js');
const { workoutText } = await import('../www/js/intervals.js');
const { sessionBrief } = await import('../www/js/brief.js');
const { buildDebrief } = await import('../www/js/debrief.js');
const { normalizeSession, prescription, isTimed } = await import('../www/js/session.js');

const fails = []; let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); };

// ---------- Plans to test ----------
const base = { raceDate: '2027-03-14', goalSec: 15600, raceKm: 42.195, runDays: 4, strengthDays: 2, longDay: 6, kb: [8, 12, 16, 20, 24] };
const configs = {
  marathon: base,
  'marathon + club hills & easy': { ...base, runDays: 5, clubHills: true, bRaces: [{ date: '2027-01-17', name: 'Two Bays', km: 28, gain: 818 }], club: { name: 'Olivers Hill RC', days: { 0: { type: 'easy', km: 7 }, 2: { type: 'hills' }, 4: { type: 'easy', km: 7 } } } },
  'marathon + B race': { ...base, bRaces: [{ date: '2027-01-17', name: 'Two Bays', km: 28, gain: 818 }] },
  'club Mon easy + Wed hills only': { ...base, runDays: 4, clubHills: true, club: { name: 'Olivers Hill RC', days: { 0: { type: 'easy', km: 7 }, 2: { type: 'hills' } } } },
  half: { ...base, raceDate: '2027-04-18', goalSec: 7200, raceKm: 21.1, runDays: 3 },
  '10k': { ...base, raceDate: '2027-02-20', goalSec: 3300, raceKm: 10, runDays: 3 },
};

const hr = { easy: 145, long: 150, max: 186, mode: 'hr' };
const caps = { easy: 145, long: 150 };
const sumKm = (txt) => [...txt.matchAll(/\s([\d.]+)km\b/g)].reduce((a, m) => a + +m[1], 0);
const sumMin = (txt) => [...txt.matchAll(/\s(\d+)m\b/g)].reduce((a, m) => a + +m[1], 0);
const near = (a, b, tol = 0.051) => Math.abs(a - b) <= tol;

// Every way the app rewrites a day: careless copies included, so a future change that copies a day can't leak fields
const variants = (d) => [
  ['as planned', d],
  ['made easy (copy)', { ...d, kind: 'easy', title: 'Easy run', pace: 'easy', detail: 'Relaxed, conversational.' }],
  ['moved to another day (copy)', { ...d }],
  ['recovery swap', { kind: 'easy', title: 'Easy run (recovery swap)', km: Math.round((d.km || 8) * 0.7 * 10) / 10, pace: 'easy', detail: 'Swapped for recovery.' }],
  ['made rest (copy)', { ...d, kind: 'rest', title: 'Rest', km: 0 }],
];

for (const [name, settings] of Object.entries(configs)) {
  const plan = generatePlan(settings, {}, '2026-11-30');
  const P = paces(settings.goalSec, settings.raceKm); P.mp = P.mp || settings.goalSec / settings.raceKm;
  const days = plan.weeks.flatMap((w) => w.days.map((d) => ({ ...d, phase: w.phase })));
  const seen = new Set();
  for (const d0 of days) {
    for (const [how, raw] of variants(d0)) {
      const d = normalizeSession(raw);
      const key = `${d.kind}|${d.title}|${d.km}|${d.min}|${how}`; if (seen.has(key)) continue; seen.add(key);
      const where = `[${name}] ${d0.date} "${d0.title}" → ${how}`;
      const pr = prescription(d);
      if (!pr) { ok(d.min == null, `${where}: non-run day still carries a time (${d.min} min)`); continue; }

      // 1. One prescription: distance OR time
      if (pr.by === 'km') ok(d.min == null, `${where}: distance session also carries a ${d.min}-min limit`);
      else ok(d.min > 0 && isTimed(d), `${where}: timed session without minutes`);
      if (d.kind === 'race') continue;

      // 2. The watch adds up to the prescription
      const w = workoutText(d, P, hr);
      ok(!!w, `${where}: no watch workout`);
      if (w) {
        const simple = ['easy', 'long'].includes(d.kind) && !d.hillSprints && !/strides|shake/i.test(`${d.title} ${d.detail}`) && d.title !== 'Trail long run';
        if (pr.by === 'min') ok(sumMin(w) === d.min, `${where}: watch is ${sumMin(w)} min, plan says ${d.min}`);
        else if (simple) ok(near(sumKm(w), d.km), `${where}: watch adds to ${sumKm(w).toFixed(1)} km, plan says ${d.km}`);
        // No time-based warm-up/cool-down on distance sessions: that's what made totals drift
        if (pr.by === 'km' && simple) ok(!/Warmup\n- [^\n]*\d+m\n|Cooldown\n- [^\n]*\d+m(\n|$)/.test(w), `${where}: distance session has a timed warm-up or cool-down`);
      }

      // 2b. Easy km around a club run: only on the club run itself, and the watch shows the club run as its own step
      if (d.clubKm) {
        ok(/\bclub\b/i.test(d.title), `${where}: club steps on a session that isn't a club run`);
        ok(w && /Club run [\d.]+km/.test(w), `${where}: watch has no separate club-run step`);
        if (!d.hillSprints) ok(w && near(sumKm(w), d.km), `${where}: club run with extras adds to ${w ? sumKm(w).toFixed(1) : '?'} km, plan says ${d.km}`);
      }
      if (how === 'made easy (copy)' || how === 'recovery swap') ok(!d.clubKm, `${where}: changed day still carries club steps`);

      // 3. The plan's own words agree with the watch on timed sessions
      if (pr.by === 'min' && d.detail) {
        const m = d.detail.match(/^(\d+) minutes in total: (\d+) easy/);
        if (m) { ok(+m[1] === d.min, `${where}: detail says ${m[1]} min, session is ${d.min}`); ok(w && w.includes(`Easy, no target ${m[2]}m`), `${where}: detail's ${m[2]}-min warm-up doesn't match the watch`); }
      }

      // 4. The brief never shows the other unit for the main part
      const b = sessionBrief(d, { watchText: w, caps, max: hr.max, paces: P, detail: 'more' });
      if (b) {
        const metas = b.parts.map((x) => x.meta).join(' | ');
        if (pr.by === 'min') ok(!/\d\s*km/.test(metas), `${where}: brief shows km on a timed session (${metas})`);
        if (d.hillyEasy) ok(b.parts.some((x) => /go over|full climb/i.test(x.text)), `${where}: 'over the hill' run's brief doesn't say to run the hill`);
        else if (['easy', 'long'].includes(d.kind) && !d.hillSprints && !/strides|shake/i.test(`${d.title} ${d.detail}`)) {
          const bk = [...metas.matchAll(/([\d.]+) km/g)].reduce((a, m) => a + +m[1], 0);
          ok(near(bk, d.km), `${where}: brief adds to ${bk.toFixed(1)} km, plan says ${d.km}`);
        }
      }

      // 5. The debrief judges in the same unit, and never flags a run done exactly as prescribed
      const easySec = (P.easy[0] + P.easy[1]) / 2;
      const mk = (f) => { const sec = pr.by === 'min' ? Math.round(d.min * 60 * f) : Math.round(d.km * f * easySec); return { id: 'x', date: d0.date, km: pr.by === 'min' ? Math.round(sec / easySec * 10) / 10 : Math.round(d.km * f * 10) / 10, sec, moving: sec, hr: 138, cad: 165 }; };
      const deb = (f) => buildDebrief({ run: mk(f), plan: d, splits: null, acts: [], caps, cadTarget: 160, bRaces: [], hist: { runs: [], v: {} }, daysBetween: () => 30, fmtDate: (x) => x, maxHr: hr.max, paces: P });
      for (const f of [1, 1.1]) { const r = deb(f); ok(!r.all.some((x) => x.k === 'long' || x.k === 'short'), `${where}: debrief flags a run at ${Math.round(f * 100)}% of plan (${r.all.filter((x) => x.k === 'long' || x.k === 'short').map((x) => x.short).join('; ')})`); }
      const big = deb(1.4).all.find((x) => x.k === 'long');
      if (big) ok(pr.by === 'min' ? / min /.test(big.short) : / km /.test(big.short), `${where}: 'longer than planned' uses the wrong unit (${big.short})`);
      ok(!deb(1.4).all.some((x) => /\b0 (km|min) more\b/.test(x.long || '')), `${where}: debrief says "0 more"`);
    }
  }
}

// ---------- Plan-shape rules ----------
for (const [name, settings] of Object.entries(configs)) {
  const plan = generatePlan(settings, { weeklyKm: 25, longestKm: 22 }, '2026-11-23');
  const W = plan.weeks; const isB = (i) => !!W[i]?.bRace; let ref = null;
  W.forEach((w, i) => {
    w.days.forEach((d, k) => {
      const prev = k ? w.days[k - 1] : W[i - 1]?.days[6];
      if (prev && (prev.kind === 'long' || prev.kind === 'race')) ok(!d.hillSprints && !d.hillyEasy && !/strides/i.test(`${d.title} ${d.detail}`) && !['quality', 'mp'].includes(d.kind), `[${name}] ${d.date}: intensity the day after a long run (${d.title})`);
      if (/hill repeats/i.test(d.title || '')) ok(!d.clubKm && !d.pre && !d.post, `[${name}] ${d.date}: hill session got extra km`);
    });
    const special = w.phase === 'Taper' || i === W.length - 1 || isB(i) || isB(i - 1) || isB(i + 1);
    if (!special && !w.cutback) { if (ref) ok(w.plannedKm <= ref * 1.15 + 0.05, `[${name}] week ${w.week}: ${w.plannedKm} km is more than 15% over the last normal week (${ref})`); ref = w.plannedKm; }
  });
}

if (fails.length) {
  const uniq = [...new Set(fails)];
  console.error(`✗ ${uniq.length} consistency failures (of ${checks} checks):\n` + uniq.slice(0, 40).join('\n'));
  process.exit(1);
}
console.log(`✓ ${checks} consistency checks passed`);
