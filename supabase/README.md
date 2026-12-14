# Paper League database (Supabase)

**Live project:** `pulsesignal-league` (London, eu-west-2), `https://ovvexhtjxuyduuizdaic.supabase.co`. The tables are created and the website is connected. Anonymous sign-ins are on and a live test passed (Dec 2026). Still to do by hand: step 4 (GitHub settings).

The league needs a free Supabase project. Everything else (the website and the hourly scorer) is already here.

## 1. Create the project and the tables

**Option A: Claude does it (Supabase connector).** On claude.ai, go to Settings → Connectors, add **Supabase** and sign in. Then ask Claude to "set up the Paper League on Supabase". It will create a free project, run `migrations/20261214000000_paper_league.sql`, and put the project address and public key into `js/23-league.js`.

**Option B: by hand.** At supabase.com, create a free project (any name, a region near you). Open **SQL Editor**, paste the whole of `migrations/20261214000000_paper_league.sql` and press **Run**.

## 2. Turn on "anonymous sign-ins" (you, one switch)

Supabase dashboard → **Authentication → Sign In / Providers** → turn on **Allow anonymous sign-ins** → Save.
This lets players join with just a name: no email and no wallet.

## 3. Connect the website (skip if Claude did step 1)

Supabase dashboard → **Project Settings → API**. Copy the **Project URL** and the **anon / publishable** key into the top of
`js/23-league.js` (`LEAGUE_URL`, `LEAGUE_KEY`), then rebuild and publish. The anon key is designed to be public: the
database rules (tested in `test/league-db.test.sh`) decide what it can do.

## 4. Turn on the hourly scorer (you, on GitHub)

GitHub repo → **Settings → Secrets and variables → Actions**:
- **Variables** tab → New variable `SUPABASE_URL` = the Project URL.
- **Secrets** tab → New secret `SUPABASE_SERVICE_KEY` = a **secret** key (Project Settings → API Keys → Secret keys, `sb_secret_…`; the legacy `service_role` key also works).

The service_role key can do anything in the database. Put it only in that GitHub secret: never in the website, a
file, or a chat. The scorer runs at :41 every hour (`.github/workflows/league-score.yml`). The hourly runs also stop a free
project from being paused for inactivity.

## Hourly scoring (runs inside Supabase)

- Edge Function **`league-score`** (`supabase/functions/league-score/`: `index.ts` + `scoring.mjs`, the one copy of the
  scoring logic, also used by `alerts/league-score.js` and the tests). Deployed with "verify JWT" off: it checks its own password.
- **pg_cron** job `league-score-hourly` calls it at :41 every hour through **pg_net**, sending the password stored in
  `public.league_config` (generated inside the database; no one else can read that table). See
  `migrations/20261214210000_league_cron.sql`.
- Check it: `select * from cron.job_run_details order by start_time desc limit 5;` and
  `select status_code, content from net._http_response order by id desc limit 3;`
- Redeploy after changing `scoring.mjs`: deploy the folder as the `league-score` function (verify JWT off).
- The GitHub workflow is now a by-hand backup only ("Run workflow").

## Checks

- `bash test/league-db.test.sh`: the database rules on a throwaway local Postgres (24 checks: no trading without a
  name, can't overspend, can't write trades, balances or the leaderboard directly, can't see others' trades, rate limits…).
- `node test/league-score.test.js`: the scorer's maths (price checks, replay, worst drop, ranking, yardstick).
