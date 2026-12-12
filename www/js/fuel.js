// Fuelling guidance per session. opts.fasted = usually trains on coffee/nothing; opts.raceKm = main race distance.
// General sports-nutrition guidance, not medical advice.

// Two-bottle DIY setup: one strong drink, one water; alternating sips mixes to roughly 6–8% in the stomach
// The drink recipe follows the sugar per bottle set in Settings (a level tablespoon of sugar is about 12.5 g)
export const drinkRecipe = (g = DRINK_G) => { const tb = Math.round(g / 12.5 * 2) / 2; return `450 ml water + ${g} g sugar (about ${String(tb).replace('.5', '½')} tbsp) + ¼ tsp salt + a squeeze of lemon`; };
export const DIY_DRINK = drinkRecipe(55);
// Caffeine: ~3 mg/kg (ISSN 2021: 3–6 mg/kg works; ~2 mg/kg may too). Owner's usual: 300 ml filter coffee ≈ 120 mg
// (brewed specialty coffee averages ~40 mg/100 ml but varies a lot). Top-up rounded to 100 mg tablets.
export const COFFEE_MG = 120;
export function caffeinePlan(weightKg) {
  // Tablets are 100 mg (No-Doz). Label: one tablet at a time, at least 3 hours apart, swallowed with water.
  const w = +weightKg || 0;
  const target = w ? Math.round(w * 3) : COFFEE_MG + 100;
  let tabs = Math.min(2, Math.max(1, Math.round((target - COFFEE_MG) / 100)));
  if (w && COFFEE_MG + tabs * 100 > w * 6) tabs = Math.max(0, Math.floor((w * 6 - COFFEE_MG) / 100));
  const total = COFFEE_MG + tabs * 100;
  const per = w ? ` That's about ${Math.round(total / w * 10) / 10} mg per kg, in the range shown to help endurance.` : '';
  const text = tabs === 2
    ? `1 caffeine tablet with your usual 300 ml coffee about 60 min before the start, then a second tablet 3 hours later (about 2 h into the run). Swallow each with a mouthful of water.${per}`
    : tabs === 1 ? `Your usual 300 ml coffee about 60 min before, then 1 caffeine tablet around halfway, swallowed with a mouthful of water.${per}`
      : `Your usual 300 ml coffee about 60 min before is enough.${per}`;
  return { coffee: COFFEE_MG, tabs, top: tabs * 100, pre: tabs === 2 ? 100 : 0, total, text };
}

// How much to carry and when to take it on a long run. setup: { carry: 'vest'|'none', fuel: 'gels'|'diy' }, gelG = carbs per gel
export const DRINK_G = 55;
export function longRunFuel(durSec, setup = {}, gelG = 25, drinkG = DRINK_G) {
  const T = durSec / 60; if (T < 75) return null;
  const rate = T > 150 ? 60 : 50; // g/h: inside the 30–60 g/h guideline; 60 for runs over 2.5 h
  const carbs = Math.round(rate * Math.max(0, T - 45) / 60 / 5) * 5; // from ~30 min to ~15 min before the end
  if (setup.fuel === 'diy' && setup.carry !== 'none') {
    const drinkMin = Math.round(drinkG / rate * 60);
    const gels = Math.max(0, Math.ceil((carbs - drinkG) / gelG));
    const every = Math.round(gelG / rate * 60 / 5) * 5;
    return { diy: true, carbs, rate, gels, drinkMin, every, first: 20,
      what: `1 drink bottle + 1 bottle of water${gels ? ` + ${gels} gel${gels > 1 ? 's' : ''} (+1 spare)` : ''}`,
      how: `From 20 min, every 15 min: a few mouthfuls of drink, then water. The drink lasts about ${drinkMin} min.${gels ? ` Then a gel every ${every} min.` : ''}`,
      water: 'The water bottle covers you; refill it if it\'s hot.' };
  }
  const gels = Math.max(1, Math.round(carbs / gelG));
  const first = 35; const every = gels > 1 ? Math.max(20, Math.min(40, Math.round((T - 20 - first) / (gels - 1) / 5) * 5)) : 0;
  return { diy: false, carbs, rate, gels, first, every,
    what: `${gels} gel${gels > 1 ? 's' : ''} (+1 spare)`,
    how: `First gel at ${first} min${gels > 1 ? `, then every ${every} min` : ''}, each with a few mouthfuls of water.`,
    water: setup.carry === 'none' ? 'No vest: plan the route past a tap or your car every 40–50 min.' : 'Carry a 450 ml bottle of water, more if it\'s hot.' };
}
export function fuelPlan(d, weightKg = 100, opts = {}) {
  const fasted = opts.fasted !== false; const rk = +opts.raceKm || 42.195;
  const coffee = fasted ? ', plus your black coffee' : '';
  const protein = weightKg ? Math.round(weightKg * 1.8 / 5) * 5 : null; // ~1.8 g/kg/day
  const P = protein ? `Aim for about ${protein} g protein across the day (roughly ${Math.round(protein / 4 / 5) * 5} g at each of 4 meals).` : 'Aim for protein at every meal: about 1.6–2 g per kg of body weight across the day.';
  const meal = protein ? `${Math.round(protein / 4 / 5) * 5} g` : '25–40 g';
  if (!d) return null;
  const km = d.km || 0;
  const k = d.kind;
  const isB = /^B RACE/.test(d.title || '');

  if (k === 'race' && !isB && rk < 15) return {
    title: 'Race-day fuel', short: ['Light breakfast 2–3 h out. No gels needed.', 'Eat anything. You earned it.'],
    rows: [
      ['Before', '2–3 h before the start', 'A light, familiar breakfast: toast with honey or a banana, plus water.', 'A 10 km race is short enough that your stored fuel covers it. Breakfast just stops you feeling flat.'],
      ['During', 'Water only', 'Sip at the aid station if it\'s hot. No gels needed.', 'You won\'t run out of fuel in under an hour or so.'],
      ['After', 'Within an hour', 'Whatever you fancy, with plenty of fluid.', 'Recovery starts now.'],
    ],
  };
  if (k === 'race' && !isB && rk < 30) return {
    title: 'Race-day fuel', short: ['Carb breakfast 2–3 h out. Gel at ~45 min.', 'Eat anything. You earned it.'],
    rows: [
      ['Before', '2–3 h before the start', 'Toast or a bagel with honey, a banana, and water (around 80–100 g of carbs).', 'Use exactly what you practised on long runs. Nothing new on race day.'],
      ['During', 'Around 45 min, then every 30–40 min', 'A gel with water. One or two is usually enough for a half.', 'A half marathon sits right at the edge of your stored fuel. A gel or two keeps the last 5 km strong.'],
      ['After', 'Within an hour', 'Whatever you fancy, with plenty of fluid. Celebrate.', 'Recovery starts now.'],
    ],
  };
  if (k === 'race' && !isB) return {
    title: 'Race-day fuel', short: ['Carbs 3 h out. Gel every 30 min.', 'Eat anything. You earned it.'],
    rows: [
      ['Before', '2.5–3 h before the start', `A big carb breakfast: 2 slices of toast or a bagel with honey and jam, a banana, and a sports drink (around 150 g of carbs). ${fasted ? 'Your usual black coffee about an hour before.' : 'Coffee about an hour before if you usually have it.'}`, 'Muscle fuel stores top up overnight; breakfast refills the liver. Use exactly what you practised on long runs. Nothing new on race day.'],
      ['During', 'From 30 min, every 30–35 min', `A gel with water at aid stations, aiming for 45–60 g of carbs an hour. Caffeine, if you've rehearsed it: ${caffeinePlan(weightKg).text}`, 'You only store enough fast fuel for roughly 90 minutes of running. Steady top-ups from early on are what stop the wall at 30 km.'],
      ['After', 'Within an hour', 'Whatever you fancy, with plenty of fluid. Celebrate.', 'Recovery starts now, and so does the birthday.'],
    ],
  };
  if (k === 'long' || isB || (k === 'race' && isB) || km >= 14) {
    const setup = opts.setup || { carry: 'vest', fuel: opts.fuelStyle };
    const gelG = +opts.gelG || 25;
    const dur = km * (opts.longPace || 420);
    const f = longRunFuel(dur, setup, gelG, opts.drinkG || DRINK_G);
    const caf = caffeinePlan(weightKg);
    const rows = [
      ['Before', '1.5–2 h before', `Toast with honey and a banana (60–80 g of carbs)${coffee}.`, 'Race morning needs breakfast, so long runs are where you train your stomach for it.'],
      ...(f ? [
        ['Pack', f.what, f.diy ? `Drink bottle: ${drinkRecipe(opts.drinkG || DRINK_G)}. Second bottle: plain water.${f.gels ? ` Gels: ${gelG} g of carbs each.` : ''}` : `${gelG} g of carbs each, about ${f.carbs} g in total.`, `About ${f.rate} g of carbs an hour, the range that keeps the late-run fade away.${setup.race ? ` Set up like ${setup.race}${setup.carry === 'none' ? ' (no vest)' : ' (vest)'}.` : ''}`],
        ['During', f.diy ? 'From 20 min' : `From ${f.first} min`, `${f.how} ${f.water}`, f.diy ? 'Chased with water, the strong drink mixes to about 6–8% in your stomach: the range that empties fast without sloshing.' : 'Fuelling early stops the late-run fade. Use the gels you\'ll race with.'],
      ] : [['During', 'Water only', 'Under about 75 minutes your stored fuel covers it. Carry water if it\'s warm.', 'Save the gels for the long ones.']]),
      ...(opts.rehearsal ? [['Rehearse', 'Race rehearsal: this run', `Run it exactly like race day, including caffeine: ${caf.text}`, 'Nothing new on race day. Your gut and your heart rate both need a trial run.']] : []),
      ['After', 'Within 30–60 min', 'Carbs and protein: a protein shake or chocolate milk with a banana, then a proper meal.', 'Refill fuel stores and start muscle repair. Don\'t cut calories on long-run days.'],
    ];
    return { title: 'Long-run fuel', short: ['Toast + banana 2 h out. ' + (!f ? 'Water only.' : f.diy ? `Drink from 20 min${f.gels ? `, then ${f.gels} gel${f.gels > 1 ? 's' : ''}` : ''}.` : `${f.gels} gels, first at ${f.first} min.`), 'Shake or choc milk now, then a meal.'], rows, plan: f };
  }

  if (['quality', 'mp'].includes(k) || /hill repeats|\bhills\b/i.test(d.title || '')) return {
    title: 'Fuel for a hard session', short: ['Banana + coffee 30–60 min out.', 'Protein + carbs within the hour.'],
    rows: [
      ['Before', '30–60 min before', 'Your coffee and something small: a banana, or a slice of toast with honey (25–30 g of carbs).', 'Hard efforts burn carbohydrate fast. A little fuel lets you hit the session properly; running hard on empty feels harder and recovers worse.'],
      ['After', 'Within an hour', 'Protein and carbs: eggs on toast, or Greek yoghurt with oats and fruit.', 'Hard days are the days to eat well. ' + P],
    ],
  };
  if (km > 0) return {
    title: 'Fuel for an easy run', short: [!fasted ? 'Light snack if you like, or nothing.' : km <= 10 ? 'Coffee is enough. Fasted is fine.' : 'Coffee. Banana if you feel flat.', 'Protein breakfast within 2 h.'],
    rows: [
      ['Before', 'Optional', !fasted ? 'Your usual light breakfast or a banana is fine. Leave 30–60 min before you run.' : km <= 10 ? 'Black coffee and water is enough. Running fasted is fine.' : 'Coffee, plus a banana if you feel flat.', 'Short easy runs run mostly on fat, so they don\'t need fuel, and fasted easy running suits your fat-loss goal.'],
      ['After', 'Within 1–2 h', 'A protein-led breakfast: 3 eggs on toast, or Greek yoghurt with fruit and oats.', 'Going all morning without food after a run is where afternoon snacking starts. ' + P],
    ],
  };
  if (k === 'strength' || d.strength) return {
    title: 'Fuel for strength day', short: [fasted ? 'Coffee is enough before.' : 'Normal meal 1–2 h before is ideal.', `${meal} protein within 2 h.`],
    rows: [
      ['Before', 'Optional', fasted ? 'Coffee is fine. Lifting fasted is OK for you, but eat if you feel weak.' : 'A normal meal 1–2 hours before, or a small snack if it\'s been longer.', 'Strength sessions are short enough that you won\'t run out of fuel.'],
      ['After', 'Within 2 h', `A protein-heavy meal, around ${meal}: chicken, eggs, Greek yoghurt or a shake.`, 'Protein after lifting is what turns the session into muscle. ' + P],
    ],
  };
  return {
    title: 'Rest-day eating', short: [protein ? `${protein} g protein across the day.` : 'Protein at every meal.', protein ? `${protein} g protein across the day.` : 'Protein at every meal.'],
    rows: [['All day', 'Protein at every meal', P, 'Rest days are the easiest days to eat a little less, because training doesn\'t need the fuel. Keep protein high so you lose fat, not muscle.']],
  };
}
