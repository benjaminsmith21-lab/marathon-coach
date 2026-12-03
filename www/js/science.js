// "How this app works": the science behind the design, in plain English (written close to ASD-STE100:
// short sentences, active voice, one idea per sentence). Every number here comes from the source listed under it.
// Evidence labels: strong = several trials or a meta-analysis; good = one or two solid studies; practice = common coaching practice, not tested directly.

export const SCIENCE = {
  intro: [
    'This app is a running coach. It makes a training plan for your race. It reads your runs from Garmin. Then it changes the plan when your body or your life changes.',
    'Running is the centre. {LIST} are there for one reason: to get you to the start line healthy and to the finish line strong.',
    'Each decision in the app comes from research or from common coaching practice. This page tells you which is which. When the science is strong, we say so. When it is only good practice, we say that too.',
    'The story starts with a problem.',
  ],
  chapters: [
    {
      t: 'Two things stop most runners',
      ev: 'good',
      p: [
        'Injury stops many runners before race day. In a 2025 study, researchers followed 5,205 adult runners for 18 months. They used data from Garmin watches. During that time, 35% of the runners got an overuse injury.',
        'The second problem happens during the race. Runners call it "hitting the wall". The body runs low on its stored fuel and the runner slows down a lot. A study of almost 2 million marathon results found this slow-down in 28% of men and 17% of women.',
        'So the app has two jobs. Job 1: get you to the start line without injury. Job 2: get you to the finish line without the wall. Every chapter below does one of these jobs.',
      ],
      app: 'The plan, the strength work, the heart rate limits and the fuel advice all aim at these two problems.',
      src: ['Frandsen JSB et al. How much running is too much? Br J Sports Med 2025;59:1203–1210.', 'Smyth B. How recreational marathon runners hit the wall. PLOS One 2021;16(5):e0251513.'],
    },
    {
      t: 'Most of your running is easy',
      ev: 'strong',
      p: [
        'Researchers studied how the best endurance athletes in the world train. They looked at runners, cyclists, rowers and skiers. The pattern was almost the same in all sports. About 80% of training was at low intensity. Only about 20% was hard.',
        'Is this only for professionals? A Spanish study tested it. Twelve trained runners did 5 months of training. One group did more easy running. The other group did more running at a medium-hard effort. The easy group improved more: 157 seconds faster over 10.4 km, against 121.5 seconds for the other group.',
        'Why does easy running work? You can do a lot of it without getting tired for the next day. Easy running builds your aerobic engine: the system that uses oxygen to make energy. A marathon uses this system for almost all of the race.',
        'The problem is that "easy" feels too slow. Most runners run their easy days too fast. Then they are tired on their hard days. This is why the app uses heart rate, not pace, for easy days.',
      ],
      app: 'The app sets an easy heart rate limit at about three quarters of your maximum heart rate (77%), or at the number you set yourself. This is an estimate of the top of the low-intensity zone. Only a laboratory test can find your exact number. The coach tells you when you go over the limit, and the debrief shows how much of the run was above it.',
      src: ['Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform 2010;5(3):276–291.', 'Stöggl TL, Sperlich B. The training intensity distribution among well-trained and elite endurance athletes. Front Physiol 2015;6:295.', 'Esteve-Lanao J et al. Impact of training intensity distribution on performance in endurance athletes. J Strength Cond Res 2007;21(3):943–949.'],
    },
    {
      t: 'Your heart rate numbers',
      ev: 'good',
      p: [
        'Heart rate limits only work if your maximum heart rate is correct. Many people use the formula "220 minus age". A large study of 18,712 people found a better formula: 208 minus 0.7 × age.',
        'But formulas have errors. For one person, the result can be wrong by about 10 beats per minute. That is a big error for an easy run.',
        'Heat also changes heart rate. When you are hot, your body sends blood to your skin to cool you. Your heart must beat faster to do this. In one study, heart rate went up 16 beats per minute during 30 minutes of exercise in the heat. The effort stayed the same.',
      ],
      app: 'The app uses your real maximum heart rate first, from your settings or your watch. It uses the formula only if it has nothing better. On hot days, the coach tells you to keep your heart rate on target and let your pace go slower.',
      src: ['Tanaka H et al. Age-predicted maximal heart rate revisited. J Am Coll Cardiol 2001;37(1):153–156.', 'Lafrenz AJ et al. Effect of ambient temperature on cardiovascular drift and maximal oxygen uptake. Med Sci Sports Exerc 2008. (University of Georgia study, 10 trained men, 35 °C against 22 °C.)'],
    },
    {
      t: 'The long run grows slowly',
      ev: 'good',
      p: [
        'For many years, runners followed the "10% rule": do not add more than 10% to your weekly distance. A 2008 study tested this rule with 532 new runners. The 10% group got injured just as often as the normal group. So the weekly rule alone did not protect them.',
        'In 2025, a much bigger study found a better signal. It looked at 588,071 runs. The danger was a single run that was much longer than usual. When one run was more than 10% longer than the longest run of the last 30 days, the injury rate went up.',
        'The numbers were clear. A run 10–30% longer than normal increased the injury rate by 64%. A run more than twice as long increased it by 128%.',
        'This changes how a plan must grow. The long run is the run most likely to make a spike. So the long run must grow in small steps.',
      ],
      app: 'No long run in your plan is more than 10% longer than the longest run of the 4 weeks before it. The weekly total grows by 7% or 5 km at most. Every fourth week is lighter, so your body can catch up. Every week also has at least one full rest day, because tendons rebuild over the 1–3 days after hard loading. The lighter week is common coaching practice; research has not tested it directly. A race can be longer than your recent runs. When it is, the app makes the weeks around the race easier.',
      src: ['Buist I et al. No effect of a graded training program on the number of running-related injuries in novice runners. Am J Sports Med 2008;36(1):33–39.', 'Frandsen JSB et al. How much running is too much? Br J Sports Med 2025;59:1203–1210.', 'Magnusson SP et al. The pathogenesis of tendinopathy: balancing the response to loading. Nat Rev Rheumatol 2010;6:262–268.'],
    },
    {
      t: 'Strength work protects you',
      ev: 'strong',
      p: [
        'A 2014 review combined many controlled trials of exercise programmes that prevent sports injuries. Strength training gave the best result. It reduced injuries to less than one third. Stretching gave no protection. These trials covered many sports, not only running.',
        'Strength also makes you a better runner. A 2016 review looked at trained middle- and long-distance runners. Strength training 2–3 times a week for 8–12 weeks improved running economy. Running economy is how much energy you use at a given speed. Better economy means the same pace costs you less.',
        'A 2024 review found that heavy weights and jumping exercises gave the best improvements. Moderate weights and static holds did not improve economy.',
      ],
      app: 'Your plan has 2–3 strength sessions each week. The weights go up when the sets feel easy. Leg sessions do not go next to your long run, so your legs are fresh for it. The short prehab routine after easy runs works your calves, hips and feet. That routine is coaching practice built on the strength research above.',
      src: ['Lauersen JB et al. The effectiveness of exercise interventions to prevent sports injuries. Br J Sports Med 2014;48(11):871–877.', 'Balsalobre-Fernández C et al. Effects of strength training on running economy in highly trained runners. J Strength Cond Res 2016;30(8):2361–2368.', 'Llanos-Lagos C et al. Effect of strength training programs in middle- and long-distance runners\' economy at different running speeds. Sports Med 2024.'],
    },
    {
      t: 'Shorter, quicker steps',
      ev: 'good',
      p: [
        'Cadence is the number of steps you take each minute. A study at the University of Wisconsin tested 45 runners on a treadmill. The runners kept the same speed but changed their step rate.',
        'With 5% more steps per minute, the knee absorbed less energy with each step. With 10% more, the hip did too. A later study found that 10% more steps reduced the force on the kneecap joint by 14%.',
        'The same researchers warned that a big change is hard to keep. Small changes are easier to learn.',
      ],
      app: 'The app finds your normal cadence from your Garmin runs. Then it raises your target by 1 step per minute every 10 days. The maximum target is 162. The debrief also tells you when your cadence drops late in a run, because that is when your form gets tired.',
      src: ['Heiderscheit BC et al. Effects of step rate manipulation on joint mechanics during running. Med Sci Sports Exerc 2011;43(2):296–302.', 'Lenhart RL et al. Increasing running step rate reduces patellofemoral joint forces. Med Sci Sports Exerc 2014.'],
    },
    {
      t: 'Fuel beats the wall',
      ev: 'strong',
      p: [
        'Your muscles store carbohydrate as glycogen. It is your fastest fuel. When it runs low late in a race, you slow down. This is the wall from the first chapter.',
        'You can stop this in two ways. First, fill your stores before the race. Second, add fuel during the race.',
        'Before the race: sports nutrition experts advise 10–12 g of carbohydrate per kg of body weight each day for 36–48 hours. Another expert group gives a range of 8–12 g. This is a lot of food.',
        'During the race: the advice for long events is 30–60 g of carbohydrate per hour. For events longer than 2.5 hours, up to 90 g per hour can help.',
        'Caffeine helps endurance too. An expert review found benefits at 3–6 mg per kg of body weight. Lower doses, from about 2 mg per kg, can also work. Very high doses, around 9 mg per kg, cause more side effects.',
        'Protein helps your muscles repair and grow. A review of 49 studies found that the benefit stops increasing above about 1.6 g per kg of body weight each day.',
      ],
      app: 'The app asks for 8 g of carbohydrate per kg in the 2 days before a marathon. This is the bottom of the expert range, because more is very hard to eat. During long runs and races, it plans 45–60 g of carbohydrate per hour. It tells you to practise your race fuel on long runs, so your stomach knows it on race day. Caffeine advice is a small dose and only if you have tried it in training. The daily protein target is about 1.8 g per kg.',
      src: ['Burke LM et al. Carbohydrates for training and competition. J Sports Sci 2011;29 Suppl 1:S17–27.', 'Kerksick CM et al. ISSN exercise & sports nutrition review update. J Int Soc Sports Nutr 2018.', 'Guest NS et al. ISSN position stand: caffeine and exercise performance. J Int Soc Sports Nutr 2021;18:1.', 'Morton RW et al. Protein supplementation and resistance training. Br J Sports Med 2018;52(6):376–384.'],
    },
    {
      t: 'Your body tells you when to go easy',
      ev: 'good',
      p: [
        'Heart rate variability (HRV) is the small change in time between heartbeats. Your watch measures it while you sleep. When your body is still recovering, HRV usually goes down.',
        'Two studies tested training with HRV. Runners did hard sessions only when their morning HRV was normal. On low-HRV days, they ran easy or rested. The HRV groups improved at least as much as groups with a fixed plan, and in some measures more.',
        'Alcohol has a large effect on recovery. A Finnish study measured 4,098 workers during sleep. After low, moderate and high alcohol intake, their recovery score fell by 9, 24 and 39 percentage points. Fit people were affected as much as unfit people.',
      ],
      app: 'Each morning, the app looks at your HRV and sleep from Garmin. When they are low, it shows "Go easier today" and tells you how to change the session. The drinks log helps you see the link between a night out and your next run.',
      src: ['Kiviniemi AM et al. Endurance training guided individually by daily heart rate variability measurements. Eur J Appl Physiol 2007;101(6):743–751.', 'Vesterinen V et al. Individual endurance training prescription with heart rate variability. Med Sci Sports Exerc 2016;48(7):1347–1354.', 'Pietilä J et al. Acute effect of alcohol intake on cardiovascular autonomic regulation during the first hours of sleep. JMIR Ment Health 2018;5(1):e23.'],
    },
    {
      t: 'Less running before race day',
      ev: 'strong',
      p: [
        'Before a race, you run less. This is called the taper. It lets your body recover from months of work, but it keeps your fitness.',
        'A 2007 review combined 27 studies of athletes. The best result came from a 2-week taper. Athletes cut their training volume by 41–60%. They did not reduce how hard or how often they trained. A 2023 review of endurance athletes found that tapers of up to 3 weeks also worked.',
        'A good taper usually improves performance by about 2–3%. In a 4:20 marathon, 2% is more than 5 minutes.',
      ],
      app: 'For a marathon plan of 12 weeks or more, your taper lasts 3 weeks. Weekly distance goes down to about 75%, then 58%, then 40% of your biggest week. You keep some quicker running, so your legs stay sharp.',
      src: ['Bosquet L et al. Effects of tapering on performance: a meta-analysis. Med Sci Sports Exerc 2007;39(8):1358–1365.', 'Wang Z et al. Effects of tapering on performance in endurance athletes. PLOS One 2023;18(5):e0282838.'],
    },
    {
      t: 'Predicting your race time',
      ev: 'practice',
      p: [
        'In 1981, an engineer called Peter Riegel studied world records. He found a simple formula. It connects your time at one distance to your time at a longer distance.',
        'The formula came from world-record runners. Most people slow down more than world-record runners over long distances, especially in their first marathon.',
      ],
      app: 'The app finds your recent races in your Garmin data and uses Riegel\'s formula on them. It adds extra time for a first marathon. It does not use hilly runs, because hills make the result wrong. The prediction is a guide, not a promise.',
      src: ['Riegel PS. Athletic records and human endurance. American Scientist 1981;69(3):285–290.'],
    },
    {
      t: 'Reading your run afterwards',
      ev: 'practice',
      p: [
        'During a long run, your heart rate slowly goes up even at the same pace. Scientists call this cardiovascular drift. It is larger in the heat.',
        'Coaches compare your heart rate and pace in the first half and the second half of a run. If heart rate goes up more than about 5% for the same pace, the run was near the edge of your current endurance. This 5% line is a coaching rule, not a laboratory standard.',
      ],
      app: 'The run debrief uses your Garmin splits to show drift, pacing, hills and cadence. It compares the run with a similar run from a few weeks before. It gives you one thing to do better next time.',
      src: ['Wingo JE et al. Cardiovascular drift is related to reduced maximal oxygen uptake during heat stress. Med Sci Sports Exerc 2005.'],
    },
    {
      t: 'Periods, perimenopause and training', who: 'f',
      ev: 'good',
      p: [
        'Some apps plan hard sessions around the menstrual cycle. The research does not support this. A 2020 review combined 78 studies. On average, performance was only very slightly lower in the first days of a period. The difference between women was much bigger than the difference between phases. The authors said general rules cannot be made.',
        'In perimenopause, cycles become irregular. A plan based on cycle phase would be based on dates you cannot predict.',
        'Strength training is a different story. Bone loss speeds up when oestrogen falls. In the LIFTMOR trial, women after menopause with low bone mass did heavy lifting and impact training twice a week for 8 months. Their bone density at the spine and hip improved. The control group lost bone.',
      ],
      app: 'Women who choose to can log symptoms in the morning check-in. On a rough morning before a hard session, the coach offers an easy run instead. You decide. In perimenopause and after menopause, the strength sessions explain the bone benefit, and the sleep warning comes one night sooner. Heavy periods logged on 3 or more days in 2 months bring a prompt to ask your GP about an iron test.',
      src: ['McNulty KL et al. The effects of menstrual cycle phase on exercise performance in eumenorrheic women. Sports Med 2020;50:1813–1827.', 'Watson SL et al. High-intensity resistance and impact training improves bone mineral density and physical function in postmenopausal women with osteopenia and osteoporosis: the LIFTMOR randomized controlled trial. J Bone Miner Res 2018;33:211–220.'],
    },
    {
      t: 'Leaks when running', who: 'f',
      ev: 'strong',
      p: [
        'Many women leak urine when they run, cough or jump. In one survey at a marathon, about 3 in 10 women runners said they had leaks. Half of those leaked during the run itself, often near the end, when the muscles are tired. Giving birth is one of the biggest risk factors.',
        'It is very treatable. A Cochrane review combined 31 trials with 1,817 women. Women with stress leaks who did pelvic floor muscle training were about eight times more likely to report being cured than women who did not. Most programmes ran for about 12 weeks.',
        'Technique matters. Many women squeeze the wrong way from written instructions alone. Some women have muscles that are too tight, not too weak. A pelvic health physio can check this in one visit.',
      ],
      app: 'If you tick "Leaks when running or jumping" in Settings, the app first suggests a pelvic health physio. Then it adds a 5-minute daily pelvic floor routine, a breathing cue on heavy lifts, and low-impact swaps for hops and skipping. After each run you can log leaks. Hops and skipping come back after 3 leak-free runs in a row.',
      src: ['Dumoulin C, Cacciari LP, Hay-Smith EJC. Pelvic floor muscle training versus no treatment for urinary incontinence in women. Cochrane Database Syst Rev 2018;CD005654.', 'Prog Urol 2015;25(11):636–641 (urinary incontinence in 517 female marathon and relay runners).'],
    },
  ],
  limits: [
    'This app is not a doctor or a physiotherapist. It cannot examine you.',
    'Research shows what works for most people in a study. You are one person. Your body can respond differently.',
    'If pain changes how you run, or it gets worse during a run, stop. If pain does not get better in a few days, see a physiotherapist.',
  ],
};

// sex: 'm' hides the chapters that only apply to women (periods, perimenopause, pelvic floor)
export function scienceHtml(esc, sex = '') {
  const chapters = SCIENCE.chapters.filter((c) => !c.who || sex !== 'm');
  const tag = { strong: ['Strong evidence', 'ev-strong'], good: ['Good evidence', 'ev-good'], practice: ['Coaching practice', 'ev-prac'] };
  return `<div class="sci">
    ${SCIENCE.intro.map((x) => `<p class="sci-lead">${esc(x.replace('{LIST}', sex === 'm' ? 'The strength sessions and the sleep and recovery checks' : 'The strength sessions, the sleep and recovery checks, and the health features for women'))}</p>`).join('')}
    <div class="sci-key">${[['ev-strong', 'Strong evidence', 'Many trials, or a review of trials'], ['ev-good', 'Good evidence', 'One or two solid studies'], ['ev-prac', 'Coaching practice', 'Widely used, not tested directly']].map(([c, l, d]) => `<div class="sci-kr"><span class="ev ${c}">${l}</span><span>${d}</span></div>`).join('')}</div>
    ${chapters.map((c, i) => `<section class="sci-ch"><div class="sci-n">${i + 1}</div><h3>${esc(c.t)}</h3><span class="ev ${tag[c.ev][1]}">${tag[c.ev][0]}</span>
      ${c.p.map((x) => `<p>${esc(x)}</p>`).join('')}
      <div class="sci-app"><b>What the app does</b><span>${esc(c.app)}</span></div>
      <details class="sci-src"><summary>Sources</summary><ul>${c.src.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details></section>`).join('')}
    <section class="sci-ch"><h3>What this app cannot do</h3>${SCIENCE.limits.map((x) => `<p>${esc(x)}</p>`).join('')}</section>
  </div>`;
}
