# Garage369 launch plan (started 20 Dec 2026)

Owner's goal: "get ready to launch so everything needs to be there ready, and slowly announce it on X with promo posts."
This file is the single source of truth for the launch. Keep it up to date (tick items, add dates). HANDOVER.md has the
engineering history; Linear (team Pulsesignal, project "Launch & business") tracks the work.

## Where we are (20 Dec 2026, end of Claude's session)
- Name: **Garage369** (formerly PulseSignal PRO). 369 = PulseChain's chain id. Racing / Night Run theme stays.
- Address: **https://garage369.win** (Cloudflare registrar; DNS: 4 A records to GitHub Pages + CNAME www, all DNS-only).
  Hosted free on GitHub Pages from the gh-pages branch (`bash tools/publish-pages.sh`, CNAME file in the repo root).
  Checked live: HTTPS works, app starts, prices load, no page errors. The old github.io link redirects.
- App: free for everyone, donations only (💎 Support in ☰ menu and at the end of the Wallet page). No paywall (owner decided).
- Server: telegram-bot v14 and alerts-check v14 deployed with the new name + link. shield-daily, whale-daily, pro-check
  still show the old link in alert text (it redirects); redeploy when they next change.
- Saved data on people's devices didn't carry over to the new address (browser storage is per address). Owner accepted
  a fresh start. League accounts and the leaderboard are on the server and unaffected.

## Must be done before the link is posted (launch blockers)
Owner (needs their logins; Claude/Codex can't do these):
- [ ] **WalletConnect**: cloud.reown.com → project → Domain allowlist → add `garage369.win`. Without it, "connect any wallet
      app" fails on phones (most X visitors).
- [ ] **Supabase Auth**: Authentication → URL Configuration → Site URL `https://garage369.win`, Redirect URL
      `https://garage369.win/**`. Without it, League wallet sign-in fails on the new address.
- [ ] **Telegram**: @BotFather → /mybots → Edit Name → `Garage369` (and Edit Description). Username can stay.
- [ ] **GitHub**: Settings → Pages → tick **Enforce HTTPS**.
- [ ] **X account**: handle (e.g. @garage369) and profile: banner, picture (the speedometer icon), bio, link.
- [ ] **Telegram channel/group** for the community (optional but expected in PulseChain).
- [ ] Decide: should the token **Share card** show "Garage369" + link? (Now it does. Before launch the secrecy rule says
      nothing people can post shows the name/link; after launch it's good marketing.)
- [ ] Before taking any paid token listing: quick opinion from someone who knows UK FCA financial-promotion rules.

Engineering (Codex):
- [ ] After the owner's WalletConnect + Supabase steps: test on https://garage369.win on a phone size: Connect wallet
      (browser wallet + WalletConnect), League wallet sign-in, Alerts → Telegram link, phone notification test alert.
- [ ] Full first-visit pass on garage369.win (iPhone SE + iPhone 13 + desktop): welcome notice, guide, every tab, wallet page,
      race report video/image, League. Fix anything broken. Run all tests (see CLAUDE.md).
- [ ] Share card / League card / duel link wording: follow the owner's decision above.
- [ ] Open Graph preview: check how https://garage369.win looks when pasted into X (title, description, image). about.html
      has og:image = landing/trade.webp; index.html may need og: tags + a 1200×630 preview image without hype.
- [ ] Update the About page (about.html) text for launch; the screenshots in landing/ already show the new logo.
- [ ] Redeploy shield-daily + whale-daily (new link in their alerts) when convenient, with owner approval.
- [ ] Load check: everything heavy runs in each visitor's browser against public APIs (DexScreener, GeckoTerminal,
      PulseChain RPC). Check nothing breaks if many people open it at once (rate limits → fallbacks, clear "try again" text).
- [ ] Error reporting or a simple health check after launch (tools/check-health.js points at garage369.win).

## X promo plan (slow build-up)
Rules for every post: information, not advice. No profit promises, no "moon", no price targets, no "buy now". Show real
features and honest results (the Trend Shield avoided big drops; it didn't reliably make a profit). Never post someone's
wallet address in a way that singles out a private person. The owner posts; Claude/Codex only draft.

**Phase 1: Teaser (before launch, no name and no link)**: 3–5 days, 1 post a day.
Use the app's own nameless teaser video/image (Markets → Race report → "Make video or image").
- Day 1: the 60-second race video. "PulseChain, last 24 hours, as a street race. Biggest movers, whale buys, money flow. 🏁"
- Day 2: whale-watch image. "Today's biggest real buys on PulseChain. Bots filtered out. 🐋"
- Day 3: the start lights frame. "Something's being built for PulseChain traders. Honest numbers, no shilling. Soon."
- Day 4: Trend Shield clip/image. "One rule we tested on years of PulseChain prices: it dodged most of the big crashes. It didn't make anyone rich. That's the point."
- Day 5: "Tomorrow. 🏁" with the speedometer logo only.

**Phase 2: Launch day**: one pinned post + a short thread.
- Pinned: "Garage369 is live: a free PulseChain trading dashboard. Today's best idea (only from rules that passed a test, and
  honest when nothing has), Trend Shield, whale watch, safety checks on every token, your wallet's trend at a glance, alerts
  on your phone or Telegram. Free, no ads, nothing to sign. garage369.win · Not financial advice."
- Thread (one feature per post, each with a screenshot): Best idea · Trend Shield · Whale watch · Wallet page · Token check
  (honeypot / owner powers / sell test) · Paper League (pretend money, monthly) · Alerts.

**Phase 3: Daily rhythm after launch**
- Every evening: the daily race video or whale report image (the app makes them). Same time each day.
- Weekly: "Trend Shield check-in" (which tokens are up/down on the daily trend), League leaderboard, one feature tip.
- Reply to questions honestly; point people at "How it works" (☰ menu).

## Decisions already made (don't reopen without the owner)
- Free, donations only. No paywall. Paid token listings maybe later, with rules: same checks for everyone, "Listed on
  request" label, never in Best idea unless it passes the same tests, written terms, owner can remove a token any time.
- Name Garage369, domain garage369.win. Repo name, file names (PulseSignal.html) and storage keys stay as they were.
- Approvals: publishing the website, deploying server functions and changing the database always need the owner's OK.
