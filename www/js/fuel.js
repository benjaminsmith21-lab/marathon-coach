// Fuelling guidance per session. opts.fasted = usually trains on coffee/nothing; opts.raceKm = main race distance.
// General sports-nutrition guidance, not medical advice.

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
      ['During', 'From 30 min, every 30–35 min', 'A gel with water at aid stations, aiming for 45–60 g of carbs an hour.', 'You only store enough fast fuel for roughly 90 minutes of running. Steady top-ups from early on are what stop the wall at 30 km.'],
      ['After', 'Within an hour', 'Whatever you fancy, with plenty of fluid. Celebrate.', 'Recovery starts now, and so does the birthday.'],
    ],
  };
  if (k === 'long' || isB || (k === 'race' && isB) || km >= 14) {
    const trail = /Trail/.test(d.title) || isB;
    return {
      title: 'Long-run fuel', short: ['Toast + banana 2 h out. Gels at 45 min.', 'Shake or choc milk now, then a meal.'],
      rows: [
        ['Before', '1.5–2 h before', `Toast with honey and a banana (60–80 g of carbs)${coffee}.`, 'Race morning needs breakfast, so long runs are where you train your stomach for it. Start now and it will be routine by March.'],
        ['During', 'From 45 min, every 30–40 min', `A gel and a few mouthfuls of water${trail ? ', and carry fluids on the trails' : ''}. Over 25 km, aim for 45–60 g of carbs an hour.`, 'Fuelling early stops the late-run fade. Practise with the gels you\'ll race with (check the pack: most have 20–30 g of carbs).'],
        ['After', 'Within 30–60 min', 'Carbs and protein: a protein shake or chocolate milk with a banana, then a proper meal.', 'This is your best window to refill fuel stores and start muscle repair. Don\'t cut calories on long-run days.'],
      ],
    };
  }
  if (['quality', 'mp'].includes(k) || /hill/i.test(d.title || '')) return {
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
