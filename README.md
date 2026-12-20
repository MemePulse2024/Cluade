# Garage369 (PulseChain trading terminal, formerly Garage369)

**To use it:** open `PulseSignal.html` in Chrome, Edge, Firefox or Safari (double-click it). Everything is in that one file, like before.

## Website (GitHub Pages)

The app is published as a website from the `gh-pages` branch: **https://memepulse2024.github.io/Cluade/** (once Pages is switched on).
On a phone, open it in Safari (iPhone) or Chrome (Android) and use **Share → Add to Home Screen** for an app icon that opens full screen.
To update the site after changes: `bash tools/publish-pages.sh` (builds, runs the tests, publishes).

## Trend Shield alerts on Telegram

A free daily check (GitHub Actions, no server) messages you when a token flips. Set-up steps: `alerts/README.md`.

## Files

| Path | What it is |
|---|---|
| `PulseSignal.html` | The finished app: the one file to open or share. Built from the files below, so don't edit it directly |
| `index.html` | The page layout (panels, buttons) |
| `css/` | Styles |
| `js/01-…20-*.js` | The code, one file per section (data loading, chart, backtest, AI learning, wallet, whales…) |
| `original-v38.html` | Your original v38 file, unchanged |
| `tools/build.py` | Joins everything into `PulseSignal.html` |
| `tools/split-original.py` | The one-off script that split v38 into these files |
| `test/` | Automated checks |

**After changing anything:** run `python3 tools/build.py`, `node test/clean-candles.test.js` and `node test/trend-shield.test.js`.

## What changed since v38

1. **Bad price spikes are cleaned out.** Thin pools sometimes print one candle at half (or double) the price that snaps straight back. Those fake spikes threw off indicators, triggered fake stop-losses in the backtest and squashed the chart. A new cleaner (`js/03b-clean-candles.js`) judges every candle against how much that token normally moves. It repairs one-candle snap-backs and trims impossible wicks, and it never touches a real move that holds.
2. **Faster loading.** The chart starts with the last 5,000 candles; "Full history" in the chart's history menu loads everything back to 2023. The AI learns 15-minute patterns from the last ~2 months (6,000 candles, the backtest's default) instead of 20,000 candles, which could only be fetched slowly. On a fresh visit in testing, all 17 models (every token, every timeframe) were ready in about 3½ minutes. Before, 5 were ready after 4 minutes and the rest never finished.
3. **Data sources fixed.** Two addresses that no longer exist (`thegraph.pulsechain.com`, `rpc-pulsechain.g4mm4.io`) were removed: every request to them failed and held loading up. GeckoTerminal now shows "busy · going slower" (amber) when it's refusing extra requests, instead of a red "FAIL · blocked". That's its free ~30-requests-a-minute limit, not a fault.
4. **Less confusing.**
   - A **View: Simple / Full** button in the top bar. Simple (the default) hides four expert panels: strength ranking, AI report card, upgrade tests, and the per-token model list.
   - When nothing has a tested edge, the top card says **"No trade right now"** and explains why, instead of a token name in giant letters.
   - "Recommended trade right now" is now **"Ask the data for a trade"**, because it's a question, not a recommendation.
5. **No longer one 660 KB file.** The code is split into 21 files by section, so a change touches one small file instead of searching 11,800 lines.

## Smooth scrolling (stress-tested)

- **The chart no longer traps scrolling.** Mouse wheel over the chart scrolls the page; hold Ctrl (⌘ on Mac), pinch on a trackpad, or click the chart first to zoom it. On phones, up/down swipes on the chart scroll the page; sideways moves the chart, two fingers zoom, and trade lines are dragged by their labels.
- **Lighter to draw:** no blur behind the header/tab bar/pop-ups, plainer panel backgrounds, off-screen panels not drawn, chart redrawn at most once per screen refresh.
- **Less work while you scroll:** routine refreshes and the AI's check-ins wait until you stop scrolling; the strength ranking isn't computed while hidden; number/date formatting reuses formatters; the candle cleaner only rechecks the newest 6,000 candles of long histories.
- Stress test (`test/scroll-stress.js`): 40s of non-stop scrolling during loading at 4x slower CPU. Before: the page kept getting stuck on the chart (800px scrolled, 32% janky frames, 19.7s frozen). After: phone 10,393px with 0 visible hitches; laptop 27,824px with 0 visible hitches; longest freeze about 0.07s.

## Trust features

- **Token check** (Trade tab): reads the token's contract on the PulseChain explorer and the chain: is the code public, is it upgradeable, who controls it (a person, published contract code, or nobody), can it mint, block sellers, change taxes or pause trading, how concentrated the holders are, liquidity and pool age. If the explorer can't be reached it says so, and never guesses.
- **Price line** under the price: how old it is (amber after 2 minutes, red after 10) and whether the live price agrees with the chart's latest candle from a different source.
- **Wording** describes tested setups, never "buy now".
- **Live record** (Trade tab): the Trend Shield's real forward results, replayed from a public log that a daily GitHub job appends to (`track/shield-log.json` on the website; GitHub keeps every version). Plus a summary of the AI setups paper-traded on this device.
- **Wallet watch** (Trade and Wallet tabs): paste a wallet address (read-only) to see every token it holds with its Token check, market alarm and Trend Shield reading; alerts if a holding gets a serious warning, its owner changes, liquidity is pulled or it turns down; scam airdrops (tokens named after websites) are flagged.
- **Reliability tests:** `test/outage.js` (each data source blocked in turn, then all offline: no errors, clear messages), `test/soak.js` (15 minutes open: no errors, memory levels off around 95 MB, no freezes over 0.1s).

## Trend Shield (added after v38 fixes)

A panel under the top card (Trade and Markets tabs). For each token, on daily candles in US dollars:
"Uptrend: holding is fine" or "Downtrend: data says sit in stablecoins", the price at which it would flip, and an
honest tested result (walk-forward, costs included, from four start dates, compared with holding). You get an alert
when a token flips. Tap a token to open its daily chart. Code: `js/13b-trend-shield.js`, test:
`node test/trend-shield.test.js`. Why this signal and not others: see `research/README.md`.

## Being straight about the signals

The backtest tests every strategy on price history it never learned from. In testing on PLSX, HEX, INC, eHEX and PRVX, no strategy passed that test: rules that won ~87% of the time on the history they learned from won ~20% on new data. The app reports that honestly, and the top card now says so plainly. Treat signals as ideas to check, never as instructions, and only risk what you can afford to lose.

## Connect wallet, swaps and installing

- **🔗 Connect** (Wallet window and Wallet watch): fills in your address from MetaMask, Rabby, Internet Money and others (EIP-6963). It only asks for the public address (`eth_requestAccounts`) and never asks to sign or send. With no wallet in the browser, it explains how to open the site in a wallet app, or you can paste the address.
- **WalletConnect** (Reown AppKit, `js/24b-walletconnect.js`, files in `vendor/appkit/`, loaded only when picked): connect any wallet app from a normal phone browser (pick the wallet, approve in its app, come back connected) or by QR code on a computer. Project ID is set for `memepulse2024.github.io`. Free up to 500 monthly active WalletConnect users, then Reown requires a commercial licence. Portions © 2025 Reown, Inc. All Rights Reserved. If it can't load, Connect offers to open Garage369 inside a wallet app instead.
- **Swap on Piteas / Swap on PulseX** open the DEX with the tokens filled in. Trades always happen on the DEX, never in Garage369. If the Token check found serious problems or the pool is very thin, you get a last warning first.
- **Search warnings**: token search results are flagged when a token copies a known name (e.g. a fake "HEX" or "PLSX" at a different address), when its pool is under a week old, and when its code isn't published or contains powers to mint, block sellers, change fees or pause trading.
- **💧 Selling check** (in the Token check card): asks PulseX's v1 and v2 routers on-chain (`getAmountsOut`) what selling $100 / $1,000 / $10,000 would return, via PLS, DAI or USDC, fee included (`js/11c-sell-check.js`, tested in `test/sell-check.test.js`). It measures pool depth only. The Token check also **simulates a sale** from up to 3 real holders (a dry-run `eth_call` of a transfer into the pool, nothing sent) and warns if the token's code refuses: the classic trap token.
- **🔷 HEX stakes** (under Wallet watch): every PulseChain HEX stake in the wallet: days left, T-shares, interest so far, and what ending it today returns. Follows HEX's own `stakeEnd` rules (interest from `dailyDataRange`, early penalty with the 90-day minimum, late penalty after 14 days' grace, Big Pay Day with adoption bonuses). `LIVE=1 node test/hex-stakes.test.js` checks it against real StakeEnd records: 41 recent stakes matched to the last heart.
- **📤 Share card** (Token check header): a 1080×1350 picture of the token's Trend Shield, Token check and Selling check, shared through the phone's share sheet or saved. Facts only, with the site address and the not-advice line on every card.
- **📲 Install**: an app icon on your home screen (`sw.js` keeps the last-loaded page available offline and always prefers fresh files).

## Paper League

**🏆 League** (top bar): each month everyone gets $10,000 of pretend money to trade PLS, PLSX, HEX, INC, eHEX and PRVX at live prices, paying the same 0.59% costs as the backtest. Ranked by *return − ½ × worst drop*, with at least 5 trades needed to be ranked. A yardstick row shows what simply holding did. No wallet, no real money, no prizes.

Every hour, Supabase itself (pg_cron → Edge Function `league-score`, code in `supabase/functions/league-score/scoring.mjs`) checks each trade's price against real PulseX trades in that minute. A price that didn't trade is replaced by that minute's worst real price, so faking or using stale prices can't help. It then rebuilds the leaderboard. Database rules: `supabase/migrations/`. Setup: `supabase/README.md`. Until it's set up, the League button says "opening soon".

### League accounts, badges and seasons

- **Sign in with wallet** (optional): keeps a league account on every device. Uses Supabase's Sign-In with Ethereum (`/auth/v1/token?grant_type=web3`): the wallet signs a plain text message (`personal_sign`), never a transaction. An anonymous account already on the device is moved onto the wallet with a one-time code (`league_transfer_code` → `league_claim`), so name and trades are kept. Wallet players get a ✓.
- **Badges** (set by the hourly scorer): 🥇🥈🥉 top 3 · 📏 beat the yardstick · 🛡 best risk control · 🧘 steady.
- **Seasons**: past months' final tables, a "your month is over" summary at the start of each month, and a season card to share.
- Database changes: `supabase/migrations/20261214200000_league_wallets_badges.sql` (tested in `test/league-db.test.sh`).
- Supabase settings this needs: Authentication → Sign In / Providers → **Web3 Wallet** (Ethereum) on; Authentication → URL Configuration → Redirect URLs: `https://memepulse2024.github.io/Cluade/**` **and** `https://memepulse2024.github.io/` (Supabase also checks the site's root address for wallet sign-in).

## Trend Shield live record (in Supabase)

Every day at 00:20 UTC (retried 01:20–03:20 if PulseX's data is late), the Supabase Edge Function `shield-daily`
(`supabase/functions/shield-daily/`, started by pg_cron) records each core token's Trend Shield reading and USD close
in the public table `shield_log`. The database refuses any change or deletion of a past day (trigger). The app's Live
Record card reads it from there. The Trend Shield maths for this job (`shield-compute.mjs`) is generated by
`tools/build.py` from `js/13b-trend-shield.js`, so there's only one version. The old GitHub workflow is a by-hand backup.

## Alerts when the app is closed (phone notifications)

In **Price alerts** (and **🔔 Alert me** on the Trend Shield card): "Even when Garage369 is closed" → **📲 Phone notifications**.
- The device makes a random key (kept in the browser; the server stores only its SHA-256) and registers its web-push
  address through `alerts_register`. Its waiting price alerts are copied with `alerts_sync` whenever they change.
- Supabase Edge Function `alerts-check` (pg_cron every 5 minutes) compares them with the live DexScreener price and sends
  the ones that crossed; `shield-daily` sends Trend Shield up/down changes after each daily close.
- Web push is implemented from the standards with WebCrypto only (`supabase/functions/_shared/push.mjs`: RFC 8291
  encryption, RFC 8292 VAPID). `node test/push.test.mjs` checks it against the RFC's worked example and, if `http_ece`
  is installed, decrypts with that independent library. Google's push service accepts its signatures (and rejects
  tampered ones). The VAPID key pair is made inside Supabase and kept in the private `league_config` table.
- iPhone: web push works once Garage369 is added to the Home Screen (iOS 16.4+).
- **Telegram**: Edge Function `telegram-bot` (webhook, checks Telegram's secret header). In the app, "✈️ Telegram" makes
  a one-time code (`alerts_tg_code`, 30 minutes) and opens `t.me/<bot>?start=<code>`; the bot links that chat. /stop
  unlinks, /status reports. Alerts go to Telegram as well as (or instead of) phone notifications. Setup: create a bot
  with @BotFather, save its token as the Edge Function secret `TELEGRAM_BOT_TOKEN`, then call the function once with
  `?setup=1` and the cron password (stores the bot's name, registers the webhook).
- **Trade alerts**: the trades in "My Trades" (and buy-order plans waiting for their entry) are copied with
  `alerts_sync_trades`. Every 5 minutes `alerts-check` prices each one (US dollars, or token ÷ quote for pairs like
  PLSX/PLS) and sends, once each: entry reached, TP1, TP2, stop, back at entry after TP1, nearing the stop (optional,
  1–10%), max hold time. The bot's /trades lists them with entry, stop, TP1, TP2 and the latest price.
- **Whale alerts**: single swaps of $5K–$1M+ (person's choice) on the tokens they pick, from PulseX's own swap records
  (v1 and v2 subgraphs, every pool holding the token with over $200 of liquidity; the small pieces of a split trade are
  added up per transaction; arbitrage bots that buy and sell in one transaction are left out). Each trade is
  sent once (`whale_seen`, kept two days).
- **Choose your alerts**: Price alerts → ⚙️ Choose your alerts. Saved with `alerts_prefs` (cleaned and range-checked by
  `alerts_prefs_clean`); the bot's /settings shows them. Tests: `node test/server-alerts.test.mjs`, `test/league-db.test.sh`.

## Whale Watch: big-trade feed

`js/17-whales.js`: every buy and sell above a size you pick ($1K–$250K+), for any token, over 1 hour to 7 days, from
PulseX's own swap records: every swap on the network, not just watched wallets. It reads every PulseX pool holding the
token with over $200 of liquidity (v1 + v2, up to 150 a side; about 200 for HEX), pages through up to 8,000 swaps per
version, and keeps the small pieces of split trades (aggregators cut a big trade into many pieces across pools), adding
them up per transaction. Swap ids are tagged v1/v2 because the two subgraphs number them separately. For periods up to
24h, other DEXes' pools (GeckoTerminal, $3K+ liquidity) are added. Arbitrage bots that buy and sell in the same
transaction are hidden and counted; a source that doesn't answer is shown as a warning. A "Top 250 holders" tab lists
any token's 250 biggest wallets (PulseChain explorer; PLS uses the top native balances): rank, balance, % of supply,
value, their latest big buy or sell, contracts labelled (can be hidden), one-tap "+ watch". Each big trade shows the
wallet's holder rank, with a "top 100 / top 250 holders only" filter. Test: `node test/whale-feed.test.js`.

## Shared brain (one AI that learns from everyone)

`js/10b-shared-brain.js` + `supabase/migrations/20261216000000_shared_brain.sql`. After each training run a device shares
its champion rule and its unseen-data score (`brain_submit`: once per pair per hour per device; a different device
finding the same rule counts as a confirmation; the best 8 per pair/timeframe are kept). Every device pulls the
community's best rules and adds them to the search for its final champion, so learning compounds across all users.
A shared rule never skips the test: the unseen-data (walk-forward) scores are always the device's own, so a fake upload
just loses. Devices are random ids, stored only as SHA-256 fingerprints. The AI Report Card shows the shared brain's
age, devices and rules (`brain_summary`), the same for everyone, next to this device's own day count.

## Token logos

`js/02b-token-logos.js`: the core tokens' logos ship with the app (`icons/tokens/<address>.png`, from the public
Piteas PulseChain token list), so they always show, even offline. Any other token gets its logo from that list
(500+ PulseChain tokens, fetched once a week from GitHub and remembered) or from DexScreener, else a coloured letter
badge. Shown in the token list, chart header, Trend Shield, trades, League, alerts, wallet, search and the Backtest Machine.

## 🎬 Backtest Machine

`js/08b-backtest-machine.js`: a candle-by-candle replay of the real chart (token, US dollars or PLS, 15m-1D candles,
a chosen period). Strategies with settings fixed before it starts (Trend Shield, EMA crossover, RSI dip-buy,
Supertrend) or **you trade** it yourself. At each candle's close the strategy sees only candles up to then; its order fills at
the next candle's open, fees + slippage off every trade; stops/targets checked inside candles (stop first if both were
possible; gaps fill at the gap). Play / pause / one candle / speed / to the end; buys and sells pop onto the chart, each
trade is drawn buy→sell in green or red with its result floating up, the account value is drawn against just holding,
and the end card compares the two. `node test/backtest-machine.test.js` proves that changing future candles never
changes an earlier decision. The walk-forward AI lab is still there ("Advanced").

### Trading in PLS or dollars

Settings → **Trade in**: PLS (default) or Dollars, and a starting balance (100M PLS or $1,000 unless chosen).
Everything then uses that unit: chart prices, each buy and sell, results, fees, the account line and the comparisons.
- **PLS mode:** out of a trade you hold PLS, so your PLS stays flat while its dollar value moves. The main number is
  how much PLS you end up with (each buy shows e.g. "143.87M PLS → 629,815 HEX"). It is compared with just holding the
  token and just keeping your PLS; the account chart switches between "Your PLS" and "Its dollar value", and the cards
  show the dollar value too (more PLS can be fewer dollars when PLS falls).
- **Dollar mode:** out of a trade you hold stablecoins (flat); compared with just holding the token.
- Tests: `node test/bt-currency.test.js` (PLS mode with no trades follows PLS's dollar price; dollar mode stays flat;
  one trade worked out by hand in each currency).

### Real fees and slippage

Each buy and sell pays PulseX's 0.29% fee on every swap it needs, plus price impact worked out from the pool's own
reserves (x·y = k) for the trade's size, using the reserves at the end of the last hour that had finished before
the trade (`rpSwap` in `js/08b`, reserves from `data/bt/<SYM>/reserves.json` + the `bt-data` job). Routes: one pool
when the token's main pool is quoted in your currency (e.g. PLS ⇄ HEX), otherwise two (dollars ⇄ PLS in the WPLS/DAI
pool, then PLS ⇄ HEX; PRVX in PLS mode: PLS ⇄ DAI, then USDC ⇄ PRVX, with DAI and USDC counted as $1). The trade size
is your starting balance (all of it each trade). Each trade shows its fee, slippage and price impact; the totals are
on the cards and the end card; "just holding" pays the same costs. It assumes the whole trade goes through the main
pool (a router splitting across pools can sometimes do a little better).
- Tests: `node test/bt-slippage.test.js`: the formula gives exactly what 59 real PulseX swaps got ($300 to $10,000,
  all six pools; collected with `tools/bt-slip-sample.js` into `test/fixtures/bt-real-swaps.json`), the hour-old
  reserves the app uses give a price impact within 0.5 points of the real one, one- and two-pool trades worked out by
  hand, and later reserves never change a trade.

### Tested strategies and honest labels

Each strategy shows what the Strategy Lab found for it (✅ held up / 🟡 mixed / ⚠️ weak), on the settings screen and
the end card; on 15m and 1h candles it also says every tested strategy lost to costs.
- **Trend Score** (daily only): money split across the 2,640 slow trend settings of `js/13c-trend-score.js`, each its
  own small account (buy/sell at the open after its signal, ATR trailing stop inside the candle). The share held is
  the Trend Score. Swaps at the same open are added up and only the net amount is swapped (with real costs).
- **Slow trend + PLS filter**: one setting from that family (average length, confirmation, PLS average, trailing stop).
- Signals come from the token's dollar candles and PLS's hourly dollar closes, as tested, in PLS mode too.
- **Worst drop** of "just holding" is measured like yours: at each close, from the same starting money.
- Tests: `node test/bt-lab-match.test.js`: one setting = the Strategy Lab's `simulate()` (6 tokens × 4 settings, real
  verified candles) and the Trend Score = `tsBacktest()` (6 tokens), with the same flat cost; no peeking (later candles
  and later PLS prices never change an earlier trade); holding's worst drop.

### Compare everything

"📊 Compare every strategy on every token" (in Test settings) runs every strategy on all six core tokens with the
chosen settings (candles, period, currency, trade size; real fees and slippage), all from the same first candle so
"just holding" is the same for every strategy, and shows a table: result, worst drop, trades and costs per cell,
just holding (and just keeping PLS), and how many tokens each strategy beat holding on. Tap a cell to watch that
replay. It warns against picking the best cell (hindsight). About 2-5 seconds (`rpCompare` in `js/08b`).

### Position sizing

Settings → Money → "How much goes in each trade": all of it, a fixed 25/50/75%, more when the trend is strong, less
when it's wild (volatility), or less when PLS is falling; optionally adjusted while in the trade (top up or trim when
the target moves 10 points or more). Each rule uses only the candle it's decided on and earlier ones
(`rpSizePrep`, tests: `node test/bt-sizing.test.js`). Measured honestly in `research/SIZING.md`
(`node research/sizing-check.js`): sizing cuts drops mainly by trading smaller; none of the rules clearly beats
a fixed size of the same average. That result is shown next to each option.

### The screen

Chart with price/date scales, volume, trades with their results, a crosshair with each candle's details (hover, or
tap on a phone), drag sideways to look back, ctrl+wheel / − + to zoom; your balance against holding with drops
below its high and how much was invested; tap the progress bar or the balance chart to jump (it replays every
candle up to there); results, your position and the latest trades at the side (below on a phone, with the controls
fixed at the bottom). It only redraws when something changes.

### Where its candles come from (verified, Dec 2026)

The Backtest Machine trades on exactly the candles the Strategy Lab was tested on (`js/08c-bt-data.js`):
every swap in each core token's main PulseX pool, each day checked against the subgraph's own daily totals, the 0.29%
fee taken out of each swap's rate by direction, dust swaps kept out of the price, real highs and lows, nothing that
looks at later candles. Only the six core tokens (PLS, PLSX, HEX, INC, eHEX, PRVX) are offered.
- **History** up to a cut-off day: static files on the website, `data/bt/` (`node tools/bt-build-history.js`, from the
  research data). Too big for the main branch (about 85 MB, a third of that compressed): published to gh-pages only;
  `tools/publish-pages.sh` keeps the published copy when a machine doesn't have them.
- **Newer part:** the `bt-data` Edge Function (pg_cron hourly at :07) writes each token's 5-minute rows and its pool's
  hourly reserves since the cut-off to public Storage, `bt/recent/<SYM>.json`, finished days only once verified.
- **Rebuilding history with a later cut-off:** top up the research data (`research/fetch-swaps.js`), rerun
  `tools/bt-build-history.js`, publish, then set `bt_cutoff` and `bt_pls_usd_at_cutoff` in `league_config` to the
  values in `data/bt/index.json` (the job then starts the newer part from there).
- Tests: `node test/bt-data.test.js` (identical to the Strategy Lab's candles, swaps by hand, no peeking),
  `node test/bt-job.test.mjs`.

## Live readings (every 15 minutes)

The Trend Shield and Trend Score were tested on daily closes, so their official readings, the public track records and
Autopilot still change only at the daily close (00:00 UTC; the jobs now retry every hour all day if PulseX's data is
late). In between, the `shield-daily` Edge Function (`?live=1`, pg_cron `live-now` at :02/:17/:32/:47) works out each
token's "if today closed now" reading with today's unfinished candle (`live.mjs`) and saves it in `public.live_now`
(public read, server write). The app shows it as ⚡ under each official reading, and the Trend Shield shows the server's
reading straight away while a device downloads its own history. A heads-up (phone/Telegram) goes out when a token's
live reading crosses its line, at most once per token, direction and day (alert choice "headsup", on by default).
Tests: `node test/live-now.test.mjs`, `bash test/league-db.test.sh`.

## One-tap trades and Autopilot

- **One-tap trades** (`js/14e-one-tap.js`): every trade alert (Telegram button "⚡ Trade now", phone notification, or
  "⚡ Swap now" on a trade card) opens a page that says what the plan says to do (sell part / sell all / buy), with the
  swap ready on PulseX or Piteas, opened inside the person's own wallet app on a phone. They check and confirm it in their
  wallet; "I've done it" updates My Trades. Garage369 never trades real money and never asks to sign anything.
- **Paper League Autopilot** (pretend money only, `supabase/functions/shield-daily/autopilot.mjs`): a player picks
  tokens and a size per token; every hour (pg_cron `league-autopilot`, and straight after each new daily record) the server
  follows the Trend Shield: buy a token's share when it's in its daily uptrend, sell it to cash when it turns down,
  nothing in between. Same 0.59% cost as manual trades; its trades are marked `autopilot` and the board shows 🤖.
  Each Autopilot trade is sent to the player's alerts (Telegram / phone): the app links the alerts device to the League
  account on the same device (`alerts_link_league`, needs both the device key and the League sign-in). Switch:
  "🤖 My Paper League Autopilot's trades" in Choose your alerts. The bot's /autopilot shows holdings, value and latest trades.
  Tests: `node test/autopilot.test.mjs`, `node test/one-tap.test.js`, `test/league-db.test.sh`.

## Trend Score (the strategy that held up in the Strategy Lab)

`js/13c-trend-score.js`: the share of 2,640 slow trend settings on daily dollar candles (price vs its average,
EMA crossover, Supertrend, Donchian channel, momentum; 1-4 confirming candles; optional trailing stop) that say "hold",
each holding only while PLS itself is above its 14-60 day average. Follow it by holding that share of a token, the
rest in stablecoins. Why this one: `research/TUNING.md` (the AI rules lose after costs almost everywhere; picking one
"best" setting per token was luck; spreading across all settings beat random timing on data no tuning had seen).
- **One version of the maths**: the app file is copied to the server by `tools/build.py`
  (`supabase/functions/shield-daily/trend-score.mjs`). `node research/tune/score-check.js` proves it is exactly what
  the research tested (same settings, the vault results reproduced, every setting agrees with the research simulator).
- **Daily public record**: `shield-daily?score=1` (pg_cron 00:35-03:35 UTC) reads PulseX's hourly pool snapshots
  (kept in `trend_cache`, only new hours fetched; `research/tune/server-data-check.mjs` measures them against candles
  from every swap: typical gap under 3 score points), works out yesterday's score per token and adds it to
  `trend_score_log` (public, append-only). The app's Trend Score card reads it, with the live record since day one.
- **Autopilot** (Paper League, pretend money) can follow it: strategy `score` (default for new set-ups; existing ones
  keep the Trend Shield) holds score × each token's slice, trading only when 5%+ of the slice off; a 0% score sells all.
- Tests: `node test/trend-score.test.mjs`, `node test/autopilot.test.mjs`, `bash test/league-db.test.sh`.

## Support (tip jar)

**☕ Support** (☰ menu and footer): the tip address `0x50C7b09ef1a255BB0D286799F8212859bBBDEf04` (PulseChain) with a
Copy button and a QR code drawn on the device (`vendor/qrcode`, MIT, loaded only when opened; tested to decode to the
exact address). Garage369 never asks a wallet to send: people tip from their own wallet. League players who tip
$1+ from the wallet they signed in with get a **💎 Supporter** badge (hourly job reads the explorer; the address is
also in `league_config.tip_address`). Players' wallet addresses are never public.

## How it works page

The **📖 How it works** button (top bar, footer, the guide's last step, and the "Why?" link on the top card) opens a plain-English explainer: data sources, how setups are tested, the pass rules, grades, Trend Shield, live record, Token check, privacy and limits. Its numbers (costs, the confidence bar, Trend Shield settings) are read from the engine's own settings, so it can't drift from what the code does. Link to a section directly with `#how-shield`, `#how-test`, `#how-notrade` and so on (`js/22-how-it-works.js`).

## How the backtest is kept honest (audit, Dec 2026)

Run `node test/backtest-engine.test.js` to check all of this yourself.

- **No peeking at the future.** Signals use candle *i−1* and fill at candle *i*'s open. Changing future candles leaves every past trade unchanged (checked on 571 trades).
- **Real costs on every trade.** PulseX fee 0.29% plus 0.3% slippage, each way. A flat trade loses exactly 1.176%.
- **Worst case inside a candle.** If the stop and the target are both touched in one candle, it counts as a stop-out. If TP1 is hit and price falls back to entry in the same candle, the rest exits at break-even. A gap through the stop fills at the (worse) open.
- **Small samples are punished.** Confidence uses the Student t test, not a normal curve, so 10 lucky trades can't look convincing.
- **Many setups tested means a higher bar.** The more pairs are tested, the more certain an edge must be (a Bonferroni correction: about 99% with 24 setups).
- **Random markets find nothing.** On 200 random-walk markets, no setup passed the edge test (the old rule let 1 through).
- **Only proven setups get grades A–D.** Anything not proven on unseen data is grade E: watch only.
- **Data checked against the blockchain.** Hourly candles matched pool reserves exactly over 31,399 hours. Hours with no trades are now filled as flat candles, so they don't distort the indicators; the app also warns when more than 20% of recent candles had no trades.

Current result on live data: 0 of 6 pairs passes. The app says so instead of showing a made-up edge.
