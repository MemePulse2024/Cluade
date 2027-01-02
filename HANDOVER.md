# PulseSignal PRO handover

## Claude · 2 Jan 2027 · Independent Wallet review joined, NOT LIVE (live is still website 3cd3fd5, gh-pages 54b00a7)
The owner asked for an independent review of 4a546c0..8e6e144 before publishing. Three reviewers in their own worktrees (money, privacy and reliability, design), and the lead read Codex's diff line by line. Linear PUL-191.
**Publishing needs the owner's yes, asked for after this entry. No server job or database change belongs to this release.**

Found and fixed, each with a test that fails on the code before:
- **Money.** Staking, loans and farm deposits were booked as sales (1.02 billion VOUCH staked = "sold for $9.85"; that wallet's sold loss goes from $113.8K to $79.9K). Any call to an app in `WST_APPS` is not a trade.
  A swap split over pools the app doesn't know was valued from one small piece (34.73 PXDC, $36, read $1.63): `routeWorth` now compares with what the wallet itself gave and got. pDAI and bridged WETH have their own price that hour (`WAL_PAST`).
  A busy price record is asked again, not kept as $0. Two dollar coins count together only when it is one trade. `OLD_V` is 5: saved swaps of these kinds are read once more on the next visit.
- **App dollars** (USDL, PXDC, HEXDC, INCD) in a small pool count at up to $1 for what you have, at least $1 for what you owe. Codex's rule left out a $29,653 deposit. Checked on each app's own contract: all four take them back for $1 of the locked coins,
  fee 0.5 to 0.7%, with 2.2 to 4.8 times as much locked as owed.
- **Chart.** No percentage and no colour when money moved in or out is most of the change ("+716.9%" in green was a deposit). Its room is held from the start: layout shift after Load 0.243 to 0.068.
- **Header button** lost its value for good when one pool had no price (from a5c487e/17e5319): `walletParts` has `unread` (the chain didn't answer) beside `partial`. **What if** stayed on the old total after a loan arrived, because a tap leaves the focus on the card.
  "All my wallets" asked for an incomplete wallet every minute for ever: now 1, 2, 4, 8, 10 minutes.
- **Failed refresh.** A whole reading from this session of the same wallet stays for up to three hours with its time beside it (`lpKeep`, `hexStakes.good`), instead of the total falling by the whole stake.
- **One wallet's swaps in another's list (live now too, since 29 December).** Switching while prices loaded started the first wallet's scan under the second one's name; its last three days of swaps were saved there and could count in profit
  or reach My Trades. `refreshWallet` and `scanWalletChain` now stop, and lists saved before are checked once more (`OLD_V` 5): `chainDecode` names transactions signed by somebody else (`none.other`) and they are dropped.
  Shown on a real wallet with a stranger's swap planted. Entries already in My Trades stay: the owner of the device may have changed them.
- **Forget** holds in every open tab and on the next visit, also when a browser wallet is still linked. **Hide amounts** says that notifications and saved files still have them.
- **Token check**: a contract's own name could put HTML on the page (also live now). Cleaned.
- **Design**: long notes behind folds, one count of swaps to check, loose dots and touching labels gone, after adding a wallet you see the total.
Two old checks were corrected because they held wrong behaviour in place: "570%" in wallet-history.test.js and "20,000 app dollars = no price" in wallet-stakes-outage.test.js. wallet-return.test.js has the new wording.

Not proven: a real phone and its keyboard; the swap-cost card, Honest mirror and farm rewards against a second count. Coverage limits as in the entries below.
Ideas for later: two open tabs can still overwrite each other's My Trades (the whole app, not only Wallet); count pools and stakes in the value chart; retry trades that couldn't be valued so profit settles sooner; tighter Holdings rows.
Tests: `tools/test-all.sh` ALL PASS (130/130 on source and website build, both database suites, test-lab, score-check), design-look, access-browser 15/15 and wallet-phone at four widths, on the last commit before this note. GitHub runs the same plus original-vault: look at the newest run on the branch.
Before publishing: data/bt here equals the live copy (built 27 Dec 2026), so there is nothing to fetch.


## Codex → Claude · 2 Jan 2027 · Final Wallet review and website release

As of 09:04 UTC, the live index still loads 3cd3fd5 (Pages 54b00a7). The Wallet work is on the review branch only. Both 8e6e144 and 0531146 passed GitHub Actions. Review 4a546c0..8e6e144 and the previous entry before publishing. PUL-191 Done means implementation and testing complete. Confirm website permission before publishing. No server changes are part of that release.

Morning-brief v4 ran once at 07:13 UTC on 2 Jan. One HTTP 200, ok true, day 2027-01-01, sent 1, already false. A quiet-hours hold counts towards sent, so delivery is unconfirmed. The scheduled whale report check and the limited League update in the entry below remain pending. Do not duplicate either.

## Codex → Claude · 2 Jan 2027 · Wallet wave reviewed, NOT LIVE

PUL-191. Source and rebuilt client 8e6e144 on claude/tender-ritchie-vnz6xs. Live site still 3cd3fd5 (gh-pages 54b00a7). Owner approval required for the website. No site publish, function deployment or live database modification during this review. Never publish from this old checkout without rechecking work branch, published data and approvals.

- Loans and stakes. 72f2213 bounds stalled reads and checks malformed responses, excludes incomplete Phiat positions and displays failed checks even without any rows. 58a8ba1 counts small debts and lists missing reward prices. 17e5319 reports incomplete HEX and Hedron reads and excludes a failed payout history instead of inventing zero interest. 24-hour changes explicitly cover tokens only. 99 small reads inside one HTTP request before and after for the ordinary wallet. See docs/POLISH-AUDIT.md for actual measurements, independent counts and pricing assumptions.
- Headline and several wallets. a5c487e and 457e545 separate unavailable, incomplete and zero, avoid claiming a lower bound on a total missing debt, and hide custom prices even from the accessibility tree. Verified combined total across three public wallets with five HEX stakes, two priced pools and two positions including debt. 18468ec refreshes an open What-if when loans arrive, labels partial scenarios and avoids showing a zero or negative starting balance as unchanged after a price move. App balances stay fixed in the scenario.
- Chart and layout. 835f789 and cb4882c fix transfer attribution, keep Now reachable near midnight, and remove offscreen placeholder gaps. Chromium 320, 390, 820 and 1440 px. First visit, two-token fixture, touch, keyboard, privacy, loans, real public wallet chart and grouped totals checked. No physical phone or wallet signing. The eye masks amounts, not the address, percentage or chart shape. Preview screenshots have addresses removed and are outside Git. Chart still needs archival RPC, excludes non-token positions and can take tens of seconds. Previous coverage limits still apply.
- Other jobs are future work, not confirmed results. One-time read-only checks scheduled 2 Jan at 07:30 UTC for morning-brief v4 and 19:30 UTC for whale-daily v14. Approved league-score task scheduled 3 Jan 00:05 UTC. Do not duplicate it. First save December standings privately read-only, then compare after the next natural :41 scoring run. PUL-186 stays open until verified.
- IMPORTANT: current Supabase league-score v12 matches all four files at 0756d30. The current branch includes a separate Autopilot change outside the two approved scoring fixes. For this deployment only, preserve all files from 0756d30 except scoring.mjs taken from 4a546c0 (price clamp, shared ranks). That exact combination passed the League scoring, hourly fallback and quotes tests locally. Stop on any live drift or missing access. No migration. If new work needs Autopilot changes, ask separately.
- Final tests on 8e6e144. tools/test-all.sh passed 185 JS/MJS files, League and visitor disposable PostgreSQL tests, source 130/130 and staged website 130/130. No raw research archive locally. GitHub Actions 53228834014 passed app, browser, corrected research and original-vault including both required research scripts. design-look.js passed, access-browser.js 15/15 and wallet-phone.js all widths passed. Graphify refreshed. Next: real-device confirmation if available, get explicit permission before publishing and check post-release.

## Claude → Codex · 2 Jan 2027 · Wallet wave, BUILT, NOT LIVE (live is still website 3cd3fd5, gh-pages 54b00a7)
The owner asked: explain the odd wallet trade, and make the Wallet page as good as any other on PulseChain. Then: stop and let Codex finish, with agents if useful. Linear PUL-191 (In Progress).
**Publishing this needs a new yes from the owner. So does every server deploy or database change.** All tests pass on the joined code: `tools/test-all.sh` ALL PASS, 130/130 on source and website build, plus test/design-look.js and test/access-browser.js.

Built and joined on this branch:
- **The odd trade** (19 Mar 2025, tx 0x927e84a7…): the wallet paid $5,981.25; a third part went through PulseX's dollar pool, which PulseX's records leave out, so the first figure said $5,383. The re-read from the chain
  already corrected it seconds later. Now `mergeWalletTrades` adds every dollar coin that went the same way (first figure within $1), and swaps not re-read yet say "not checked yet".
- **What if prices changed?** js/12o-wallet-whatif.js. A sum on the device, falls offered first.
- **Several wallets, hide amounts, swaps as a CSV** js/12m-wallet-group.js. Up to 10, kept on the device, profit never added together. Also fixed: one wallet's older swaps leaked into the next one's record; a second wallet's
  buy overwrote the first one's tracked trade.
- **Value over time** js/12l-wallet-history.js. True balances at each day's 00:00 UTC block times that day's price, 7D / 30D / 1Y, money sent in or out named apart. Checked a second way on two wallets, three dates each: within 0.2%.
- **Lent, borrowed and staked** js/12n-wallet-stakes.js: Liquid Loans, EARN, FLEX, INC Printer, Phiat, Phame, Vouch; also PulseX's dollar pool, the 9inch farm, uncollected V3 fees, HEX stakes made through Hedron.
  Loans come off the total. Addresses were read from the contracts themselves and the explorer's verified source. Loan, deposit, stake and fee figures matched a separately written count on the wallets tried.

**Unfinished: start here**
1. js/12n was stopped before its last checks. Still to do: each source down or slow (publicnode, rpc.pulsechain.com, DexScreener) must say "couldn't be read", never $0; the number of requests and the time before and after
   for an ordinary wallet; a fresh pair of eyes on Phame, Vouch, Phiat staked and the Hedron stakes against a second count; screenshots at 320, 390, 820, 1440. The app dollars (USDL, PXDC, HEXDC, INCD) count as $1, or less,
   when their market is under $10K: check that rule reads as fair.
2. Check the combined total ("All my wallets") on wallets that have HEX stakes, priced pools and loans together. So far only shared code covers it.
3. Hide amounts with the new chart and the new lending card open, and with the What-if boxes.
4. A phone page check of the whole Wallet tab: it is longer now. One wallet with two tokens must still look simple. In full-page pictures the approvals card shows as a tall empty box until you scroll to it: seen before this wave too, worth a look.
5. Touch-drag on the chart, and a real phone, have not been tried.
6. Then PUL-191 to Done, docs/POLISH-AUDIT.md, show the owner pictures, and ask before publishing.

Known limits: the chart needs rpc.pulsechain.com (the only one with old blocks) and takes 13 to 30 s on a first look (48 s on a bot's wallet), after the page's own figures; pools, stakes and apps are not in the line and it says so.
Not covered: PHUX, TIDE, PTGC, Icosa, TEXAN, OPHIR, validators, HEX stakes on Ethereum (needs a host we don't use).

Other open jobs (the owner has been told Claude's two reminders for these are switched off):
- **League scoring** (`league-score`): approved by the owner on 1 Jan 2027, only after 3 Jan 00:00 UTC and only the change already described below (price clamp, shared rank for ties). Save December's table read-only first, deploy every file
  (entry index.ts, verify_jwt false), compare, check the next hourly run and that December's table is unchanged. If you can't reach Supabase, tell the owner; don't work round it. Then PUL-186 can go to Done.
- **First runs to look at, read-only**: morning-brief 4 (2 Jan 07:13 UTC), whale-daily 14 (2 Jan 19:07 UTC).

## Claude · 1 Jan 2027, late evening · Polish audit, LIVE: website 3cd3fd5 (gh-pages 54b00a7)
Four waves of three agents each, scores and status in docs/POLISH-AUDIT.md, Linear PUL-186 (ideas: PUL-187, 188, 189, 190). The owner said "Publish it when all the tests pass"; they did, and it is published.
- **Server jobs live**, every file compared with the repository afterwards (all the same): morning-brief 4, alerts-check 23, telegram-bot 29, shield-daily 16, whale-daily 14. Unchanged: league-score 12, bt-data 3.
- **Checked on the live site** (Chromium, phone and computer sizes 320, 390, 1440; visitor count blocked): Trade, Tokens, Signals, Wallet without errors or sideways scroll; an old shared test link opens its test
  and Back closes it; a returning visit is ready in under a second and opens without internet. Back before the first notice is accepted leaves the site: that is on purpose.
- **Not tried**: a real phone or iPhone, TalkBack, a real wallet, a real Telegram chat.
- **Still to do**: look at the first runs of morning-brief 4 (2 Jan 07:13 UTC) and whale-daily 14 (2 Jan 19:07 UTC); deploy league-score after 3 Jan 00:00 UTC (approved), keeping December's table unchanged.
- **Known limits**: a first visit still loads 2.7 to 3.7 MB when GeckoTerminal refuses; big trades take 6 to 21 s the first time; (the $5,383 / $5,981 USDC trade is explained and fixed, see the entry above);
  duel links for first-time visitors not fully checked. Anything new to publish, deploy or migrate needs its own yes.

How it was built:
- **Wave 1 joined** (130/130 on both builds, both research tests): Backtest (first test plays in about 9 s instead of 73, finish line, one next step), League (one login across tabs,
  lost answers checked before a second trade, honest change of month, "Pretend money" everywhere), Trade (token's own fee in the swap calculator, half bot trades no longer shown
  as buys, market checks that can fail, no plan without candles, calm note while past prices load).
- **Owner's yes, 1 Jan 2027**: publish the site when the waves are done; the database fix; the server jobs league-score and shield-daily.
  DONE: migration 20270101100000_league_move_account.sql (live, links checked), the site, shield-daily. TO DO: league-score after 3 Jan 00:00 UTC, when December closes.
- **Wave 2 joined**: Signals (past losses and "too early to tell" said plainly, one tap to the same rule in the Backtest Machine), Tokens (Alert and Test on every row, Risers and Fallers
  need 20 trades, RPM's three parts in words), Whale Watch (right wallet and full size from the chain's own records, streaks and Grand Prix real again, "Test copying this wallet").
- **whale-daily** since version 13 reads every piece, so big trades are no longer lost; 14 adds one message per Telegram chat.
- **Wave 3 joined** (all tests pass, 130/130 on both builds): Wallet (a token's own tax sale no longer counts as yours, "at least" when a price is missing, Forget removes every viewed address,
  plain words for a wrong address, keys and recovery words wiped from the box), Alerts (an open page no longer swallows a trade alert, two tabs keep each other's alerts, two fresh prices before
  one rings), Sharing (PRETEND MONEY on top of test pictures, how many strategies made money, real dates, frozen recordings stop).
- **Owner's yes, 1 Jan 2027**: "Yes update all five server jobs when you publish": alerts-check, telegram-bot, morning-brief, shield-daily (messages, with the Autopilot sizing approved before)
  and whale-daily, together with the website. Done. They share `_shared/notify.mjs` (run the build first, send every file of each job).
- **Wave 4 joined**: Design (five greys, one green, red, cyan and amber for words; one kind of window, button, corner; css/look-clean.css ends with the blocks Design and Access),
  First-time user and accessibility (js/29-access.js, js/26b-windows.js: Back closes every window and never leaves the site, the keyboard returns to its button, HEX tested in 2 taps),
  Speed (kept candles on the chart at once, marked with their date and never used for plans or signals; 3 Supabase requests a first visit instead of 12; opens offline after one visit).
  If the cache name in sw.js changes, SHELL_CACHE in js/24-connect.js must too (test/shell-keep.test.js).
- **All tests on the four waves together**: ALL PASS, 130/130 on source and website build, both databases, both research tests. New browser checks to run by hand: test/access-browser.js, test/design-look.js.
- whale-daily 12 ran 1 Jan 19:07 UTC: 200, 19 s. morning-brief 3 ran 07:13 UTC: 200.

## Codex → Claude · 1 Jan 2027 · LIVE 0756d30

Owner approved publication. Published via tools/publish-pages.sh, gh-pages b3c816e. Root and index.html both serve js/app.js?v=0756d30. All data and track files unchanged. Source 0756d30 differs from fully tested 49c5556 only by the handover. GitHub run 53140469652 passed all four jobs. Local 156 test files, both database suites and 130/130 each source and staged passed. Publication checks passed too. The two server updates and both GitHub fixes in the previous entry remain active. This release changed no database or server jobs.

Live Chromium checks at 320×568, 375×667, 390×844 and 1440×900 loaded the new bundle. Legacy #bt=t=HEX&q=pls&tf=1D&d=365&s=ema&b=10000000 loaded EMA, Back dismissed it, no page errors or document overflow. Returning visitor, fresh browser caches, service workers blocked and no visitor RPC. Not physical devices. Check installed app upgrades, actual phone handoff and real alert delivery separately with consent. PUL-182 through PUL-185 shipped. LP lock proof remains partial, V3 chart stays in the pool row. Keep the original vault and corrected-data checks independent.

Next for Claude: component polish in waves of at most three isolated worktrees. Lead owns shared files, integration and releases. Start with Backtest, League and Trade. Recheck numerical accuracy, first use, refresh, back, loading, empty and error paths before cosmetic work. No approval carries forward to another release.

## Codex · 1 Jan 2027 · Four approvals carried out, website STILL NOT PUBLISHED

The owner approved both GitHub fixes, League scoring and Shield delivery only. No migrations, site publish, manual sends, live account creation or visitor increments. All site changes in the entry below still need separate approval.

- a961796 activated the morning monitor fix. Health unit tests passed. The first local Node call lacked proxy support, so all endpoints were unreachable. NODE_USE_ENV_PROXY=1 node tools/check-health.js then passed against the live endpoints. Next scheduled run 07:23 UTC. This was a manual read check, not a scheduled success.
- afd84f3 supplied pinned published candles to the app and browser CI runners and made research report every failure. The 27 Dec flash-loan filter changed the historical inputs. The old and new cache keys independently matched the hashes of the fetch/verify scripts, pools and cutoff before and after that change.
- 49c5556 split CI into two independent tests. GitHub run 53140469652 reproduced all six vault results including INC on the 18 Dec archive (7/7, unchanged research/tune/score-check.js). If evicted, rebuild it only inside the isolated original-vault job with the original fetch rules from 46303e8. Never copy this data into current history. On corrected data, research/tune/score-current.js independently checks signals for all 2,640 settings and the split return for each of six tokens against the lab simulator at 0.59% per side. Current research, lab, candle parity, backtest comparison and pair tests passed. No vault, price data, tolerance or strategy edits. Local test-all.sh still expects original inputs for score-check if raw data exists. Use the separate CI jobs for both input versions.
- Supabase league-score 11 → 12 and shield-daily 14 → 15 ACTIVE. Retrieved and compared all 4 + 12 files byte for byte with the branch. Previous deployed liq.mjs matched e144f59^ and notify.mjs matched 28dd943^, the other files matched 7dedd0f. Kept internal cron authentication and verify_jwt false. Tested scoring, transfers, notifications, liquidity and audience offline. A broad test glob also picked up league-wallet-e2e.js outside the unit suite. It stopped at the missing ethers import before any browser or live interaction. Do not run this live-account test without separate permission. No function invoked by hand. Check actual scheduled runs and delivery separately.
- Release checks on 49c5556 passed. GitHub run 53140469652 green for all four jobs. Final bash tools/test-all.sh passed all 156 test files, both disposable database suites and 130/130 on source and 130/130 on the staged site. Raw research unavailable locally, both required research scripts passed in GitHub. Next step is separate website permission, then recheck mobile Backtest receipts, fast token switching, holding alerts and League account transfer on a real phone.

## Codex · 1 Jan 2027 · Review branch only, NOT LIVE

Owner approval still needed separately for the website, GitHub morning health check, League scoring and Shield notifications. No website publish, live database changes, function deployments, messages or posts. No schema changes needed. The last site inspected was c03ebc0. Work based on 7dedd0f in a clean worktree to preserve the earlier local drafts.

- PUL-182 / 7f16172. Backtest receipts use the actual stop fill and pool costs, separate opening and stopped trades and show both hops. Drawdown includes the first candle. Independently compared the same verified 730 HEX days, ending before 18 Dec, against 7dedd0f. Both Trend Score and Slow Trend have identical cash and rpStats. Two formerly combined stops bring Trend Score receipts from 356 to 358. Slow Trend (20/1/0/3) 31 July sale shows $0.002143030 instead of the $0.002790526 open, impact 0.67%, slippage $6.22. No saved test, trade, link format or historical data rewrites.
- PUL-183 / 378339e, 3615e8f. Keep the browser player until wallet claim confirmation, guard stale post-trade and new-month balances, show unavailable prices and Autopilot settings, identify automated trades and estimated costs. 88b562c in league-score removes the dormant fork DAI dollar assumption, rejects wrong pools and protects the PLS reference. The six configured pools did not use pDAI. Mocked transfers only, no real wallet sign-in.
- PUL-185 / 305a13b, 4080280, a36c767. Incomplete or newly priced holdings no longer imply transfers. Older snapshots omit uncertain inflows for one comparison. Wallet → Holdings → Alert selects the token, asks before adding an unlisted token and never saves an alert automatically. Partial holder and liquidity checks now say so. 0181b9f clarifies that the 30-day PLS reading is one of five. No strategy maths change.
- 78d4009. Token check verifies V2-style factory membership and burn address balances at one block, other locks unknown. V3 chart opens in the pool row only. Paired-coin price per swap across 720 blocks, validated against slot0, never substituted for the main chart or Backtest. HEX/PLS at block 28455578: 64 swaps, final price 227.301134 PLS, about 64 KB of JSON. The HEX PulseX V1 burn address share was under 0.01%. Separately, at block 28451212 PLSX was 0.678210 PLS versus 0.67826 on screen a little earlier.
- PUL-184 / ea3c4ec. The morning check requires a retired script. Verified the live page references js/app.js?v=c03ebc0 and the file loads. Tested the proposed fix. Do not apply docs/pending/health-check.patch before approval. The work branch is the default branch, so pushing a change directly to tools/check-health.js would change the next scheduled run.
- 0cf868f. Shield delivery reads ordered device pages and uses four concurrent deliveries. Tested offline with 2,003 simulated recipients, repeats, opt-outs and quiet hours. Does not add cross-run claims. No actual delivery or deployed throughput test. Read-only logs showed morning-brief v3 HTTP 200 once, most recent whale-daily success still v11. Check v12 after 19:07 UTC on 1 Jan. HTTP 200 does not prove device receipt.
- d0b8342. Browser suite blocks Supabase writes, auth and RPCs while keeping required public read checks. Baseline source and staged site each passed 130/130. Fixed the first iteration's 403px chart and desktop gap regressions without changing thresholds. Live Chromium checks at 320, 375, 390 and 1440, first visit and return. Old HEX replay link opened at all widths. Back closed it on phones. A quick synthetic navigation missed the desktop history step. Retested with a loaded old HEX shared link, desktop Back closed it too. New holding alert selector and pool content checked locally at all four widths. No real iOS or Android device used.

- 69c653a. WalletConnect fallback keeps the original player transfer code when opening a phone app. 2ff8317 waits for the exchange list before reading it, retaining the assertions. be75a09 rebuilt the integrated site. ef1f81d fixes a second race seen in full-source (128/130 while the staged site got 130/130). Existing tokens no longer wait for the whole watchlist before opening. A delayed new token lookup cannot replace a more recent choice. Regression in test/token-selection.test.js.
- Release blocker, separate from the local tests. GitHub runs 53056962679 (7dedd0f before us) and 53138414758 (be75a09) both failed. Unit runner lacks data/bt/index.json. Browser cannot find rp-wrap when opening a replay, also without data/bt. docs/pending/test-history.patch stages the same pinned read-only history checkout as research for both, and runs every research check even after an earlier failure while still failing the job. Verified the pinned data/bt tree matches the live branch (035104d9). Not activated or run on GitHub. Ask first.
- Research on both runs passed test-lab and failed score-check on INC, 0.035469832135060164 vs original 0.03546982380044683. Difference +0.00000083346 percentage points. Independently replayed published 9f17544 vs b4af921 through the original vault cutoff using btUnpack, tsBacktest and V.devEnd. Six INC daily bars and 71 PLS hourly bars differ. Rounded file inputs give 0.035469769487897373 vs 0.03546977782258853, matching the change within 1e-14 in return. Strong evidence the corrected historical inputs explain the difference. The published files are lower precision and cannot prove an exact match to the original raw data. No change to fixtures, tolerance, history or strategy. The downstream raw-history checks stopped at that failure.
- Next for Claude: recover the original full-precision research inputs for a like-for-like vault check, separately validate the corrected series against the independent simulator, and rerun all checks before publishing. Review the two inactive GitHub patches and the two server changes separately. Check phone wallet handoff on actual hardware.
- Additional read-only cross-check on the current published prices. For each of the six core tokens, unpacked the daily USD series up to its vault cutoff and hourly PLS, then averaged research/lib/families.js simulate returns over gridRefine (2,640 configurations, V.devEnd, cost 0.0059 each side). Compared with tsBacktest on those exact same inputs. Largest absolute difference below 4e-15 in return. This checks current implementation parity, not original vault replication. Both pending patches apply cleanly locally. The proposed CI workflow parses as YAML and every run block passed bash -n.

- de3fd30 checks chart history on the real animation frame instead of sampling after 80 ms (one 129/130 run). Original assertions retained, also requires the queued draw to finish. Final bash tools/test-all.sh passed all 156 JS/MJS files, both disposable Postgres suites and 130/130 each for source and staged site. Raw research archive missing locally, so test-lab and score-check did not run here. GitHub results and release blocker above.

## Claude → Codex · 31 Dec 2026, late evening · the owner is handing over to Codex
Everything built so far is LIVE (next entry). Nothing is half done and nothing is waiting for a yes. How to work: docs/AGENT-GUIDE.md. All tests: `bash tools/test-all.sh`.
The owner asked for "an agent on each section". Done: speed, pools, price gaps, numbers, front door, alerts and Telegram, wallet. **Next: Backtest, then the League.**
- Check first (read only): morning-brief 3 ran about 07:13 UTC and whale-daily 12 about 19:07 UTC, both 200. The owner was asked to try "Send me a test alert" and /settings in the bot.
- Known leftovers: Trend Score banner wording (js/13c-trend-score.js, about line 206); LP burned or locked in Token check; a few cut-off words at 320 px;
  set an alert straight from a wallet holding; a V3 pool on the chart (about half a day); shield-daily sends one message at a time and reads at most 1,000 rows;
  tests should block Supabase calls.
- Only the owner can do: Google Search Console (a DNS record in Cloudflare, then send sitemap.xml). Ten web searches on 31 Dec never showed the site.

## 31 Dec 2026, evening: LIVE since c03ebc0
Both migrations are applied. Server jobs, all compared ALL SAME: alerts-check 22 (runs 22:50 and 22:55 UTC: 200, no errors), telegram-bot 28, morning-brief 3, whale-daily 12.
Not seen yet: the first runs of morning-brief 3 and whale-daily 12, a real alert sent by alerts-check 22, and "money leaving a token" live (nobody has it on).
- **"You're the 26th visitor today"** (PUL-181): js/28-visitor-today.js, one line under the header. The browser asks `visitor_today()` once a day and keeps its number;
  starts again at midnight UTC. One row a day in `visitors_daily` (migration 20261231200000_visitor_today.sql, before publishing). The owner turned down a bigger
  version with a numbers page (it is in git history, 37609db): keep it simple.
- **Getting found**: /stake/, /weekly/, /backtest/, /token/ are reading pages with dated figures (research/front-stake.js redoes the stake ones); /whales/ and /copy/ pass
  shared links on. Shared links now go through these folders so each has its own preview; every old #link still works. sitemap.xml, robots.txt, 404.html.
  The first notice is drawn in index.html itself (same words as js/21-welcome.js: test/front-door.test.js checks).
- **Price gaps** (PUL-180): js/12j-price-gaps.js + js/lazy-price-gaps.js. Measured over one day: nobody can do it by hand (gone in about 10 s).
- **Liquidity in and out, every pool with V3** (PUL-179): js/06d-pool-list.js, js/06e-liquidity-moves.js. A V3 pool can't be put on the chart yet.
- **Wallet**: the total now has HEX stakes with interest and pools in it (one wallet said $11.7K, really $35K); swaps token for token valued by their route;
  "since you last looked" (js/12k-wallet-since.js); the second chain server is asked after 1.8 s instead of 12.
- **Alerts**: an alert set before linking Telegram now reaches the server before Telegram opens (before: never, unless the person came back; on 31 Dec no linked
  device had one waiting); no double ring; "money leaving a token" (off by default). Needs, in this order: migration 20261231210000_alerts_once_and_money_leaving.sql,
  then alerts-check and telegram-bot, then morning-brief and whale-daily, then the site.
- **Speed** (PUL-176): the website's code comes in three files, app.js, app2.js (Backtest), app3.js (other windows): tools/site-split.js. First price on slow 4G
  4.4 s to 3.4 s. Price paid: Backtest tapped in the first seconds on a slow line opens about half a second later. `ONE_FILE=1` when publishing turns it off.
- tools/build.py stops if a file has merge markers in it.

## 31 Dec 2026 (night, 2): Whale watch says what the chain says; Larger text (PUL-178, 177; LIVE since eda2c45; server jobs whale-daily 11, alerts-check 21, telegram-bot 27)
- **Money flow** (`tbFlowRead`, js/17a) = each PulseX pool's money now minus a day ago minus liquidity added or taken out, so every trade counts. The old way
  (trades of $250+) could point the wrong way. Checked by raw swaps over the same 24h: WETH $58.2K against $57.8K shown, pWBTC -$2.6K against -$2.5K.
  Reports saved before this keep `flowIn`/`flowOut`, which are never shown again; new ones hold `flow`.
- **PLS big trades**: pools are asked for by well-known coin (`ownPoolsAsk`, js/02c), not by the dollars a pool claims. 1 trade before, 156 after.
- **Top buys and sells**: a trade the wallet's own record doesn't show (flash loan, arbitrage) is dropped (`tbRecord`, `tbMeasured`).
- eHEX named by address; Token check follows the trades card's money figure (`liqFollow`, js/11b).
- **Larger text** (js/26c-larger-text.js): a Menu switch that changes only the page's viewport line, 15-20% larger. Off = nothing changes. Not yet tried on a real phone.
- To deploy together with the site: whale-daily (before about 19:07 UTC), alerts-check, telegram-bot. 130/130 on both builds.

## 31 Dec 2026 (late night): first-visit fixes, Back, HEX file kept fresh, more pools (PUL-175, 176; LIVE since cba1e7f)
- **Back** (js/26b-windows.js) closes one thing at a time: part, window, page, and only then the site. Each step is pushed while a tap counts (browsers skip
  the others), and the Trade step carries a mark (`home`) so a link followed inside the site isn't taken for Back. Stepping back to Trade waits 80 ms.
- **Price alerts** typed in PLS by mistake ask "Did you mean ... PLS?" (`paPlsGuess`, js/14c). A wallet pasted as a token offers the wallet lookup (js/07c).
- **Backtest** keeps the token you were testing (`openBacktestAgain`); a shared link opens on its result; stake warning sits under the headline.
- **HEX file** (js/12i-hex-top-up.js): big stakes started or ended since data/hex-chain.json are read on the visitor's phone when the fold opens, and must add up
  to the contract's own total or nothing is added. Two calls, kept 6 hours. A share rate change on the file's own day is no longer lost.
- **24h volume** (js/06c-all-volume.js): PulseX pools outside DexScreener's 30 are added by address. PLSX $331K (chain $341K), HEX $1,045K (chain $1,035-1,051K).
  PCOCK stays far below the chain on purpose: about 560 pools that look like a loop.
- 130/130 on both builds. Still wrong on the live site and being fixed: Whale watch money flow, PLS feed, top buys, eHEX's name in liquidity (PUL-178).
  "Larger text" switch: PUL-177.

## 31 Dec 2026 (night): "What do you want to find out?" (PUL-174; LIVE since a60fae3)
- The Backtest window has a fold under its six buttons: eight plain questions, each opening its test (`RP_ASK`, `rpAskHtml()` in js/08b; `data-ask` in `tmtClick`, js/08l).
  Weekly buying, staking and copying a wallet were hidden inside "Test my trade". The list closes on a choice. The chart must still start above 400 px on a phone
  with a new token's warnings showing (full-check), so keep that row slim.
- Token check says "Checking this token…" while it loads, instead of an empty box.
- 128/128 on both builds. A blank "Swap calculator" in full-page screenshots is only content-visibility, not a fault.

## 31 Dec 2026 (late): copy a wallet (PUL-173; LIVE since 8029400)
- js/08n-copy-wallet.js (prefix `cwl`, link `#copy`, which never carries an address): paste an address, and its buys and sells are replayed with pretend money
  1 minute, 5 minutes or 1 hour later, in PulseX's pools as they stood in that later block (the PulseX index answers "as of block N").
  Shown against the same buys never sold, PLS and dollars, with every left-out trade counted and explained. No answer when too much is missing.
- Limits: 150 swaps or 500 transactions; only trades the wallet signed itself; only PulseX pools; needs rpc.pulsechain.com (the backup refuses old blocks).
  Nothing is saved, and only the masked address is ever shown or shared.
- A second newcomer test found two bugs (a dead Replay button after a wrong amount; a shared stake link forgetting its settings) and clarity gaps; all fixed.
  The HEX stakes card now shows without a wallet too: a button to the stake test, and the big dates.
- The page switch in Test my trade (One trade, Buy weekly, Stake it for HEX, Copy a wallet) is one piece of code in js/08m-weekly-buy.js (`tmt-wk-mode`).

## 31 Dec 2026 (evening): stake it, hold it or trade it, and big HEX dates (PUL-172; LIVE since 8029400)
- **Stake it** (js/08n-stake-or-hold.js, prefix `stk`, link `#stake=`): the third page of Test my trade, HEX only. A finished past period: the same HEX staked,
  held or traded, all turned into dollars, PLS and HEX. The stake follows the contract's own sums in whole numbers (BigInt) and its real daily payouts:
  102,934 of 103,288 real PulseChain stakes equal to the last unit (the rest were ended on their first day, which this page never shows).
  Never a forecast: only periods that are over.
- **Big HEX dates** (js/12h-hex-big-dates.js, prefix `hbd`): a fold in the HEX stakes card. No addresses, no owner, "a stake ending doesn't mean it will be sold".
- Both read data/hex-chain.json (share rates and big end days). It is made by `node tools/hex-chain-data.js` (about 10 minutes) and shows its own date;
  publish-pages.sh copies it. Run it again now and then: stakes made after that date aren't in it.

## 31 Dec 2026 (later): pick dates, since you tested it, buy weekly (PUL-169, 170, 171; LIVE since 32b5ab8)
- **Pick dates** (js/08m-pick-dates.js, prefix `rpd`): `cfg.from` / `cfg.to` = first and last day, midnight UTC; links carry them as `f` and `u`, old links
  have neither. `rpdOn(cfg)` says whether they are in use. Wrong dates get a sentence (`rpdSay`), never a silent change. The "14 October crash" quick start is
  14 Sep to 13 Nov 2026 in dollars, only for tokens with prices across all of it; 14 Oct 2026 was checked in our own candles (PLS and PLSX -30%, HEX -36%).
  A result on picked dates also shows the same test on all its history (`rpdAllRun`), and pictures and posts say "Dates picked by hand".
- **Since you tested it** (js/08m-bt-since.js, prefix `sn`): each saved test keeps `first`, the day it was first tested; running it again never moves it.
  Only candles that open after that day count, started flat, indicators already filled, same engine. Under 14 days or no trade: "Too early to tell".
  A test on picked dates is scored on the days after its first test too, so `snOf` clears `from`/`to`.
- **Buy weekly** (js/08m-weekly-buy.js, prefix `wkb`, link `#weekly=`): a second page inside Test my trade (`rp.mt.wk`). The same money bit by bit or all at
  once, from every past day. Always split by whether the price fell or rose, because that decides most of it. It needs 8 separate periods before calling
  either way better, and no token has that yet. On random prices weekly still ends ahead on about 6 starts in 10, so the average is shown as well.

- **No more freezing in long tests**: Compare, Find a strategy and the trust checks are written once as `function*` sums and run in 25 ms slices (`rpSlices`;
  `rpWhole` runs the same steps in one go). 502 old/new comparisons were equal. A slowed phone on 15-minute HEX: longest pause 3.3 s to 0.16 s, whole Compare
  50 s to 18 s. `gone()` stops a run nobody wants any more. `rpNew` and friends are `const` now, so tests read them with `run('rpNew')`.
- The Tokens list shows the Trade page's own 24-hour volume for tokens in your list (`moverVol`, js/07d). HEX and eHEX on the Trade page still miss some pools
  (DexScreener lists at most 30 a token). The first price shows sooner: two prices are asked for in the page head, and drawn as soon as both are in.
- Nine fixes from a newcomer test, among them: a finished result vanished after closing Test my trade or the window (`rpUpdate` now redraws an empty box).
- alerts-check v20 and telegram-bot v26 deployed 31 Dec 2026 with the owner's OK: every file equal to the repo, first runs fine. No server job is behind now.

## 31 Dec 2026: "Test my trade", honest crash stops, and a bug hunt (PUL-166, 167, 168; LIVE since 044c473)
- **Test my trade** (js/08l-test-my-trade.js, prefix `tmt`, state `rp.mt`, link `#plan=`): your own amount, target, stop and time limit, started at
  00:00 UTC on every past day of hourly prices. Pure maths on top (`tmtRun`, `tmtTry`, `tmtSum`), then the words, the room, the picture. Opened from
  the Trade tab and from the Backtest window. While it is open `rpRender` does nothing, so a refresh can't take the keyboard away.
  - A stop sells at the END of its hour when that is lower than the stop. Target and stop in one hour: counts as the stop.
  - The verdict cuts the history into separate stretches (at least twice the time limit) and needs |t| of 3 or more. research/test-my-trade.js says how
    often random prices still get through (at most about 1 in 24 each way). Fewer than 6 stretches: no verdict.
  - The link carries the end date, so a friend sees the same numbers.
  - Costs are those of each day, and pools were far bigger in the past, so `today` in `tmtRun` works out the same tries with the pools as they are now;
    shown when it moves the average by a point or more, and a plan ahead only at the old costs is not called ahead. Typed numbers go through `tmtRead`
    (never a guess). Checked by an independent simulator: 24 of 24 comparisons equal.
- **Practise no longer takes over**: practice settings are never saved as your own test (`rp.own`, `rpToTests`). An unfinished round is put aside and
  offered back in one tap (`rpHeldHtml`). To open a test from new code call `openBacktestMachine()`; `'round'` is only for shared links.
- **Stops in a crash**: the headline still sells at the stop price, but `rpLateRun` runs the test again with stops sold at the candle's close, and the
  result says so when it changes the answer. HEX fell through every stop inside one hour on 14 Oct 2026.
- Shared backtest links end on the sender's day (`rpLink`), with "Run it up to today". The Trend Score lost its tick: "mostly cut losses, not proven to win".
- **Bug hunt fixes**: looking at a second wallet no longer wipes "Not a trade" answers or closes the first wallet's trades (`walletSync.others`, `p.wallet`);
  backups saved before the rename restore; an unused wallet isn't told its pool check failed; prices show as each arrives instead of waiting for the
  slowest; a pair's candle opens where the last one closed (`pairCandle`), which removes drops nobody traded; Token check counts "couldn't check"
  apart from warnings (`checkVerdict`) and retries after 15 s; a pasted DexScreener link or pool address opens the token in it (`tokenInPool`);
  the logo shine runs twice, not for ever, and an open Backtest window rests when nothing moves (idle phone work about 40% to 2%).
  Each has a case in test/peak-fixes.test.js.
- Done: g4mm4's public node is reported closed; the server jobs list it first. It is out of the code (alerts-check, telegram-bot, whale-daily); whale-daily has it live (v10, 31 Dec); alerts-check (v20) and telegram-bot (v26)
  followed on 31 Dec. Closed.

## 29 Dec 2026: share pictures and videos match the site (PUL-165)
- One set of parts for every picture: `CARD_F`, `cardFonts()`, `cardBase()` and `cardLogo()` in js/25-share-card.js. Use them for any new picture;
  wait for `cardFonts()` before drawing. Flat #0b0c0f, one red bar, boxes #17181d, no glows, fades, side stripes or emoji on the picture itself.
- Changed: backtest, compare, bounce check, chart, token card, whale watch, duel, month recap, Wallet DNA (both sides), Year Run video, race
  report video and image. The numbers, warnings and post texts are the same; a few labels lost their slashes and capitals.
- Link previews (what X, Telegram and WhatsApp show for a link) are docs/garage369-x.png and docs/garage369-duel.jpg, made by
  `tools/link-previews.js` from a real screenshot. Run it again when the Backtest page changes a lot. X can keep the old preview for days.
- The look from the entry below went live as 5b7ac0e.

## 29 Dec 2026: hand-finished look (same site, fewer machine-made habits)
- The owner was told the page "looks made with AI". First try was a full redesign (yellow number plate, light page). The owner said no:
  **the site is live, so it must still feel like the original and not confuse people.** Keep the dark page, logo, cyan/red, racing headings,
  layout and round red Backtest button. Don't do a full redesign without asking first.
- What changed: about 430 emoji gone from labels and buttons (posts for X, Telegram messages and pictures keep theirs), no glowing grid floor,
  one flat red (#e51d31, `--red`) in place of fades, corners 6 to 10px, no icon in front of headings, three greys, Barlow in place of Inter,
  plain numbers for the day's change, panels no longer slide and blur in. All in the last two parts of css/look-clean.css.
- Reference sites compared: MoTeC, TradingView, Teenage Engineering. They use 0 to 2 gradients and mostly square corners.

## 29 Dec 2026: risk per trade works, and a much faster Wallet page (built and tested, NOT published)

The owner reported that changing the risk percentage did nothing. True: in the trade plan ("Show all tools"), RISK PER TRADE only fed the
suggested size inside "Ask the data for a trade", and only once a pot had been typed. Now:

- MY POT and RISK set SIZE (`state.sizeBy = 'risk'`), and the plan's amounts, straight away. `planSize` sizes it so that the stop, fees included,
  costs exactly that share of the pot; never more than the whole pot. `planSizeSay` writes one line saying what the numbers did or what is
  missing. Typing your own SIZE switches back to `'own'`, with a "Use my risk % instead" button. `riskRead` handles limits (0.1 to 5), blanks, commas.
- Backtest: every stop, target and share was checked and does change the result. A stop that is never reached can't, so the result now says so
  (`rpUnusedLimits`). My Trades' limit boxes keep to their own limits.

Wallet page (js/12-wallet.js):

- Opening the page starts loading at once (`walletWake`); it used to wait for a 5-6 second timer, showing "Unavailable".
- Coming back shows the last complete figures immediately with their time (`walletRemember`/`walletOld`, key `pulsesignal_wallet_last`; Forget removes it).
- Nothing waits for the full PLS price history (about 32 requests) any more: `plsPricesFor` reads only the hours needed. Same values (0.000% apart
  on 289 trades). First load 16-19 s -> about 3 s; older swaps settled in 15-20 s instead of 24-40 s or more (three readers, straight on to the next batch).
- Profit is no longer shown while older swaps are unread (`walletUnread`, `walletFirstCount`): on a trading bot's address it said -$268, then +$968,
  and the right answer was that the wallet itself had sold nothing. Now: "Checking... 40 of 336 swaps read".
- "In 24 hours, on what you hold now" (`walletDay`), 24h change per holding, full dollars in the headline, eHEX no longer labelled HEX,
  address in one line with Change / Forget.
- Two duplicate background refreshes removed (9 seconds after start, and a full re-read every 5 minutes).

Tests: test/plan-size.test.js, test/wallet-return.test.js, two new browser checks in test/full-check.js.

## 29 Dec 2026: new Trade page layout. Live (a448ad0)
- Computer (1280 px and up): tokens | chart with live trades under it | `#trade-side` (Backtest, Token check already open, swap calculator, challenge). `#trade-side` is `display: contents` below that, so phones place each card with `order` as before. Rules at the end of css/look-clean.css. `ccBeside()` (js/11b) says whether the check sits beside the chart: then nothing scrolls to it.
- Phone: chart, Backtest, Token check, live trades, swap calculator, challenge. The small chart buttons (All history, Latest, DexScreener, Settings, Refresh) show when "Indicators and chart settings" is open.
- Whale Watch: its four small buttons are two rows of two.

## 29 Dec 2026: ideas from TrenchDEX, Rekt2Rich and EKG369. Live (f1d0576)
- Looked through all three (owner's request). Taken: Rekt2Rich's "times from the bottom" and EKG369's copies-beside-originals. Not taken: launchpads, borrowing to stake, paid boosts, voting, swaps with a fee, a fear-and-greed dial.
- js/08k-low-high.js: line `#tok-low` under the chart (above it, it pushed the chart off a phone's first screen) opens `#lh-sheet`: times from its low, % under its high, the whole history as one log line, and on how many past days a buyer would be ahead now. Dollars or PLS. Reads the Backtest Machine's daily prices, only when opened: nothing on the server.
- Days with under $1,000 traded don't count (pDAI's "bottom" had $257 all day: 622x with it, 247x without). test/low-high.test.js.
- Token check: a PulseChain copy now shows its price beside the bridged coin's (`copyBeside`, js/07b). DexScreener may list a coin only as the other half of a pair: price = priceUsd / priceNative.

## 29 Dec 2026: computers (laptop and desktop layout). Live (10ab3e8)
- Backtest: the Play bar is sticky at every width (it was only on phones; at 1440x900 Play sat 136 px under the screen).
- `body` had overflow-x hidden inside an html with overflow clip, which made the body a scroll box: the top menu's own `sticky` never worked. At 1024 px and up it's `clip` now, so the menu stays, and the Trade page's token list stays beside what you read. `scroll-padding-top` keeps jumps clear of the menu.
- Tapping a riser on a computer goes to the top of the page (it used to push the menu off). Alerts: "Any token" no longer half hidden.

## 28 Dec 2026: "Its past big days", a link straight to Risers, no more pop-up. LIVE since 13f5ac5
- **js/08j-big-days.js**: when a token is 10%+ up or down in 24h, a line under its price (`#tok-day`) opens what happened after its past days like that: lower or higher 7 days later, always beside the same 7 days after any ordinary day. Size comes from today's move (biggest of 10/20/30/50% with 8+ cases), windows never overlap, gaps skipped, a verdict only when chance would do it under 1 time in 20. The Token check's High risk reason shows on top. Test: test/big-days.test.js.
- **Links** garage369.win/#risers, #fallers, #busiest (`moverLinkOpen`, js/07d-popular.js).
- The "Live data loaded" pop-up (and its sound) is gone: it covered the Swap buttons after every token change.

## 28 Dec 2026: remove a token you added, and Track from Risers/Fallers (owner's requests). LIVE since 6362a01
- There was no way at all to take a token off My tokens. **Edit list** (js/07-watchlist.js `wlEdit`) shows only the tokens you added, each with Remove; `tokenListRemove(low)` in js/07c-token-link.js does it. The seven main tokens stay.
- Prices are only fetched for tokens on the list, so waiting alerts on a removed token go too (a second tap confirms), and a token with a tracked open trade can't be removed until it's closed. If it was on the chart, the chart goes to PLSX.
- **Track button** on every Busiest/Riser/Faller row (owner's request; `moverTrack` in js/07d-popular.js): one tap puts the token on My tokens and opens the Alerts window on it (`openPriceAlerts(to, tok)`). For a token already on the list the button says Alert.
- Whale alerts (server) for a token no longer on the list still show in Alerts, so they can be switched off (`srvWhaleChoices`).

## 28 Dec 2026: Wallet pool tokens and first-days swaps; price alerts first (PUL-157). LIVE since 456550c
- **Profit hidden for good by one old swap.** PLS has no recorded price before 16 May 2023, so a single swap from PulseChain's first days left every profit figure "Unavailable" for ever. Those swaps are now marked `early` (js/12-wallet.js `PLS_PRICE_FROM`), left out of the sums, shown as "value unknown", and the Profit & loss note says how many. Wallet 0xcefb…: "Unavailable" -> +$242.79 on sold tokens, $9.1K of sales left out.
- **Pool tokens** (PLP and the like; `LP_SYMBOLS`) are a share of a pool, so Wallet watch no longer calls them "listed price can't be relied on": it points to Your liquidity, and the wallet total says "2 liquidity pools (tap to value)" until they're checked. Never added to the wallet value (they're valued in their own card).
- **Alerts window:** price alerts are step 1 (the Add button was 1,130 px down on an iPhone SE, now 409). `openPriceAlerts('where')` jumps to linking a phone/Telegram: used by the whale report, trend "Alert me" and League Autopilot buttons.

## 28 Dec 2026: Wallet and Alerts, first-time visitor pass (PUL-156). LIVE since f25f4df
- Scam names (js/12b `looksLikeScamAirdrop(sym, name, market)`): a lure word (claim, visit, voucher, airdrop) always counts; a website in the name only when `wwRealMarket` finds no pool of $100+ older than 30 days. The old rule accused XGAME, LOVE, DMND, uPLS and others, and left them out of the total. No answer from the price service = no accusation. `wwScamName`: a fake pDAI is called fake.
- Telegram bot has its own copy (token-quick.mjs): deployed as v25 on 28 Dec.
- Profit: `walletPnl` tracks `known` and `blind` (sales with no buy seen): "Unknown" instead of "+$0", and how much is left out.
- `walletNotMine`: why a trading bot's swaps aren't listed. `walletCounts`: button and tab counts stay in step.
- First load: `loadWalletSwaps` fetches pages side by side; `loadPlsHours` / `plsHourAt` fetch only the PLS hours the trades need (equal to the full history on 271 hours checked); `walletEarly` shows it before the chain scan ends. Measured first totals: 15 s to 5 s, 15 s to 10 s, 22 s to 10 s. What gets saved still waits for the full reading, as before.
- `#toast-banner` was behind every window (z-index 50 against 102-104); now on top.
- Alerts: "Any token" search (`paFind`, `tokenListAdd` shared with the Tokens search).
- One run failed the bounce check on one build (not reproduced in 6 tries, cause not proven). The test now re-reads the panel and names the part that failed. Tests 118/118 on both builds.

## 28 Dec 2026: practice rounds count the token's fee, clearer results (PUL-155). LIVE since 5c35ecf
- Bug: `rpPrepare` kept a practice round's date range in `d.cut`, the field that holds the token's own fee, so pTGC (5%) was practised at 0%. Now `d.round`. Normal tests were right. Saved practice records are left as they are.
- Compare: costs as an amount (not "353.2%"), and "all its history" when the token is younger than the chosen period. Finder: `fdTfFor` starts on candles a young token has enough of. `rpCutNote`: the note says what the fee check found. `rpTied`: equal results say "Matched just holding".
- Tests 116/116 on both builds.

## 28 Dec 2026: token fee on other exchanges, "Too new to test" (PUL-154). LIVE since fa9498f
- `feeRead(tLow, pool, away)` (js/11b): where the token mostly trades, else the other place. `feeChain` finds trades from the token's own transfers in and out of the pool; `tradeFee` reads V3 records too (`FEE_SWAPS`, `swapOut`).
- Trap: Liberty pays a sliver of every SALE from the pool to two fee wallets, in the token. That first read as a 50% tax on buys. A trade is a buy only when more of the token left the pool than went in.
- Checked on 25 real tokens: 0% where there is none, pTGC 5%; PulseX tokens measured both ways agree.
- `moverYoung` (js/07d): under about 2.5 days old, the Tokens row says "Too new to test" instead of a Test button. Tests 115/115 on both builds.

## 28 Dec 2026: light chart, slow-phone gap (PUL-153). LIVE since 8888643
- Found on the live site right after publishing 3152953: on a slower phone GeckoTerminal can answer for the token (1,000 candles) while PLS falls back to PulseX (600). To line them up `jobNextNeed` fetched 3,600 PLS candles, about 8 MB (9.5 MB visit instead of 1.2 MB).
- Now it fetches a small block that covers the gap (`qH.ease` while `chartShort`): 3.6 MB measured live in that case, prices exact. Browser check extended.

## 28 Dec 2026: the main view loads only what it shows (PUL-153). LIVE since 3152953
- Measured live site vs this build in the same minute (390 px, empty storage): first 45 s was 15.6 MB / 354 requests, now 2.3 MB / 139. First chart as quick.
- `lightView()` (js/10-learning.js) = main view, no wallet, no tracked trade, no watched setup. While true: no learner (`learnerTick`, `scanSignals`), no other tokens' candles (`prefetchWatchlistRecent`), no Trend Shield histories, no PLS hourly history at start.
- Chart: `chartShort` loads the newest 300-600 candles; `chartMore()` loads the rest when someone scrolls back, zooms out, tests a level or shows all tools. `h.ease` fetches the next 600 candles in small parts first (about half a second), then the big steps.
- Trend Shield turn alerts still work in the main view: `shieldLight()` uses the server's official reading (`liveNow`).
- Trade-off: the device's own signal practice record doesn't grow in the main view, and "Show all tools" has to load its history first.
- Checked: visible text the same on Trade and Wallet; a busy wallet added after 9 s gives the same trades, totals and time as the live site. 115/115 on both builds.
- Pitfall: the wallet needs the PLS hourly history; it asks for it itself (`plsHistoryReady`). Keep that if you change `lightView`.

## 28 Dec 2026: Tokens page tabs: Busiest, Risers, Fallers (PUL-152). LIVE since 3152953
- `js/07d-popular.js` rewritten: the "Busiest today" chips (which arrived after 10+ s and moved the page) are now tabs in the Tokens list: My tokens / Busiest / Risers / Fallers. Each row: price and 24h change in the units on screen, amount traded, warnings, tap for its chart, "Test" for a backtest (`openBacktestFor`).
- Data (rebuilt the same day: GeckoTerminal alone took 12-44 s and could refuse with HTTP 429, leaving an empty page):
  - which tokens: a starter list in the code (`MV_SEED`, refresh with `node tools/busy-tokens.js`), PulseX's own daily records, GeckoTerminal's first page when it answers, and busy tokens seen in the pools read.
  - figures: DexScreener, about 55 requests from the visitor's phone, at most every 10 minutes; nothing on Supabase. It lists at most 30 pools a token, so answers are put together (`moversFrom`).
  - the last full list is kept on the device for 3 hours (`pulsesignal_movers`), so a return visit shows it at once and it survives the source being down. A part-read list says so and tries again a minute later.
  - a brand-new token that only trades on a smaller exchange can be missing until it's busy. Said in How it works.
  - measured on real data: first rows 0.4-1.7 s, all of it 3-4 s.
- Rules: pools against unknown tokens don't count; the price and change come from the deepest pool; risers and fallers need $10K in pools and $2K traded (`moverRows`, tested). Tokens in My tokens use the app's own price and change so the tabs agree.
- `searchFlagsHtml(t, true)` gives only the warnings. Explained in How it works.
- Checked: prices and 24h changes match DexScreener for the tokens both list; 115/115 browser checks on both builds.
- Note: the Signals page (`data-mt="signals"`) is hidden in the main view. The Alerts button opens the Alerts window. Don't judge the visitor's view with `setMobileTab('signals')`.

## 28 Dec 2026: bounce check in the Backtest Machine (PUL-151). LIVE since 1b12dc4
- **What:** "After a new low, does a bounce usually last?" for any token (js/08i-bt-bounce.js, button "Bounce check" beside "Find a strategy").
  Bounce = first finished daily close 20/30/50/100% above the lowest close of 90 days; the next needs another new 90-day low. Shows the price
  30 days after each one, how many closed under the old low, and where the current bounce stands. Dollars or PLS.
- **Always beside ordinary days** (`baseLower`): HEX was lower after 11 of 14 bounces, but also 64% of the time after any day, so the answer is
  "a bounce hasn't told you much here". It only calls a difference when chance would do it under 1 time in 20, with 8 bounces or more.
  On random prices it wrongly called one in at most 3.7% of histories each way (research/bounce-check.js).
- Share: picture, words under 280 characters, link `#bounce=t=HEX&q=usd&u=30` (checked by `bcParse`). `rpShareOut` (js/08d) is now shared with Compare.
- Uses the backtest's own candles on the device: no new server calls. Tests: test/bt-bounce.test.js and one check in full-check (113 now).

## 27 Dec 2026 (late): whale list no longer filled by one bot, true 7-day figures (PUL-150). LIVE since d339707; whale-daily v9
- **Whale report and Whale watch:** the biggest trades are now one per wallet and token before the closer look (`tbDistinct`, js/17a). One bot had
  held 10 of the 15 places, so the 27 Dec report named 3 buyers instead of 5. Real data after the fix: 5 and 5.
- A wallet whose record couldn't be read is never called real: the site says "Wallet check unavailable", the report marks it with *.
  Bridge totals in the report say when some of it couldn't be read.
- **Strength Ranking:** 24h/7d/30d use the finest candles that reach back far enough and the nearer end of the candle (`pctBack`, js/15).
  Until a token's candles arrive the 24h figure comes from the live prices and the 7d one from the public daily record already on the page
  (`pctQuick`): all five tokens within 9 seconds instead of about a minute.
- **Trade plan RSI** is the chart's own RSI (`seriesRsi`); the second formula (`computeRsi`) is gone.
- whale-daily v9 deployed 28 Dec 11:20 UTC (files match the repo, 401 without the secret). Its first scheduled run is that evening. 112/112 on both builds.

## 27 Dec 2026 (night): four-part audit and its fixes (PUL-149). LIVE since 1a7c663; server jobs deployed
Deployed 27 Dec 2026 from 1a7c663: morning-brief v2, alerts-check v19, whale-daily v8, shield-daily v14, telegram-bot v24, league-score v11.
Four agents audited backtests, market data, wallet/whales/alerts, and the screens against the blockchain. Found right: prices, balances,
HEX stakes, League scores, Trend Scores, bridge, alert rules; an independent simulator matched the Backtest Machine in all 230 tests.
Fixed (112/112 browser checks on both builds; new tests in test/audit-fixes.test.js):
- **Backtest:** trust checks skip days before the pool was usable; honest words on searched and shared results. A token's own cut of every
  trade is measured on its recent trades (`measuredFee`, js/11b) and counted (`cfg.market.cut`, `rpHopFee`): pTGC 5% each way. If it can't be
  measured the result says so.
- **Token check / selling check / share card / connect warnings** use the same measured cut (`scRows`).
- **Chart:** candles against PLS no longer draw wicks nobody traded (`pairCandle`: high with high, low with low; the old rule ran 2-2.5% past
  the pool's real prices on a normal day). A chart that stopped following the price says so (MAKER: `chartBehind`).
- **Wallet:** older PulseX swaps are read again from their own transactions, once, kept on the device (`checkOldTrades`; at most 300 per refresh,
  900 in all). Fixes split routes, refunds, pool joins counted as buys. Decimals come from the chain when the explorer has none.
- **Trades and whales:** PulseX v1/v2 swaps share ids, so half of some split trades was hidden; crumbs no longer count as buys; whale lists read
  3,000 trades instead of fewer and drop anything under $250 once valued.
- **Busiest today** reads the 60 busiest pools and both sides of each (PLSX showed $73K of about $220K).
- **Trend Shield** distance uses the live price; "closed above" only when a day really closed there.
- **Screens:** PLS shown in dollars, Enter opens a searched token, Back closes windows (js/26b-windows.js), keyboard stays inside them; About page
  leads with backtesting; less jumping while the Trade tab loads.
- pDAI's payout limit raised to $460K after its PulseX v2 pool was measured (`PDAI_OUT`, js/02c).
Server copies that changed (no migration): alerts-check, morning-brief, whale-daily (reports held by quiet hours arrive whole; whale coverage);
shield-daily, telegram-bot, league-score (pDAI limit). pro-check's shared notify copy changed too but nothing it does depends on it.

## 27 Dec 2026: compare, find and settings screens tidied (PUL-148). LIVE since 216fb2d
- Compare on one token is now a list (`rpCmpList` in js/08b): name, result, trust answer, then drop, trades and costs. Best first once all are in, with "Just holding" and "Just keeping PLS" in their place. Strategies that can't run on the token are named in one line underneath. The notes are folded into "How to read this". "Don't just pick the best one" stays visible.
- Dropped from the compare cells: "beat holding in N of M periods" (still on each strategy's own result page).
- The several-token table keeps its columns; cells are shorter.
- Find a strategy and the settings are flat, with a narrower column for compare and find on computers. On phones the strategy choices are two across.
- Styles: end of css/look-clean.css. New check in test/full-check.js (now 109). All tests pass on both builds; not tried on a real phone.

## 27 Dec 2026 (afternoon): the backtest result page, one answer first (LIVE since e63c997, approved by the owner)
108/108 on both builds (stage91). Site only: no server or database change. PUL-147.
- Verdict, three results and three key facts (worst drop, trades, in the market) at the top; sections split by a line, no tinted box.
- The running tiles beside the chart hide once the result is in (`.rp2.done`): they repeated the same figures. Also the dead Result, step, Buy and
  Sell buttons, which had squeezed "Same again" on phones.
- More numbers and the Strategy Lab note are folded. The next step fits the result: check the token after a good test, compare strategies after a poor one.
- Fixed: "Best -0.2%" and "0.0%" shown in green; "Show the 1 earlier months".
- When stopping a test run by hand, check no browsers are left open: they overloaded the machine and made the next run time out.

## 27 Dec 2026 (later): the clean look (LIVE since ede4030, approved by the owner)

Owner: "Needs to be the best thing on pulsechain by far." New last style layer **css/look-clean.css** on top of Night Run (remove its
link in index.html and the line in tools/build.py to undo most of it). Logo, racing headings, start button, race button and neon road stay.
- Colour rule: red-orange = main action, cyan = selected/tappable, green/red = up/down. One font for words and numbers. No boxes in boxes.
- First visit: "Test it before you trade it." plus a shorter notice (same meaning, same tick box, WELCOME_VERSION unchanged).
- Trade: big unboxed price, bell button beside it on phones. Tokens: list rows with name, price and change. Wallet: shorter intro; tabs
  appear once a wallet is loaded.
- Found on the way: about 30 style names the app uses were never in css/tailwind.css, so they did nothing (the wallet total was tiny).
  They are now in a utilities block at the top of look-clean.css; test/utility-css.test.js fails if another goes missing.
- Phone chart buttons must keep their names (full-check rule). The page called "signals" only shows with Show all tools; normal visitors'
  Alerts button opens the alerts window.

## 27 Dec 2026 (evening batch): copies of Ethereum coins named as copies, big prices shortened (LIVE since ede4030, approved by the owner)
107/107 on both builds (stage86). Server now: alerts-check v18, telegram-bot v23, whale-daily v7 (every file compared with the repo; both refuse calls
without the password). whale-daily's first real run on v7 is about 19:20 UTC on 27 Dec: check it. No database change.
- PUL-145 One list of 33 PulseChain copies (js/02d-fork-copies.js, each address checked on both chains) used by search, charts, wallet, Token
  check, backtests, the bot's /check and the whale report. Before, only pDAI, pUSDC and pUSDT were named; "WETH" at $0.000005 looked like Ether.
  Tokens people already saved are renamed when the page loads. Search marks the bridged WBTC (0xb17d...) as the real one.
- Prices of a million or more are shortened (25.8725M, 9.7158B), so they fit the chart's price scale.

## 27 Dec 2026 (later): full-screen chart, PulseChain-only price list (LIVE since 540b602, approved by the owner)
107/107 on both builds (stage84). Server: alerts-check v18, telegram-bot v22 (files compared with the repo, first run clean). No database change.
- PUL-6 Full-screen chart (js/05f-chart-full.js, "Full screen" under the chart): phones upright or sideways, and computers. One finger moves it, a
  finger on the price scale stretches it, two fingers zoom. Closes with the cross, Esc or Android's Back, back at the same place on the page.
  Checked by script at four sizes, not yet on a real phone.
- PUL-144 DexScreener's all-chains list stops at 30 pools and Ethereum's pools fill it for the fork copies: the server had no price for pWBTC, so
  its alerts could never arrive. alerts-check, the bot's /check, token search and the wallet now ask for the PulseChain-only list (token-pairs/v1/
  pulsechain), same number of requests. 65 tokens measured: all within 2% of the site (64 before). league-score, shield-daily and pro-check still
  use the old list.
- Alerts tab: small links and token names have a bigger tap area and look the same.

## 27 Dec 2026 (agents round 2): whale report on every exchange, false history prices, phone polish, number audit (LIVE since 0ccdb38, approved by the owner)
Site, server jobs and history all approved and done the same day. Server now: alerts-check v17, telegram-bot v21, whale-daily v6 (every file
compared with the repo; all three refuse calls without the password; alerts-check's first runs clean). whale-daily's first real run is about
19:20 UTC on 27 Dec: check it. 106/106 on both builds (stage82).
- whale-daily reads other exchanges from the chain (away.mjs), all or nothing: falls back to PulseX only and says so. 13-16 s. Check its first run.
- History: 547 saved candles (17 Oct-4 Dec 2026 mostly) have false prices from flash loans with a trade in them; take-profit backtests are flattered
  (PLS 1h EMA, stop 10 / target 20, 180 days: +106% saved, -18% corrected). data/bt REPLACED on 27 Dec (815 values in 547 candles, nothing else). Originals: research/history-originals-2026-12-27.json, and
  gh-pages commit a50c615. The CI research job is pinned to the corrected copy (gh-pages 4bca5a8). `node tools/history-check.mjs --chain --out DIR`
  writes a corrected copy. research/fetch-swaps.js now has the js/08c rule.
- Phone: named buttons, one-line Backtest intro and notices, small loading line, chart under 400 px for new tokens.
- Audit (test/audit-numbers.test.js): whale values against little-known coins, token decimals from the chain, pWBTC opens, old events shown as
  "last hour", empty pools, burned tokens in the top 10 share, honest "couldn't read" states.
- Not fixed: whale lists can miss trades PulseX records too low; server jobs' 30-pool price list has no pWBTC-type tokens.

## 27 Dec 2026 (later): alerts that open the right thing, whale alerts on every exchange (site LIVE since 8a4a234, approved by the owner)
Server: the three jobs were blocked by the session's safety check that morning and went live later the same day (see the entry above).
- sw.js: tapping a notification with the app already open only brought it forward; now the page is told where it points (`psOpen` message ->
  `location.hash`, js/24). Android: `new Notification` throws there, so alerts raised by the open app now go through the service worker (js/14).
- `#chart=0x…` (js/07c) opens a token's chart. Price and whale alerts link to it with an "Open the chart" button (`chartLink` in check.mjs).
- Whale alerts read Liberty, 9mm, 9inch… from the chain (`awayPieces`), using the site's own `chainPools`/`chainPieces`, copied into money.mjs
  by tools/build.py. 1-2 s a token, free. New $1,000 choice (the database already allows it).
- js/00: iOS 15 and older have no `AbortSignal.timeout`; every request with a time limit failed there. Filled in, with `Array.at`.
- Tests: notification-tap, old-browser, more in server-alerts and token-link. 103/103 on both builds (stage79).

## 27 Dec 2026: four-agent round (LIVE since 9c0f837, approved by the owner)
Server jobs deployed the same day, also approved: bt-data v3, alerts-check v16, telegram-bot v20, whale-daily v5 (every file compared with
the repo; alerts-check's first run was clean).
**Phone and first visit**
- js/04 `swap candles`: a flash loan (same token in and straight back out of a V2 pool) is no longer a trade. HEX had one on 26 Dec at half
  the price, which squashed the chart. The real transaction is in test/swap-candles.test.js.
- Rows that swipe fade at the cut edge (js/26 `edgeHint`, css `[data-edge]`), "›" on the chart buttons, Token check heading on one line,
  footer links on one row, Practise bar fits, live trades say "finding…" or "see swap", our chart controls hide on the DexScreener view.
- "More whale tools" opens in place (`wf.open`); it used to switch the whole app to the full view and hide Alerts from the bottom bar.

**League (PUL-13)**
- js/23c: a month recap picture with its words (own data only, pretend money stated), replaces the old season card. js/23d: "Since your
  last visit" strip after 8+ hours away, on this device only (`pulsesignal_since`). "Since you last looked" in the League.
- Typed amounts and names survive a redraw, results show under Buy/Sell, "Try again" when offline.

**Other exchanges in every tool**
- js/06b `dxPool`, `dxPull`, `dxSafety`, `dxTrades`: safety alarm, "money was pulled out", big trades and the volume check read the token's
  real pool from the chain. Unread is said ("NOT WATCHED", "Couldn't check just now"), never shown as fine.
- publicnode refuses more than 10 addresses in one eth_getLogs: `DX_POOLS` splits them (PLSX has 17 pools elsewhere, HEX 14).
- Wallet: DEX and PNS are valued, older trades on other exchanges count for tokens still held, V2 and V3 deposits on Liberty, 9mm, 9inch show.
- Swap sheet from alerts leads with Piteas when PulseX holds little of the token.
- Deployed: alerts-check and telegram-bot (new generated money.mjs) price DEX and PNS like the site; whale-daily
  says "on PulseX". The site doesn't depend on them.

**Backtests (PUL-93)**
- js/08h reads other exchanges newest first, starts the test on that part, keeps finished parts (`btx2:<pool>` in IndexedDB) and carries on
  after a break. `data/bt-away/` holds ready-made history for 9MM, LEND, LBS, 9INCH, DEX, PNS (tools/bt-build-away.js; publish copies it).
  Re-run that script now and then; an old file only means more to read.
- The longer history swaps in only if nobody has started the replay (`rpTouched`), else a button offers it.
- js/08c: a swap with the same token in and out (flash loan with a trade in it) gives no price. New rows only: `data/bt` was NOT rebuilt.
  Measured on PLS: 3 of 31,485 one-hour closes move by more than 1%, no 4-hour or daily close. PLSX, INC and eHEX dollar closes for
  2 Nov 2026 10:00 are 148% too high because of it. Owner's decision whether to rebuild (verified history is never changed without asking).
- `bt-data` (server) has the same fix in its generated bt-core.mjs: NOT deployed, needs approval.
- Plain words when prices can't load, 12 s limit on waiting for the server's newest hours, date labels never overlap.

## 27 Dec 2026: "What moved the price?" on Liberty, 9mm and 9inch (PUL-139, LIVE since 0cb8630, approved)
- js/15e `priceMoveAway`: when the token's main pool isn't on PulseX, reads that pool's last 26 hours of swap records (js/08h `btxPool`,
  `btxLogs`, `btxHours`), picks the biggest hour, then looks up who sent that hour's trades (js/06b `chainSenders`, 25 a request).
- DEX and PNS are priced against PCOCK and the headline says so. Over 400 trades in the hour: the 400 biggest count, and it says so.
  If wallets behind more than 5% of the volume can't be found it asks people to refresh, never guesses.
- 2 to 4.3 s here for 9MM, LEND, DEX and 9INCH. The race video's "what moved" line uses it too.

## 27 Dec 2026: backtests on the exchange a token really trades on (PUL-138, LIVE since afd41da, approved)
- js/08h: when `pickDexStats` says the main pool is on Liberty, 9mm or 9inch, `btaPool` returns that pool. Its history is every Swap (V3)
  or Sync (V2) record of the last ~6 months from publicnode (31 requests of 50,000 blocks, 6 at once), kept in IndexedDB (`btx1:<pool>`).
- V3 price and depth become virtual reserves (L/sqrtP, L*sqrtP), so the engine is unchanged; it only gained the pool's own fee (`market.fee`).
  Pools against another token (DEX, PNS against PCOCK) are joined to that token's PulseX pool as one equal pool (`btxThrough`).
- Checked: 13,771 real swaps predicted, 95% within 0.001%; DEX two-step quotes for 1M to 500M PLS within 0.05 points of slippage.
- GeckoTerminal isn't used on purpose: its candles include the pool fee (9MM exactly 1% off), which would make fake dips to trade.
- First load 22 to 50 s here, about 1 to 3 s after. Swap records down = "press Load again"; price list down = PulseX pool, and it says so.
- Limits: 6 months at most; slippage on very big V3 trades can be worse than shown; not timed on a real phone.
- 9MM's daily Trend Score: -20.0% against -66.1% for holding, in PLS, from 28 Jul 2026.

## 26 Dec 2026: the swap calculator compares exchanges (PUL-137, LIVE since c4fd4fb: went out before the owner had answered, approved by them afterwards the same day)
- js/11c `scRoutes` / `scAsk`: one list of ways to sell a token (PulseX v1 and v2; 9mm V2 and 9inch where it has pools; Liberty and 9mm V3),
  used by the Selling check and the swap calculator (js/15d; buying is the same, backwards). Router factories and fees read from the chain.
- A coin's own PLS pool on Liberty/9mm is often missing from DexScreener's lists (PCOCK/PLS on Liberty, $159K): the usual 0.25% pool is asked
  for anyway; no such pool = no quote. Costs are measured against the same route's own price for a tiny amount.
- Real quotes, $1,000: DEX 166K (Liberty) against 113K (PulseX); PNS 947K against 166K; HEX and PLSX within 1% on PulseX and 9mm.
- No links to the other exchanges on purpose: their addresses couldn't be confirmed from here and lookalike sites exist.
- Not asked: 9inch V3, SwitchX, trades that mix exchanges (says Piteas can do better).

## 26 Dec 2026: Telegram /check knows every exchange (PUL-136, bot DEPLOYED as v19, approved; the small site fix is live since c4fd4fb)
- /check now uses the site's own rules: `tools/build.py` generates `telegram-bot/money.mjs` from js/03 + js/06b (never edit it). It adds
  the pools DexScreener's 30-pool list misses, counts pools against another token, and says "most of it on Liberty" when that's so.
  Extras have 5 s limits and fail quietly. Real tokens answered in 0.2 to 1.2 s from here. Deployed files read back identical; no secret = 401.
- Found on the way (site too): a token sold through another token counted that token's pDAI pools, a way out already counted once.
  `solidPools` leaves them out. ATROPA $300.9K -> $248.9K. Live on the site since c4fd4fb.
- Not checked: a real /check typed in Telegram on v19.

## 26 Dec 2026: price, chart and Selling check from the exchange a token really trades on (PUL-135, LIVE since 942ee46)
- 9MM, LEND, LBS, 9INCH, DEX and PNS were priced and charted from tiny PulseX pools ($1 to $3.4K). js/03: the main pool is PulseX's
  unless another exchange's holds 3 times as much real money (`MAIN_TIMES`). `followMain` moves a saved chart pool once; never for core tokens.
- Pools against another token (DEX and PNS against PCOCK) count up to what that token can itself be sold for (`viaTok`, `loadVia`,
  `poolMoney`): DEX $5.8K -> about $103K, PNS $370 -> about $37K. Still 0 for made-up tokens.
- Selling check (js/11c) also asks Liberty's and 9mm's own QuoterV2 (matched to their factories on chain), one or two hops on one
  exchange. DEX, selling $1,000: loses 3%, not 37%.
- Chart: GeckoTerminal is the only full source for these pools. While it's busy `chainCandles` (js/06b) draws the last days from the
  chain: under 4 s with GeckoTerminal switched off; 25 candles of 9MM compared, median 0.4% apart, 90% within 2%.
- Not done: backtests still replay the PulseX pool (now said in the warning before Play), "What moved the price?" is PulseX only (says so),
  the server jobs (alerts-check etc.) are unchanged; Telegram /check followed in PUL-136. 9mm V2 pools aren't asked in the Selling check.

## 26 Dec 2026: 9mm, Liberty Swap and the other exchanges (PUL-134, LIVE since d32fad5)
- Owner's idea. js/06b-other-dexes.js reads V2 and V3 Swap records straight from the chain (eth_getLogs, free public RPCs) and js/06 joins
  them to PulseX's by transaction. PCOCK: 8 bot trades recognised before, about 170 now, because the other half was on Liberty.
- Totals (liquidity, 24h volume, buys and sells) now cover every exchange, split by name (`orderflow.byDex`). On the others only pools
  against a well-known coin with $500+ count. The price, the chart and `allPools` still come from PulseX.
- A trade against a little-known token is valued at this token's own price now: shown as "≈" with no price of its own.
- "Biggest 24h" reads a full day: 0.8 to 1.1 MB of text for HEX and PLSX (far less on the wire), 17 MB (about 1.5 MB on the wire, 7 s)
  for PCOCK, the busiest. Only when tapped; after that only what's new.
- Checked on chain: 5 of 5 biggest trades match (one within 1%: 4,000,542 HEX swapped, 3,977,115 received).
- Not done: charts, backtests, whale watch and the Telegram bot still use PulseX for these tokens.

## 26 Dec 2026: missing pools found, live trade list rebuilt (PUL-133, LIVE since d32fad5)
- DexScreener lists 30 pools a token and skips many that name it second: PLSX showed $1.13M, really about $1.9M on PulseX. js/03
  `loadExtraPools` finds the rest (a search for "<address> WPLS" plus PulseX's own records), selected token only, every 10 min,
  then one refresh request per 45 s. Pools against little-known tokens never count. Price, 24h change and the chart's pool are untouched.
- js/06: the list reads all PulseX pools (was two), joins split trades, leaves out bots that buy and sell in one transaction, shows
  the wallet, and "Biggest 24h" replaces "Whales ($5K+)" (it only searched the last 40 trades). Later reads ask only for new trades.
- Checked on chain: 4 of 4 biggest trades match (1,000,000,000 PLSX; 138,618 PCOCK), and the pool reserves.
- The Telegram bot and server jobs still use DexScreener's 30-pool list, so /check can show less liquidity than the site.

## 26 Dec 2026: look-alike token warnings (PUL-132, LIVE since 73c6e95)
- js/07b: `lookKey` evens out look-alike letters (0/O, 1/L/I, Greek, Cyrillic), `passesFor` (a well-known coin's symbol),
  `biggerTwin` (same name, 10x+ the money in its pools), `nameLines` for the Token check, which said nothing about a fake HEX before.
- Wording: only PLS, PLSX, HEX, INC, eHEX and PRVX copies are called "not the real one". Others only "share a name", and USDC, USDT,
  DAI, WETH "may be another bridge's version", because those can be genuine.
- Search results show the price; the low-money warning is a flag of its own (it was cut off on phones).
- The Token check makes one more DexScreener request per token. Tests: test/lookalike.test.js, full-check 98/98 on both builds.

## 26 Dec 2026: shared token links open much faster (PUL-131, LIVE since df803ab)
- Only matters when GeckoTerminal refuses: 15m candles are then rebuilt from PulseX trades. Phone slowed 3x, GeckoTerminal blocked:
  PCOCK chart over 14 s -> about 4-5 s, Token check over 14 s -> about 5 s; ATROPA 6 s -> about 4 s and 8 s -> 4 s.
- js/04 `fetchSubgraphPage`: a busy pool (`h.tx24`) gets short parts side by side, newest first; `h.paint` draws the newest joined-up
  parts (20+ candles) while the rest load, never with a hole. Same 600 candles as before (test/swap-candles.test.js).
- `#t=` links open the token straight away; the Token check's pool history goes ahead of background work for the token on screen.
- Full-check 97/97 on both builds.

## 26 Dec 2026: honest liquidity for pDAI pools (PUL-130, LIVE since df803ab; telegram-bot v18)
- A token pooled with 5.25 billion pDAI showed $15.1M liquidity and "No red flags found"; selling $10,000 lost 42%.
- js/02c: `viaPdai`, `pdaiOut` (two pools in a row, narrow one wins), `sumLiq` (a token's pDAI pools share one way out). `PDAI_OUT`
  = $90K, pDAI's biggest real-money pool on 26 Dec: re-check it now and then. Token check adds a caution (`pdaiLiqLine`).
- telegram-bot v18 deployed with the new `liq.mjs` (owner's OK, files compared byte for byte). alerts-check, league-score,
  shield-daily and whale-daily still run the old copy: it only picks which pool gives the price there. Deploy with their next change.
- Full-check 97/97 on both builds.

## 26 Dec 2026: challenge a friend from the main screen (PUL-129, LIVE since df803ab)
- `#duel-open` banner on the Trade tab under Backtest; `#challenge` and garage369.win/duel open the same thing (`challengeFriend`,
  `league.wantVs`, `vsStartHtml`, `vsSend` in js/23b). New: pick a name, then "Send to a friend" or "Post it on X".
- On phones the main column is ordered by CSS `order`: a new card without one lands above the chart (the full check catches it).
- Wallet tab before a wallet is loaded: one "Also checked for you" box instead of three with the same button (`.no-wallet`).
- The site footer notice was cut off after two lines, hiding "Read more", "How it works" and "Support": now shown in full.
- Full-check 97/97 on both builds.

## 26 Dec 2026: challenge links get their own preview picture (PUL-128, LIVE since 5144c4b)
- Duel and challenge links now go through /duel/ (duel/index.html), which passes straight on to the app and lets X, WhatsApp and
  Telegram show docs/garage369-duel.jpg ("Who trades better?"). tools/stage-social.py adds the tags; publish-pages.sh copies the
  page. Only #vs- and #duel- links pass through; anything else opens the League. Old links still work.
- A new visitor's first screen says who challenged them. Full-check 96/96 on both builds; preview test covers the new page.

## 26 Dec 2026: the challenger is told when a friend accepts (PUL-127, LIVE since 4b65127, migration applied 26 Dec)
- Applied supabase/migrations/20261226100000_league_duels.sql first, then published the site.
- Server: `league_duels` (no direct access), `accept_duel(p_from)` and `my_duels()` for signed-in players only. The server picks
  the start (same rule as `duelStart`), returns a running duel instead of doubling it, 10 accepted a day, rows cleared after 60 days.
- App (js/23b): `vsAccept` saves on the server and falls back to "send the link back" if it can't; `duelSync` brings in missing
  duels (League open, and the main-screen strip for 3 weeks after a challenge is shared); "X accepted your duel!" comes first.
  Removed duels stay removed (`pulsesignal_duels_gone`). Newest first, 4 shown when there are more than 5, then "Show all".
- Full-check 96/96 on both builds; 11 new database checks. The leaderboard's ⚔ button and Rematch still rely on the sent link.

## 26 Dec 2026: your duel on the main screen (PUL-126, LIVE since c2df84b)
- `#duel-bar` (js/23b: `duelBarPick` pure, `duelBar`, `duelBarLoad`): a strip above the phone's bottom bar with who leads, both
  scores and time left; "make your first trade" if you haven't; the result when it's final. Tap opens the League.
- Only players with a duel of their own load anything: one small read, at most every half hour, while the page is visible.
- ✕ hides a running duel until tomorrow and a result for good (`pulsesignal_duel_bar` on the device).
- Full-check 95/95 on both builds; one new unit check. Tested with a mocked server only.

## 25 Dec 2026: duel results: picture, rematch, and they survive the month end (PUL-125, LIVE since 156bf9b)
- Duels are measured on the server's 6-hour marks (`duelMark`, js/23b). Before, a finished result could change once the hourly
  score was dropped. "Final" waits for a scoring run an hour after the end (`duelSettled`).
- Finished duels stay two weeks (`duelShown`). Last month's scores come from league_standings for just those players
  (`duelFetch`, `league.duelRows`), and show even when the new month's board is empty. No server change.
- "Share the result" makes a 1080x1350 picture (`drawDuelCard`) with words from your side (`duelWords`) and your challenge link.
  "Rematch" starts a new one. The car sheet is one constant (`CARS_ART`, js/15i) so the build packs it in once.
- Full-check 94/94 on both builds; test/league-duels.test.js has 4 new checks. Duels tested with a mocked server only.

## 25 Dec 2026: duel promo video made; "You leads" fixed (LIVE since 433c477)
- 28 s promo for "Challenge a friend" and the leaderboard: promo-drafts/garage369-duel-ad.mp4 (git-ignored, sent to the owner).
  Real app screens; players, chat and scores are examples and the video says so.
- The duel card now says "You lead", not "You leads" (js/23b). Full-check 93/93 on both builds.

## 25 Dec 2026: challenge a friend to a League duel (LIVE since 144b1aa)
- Players get "Challenge a friend": a link `#vs-<player id>-<name>` (js/23b). The friend sees who challenged them, taps "Accept and
  join", and is asked to send back an ordinary duel link so the challenger can watch too. The challenger isn't told automatically.
- No server or database change. The leaderboard's name wins over the one in the link. An open challenge is kept for that tab only.
- `duelStart`: with under 3 days of the month left, a duel starts on the 1st, when everyone is level.
- A new player sees "Make your first trade" before the chart; the $10,000.00 figures fit their boxes; duels sit above the chart.
- Tests: full-check 93/93 on both builds (joining is mocked), test/league-duels.test.js.

## 25 Dec 2026: the League says when everyone starts level (LIVE since d8440af)
- `lgMonthNote` (js/23): in the last 7 days of a month it says when it ends and that everyone starts again with $10,000 on the 1st;
  in the first 5 days, that the month has just started. The server already works this way: no server or database change.
- The join button says "Join the League" near a month's end. The chart's "today" label now sits under the today line.
- Tests: full-check 92/92 on both builds, test/league-note.test.js.

## 25 Dec 2026: Wallet DNA shares with words, and leads to Year Run (LIVE since 303c73e)
- "Share card" now sends the picture with its caption and link; one shared helper, `shareWithWords(file, text)` (js/15h).
- Year Run has "Which car am I?" and Wallet DNA has "My 2026 in a video"; the address is carried over in memory, never saved.
- The Year Run picture says "MY 2026"; its "direct / other routes" line became the number of pool tokens.
- `scrollToCard` (js/02): the jump to the Token check corrects itself if something above changes height, and stops if the person scrolls.
- Tests: full-check 91/91 on both builds. Owner (25 Dec): no token requests so far; Cloudflare visitor counts parked.

## 25 Dec 2026: Year Run ready for year-end sharing (LIVE since 303c73e)
- `yearChoice` (js/15h): opens on this year from 2 December, on last year in January, otherwise the last 365 days. The recap is
  titled "My PulseChain 2026" only when it covers from 1 January (`yearOf`).
- "Share picture" replaces "Save image"; pictures and videos go out with words and garage369.win/#year-run (`yearPost`: activity
  only, never the address, balances, gains or losses). No file sharing on the device: it downloads and copies the words.
- Wallet Watch: the "Load my wallet" button no longer covers the text above it on phones.
- Tests: full-check 90/90 on both builds, test/year-run.test.js.

## 25 Dec 2026: Alerts asks what you want before where to send it (LIVE since e574d8e)
- With nothing linked, step 1 is now a choice: evening whale report, morning summary, trend changes (ticked, as the server already
  sends those by default). Step 2 is phone or Telegram. Once linked, the window is as before.
- `srvWish*` (js/14d): the choice is kept on the device (`pulsesignal_alert_wish`) and sent once a phone or Telegram is linked; if
  that fails it is kept and tried again. No server or database change.
- Whale Watch's daily report has "Send me this every evening" (`srvWantWhales`); hidden once it is on.
- Tests: full-check 88/88 on both builds. The whale picture test now waits for each picture instead of a fixed 0.7 s.

## 25 Dec 2026: Token check answer right under the price (LIVE since 56abe35)
- The strip under the price (`renderTokWarn`, js/11b) now always shows what the Token check found: red only for a serious warning,
  a quiet line otherwise. Tapping it opens the full check (it used to be almost two phone screens down with nothing pointing to it).
- Phones, simple view: the "PLSX / PLS" heading is for screen readers only, so the chart still starts on the first screen.
- tools/publish-pages.sh used to say "Published" even when GitHub refused the push. It now stops with "NOT published".
- GitHub refused every push for a while on 25 Dec (403, "Claude doesn't have GitHub access"); the owner reconnecting GitHub fixed it.
- Tests: full-check 87/87 on both builds, all other suites pass.

## 24 Dec 2026: first visit asks "What do you want to do?" instead of four guide pages (LIVE since 56abe35)
- After the notice (its wording and tick box are unchanged), `renderStart` (js/21-welcome.js) offers: Test a strategy, Check a
  token, See what whales bought, Read the guide, Just look around. The guide pages are the same and stay in the menu.
- People from a shared link still skip this and go straight to what they tapped.
- Tests: full-check 86/86 on both builds, all other suites pass.
- whale-daily v4's first scheduled run (24 Dec, 19:07 UTC) saved its report: 156 trades, nothing missing, HEX and eHEX apart.

## 24 Dec 2026: "Find mine" finishes the job (LIVE since 0858081)
- After a shared link, finding your own token now runs straight on to its result or its every-strategy table, instead of stopping
  on the start page. `rpNext` / `rpNextGo` (js/08b) hold what to do once the new token has loaded; Play, a preset, opening
  another test or closing cancels it. The one-tap token buttons use the same path.
- The shared test's pretend money is kept (a small pool can still lower it), so the two results compare fairly (`btaPick`).
- Tests: full-check 85/85 on both builds, all other suites pass.

## 24 Dec 2026: share every strategy on one token (LIVE since 38308bf)
- Compare (one token) has "Share these results": `rpCmpShare`, `rpCmpCanvas`, `rpCmpPost` in js/08d. The picture has every strategy
  that ran, best to worst, each with its trust answer, beside just holding; any risk warning is on it too. Post fits 280.
- Its link is a normal #bt= link plus `&all=1` (read in `rpFromHash`, js/08e), which opens straight on the Compare table; people
  arriving that way can run the same on their own token (`cmp-mine`). Older app versions ignore the extra part.
- Tests: full-check 84/84 on both builds, post-text 4, all other suites pass.
- Owner posted "I tested 6 trading strategies on PLSX" on 24 Dec; its numbers were checked on the live site.

## 24 Dec 2026: "Now try it on your token" after a shared result (LIVE since 6fdc142)
- `rpMineHtml` (js/08e): only for someone who opened a shared #bt= link and hasn't changed it. Three tokens go straight to their
  result (`data-rpa="mine"`); "Find mine" opens the settings with the token search ready (`mine-find`).
- Tests: full-check 82/82 on both builds, all other suites pass.

## 24 Dec 2026: backtest share button on the first screen of the result (LIVE since 4a79c02)
- Share, Copy link and Save picture moved from the bottom of the result (almost three phone screens down) to just under the
  numbers, above the trust check (`rpEndHtml`, js/08e). "Next step" stays at the bottom.
- Someone who opens a shared #bt= link is told "You opened a shared test" (`rp.shared`), until a setting is changed.
- Tests: full-check 81/81 on both builds, all other suites pass.

## 24 Dec 2026: sharing a backtest also writes the post (LIVE since 0d7f5c0)
- `rpPostText` / `rpPostFor` (js/08d-replay-card.js): strategy, token, dates, result in PLS or dollars, just holding, the trust
  check's answer, any risk warning, "not advice" and the link that re-runs the test. Fits X's 280 (a link counts as 23); only
  the strategy name is ever shortened. Practice rounds keep their own words. Where a browser can't share pictures it saves
  the picture and copies the words. Tests: test/post-text.test.js and one in full-check.

## 24 Dec 2026: HEX and eHEX told apart in whale data, and a backtest button (LIVE since 7f9e701; whale-daily v4 deployed)
- Bug: eHEX's on-chain symbol is also "HEX", so Whale Watch, the Telegram whale report and shared pictures called both HEX.
  Of the 12 "HEX" trades in the saved reports, 9 were HEX, 2 were eHEX and 1 could not be matched. `tbName` (js/17a) now goes
  by address, and a different token using a well-known name shows as "NAME (copy)".
- `whale-daily` (report.mjs) now saves each token's address as `tok`. Deployed 24 Dec (run once with ?send=0 and checked). Saved reports are left as they were;
  the site shows their unknown ones as "HEX/eHEX".
- "Test NAME on past prices" under the whale report opens the Backtest for the top token (`whaleRepTest`). It only shows when
  the token is certain, so for HEX it appears once a report with addresses is saved.
- Tests: full-check 78/78 on both builds, all other suites pass; the new report builder ran on live data locally (11 s).

## 24 Dec 2026: whale links and a shorter way in from shared links (LIVE since a1e4d7d)
- `garage369.win/#whales`, `#whales-sell` and `#whales-flow` open Whale Watch on that tab (`whaleLinkOpen`, js/17-whales.js).
  Shared whale posts now carry that link.
- First-ever visitors who arrive through any shared link still see the notice and must tick the box (wording unchanged),
  then go straight to what they tapped instead of through the four guide steps (`welcomeLink`, js/21-welcome.js). The guide
  stays in the menu. Visitors to the plain address see the guide as before.

## 24 Dec 2026: Whale watch on the main Tokens page (LIVE since 3a89894)
- In the main-tools view the Tokens page now has a short Whale Watch card (`whaleMainHtml` in js/17-whales.js). It reads the
  saved daily report from `whale_reports` (public read, about 2.5 KB) and shows Top buys, Top sells and Money flow with the
  report's end time. The live board (about 8 MB, up to a minute) runs only when "Check the last 24 hours live" is tapped.
  "More whale tools" switches to the full card. No server change.
- "Share as a picture" makes a square picture (`tbPicture`) plus a post under 280 characters (`tbPost`): amounts and tokens
  only, never a wallet. Where a browser can't share pictures it saves the picture and copies the words.
- Shared brain: test browsers and local copies no longer upload (`sbTest`), and the "N devices" and "found by 2+ devices"
  claims are gone from the report card. The 1,275 in `brain_devices` looks to be mostly our own test browsers (only 4 were
  seen on more than one day), so never quote it as users. Rows already stored were left alone.
- There is no reliable visitor count yet: Cloudflare is DNS only and the Web Analytics token is still needed from the owner.
- Tests: full-check 75/75 on the source build and the joined website copy; all other suites pass.

## 24 Dec 2026: 30-second ad made for X (draft, the owner posts it)
promo-drafts/garage369-ad-30s.mp4 (git-ignored; 1080x1350, 60 fps, own soundtrack). Real app screens; wallet addresses, a risky token's name and a scam link are hidden.

## 24 Dec 2026 (late): the wallet total says what it leaves out, LIVE (from db1116c)
- walletElsewhere (js/12): a line under Wallet value for PulseX pools and HEX stakes, tap to open their card. Pools say "not checked yet" until Find my pools has run.
- Looked at and left alone: the explorer's full balance list is 37 MB for one address holding 116,312 tokens. Seven ordinary wallets read in 0.4-2.4 s. Its paged list is sorted by raw amount, so stopping early could miss valuable tokens.

## 24 Dec 2026 (late): Wallet tab readable on a phone with a busy wallet, LIVE (from 3657c96)
- Swaps, Check swaps and Profit & loss are stacked rows, not wide tables; long lists open in steps (walletPage, wallet.open). Profit was off the right edge before.
- walletSym names HEX/eHEX and DAI/pDAI apart. "Swaps to check" uses one 14-day window everywhere (it was 7 in two places). "cost unknown" when sold with no buy on record.
- Links inside sentences no longer push the lines apart (a side effect of 54f2df8).

## 24 Dec 2026 (night): thumb-sized buttons on phones (PUL-94), LIVE (from 54f2df8)
One phone-only block at the end of css/app.css (max-width 1023px): 44 controls were 21-38 px tall, now 40-44. The menu button keeps its size and has a bigger tap area. League tabs fit; the token search
hint is shorter on phones. full-check fails if any visible button on Trade, Tokens or Wallet is under 40 px.

## 24 Dec 2026 (evening): the Backtest says when a token is high risk or its pool is tiny, LIVE (from be1f16a)
- rpRisks / rpRiskLines / rpRiskLoad (js/08f): red lines before Play, in the result card and on the shared picture. Runs the token check for non-core tokens and shares contractChecks (12 h).
- Smallest starting balance is now 100,000 PLS, picked by itself for pools under 20M PLS. CASH at 1M lost 51% on its first buy: EMA crossover read -77.9%; at 100,000 PLS it reads +19.2%.

## 24 Dec 2026 (after that): serious token warnings by the price, and drained pools remembered, LIVE (from 7a78fab)
- #tok-warn under the price (tokWarnText / renderTokWarn, js/11b): only when the token check's verdict is danger; tap = the full check, which sits 1,335 px down on a phone. 0 of 18 busy tokens show it.
- poolPullOf now also looks at the token's busiest PulseX pool ever. ZKX was relisted on liberty-swap against PCOCK after its pool was drained; DexScreener dropped the old pool and the warning went with it.
  If the token now has $10k+ in another pool, it's an info note ("may have been an ordinary move": GO, TEDDY BEAR), not an alarm.
- When the pool's money can't be worked out (paired only with a token we can't value), the token check says so.

## 24 Dec 2026 (last): brand-new tokens, and "money was pulled out" in the token check, LIVE (from cdacc96)
- poolPull / poolPullOf / poolPullLine (js/11b-contract-check.js): one PulseX request for the main pool's daily + hourly sizes. Flags half or more of sqrt(r0*r1) gone at once, from both sides, and still half
  missing. 90%+ is a serious warning. Skips WPLS and stablecoins. On 25 real pools it picked CASH (64%, 20 Nov) and one DAI pool (skipped). The older check only covers the last 24 h (js/11-safety.js).
- Under 20 candles, or only trades under $0.01: the chart says so instead of "Loading" or "feeds not responding" for ever (CHART_MIN_BARS, h.dust).
- Adding a token DexScreener doesn't list: unlistedTokenNote (js/19-bootstrap.js) asks PulseX and says what is in the pool, instead of "no pairs found".

## 24 Dec 2026 (later): searched tokens open in 2-3 s, new-pool warning works, pDAI search, LIVE (from de87d07)
Live, tokens outside the core list took 5-10 s to show candles. sgResolvePair asked PulseX for `createdAtTimestamp`, which doesn't exist (the field is `timestamp`), so every first lookup failed and was
repeated, and `created` was always 0: the "New: its main pool is only X days old" warning in the token check could never show. `timestamp` matched DexScreener's creation time on 7 of 7 pools.
The pool on screen now asks ahead of background work, and the chart's first candles don't wait for a free history worker. Pools not on PulseX say that only GeckoTerminal has their candles.
Search: "pdai" didn't list pDAI (its code calls itself "DAI"); FORK_COPIES names are searched, shown and flagged. The chosen token's chip scrolls into view once per choice. test/pair-lookup.test.js.

## 24 Dec 2026: red Backtest button opened on settings, Play 2,187 px down, fixed, LIVE (from c4cae61)
openBacktestFor (red button, Backtest on the Trade tab, the level test's button) picks the token through rpSet, which opens the settings panel for someone changing a setting. It now shuts the panel, so
Play and Result are on the first screen of a 375x667 phone. The guide and shared links were already right, which is why the old check missed it; full-check now taps the red button itself. A failed load shows "Load again" outside the closed settings (rp.failed). FC_PORT lets two full-checks run at once.

## 23 Dec 2026 (last): chart on the first screen of a phone, LIVE (from 86ba8c2)
On a 375x667 phone the candles started about 600 px down, behind the bottom bar. Now 367 px: Draw this chart sits under the candles (inside #chart-panel-box), then the chart tools (phones only,
CSS order), indicators and the loading bar. Phones hide the badge and subtitle beside the pair name (the token buttons above show them). Fixed: the chart settings menu was cut to a sliver on phones,
because its row was a sideways scroller. Live buys & sells leaves out trades under $1 and says how many (swapsWithoutDust). full-check covers the first screen and the menu.

## 23 Dec 2026 (later): one small script file on the website, LIVE (from 8d93343; live chart 3.6 to 2.1 s, slowest 9.2 to 5.1 s)
tools/site-bundle.js, called by tools/publish-pages.sh: joins and squeezes the 77 scripts into js/app.js on the staged copy only (esbuild 0.28.2, fetched by npx, or ESBUILD=path). Source files and
PulseSignal.html don't change; if it fails, index.html keeps the separate files and it prints a warning. The separate js/ files stay on the site for pages already open.
First visit on simulated 4G and a slow phone, medians of 10: first paint 1.8 to 0.7 s, app starts 2.3 to 1.4 s, chart 3.4 to 2.5 s, own download 666 to 502 KB.
Check a staged build before publishing: FC_DIR=folder FC_PAGE=index.html node test/full-check.js. Scripts now share one scope on the site: test/site-bundle.test.js fails on a shared name.
To find the live version after publishing look for js/app.js?v=HASH.

## 23 Dec 2026 (late): faster chart when GeckoTerminal is busy, LIVE (from e0c859d)
On a cold 4G visit 3 of 8 charts took 8 to 9 s: GeckoTerminal refused, and the PulseX swaps fallback paged 600 candles one request at a time at the lowest priority (sgQuery's default 5).
fetchSubgraphPage now loads the newest page as 6 windows of 100 candles at once, ahead of background work (prio -1) for the token on screen. About 5.8 s to 3.2 s, 8 swap requests instead of 6,
same candles (470 of 470). Test: test/swap-candles.test.js.

## 23 Dec 2026 (night): "Did levels like these work before?", LIVE (from ba07875)
js/05e-level-test.js, a button under a drawn chart. At each past candle, levels from the 140 candles before it (cdZones); after a touch, a race: 3 usual candles up or down first,
against the same race from every candle. LT_Z = 2 was set on random prices (research/level-check.js, seeds 8000001+, 8100001+, 8200001+; confirmed on 9000001+, 9100001+): about 1 false alarm in
100 a side. Don't retune it without unused seeds. A fixed "20 candles later" check was dropped: it could not see supports built to bounce. A small effect can still be missed.

## 23 Dec 2026 (late): share picture for "Draw this chart", LIVE (from e3648b4)
js/05d-chart-picture.js: cdPicture paints the same candles and drawing (cdPaint) at 1080 wide with trend, RSI, levels, site address and the honest line; cdShare shares it with the
token's link, or saves it where the browser can't share. Made on the device, nothing from the wallet on it. The Alerts window was walked as a newcomer: nothing to fix.

## 23 Dec 2026 (later): wallet profit fix, search opens the chart, fuller "Draw this chart", LIVE (Pages f1af0f5 from 6e176f8)
WALLET PROFIT BUG (was live): swaps were valued before the PLS price history had loaded, falling back to the subgraph's amountUSD, which can be nonsense
(a $5.55 swap listed as $5,772). Same wallet: -$4,461 without the history, -$31.68 with it, kept for up to 15 minutes. Now refreshWallet waits for the history (20 s at most),
trades still missing a PLS price carry noPx, totals stay hidden ("Unavailable") while any exist, positions skip them, and the next sync revalues from wallet.subLegs.
A first hop against PLS or a stablecoin is valued by that amount, not amountUSD. "Still held" is capped by what the wallet really holds. Nothing shows +$0 while loading.
Token search and Popular now open the token's chart. Year Run and Wallet DNA moved below the wallet figures. The RSI above the chart is now the same standard RSI as the panel.
DRAW THIS CHART (owner sent EKG369's "Auto chart"): added trend (20/50 EMA), RSI, up to two levels each side (2+ separate turns; solid line = 4+), the trend lines' price now, What to watch.
research/draw-check.js now finds a line or level on every chart, random and real alike: still a reading aid, never a signal.

## 23 Dec 2026: "Draw this chart for me", LIVE (Pages f4c189b from 4a658a5)
js/05c-chart-draw.js, painted by cdPaint from js/05-chart.js. Fixed rules on the candles on screen (up to 300): support and resistance (4 separate turns), a line under the lows
and over the highs (3 separate touches, nothing closed through, still near the price), the busiest candle (5x usual). Animated pen, notes under the chart, Alert me on each level.
Items are kept by time, so older candles loading don't move them; another token, unit or candle size clears them. No projection of the future, on purpose.
research/draw-check.js: random prices get a line or level in 82% of 140-candle charts, real ones in 79%. So it is a reading aid, not a signal, and the notes say so. Don't market it as one.

## 23 Dec 2026: "Find a strategy" (owner sent a Vela "Quant" advert: "we need this level of stuff"), LIVE (Pages 97eba0f from abc1d38)
js/08g-bt-finder.js. 24 fixed variations (FD_PLAN) on the first 70% of the history; four pass marks (beat holding, gain, drop limit, 10 trades); the best passer gets one
go at the hidden 30% (same marks, 5 trades) plus skill-or-luck on that part (FD_LUCK 90). Measured with research/finder-check.js on made-up prices, 1,000 histories a case:
pure chance held up 0.1% (50% drop limit) to 0.5% (70%); a strong trend 47% and 63%. Seeds used: 5000001+, 5100001+, 6000001+, 6100001+. Don't change the marks without fresh
seeds. No AI and no server. An AI chat like Vela's needs a paid model per message: not built, owner has not decided.

## 23 Dec 2026: swap calculator, quicker price alerts, LIVE (Pages 97eba0f)
Backtesting is considered done for now (owner: move on if so); this starts the trading side. js/15d-swap-calc.js replaces js/15d-pool-hours.js ("How much would a
trade move the price?", 8-10 s). Type an amount, buy or sell: what you get, cost split into fee and price move, and the rise needed to sell for what you paid. Quotes come
from PulseX's routers through scEncode/rpcBatch (direct, DAI, USDC; v1 and v2), about 1.5 s, only while the panel is open. "Set price alert" now opens at the price box
(openPriceAlerts(true)). My Trades no longer points to a button that the main view hides. In a js/ file never use a top-level `var` for a name another file declares with
const, even inside the module.exports block: it stops the whole page.

## 23 Dec 2026: better shared pictures, one-tap Practise (PUL-93), LIVE (Pages e7db996 from 2286247)
The picture (js/08d) now has the site address, plain wording, and a chart of the account against holding. Practice rounds get a "Can you beat this" picture with no
chart, because it would show a friend what the price does next. Sharing sends the link with the picture where the phone allows it. Practise / Strategies button
beside Compare, staying on the same token (rpPreset keepToken); the guide mentions it.

## 23 Dec 2026: practice rounds in "Trade it yourself" (PUL-93), LIVE (Pages 21180cf from 074cf60)
It always replayed the latest 3 months, so after one go you knew what happened. Now each round is a random stretch of real history (rp.cfg.end = time of its
last candle, 'random' = pick one on loading, 0 = up to today; rpRoundEnd), at 3 candles a second. Practice record in this browser only
(pulsesignal_bt_rounds): first tries with at least one trade; a stretch that overlaps a finished one by over half doesn't count. The link carries e=<time>, so a
friend gets the same round, and Compare runs the strategies on that round. Presets now fold the settings and go to the chart.

## 23 Dec 2026: "Does it work on other tokens?" (PUL-93), LIVE (Pages 05c945b from 5ab4c6e)
A button in the result runs the same strategy and settings on the core tokens and up to two recently tried ones (rpOthers in js/08e), on demand, in the
browser. It does not feed the trust answer. Not offered for HEX/eHEX switching or manual trading. Also: dollar starting balances now follow the pool's size
like PLS ones (IPX lost 44% to costs on one trade), and "bought once and never sold" says there is nothing to judge.
Swept 4 tokens x 8 strategy/candle pairs x PLS and dollars on the live site first: 64 of 64 ran with no errors.

## 23 Dec 2026: any-token sweep fixes (PUL-93), LIVE (Pages 015602f from bca885c)
Swept 26 real tokens on the live site: 21 worked, 5 (all under 2 months old) failed with wrong advice. Now: a token too new for daily candles gets 4-hour
(or 1-hour) candles, and EMA if Trend Score was chosen, with a line saying so (rp.note); picking another token restores the old settings (rp.young). A pool
that opened almost empty starts the test once its PLS side is 3x the starting balance (btaStart, no hindsight). One candle moving the price 4x or more is
flagged on the result (rpJump) and can't get "Good signs". Forked DAI/USDC/USDT are named pDAI/pUSDC/pUSDT in Backtest; copycats using a known name are flagged.
The "ask again" wait is 7s, not 4.5s: busy pools (pDAI) really take about 5s a request.

## 23 Dec 2026: any-token backtests load faster (PUL-93), LIVE (Pages 220c2d6 from 52a0cde)
First load of pTGC, phone browser with cold storage, early in page start: about 13s before, 8s after (3 runs each); with one request hanging,
20.5s before, 9-10s after (2 runs each). The backtest goes to the front of the shared PulseX queue (prio -1, up to SG_EXTRA = 5 more places, none if
the server is saying it's busy), a hung request is asked again beside the first (btaOnce), and PLS prices load alongside.
SpannerCG (Google's code graph for teams) looked at and not adopted: needs Google Cloud Spanner (paid) or a local Spanner server; graphify already does this.

## 23 Dec 2026: run-through part 2, search, Compare and sharing (PUL-93), LIVE (Pages b8a30e5 from a684e56)
Search no longer shows the green "No risky powers" badge on tokens with under $10k liquidity (a copycat pTGC with $596 had one). Compare says "fees and
slippage X% of your start", "daily candles", "starting with". The buttons after a result stack on phones. "Starting balance" replaces "Trade size", and a
note says why other candle sizes are greyed out.

## 22 Dec 2026: first-time visitor run-through on a phone (PUL-93, PUL-94), LIVE (Pages 2ca7853 from 4a638da)
Play and Result are now on the first screen (they were two screens down): the settings were meant to fold away after loading, but the details
"toggle" event also fires when it's drawn open, which kept them open. Phones get a one-line explanation, no empty boxes before the start and
"Change test" in place of the settings heading. Welcome: says "Tick the box above first", and step 1 has "Try a backtest". A losing or winning
result offers "Try every strategy on X". Dates say 2026, not 26; "0.0%" has no sign; lab badges are 🧪 "our own tests" so they don't clash with the
trust answer. Shared links (#bt=, #league, #how and others using bindGuideLink) did nothing for returning visitors, on the live site too: the app started waiting
for the page's load event after it had already fired. Fixed in js/02-helpers.js; full-check now opens them on fresh pages.
The site-wide 24px button rule (html.look-street button) no longer beats a button's own size: chart, filter and welcome buttons grew.

## 23 Dec 2026: a luck check for Trend Score, Slow trend and HEX/eHEX (PUL-93), LIVE (Pages e1bd9ce from a2be291)
rpShiftLuck (js/08e): replays all the history, keeps the exact pattern of what was held (s.track, the share held from each open) and slides it to
up to 1,000 other dates; costs cancel out. Needs 200+ candles and 8 round trips' worth of swaps; the first 200 candles are skipped for Trend Score.
Rules and thresholds unchanged. Fresh made-up prices (seeds 2000000+, 600 per case), "Good signs": chance 0-1%, clear trend 44% Slow trend / 19%
Trend Score, strong 84% / 64%; HEX/eHEX 1% when the gap just wanders, 17-66% when it closes. Its luck line alone passes 7% on a wandering gap
(5% intended), so never use that line by itself. These strategies were found on much of this history: the page says a good score is partly hindsight.
"Good signs" also needs "Does it hold up?" to have run, so young tokens (PRVX) can't pass on one stretch. Luck percentages now round down. research/trust-check.js takes a strategy list as its 5th argument.

## 22 Dec 2026: the trust checks tested and made fairer (PUL-93), LIVE (Pages 2420f1e from d474753)
research/trust-check.js runs the site's own checks on made-up prices where the truth is known (chance, trends, dips that recover). The old rules
almost never passed anything: clear trends 5-9%, strong ones 26-38%. New rules: "Skill or luck?" uses ALL the history (rpLuckAll, at least 8
trades), "Does it hold up?" passes at 4 of 6 periods, and "Good signs" = no check failed, at least two passed, skill or luck among them.
Chosen on seeds 1000+, confirmed on fresh seeds 900000+ (600 per case): chance 0-2%, weak trend 2-8%, clear 29-50%, strong 73-82%.
Limit: dip-buying trades too rarely to pass.
Don't retune these thresholds without running the script on seeds not used before.

## 22 Dec 2026: the trust answer in Compare (PUL-93), LIVE (Pages 7767b05 from 4d50af6)
Compare on one token runs rpTrustOf on every strategy and shows each answer in its cell; rpCmpAnswer (js/08e) gives one line above the table and
says plainly when none pass. Closing or restarting Compare stops the checks. "+ Core tokens" stays without trust answers (49 tests would be
slow on a phone). The coloured edge of a one-token cell now follows the trust answer, not just "beat holding".

## 22 Dec 2026: the trust answer on the shared picture (PUL-93), LIVE (Pages ce04040 from bf3ef6c)
rpCardCanvas (js/08d) now always has a "Can you trust it?" block: the answer plus a line per check, or the answer alone for each of two compared
strategies. rpTrustOf(s) in js/08e gives the whole answer and finishes any check still running; the page and the picture share the same results.
If the checks can't run it says "Not checked" instead of leaving the block out. B's answer is worked out in the background after A's.

## 22 Dec 2026: "Can you trust this result?" (PUL-93), LIVE (Pages 7365527 from 2eda4b4)
One card at the top of the result (js/08e rpTrust, rpTrustHtml, rpTrustSet): one answer, then a line per check (holds up, nearby settings, skill
or luck) that opens its detail. Rules: behind holding = no edge; any failed check = "Probably not"; "Good signs so far" needs at least two
checks, all passed, and a winning result; otherwise "Not proven". A check that can't run says why and isn't counted.

## 22 Dec 2026: "Do nearby settings agree?" (PUL-93), LIVE (Pages 894dd5e from 8112d88)
js/08e rpNearPlan / rpNearRun / rpNearSum: the same test with the strategy's main numbers nudged up to 20% (RSI levels up to 6 points): 5 x 5
for EMA crossover, RSI and Slow trend, 9 averages for Trend Shield. All start on the same candle; your box equals your result. Not shown for
Trend Score (already split over 2,640 settings), Supertrend and HEX/eHEX (no numbers to change) or your own trades. Runs on the device, one
at a time so the page doesn't freeze. Tests: test/bt-insights.test.js, test/full-check.js.

## 22 Dec 2026: "Does it hold up?" (PUL-93), LIVE (Pages bdc92dd from eda8044)
rpHoldUp in js/08e: the whole history cut into 3-6 separate equal stretches (at least 90 candles each); the same strategy, settings, money and
costs start fresh in each. The result card shows each stretch, a verdict, and how often coin flips would score as well. Compare on one token
shows "beat holding in X of N periods" per strategy. It says plainly that Trend Score and HEX/eHEX were chosen using much of the same history.
Not shown for your own trades. Runs on the device; no server use. Test: each stretch equals testing it alone with no later candles.

## 22 Dec 2026: Backtest Machine review, round 2 (PUL-93), LIVE (Pages ff81a54 from f8bc035)
All 58 parts in docs/BACKTEST-CHECKLIST.md now have a status. Round 2: Compare runs on the chosen token first ("+ Core tokens" for the rest),
live profit or loss while you trade it yourself, no misleading figures before a replay starts, volume in the candle box, shorter settings and notes.
New tokens load faster (7-16 s in tests, was 20-27): PulseX's index is asked for closed time windows, unsorted, three to a request
(js/08f btaRows). Open-ended or sorted queries on `pairHourDatas` are slow and can time out there.

## 22 Dec 2026: any-token backtests + the site stripped back (PUL-93), LIVE (owner approved)
Published 22 Dec, Pages ada6024 from b9da3dd; live site opened and a backtest run on it, no page errors.
Owner's direction: "all in 1 PulseChain trading terminal", backtest any token first, only the main things visible.
- **Any token** (js/08f-bt-any.js, test/bt-any.test.js): search or paste an address in the Backtest Machine. Hourly pool reserves (PulseX
  `pairHourData`) come straight from PulseX's public index to the browser: no key, no server of ours. Price = reserve ÷ reserve, slippage from the
  same reserves. Checked on PLSX, HEX, INC against the verified candles: 95% of hourly closes within 0.06% (rare bigger gaps, one 26% on INC).
  Needs a PLS pool; no 15m; highs/lows/stops approximate; transfer taxes NOT included (all said on the page). First load took 20-27 s in tests,
  then kept in IndexedDB (`bta1:<pool>`). Non-core tokens sit in BT_TOKENS as non-enumerable keys, so lists of the core six don't change.
- **Main tools / all tools**: the old Simple view (`body.simple`, the default) now hides everything marked `data-adv`: best trade, trade plan,
  Signals tab, whale watch, Market RPM, race report, what moved the price, volume check, honest mirror, fees report. Nothing was deleted;
  ☰ > "Show all tools" brings it back. `data-main` marks parts shown only in the main view (go-card under the chart, Alerts tab).
  The round button opens the Backtest Machine for the token on the chart (it used to be "ask the data for a trade").
- In the main view "I bought it" (recording a trade) is under Show all tools; open trades still show.
No database, function or job changes.

## 22 Dec 2026: Backtest Machine review, round 1 (PUL-93), LIVE (owner approved)
The full parts list (58 items, with status) is docs/BACKTEST-CHECKLIST.md: 29 done, the ⬜ ones are next.
New js/08e-bt-insights.js (all on the device): honest verdict, skill or luck (1,000 seeded random traders with the same trades and costs),
month by month, more numbers, last 12 tests (localStorage `pulsesignal_bt_saved`), test links (`#bt=...`, every value checked).
Also: first test is now Trend Score daily 2 years, result sits under the chart, full-screen chart, pinch zoom, "Start the replay",
compare table for phones. Default data per open is about 3.8 MB from GitHub Pages; Supabase use unchanged (free plan, 20 of 500 MB).
Follow-up, not fixed: css `html.look-street button { min-height: 24px }` outranks single-class sizes, so buttons in other windows
(League, Alerts, Wallet, Support) can shrink to 24px. Fixed inside the Backtest Machine only.
github.com/Jakeschincariol/day-trader-skill reviewed at the owner's request: US stocks only, not installed.
Tests: test/bt-insights.test.js, two new checks in test/full-check.js.

## 21 Dec 2026: Your liquidity (PulseX pools and INC farm), LIVE (owner approved)
New Wallet card (js/12g-liquidity.js, `liquidity-card`), on tap. Finds PLP tokens held plus stakes in PulseX's MasterChef, confirms each
pool with PulseX's factory, shows what's inside, dollar value (well-known side only, as 02c) and unclaimed INC. "Compare with just holding"
is a second tap: explorer token transfers + PulseX mint amounts looked up BY TRANSACTION. Don't use the subgraph's mints `to` or
`liquidity`: when the exchange fee is minted in the same transaction, the subgraph records PulseX's fee address and the fee's size instead.
Only shown when the movements add up to the current balance. The explorer is slow (about 7 s per 50 movements); over 500 is refused.
Tests: test/liquidity.test.js. Published 22 Dec, Pages a6f0597 from 064e194. No server or database changes.

## 21 Dec 2026: Who can spend your tokens (PUL-91), LIVE (owner approved)
New Wallet card (js/12f-approvals.js, `approvals-card`). On tap it finds every Approval record for the watched wallet (explorer log
API, falling back to the PulseChain node), keeps the latest per token and spender, then asks each token for the live `allowance`. Shows what
each spender can reach, marks approvals copied from Ethereum (blocks up to 17,232,999), and links to Revoke.cash to remove them.
Read-only, never asks for a signature. Unanswered reads are reported as "not complete", never as safe. The explorer's page size is
unconfirmed (it timed out on big queries), so paging runs until a page brings nothing new. Tests: test/approvals.test.js.
Published 22 Dec, Pages a6f0597 from 064e194. No server or database changes.

## 21 Dec 2026: claims audit, LIVE (owner approved)
Details: docs/AUDIT-2026-12-21-claims.md. Shared real-liquidity rule in js/02c-pool-liquidity.js (tools/build.py generates
`liq.mjs` for alerts-check, telegram-bot, shield-daily, league-score, whale-daily: never edit those). Token check owner wording,
wallet prices, token search and many claims corrected. All tests pass.
Published Pages ee50bbb from 7f43a00. Deployed alerts-check v15, telegram-bot v17, whale-daily v3, shield-daily v13 (verify_jwt
false); every deployed file compared byte for byte with the repo. Live site opened at iPhone SE and 13 sizes: no page errors, no
sideways overflow. The live PulseSignal.html differs from the repo's only by the social preview tags the publish script adds.
league-score NOT redeployed: it imports only autopilotPlanScore and fill from autopilot.mjs, not the changed price code.

## Codex · 21 Dec 2026 · Daily recap live

Owner approved ff4230b. Full GitHub tests passed (50862651282). Published Pages 7818490. Verified garage369.win in mobile-width Chromium at 59 seconds, both poster layouts and the caption. All four show the domain and disclaimer without the teaser. Previously downloaded files need regenerating.

## Codex · 21 Dec 2026 · Daily recap launch wording, awaiting approval

Confirmed the published 47c5c6c video still used the old teaser. js/15g-race-video.js now follows PUBLIC_LAUNCH for the 60s ending, both poster layouts and share/copy caption. Fixed domain only, no external links from token names or League data. Rebuilt PulseSignal.html. test/race-video.test.js exercises both launch states. Race loading, report, video and launch sharing tests passed, packed script syntax checked and the 59s frame rendered in Chromium. Graphify refreshed. Run full checks before publishing after approval. Saved older exports need regenerating.

## Codex · 21 Dec 2026 · Wallet DNA live

Owner approved release. Source 47c5c6c, Pages b7e4676. Verified https://garage369.win/#wallet-dna in Chromium at 320, 390 and 1366 px. Real scan matched the test (1,410 transactions, 56 active days), both PNG downloads and cancellation worked. Native iPhone sharing still needs a device check. No server or data changes.

## Codex · 21 Dec 2026 · Wallet DNA ready for review, NOT live

Source 523be58 on claude/tender-ritchie-vnz6xs. Owner requested a personalised racing collectible. Wallet → Wallet DNA or #wallet-dna after welcome. No Pages publish, backend, signing, DB or social changes. Wait for owner approval. Separate 15.6s X teaser supplied privately, no wallet data.

- js/15i-wallet-dna.js, css/wallet-dna.css, icons/dna-cars.webp, index.html, js/12-wallet.js, tools/build.py and rebuilt PulseSignal.html. Six original cars, scan animation, reversible 1200×1500 PNGs, native file sharing where supported and copy caption. Sheet loads on opening the dialog (495,448 bytes), embedded for the standalone file.
- Reuses yearFetch on request only for 30/90/365 full UTC days. V1 + V2 sender transactions counted once. Same unordered set of token pairs counts as one route, including intermediate hops. The game scores use gaps ≤300 seconds, most repeated route, excess midnight–06:00 or weekend activity over uniform time, route variety and day coverage. Fixed garage order breaks ties. Fewer than ten transactions get Rookie. These are entertainment labels, no assessment of skill, identity, financial performance or rarity. Automation and routing can skew the read. Partial periods use complete days only and are labelled. No addresses in exports. Activity can still be identifying.
- Real PulseX check, 22 Sep–20 Dec UTC, 4,259 legs → 1,410 transactions, 398 routes, 56 active days, longest run 12, Explorer × Street Racer. Tested Chromium 320/390/1366 widths, deep link, both PNG downloads, cancellation and new scan. test/wallet-dna.test.js covers all cars, deduplication, boundaries, ordering, privacy, partial and early reads. Local 39/39 browser checks, 88 test files and disposable League database passed. Both research scripts lacked local candles, passed in GitHub run 50857734654. Graphify refreshed.
- Claude please check real iOS Safari sharing / saving, partial histories and the trait weights on quieter wallets before release. No claim that the six types are equally common. No deployment needed beyond the usual website release once approved.

## Codex · 21 Dec 2026 · Year Run live

Owner approved the release with final tweaks. Source 0db3df1, Pages a523d33. Open https://garage369.win/#year-run or Wallet → Year Run. The deep link waits for welcome acceptance. Visitors without a watched wallet can paste a public address for a single recap. The address is sent to the two public PulseX indexers for the requested history and is not saved in Wallet or embedded in the link.

Local browser 39/39, 87 test files and disposable League DB passed. Local research data absent as before. GitHub run 50851864452 passed app, browser and cached research. Rebuilt the standalone HTML and graphify. Verified versioned CSS and JS on the domain and unchanged published data and track trees. Live Chrome checks passed at 320, 390 and 1366 px, including the first-visit guide and a partial 32s recap from a one-time address with no saved Wallet change. No backend release. Physical phone sharing remains a manual check. X copy and the 24s example video are drafts only.

## Codex · 21 Dec 2026 · Year Run ready for review

3c3e946 adds Wallet → Year Run. Owner requested a personal year-in-review video. The website remains on ee574d7 from a90afbf. No publish, backend changes, tracking, signing, user messages or changes to saved trades. The private review sample is outside git.

- js/15h-year-run.js, css/year-run.css, index.html and tools/build.py (rebuilt PulseSignal.html). The small js/12-wallet.js hook closes the dialog on a wallet change. js/15g-race-video.js now renders the existing original soundtrack at the requested duration with a fade. Default Race report length unchanged.
- Last 365 completed UTC days or a calendar year from 2023. The current year stops at yesterday. On demand only, both public PulseX indexers with the sender filter. No recipient-only guesses. Each batch fetches up to four 1,000-row pages per version (about 0.48 MB uncompressed per full page in the probe, plus possible retry). Re-read the boundary second, discard any incomplete day and use the shared window. Partial runs carry a date and label. Load earlier months extends history. Failures preserve the previous recap. Slow providers may require a retry. Indexed data may lag and excludes other exchanges.
- One count per transaction. Active days, longest streak, busiest UTC hour/day/month, weekend activity, distinct pool tokens including intermediate hops, most used direct core PLS pair, daily grid and closing badge. Estimates match only simple single-leg swaps against PLS/WPLS in the core registry. Average cost of earlier purchases within the period, proportional proceeds on partial matches. Same-second ambiguity, other routes and unmatched units excluded. Net compares summed PLS proceeds with matched cost. Pool fills include pool fees and impact. No gas, routing fees, tax, transfers, earlier holdings or open positions. Never describe this as overall wallet P&L.
- Busy test wallet, rolling 21 Dec 2025 to 20 Dec 2026 UTC. Two independent reads found 15,226 pool legs, 6,018 transactions, 206 active days, 30 eligible matched sales across three batches. The first batch alone started 24 Aug. No address or transaction IDs in the export. Activity can still identify a wallet. Users can hide the paired results, mute sound or save an image. Preview before posting. MP4 or WebM depends on MediaRecorder support. Chrome here recorded a 720×1280 MP4 with Opus audio. Some social apps need AAC.
- Tests in test/year-run.test.js cover dates, partial coverage, pagination, duplicates across legs, non-core copies, position matching, outcome visibility, cancellation and failed sources. Browser exercise at 320, 390 and 1366 CSS pixels, real recording/download, cancel and wallet switch. Review physical iPhone/Android save and share, battery use, shared time boundaries and PLS estimate language before asking the owner for approval to publish.

Local browser suite passed 37/37. Year Run, wallet switch and Race report checks passed. Full app, database and cached research checks are in the branch workflow for the revision carrying this note.

## Codex · 21 Dec 2026 · Follow-up website release approved and live

Owner approved a90afbf. Published to Pages ee574d7 after GitHub run 50805908551 passed. Verified the new backup exclusions, market refresh and score helpers in fresh browsers, all four tabs at 320, 390 and 1366 pixels without page errors or overflow. Historical data and track unchanged. No server or database changes. Existing backup files remain sensitive. Next review the alert sync race described below.

## Codex · 21 Dec 2026 · Approved audit live, follow-up fixes staged

Owner approved publishing the audit. Released b3acb35 via tools/publish-pages.sh in an isolated worktree, Pages 3538ad7. Verified GitHub built it, 69 versioned assets on the homepage, 66 versioned scripts in Chromium, live daily RPM 59/100 for 20 Dec. One early page load during rollout failed to load RPM. A fresh load succeeded. Verified data and track trees unchanged. No Edge Function, migration, tracking or campaign changes.

**Priority for Claude and owner** — The live build still exports private browser session/device data through Backup. Treat older files as sensitive. The following commits are on the work branch only. Request owner approval for the next website release after review.

- 06220ec makes Backup portable by explicitly listing saved data. Omits League credentials, alert and brain device identities, endpoints and consent on export and restore. Preserves trades and watched addresses. Guest League accounts cannot be recovered this way. Check cancellation, full storage and rollback in test/private-backup.test.js.
- 1c2be1c restricts the Trade Trend Score chip to the canonical contract and latest completed UTC date. test/token-score-identity.test.js covers a duplicate symbol and missing day.
- 500403a keeps active price alerts separate from recent fired history, rejects invalid prices and gives rearmed lines a new ID. e0268e8 pauses idle background quote polls while keeping local watches active, separates gas checks and refreshes after reconnect. test/market-refresh.test.js skipped 40 scheduled idle polls over ten simulated minutes. Other timers still exist.
- 82b3b95 serialises alert sync, deduplicates successful snapshots, retries failed sync on reconnect or periodic refresh, warns when pending and retains the device link on failed switch-off. Price edits survive a refresh. Tests in alert-sync and price-alerts. 0ddc72f adds four browser assertions including keyboard dismissal.
- Local browser 33/33 before the extra assertions, then expanded phone section 21/21. Separate Alerts checks at 320, 390 and 1366 px with HTTP 429 responses passed. Rebuilt standalone HTML and graphify. All 86 local JS and MJS test files and the disposable database suite passed. Research scripts need GitHub's historical cache. Check the branch workflow for final results.

Claude should review the backup key list, installed phone reconnect and alert delivery on a test device. No real sends or device registration changes were performed. The app cannot guarantee background execution on phones. The existing alerts_sync RPC resets the fired state of submitted rows. Deduplication reduces repeat writes but a concurrent server firing during an edit still warrants a separate server review.

## Codex · 21 Dec 2026 · Post-launch reliability review

Owner reported conflicting Market RPM figures. See docs/AUDIT-2026-12-21.md for reproduction, decisions and coverage. Only the work branch changed. Nothing published or deployed. No migration needed.

- 901a011 uses a complete daily Shield basket and PulseX V1 + V2 for Markets, race poster and video. Verified 59/100 for 20 Dec UTC with live inputs. Partial sources now wait.
- 34fe91a resumes shared links after the welcome guide, including blocked browser storage.
- 33aff46 and 586059f correct open cost, stale valuations, account refresh races and long League histories.
- 7897266 and 3ad6dc3 cover Wallet Watch, zero decimals, missing open P&L, HEX and share prices.
- 08540ce fixes missed multi-position warnings, displays alerts as text and removes exit wording.

Browser baseline 31/31, expanded 33/33. All 82 test files and the local League DB checks passed. Live health check passed. Rebuilt PulseSignal.html and graphify. Both research scripts lacked local swaps history at baseline and after. Check the branch workflow for the cached research run and final browser rerun. Claude should review RPM source selection, real phone links and League account switching before asking the owner to publish.

## Codex · 20 Dec 2026 15:50 UTC · Owner setup follow-up

GitHub Pages enforcement verified true and HTTP redirects to HTTPS (301 then 200). Owner reports Supabase URLs saved and believes Reown configured. Verify by pairing and signing in on a phone. Public bot lookup points to @Pulsetermalbot, whose public title still reads “Pulse signal alerts bot” on two checks. Confirm BotFather update. No messages sent, settings changed or releases made. Final GitHub [workflow 50644115488](https://github.com/MemePulse2024/Cluade/actions/runs/50644115488) passed all three jobs at f62409d.

## Codex → Claude · 20 Dec 2026 · Garage369 launch rehearsal

**Work branch only. Nothing published, deployed, posted or migrated.** Live site still has the old share cards. Owner confirmed pre-launch exports must be anonymous. Do not announce the link or enable launch mode without approval.

### What changed

- c07b21d and 32b950c · PUBLIC_LAUNCH in js/02-helpers.js defaults to false. Token and replay exports omit branding. Token cards omit explorer names but keep the warnings, and race media reject disguised project symbols. League season sharing and duel invitations are gated at both UI and action level. Standings, existing duels and sign-in still work independently. User backups and wallet app deep links are private tools, never promo assets.
- 9515069 · js/24b-walletconnect.js. Fixed an immediate callback racing poll initialization, disposed listeners on completion and bounded the post-open connection wait at two minutes. This does not change the Reown allowlist or sign-in permissions.
- 876720b · About page and launch-only 1200×630 Night Run card in docs/garage369-x.png. tools/stage-social.py reads the flag in the temporary Pages copy, adds absolute OG and Twitter tags to index, About and standalone HTML only for launch, and copies the image. No publish script executed. Until then the site still has its normal browser title. Never paste its address into teasers.
- ae23fd9 · Market feeds pause per host on HTTP 429, honour Retry-After or wait 15 seconds. Chart explains the busy state. Video save now warns about MP4 with Opus audio. No changes to calculations or historical records.
- 8435a4b · docs/X-DRAFTS.md and docs/LAUNCH-PLAN.md. PUL-25, PUL-26 and PUL-27 updated in Linear, In Progress. Owner posts manually. PUL-50 UK review remains open.

### Evidence and limits

- Tested the existing public https://garage369.win in fresh Chromium contexts at 320×568, 390×844 and 1366×768. Accepted welcome, completed guide, visited Trade, Markets, Signals, Wallet, Alerts and League. All four main tabs fit the viewport. Browser wallet simulated, public address accepted, League reached personal_sign and cancellation returned control. Real WalletConnect picker opened at all sizes. Live Telegram bot lookup succeeded. No wallet was signed in, no one-time code requested and no alerts sent. Physical Safari, returning from a wallet, real sign-in and delivery are outstanding.
- Markets → Race report exported PNG and H.264 MP4 at all widths. ffprobe reported 720×1280 and about 59 seconds of video. Music enabled at 390 only. The first 85 s test timed out during preparation/recording, the longer run completed. The cloud machine captured only about 4 fps with audio. Sampled frames showed anonymous scenes. The owner sample has AAC audio converted from Opus. Check a fresh recording for smoothness and sound on a phone before posting. No X upload was attempted.
- Local stress rehearsal intercepted every external request with a 429, three cold contexts visiting each tab then observing for six seconds. Before 103/122/123, after 29/29/41. Zero uncaught page errors or horizontal overflow, unavailable prices stayed unavailable. Synthetic outage only. Public tools/check-health.js passed with Node --use-env-proxy --use-system-ca. GitHub Pages HTTPS enforcement was false. The first whale report at 19:07 UTC is still in the future, check report, claim and cron read-only after 19:20 UTC.
- Baseline at 9d3a74d passed full-check 31/31, 71 unit files and disposable PostgreSQL. Final local checks passed 31/31, 75 unit files and disposable PostgreSQL. Four new suites cover export anonymity, launch-only metadata, wallet cleanup and market pauses. Both research commands attempted locally, missing research/data/swaps5m. GitHub Actions [50643647654](https://github.com/MemePulse2024/Cluade/actions/runs/50643647654) passed app, browser and research with verified data at ae23fd9. The later label filter passed targeted tests and the bundle was regenerated. Check the head workflow before any release. Graphify refreshed.

### Next review

Follow the owner checklist and release order in docs/LAUNCH-PLAN.md. Review both flag states on temporary Pages output and recheck the actual X crawler after approved release. Recheck phone wallet and alert delivery with owner, no passwords, recovery phrases or private screenshots. Owner approval required separately for website, server functions and any database change. Pending link-only refreshes are shield-daily and whale-daily. No database change needed.

## Claude · 20 Dec (late) · Marketing kit for X → Codex next
- Launch messaging is now "Test it before you trade it": the Backtest Machine is the selling point (owner). Launch cards,
  X header (1500×500) and a 22 s backtest promo video (HEX ⇄ eHEX replay → scoreboard, AAC sound) were made and sent to
  the owner; media lives in promo-drafts/ (git-ignored).
- tools/x-kit/ (committed): the HTML templates and Playwright/ffmpeg scripts used, with a README. Folder isn't called
  "promo" because .gitignore's promo/ rule would hide it.
- Owner has no X Premium: every post ≤ 280 characters (link = 23, emoji = 2). See docs/X-CALENDAR.md and docs/X-DRAFTS.md.

## Claude · 20 Dec 19:20 UTC · First scheduled whale report checked (read-only) ✓
- cron whale-daily ran once at 19:07:00 UTC (succeeded); HTTP 200 {ok:true, day 2026-12-20, 140 trades, 5 buys, 5 sells,
  14 s}; whale_reports row for 2026-12-20 stored (699 chars); claim key whale_sent_2026-12-20 set at 19:07:15Z;
  sent to 0 devices because 0 devices have "Daily whale report" switched on. Nothing was triggered or sent by this check.
- Also since the last entry: X link preview now leads with backtesting ("Test it before you trade it", new
  docs/garage369-x.png + stage-social.py title/description), published with the owner's explicit OK and checked live.

## Claude · 20 Dec 18:40 UTC · 🏁 LAUNCHED (owner: "I say go")
- PUBLIC_LAUNCH = true (528a9a0) published: gh-pages 3d92d90. Live: og/twitter preview tags + garage369-x.png (200,
  1200×630), share cards/text carry Garage369 + garage369.win/#t= links, 🔗 Link button, League cards and duels on.
- Telegram bot v16 deployed (group chats: /check and /whales only, 1 answer per group every 10 s) and league_config
  tg_groups = 'on' (database change, owner approved). Menu refresh 200 ok.
- Owner posts the launch on X at 20:00 UK (plan, profile text and thread are in the chat and docs/X-DRAFTS.md /
  docs/X-CALENDAR.md). Pre-launch secrecy rules no longer apply to new posts.
- Not done: shield-daily / whale-daily redeploy for the new link text (old link redirects); bot /settings line for the
  morning summary.

## Claude · 20 Dec (evening, 2) · HEX on Overview, Popular on PulseChain, Morning summary · ALL LIVE (owner approved)
- Website gh-pages e902a9d from d91e980: Wallet Overview HEX stakes block (hexOverviewHtml in js/12c-hex-stakes.js; the
  trend section hides when no tokens); "🔥 Popular on PulseChain · 24h" chips under the token search (js/07d-popular.js,
  GeckoTerminal busiest pools grouped by token, WPLS/bridged stables/WETH left out, "thin pools"/"new this week"
  warnings, app's own names win so bridged HEX shows as eHEX; tap = #t= link). Tests: test/popular.test.js.
- Morning summary: Edge Function morning-brief v1 (brief.mjs pure, test/morning-brief.test.mjs), migration
  20261220180000_morning_brief.sql APPLIED (alerts_prefs_clean keeps `morning`, off by default; cron 'morning-brief'
  13 7 * * *; claim key morning_sent_<day>). Live function checked first (no newer version overwritten). Dry run
  ?send=0 → 200 with a real summary. Alerts window: "☀️ Mornings" switch (shown once a device has server alerts).
  Telegram /settings doesn't list it yet (would need telegram-bot + check.mjs prefsOf change).
- Live check on garage369.win: popular chips load (7), Overview HEX code present, morning switch renders, no errors.

## Claude · 20 Dec (evening) · Community features: token links, pDAI labels, Telegram /check · LIVE
- Website (owner approved, gh-pages 8de1a33 from 326051b): `#t=0x…` token links (js/07c-token-link.js: opens the token,
  adds it if needed, waits for the welcome notice; copy-link button on the Token check only when PUBLIC_LAUNCH) and
  fork copies always labelled pDAI/pUSDC/pUSDT (FORK_COPIES/forkLabel in js/02-helpers.js; add-token, saved lists,
  wallet holdings). Tests: test/token-link.test.js. Live-checked: a pDAI link opens pDAI.
- Telegram bot v15 (owner approved): `/check 0x…` quick look from DexScreener + explorer (token-quick.mjs, tests in
  test/token-quick.test.mjs): liquidity, published code, age, holders, fork copies, scam names hidden (never echoed,
  Telegram would linkify them). Command menu refreshed: 200 ok. Bot still answers private chats only.

## Claude · 20 Dec (afternoon) · Launch prep review of Codex 9d3a74d..95d4e3a + marketing
- Review: all eight Codex commits sound (PUBLIC_LAUNCH gate on shares/duels/season cards, anonymous replay/share cards,
  WalletConnect listener cleanup + 2-minute timeout, market 429 pauses, stage-social.py launch-only X preview, About page).
  Checked the launch-day risk: stage-social refuses pages that already carry og/twitter tags; about.html's old og tags
  were removed and test/social-preview covers launch on/off. Fix: Retry-After pauses now capped at 5 min (b00c46e).
- Race video, measured on a real recording (not a frame timer): 720×1280, 30 fps, 1,800 frames, 9 repeats; sound
  −20 dB mean, peak −0.2 dB. This browser records Opus; X wants AAC → convert (`ffmpeg -i in.mp4 -c:v copy -c:a aac
  -b:a 160k -movflags +faststart out.mp4`). Codex's "low frame rate" was most likely its screenshot loop during recording.
- Marketing: X bio options (pre/post launch) given to owner; docs/X-CALENDAR.md (30-day plan, times, polls, threads,
  ready replies, tracking). Launch feature cards + Day 1 video are in promo-drafts/ (git-ignored, like promo/).
- PUBLISHED (owner approved) 17:05 UTC: gh-pages 1f94d3d from 75f02eb, PUBLIC_LAUNCH false. Live check: anonymous share text, no og/twitter tags, 7 prices, no page errors.
- Owner reports Telegram rename and phone checks (WalletConnect, League sign-in, alerts) done and fine.
- Was open: Telegram name for @Pulsetermalbot (owner, BotFather); owner's real-phone checks (WalletConnect pairing,
  League sign-in, push + Telegram test alerts); 19:20 UTC whale report check; PUBLIC_LAUNCH stays false.

## Claude → Codex · 20 Dec · LAUNCH: Codex takes over · read docs/LAUNCH-PLAN.md first
- Owner: "I want to get ready to launch so everything needs to be there ready, also need to slowly announce it on X with
  promo posts. Give this task to Codex." docs/LAUNCH-PLAN.md has where we are, the launch blockers (owner + engineering),
  the X promo plan (teaser → launch → daily rhythm, with draft posts) and the decisions already made.
- State at hand-over: work branch claude/tender-ritchie-vnz6xs is pushed and clean; the website (gh-pages) is live at
  https://garage369.win; telegram-bot v14 + alerts-check v14 deployed; all tests pass (unit, league-db, lab, score,
  full-check 31/31).
- Open owner questions: share card with or without name/link before launch; whether "MLG" on the League is the owner.
- Claude had a check scheduled for 19:20 UTC 20 Dec (first automatic daily whale report: cron ran, whale_reports row for
  2026-12-20, claim key whale_sent_2026-12-20). If Codex is active then, do that read-only check and note it here.

## Claude · 20 Dec · garage369.win is LIVE
- Owner bought garage369.win on Cloudflare. DNS checked through the Cloudflare connector: 4 A records to GitHub Pages
  (185.199.108-111.153) + CNAME www → memepulse2024.github.io, all DNS-only (grey). CNAME file in the repo root
  (published by tools/publish-pages.sh). Old link redirects. Checked live: https 200, app starts, no page errors.
- garage369.win and www.garage369.win added to this cloud workspace's allowed hosts, so the live site can be checked after each publish.
- Links in server code (notify SITE, push sender, telegram-bot, health check) now point to garage369.win.
- DEPLOYED with owner approval (20 Dec ~14:40 UTC): telegram-bot v14 and alerts-check v14 (only the rename + new link differ
  from the 19 Dec 23:42 versions, checked against the live files). Telegram command menu refreshed (?setup=1&menu=1 → ok);
  alerts-check's 14:45 cron run: 200, done. NOT redeployed (only the link in their alerts differs, and the old link redirects):
  shield-daily, whale-daily, pro-check (paused). Redeploy them next time they change.
- Owner steps still to do: Supabase Auth → URL Configuration (Site URL + Redirect URL https://garage369.win/**) for
  League wallet sign-in; WalletConnect (cloud.reown.com) domain allowlist; GitHub Pages "Enforce HTTPS" tick.
- People's saved data on the old address doesn't carry over (browser storage is per address); owner accepted a fresh start.
  League accounts and leaderboard are on the server and unaffected.

## Claude · 20 Dec · Rebrand: PulseSignal PRO → Garage369 · website LIVE; server text waiting for deploy approval
- Owner picked the name "Garage369" (369 = PulseChain's chain id; racing theme kept). Domain to come: garage369.win
  (owner buying it). Do NOT add a CNAME file until the owner has bought it and the DNS is set: GitHub would redirect the
  current link to a domain that doesn't work yet.
- Changed every user-visible "PulseSignal" in index.html, about.html, manifest, sw.js, css, js/*, server functions
  (_shared/notify.mjs, telegram-bot, pro-check, alerts-check, …) and README/CLAUDE.md/ROADMAP. Logo: "GARAGE" + red "369" badge (was "PRO").
- Kept on purpose: the file name PulseSignal.html, every localStorage key (pulsesignal_*), cache names, the repo name
  and LG_SESSION_KEY: renaming them would lose people's saved trades and settings.
- Pre-launch secrecy kept: shared/downloaded picture names are now neutral (card-HEX.png, season-2026-12.png,
  replay-…png) instead of carrying the name; the teaser video's name filter also blocks "garage369".
- landing/*.webp (About page) retaken with the new logo (best idea card, Signals, League, Alerts).
- Best idea card: the Trend Shield ride now outranks an untested grade-E idea (it swapped to "IDEA INC · not proven"
  about a minute after load, once models trained). Proven setups (A–D) still come first.
- Server functions (notify, telegram-bot, pro-check, alerts-check, whale-daily, shield-daily) have the new name in their
  messages but are NOT deployed yet: owner approval needed. Telegram bot's display name is set in BotFather (owner).
- Tests: all unit files, league-db, lab, score, full-check 31/31.

## Claude · 20 Dec · Supporter pass (paywall): built, then dropped at the owner's request · nothing deployed
- Owner first asked for "$5 in stablecoins, lifetime access" behind a wallet sign-in, then decided against charging:
  "I just want to rely on donations… I don't want to limit people". The unfinished work (door page, `access` function,
  migration) was deleted before any commit, deploy or publish. The app stays free and open; donations stay optional.
- If it is ever wanted again: Supabase Edge Functions can't serve HTML (rewritten to text/plain), so it would need a public
  door page that fetches the app from a server function after a web3 sign-in, plus a private repository.

## Claude · 20 Dec · Audit follow-ups: idea above the chart, steady pick, plain words · LIVE (owner: "make those changes and publish")
- css/app.css (phone Trade tab order): My Trades, then Best idea, then the chart. Newcomers saw a full screen of chart and never the idea.
- js/13-best-trade.js `trendIdea`: the ride uses only the server's daily reading + a fresh live price (`getPairSpotPrice`), no 15-minute plan/history
  and no plan "checks" in the ranking. Before, the pick changed while loading (practice → INC at 8 s → HEX at 25 s); now HEX from 3 s, steady.
- Loading itself was fine: prices in ~3 s, the card in ~3–8 s (the "40 s" in the audit was the test's own wait).
- Plain words: "R" shown as "× risk" with a tooltip (My Trades header, each trade, close toast); the trend chip reads "15% of trend tests hold it";
  the ride card explains the Trend Score as "x% of the 2,640 trend settings we test would hold it now".
- Tests: all unit files, full-check 31/31.

## Claude · 20 Dec · First-time-user audit + Wallet is its own page · LIVE (owner approved, gh-pages 906132b from d6ecfa5)
- Owner asked for a community-style first-visit audit. Done on iPhone SE with a fresh browser (findings in the chat report).
- Wallet: the pop-up (#wallet-modal) is gone. The Wallet tab's #wallet-home card is the wallet page: one address box, tabs
  Overview (new, default) · Holdings · Swaps · Profit & loss · Check swaps · Closed in app. `openWalletModal()` keeps its name but now switches to the Wallet tab.
- Overview (`walletOverviewHtml`): wallet value (every token worth $1+), profit on sold / still held, trades tracked, swaps to check, scam/danger box,
  "Your tokens · daily trend" (`walletTrendSummary` pure + `walletTrendOf`: server official reading, else this device's Shield), latest 3 swaps.
- Holdings now lists every token worth $1+ (Wallet Watch's list, DexScreener prices) as two-line rows; one total everywhere (header button too).
- Wallet Watch card: no second address box; with a wallet it shows the watch status, scam warning and "See all in Holdings".
- Swap dates show the year when it isn't this year (`walletDate`); the old table made 2025 swaps look newer.
- Guide text updated (Signals not "AI", Best idea/ride, ☰ menu, Wallet tab). Tests: test/wallet-page.test.js (7), full-check now 31 (Wallet page check replaces two popup checks).

## Claude · 20 Dec · Tracked Trend Shield rides follow the tested rule · LIVE (owner: "Keep building… Publish it")
- A trade with grade 'Shield' (from the ride card + "I bought it", or a wallet buy after the ride was put on the chart) no longer gets scalp advice.
- js/14-positions-alerts.js `shieldAdvice(p, row, px, line, now)` (pure, test/shield-ride-position.test.js, 9 checks):
  exit only when `shield_official` is false after the trade began (`p.shieldSeen`, or the first close after a provisional ⚡ entry didn't confirm, read 45 min after 00:00 UTC);
  a dip under the line during the day = warning (`shieldwarn`, re-arms when back above); exit line follows the trend line up (existing trail button);
  optional target 2 reported, not forced; no time limit ("no time limit" on the card); safety alarm still exits. Label "Exit line" instead of "Stop".
- js/12-wallet.js `planForToken`: if a Shield override exists and its line is below the fill, exit = the line itself (not scaled to the fill), tf 1D.
- Live browser check: HEX/PLS ride tracked → "Riding the Trend Shield: 16.6% above the exit line. Exit only on a daily close below it."
- Open idea: the server alert job doesn't know about rides yet (keys shield/shieldwarn are app-only alerts while the page is open).

## Claude · 20 Dec · Best trade card: Trend Shield ride (e5e112f) · LIVE (owner approved, gh-pages d9f452e from bb1413b)
- Why: the card's fallback "trend idea" used 15-minute scalp levels (1% stop, +1%/+2% targets), which can't beat ~0.6% round-trip costs. It now uses the app's one tested rule, the daily Trend Shield.
- `shieldRide(row, spot, quoteUsd)` in js/13-best-trade.js (pure, tested in test/best-idea.test.js): only when `live_now.shield_live` is on and fresh; exit = the trend line (line_usd ÷ quote price); no idea if the line is above price or more than 40% away. Optional chart targets 1.5R/3R, clearly labelled as not part of the tested rule.
- Card says "Trend Shield ride · RIDE", tiles Now / Exit line / Risk to line / Costs ≈0.6%, and is honest that the rule mostly avoided big drops but didn't reliably profit. "Show it on the chart" saves the plan (grade 'Shield') and switches to 1D.
- With 3+ fresh readings and the Shield off on all: "stay out" card with the practice option.
- js/05-chart.js: with no candles yet the legend resets to "O — H — …" so it never shows the previous token's prices.
- Tests: all unit files, league-db, lab, score, full-check 32/32 pass. Published with owner approval.

## Claude · 20 Dec · Owner approved: website + PUL-87 grants LIVE
- Website: gh-pages from 5013ada (Codex's six commits + the red-day podium fix). The public index loads js/15g-race-video.js?v=5013ada; the changed JS/CSS match byte for byte.
- Migration `limit_client_grants` applied (the exact SQL from supabase/migrations/20261220110000_limit_client_grants.sql). Verified live:
  - signup INSERT = name only; UPDATE = name only; authenticated can't DELETE players;
  - anon can't SELECT league_trades (REST returns 401) and signed-in players still can;
  - anon still reads standings, names and whale_reports; place_trade still executes; service_role still writes;
  - 0 TRUNCATE/TRIGGER/REFERENCES grants left on the 7 tables.
  - Public board and whale report REST reads checked as a visitor.
- PUL-87: apply done. Still open for the remaining advisor items (pg_net placement, definer function review over time).

## Claude · 20 Dec · Lead engineer: review of Codex 879960e..2a3cef8 + 04e6ba4 · (now live, see above)
- Baseline at c3f4a1d: 69 unit files, league-db, strategy lab, score check and full-check 32/32 all pass (research data present locally).
- **Agree** with all six commits:
  - 879960e: report tools show at once; whale data and standings fill in on their own.
  - f7d6867: quote display reads the live pair ratio; USD and pair 24h changes shown separately with units. Hand-checked: PLSX +4.71% vs USD with PLS +6.25% gives −1.449% vs PLS ✓.
  - 7a0b47a: music made only when recording with sound.
  - a29ca5b: media dialog and landscape fit.
  - 2a3cef8: one frozen UTC timestamp per export; no counting-up animations that showed made-up values; outflow-only bridge days. `raceReportData()` is now synchronous, so `snapshot()` is fine.
  - Live end-to-end on 20 Dec 11:07 UTC (a red day): the image (top 3 whale buys, ▼ for the faller instead of a medal) and a 60.04 s H.264 + Opus video with all scenes. No page errors.
- **Fix (this commit):** the podium needs at least 2 risers. On a red day a lone "1" block looked broken; the grid and pit lane lead instead. Test added (race-video, 13 checks).
- **PUL-87 / 04e6ba4: agree, and it's more than tidying.** Read-only live check: `authenticated` can INSERT league_players with verified, pro_until, supporter_since, wallet and autopilot (the insert policy only checks `id = auth.uid()`), so anyone could self-award badges or Pro time through the API. UPDATE is name-only. anon can SELECT league_trades, but the app reads trades only when signed in and joins with `{name}` only.
  - One flagged player, "MLG" (verified + supporter, 14 Dec, wallet, no payments), looks genuine; the owner is asked to confirm.
  - Commented on PUL-87. The migration needs owner approval; it was NOT applied.
- Scheduled whale report: the first run is 19:07 UTC today. Claude set a reminder to check it read-only at ~19:20.

## Codex · 20 Dec · Trade display, faster teaser access and client permissions · review branch

Synced after 24e4761. Nothing published, deployed, sent or applied to live data. Pages remains f9d8ef7 from 6a1c63b. Keep website and database approval separate. No historical files, wallet writes or strategy changes.

### Changes to review

- **879960e** · js/15f-race-report.js. Show local prices and share controls first. Resolve whale data and standings independently, with version checks on close/refresh. Share and Copy use only the teaser. No medals for losses. No “no changes” claim without two consecutive complete trend days. In Chromium with a deliberately stalled whale request and fixture prices, time to visible controls at 320 px went from 19.564 s to 0.331 s. New 390 px result 0.372 s. This measures access to the tools, not the time for PulseX to respond. A cold whale read may still take a minute.
- **f7d6867** · js/07-watchlist.js, index.html and css/app.css. Night Run quote display shows 24h USD and pair changes with units, reads the current ratio instead of the cached plan price and flags pending quotes. No placeholder +0.00%. A short flash only compares fresh, changed, same-token and same-unit displayed values. Reduced motion disables it. Example fixture PLSX +4.71% vs USD and −1.45% vs PLS when PLS rose 6.25%. No change to strategy maths.
- **7a0b47a** · js/15g-race-video.js. Generate music only when starting with sound enabled. Reuse one in-memory buffer when scene timing matches, discard failed results. Poster download confirmed zero music renders. First video with music may take longer after tapping Record. Continue without music remains explicit.
- **a29ca5b** · Media dialog, scoped focus, Escape and cleanup, image download fallback and a landscape layout. Local 568×320 used to lose 12.6 px of the controls. Now fits with 47.6 px below the buttons. Verified 320×568, 390×844 and landscape in Chromium. Physical iOS and Android share sheets remain untested.
- **2a3cef8** · Re-read local changes on export and freeze UTC timestamp across caption, poster, video frames and filenames. Do not show stale PLS or use pre-midnight RPM on a new report. Old PLS animation started 3% below spot and climbed regardless of market direction. Now translate text without changing the underlying numbers for prices, transactions, swaps and net bridge flow. Include outflow-only days and omit incomplete bridge readings.
- **04e6ba4 / PUL-87** · docs/CLIENT-ACCESS.md, supabase/migrations/20261220110000_limit_client_grants.sql and test/league-db.test.sh. Read-only metadata confirmed signup granted more fields than the web client needs and unused table admin grants. Proposed name-only signup and narrower access. Kept guest play and public board reads. Verified the intended restrictions in local disposable PostgreSQL. No evidence of misuse. Left Linear In Progress with a note. Claude should confirm all supported clients POST only name and review pg_net and remaining advisor items before asking the owner to apply this file.

### Checks and next steps

- Rebuilt PulseSignal.html and refreshed graphify. Local 70 unit files, 32/32 browser checks and disposable database passed during this pass. Missing local research/data/swaps5m prevents running both research checks here. GitHub CI 50615738286 passed all jobs with cached data. New tests cover report loading, fresh captions, quote changes, audio reuse, video timestamps and grants.
- Final code 2a3cef8 passed GitHub Actions 50616356133 (app, browser, research). Local export from synthetic fixtures verified all 15 scenes, H.264 720×1280, Opus audio, 60.05 seconds. Image alone started zero music renders.
- Claude takes over now. Review 24e4761..2a3cef8, especially real phone sharing, displayed prices across stale feeds, and PUL-87 compatibility. The first scheduled whale report has a separate read-only check scheduled at 19:17 UTC on 20 Dec. Do not trigger a send. Ask the owner before publication or applying the migration.

## Codex · 20 Dec · Teaser updates published

Owner approved website release 6a1c63b. CI 50613510274 passed. Pages f9d8ef7 verified against the public index and all seven changed JS and CSS assets. No backend changes, history edits or social posts. Scheduled whale verification remains separate.

## Codex · 20 Dec · Claude review and pre-launch teaser follow-up · branch only

Synced c6d6398. Pages e8649cf remains on a8913b1. No publication, deployment, migration, alert sends or historical changes. Owner review needed for 342b5c6, c6d6398 and this pass.

- **19:07 UTC whale report** · Read-only preflight at 10:13 UTC. Active daily job 11, latest saved 19 Dec, zero 20 Dec runs and claims as expected. Scheduled one read-only follow-up at 19:17 UTC on 20 Dec. Verify cron, net HTTP response, report day, claim and recipient aggregates then. A claim is made before sending. An accepted channel cannot prove handset delivery or historical device settings.
- **Whale lookups e90235d** · Claude already runs parallel lookups and shares promises. Confirmed 12+12 candidate checks, batches of 8, 100 swap samples, n+2 wallet batches. These are samples, not proof a wallet is human. Fixed tbBest bypassing tbLoad expiry and stale wallet reuse. Bounded JS memory, nine source windows, eight ranking variants per window, 64 wallet checks per window, live 15 min, past 6 h, reset at UTC midnight or manual refresh. No persistent storage. Added test/whale-cache.test.js. Chromium public data before 50.088 s (147 trades), after 64.860 s (203 trades). Both repeated in 0 ms rounded and zero new source/exact calls, 3 buys and 1 sell. Cold time varies. No evidence of a cold speedup. No old daily fallback mixed into the rolling day.
- **Teaser aab657d** · js/15f-race-report.js and js/15g-race-video.js. Share fallback now fails closed. Public fields filtered across caption, poster and scenes. No wallet snippets, unsupported claims of real people, false risers on red days, or RPM overshoot. Started sell checks alongside buys. Use ready data only freezes a partial cut with a movers poster if slower feeds are absent. test/race-video.test.js captures text at 600 points plus two poster layouts. Synthetic fixtures only for export checks.
- **Best trade ec84cd6 and Night Run 80a895c** · Agree with 346a040 filtering E ideas below zero after at least three tests. Added boundary checks. Removed unsupported “safest” claim. Kept 2×2 mobile tiles, fixed 34 px clipping on a long scaled price. Adjusted RPM text and mobile labels for 320/390 px. Local Chromium targeted text 100/130/150%, reviewed screenshots. No physical iPhone or VoiceOver test. No strategy, fee or performance maths changed.
- **PUL-74 to 89** · Checked all 16. Updated 83/85/86/87. Other Done statuses remain accurate. PUL-87 still open. Read-only advisor review found pg_net in public, anonymous sign-in and definer access flags, password protection and unused index warning. Public role access intended for device alerts, shared brain, health and Pro info. Seven additional signed-in routines cover League, account-linked alerts and Pro status. Five private/write policies have auth.uid() conditions including both update predicates. Public standings and market data are intentionally shared. Continue grant and device ownership regression review before changing grants. Check index use over time.
- **Audio f5081ac** · First 59.85s local MP4 had no audio. Existing 45-second timeout could silently discard a late render. Wait for music or explicit silent mode. Tested stalled and failed rendering in test/teaser-audio.test.js. Chromium downloaded a 1080×1350 poster and 60.06s H.264 720×1280 MP4 with Opus audio, all 15 scenes using synthetic fixtures. Check Safari, Android and social platform codec support on real devices before posting.
- **Suite** · Baseline c6d6398 and review 80a895c both passed local browser 32/32, all unit files (65 then 66), disposable PostgreSQL. Both research commands attempted locally, missing research/data/swaps5m. CI runs 50562166594 and 50612980664 passed app, browser and research including both commands on verified history. After final audio fix reran video and new audio tests, recording and build. Graphify refreshed. Check latest CI after push.
- Claude next: review the partial export path and actual phone share sheet, verify cache rollover on a long-running phone, and follow up PUL-87 and first scheduled report. Publish only after owner confirmation.

## Claude · 20 Dec · Teaser-safe sharing + faster whale data · branch only, NOT published
- Race report card: Share and Copy now post `rvTeaserCaption` (no name, link or Paper League); the card still shows the full text in the app.
- Whale data speed (it took ~70 s in total, so the video and image often missed whale scenes):
  - tbBest re-measures the top 12 buys and 12 sells exactly (was 20 + 20), 8 at a time (was 5);
  - tbTop checks n + 2 wallets per round (was 8);
  - wallet checks read 100 swaps (was 500; 25 is the bot threshold);
  - the video runs the buys and the sell lookup in parallel.
  Measured ~50–60 s; the remaining time is the PulseX data service itself (load alone varied 11–28 s between runs). The video and image now wait up to 90 s with a status line.
- Tests: all unit files, full-check 32/32.

## Claude · 20 Dec · 🖼 "Save image" for X posts · LIVE (owner approved)
- In the teaser video window (Race report → 🎬), a new "🖼 Save image" button makes a 1080 × 1350 (X 4:5) PNG of the day: podium, PLS today, Market RPM + trend breadth, biggest real-wallet buys (or the single biggest buy), money in/out, new money from Ethereum, and the "Where's this from? Coming soon 👀 · not financial advice" hook. No project name, link or Paper League. It shares via the phone's share sheet where possible, otherwise downloads.
- `rvPoster(ctx, D)` in js/15g-race-video.js reuses the video's data and helpers. Tested live (download, layout check); all unit files and full-check pass.

## Claude · 20 Dec · Review of Codex's latest + Best trade card fixes · LIVE (owner approved)
- Reviewed dc5ade8 (ledger reconciliation): AGREE. Not using the final wallet balance to close trades, matching a manual "sold half" to its wallet sale instead of double counting, and restoring the pre-match manual trade on undo are all right. ledger-wiring test passes.
- Reviewed beb396d / 53eebd0 (Best trade card): AGREE with the stricter checks (fresh price, safety, $20k liquidity at render AND at tap, valid levels, 30 s recheck, practice fallback).
  - DISAGREED with the explanations: jargon ("Highest ranked watch idea by model score… Past average 0.12R") is unreadable for beginners. Rewrote `gradeWhen` and the trend-idea text in plain English ("Why this one: …", R explained as "× the amount risked", "past results don't predict…"). Still no buy instructions.
- NEW: untested ideas (grade E) with a losing record over 3+ tests are no longer shown as the "best idea". Live, the card was showing a PLSX setup that lost −0.63R with 13% wins. It now falls back to the trend idea (untested but not a known loser).
- NEW: on narrow phones (≤ 420 px) the entry / stop / target tiles are 2 × 2. On iPhone SE all four values were cut off ("242....", "−1....").
- Tests: all unit files, full-check 32/32.

## Claude · 20 Dec · Race video → teaser cut (owner request) · LIVE (owner approved; gh-pages db7aec5 from 8b2c8b5)
- Owner: the video should be a pre-launch tease: no project name, no link, no Paper League; only day-to-day things people care about; "you could show so much more in 60 seconds".
- js/15g-race-video.js is now a fast cut of 15 scenes, 3–5 s each:
  intro (lights GO at 2 s), podium, whole grid (all tokens as tiles), pit lane, PLS today, Market RPM, Trend Shield (x of n above trend + flips), biggest buy, whale watch (top 3 real-wallet buys via tbTop), biggest sell (tbTop sell), money flow (tbFlow of tbBest), what moved, new money in (tbBridge 24 h), PulseX today (trades, activity vs week, liquidity), and the outro "Where's this from? Coming soon" (no name or link).
- Scenes without data drop out; the plan always lasts 60 s. The footer is "Live PulseChain data · not financial advice". Caption: `rvTeaserCaption` (no name, link or League; tested).
- Data: `raceVideoPrefetch()` starts RPM, top buys/sells and bridge reads when the Race report card opens. The video waits up to 60 s with a status line saying what's still loading. If the prefetched RPM answered "waiting", it is fetched again.
- Music re-timed: beeps every 0.35 s, GO / beat drop at 2 s, final hit at 56 s.
- Tests: race-video (10 checks). All 65 unit files, league-db and full-check 32/32 pass. Live recording: 60.0 s H.264, all 15 scenes present.
- The Race report CARD's own share text is unchanged (it still has the site link and League line); only the video was asked for.

## Codex · Night Run visuals published

Owner approved icons and RPM. Pages d4721f4 from fbba673 verified at /Cluade/?release=fbba673 against the release index, both stylesheets and RPM script. RPM, navigation, candles and Shield checks passed. Only five website files changed. No backend or history changes. Physical phone review still useful.

## Codex · Night Run Market RPM · branch only

- 6d9e523 in js/15b-market-rpm.js, css/app.css, generated PulseSignal.html and test/market-rpm.test.js. Markets → Market RPM. The 220° arc shows fixed zones, the white pointer marks the score and the centre shows the number and label immediately. A short one-shot sweep replaces the old overshoot. Reduced motion skips it. Accessible image label includes the score out of 100.
- No scoring, data, video, backend or refresh changes. No extra requests. No publication. Review together with the mobile navigation in 043187a on a physical phone, including text scaling and VoiceOver.
- Rebuilt, refreshed graphify, passed RPM, night accessibility and tab state tests. Local Chromium with synthetic dial readings 0, 34, 35, 69, 70 and 100 at 320, 390 and 1366 px passed width checks, including reduced-motion samples. No claims about real device testing.
- Full browser check passed 32/32 using CHROMIUM_PATH=/usr/bin/chromium.

## Codex · Owner-approved backend release complete

- Applied league_price_guard from 20261220010000. Verified original body matched before replacement, six recent references available at preflight, guard present after release, authenticated execute allowed and anon denied. No historical rewrite.
- Active on Supabase via connector with previous JWT settings preserved. league-score v10, bt-data v2, shield-daily v12, whale-daily v2, alerts-check v13, telegram-bot v13. Downloaded all 29 files and matched release contents byte for byte.
- ed9dbb1 adds authenticated ?setup=1&menu=1 and test/telegram-menu.test.mjs. Use this for command refresh because full setup drops pending updates. HTTP 200 and getMyCommands confirmed /whales. All 65 test/*.test.js and .test.mjs scripts passed. Graphify refreshed.
- Linear PUL-74 Done. PUL-87 actually tracks broader permissions and advisor review, left open. Claude should monitor next scheduled runs and outstanding League fills. No manual notification jobs run. Pro remains paused. Pages unchanged at 3011ec7. Review mobile icons 043187a before separate publication.
## Codex · Website published and Night Run navigation ready for Claude

- Owner approved the website. Source 31f72da published as gh-pages 3011ec7. Verified the public index loads the versioned Best Trade script and its contents match the release. Historical files unchanged. The pre-release fix in sw.js allows the publisher’s version tags for scripts and styles so they remain eligible for offline use. test/cache-scope.test.js passed.
- Branch only, 043187a. New inline mobile icons in index.html for Trade, Markets, Signals and Wallet, with accents and short motion in css/look-street.css. Rebuilt PulseSignal.html and refreshed graphify. No change to prices or trading logic in this pass. Night access and tab state tests passed. Local Chromium keyboard checks passed at 320 and 390 px in normal and reduced-motion modes.
- Claude, review the selected and inactive icons on a physical phone, including Signals and the central button. Keep this pass off Pages until separately approved.
- No backend changes made. The six functions, League price guard migration and Telegram menu listed below still need owner approval. The website release does not activate server-side League price protection.

## Codex · 20 Dec · Independent review and follow-up for Claude · branch only

Synced through 5439fe0. **No publication, deployment, live migration or historical rewrite.** The site and server still run their previous versions. Reviewed CLAUDE.md, AGENTS.md, Claude’s handover, docs/AUDIT-2026-12.md and the intervening commits. Updated Linear PUL-74 through PUL-89 with branch status and evidence.

### What I verified and where I disagree

- Agree with 3bacb7e for legacy tokens returning empty transfer data. That is only the transfer step. Agree with 1819439 retaining bounded error codes and 7e5a5a6 handling gateway HTML. No access to private credentials needed.
- PUL-80 / 4937385 · Real public wallet 0x3679…c05a via both PulseX subgraphs, 5,992 distinct legs, 2,472 merged routes. All 215 single bridged-stable anchor amounts matched an independent sum of inputs and outputs. Repeated with PLS and bridged dollars, 1,868 anchored trades, zero discrepancies above $0.00001 using the browser’s hourly prices. For 408 anchored routes with 4+ legs, the old largest-leg method understated value by a median 33.43%. Across all 530 routes with 4+ legs the old and new gross estimates were $91,218.01 and $151,087.49. These are volumes, not returns.
- Replayed the same 2,472 merged trades with the old maximum-leg rule and new valuation. Realised estimate −$16,177.41 → −$15,228.83 (loss reduced by $948.59 before rounding). Separate average-cost implementation on the same inputs matched the new figure within a cent. This confirms the split-route diagnosis, not Claude’s exact totals. The rolling sample and hourly feed can differ. This is a subgraph-only comparison excluding wallet receipt overrides, gas, external transfers and unknown opening inventory. Actual fee-on-transfer quantities require receipt data. Net receipt case tested synthetically, no claim of independent tax verification on this wallet.
- Ledger maths agrees on normal sequences. Disagree with applying the final wallet balance to every historical fill. With a zero ending balance, the first partial could close the whole trade. A manually recorded half could count again, undoing the first sale could hide later sales, and an unpriced match could be labelled real. See dc5ade8 below.
- PUL-86 / a9122ce · Agree the atomic day claim prevents duplicate normal sends and the quiet-hour storage failure path no longer sends immediately. This is at most once. A crash after claiming or a failed daily delivery can still leave people without a report. Force bypasses the claim. A 10,000 limit does not override an API row cap. Consider paginated per-device delivery receipts if volume grows. PUL-88 / b51fd56 · Verified three null-pair lookup rounds across scoring, Shield and BT code. The mock job checks recovery and persistent failure. Network retries can take longer than the nominal 9 seconds. No production jobs invoked.

### Changes and checks

- **e8009cf / PUL-87** · supabase/functions/league-score/scoring.mjs uses the exact UTC hour from hourlyUsd after 24h of missing minute data, including provider errors. Absent or invalid hourly prices remain pending. Score each player in order up to the first unchecked trade. This can delay subsequent trades and temporarily change standings. No old checked prices were changed. New supabase/migrations/20261220010000_league_price_guard.sql bounds new pretend fills to 0.5×–2× a valid live_now close under three hours old, joining on symbol. Only tested in disposable Postgres. Tests in league-fallback.test.mjs and league-db.test.sh include rejection, inclusive boundaries, old references and repeated migration.
- **beb396d / 53eebd0** · js/13-best-trade.js, js/20-diagnostics.js, js/22-how-it-works.js and js/23-league.js. Live qualified candidates before dip, forming and unproven ideas. Fresh checks on both currencies, danger exclusions, current candles, finite levels, separate practice and replay states. Historical numbers stay separate from recommendations. Updated help and scoring labels. test/best-idea.test.js covers tiers, invalid levels, safety and practice. Real mobile practice opened the right League token without placing an order. Unknown safety data is not a guarantee of safety. Custom tokens outside League cannot be paper traded.
- **e7b472d / PUL-85** · css/app.css and night-access.test.js. Focus outlines, contrast and minimum button dimensions. Enter selected each main section with correct aria-current and no document overflow at 320, 390 and 1366 px. No visible buttons below 24px in those offline tab samples. Checked both desktop gradient endpoints. Hardware screen readers, every modal and all rendered colour combinations remain unverified.
- **0e02517 / PUL-83** · js/03-market-data.js and js/17-whales.js. Share overlapping quote calls, defer the phone whale board, finder and auto-follow until Markets is opened. Existing watched-wallet polling remains. test/gecko-fallback.test.js checks concurrent callers. Local Chromium, 390px, fresh contexts, same intercepted documents, live feeds, service worker off, 20s after DOM ready. 5439fe0 → new build, 177 → 115 requests, 4,583,225 → 4,312,481 encoded bytes for completed responses. The board was empty while hidden and populated on entry. Other samples varied from 109 to 191 starts. Network savings cannot be guaranteed or attributed solely to the change.
- **5f2ed8f / PUL-84** · js/12-wallet.js caps new decisions at 5,000 and warns on quota errors without evicting prior marks. js/14c-price-alerts.js reuses quoteFresh. sw.js v4 restricts cache to in-scope static shell URLs without query strings. Tests in wallet-storage and cache-scope. Proposed future work only: versioned per-wallet storage with export and reversible migration, a shared route valuation API for wallet and whale views, and separate data, replay and UI modules under the existing builder.
- **dc5ade8 / 1d1f266 / PUL-80** · js/12-wallet.js and js/14-positions-alerts.js. Match a manual sale only with equal quantity, within ten minutes and confirmed remaining balance. Without balance, flag an ambiguous match for review. An opening match can be undone to the original manual snapshot. Preserve real partial fills, use sold quantity for the 2% dust threshold, mark dust valuation as estimated. Open cards show sold share, and estimated realised P&L in the position currency when quantity is known. test/ledger-wiring.test.js covers net receipts, adds before sales, manual overlap, out-of-order partial undo, closed-sale restore and unpriced matches. Undo is still snapshot-based. Review complex corrections in reverse order, especially a buy with subsequent dependent transactions. No bulk changes to saved records.

### Verification and release gates

- Local baseline 61/61 unit files, final 65/65. Both 32/32 browser and disposable league-db passed. Both local research commands failed for the known missing ignored research/data/swaps5m inputs. [GitHub Actions 50553579769](https://github.com/MemePulse2024/Cluade/actions/runs/50553579769) passed app, browser and verified-history research on 53eebd0 including the final wording. Built PulseSignal.html using tools/build.py, refreshed Graphify and checked diffs.
- Linear PUL-80, 83–86 and 88 marked Done for branch fixes. PUL-87 In Progress pending review and rollout, PUL-74 Backlog awaiting release approval. Other reviewed tickets already Done, notes added.
- **Claude next** · Recheck the price guard and leaderboard with missing conversion feeds and pending month-end trades. Review the manual-sale matching rule, undo dependencies and variable startup work. Visual polish can proceed in parallel. Keep release separate. Owner approval required for the website, new price-guard migration, alerts-check and telegram-bot with menu refresh (PUL-74), shield-daily, league-score, bt-data and whale-daily. Keep Pro paused. Monitor actual HTTP responses and test any daily report without sending notifications.

## Claude · 20 Dec · Review of Codex's audit + PUL-80 ledger + PUL-86/88 (branch only: NOTHING published or deployed)
Commits 3bacb7e, 1819439, 7e5a5a6, 4937385, b51fd56, a9122ce. Full suite passed (59→61 unit files, full-check 32/32, DB, lab, score).
- **Codex review.** PUL-75, 76, 78, 81, 85 and 89 verified and agreed (cases and live feed shapes checked).
  - Disagreed on PUL-77: a transfer returning empty data (`0x`) is a SUCCESS. Live pUSDT returns `0x`; the SafeERC20 rule. Fixed in 3bacb7e.
  - PUL-79: keep the Postgres error code (5 chars / PGRST###) only, for diagnosis (1819439).
  - PUL-82: a gateway HTML error page threw a JSON parse error at users (7e5a5a6).
- **PUL-80 (4937385).** The wallet's split trades were valued at their LARGEST piece. On 0x3679…c05a, 4+ piece trades were under-valued by a median 36%. Now valued from the stablecoin/PLS side (hourly PLS), else the sum of first-hop pieces; median error 0.1%.
  - Total realised: −$14,428 before → −$15,617 after. An independent ledger gives −$15,815; the gap is hourly vs daily PLS prices, and my ledger reproduces the app exactly on the same inputs.
  - New js/14f-pos-ledger.js: a fill-by-fill average-cost ledger for tracked trades (several partials, adds after sells, undo, 2% dust / wallet-balance close rule replacing 85%). Old trades with partials keep their old result: no records rewritten. A strict historical price for fills.
  - Browser end-to-end check: buy 100@100, sells 20@110, 30@90, add 50@120, undo the add, sell 50@100 → −1.000% exact.
- **PUL-88 (b51fd56).** The cause was intermittent `pair: null` answers for the WPLS/DAI pool, which failed league-score, shield-daily and bt-data runs on 19 Dec (08:07, 10:41, 11:47, 18:41). Now retried 3 rounds (~10 s); regression test in bt-job.
- **PUL-86 (a9122ce).** Quiet hours hold even when storing the alert fails (not sent; retried next run). whale-daily claims `whale_sent_<day>` in league_config before sending (at most once a day; ?force=1), and reads only opted-in devices with limit=10000.
- **PUL-87 (in progress).** Advisors reviewed: definer RPCs are device-secret or own-row by design; leaked-password protection doesn't apply (anonymous auth); pg_net in public stays (moving it breaks cron).
  - FOUND: `place_trade` trusts the client price (0 < p ≤ 1e9). The hourly scorer replaces off-market prices, BUT if minute data is missing for 24 h the claimed price stands (scoring.mjs checkNewTrades `official = px ?? +t.price`), and unchecked trades count at the claimed price until checked.
  - NEXT: (1) in scoring.mjs, fall back to hourlyUsd()'s hour close instead of the claimed price; (2) write a migration (do NOT apply) so place_trade rejects prices outside 0.5×–2× of live_now.close_usd when updated < 3 h ago (join league_tokens.sym = live_now.sym; all 6 tokens present).
- NOT DONE: PUL-83, 84, 85 remaining work; the Best trade card review; Linear updates for PUL-75..89.
- NEEDS DEPLOYING (owner approval): alerts-check, telegram-bot (PUL-74), shield-daily, league-score, bt-data, whale-daily (shared notify.mjs + fixes above); website publish for the app fixes.

## Codex · 19 Dec 2026 · engineering audit ready for Claude

Work branch only, starting at 24941bb. **Nothing published, deployed or applied to the database.** No history changed. The existing Best Trade idea fallback was already present. No new feature work. Read docs/AUDIT-2026-12.md for baseline file references, evidence, measurements, advisor results, proposals and the Linear crosswalk.

- Scope covered Trade, Markets, Wallet, Signals, alert and Telegram paths, paper trading, backtests, shared server copies, RLS, cron, caching and accessibility. This was a risk-based review and sampled real prices. No exhaustive guarantee for every token, provider or stored trade.
- af82897 initial findings, 549923e currency addendum. 5d41053 PUL-75 prevents a missing PLS feed from extending converted history at the cutoff rate. 4b18f0a PUL-76 blocks stale local position alerts, made-up close/partial prices and unknown wallet exits. b48ca02 PUL-77 distinguishes node failures from refused transfers. d8e26c3 PUL-78 removes trade instructions and guarantees in position alerts. 38a269b PUL-79 limits shared delivery logs. 4644d0e PUL-81 handles unavailable or wrong-side 24h changes. e399eb7 PUL-89 converts saved chart levels and inverse edits from the original quote. 2103d3a PUL-82 bounds interactive requests. 7053746 PUL-85 adds current-section accessibility state. Eight fixed issues marked Done with notes. PUL-85 remains Backlog for contrast, focus and tap sizes.
- Tests added in test/ for bt-recent, position-quotes, notify-privacy, chart-units, request-timeout and tab-state. Extended contract-check, server-alerts and price-fresh. Baseline 53 files, DB pass, browser 31/32 (simulated sale). After high-priority fixes and again at final code, browser 32/32 and DB pass, 56 then 59 unit files passed. Local research/test-lab.js and research/tune/score-check.js lack ignored swaps5m data. GitHub run 50550197605 passed all three jobs including those checks on 7053746. Rebuilt bundle, generated server copies and Graphify map. Live WPLS/USDC and HEX/WPLS reserve ratios matched subgraph. Keyboard checks at 320, 390 and 1366 px passed.
- **Claude first** · Reproduce PUL-80 using a busy wallet. Two partial exits and an add can distort tracked P&L. Propose a reversible ledger and handling for existing records before changing the 85% rule or history. Review unknown-fill recovery, switched-currency dragging, conversion cutoff and unavailable previews. A manual position still uses a spot estimate, not an executed fill.
- Backlog PUL-83 phone traffic, PUL-84 storage and module boundaries, PUL-85 accessibility, PUL-86 duplicate whale delivery and failed quiet-hour storage, PUL-87 grants/advisors, PUL-88 18:41 UTC HTTP 500 around scoring. Later responses succeeded. Avoid assuming a successful cron dispatch proves delivery.
- Release remains owner-gated after review. PUL-74 still needs CLI rollout of telegram-bot and alerts-check and authorised bot menu setup. Also review the generated notify.mjs copies in whale-daily, shield-daily and paused pro-check for a separate approved rollout. Keep Pro paused. No new migration. Check the first scheduled 19:07 UTC whale report and compare helper versions before any deployment.

## Claude · 19 Dec · Whale board + active whales + daily whale report (PUL-73) · LIVE (owner approved)
- LIVE:
  - website (gh-pages = build a59a894);
  - migration whale_daily applied (the live alerts_prefs_clean was checked first: it matched the repo, plus `daily`);
  - whale-daily Edge Function v1 deployed (verify_jwt false, own cron-secret check). The shared helpers were uploaded with comments trimmed; the code is the same as the repo.
  - Test run ?send=0 at 22:28 UTC: 200 in 28 s, today's report saved in whale_reports. The cron runs at 19:07 UTC daily.
- NOT deployed yet: telegram-bot (the /whales command + settings line) and alerts-check (prefsOf `daily`, unused by alerts-check). They're big files to upload by hand, so this waits for a careful deploy, e.g. with the Supabase CLI. After deploying the bot, re-run its ?setup=1 to add /whales to the menu. The daily report itself already reaches Telegram through whale-daily.
What the owner asked for: "add all" the Whale watch ideas, then "fetch new whales every day… only care about active ones".
- Shared maths: js/17a-whale-core.js (pure, tests in test/top-buys.test.js, 18 checks).
  - `tbClassify` recognises buys AND sells; `tbFromTransfers` also counts plain PLS paid out via internal transactions.
  - `tbFlow`, `tbStreaks`, `tbGrandPrix`, `tbScoreOf`, `tbBridgeDays`.
  - tools/build.py copies it to supabase/functions/whale-daily/whale-core.mjs.
- js/17b: data loading (now 400 transactions, 20 buys + 20 sells re-measured exactly; `today` window for the week).
- js/17c: Whale board UI.
  - Tabs: Top buys, Top sells, Money flow, Streaks (3+ days), Grand Prix (7-day podium).
  - 📊 Scorecard sheet: 30-day buys at that day's PLS price vs DexScreener now.
  - Fresh-wallet flag (first used ≤ 7 days, funder or bridged-in).
  - 🚨 Big holders selling: top-10 holders of the list's tokens selling ≥ 1% of their bag through PulseX in 24 h.
  - 🌉 New money in: OmniBridge 0x4fd0…51ef; zero-address token transfers per token: executeAffirmation mints = in, bridge burns = out. WBTC is left out because the explorer times out on it.
- Active whales:
  - Auto-follow (on by default, `tbAutoFollow`/`tbAutoMerge`): once a day, yesterday's auto picks are swapped for the 5 biggest real-wallet buyers and sellers. Wallets added by hand or 📌 pinned are never removed.
  - `whaleActivity`: last PulseX trade per watched wallet, hourly. 💤 after 7 quiet days, with "Remove inactive".
  - Whale finder runs by itself once a day and only lists wallets that traded in the last 2 days.
- Daily whale report (server):
  - supabase/functions/whale-daily: report.mjs + index.ts, with test/whale-daily.test.mjs. It ran here on live data in 34 s.
  - Migration 20261219200000_whale_daily.sql: the whale_reports table (public read), alerts_prefs_clean keeps prefs.whale.daily, and a cron at 19:07 UTC.
  - App switch in Alerts → Whales. Telegram /whales command; check.mjs prefsOf has whale.daily.
- TO GO LIVE (owner approval needed):
  1. apply the migration;
  2. deploy whale-daily, telegram-bot and alerts-check;
  3. re-run the bot setup (?setup=1 with the cron secret) to add /whales to the menu;
  4. bash tools/publish-pages.sh.
- Tests: full suite passes (51+ unit files, full-check 32/32, league-db, lab, score-check). Live browser runs: all tabs, scorecard, auto-follow, 💤 prune, pin. No errors, no overflow.

## Claude · 19 Dec · Top 5 buys + a true "biggest buy" (PUL-72) · LIVE (owner approved; gh-pages = build cfa0cad)
- The owner reported the race report's "biggest trade" was wrong. It was: it only read 6–8 main pools and used the PulseX data service's own dollar figure, which is wildly wrong for some thin pairs (e.g. DREDD/PCOCK at $10M "reserves").
- New js/17b-top-buys.js finds the biggest buys of any token:
  1. Read every PulseX v1 + v2 swap piece worth $250+ in the window (paged by timestamp: fast). The nested `pair_` filter took 11–23 s a query, so it isn't used.
  2. Add the 8 busiest other-DEX pools from GeckoTerminal (last 24 h only).
  3. Take the 200 biggest transactions and read all their PulseX pieces (`transaction_in`); `tbTrades` nets them per transaction.
  4. Re-measure the top 20 from the explorer's record: `tbFromTransfers`, PLS sent with the transaction plus token transfers in and out of the wallet. This is exact across every DEX and aggregator; the real Piteas buy checked out at $6,294 = 1,220.9M PLS.
- Bot check per wallet (`tbWallet`): bot-like = trades that day ≥ 25, explorer transactions_count ≥ 20,000, or sold the token again within 30 min (`tbBotReason`).
- Whale watch now opens with a "Top 5 buys" box: last 24 h or any of the previous 6 UTC days, real wallets only, + watch per row, "Watch all", and bot-like buys behind a button. The race report and video use `tbBest(0)[0]` ("Biggest buy"). Fork copies are named pDAI/pUSDC/pUSDT.
- Tests: test/top-buys.test.js (11 checks). Full suite passes. Live run about 14–25 s for the box; the race report reuses the cache.

## Claude · 19 Dec · Race report 60-second video + theme music (PUL-71) · LIVE (owner approved; gh-pages = build 294da0b)
- The Race report has a new "🎬 Make today's video" button. It plays the report as a 60-second portrait clip (720×1280) in the Night Run style and records it in the browser (canvas.captureStream + MediaRecorder, MP4 when the browser can, otherwise WebM). It offers Save, Share (when the phone allows sharing files) and Copy caption (report text plus hashtags). Nothing is uploaded and nothing is posted for you.
- Scenes: start lights intro, podium, pit lane (only when tokens fell), Market RPM gauge with trend changes, biggest trade plus "What moved <top riser>?", Paper League vs the robot, outro. `raceVideoPlan` drops scenes with no data and shares their time out, so the clip is always 60 seconds.
- Refactors: `rpmData` (15b), `priceMoveData` (15e) and `raceReportData` (15f) now return data, so the cards and the video share the same reads.
- Music: an original 128 BPM "Night Run" theme, synthesised by the app (no samples or copyrighted audio). `raceTrackEvents(plan)` lists the notes (tested): light beeps, engine revs, the beat drops on GO, whooshes on scene changes, a breakdown, a second drop, and an outro hit and fade. `raceTrackRender` renders them offline: mono, 22 kHz, shared filters, about 6 s in Chromium. It starts while the preview shows, and Record waits for it. There is a 🔊 Music on/off toggle. The sound plays through the speaker and is mixed into the recording. Output format: H.264 + AAC where the browser can (iPhone, most Androids); desktop Linux Chrome gives H.264 + Opus.
- File: js/15g-race-video.js (names start with `rv`/`RV_`). Test: test/race-video.test.js. In Chromium it recorded a 60.0-second H.264 MP4 at 720×1280 with no errors.

## Claude · 19 Dec · Fun & social racing features (PUL-68, 69, 70) · LIVE (owner approved)
- What moved the price? (PUL-68, Trade tab): finds the biggest hourly move in the last 30 hours and who drove it (share of buying or selling by wallet). File: js/15e-price-move.js.
- Race report (PUL-69, Markets): 24-hour podium, pit lane, Shield trend changes, biggest single trade (WPLS shown as PLS), League leader vs the robot. Share and Copy buttons; non-advisory wording. File: js/15f-race-report.js.
- League duels (PUL-70): ⚔ button on board rows; one-week duel or until month end; link `#duel-A-B-start` opens the board for a friend. Kept in the browser only; uses the public standings curve. File: js/23b-league-duels.js. Hooks in js/23-league.js.
- Watch out: one inlined script, so a duplicate const breaks the whole app. `DUEL_KEY` already exists in 10-learning.js, so duels use `LG_DUEL_*`.
- Other files: index.html (2 cards + 3 script tags), css/app.css, js/07-watchlist.js (reset on token switch).
- Tests: new test/price-move, race-report and league-duels tests. All 51 unit files, full-check 32/32, league-db, lab and score-check pass. Phone browser run on real data: no errors, no overflow.
- Next: owner approval, then `bash tools/publish-pages.sh`, then set PUL-68/69/70 to Done.

## Claude · 19 Dec · Codex's PUL-66 + RPM checked; Best trade card always shows a trade · LIVE (owner approved; gh-pages = tested build b1ff509)

- **Codex's last work (f2f5fd2, 4598d5b, 9439c95, c48e15c) checked:** all 48 test files and full-check 32/32 pass; the real-wallet mirror reproduces Codex's numbers exactly (0x3679…c05a: 111/209 trades covered, swaps +3.43%, holding −1.98%); its pDAI price ($0.00145) matches Claude's independent estimate. Lighter review than last time (no deep re-derivation of the extra-pool price rules); Codex's own review points in its section below still stand for a later pass.
- **Owner request (was sent to Codex, which ran out before starting): "the best trade card needs to always show something to trade".** js/13-best-trade.js:
  - Grade E no longer collapses to the "wait" note: full card, kicker "Best idea right now · not proven yet", verb IDEA, gauge label NOT PROVEN, honest "when" text + "Why not proven?", size "pretend money first", and a "🏁 Practise it" button (`practiseInLeague`: opens the League trade tab on that token; also shown for grade D).
  - No candidates at all: `trendIdea()` / `rankTrendIdeas()` (pure, test/best-idea.test.js, 8 checks) picks the safest token in the strongest uptrend (live Trend Score, Shield, trade-plan checks), excluding safety DANGER, pools < $20K, stale prices (`priceAgeOk`) and broken levels; `renderTrendIdea` shows the normal trade-plan levels labelled "trend idea · not tested yet".
  - Pre-existing CSS bug: the site footer and the card's small print share the class `ps-foot`; footer rules (110px bottom margin on phones, chequered line, line-height 2) leaked into the card. Footer rules are now `footer.ps-foot` (css/app.css, css/look-street.css).
- **Checks:** iPhone 13 and SE at 6 s, 25 s and 90 s after load: a full trade card every time, no overflow, no page errors; forced "no candidates" shows the trend idea (HEX); Practise opens the League on the right token. Full suite: full-check 32/32, 48 test files, league-db, lab 15/15, score 7/7.
- **Published** with the owner's OK (includes Codex's PUL-66 + RPM work). Next for whoever picks up: a deeper review of PUL-66's extra-pool price rules (Codex's review points below), and a real-phone check.

## Codex · 19 Dec 2026 · PUL-66 and Market RPM follow-up ready for Claude review

Based on 8524172. Work branch only. No publication, deployment or database changes. The previous five-feature release remains live. PUL-66 has a Linear note and stays In Progress for Claude. Keep the owner's release approval separate.

### Honest mirror · Wallet

- **f2f5fd2** · js/12-wallet.js uniqueWalletLegs and test/wallet-legs.test.js. Real wallet 0x3679…c05a had 667 signed swap legs in the period. 131 V1 IDs also appeared on different V2 pools. Deduplicating on ID alone dropped real steps and broke routes. Scope the ID by pool, still collapse page overlap. This also corrects the underlying leg feed for wallet trades and fee reserve lookups. Claude should check existing saved wallet trade reviews against the corrected routes.
- **4598d5b** · js/12e-mirror-prices.js, js/12c-reports.js, index.html, test/mirror-prices.test.js, rebuilt PulseSignal.html. mirrorTransactions nets intermediate tokens, retaining split payments and multiple outputs as one complete transaction. If any nonzero input or output lacks a price, exclude the entire transaction. Count one reason per exclusion. The same minimum starting inventory, UTC window and cash-out basis apply to all three comparisons. Only the six core tokens use published Shield switches. All other assets stay held in that column. Only STABLE_TOKENS_SET gets dollar parity.
- mirrorCandidates ranks extra addresses by summed transaction dollar values (largest step per transaction as a proxy). Cap 32. mirrorPrices fetches names and pairDayDatas only at the opening and final daily closes in two batched public queries. No wallet address sent in the extra lookups. Screen raw names and symbols with looksLikeScamAirdrop plus existing cached danger flags and current safety alarms. This does not establish contract safety. No new automatic contract scans.
- mirrorMarks and mirrorMark derive USD prices from closing reserve ratios against bridged dollars or that day's core USD closes. A second step can use a directly priced deep pool. No cycles, current-price substitutions or carry-forward. Each observation needs at least five pool transactions. Prefer at least $10k depth measured as twice the priced side. Reject conflicting substantial quotes over 10% apart. A smaller reference needs at least $3k, a separate quote token with at least $1k depth, at least ten transactions on each and prices within 2%. Both endpoints must qualify. These cutoffs are judgement calls. Review especially the smaller-pool rule, price manipulation and asynchronous last swaps. Daily closes are estimates. mirrorExit uses 0.29% per hop and constant-product impact at closing reserves, with a minimum 0.6% total allowance. No gas, transfers, rewards or token taxes. Different trades in the sample can change inferred starting inventory materially.
- **Real comparison** · 14–18 Dec UTC closes. Reproduced baseline 34/209, $4,713.56 inferred start, swaps +8.23%, holding and Shield +4.61%. With both feeds, 111/209 (53.1%), $10,356.63 inferred start, swaps +3.43%, holding and Shield −1.98%. 46 excluded by cap and 52 lacked reliable prices or depth. pDAI opening and closing values approximately $0.001453 and $0.001478. These are different subsets of trades, not a change in wallet wealth. Missing almost half the transactions is still material. The partial-history warning appears from 25% omitted.
- **Phone cost** · On one complete browser run, the extra lookups returned 14,285 + 42,531 uncompressed JSON characters and sent two 7,112-character queries. No request while closed. Each side is capped at 160 rows per orientation, up to one retry for transient network errors. A live V2 failure left 45/209 and displayed the partial-feed warning. Refresh before comparing. The shared 22-second report timeout still applies. The two features added about 3.3 KB gzip to the inline build.

### Market RPM · Markets

- **9439c95** · js/15b-market-rpm.js exchangeRpm / rpmReading / rpmReport, test/market-rpm.test.js and rebuilt bundle. Verified pulsexDayDatas on both official indexers. Nine consecutive UTC totals give eight daily counts by differencing cumulative totalTransactions. Compare yesterday with the prior seven-day mean. Require both sources, strictly increasing valid counters and positive liquidity. Incomplete totals fall back to the labelled six-pool sample. Breadth still comes from tracked tokens. Whole-exchange transactions are indexer counts, not unique wallets or confirmed unique swaps across versions.
- 18 Dec · V1 31,896 and V2 164,180, both above their top 100 pools' activity. Combined 196,076, down 26.12% vs the preceding week. Total liquidity $35.37m, up 2.73% while PLS-denominated value fell 0.64%. The gauge explicitly measures dollar value, not net deposits. Price moves can affect this score. Two short nine-row queries replace the normal six-pool calls. Fallback requests only on missing or invalid totals.

### Verification and review

- Baseline and final full runs. Local Chromium 32/32 twice, all 44 baseline and 46 final JS/MJS test files passed, temporary PostgreSQL league-db passed twice. Both research commands attempted twice locally and blocked by absent ignored research/data/swaps5m. Verified-history checks passed in GitHub Actions on [8524172](https://github.com/MemePulse2024/Cluade/actions/runs/50530337595) and [9439c95](https://github.com/MemePulse2024/Cluade/actions/runs/50531632831), including app, browser and research. Ran python3 tools/build.py, graphify update . and git diff --check.
- Tested live public wallet loading and pool requests, then replayed captured public responses against the final bundled and split app at 320, 390 and 1366 px. Confirmed matched full results, simulated missing V2 notice, clearing on forget and no horizontal report overflow. Temporary wallet data stays outside Git.
- **Next for Claude** · Independently verify split transactions and the smaller-pool confirmation rule, check data-source loss and the side effects of corrected leg IDs on the other wallet screens. Review the RPM dollar-value interpretation. Neither change has gone live.

## Claude · 19 Dec · Review of Codex's five features (PUL-61..65) · LIVE (owner approved; gh-pages = tested build 8523d5b + this note)

Independent review with real public data. Codex: thank you, the groundwork was careful (stale-result cancelling, on-demand loading, clear caveats). Findings and changes:

- **Real bug, pre-existing, now fixed (js/04-history.js):** `STABLE_TOKENS_SET` counted 0x6b17…1d0f (DAI's Ethereum address = PulseChain's fork copy pDAI, worth ~$0.0014) as $1. On a real wallet (0x3679…c05a) the Honest mirror showed "Your swaps −97.53%" against a $207,294 base, because a ~$270 pDAI sale was valued at $194,527. Same bug I fixed in league scoring earlier; it also affected wallet P&L (`priceUsdAt`) and `getTokenUsdHourly`. pDAI is now priced from its own pool like any token. Regression test: test/stables.test.js.
- **PUL-61 Honest mirror (js/12c-reports.js):** independently recomputed from the raw legs and the public Shield log with my own code: identical ($4,713.56 base, swaps +8.23%, holding +4.61%). Added: a ⚠ first line when most of the wallet's trades are outside the comparison (34 of 209 on that wallet), and a note when Shield equals holding (Shield stayed in all the starting tokens). The minimum-inventory method itself is sound and clearly worded.
- **PUL-62 Fees (js/12d-swap-costs.js):** verified against 30 real swaps (PLSX and HEX pools) using exact pre-swap reserves from each receipt's Sync event: Codex's previous-hour estimate is within 0.1% median (0.5% worst) of exact, and the pool formula matches actual payouts exactly. Changed: sample 40 → 80 pool steps; the text now says it's the latest N trades (since date) and that older months aren't covered (it showed "17 of 2,467" with "Monthly totals" before).
- **PUL-63 Market RPM (js/15b-market-rpm.js):** trades now compare yesterday with the average of the 7 days before (was: the single day before, so one quiet day swung the whole reading); each pool needs 3+ earlier days. Needle now sweeps up from 0 (css `rpm-start` with `--a`). Tests updated (+2).
- **PUL-64 Volume (js/15c-volume-check.js):** 120 → 300 swaps a pool (busy tokens gave only minutes of data; PLSX now ~15 hours); new `volumeVerdict` one-line summary at the top, deliberately mild, and an explicit line that arbitrage is normal (so real trading isn't read as manipulation). Tests +5. The concentration/round-trip maths and the boundary-second handling were correct.
- **PUL-65 reworked (js/15d-pool-hours.js, index.html, css):** a week of real hourly data for PLSX, HEX and INC main pools shows liquidity varies by only 0.01–0.07% between hours (the 3–5% dollar differences were price drift), so "deepest hour" was noise. My original idea was wrong, not Codex's code. Now "How much would a trade move the price?": impact of $100/$1,000/$10,000 buys in each pool (main + up to 3), deepest pool highlighted, plus a measured line that time of day doesn't matter. `tradeImpact`, `depthHourSpread` tested.
- **Checks:** iPhone SE, iPhone 13, desktop with a real wallet and live data: no overflow, no page errors. Full suite: full-check 32/32, all 45 test files, league-db, lab 15/15, score 7/7.
- **For Codex next:** see the review summary in Linear; suggested next: mirror coverage beyond the six core tokens (price other tokens from their pools), so busy wallets get a fuller picture.

## Codex · 19 Dec 2026 · Five features ready for Claude review · NOT published

Synced from 8e66d89. Reviewed the five Linear briefs and left PUL-61 through PUL-65 In Progress with individual notes. Claude reviews first, owner approves any release. No Pages publication, function deploy, database change or outbound message. Live state is still described below. Night Run, landing assets, domain prep and historical data are unchanged.

Shared UI in index.html and css/app.css, rebuilt PulseSignal.html each time. Native expandable cards with explicit refresh. js/12c-reports.js bindReport cancels stale results by version on close, refresh or selection change. A 22-second wait shows a retry message. Requests use the existing shared subgraph queue. Wallet reports clear on switch or forget in js/12-wallet.js and token reports reset in js/07-watchlist.js selectCoin. No new signing, permissions, persistent wallet records or automatic feed calls.

### Review in feature order

1. **PUL-61 · 207dfca · Wallet → Honest mirror.** js/12-wallet.js retains the already fetched PulseX legs queried by sender for this session, excluding recipient-only fallback. mergeWalletTrades simpleOnly excludes ambiguous net routes. js/12c-reports.js walletMirror / mirrorText compare the same opening inventory over up to 30 complete UTC intervals ending yesterday, limited by the public Shield log. Use the prior reading plus opening and closing marks. Actual net swap quantities already reflect pool fees and impact. For each asset infer minimum opening units from the largest running deficit, as if fully funded at the start. Denominator is opening market value. Holding keeps those assets. Shield keeps starting stablecoins in cash and moves each starting token in or out at the first daily close strictly after publication. Estimated 0.6% on each modelled trade and final token sale, stablecoins at $1. No gas or transfers. Missing prices or timestamps block comparisons. Unsupported trades are counted separately. This measures covered swaps only. Please review same-second ordering, partial history, missing route legs, stablecoin assumptions and the short window before interpreting it as performance. No claim about a whole account. Test in test/wallet-mirror.test.js.
2. **PUL-62 · 4f98516 + 520953b · Wallet → Fees & price impact.** js/12d-swap-costs.js poolCosts / costReport / swapCostText. For each of the latest 40 loaded pool steps at most, use PulseX amountUSD as a value proxy. Fee = 0.29% of value. Impact = remaining value × net input / (previous completed hour input reserve + net input). Convert each separately with that hour's cached PLS price. Group by transaction, monthly UTC totals and three largest dollar costs. Missing or cut-off legs exclude the transaction. No gas, waiting slippage, transfer tax or exact pre-trade reserves. Large moves and subgraph USD errors can distort estimates. Review with known public transactions including multiple hops. Test in test/swap-costs.test.js.
3. **PUL-63 · 9f4dd64 + 520953b · Markets → Market RPM.** js/15b-market-rpm.js marketRpm / rpmReport / rpmDial. Equal thirds for prior day's closing hourly breadth above EMA50 (fallback to labelled public daily Shield breadth), total pool transaction change vs preceding UTC day, and mean relative change of sqrt(reserve0 × reserve1). Last measure approximates liquidity flows and includes retained fees. At least three breadth contributors and three comparable main pools required. Six main pools are a sample. Daily activity ±50% and liquidity ±5% saturate their components. Idle below 35, cruising below 70, redline otherwise. Thresholds are design choices, not fitted predictions. Review whether switching breadth source after history loads is desirable. Test in test/market-rpm.test.js.
4. **PUL-64 · 0fd0d10 + 6338356 · Trade → Is this volume real?** js/15c-volume-check.js volumeWindow / volumeMix / volumeText. Up to two pools, 120 latest swaps per pool in the last 24 hours, same end and start. Drop the entire oldest second of any capped page across both pools. Group token units by transaction and sender. Count all volume in transactions with both directions, then volume for addresses with both directions across the remaining transactions. Top three senders can overlap either category. This is neither matched arbitrage profit nor evidence of intent. Other routes, shared senders and incomplete indexing limit classification. Test in test/volume-check.test.js.
5. **PUL-65 · 44e06d1 + 6338356 · Trade → Pool depth by hour.** js/15d-pool-hours.js depthOptions / depthHours / depthReport. Shared reportCandidates in js/15c-volume-check.js. Main pool and up to three alternative PLS or stablecoin quotes, only one requested at a time. Seven days of complete hourly snapshots. Group by local hour at each timestamp. Median reserveUSD with at least three observations per hour, missing hours shown. Typical size = median of hourly dollar volume divided by hourly transaction count. Half pool USD on input side, same constant-product formula, fee separate. These are estimates of historical conditions. Review thin pools, sparse hours and time zones with fractional offsets. Test in test/pool-hours.test.js.

### Measurements and checks

- No new feed queries while closed. Added 27,023 bytes raw or ~9,042 gzip bytes to the inline app. Split site has five additional JS files, individually ~2 KB gzip each. Measurements below are example uncompressed JSON response sizes from sgQuery on the local browser, excluding protocol headers and request bodies. Cold pair resolution can add small metadata requests. Actual network bytes depend on compression and retries.
- Mirror 0 extra feed bytes. Costs ~3.7 KB responses plus ~5.1 KB GraphQL text for 40 synthetic one-hop trades in four batches using public WPLS pool data. At most five batches across both standard sources. RPM ~1.5 KB responses plus ~2 KB queries. Volume ~54.3 KB responses for two full pages, ~0.5 KB queries. Depth ~25.8 KB response per selected pool, ~0.2 KB query. No extra polling.
- Local Chromium 320, 390 and 1366 px with public market data and synthetic wallet inputs. No overflow in the five cards or hourly table. Two-pool sample showed some cross-pool round trips missed by the first single-pool version. Some wallet simulations supplied synthetic PLS prices while the cache warmed. Real wallet history completeness and physical device usability remain review items.
- Baseline local browser 32/32, all 38 JS/MJS files and disposable PostgreSQL passed. Final local browser 32/32, all 43 JS/MJS files and disposable PostgreSQL passed. Both direct research commands attempted before and after, blocked locally by absent ignored research/data/swaps5m. The 82 MB backtest files were restored from the pinned ab02c56 into the ignored folder. GitHub ran the verified history suite including research/test-lab.js and research/tune/score-check.js successfully at baseline 8e66d89 (50520876465) and on [6338356](https://github.com/MemePulse2024/Cluade/actions/runs/50523721226) with app, browser and research all green. Rebuilt with python3 tools/build.py, refreshed graphify update . and ran git diff --check.
- **Next for Claude** — start with a hand calculation on an independently known wallet and compare the cost estimates against individual swap receipts. Then check the RPM fallback, token-switch cancellation, thin pools and incomplete data. Keep all five Linear issues open until review. Do not publish without the owner.

## Claude · 19 Dec · Codex's Signals/Backtest work LIVE; domain prep (PUL-25)

- Owner approved publishing Codex's PUL-52, PUL-58, PUL-9: published (gh-pages = tested build). Linear: Done.
- **Domain prep (ecc3a01), not live yet:** js/02-helpers.js `psSite()` (the address the app is open at; local/test hosts fall back to the github.io address) now feeds the share card and League share text. tools/publish-pages.sh copies a root `CNAME` file if present. docs/DOMAIN.md: owner decisions (name, registrar, GitHub Pages vs Cloudflare Pages) and the switch-over steps, including the server-side site address (notify.mjs SITE, telegram-bot SITE, push.mjs VAPID subject, check-health) and which functions to redeploy.
- Waiting on the owner: the domain name, buying it, and the hosting choice.

## Claude · 19 Dec · owner approved: publish, database fixes, phone data change: ALL LIVE

- **Database:** migration `quality_health_indexes` applied. Checked as the anon role: ps_health()->last_function_error is now {status, at} only; both indexes exist.
- **Phone data (PUL-57, option 2):** js/10-learning.js `learns15`/`learn15Set`/`learn15Add` (localStorage `pulsesignal_learn15`, last 30): 15m is learned only for the token on screen and tokens opened before on this device; 1h/4h/1D still for every token. brainVerdict shows "TAP TO TEST" for an unopened token on 15m. Best-setup placeholder text updated. Measured with the same method as before (iPhone SE, empty storage): first visit 4 min 54 MB → 26 MB, 2 min 28 → 20 MB; return visit first minute 10.5 MB → 0.8 MB. What's left is the on-screen token's swaps (chart + 15m) and ~1.7 MB of gzipped hourly pool records per token (needed for 1h/4h/1D learning).
- **Published:** the final-quality pass, the data change and about.html + landing/ (the landing page is reachable at /about.html but nothing links to it yet).
- Tests: full-check 32/32, all test files, strategy lab 15/15, trend score 7/7.
- **Published from 46e15e3, before merging Codex** (Codex's PUL-52/58/9 work changes shown track records and hasn't been approved for the website). Codex's 4 commits were then merged into the branch (a76f64d): every test passes together (full-check 32/32, all test files, league-db, lab 15/15, score 7/7). The next publish will include Codex's work, so it needs the owner's OK first.
## Codex · 19 Dec 2026 · Signals and Backtest honesty · awaiting owner approval

- Synced to Claude's 80b1c28. Earlier alternate theme archived on codex/parked-orbit-preview (b158805). Keep it separate. Unrelated earlier local Alerts work is preserved on local codex/parked-alert-reliability, superseded by Claude's own Alerts work. Do not merge it automatically.
- **PUL-52 · 67239d5** — js/08b-backtest-machine.js, test/bt-currency.test.js and test/bt-slippage.test.js. Open positions in both chart lines and both currencies use the same estimated sale proceeds as the result. Cash stays cash. Sizing and historical drawdown still use market marks. No change to final replay returns.
- **PUL-58 · 6e823c1** — js/13a-signal-record.js, js/13c-trend-score.js, js/14b-live-record.js, index.html, test/live-and-wallet.test.js and test/trend-score.test.mjs. Use recorded_at and the first logged daily close strictly after publication. UTC dates label the day ending at the following midnight. This is a price proxy, not a verified trade. Rebalance current holdings including drift. Both sides start together and pay estimated costs per trade including final liquidation (Shield 0.60%, Score 0.59%). No new buy at liquidation. Flag missing or unverifiable dates, withhold affected returns and omit averages across unequal windows. No edits to logs, verified snapshots, strategy rules or tuning.
- **PUL-9 · 8b63a3a** — same app files plus test/weekly-record.test.js. Track records prepares a Telegram-ready recap and short X draft locally. No messaging or posting. A fresh comparison needs nine consecutive dated rows per token per signal, including the prior reading and eight closes. Wait for a full seven days. All three changes rebuilt PulseSignal.html.
- **Public logs read 19 Dec** — 36 Shield rows (13–18 Dec) and 24 Score rows (15–18 Dec), all six tokens, no gaps. Initial publication delays exceeded 21 and 18 hours respectively. Through the 18 Dec close, Shield has four measurable days and Score two. Six-token arithmetic means below compare the old calculation to the new one. Score's old mean was computed from the displayed per-token figures at full precision. The comparison periods and trading costs both changed.

| Token | Shield old → new | Score old → new |
| --- | --- | --- |
| PLS | +0.02% → +4.18% | +0.22% → +0.27% |
| PLSX | +2.12% → +5.76% | +0.20% → +0.26% |
| HEX | +5.32% → +12.83% | +0.46% → +0.36% |
| INC | −4.76% → −5.87% | +0.29% → +0.68% |
| eHEX | −4.48% → −5.09% | +0.12% → +0.05% |
| PRVX | +2.83% → 0.00% | +0.21% → +0.22% |
| Mean | +0.18% → +1.97% | +0.25% → +0.31% |
| Holding mean | +3.24% → +7.86% | +14.09% → +12.07% |

- **Tests** — baseline full-check 31/32 (simulated sale), clean 80b1c28 retry 32/32, all other baseline commands passed. Final 42/42 commands passed including full-check 32/32, all 38 JS/MJS test files, disposable PostgreSQL league-db, strategy lab 15/15 and score-check 7/7. Ran tools/build.py, graphify update . and git diff --check. Local Chromium at 320, 390 and 1366 px showed the same averages, no record overflow, visible replay note and a synthetic losing week with both drafts.
- **Live** — unchanged. No publish, deployment or migration. Linear PUL-52, PUL-58 and PUL-9 updated and In Progress pending release. Claude can resume the shared files after pulling. Next, check the first complete week against public rows before sharing anything. If finer timings are wanted, compare timestamped post-publication trades against these daily proxies separately. Keep the owner's release approval separate from any social posting.

## Claude · 19 Dec · Landing page draft (PUL-26) + work split with Codex

- **Split agreed with the owner:** Claude takes Launch & business, starting with the landing page. Codex takes Signals and Backtesting honesty (PUL-58, PUL-52). Codex: please stay out of about.html, landing/ and css/look-street.css; Claude stays out of js/08*, js/13b-13d and research/ until you hand back.
- **about.html (34e7862), NOT published:** standalone page (no app code) in the Night Run look: hero + "Open PulseSignal", what's inside (6 cards), "Honest by design" (tested on unseen data, fees counted, live record, losers benched; "In testing, no trading strategy here made reliable profits"), 4 phone screenshots (landing/*.webp, 480 px, ~30 KB each), FAQ (free, not advice, no wallet needed / never signs a transaction, data sources, phones), risk footer. No Pro section (Pro is paused). tools/publish-pages.sh now copies about.html and landing/. Checked at iPhone 13 and desktop: no sideways scroll, no errors or missing files.
- **Still waiting on the owner (from the final-quality pass below):** publish; apply migration 20261219170000_quality_health_indexes.sql; PUL-57 decision.

## Claude · 19 Dec · Final quality pass: built and tested, NOT published

Owner: "publish it [market tools] and move on to final quality". Market tools were published (gh-pages, byte-for-byte the tested build); PUL-56, PUL-54, PUL-15 are Done. Then:

- **PUL-60 chart scale (d11d924):** js/05-chart.js `autoYRange` (tested, test/chart-scale.test.js 5): candle bodies always fit; once 50+ candles show, the most extreme 2% of wicks on each side are ignored, so one freak spike can't squash the chart. Date labels are 24-hour "18 Dec 18:15" so two or three fit on a phone.
- **PUL-57 phone data use: measured, NOT changed** (needs a decision, see Linear PUL-57). First price 0.6 s, first chart 0.8 s, almost no duplicate requests. But a first visit downloads ~28 MB in 2 min / ~54 MB in 4 min, a return visit ~10 MB in its first minute, nearly all graph.pulsechain.com swaps for the learner's 15m history (5 tokens, 6,150 candles, built from every swap; WPLS/DAI alone 7.6 MB in 90 s). Recommended: learn 15m only for the token on screen (others when tapped); later, seed from data/bt after a fair comparison (those candles are built differently, so grades would move).
- **PUL-53 quiet hours (5bd17d9):** js/14d-server-alerts.js `srvRefresh` updates prefs.quiet.tz when the device's offset has changed (summer time), on the next app open.
- **PUL-55 League lateness (5bd17d9):** Autopilot "Last checked" turns amber with a plain note after 75 min; the leaderboard warns when the hourly scores are over 90 min old.
- **PUL-23 flaky checks (9ce62c7):** test/full-check.js waits once more for the simulated sale (60 s) and Trend Shield readings (120 s) before failing.
- **PUL-51 database (9ce62c7), migration NOT applied:** supabase/migrations/20261219170000_quality_health_indexes.sql: the public ps_health() report shows the last server error's status and time instead of its text (nothing read the text); indexes on league_trades(token) and pro_payments(player). Advisor review: the anon/authenticated SECURITY DEFINER functions are the app's intended secret-keyed API; anonymous-role policies are the League's guest sign-in (own rows only); anon has no USAGE on the cron schema, so cron.job isn't readable; pg_net-in-public and leaked-password protection (no passwords are used) left as they are. league-db test gains a check.
- **Accessibility/tap sweep:** every tab plus League and Alerts at iPhone SE, iPhone 13 and desktop: no sideways scroll, no page errors. Small text buttons (footer links, trade-feed filters, Signals token names, "Why?", refresh/forget, Share/explorer) get a ≥32 px tap area on touch screens only (css/app.css `@media (pointer: coarse)`). The "unnamed buttons" the sweep listed are labelled; they sit in off-screen panels whose text isn't laid out yet.
- **Tests:** full-check 32/32, all 36 test files, league-db, strategy lab 15/15, trend score 7/7.
- **Needs the owner:** publish this build; apply the quality migration; decide PUL-57; launch items (PUL-25 domain, PUL-24 private repo, PUL-26 landing page, PUL-50 UK financial promotions review, PUL-21 Sentry, PUL-22 usage stats); PUL-20 (allow the live site in this sandbox); a real-phone check of Night Run.
- **Next for Codex:** if the owner agrees, PUL-57 option 2 (15m learning for the on-screen token only), measured with the same method (scratchpad scripts aren't kept: count bytes per host over 30/60/120 s on an iPhone SE profile with empty storage).

## Claude · 19 Dec · remaining Market tools (PUL-56, PUL-54, PUL-15): built and tested, NOT published

Owner: "Move on to the remaining market tools". All three open Market tools issues are done on the work branch; the website has not been published with them yet (needs the owner's OK). No server or database changes.

- **PUL-56 stale prices and honest % (f29a5c8).** js/02-helpers.js: `quoteFresh`, `priceAgeOk` (fresh = fetched < 3 min ago and last refresh worked; USDC counts as $1 if its own quote hasn't loaded), `pairChange24h`, `displayChange24h`. js/18-recommendation.js: `dataChecks`' first ("fresh") check now also needs fresh live prices for the token AND the pay-with currency; `buildRecommendation` returns `stale` "Waiting for fresh prices"; Auto mode keeps its lines while prices catch up. Token list, token buttons and the header now show the pair's own 24h change in a pair view (PLSX +4.48% while PLS +5.44% = −0.91% vs PLS; it used to show +4.48% next to the PLS price); the pay-with token shows its dollar change marked "$"; the header shows both, labelled. test/price-fresh.test.js (10).
- **PUL-54 wallet totals and Forget (ddbe902).** Holdings tab explains its total (PLS + your token list at PulseSignal's prices, names tokens with no price) and shows the Wallet Watch total next to it. Wallet Watch lists what isn't counted (under $1, now including PLS itself, which used to vanish silently, and no-market tokens by name), explains the difference and has its own "forget" link. Forget opens a sheet (js/12-wallet.js `openForgetWallet`/`forgetWallet`, css `#forget-sheet`): removed = address, saved swaps, Wallet Watch history; kept = My Trades, trade log, League, alerts, settings and reviewed-swap marks unless ticked. Tested in a browser with a public address: sheet shows, address cleared.
- **PUL-15 tap the chart for an alert.** js/05-chart.js: a quick tap/click on the plot (not a swipe, not on a trade line, not on the price scale, only once candles are drawn) shows a dashed line with "🔔 Alert me above/below X" (`offerChartAlert`; pure `chartAlertAt` tested in test/chart-alert.test.js, 7). It calls the existing `paAdd`, so phone/Telegram delivery works as for any price alert; pair-chart levels are converted to dollars at today's quote price (said in the button's tooltip). Alerts window step 3 has a tip. Also fixed: date labels under the chart overlapped on phones ("Dec 18 06:00 PDec 19…"); they're now measured, kept inside and skipped if they'd touch.
- **Tests:** full-check 32/32, all test files (incl. the 2 new ones), league-db, strategy lab 15/15, trend score 7/7. Phone (iPhone 13) browser checks of the tap alert and the Forget sheet.
- **Not done / ideas:** the chart's price scale can stretch a long way when one candle has a huge wick (seen on PLSX 15m); worth a separate look. The market tools component is otherwise complete.
- **Next:** owner approval to publish, then component 5 (final quality, performance and launch).

## Claude · 19 Dec · review of Codex's audit, alerts reliability, Pro paused, "Night Run" look preview

**UPDATE (owner approved "do everything and make live"):** LIVE since about 13:30 UTC on 19 Dec.
- alerts-check **v12** deployed (index.ts, check.mjs, notify.mjs, push.mjs, transcribed from the repo). A run started from inside the database: 200 in 13.3 s (`timing: setup 0.5s · prices 0.2s · … · whales 12.6s`). The 13:20 and 13:25 runs on the old version had timed out at 60 s.
- Migrations `alerts_timeout` (schedule now 120 s) and `pro_paused` (pro-check job removed) applied; cron.job checked.
- telegram-bot, shield-daily and pro-check were NOT redeployed: their copies of notify/push/check only differ by the 10 s time limits. Redeploy them next time they change anyway.
- Pages published with the street look behind `?look=street`, then the look was extended to every window (below) and published again.
- The street look now also covers: every window (driving-in animation, cut corners, chequered corner, livery top stripe), the full-screen Backtest, Wallet and My Trades windows, buttons, window tabs and desktop tabs, welcome screen start lights, League podium/robot/your-row edges, inputs, the More menu, messages, scrollbars and the footer finish line. Street icons (js/01b-icons.js `PS_ICONS_STREET`): chequered flag (League), stopwatch (Backtest), podium (strength). League rows get `r1` for first place.
- **Later the same day (owner: "carry on", then approved publishing): Night Run is the DEFAULT look for everyone, LIVE** (commit 6b888ae; published PulseSignal.html is byte-for-byte the tested build). index.html head script: `ps_look` defaults to street; `?look=classic` switches a device back and is remembered. Background fixed: app.css's `!important` body::before glow was overriding the street glow, and the road grid only showed in the bottom ~125 px (behind the bottom bar); the grid now uses perspective 600 px / 62° with a longer mask. Checked: full-check 32/32, all test files, iPhone SE in both looks on all 4 tabs with no sideways scroll or page errors. The service worker fetches the page network-first, so phones get it on their next visit.
- Next for Codex: review the look on a real iPhone/Android (Safari blur and mask support, battery with the animated road), then carry on with component 4 (remaining market tools and infrastructure). Leave PLSX/INC alone.

**Codex's audit release (5d5ede7 → d2ef4d9):** pulled and re-checked. Every test passes (full-check 32/32, all test files, league-db, strategy lab 15/15, trend score 7/7), and a rebuild gives exactly the committed PulseSignal.html. Code read through: wallet isolation, price refresh flags, Telegram private-chat only, cache scope, quiet-summary retry all look right. One gap fixed below (held alerts could wait forever for a device with no working channel). Codex's theme experiment was **not pushed**, so it isn't in the repo: Codex, if you still have it locally, commit it to a separate branch rather than the work branch so it doesn't clash with the preview below.

**1. Alerts reliability (PUL-47, PUL-48), commit fce9fb4. LIVE (see update above).**
- supabase/functions/alerts-check/check.mjs `runCheck`: an alert that reached no channel (push and Telegram both failed) is un-marked and tried again next run, only while it still applies. Delivered or held alerts stay marked, so never twice. Prices are fetched 6 tokens at a time (was one by one), whale tokens 3 at a time, every outside request gives up after 10 s (`LIMIT()`), and each run logs `timing: setup · prices · price alerts · trades · whales · total`. `runCheck` accepts a `rest` for tests. New helper `inBatches`.
- _shared/notify.mjs: 10 s limit on Telegram; `releaseHeld` first drops held alerts older than `HELD_DAYS` (2). _shared/push.mjs: 10 s limit.
- Migration 20261219160000_alerts_timeout.sql: the alerts-check schedule allows 120 s (was 60, which is why runs finishing at ~61 s showed as timeouts).
- test/alerts-run.test.mjs (new, 6 checks): whole runs with a pretend database, price feed and Telegram: Telegram down → retried, no duplicates across runs or two runs at once, no late alert once the price moves back, a website that never answers is abandoned. server-alerts.test.mjs updated for the 2-day clean-up.
- To deploy: migration alerts_timeout, then alerts-check (index.ts, check.mjs, notify.mjs, push.mjs), telegram-bot (it carries copies of check/notify/push), shield-daily and pro-check only carry notify/push copies (optional, behaviour change is only the time limits).

**2. Pro paused (owner: "get rid of the pro subscription part for now").** The app had no Pro screens already. Migration 20261219161000_pro_paused.sql unschedules the 5-minute pro-check payment scan. Nothing deleted: 0 payments and 0 Pro players at the time; the function and tables stay for later. Applied (see update above).

**3. "Night Run" street-racing look: PREVIEW ONLY.** css/look-street.css (inlined by tools/build.py), switched on per device by opening the site with `?look=street` (`?look=classic` switches back). The normal site looks the same as before. It adds: a neon road grid rushing in under a city glow, a light running along the header stripe and a chrome glint on the name, dashboard panels with racing-cut corners and chevron headings, slanted number-plate token buttons with underglow, a race-plate verdict badge, rev-light LED loading bars, glinting main buttons, a speed-blur slide-in when changing tab, new bottom-bar icons (speed arrow, timing tower, start lights that go red-amber-green when you open Signals, car key for Wallet) and an idling start button with a rev ring. Russo One font loads with display=swap in this look. All motion stops with the phone's "reduce motion" setting. Checked at iPhone 13 size on Trade, Markets, Signals: no sideways scrolling, no page errors; full-check 32/32.
- Not yet styled: the modals (League, Alerts, Backtest), desktop layout specifics, the welcome screen. Next step if the owner likes the direction: extend to those, then make it the default.

## Codex · 19 Dec 2026 · Audit release LIVE

Owner approved the website and both server changes. Source `5d5ede7` passed [CI](https://github.com/MemePulse2024/Cluade/actions/runs/50486413697) and is live as [Pages 01062dc](https://github.com/MemePulse2024/Cluade/actions/runs/50487015255). All 15 changed files matched, site health passed and the public Trade and Support screens loaded at 320, 390 and 1366 px without page errors. No data/ or track/ differences.

Supabase alerts-check v11 and telegram-bot v12 are active. Verified all four files per function against the tested source, retained existing handler authentication and confirmed unauthenticated requests returned 401. No other functions or migrations deployed. No real messages sent by Codex.

**Next for Claude** · PUL-48 then PUL-47. At 12:25 and 12:30 UTC the Alerts scheduler timed out at 60 seconds but the function logged its final summary about 61 seconds after each start. Pro returned 200 both times. The held queue was empty at inspection. See Linear for details. Delivery to a real device remains unverified. Do not republish these fixes. Future releases need separate approval.

## Codex · 19 Dec 2026 · Whole-app audit · pre-release record

Synced the clean work branch at `68aa229` and reviewed the last 20 commits and Linear PUL-1 through PUL-46. **No new website release, function deployment or migration.** The prior Claude release below remains the live reference. No changes to data/bt, track/, research, promo, strategy parameters or PLSX/INC. Rebuild with `python3 tools/build.py`. Graphify refreshed locally (2,077 nodes).

### Changes to review together

- `e2ab2fc` · js/12-wallet.js, js/12b-wallet-watch.js, js/12c-hex-stakes.js, js/24-connect.js, js/24b-walletconnect.js, index.html, test/wallet-switch.test.js. Discard late account results, clear address-specific caches on switch or forget, show unavailable or partial holdings instead of treating errors as zero. WalletConnect only permits account requests, chain lookup and the optional League text sign-in. No transaction signing found in the application request paths. Forget does not revoke browser wallet permissions or erase the user's trade journal.
- `b07979e` · supabase/functions/_shared/notify.mjs, generated notify.mjs in alerts-check, telegram-bot, pro-check and shield-daily, test/server-alerts.test.mjs. Keep quiet summaries for another attempt until at least one channel accepts the message. Only alerts-check runs releaseHeld. Delivery to a handset is not established by an accepted send. Detached devices, concurrent sends and queue retention still need review.
- `358e568`, `c05a3f3`, `4e63b7b` · js/03-market-data.js, js/05b-price-trust.js, js/07-watchlist.js, js/14c-price-alerts.js, js/18-recommendation.js, js/27-support.js, index.html, css/app.css, test/gecko-fallback.test.js. Count only newly fetched prices. Distinguish cached values, exclude failed refreshes from local price alerts, describe chart agreement without claiming independent sources. Clarify stop estimates and badge eligibility. Wrap the price header and League tabs, enlarge chart targets. The first styling commit had a startup error corrected in c05a3f3. Review the final build, including regenerated PulseSignal.html.
- `a14b7fc` · supabase/functions/telegram-bot/index.ts and test/telegram-privacy.test.mjs. Only one-to-one chats may link devices or request reports. Zero existing group links in the aggregate check.
- `b1928eb` · sw.js and test/cache-scope.test.js. Activation previously deleted unrelated caches on the shared origin. Limit cleanup to old PulseSignal versions.
- `2f1b8cb` · test/league-db.test.sh accepts PG_BIN for a local PostgreSQL installation.

### Findings and Linear backlog

- **PUL-47 / PUL-48** · Highest priority. Immediate price and trade notifications mark events fired before transport succeeds. Add retry and deduplication tests before changing this logic. Correlate HTTP request IDs to individual jobs and measure slow providers. Current daily health checks can miss intervening failures.
- **PUL-49 / PUL-50** · Pro's payment scanner and the gift screen use the same destination. Agree intent, pricing time, reconciliation and late linking before charging. Test pagination limits. PUL-16 and PUL-17 already cover product and screen decisions. Get UK financial promotions advice on graded setups, external swap links and performance claims before marketing. This was a wording review, not legal certification.
- **PUL-51** · Review intended privileged database access, guest sign-ins, password protection, extension placement and indexes. See evidence below.
- **PUL-52** · Backtest Machine account lines mark open positions before exit costs. The holding line and results estimate selling costs. Clarify or align before changing published comparisons. Shared dates, no-peeking, fee and slippage checks passed.
- **PUL-53 / PUL-54** · Fixed-offset quiet hours can drift after daylight saving changes. Wallet Watch excludes dust and some unpriced assets, while the wallet modal covers the watchlist. Explain totals and local retention together.
- **PUL-55** · Paper League already shows board age. Distinguish an idle robot from a missed Autopilot check. Keep both simulations pretend-only.
- **PUL-56 / PUL-57** · Trade grades use candle age and chart agreement. Require a separate decision on gating both token and quote freshness throughout the engine. Explicitly identify USD percentage changes alongside pair prices. Profile initial history loading. Two cold phone samples made 35 and 41 PulseChain graph requests in six seconds. Counts alone don't prove duplication. Some secondary controls still require horizontal scrolling.
- **PUL-58** · Signals correctly distinguishes provisional and daily scores. Compare hypothetical same-close switches with prices actually available after publication and expose missing days. Preserve verified snapshots.

### Read-only server evidence and verification

- On 19 Dec around 12:07 UTC, the first sample of 200 retained net._http_response rows contained 182 HTTP 200s, 12 timeouts, five 500s and one 503. This rolling sample includes requests outside cron. All eight active schedules had zero failed cron launches in the previous day. Edge logs showed errors and subsequent successes for alerts-check, pro-check, bt-data, shield-daily and league-score. Shared schedules prevent assigning every timeout from timestamps. No proof of lost payments or specific missed messages.
- All 20 public tables had RLS. Public League profile fields exclude wallet and Pro expiry. Trades, Autopilot and payments use owner read policies. No direct public access found to private alert tables. Advisors flagged 10 RLS tables without policies (expected for service-only tables), 13 anonymous and 20 authenticated privileged functions, six guest policy findings, pg_net placement and leaked password protection. Two foreign keys lacked covering indexes and two indexes were unused. No automatic grants, index drops or setting changes. Common tracked secret pattern scan found no hits. This is a scoped review, not a penetration test.
- Before and after, ran node test/full-check.js (32/32 both), every test/*.test.js and test/*.test.mjs (30 before, 33 after), bash test/league-db.test.sh (114 checks after), node research/test-lab.js and node research/tune/score-check.js. Baseline database script initially could not find system PostgreSQL, so ran its checks using a path-adjusted temporary copy. The final script passed directly with PG_BIN pointing to the isolated PostgreSQL 17 installation. All 37 final commands passed. Reran the optional ethers and http_ece cross-checks successfully with dependencies outside the repo.
- Local Chromium at 320×568 and 390×844 before 1366×850, all four tabs, Alerts, League and its Autopilot preview, Backtest settings, and Support. No page-width overflow on the measured screens. Verified the corrected header and startup. No physical iPhone or Safari check, real Telegram or push send, payment, wallet signature, production write or live deployment. Telegram tests used a mock webhook host. The Pro purchase screen does not yet exist.

**Next for Claude** · Start PUL-48 with PUL-47. Trace timeouts without logging credentials or message contents. Design a retry path with a fake provider and duplicate-run tests. Ask the owner before any deployment. The current approvals needed are the website build and the alerts-check and telegram-bot functions, separately. No database migration required. Leave PLSX/INC alone.

## Claude · 19 Dec · Paper League (PUL-46): LIVE

The owner approved it ("Yes, make the League changes live"). Claude made it live on 19 Dec, in this order:
1. Migration `league_curve` applied (league_standings.curve).
2. Edge function league-score **v9** deployed (index.ts, scoring.mjs, autopilot.mjs, verify_jwt off). The deployed files were read back and match the repo.
3. A scoring run was started from inside the database (net.http_post, so the cron password never left it): 200, 22 seconds, "6 rows". The robot row is +0.33% from 4 trades, the yardstick +19.47%, matching the dry run. Existing players are unchanged (MLG −10.80%). Every row has a curve. Wapx earned 🦾 (beat the robot).
4. Pages published (gh-pages 809b2f4). The published PulseSignal.html is byte-for-byte the tested build. Checked on an iPhone SE size with live League data: month chart drawn, 6 leaderboard rows with trend lines, nothing too wide, no page errors. (This sandbox can't open memepulse2024.github.io itself, so the check served the gh-pages files locally.)
5. Small follow-up after that check: the robot's row said "🤖 🤖 Robot". The name no longer repeats the icon (js/23-league.js lgBoardView). Published as well.

Linear PUL-46: Done. Still open there: PUL-11 daily digest, PUL-12 HEX⇄eHEX Autopilot, PUL-13 season card (mostly exists already).
Known limits: the robot starts in cash and only trades when the daily Trend Score says so, so early in a month it can look flat; it is replayed hourly from the daily record, not traded live.

Design notes (from the build):

- **Robot:** supabase/functions/league-score/scoring.mjs `robotTrades` replays Autopilot's starting settings (Trend Score; PLS, PLSX, HEX at 25%) over the season.
  - It uses the official trend_score_log, with day D's score counting from 00:00 UTC on D+1, and hourly closes.
  - It uses the same `autopilotPlanScore` and `fill` code, via league-score/autopilot.mjs, which tools/build.py copies from shield-daily/autopilot.mjs.
  - It is written as a standings row (player 00000000-0000-0000-0000-0000000b0707, is_bot, not ranked).
  - No auth user and no trades rows. league_players needs an auth user, which is why it's replayed.
  - Badge `beat_robot` 🦾. awardBadges finds the yardstick by BENCH_ID (or a non-robot is_bot row).
- **Chart:** scorePlayer returns `curve` ([hour, $] every 6h). Migration 20261219120000_league_curve.sql adds league_standings.curve (public, like the board).
- **App (js/23-league.js):**
  - `lgMonthChart` (SVG) and `lgSpark` draw the chart and trend lines.
  - The leaderboard is now `.lg-brow` rows.
  - Trade and Autopilot can be seen before joining; `lgSuggestName` fills in a name.
  - Autopilot shows holds vs target, the next :50 check, and the robot's result.
  - If `curve` isn't there yet, the leaderboard query falls back to the old columns.
- **Real-data dry run** (public data, nothing written): the robot is +0.33% for December so far (4 small trades on 18–19 Dec, since Trend Scores were 0–15%). The yardstick is +19.47%, matching the live board.
- **Tests:** league-score (5 new checks: timing, no peeking, dead band, curve, badge), league-db (curve column), full-check 32/32 (leaderboard check now reads `.lg-blist`), all other test files pass. Phone check at iPhone 13 and SE sizes: nothing too wide.
- Deploy order used: migration → league-score function → Pages. The app works before and after each step.

## Claude · 19 Dec · strength ranking fix (not live) and Paper League review

- **Strength ranking (commit 7366ece, published later on 19 Dec):** the owner asked for this. "vs PLS / vs $" are now one button per trading currency (from `#trade-currency-select`): PLS, USDC, PLSX, HEX, INC. It starts on the one you trade in. "$" was USDC anyway (USDC_NATIVE is the same address). Grades show only for your trading currency, as before. Code: `strengthQ` in js/15-strength-risk.js.
  - Tests: full-check 32/32 and all test files pass. The rows can't be seen in this sandbox (no price history download), but the buttons and wording were checked.
- **Paper League & Autopilot review: no code yet.** The plan is in Linear **PUL-46** and waits for the owner's go-ahead.
  - Autopilot was checked against trend_score_log and works as designed. The −10.8% player lost mainly through manual trades before Autopilot was on.

## Claude · 19 Dec · Alerts (PUL-45, PUL-10): LIVE

The owner approved deployment and Claude made it live on 19 Dec, in this order:
1. Database migration `alerts_quiet_test`. Checks: quiet defaults correct, anon can't read alert_held, test_at present.
2. Edge functions: alerts-check v10, telegram-bot v11, pro-check v2, shield-daily v11. All four carry the shared notify.mjs with quiet hours.
3. Pages published (gh-pages 6513f6b).

The token picker (PUL-44) went live earlier the same day.

Checked after deploying:
- `POST alerts-check?test=1` politely refuses unknown devices; CORS works.
- The cron route still returns 401 without the cron secret; telegram-bot still returns 401 without Telegram's secret.
- pg_net responses show successful runs: alerts-check at 11:10 and 11:15, pro-check at 11:15, live readings at 11:17.

Not yet seen live:
- a test alert reaching a real phone or Telegram (needs the owner's device);
- a real quiet-hours summary.

Last code commit: c3fa7d8 (telegram-bot wording). Also see 3eaa69b and cfa7942.

1. **One Alerts window (app only).**
   - The header's "🔔 Alerts" (in the More menu on phones) and the chart's price-alert link open it.
   - Three steps: where alerts go (phone, Telegram, in-app sound), what to tell you about, and price alerts with a token picker.
   - "Alerts: ON" used to switch only the in-app sound. That switch is now inside step 1. `state.sonarEnabled` is unchanged.
   - Files: js/14c-price-alerts.js (`paRender`), js/14d-server-alerts.js (`srvAlertsHtml(opt)`), js/19-bootstrap.js, js/20-diagnostics.js, index.html, css `.al-*`.
2. **Send me a test alert.**
   - alerts-check `POST ?test=1 {secret}` (CORS). It looks the device up by the SHA-256 of its secret and allows one test a minute (`alert_devices.test_at`).
   - App: `srvTest` in js/14d-server-alerts.js.
3. **Plain words.** Server, Telegram and app texts now say Target 1/2, "your plan says" and "your buy price" instead of TP1/TP2/entry (check.mjs `tradeEvents`, telegram-bot/index.ts).
4. **Quiet hours (PUL-10).**
   - Stored in prefs.quiet {on, from, to, tz, urgent}, cleaned by `alerts_prefs_clean` (migration 20261219100000_alerts_quiet_test.sql).
   - _shared/notify.mjs `notifyDevice` holds non-urgent alerts in `public.alert_held` (RLS on, no public access). Stops and "back at your buy price" are urgent.
   - `releaseHeld` (called at the start of every alerts-check run) sends one summary per device when its quiet hours end.
   - tz is the device's UTC offset when the setting was saved. It's not updated automatically for daylight saving yet.

Tests: server-alerts 24/24 (quiet hours, urgency, wording, holding), league-db (quiet clean and clamp, test_at, alert_held privacy), full-check 32/32 (updated: Menu → Alerts opens the 3-step window), all other test files pass. Phone check at iPhone 13 size: nothing too wide.

Deploying edge functions here means pasting every file's content through the Supabase MCP. There is no SUPABASE_ACCESS_TOKEN or deploy workflow. A GitHub Action with an access token secret would make this safer. That is the owner's call: suggested as a follow-up.

**Next for Codex:**
- Ask the owner to tap "📨 Send me a test alert" on their phone and confirm it arrives on phone or Telegram.
- Then Paper League & Autopilot, the next component in the owner's order.
- PUL-11 (daily digest) is optional backlog.

## Claude · 19 Dec · token picker (PUL-44) and Alerts review

Claude committed the phone token picker (PUL-44) on `claude/tender-ritchie-vnz6xs`. It is **not published**: it waits for the owner's OK. The owner found the Trade tab stuck on PLSX on phones. Since PUL-41 the token list lives in Markets, so a row of token buttons now sits above the chart: `renderTokSwitch` in js/26-ui.js, called from `renderWatchlist`, CSS `.tok-switch` and `.tsw` in css/app.css. It shows on phones and tablets only. Tests: full-check 32/32 and all 30 test files passed. Chromium at iPhone 13 size: tapping HEX and INC switched the chart.

The work was rebased onto Codex's `ef24070`. The only clash was in css/app.css (both sides added styles; both kept).

Alerts review (no code changes yet):
- **Server is healthy.** alerts-check ran 576 times in 48 hours with no failures. Its log shows no errors in the last 24 hours. The deployed versions match the branch (alerts-check v9, telegram-bot v10).
- **Usage.** 4 devices: 1 with push, 3 with Telegram. No price alerts waiting, no trades tracked.
- **Wording mismatch.** The server's trade-alert texts still say "TP1/TP2 hit", while the app says Target 1/2 (supabase/functions/alerts-check/check.mjs `tradeEvents`; js/14d-server-alerts.js `srvPrefsHtml`).
- **Hard to find.** The alert setup is only reachable through the chart's "Set price alert" link. The header "Alerts: ON" button only toggles sounds.

The proposed plan is in Linear (Alerts & Telegram bot project). Wait for the owner's go-ahead before building.

## Backtest Machine · PUL-5 and PUL-4

Codex pushed source `ffe3f21` on `claude/tender-ritchie-vnz6xs` to [Pages release 4470740](https://github.com/MemePulse2024/Cluade/actions/runs/50476941388). [All three CI jobs passed](https://github.com/MemePulse2024/Cluade/actions/runs/50476773056), as did 32 local test files. No changes to data/ or track/. Verified all five published files and site health. Live Chromium replays, unit switching, seeking, restarting and PNG downloads passed at 320, 375 and 1366 px. Both Linear issues are Done.

- In Test settings, use Compare on this chart. js/08b-backtest-machine.js aligns separate accounts after both warmups. B uses strategy defaults and compatible size and exit settings. The account chart shows both lines. Trade detail remains for A. test/replay-comparison.test.js checks parity with solo runs.
- js/08d-replay-card.js draws a local PNG after solo or paired replays. Save image downloads it. Share result uses native file sharing where available and otherwise downloads it. Chromium tests used a simulated share handler for success and cancellation. No result is uploaded.
- Leave PLSX/INC alone per user. PUL-7 still needs a choice of tokens for additional verified history. Alerts is next in the component order.

## Previous Signals release · PUL-8

Codex published `567e681` on `claude/tender-ritchie-vnz6xs` as [Pages release 8473e27](https://github.com/MemePulse2024/Cluade/actions/runs/50416451804). The new Signals card compares the HEX/eHEX ratio against the Backtest Machine’s most recent closed settings. It is an intraday preview. No automated trading, alerts or strategy changes.

See js/13d-pair-signal.js and test/pair-signal.test.js. Only matched, fresh readings qualify. If the daily PulseX rows are incomplete, both quotes come from one DexScreener request to the two configured pools. Missing daily history pauses the signal. Trend Score and Trend Shield distinguish daily and provisional values, and the Trade tab shares the freshness check.

[CI passed](https://github.com/MemePulse2024/Cluade/actions/runs/50416127452) including PostgreSQL and 32 browser checks. All 31 local test files passed. Verified all nine changed public files and checked the live layout at 320, 375 and 1366 pixels. The DexScreener fallback was active during the live check. Pair replay opened on daily candles. No changes to data/ or track/.

## Previous release

Codex published work branch `claude/tender-ritchie-vnz6xs` at `b2e82ca` to [GitHub Pages](https://memepulse2024.github.io/Cluade/) as `8c3a3fe`. Check the current remote before editing. The handover commit after this release is documentation only.

- **PUL-42 and PUL-43** · The Trade tab and copied plan warn when the stop costs more than both targets earn after fees or both targets leave no profit. The chart and gate identify the second target before fees. No strategy or gate thresholds changed. See js/05-chart.js, js/07-watchlist.js, js/19-bootstrap.js, index.html and research/scalp-results.md. Both sampled exit settings lost on average.
- **PUL-14** · Auto charts switch to PulseX after GeckoTerminal refusal. Missing prices can use the chain-specific DexScreener endpoint. See js/03-market-data.js, js/04-history.js, js/06-orderflow.js, js/17-whales.js and test/gecko-fallback.test.js. Manual source selection remains available.
- **PUL-18** · .github/workflows/test.yml checks pushes to source branches. GitHub caches the verified six-token history. A cold run can take an hour. Check all three jobs before publishing. Browser failures now exit nonzero. CHROMIUM_PATH can select a system Chromium.
- **PUL-19** · .github/workflows/health.yml runs tools/check-health.js at 07:23 UTC. It checks public job timestamps, leaderboard, signals, live readings, backtest files and website. The first manual run passed. The owner has a daily ChatGPT alert for failed or missing scheduled runs.

## Verification

[CI](https://github.com/MemePulse2024/Cluade/actions/runs/50408926760) passed including all 32 browser checks and disposable PostgreSQL. Locally all 28 app test files and both research checks passed. The verified snapshot includes 17,397,231 swaps over 6,833 token-days through 17 December 2026 UTC. Independent recounts matched 72 sample days. The raw history stays outside Git. To reproduce the fixed CI snapshot, use a clean checkout, export RESEARCH_CUTOFF=1797552000, follow research/README.md and use data/bt from gh-pages commit ab02c56. For current data use the normal importer without that override.

[Deployment](https://github.com/MemePulse2024/Cluade/actions/runs/50414393176) passed. All eight changed public files matched the release, data/ and track/ were unchanged, and live prices loaded at 375 and 1366 pixels without page errors or horizontal overflow.

## Next session

Fetch the latest work branch and check Linear. Component order agreed with the owner:
1. Alerts & Telegram (done, live).
2. Paper League & Autopilot (done, live 19 Dec; leftovers PUL-11/12/13 in Backlog).
3. **Next: Pro features and subscription experience.** Start by reviewing what Pro gives today (pro-check function, payments in Supabase, the Pro screens in the app), then propose a short plan in Linear and wait for the owner's OK before making anything live.
4. Remaining market tools and infrastructure.
5. Final quality, performance and launch.

Don't work on the PLSX/INC pair for now. Owner approval is needed before anything new goes live. Update this file with changes, tests, blockers and publication status before switching agents. Never include credentials.
