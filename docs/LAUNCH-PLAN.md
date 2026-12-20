# Garage369 launch plan (started 20 Dec 2026)

Owner's goal: "get ready to launch so everything needs to be there ready, and slowly announce it on X with promo posts."
This file is the single source of truth for the launch. Keep it up to date (tick items, add dates). HANDOVER.md has the
engineering history; Linear (team Pulsesignal, project "Launch & business") tracks the work.

## Codex progress · 20 Dec 2026

20 Dec 17:05 UTC (Claude, owner approved): pre-launch build published (gh-pages 1f94d3d from 75f02eb, PUBLIC_LAUNCH false). Checked live: share text anonymous, no X preview tags, app starts, no errors. The site's own address and tab title remain visible to visitors.
- [x] Live Chromium at 320×568, 390×844 and 1366×768. Guide, four main tabs, Wallet, Alerts, League and race poster opened. Saved video on all three, music on at 390 px. WalletConnect picker opened and the Telegram bot lookup succeeded. These are screen sizes, not physical iPhones.
- [x] Website, recent prices, strategy records and scheduled jobs passed the existing public health check.
- [ ] Confirm actual wallet approval, League session and receipt of phone and Telegram alerts with the owner. See HANDOVER.md.
- [ ] Recheck the public site's HTML and X preview after the launch publish. Keep PUBLIC_LAUNCH false until explicit launch confirmation.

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
- [ ] **WalletConnect** · Owner believes configured on 20 Dec. Verify with real pairing. cloud.reown.com → project → Domain allowlist → add `garage369.win`. Without it, "connect any wallet
      app" fails on phones (most X visitors).
- [x] **Supabase Auth** · Owner reports URL settings saved on 20 Dec. League sign-in test pending. Authentication → URL Configuration → Site URL `https://garage369.win`, Redirect URL
      `https://garage369.win/**`. Without it, League wallet sign-in fails on the new address.
- [ ] **Telegram** · 20 Dec 15:50 UTC. @Pulsetermalbot still publicly displays “Pulse signal alerts bot”. Check this specific bot in @BotFather → /mybots → Edit Name → `Garage369` (and Edit Description). Username can stay.
- [x] **GitHub** · 20 Dec 15:50 UTC. Pages HTTPS enforcement verified on. HTTP 301 to HTTPS, then 200.
- [ ] **X account**: handle (e.g. @garage369) and profile: banner, picture (the speedometer icon), bio, link.
- [ ] **Telegram channel/group** for the community (optional but expected in PulseChain).
- [x] 20 Dec · Owner requires no name or link in pre-launch exports. League invitations and season sharing wait until launch.
- [ ] Before taking any paid token listing: quick opinion from someone who knows UK FCA financial-promotion rules.

Engineering (Codex):
- [ ] After the owner's WalletConnect + Supabase steps: test on https://garage369.win on a phone size: Connect wallet
      (browser wallet + WalletConnect), League wallet sign-in, Alerts → Telegram link, phone notification test alert.
- [x] 20 Dec · First-visit rehearsal on the real address at three screen sizes. Full-check 31/31, 75 unit files, disposable League database passed. Research passed on GitHub with verified data. Repeat on each release candidate.
- [x] 20 Dec (Claude) · Recording measured: 30 fps, 1,800 frames, 9 repeats, sound fine. Opus sound on browsers without AAC: convert before posting (HANDOVER). Still worth one real-phone recording by the owner.
- [x] 20 Dec · Anonymous token and Backtest exports. League invitations and cards paused on the branch.
- [x] 20 Dec · 1200×630 X and Open Graph preview tested in temporary Pages builds with launch on and off. Image stays outside public assets until launch.
- [x] 20 Dec · About page now explains optional sign-in, donations and trading cost limits.
- [ ] Redeploy shield-daily + whale-daily (new link in their alerts) when convenient, with owner approval.
- [x] 20 Dec · Three concurrent cold sessions with external requests returning HTTP 429 in a local simulation. Requests fell from 103/122/123 to 29/29/41 in this run. All tabs reachable, no page errors or page overflow, busy text visible. This is failure handling, not a capacity guarantee.
- [x] 20 Dec · Existing daily health workflow and tools/check-health.js cover the new domain. Repeat after release.

## Owner phone check · pending, 20 Dec

1. Use the new address in Safari and in your wallet app's browser. On iPhone, use Share → Add to Home Screen and open the installed app for push notifications (iOS 16.4+).
2. Open Wallet → Connect. Try your browser wallet, then WalletConnect in Safari. Confirm only public address access. Check that cancelling returns control.
3. Use League → Sign in with wallet on a fresh test profile. Read the sign-in message and check the domain. Stop if asked to approve a transaction, token spending or a transfer. Reload to check the session.
4. In Alerts, enable phone notifications. Use Send me a test alert and confirm receipt. Link Telegram, tap Start, return, wait at least one minute between tests and confirm Telegram receipt too. Keep codes and screenshots of personal data private.
5. Generate fresh media under Markets → Race report. Check playback and sound on the phone. Do not post the dated samples as today's results.

## Release order

1. Claude reviews the work branch. Keep PUBLIC_LAUNCH false for any owner-approved pre-launch release. Regenerate the bundle and run the full suite before publishing.
2. Separately seek approval for the shield-daily and whale-daily link refresh. Keep pro-check paused.
3. Only once the owner confirms launch, change PUBLIC_LAUNCH to true in js/02-helpers.js. Rebuild and retest. Review the staged card, newly enabled share actions and duel links. Get explicit website approval. The publishing script stages metadata on the temporary Pages copy only.
4. Telegram groups (Claude, 20 Dec): deploy telegram-bot with the group-chat code (committed, not deployed), then set
   league_config `tg_groups` = 'on' (owner approval; database change). Groups then get /check 0x… and /whales only, one
   answer per group every 10 s. Owner: tell group admins they can add the bot.
5. Confirm the HTTPS redirect, canonical link card, image response, service worker refresh and health check on the real address. Owner posts manually.

## X promo plan

- [x] 20 Dec 2026 · [30-day calendar, posting times and ready replies](X-CALENDAR.md) (Claude).
- [x] 20 Dec 2026 · [Owner-only X drafts](X-DRAFTS.md) for five anonymous teaser days, launch day and the daily and weekly rhythm. Nothing posted or scheduled.
- [x] 20 Dec 18:40 UTC · LAUNCHED. Owner confirmed ("I say go"); site published with PUBLIC_LAUNCH true; Telegram groups on. Owner posts on X at 20:00 UK.
- [ ] (was) Owner confirms launch and posting date. Keep profile links and named media private until then. PUL-50 remains open for UK review.

## Decisions already made (don't reopen without the owner)
- Free, donations only. No paywall. Paid token listings maybe later, with rules: same checks for everyone, "Listed on
  request" label, never in Best idea unless it passes the same tests, written terms, owner can remove a token any time.
- Name Garage369, domain garage369.win. Repo name, file names (PulseSignal.html) and storage keys stay as they were.
- Approvals: publishing the website, deploying server functions and changing the database always need the owner's OK.
