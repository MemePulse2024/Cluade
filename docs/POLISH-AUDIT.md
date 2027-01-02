# Polish audit (started 1 Jan 2027 from live version 0756d30)
Every part of the site, looked at one by one. Goal: the most polished, enjoyable and trustworthy PulseChain dashboard. "Test it before you trade it."
Scores are out of 10: **A**ccuracy, **U**sability, **L**ooks, **S**peed, **R**eliability. Status: ⬜ to do · 🔧 being worked on · ✅ done on the work branch · 🌍 live. Nothing goes live without the owner's yes.

| Wave | Section | Status |
|---|---|---|
| 1 | Backtest Machine | 🌍 |
| 1 | Paper League | 🌍 |
| 1 | Trade page | 🌍 |
| 2 | Tokens and Markets | 🌍 |
| 2 | Signals | 🌍 |
| 2 | Whale Watch | 🌍 |
| 3 | Wallet | 🌍 |
| 3 | Alerts and Telegram | 🌍 |
| 3 | Sharing | 🌍 |
| 4 | Visual design | 🌍 |
| 4 | Speed and reliability | 🌍 |
| 4 | First-time user and accessibility | 🌍 |

## The owner's yes (1 Jan 2027)
- ✅ Database: 20270101100000_league_move_account.sql is live.
- ✅ The website: 3cd3fd5 is live, published after every test passed.
- ✅ Server job shield-daily: version 16 is live.
- ✅ Server job whale-daily: version 14 is live. The report of 1 January lacked 5 of its real top 10.
- ⬜ Server job league-score: after 3 January 00:00 UTC, when December's table closes.

## Server messages from Wave 3: the owner's yes, 1 Jan 2027
"Yes update all five server jobs when you publish". Found by the Alerts agent in Wave 3.
🌍 Live and compared file by file: alerts-check 23, telegram-bot 29, morning-brief 4, shield-daily 16, whale-daily 14. All of them share `_shared/notify.mjs`.
- **alerts-check**: a test alert comes straight away, also in quiet hours; an alert held overnight says what time it came.
- **telegram-bot**: /trades answers again with many trades; Start twice says "already linked"; a server problem gets an answer; /settings is complete.
- **morning-brief**: says so when yesterday's prices or whale report are missing; one Telegram chat on two devices gets it once.
- **shield-daily**, the message part only: "sit in stablecoins" becomes "The rule is out and waits in dollars"; once per chat.
- **whale-daily**, once per chat.

## Waiting for the owner's yes
Nothing. Any other server or database change needs its own.

## Ideas kept as proposals (Linear: PUL-187 for Wave 1, PUL-188 for Wave 2, PUL-189 for Wave 3, PUL-190 for Wave 4)
See the issue.

## Scores
### Wave 1: Backtest Machine
| Part | Accuracy | Usability | Appearance | Performance | Reliability | Note |
|---|---|---|---|---|---|---|
| Way in and first screen | 9 | 8 | 8 | 7 | 9 | Two taps. Slow phone line: 9 to 13 s to the chart |
| Settings and strategies | 9 | 7 | 7 | 9 | 9 | Every option works; long list on a phone |
| Play, step, speed, zoom, full screen | 9 | 9 | 9 | 9 | 9 | Was 6 for usability: 73 s and constant flashing |
| Practise | 9 | 8 | 8 | 9 | 9 | Six fast taps on Buy count once |
| Fees, slippage, price impact, drawdown | 10 | 8 | 8 | 9 | 9 | 7 tests equal to my own sums to the cent |
| Result and next step | 9 | 9 | 9 | 9 | 9 | Was 6 for usability: next step 3,600 px down |
| Trust checks, luck, months | 8 | 8 | 8 | 8 | 9 | Words and layout read, maths only through existing tests |
| Compare and Find a strategy | 8 | 8 | 8 | 9 | 9 | About 1 s each; not recalculated by hand |
| Test my trade, Buy weekly, Stake it | 8 | 9 | 8 | 9 | 9 | Opened and read; not recalculated by hand |
| Copy a wallet | 7 | 7 | 8 | 8 | 7 | Only empty and bad addresses seen live |
| Pick dates and crash quick start | 9 | 8 | 8 | 9 | 9 | Four wrong entries each get a plain answer |
| Since you tested it | 8 | 8 | 8 | 9 | 8 | Checked by existing test, not by waiting days |
| Bounce check | 8 | 8 | 8 | 9 | 9 | Opened by button and by link |
| Links and saved tests | 9 | 9 | 8 | 9 | 9 | Seven test-link forms open; broken ones say so |
| Shared pictures | 9 | 9 | 8 | 9 | 9 | Readable at 390 px, one and two strategies |

### Wave 1: Paper League
| Component | Accuracy | Usability | Appearance | Performance | Reliability | Note |
|---|---|---|---|---|---|---|
| Joining | 9 | 9 | 8 | 8 | 8 | name taken now says what to do |
| Staying signed in, several tabs | 9 | 8 | 8 | 8 | 9 (was 4) | an old tab could cancel a browser-only login for good |
| Wallet sign-in and moving an account | 9 | 7 | 8 | 7 | 8 (was 4; needs the database change) | Autopilot/duel/alert users could not move |
| Leaderboard, ranks, ties | 9 (was 8) | 8 | 8 | 8 | 8 | shared places need the scorer update |
| Price checking | 9 (was 5) | 7 | 8 | 8 | 8 | needs the scorer update |
| Trading: buy, part sale, sell all | 9 | 9 | 8 | 8 | 9 (was 6) | lost answers are now checked |
| Autopilot | 9 (was 7) | 8 | 8 | 8 | 8 (was 6) | needs the shield-daily update |
| Trade list and sales | 9 | 9 (was 5) | 8 | 9 | 9 | all trades, dollars and result per sale |
| Month chart | 9 | 8 | 8 (was 6) | 9 | 9 | first week fills it |
| Change of month | 9 (was 5) | 9 | 8 | 8 | 9 | no "you finished" before the final scoring |
| Duels and strip | 7 | 8 | 8 | 8 | 7 | start counts from the last 6-hour mark |
| Month and duel pictures | 9 | 9 | 9 | 8 | 9 | PRETEND MONEY on both |
| Rules and words | 9 | 9 | 8 | 9 | 9 | |
| Empty table | 10 | 8 | 8 | 9 | 9 | |

### Wave 1: Trade page
| Component | Accuracy | Usability | Appearance | Performance | Reliability | Note |
|---|---|---|---|---|---|---|
| Main chart (PLS and USD, candles, line) | 9 | 8 | 8 | 7 | 8 | Was 6 for accuracy: rough PLS candles were not marked. EMA 9/20 and RSI equal my own sums |
| Chart controls, drag, zoom, full screen, Latest | 9 | 8 | 8 | 9 | 9 | Latest added on the chart. Computer buttons are only 28 px high |
| Draw this chart for me, tap for an alert | 9 | 9 | 9 | 9 | 8 | "Now" was wrong when scrolled back |
| Choosing a token, search, fast changes | 9 | 8 | 8 | 8 | 9 | An empty chart after tapping away and back is fixed |
| Best trade card (all tools) | 9 | 7 | 8 | 8 | 8 | "Stay out" is clear. No graded setup was live to recalculate |
| Plan and market checks (all tools) | 8 | 7 | 7 | 9 | 8 | No plan without candles; checks can now fail |
| Swap calculator and exchange comparison | 9 | 9 | 9 | 8 | 9 | Equals reserves and router to every digit shown |
| Token check, selling check, pool question | 8 | 9 | 8 | 7 | 8 | 3 to 16 s to finish. Sale test covers only the first step |
| Live buys and sells | 9 | 8 | 8 | 8 | 8 | Was 4 for accuracy. Older prices in PLS use today's PLS price |
| Price gaps | 8 | 8 | 8 | 8 | 8 | Costs add up; not checked on the chain |
| What moved the price, volume check (all tools) | 7 | 8 | 7 | 8 | 8 | Only read through, not recalculated |
| Liquidity in and out | 8 | 8 | 8 | 8 | 8 | Not recalculated |
| Pool list and V3 line | 8 | 8 | 7 | 8 | 8 | Line now says two hours and how big the move was |

### Wave 2: Signals
| Component | Accuracy | Usability | Appearance | Performance | Reliability | Note |
|---|---|---|---|---|---|---|
| Trend Shield reading | 10 | 8 (was 5) | 8 | 6 | 9 (was 7) | All 114 saved readings equal my own. Full history takes 1 to 2 minutes; the server's reading shows meanwhile |
| Trend Score | 10 | 8 (was 5) | 8 | 9 | 9 | All 102 saved scores equal my own |
| Public track record | 9 (was 7) | 8 (was 5) | 7 | 9 | 7 | Counts every finished buy. One missing day would blank it for good |
| Historical figures of the Score | 9 (was 7) | 7 | 7 | 9 | 9 | Six of six recomputed. Slippage sentence was wrong |
| Historical figures of the Shield | 9 (was 4) | 8 | 8 | 6 | 8 | Were worked out but shown nowhere |
| Grades and "sure" figures | 8 (was 4) | 7 | 8 | 9 | 8 | Luck test no longer shown as a chance |
| Stay-out card | 9 (was 6) | 9 | 8 | 9 | 9 | Claimed "every token" from two |
| Same rule in Backtest | 9 | 9 (was 3) | 8 | 8 | 9 | One tap; no way there before |
| HEX and eHEX gap | 8 | 7 | 8 | 8 | 8 | Words only; not recalculated |
| Learning card and AI report | 7 | 5 | 6 | 6 | 7 | Mostly read, not recalculated; still wordy |

### Wave 2: Tokens and Markets
| Component | Accuracy | Usability | Appearance | Performance | Reliability |
|---|---|---|---|---|---|
| Token search | 8 | 8 | 8 | 7 | 8 |
| My tokens (add, track, remove) | 9 | 9 | 8 | 8 | 8 |
| Busiest, Risers, Fallers | 9 | 8 | 8 | 7 | 8 |
| Money in pools, volume, trades | 8 | 8 | 8 | 8 | 8 |
| Pool list and V3 trace | 9 | 7 | 8 | 7 | 8 |
| Biggest liquidity moves | 7 (read, not recalculated) | 8 | 8 | 6 | 7 |
| Market RPM | 9 | 8 | 8 | 8 | 8 |
| Low and high | 9 | 8 | 8 | 7 | 8 |
| Past big days | not scored (reading had not finished) | 7 | 8 | 5 | not scored |
| Age of figures, outages, waking up | 8 | 8 | 7 | 8 | 8 |

Lowest marks: Past big days is slow on a first read from another exchange (57% after 6 seconds; not followed to the end).
40 or more own tokens come close to DexScreener's limit of 300 requests a minute.

### Wave 2: Whale Watch
| Part | Accuracy | Usability | Appearance | Performance | Reliability | Note |
|---|---|---|---|---|---|---|
| Daily report, top buys and sells | 5 > 9* | 6 > 8 | 7 > 8 | 9 | 5 > 8 | *since the server job was updated on 1 Jan 2027; older saved reports can miss trades |
| Live list (last 24 hours) | 4 > 8 | 6 > 7 | 7 | 5 | 5 > 7 | 23 s; other exchanges come from a source that often refuses |
| Money flow | 9 | 7 | 8 | 7 | 8 | two tokens re-added from every swap |
| Streaks | 1 > 8 | 7 | 7 | 3 | 5 > 7 | was empty; 100 s first time |
| Grand Prix | 3 > 8 | 7 | 7 | 3 | 5 > 7 | 4 rows, one false > 10 |
| Past buys (scorecard) | 3 > 9 | 6 > 8 | 6 > 8 | 7 | 5 > 8 | now measured from each transaction |
| Big trades list | 7 > 9 | 7 | 7 | 4 > 6 | 6 > 8 | 73 of 104 right > 100 of 101 |
| Big holders selling | 7 | 7 | 7 | 7 | 3 > 8 | half an answer read as "nobody sold"; figures not re-checked on chain |
| New money over the bridge | not re-checked | 7 | 7 | 7 | 7 | looked at only |
| Fresh wallets | not re-checked | 7 | 7 | 7 | 7 | looked at only |
| Watched wallets | 8 | 7 > 8 | 7 | 7 | 7 | two busy wallets against the chain |
| Whale finder | not re-checked | 7 | 7 | 7 | 7 | wording only |
| Shared pictures | 9 | 8 | 8 | 9 | 8 | same rows as the page, dated, no addresses |

### Wave 3: Alerts and Telegram
Scores include the server changes above (live since 1 Jan 2027).
| Part | Accuracy | Usability | Appearance | Performance | Reliability | Note |
|---|---|---|---|---|---|---|
| Price alerts (page) | 8 | 8 | 8 | 9 | 8 | Two fresh prices before it rings; two open tabs no longer wipe each other's alerts |
| Trade alerts (page) | 8 | 8 | 8 | 9 | 8 | An open page used to tell the server "done" without sending anything |
| Alerts window | 9 | 8 | 8 | 9 | 8 | No overflow 320 to 1440, no button under 40 px |
| Phone notifications | 9 | 8 | 8 | 9 | 7 | Blocked is now said. No real phone tried |
| 5-minute server check | 6 | 8 | n/a | 8 | 7 | One price source: a wrong one could ring everybody's alert (proposal) |
| Telegram bot | 9 | 8 | 8 | 9 | 8 | No real chat tried |
| Quiet hours, morning summary, Trend Shield and whale messages | 9 | 8 | 8 | 9 | 8 | |

### Wave 3: Sharing and Social
"was" = before Wave 3, where it moved.
| What | Accuracy | Usability | Appearance | Performance | Reliability |
|---|---|---|---|---|---|
| Token picture (js/25) | 9 (was 4) | 8 | 8 (was 6) | 9 | 8 (was 6) |
| Race report picture and words (js/15f, 15g) | 9 (was 6) | 8 | 8 | 9 | 8 |
| Race video (js/15g) | 8 (was 7) | 7 | 8 | 6 | 7 (was 4) |
| Year Run video and picture (js/15h) | 8 | 7 | 8 (was 6) | 6 | 7 |
| Wallet DNA picture (js/15i) | 8 | 8 | 9 | 8 | 8 |
| Backtest picture (js/08d) | 9 (was 7) | 8 | 8 | 9 | 8 |
| Every-strategy picture (js/08d) | 9 (was 6) | 8 | 8 | 9 | 8 |
| Test my trade, weekly, stake pictures | 9 | 8 | 8 | 9 | 8 |
| Copy-a-wallet picture | 8 | 8 | not scored (code read, picture not made) | - | - |
| Bounce picture and link | 7 (link has no end date) | 8 | 8 | 9 | 7 |
| League month and duel pictures | 9 | 8 | 9 | 8 | 8 |
| Chart picture (js/05d) | 8 | 8 | 8 | 9 | 8 |
| Whale pictures (js/17, 17c) | 9 (was 6) | 8 | 8 | 9 | 8 |
| Links and website previews | 8 | 8 | 8 | 8 | 8 |

Not tested on a real iPhone, in Safari or in Firefox: only Chromium, with the missing features switched off by hand.

### Wave 3: Wallet
| Part | Accuracy | Use | Look | Speed | Reliable |
|---|---|---|---|---|---|
| Getting in, switching, Forget | 9 | 9 | 8 | 9 | 9 |
| Wallet value | 9 | 9 | 8 | 9 | 9 |
| Profit and loss | 8 | 8 | 8 | 7 | 8 |
| Tracked positions (code and tests only) | 8 | 7 | 7 | 9 | 8 |
| Honest Mirror, Swap costs | 8 | 7 | 7 | 6 | 7 |
| Wallet DNA, year wrap figures | 10 | 9 | 8 | 8 | 9 |
| HEX stakes | 10 | 9 | 8 | 9 | 9 |
| Liquidity | 8 | 7 | 8 | 7 | 8 |
| Privacy | 9 | 9 | - | - | 9 |
| A source down, half answers | 9 | 9 | 8 | - | 9 |

### Wave 4: Visual design
The number in brackets is before Wave 4.
| Part | Accuracy | Usability | Appearance | Performance | Reliability |
|---|---|---|---|---|---|
| Header, tab bar | 9 | 9 | 9 (7) | 9 | 9 (8) |
| Trade page | 8 | 8 | 8 (7) | 8 | 8 |
| Tokens | 9 | 9 | 8 | 9 | 8 |
| Signals | 8 | 7 | 7 | 8 | 8 |
| Whale watch | 8 | 8 | 8 | 8 | 8 |
| Wallet | 8 | 8 | 8 (7) | 8 | 8 |
| Menu, guide, how it works | 9 | 8 | 8 | 9 | 9 |
| Backtest Machine: setup, result | 9 | 7 | 8 (7) | 8 | 8 |
| Compare, Test my trade | 9 | 8 | 9 (8) | 8 | 8 |
| Paper League | 9 | 8 | 8 (6) | 8 | 8 (7) |
| Alerts | 9 | 9 (7) | 8 (6) | 9 | 8 |
| Year Run, Wallet DNA windows | 8 | 8 | 8 (6) | not measured | 8 |
| Big days, Low and high, whale scorecard | 9 | 9 | 9 (7) | 8 | 8 |
| Backup, Track records | 9 | 9 | 8 (5) | 9 | 9 |
| Share sheets, support | 9 | 8 | 8 | 9 | 8 |
| Race report, strength ranking, RPM | 7 | 7 | 7 (6) | 7 | 7 |
| Welcome | 9 | 8 | 9 | 9 | 9 |

### Wave 4: Speed and reliability
| Component | Accuracy | Usability | Appearance | Performance | Reliability | Note |
|---|---|---|---|---|---|---|
| First visit | 9 | 8 | 8 | 7 | 8 | First paint 0.9 s, chart 5-7 s on a slow phone. 2.7-3.7 MB when GeckoTerminal refuses |
| Returning visit | 9 | 9 | 8 | 9 | 9 | Chart 1.4 s, 0.4 MB (was 8.7 s, 2.7 MB when GeckoTerminal refuses) |
| Chart history | 9 | 8 | 8 | 7 | 9 | Kept candles shown first, marked with their date; only missing trades read |
| Prices (DexScreener) | 9 | 9 | - | 7 | 9 | 7 requests every 15 s while visible; falls back to the chain |
| Live trades, pools, token check | 8 | 8 | - | 6 | 8 | About 50 small PulseX requests spread over the first 17 s |
| Supabase use | 9 | - | - | 9 | 9 | 3 calls on a first visit, 1 on a return |
| Windows (20 times each) | - | 9 | - | 9 | 9 | 9 windows seen open: no timers or page listeners left behind. Guide, key panel, wallet and trade list were called too, but not confirmed open |
| Token, time and page switching | - | 9 | - | 9 | 9 | 30 switches: no timers or listeners left behind |
| Hidden tab | - | - | - | 10 | 9 | 0 requests in 150 s without alerts (hidden state simulated) |
| One source down | 9 | 8 | - | 8 | 8 | Seven cases: a price and a chart every time |
| Everything down, then back | 9 | 8 | 8 | 8 | 9 | Says so; chart back within 5 s (was still empty after 8 s) |
| Installed app, updates, offline | 9 | 8 | - | 8 | 8 | Opens offline after one visit; older files cleared; new version taken on the next opening |
| Backtest and League | - | - | - | 7 | 8 | Opening and closing only; test speed and sign-in not checked |

Middle of three runs on a phone (1.6 Mbps, processor 4 times slower, GeckoTerminal refusing): first visit 156 requests, 3.6 MB, chart in 7.0 s live against 152, 3.6 MB, 7.1 s now;
coming back 151 requests, 2.7 MB, 8.4 s live against 104, 0.4 MB, 1.4 s now. Supabase: 12 requests a first visit, now 3; coming back 9, now 1. First visits did not get faster.

### Wave 4: First-time user and accessibility
| Component | Accuracy | Usability (before) | Appearance | Performance | Reliability |
|---|---|---|---|---|---|
| Notice and start choice | 9 | 9 (7) | 8 | 9 | 9 |
| Guide | 9 | 8 (5) | 8 | 9 | 9 |
| Trade page and chart | 9 | 8 (7) | 9 | 8 | 8 |
| Token check | 9 | 8 (6) | 8 | 8 | 8 |
| Tokens and whales | 9 | 8 (7) | 8 | 8 | 8 |
| Backtest and result | 9 | 8 (7) | 9 | 8 | 9 |
| Alerts | 9 | 8 (8) | 8 | 9 | 8 |
| Wallet, Year Run, Wallet DNA | 8 | 8 (6) | 8 | 8 | 8 |
| Paper League (not joined) | 8 | 7 (6) | 8 | 8 | not judged |
| Signals | 9 | 7 (6) | 8 | 8 | 8 |
| Track records | 9 | 7 (3) | 8 | 8 | 8 |
| Menu and Back | 9 | 9 (5) | 9 | 9 | 9 |

On 37 phone screens: 19 contrast failures, now 0; 60 failures of names, roles and headings, now 0; a replay made 272 announcements, now 1. A first test of HEX takes 2 taps, was 4.
Not tried: a real phone, TalkBack, Safari.

## Wallet follow-up · 2 Jan 2027 · PUL-191 · review build only

| Check | Result |
|---|---|
| Apps and loans | One additional publicnode POST with 99 calls, no DexScreener price request for the ordinary public HEX-staker fixture with no app positions. Four isolated cold/warm reads before took 165, 131, 91 and 64 ms, after 114, 72, 70 and 71 ms. Median 111 vs 71.5 ms. Network variation and warm caches matter. This is neither total page time nor proof of a speedup. |
| Direct count | At block 28460048, independent contract reads agreed for Phame, Phiat staked, Vouch and vPLS. Hedron matched 7 direct stakes (155,555 HEX principal) and 28 tokenised stakes (496,338.63532344 HEX) on separate public examples. |
| Reliability | Simulated publicnode and PulseChain RPC outages, stalled replies, malformed batches, missing DexScreener prices and thin pools. Partial results state what's missing. When no subtotal can be established, the card says it is unavailable. Unread Hedron counts and incomplete HEX payout history no longer mean no stakes or zero interest. |
| Pricing | App dollars USDL, PXDC, HEXDC and INCD in pools under $10k use the lower of the market quote and $1 on assets. No reliable asset quote means omitted. Debt uses the quote without the $1 cap. Only when other quotes exist but that app-dollar debt has no quote, face value is an explicit estimate. No fallback for a complete outage or for pDAI. Unpriced rewards are flagged. |
| Several wallets | Three public wallets, five HEX stakes, two priced pools and two app positions including Phiat borrowing. Separate decimal addition of balances, stake values and pools plus deposits and rewards less debts agreed to the cent. Same underlying readings, not an independent market price feed. |
| Privacy | With the cards open together, the eye masked app figures, group balances, chart labels and slider values. What-if inputs leave the document until amounts are restored. A short address, percentage changes and chart shape remain visible. |
| Phone | Chromium at 320, 390, 820 and 1440. Tested two-token fixture, first visit, touch drag, keyboard, vertical scrolling and active Wallet card heights. A fresh public example also loaded the chart and loan card. No physical phone test. |
| Interpretation | The chart covers tokens only, excluding pools, stakes and loans. Net transfers under 0.5% of a large account could previously make a loss look like a gain. The revised comparison accounts for those transfers and drops flows before the first plotted point. |
| What if prices changed? | A late loan or stake refresh updates the open scenario. Only the selected tokens and HEX stakes change. Fixed app values and partial data are labelled. A zero or negative starting value shows the dollar change without an invalid percentage. |
| Checks on 8e6e144 | 185 test files, both temporary DB suites, 130/130 source and 130/130 staged, design-look, accessibility 15/15 and wallet-phone at all widths passed. GitHub run 53228834014 passed all four jobs including the raw research and original vault tests unavailable locally. |

No new site, server or database release here. No physical iPhone or Android check. No new coverage for the unsupported protocols listed in the 2 Jan handover. Recheck an installed app after release.

## Wallet, independent review · 2 Jan 2027 · PUL-191 · review build only, waiting for the owner's yes
Three reviewers and the lead, each finding with a test that fails on 8e6e144. Full list at the top of HANDOVER.md.

| Part | Before | After | Evidence |
|---|---|---|---|
| Staking and loans in the profit figure | booked as sales | not trades | one wallet's sold loss $113.8K, now $79.9K |
| Split swaps between two tokens | $1.63 | $36.10 | own count from the transfers: $36.23. On four public wallets 618 swaps with a dollar-like side: none off by a third or more |
| App dollars deposited in a small market | left out ($29,653) | up to $1 each | each app's own contract takes them back for $1 less 0.5 to 0.7% |
| Value chart after a deposit | "+716.9%" in green | no percentage, no colour | prices and trading made about $500 of it |
| Value in the header button with one junk pool | gone | shown | same as the live site, three public wallets |
| What if, loan arriving late | $3,000 | $1,500 | real tap in Chromium |
| One failed refresh | total fell by the whole stake | last whole reading, with its time | test/wallet-kept.test.js |
| Forget with two tabs open | came back | stays forgotten | test/wallet-tabs.test.js |
| Movement after Load (layout shift) | 0.243 | 0.068 | same wallet, 390 px |
| Page height at 390 px, small wallet | 2,814 px | 2,732 px | live site: 2,470 px |
| Page height at 390 px, pools, loans and stakes | 5,453 px | 5,088 px | live site: 3,594 px, without the new cards |

Money checked a second way and right: token totals on four wallets, HEX stakes ($11,851.17 against $11,851.36), a loan, a deposit, the dollar pool, seven V3 positions, the chart on nine dates (eight within 0.5%, one 3.6% off: a token with no price that day).
Not checked: a real phone, the swap-cost card, Honest mirror, farm rewards against a second count.

## Other PulseChain wallet trackers · 2 Jan 2027

Two busy public wallets were put through the trackers that answered, and every difference was checked on chain.

| Tracker | What we saw |
|---|---|
| PulseChainStats | The closest rival: tokens, pools, farms, loans, HEX stakes on both chains, NFTs, a share link |
| PulseCoinList | PulseChain and Ethereum, HEX stakes, pools, validators you type in, price alerts |
| Ching Ching (iPhone, from its store page) | Widgets, NFTs, .pls and ENS names, stake end dates to your calendar |
| PulsePortfolio (BankX), pDAI tracker, Portfolio.Tires | Mostly tokens; Portfolio.Tires only launchpad coins, with profit on request |
| CoinStats | Only its own pages read, not tried with a wallet |
| PulseWatch, plsfolio | Not seen: one turned our test browser away, the other isn't reachable from here. PulseBOX is gone |

**Right here and wrong there:** staked VOUCH and vPLS ($23.8K on one wallet) is missing at PulseChainStats; it also lists a $1,836 HTT-7000/PLS pool although that PulseX v2 pool holds $39 in all and the wallet has none of it.

**Missing here, proven on those wallets:**
1. Ethereum side of the same address. One wallet has a second HEX stake there ($8,271 at PulseChainStats); 2 of 13 test wallets have a stake there and 2 hold over 1,000 HEX there. Needs a free public Ethereum node, so the address would go to one more service: say so and make it a choice.
2. ICSA and HDRN staked at Icosa: $557 and $657.
3. HELGO staking: $343.
4. PHUX and TIDE pools: $93 in PHUX on one wallet. The card already says they are left out.
5. What a HEX stake pays at its end, and its end date as a calendar file.
6. Typing a .pls name instead of an address.
7. NFTs: 10 of the 12 wallets looked at list at least one, but V3 pool deposits are NFTs too and most have no price. A list only, never in the total.

Not worth copying: swapping inside the wallet page (needs signing), paid plans, donation prompts sized to your balance.
