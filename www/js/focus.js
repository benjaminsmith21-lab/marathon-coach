// Pre-run focus: 1–3 short cues for the run you're about to do, picked from your recent data.
// Each cue carries a plain-English "why" and where the idea comes from (research or coaching practice).

const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pick = (list, seed) => list[hash(seed) % list.length];

export function buildFocus(ctx) {
  const { d, t } = ctx; const cues = [];
  const add = (c) => c && !(ctx.skip || []).includes(c.k) && cues.push(c);
  const easy = ['easy', 'long'].includes(d.kind);
  const cap = d.kind === 'long' ? ctx.caps.long : ctx.caps.easy;
  const runs = (ctx.acts || []).filter((a) => a.type === 'run' && a.km >= 2 && a.date < t && ctx.daysBetween(a.date, t) <= 21).sort((a, b) => b.date.localeCompare(a.date));
  const last = runs[0];
  const lastSp = last ? ctx.splits(last.id) : null;

  // 1. Pain: anything logged in the last 7 days
  const nig = Object.entries(ctx.niggles || {}).filter(([dt, n]) => n.pain >= 2 && dt <= t && ctx.daysBetween(dt, t) <= 7).sort((a, b) => b[0].localeCompare(a[0]))[0];
  if (nig) {
    const [, n] = nig; const area = (n.area || 'that spot').toLowerCase();
    add({ k: 'pain', icon: 'triangle-alert', score: 90 + n.pain, short: `your ${area}`,
      title: `Check in with your ${area}`,
      line: `You logged it at ${n.pain}/10. Score it every 10 minutes: 0–3 is fine, 4–5 means slow down and head home the short way, above 5 means stop and walk.`,
      why: 'Pain during a run is information, not a test of toughness. Physios use this traffic-light method for running niggles. In a Swedish trial, runners with Achilles pain kept training as long as pain stayed at 5/10 or less and had settled by the next morning. They recovered as well as those who stopped completely. The real test is tomorrow morning: it should feel no worse than today.',
      src: 'Research: Silbernagel KG et al., Am J Sports Med 2007 (pain-monitoring model).' });
  }

  // 2. Heart rate: easy days, especially if recent easy runs drifted over the cap
  if (easy && cap) {
    const recentEasy = runs.filter((a) => a.hr && ctx.kindOf(a.date) !== 'quality').slice(0, 4);
    const over = recentEasy.filter((a) => a.hr > cap).length;
    const share = lastSp && lastSp.length ? lastSp.filter((x) => x.hr > cap + 2).reduce((s, x) => s + x.d, 0) / lastSp.reduce((s, x) => s + x.d, 0) : null;
    const issue = over >= 2 || (share != null && share >= 0.25);
    add({ k: 'hr', icon: 'heart-pulse', score: issue ? 80 : 40, short: `heart rate under ${cap}`,
      title: `Keep your heart rate under ${cap}`,
      line: pick([
        `Think of a diesel engine at low revs: it can run all day. Use the talk test: if you can't say a full sentence, slow down${d.hillyEasy || ctx.hilly ? ' or walk the climb' : ''}.`,
        `Run like you're chatting with a mate. If you can't get a full sentence out, ease off until you can.`,
        `Slower than feels right is correct today. If you're breathing too hard to talk in full sentences, back off.`,
      ], t + 'hr') + (ctx.zoneHint ? ` ${ctx.zoneHint}` : '') + (issue ? ` ${over >= 2 ? `${over} of your last ${recentEasy.length} easy runs went over.` : `Last run, ${Math.round(share * 100)}% of it was over.`}` : ''),
      why: 'Easy running builds the aerobic engine, more small blood vessels and more energy-making machinery in your muscles, without the fatigue that wrecks your next session. Most runners run easy days too hard. The talk test is a reliable stand-in for a lab test: studies show the point where talking gets hard sits close to the first breathing threshold, the top of the easy zone.',
      src: 'Research: Reed JL, Pipe AL, Curr Opin Cardiol 2014 (talk test review); Seiler 2010 (80/20 training).' });
  }

  // 3. Cadence: recent average below target
  const cads = runs.filter((a) => a.cad).slice(0, 4).map((a) => a.cad);
  const cadAvg = cads.length ? Math.round(cads.reduce((a, b) => a + b, 0) / cads.length) : null;
  if (cadAvg && ctx.cadTarget && cadAvg < ctx.cadTarget - 2 && d.kind !== 'race') {
    add({ k: 'cad', icon: 'footprints', score: 60 + Math.min(15, ctx.cadTarget - cadAvg), short: 'quick, light steps',
      title: `Quick, light steps (${ctx.cadTarget} a minute)`,
      line: pick([
        `Imagine the ground is hot sand: quick, light contacts. Your recent average is ${cadAvg}. Turn on the metronome in your Garmin run settings at ${ctx.cadTarget} for the first 10 minutes, then hold the rhythm.`,
        `Shorter, quicker steps, landing under your hips, not out in front. Recent average ${cadAvg}, target ${ctx.cadTarget}. The watch metronome makes it automatic.`,
      ], t + 'cad'),
      why: 'A University of Wisconsin study had runners keep the same speed but take more steps. 5% more steps a minute cut the load on the knee, and 10% more cut it at the hip too. Quicker steps land closer under your body, so each one brakes you less and hits softer. The target rises by about 1 step every 10 days so it never feels forced.',
      src: 'Research: Heiderscheit BC et al., Med Sci Sports Exerc 2011.' });
  }

  // 4. Form late in the run: last run's cadence dropped in the final third
  if (lastSp && lastSp.length >= 6 && (d.kind === 'long' || d.km >= 10)) {
    const full = lastSp.filter((x) => x.d >= 0.9 && x.cad); const n = Math.floor(full.length / 3);
    if (n >= 2) {
      const avg = (a) => a.reduce((s, x) => s + x.cad, 0) / a.length;
      const drop = Math.round(avg(full.slice(0, n)) - avg(full.slice(-n)));
      if (drop >= 4) add({ k: 'tall', icon: 'arrow-up', score: 55, short: 'running tall late on',
        title: 'Last third: run tall',
        line: 'Last run your steps slowed when you got tired. When your legs feel heavy, picture a string pulling up from the top of your head: tall hips, eyes on the horizon, quick feet. Do a 30-second check every kilometre.',
        why: `In your last run, steps per minute fell by ${drop} in the final third. Tired runners tend to slump at the hips and reach out with longer strides, so each landing hits harder. Running tall keeps your feet landing under you. The posture cue is standard coaching practice; the benefit of quicker steps is backed by the Wisconsin step-rate research.`,
        src: 'Coaching practice, supported by Heiderscheit BC et al., 2011.' });
    }
  }

  // 5. Start slower: last long run's HR rose a lot or pace faded
  if ((d.kind === 'long' || d.km >= 14) && lastSp && lastSp.length >= 8 && last.hr) {
    const half = Math.floor(lastSp.length / 2); const hr1 = lastSp.slice(0, half).reduce((s, x) => s + (x.hr || 0), 0) / half; const hr2 = lastSp.slice(half).reduce((s, x) => s + (x.hr || 0), 0) / (lastSp.length - half);
    if (hr2 - hr1 >= 8) add({ k: 'start', icon: 'gauge', score: 58, short: 'a slow first 3 km',
      title: 'First 3 km: slower than feels right',
      line: `Like warming up a car before you tow a trailer. Last long run your heart rate rose ${Math.round(hr2 - hr1)} beats from the first half to the second. A gentler start keeps more in the tank.`,
      why: 'Heart rate naturally drifts up during a long run as you warm up, sweat and use up fuel. Starting hot speeds that up. A slow first few kilometres is the simplest way to finish strong, and it is the same pacing that wins marathons.',
      src: 'Coaching practice; heart-rate drift research: Wingo JE et al., 2005.' });
  }

  // 6. Hills: club hill days, hill sprints, hilly easy runs
  if (d.hillSprints) add({ k: 'sprints', icon: 'mountain', score: 50, short: 'relaxed hill sprints',
    title: 'Hill sprints: fast but relaxed',
    line: '8–10 seconds up the steepest part, hard but smooth, then walk all the way down. Stop the set if your form falls apart. Quality over quantity.',
    why: 'Short hill sprints build leg power and running economy with very little fatigue, because each effort is too short to tire you out. The hill also makes it harder to overstride, so it is gentler on your legs than flat sprints.',
    src: 'Coaching practice for endurance runners.' });
  else if (/hill repeats|\bhills\b/i.test(d.title || '') && d.kind !== 'easy' || /hill repeats/i.test(d.title || '')) {
    // Hill repeats: which hill depends on the phase. Short and sharp builds power with little risk; the full climb is a harder, longer effort for later.
    const late = d.phase === 'Build' || d.phase === 'Peak';
    add({ k: 'reps', icon: 'mountain', score: 55, short: late ? 'the long hill today' : 'the short hill today',
      title: late ? 'Long hill or short? The long one.' : 'Long hill or short? The short one.',
      line: late
        ? 'Run the full climb at a strong, steady effort you could hold for the whole hill, about 7/10, not a sprint. Walk or jog all the way down. Two or three good climbs beat four ragged ones.'
        : `Use the short top section, about 30 seconds of running. Go hard, about 8/10, then walk all the way back down before the next one. Expect about ${Math.round(Math.max(10, (d.min || 35) - 15) / 2)} reps in the ${Math.max(10, (d.min || 35) - 15)} minutes. The full climb can wait for the Build phase.`,
      why: late
        ? 'Longer climbs keep you working hard for minutes at a time, which builds the strength and stamina you need late in a marathon. Your legs and tendons have had the base phase to get ready for it.'
        : 'Short, hard hill reps build leg power and running economy, and the full walk-down means every rep is good quality. Longer, harder climbs put more strain on calves and Achilles, so they come later, once the base phase has toughened them up.',
      src: 'Barnes et al. 2013, uphill interval training and running economy in trained runners; coaching practice for progressing rep length.' });
  }
  else if (d.hillyEasy || /\bhills\b/i.test(d.title || '')) add({ k: 'climb', icon: 'mountain', score: 45, short: 'easy on the climbs',
    title: 'Climbs: same effort, smaller steps',
    line: 'Change down a gear like on a bike: shorter, quicker steps up the hill, and let the pace drop. Keep your heart rate on target, not your speed.',
    why: 'Climbing costs far more energy for the same speed, so holding your flat pace uphill pushes your heart rate out of the easy zone. Shorter steps on a climb keep the effort steady and save your legs.',
    src: 'Coaching practice; effort-based pacing on hills.' });

  // 7. Readiness low
  if (ctx.readiness && ctx.readiness !== 'green') add({ k: 'ready', icon: 'battery-low', score: 85, short: 'an easier day',
    title: ctx.readiness === 'red' ? 'Recovery run only' : 'Ease off today',
    line: 'Your overnight heart-rate variability and sleep suggest you haven\'t fully recovered. Run 5 beats under your usual cap, or cut it short. A gentle run today beats a hard one you pay for all week.',
    why: 'Heart-rate variability (HRV) usually drops when your body is still recovering from training, stress, illness or alcohol. Studies where runners trained hard only on normal-HRV days found they improved at least as much as runners on a fixed plan.',
    src: 'Research: Kiviniemi AM et al., 2007; Vesterinen V et al., 2016.' });

  // 8. Long-run fuel reminder
  if (ctx.fuel) add({ k: 'fuel', icon: 'cookie', score: 35, short: 'early fuel',
    title: ctx.fuel.diy ? 'Sip from 20 minutes' : `First gel at ${ctx.fuel.first} minutes`,
    line: ctx.fuel.diy ? `Drink every 15 minutes from 20 minutes, even if you feel fine. Pack: ${ctx.fuel.what}.` : `Then one every ${ctx.fuel.every || ctx.fuel.first} minutes. Pack: ${ctx.fuel.what}.`,
    why: 'Your muscles store enough carbohydrate for roughly 90 minutes of running. Fuelling early tops it up before it runs low, so the last hour feels like the first. Long runs are also where your stomach learns to handle race-day fuel.',
    src: 'Research: Burke LM et al., J Sports Sci 2011 (carbohydrate guidelines).' });

  // Form cues: one per run, rotated so it doesn't nag. A knee niggle brings the forward-lean cue forward.
  const kneeSore = nig && /knee/i.test(nig[1].area || '');
  const FORM = {
    lean: { k: 'lean', icon: 'arrow-up', short: 'a slight forward lean',
      title: 'Hips over your feet, slight lean',
      line: 'Run tall, then tip forward a touch from the ankles, as if a hand is gently pushing between your shoulder blades. Hips stay over your feet, not sitting back.',
      why: 'In a lab study of 24 runners, a small forward lean of the upper body lowered the load on the kneecap joint, while running very upright raised it. The load shifts a little towards the hips instead, so keep it subtle: a lean, not a stoop.',
      src: 'Research: Teng HL, Powers CM, J Orthop Sports Phys Ther 2014.' },
    land: { k: 'land', icon: 'footprints', short: 'feet landing under you',
      title: 'Land under your hips',
      line: 'Don\'t change which part of your foot lands first. Just let it land close under your body, not reaching out in front, like stepping onto a moving walkway.',
      why: 'A 2020 review of 53 studies found no proof that switching to the forefoot cuts injuries or saves energy. It moves the load from your knees to your calves and Achilles, so the authors advised uninjured heel strikers not to switch. Reaching out in front is the habit worth fixing; quicker steps fix it naturally.',
      src: 'Research: Anderson LM et al., Sports Med 2020.' },
    arms: { k: 'arms', icon: 'wind', short: 'loose shoulders',
      title: 'Loose shoulders, relaxed arms',
      line: 'Drop your shoulders away from your ears, elbows bent about 90°, hands brushing your hips as they swing forward and back, not across your body. Hold them like you\'re carrying crisps you don\'t want to crush.',
      why: 'Your arms balance the twist of your legs. When researchers stopped runners swinging their arms, running cost more energy: 3% more even with the arms held relaxed behind the back. A loose, natural swing is the free option; tension in the shoulders just wastes energy.',
      src: 'Research: Arellano CJ, Kram R, J Exp Biol 2014.' },
    ankles: { k: 'ankles', icon: 'footprints', short: 'letting your ankles work',
      title: 'Let your ankles do their job',
      line: 'Don\'t try to stop your ankles rolling in. That inward roll is your foot\'s built-in shock absorber. Stronger calves and hips from your prehab are what keep it under control.',
      why: 'A Danish study followed 927 new runners for a year, all in neutral shoes. Runners whose feet rolled in were not injured more often than anyone else. Trying to block the movement on purpose can just move the stress somewhere else.',
      src: 'Research: Nielsen RO et al., Br J Sports Med 2014.' },
  };
  const shown = new Set(cues.map((c) => c.k));
  let order = ['lean', 'arms', 'land', 'ankles'].filter((k) => !(k === 'land' && shown.has('cad')) && !(k === 'lean' && shown.has('tall')));
  const dayN = Math.floor(Date.parse(t + 'T12:00:00Z') / 864e5);
  let formKey = order[dayN % order.length];
  if (kneeSore && order.includes('lean')) formKey = 'lean';
  add({ ...FORM[formKey], score: kneeSore && formKey === 'lean' ? 70 : 30 });

  cues.sort((a, b) => b.score - a.score);
  const top = cues.slice(0, 3);
  const headline = top.length >= 2 ? `Focus: ${top[0].short} and ${top[1].short}.` : `Focus: ${top[0].short}.`;
  return { headline: headline.charAt(0).toUpperCase() + headline.slice(1), cues: top };
}

// Strength-day focus: connect what the last run showed to the exercises in today's session.
export function buildStrengthFocus(ctx) {
  const { d, t } = ctx; const ex = d.strength?.ex || []; const cues = [];
  const has = (re, not) => [...new Set(ex.filter((e) => re.test(e.id + ' ' + e.name) && !(not && not.test(e.id + ' ' + e.name))).map((e) => e.name.replace(/^Arm finisher: /, '').replace(/\s*\(.*?\)/g, '').trim()))];
  const list = (names) => { const n = names.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0]; };
  const runs = (ctx.acts || []).filter((a) => a.type === 'run' && a.km >= 2 && a.date < t && ctx.daysBetween(a.date, t) <= 4).sort((a, b) => b.date.localeCompare(a.date));
  const last = runs[0]; const sp = last ? ctx.splits(last.id) : null;
  const when = last ? (ctx.daysBetween(last.date, t) === 1 ? 'Yesterday' : `On ${ctx.fmtDate(last.date, { weekday: 'long' })}`) : null;
  // What the last run showed
  let cadDrop = 0;
  if (sp && sp.length >= 5) { const full = sp.filter((x) => x.d >= 0.9 && x.cad); const n = Math.max(2, Math.floor(full.length / 3)); if (full.length >= 4) cadDrop = Math.round(full.slice(0, n).reduce((s, x) => s + x.cad, 0) / n - full.slice(-n).reduce((s, x) => s + x.cad, 0) / n); }
  const hilly = last && (last.gain || 0) / last.km >= 9;
  const nig = Object.entries(ctx.niggles || {}).filter(([dt, n]) => n.pain >= 2 && ctx.daysBetween(dt, t) <= 10).sort((a, b) => b[0].localeCompare(a[0]))[0];
  const knee = nig && /knee/i.test(nig[1].area || '');

  const calves = has(/calf|soleus|tib/i), single = has(/step-down|split|bulgarian|single-leg|step-up|lunge/i, /calf/i), big = has(/goblet-squat|swing|deadlift|rdl/i), upper = has(/row|press|push-up|pull/i);
  if (cadDrop >= 4 && calves.length) cues.push({ k: 'cad', icon: 'footprints', score: 80,
    title: `${list(calves)}: springier steps when tired`,
    line: `${when} your steps slowed by ${cadDrop} a minute near the end. Strong calves keep you springing off the ground when you're tired, instead of shuffling. Slow on the way down, 2 seconds.`,
    why: 'Your calves absorb and return more force than any other muscle with every step, several times your body weight. When they tire, steps get longer and heavier. Calf strength is a staple of runner strength programmes, and strength training in general has been shown to improve running economy: the same pace costs less energy.',
    src: 'Research: Balsalobre-Fernández C et al., J Strength Cond Res 2016 (strength and running economy). Calf focus: coaching practice.' });
  if (knee && single.length) cues.push({ k: 'knee', icon: 'triangle-alert', score: 85,
    title: `${list(single.slice(0, 2))}: look after the ${nig[1].area.toLowerCase()}`,
    line: `You logged it at ${nig[1].pain}/10. Go slow and controlled, knee tracking over your middle toes. A little discomfort (up to 3/10) is fine; sharp pain means skip that exercise today.`,
    why: 'For runner\'s knee, the best-supported treatment is strengthening both the hips and the knees. Controlled single-leg work teaches the knee to track straight under load, which takes pressure off the kneecap joint.',
    src: 'Research: Crossley KM et al., Br J Sports Med 2016 (patellofemoral pain consensus).' });
  if (hilly && single.length && !knee) cues.push({ k: 'hills', icon: 'mountain', score: 70,
    title: `${list(single.slice(0, 2))}: built for the hills`,
    line: `${when}'s run had ${last.gain} m of climbing. Single-leg work is running in slow motion: every climb and descent is one leg at a time. Lower slowly; downhills are where your quads take the hammering.`,
    why: 'Running downhill makes your quads work while lengthening, which causes most of the next-day soreness after hilly runs. Slow, controlled lowering in the gym builds tolerance to exactly that, which matters for a course like Two Bays.',
    src: 'Coaching practice; eccentric loading is a well-established way to reduce exercise-induced muscle soreness.' });
  if (big.length) cues.push({ k: 'econ', icon: 'gauge', score: 55,
    title: `${list(big.slice(0, 2))}: cheaper kilometres`,
    line: 'Heavy, strong leg work makes each stride cost less energy. Same pace, lower heart rate, more left for the last 10 km.',
    why: 'In trained runners, strength training 2–3 times a week for 8–12 weeks improved running economy, and a 2024 review found heavier loads gave the biggest benefit.',
    src: 'Research: Balsalobre-Fernández C et al., 2016; Llanos-Lagos C et al., Sports Med 2024.' });
  if (upper.length && !big.length) cues.push({ k: 'upper', icon: 'arrow-up', score: 50,
    title: `${list(upper.slice(0, 2))}: holding your form late`,
    line: 'A strong upper back keeps you tall when you tire, and a relaxed, powerful arm swing balances your legs.',
    why: 'Your arms counter the twist of your legs, and running without an arm swing costs more energy. Upper-back strength helps you hold posture deep into a long run; that part is coaching practice.',
    src: 'Research: Arellano CJ, Kram R, J Exp Biol 2014 (arm swing). Posture: coaching practice.' });
  cues.push({ k: 'effort', icon: 'sparkles', score: 40,
    title: 'Make the last 2 reps hard',
    line: d.express ? 'Short session, so every set counts: pick a weight where the last 2 reps are a real effort.' : 'Stop each set with 2–3 reps left in the tank, but no more. Easy sets don\'t build anything.',
    why: 'How hard each set is matters more than how many you do. Research on minimum training doses found strength holds up with very few sets, as long as the effort stays high.',
    src: 'Research: Spiering BA et al., J Strength Cond Res 2021.' });
  cues.sort((a, b) => b.score - a.score);
  const top = cues.slice(0, 3);
  const headline = top[0].k === 'cad' ? `${when} your steps slowed late. Today's calf work helps with that.` : top[0].k === 'knee' ? 'Strong hips and knees today: slow and controlled.' : top[0].k === 'hills' ? `${when}'s hills, today's legs.` : 'Slow on the way down. Every rep counts.';
  return { headline, cues: top };
}
