# Marathon Coach

An Android app that builds a running plan (10 km, half or marathon) with strength training, from your Garmin data.

## Install
Every push to `main` builds the app with GitHub Actions. Download `marathon-coach.apk` from the latest **Release** on your phone and install it (allow "install unknown apps" for your browser). Later updates arrive inside the app.

## First run
A short setup asks for your race, your week, your kit and a few numbers, then shows how to connect:
- **Garmin** (reads your runs, sleep, HRV and VO2 max): Garmin Connect → account settings → Personal API → create a key.
- **Intervals.icu** (sends workouts to your watch): free account, connect Garmin, turn on "Upload planned workouts", create an API key.

Keys stay on your phone. Everything else is stored on the phone too; use Settings → App → Back up now.

## How the plan works
- Starts from your recent running; weekly volume rises at most ~7%, with a cutback week every 4th week.
- Phases: Base → Build → Peak → taper. Easy runs are judged by heart rate, not pace.
- Strength sessions follow the phases, adapt to the equipment you have, and progress in rep waves.
- Niggles, poor recovery, sick days and breaks scale the plan back automatically.

Code: `www/` (plain JS, Capacitor shell). `signing/debug.keystore` is a throwaway key so new builds install over old ones.
