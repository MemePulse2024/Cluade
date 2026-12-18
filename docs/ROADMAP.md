# PulseSignal PRO: project map (18 Dec 2026)

Laid out the way it will go into Linear: each **area** below becomes a Linear *project*, each line an *issue*.
Status: ✅ done · 🔨 in progress · 📋 to do · 💡 idea · ⏸ parked. Priority for open items: P1 (next) · P2 (soon) · P3 (later).

---

## 1. Backtesting (Backtest Machine + Strategy Lab)
✅ Verified candles from every PulseX swap (six core tokens, full history, every timeframe) · ✅ PLS or dollars everywhere
✅ Real slippage from pool reserves, checked against 59 real swaps · ✅ No-peeking tests · ✅ Fair worst drop
✅ Trend Score + Slow trend strategies (match the Strategy Lab exactly) · ✅ Honest "tested" labels
✅ Compare every strategy on every token · ✅ Position sizing (honestly measured: no rule beats a fixed size)
✅ New screen: crosshair, drag back, jump anywhere, drops + invested strips, phone controls
✅ Strategy Lab 2 (pre-registered): HEX ⇄ eHEX switching held up at small sizes; four other families didn't
- 📋 P1 Add HEX ⇄ eHEX switching to the Backtest Machine (two pools, real slippage, trade-size warning)
- 📋 P2 Search other linked pairs (e.g. PLSX/INC) with a plan committed first
- 💡 P3 Save and share a backtest result (link or image card)
- 💡 P3 Two strategies on one chart, side by side
- 💡 P3 Fullscreen chart mode
- 💡 P3 More tokens with verified swap data (a few hours of downloading per token)

## 2. Signals: Trend Shield, Trend Score, live readings
✅ Trend Shield (daily, walk-forward tested) · ✅ Trend Score (2,640 settings, passed the unseen-data test)
✅ Public append-only live records · ✅ Live "if today closed now" readings every 15 minutes · ✅ Heads-up alerts
✅ Official daily jobs retried hourly
- 📋 P2 Show the HEX ⇄ eHEX gap as a live signal (only if it keeps holding up)
- 💡 P3 Weekly "how the signals did" summary (Telegram / X post draft)

## 3. Alerts and Telegram bot
✅ Price alerts (server, every 5 min) · ✅ Trade alerts (entry, TP1/2, stop, near-stop, time) · ✅ Whale alerts
✅ Trend Shield flip alerts · ✅ Autopilot trade alerts · ✅ Phone push + Telegram · ✅ Alert choices per device
- 💡 P3 Quiet hours (no alerts overnight)
- 💡 P3 Daily digest option instead of single alerts

## 4. Paper League and Autopilot (pretend money only)
✅ Monthly league, hourly scoring, badges · ✅ Autopilot following Trend Score or Trend Shield
- 💡 P3 Autopilot option for HEX ⇄ eHEX switching (pretend money), once it's in the Backtest Machine
- 💡 P3 Season recap card to share

## 5. Market tools in the terminal
✅ Live chart and prices (several sources, freshness shown) · ✅ Order flow · ✅ Watchlist + token search
✅ Token safety: contract check, simulated sale test, selling check · ✅ Whale Watch (big trades, top 250 holders)
✅ Wallet view, wallet watch, HEX stakes viewer · ✅ One-tap trades (opens PulseX, never signs for you)
- 📋 P2 Rate-limit resilience: GeckoTerminal sometimes refuses (429); fall back faster
- 💡 P3 Price alert from the chart (tap a price level)

## 6. Pro (paid tier, PLS / stablecoin payments)
✅ Server side: payments to the tip address checked every 5 min, Pro days recorded · ⏸ No app screen yet, nothing locked
- ⏸ P2 Decide what Pro includes (nothing is locked today)
- ⏸ P2 Pro screen in the app (status, pay, days left)

## 7. Quality, speed and infrastructure
✅ 32-point whole-app browser check + engine, data, server and database tests · ✅ Fast load (panels drawn when visible)
✅ Backtest redraws only when something changes · ✅ graphify code map + CLAUDE.md
- 📋 P1 Automatic tests on every push (GitHub's free test runner)
- 📋 P1 Daily health check task: server jobs ran, live readings fresh, site loads; message only if something's wrong
- 📋 P2 Let Claude's workspace reach the live site (one approval) to check each publish as users see it
- 💡 P2 Error reporting from users' devices (Sentry connector)
- 💡 P3 Usage stats, privacy-friendly (PostHog connector)
- 📋 P3 Two flaky checks in the browser test (simulated sale, depends on a live RPC): make them retry

## 8. Business: launch, brand, selling
- ⏸ P1 Make the repository private before selling (anyone can copy the code today)
- 💡 P2 Own domain (e.g. pulsesignal.app) and Cloudflare hosting
- 💡 P2 Landing page: what it does, honest tested results, screenshots
- 💡 P3 X posts for each release as drafts (Typefully connector), never posted without approval

## 9. Rules that always apply
Never commit secrets · never ask a wallet to sign · pretend money only in League/Autopilot · no profit promises, not
financial advice (UK FCA) · don't commit promo/ · push only to the work branch and gh-pages · no workflow dispatch.
