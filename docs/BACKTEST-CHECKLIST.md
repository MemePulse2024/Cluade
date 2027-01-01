# Backtest Machine: every part, one by one (PUL-93)

Taken from the real screens on an iPhone SE, an iPhone 13 and a computer, 22 Dec 2026.
Status: ⬜ to do · 🔧 being built · ✅ built and tested on the work branch (not live until the owner says so) · 👍 checked, fine as it is

**All 58 looked at on 22 Dec: 41 improved, 17 checked and left as they are.** All live.

**1 Jan 2027 · Live 0756d30**. 7f16172 corrects stop receipts, separates same-candle trades and includes the first candle in drawdown. Cash and summary statistics matched for both 730-day HEX comparisons. The historical INC check and corrected-price comparison both passed in GitHub run 53140469652. Published with owner approval.

**Added and live:** Find a strategy; better shared pictures and a one-tap Practise button; practice rounds with a record in "Trade it yourself"; "Does it work on other tokens?"; dollar balances that follow the pool; new tokens, thin pools, huge jumps and copycat names; faster first load for any token; run-through part 2 (search badge, Compare wording, stacked buttons); fixes from the first-time visitor run-through; a luck check for Trend Score, Slow trend and HEX/eHEX; fairer trust checks, tested on made-up prices; the trust answer in Compare; the trust answer on the shared picture; "Can you trust this result?", one answer with a line per check; "Do nearby settings agree?", the same test with the numbers nudged a little; "Does it hold up?", the same strategy over 3 to 6 separate periods.

**Added on 22 Dec, not in the original 58:** backtest any PulseChain token with a PLS pool, and a "Next step" button from the result to that token's live chart, checks and swap links.

## A. Opening it
1. 👍 **Title and close button**
2. 👍 **Intro text** (what the machine does)
3. ✅ **First test shown**: opens on the daily Trend Score over 2 years, the best-tested one
4. ✅ **Loading bar and "ready" message**: cut to three short sentences

## B. Test settings
5. ✅ **Settings box and its summary line**: stays closed until you want it
6. ✅ **Quick starts**: bigger to tap on phones
7. ✅ **Token buttons**: bigger to tap on phones
8. ✅ **Trade in**: bigger to tap on phones
9. ✅ **Candles**: bigger to tap on phones
10. ✅ **Replay the last**: bigger to tap on phones
11. ✅ **Strategy cards**: best-tested first, manual last
12. ✅ **Compare on this chart**: long note gone; one line only when it's on
13. 👍 **Strategy number boxes** (EMA lengths and so on)
14. ✅ **How the strategy works, and how it tested**: the test result opens on a tap, so settings are much shorter
15. 👍 **Trade size**
16. 👍 **How much goes in each trade**, share and "adjust"
17. 👍 **Stop-loss and take-profit**
18. ✅ **Costs note**: shorter
19. 👍 **Sound switch**
20. ✅ **Reload button**: now "Start the replay": closes the settings and plays

## C. The replay
21. ✅ **Heading**: fits on one line
22. ✅ **Settings and Compare buttons**: bigger to tap on phones
23. 👍 **Price chart**: candles, volume, strategy lines, buy and sell marks, hidden future
24. ✅ **Zoom buttons and "Now"**: pinch to zoom added
25. ✅ **Full-screen chart**: added, works on iPhone too
26. ✅ **Candle details box**: volume added, or "No trades"
27. 👍 **Swap pop-up over the chart**
28. ✅ **Balance chart**: more room for the labels, shorter note
29. ✅ **PLS / dollars switch**: stays on one line
30. 👍 **Every-swap timeline and its key**
31. ✅ **Progress bar**: four times taller to tap
32. ✅ **Buttons**: 44 pixels tall (Play was only 24 on phones); the big button becomes "Watch again"
33. ✅ **Manual Buy and Sell**: shows your profit or loss if you sold now, after costs
34. 👍 **Message line**

## D. Stat cards
35. ✅ **Your PLS / Your balance**: race labels stay on one line
36. ✅ **Just holding**: no misleading number before the replay starts
37. ✅ **Just keeping PLS**: no misleading number before the replay starts
38. 👍 **Trades** (won %, best, worst)
39. 👍 **Swapped** (volume and costs)
40. ✅ **Worst drop**: gap gone
41. ✅ **Time in the market**: has its own card, with the usual holding time
42. 👍 **What you hold now**
43. 👍 **Latest trades**
44. ✅ **Swap receipt**: route wording tidied

## E. The result
45. ✅ **Verdict**: a tick only when it beat holding and made money; otherwise it says what went wrong
46. ✅ **Result tiles**: three small tiles side by side on a phone
47. ✅ **Result details**: moved right under the chart, in short sections
48. ✅ **Skill or luck?**: compares with 1,000 random traders doing the same number of trades
49. ✅ **Month by month**: added, in PLS or dollars
50. ✅ **More numbers**: added
51. 👍 **Save image / Share result**
52. ✅ **Share the test as a link**: added
53. ✅ **Your last tests**: added, last 12, on the device only
54. 👍 **Full trade list**

## F. Compare everything
55. ✅ **Compare table**: "Beat holding" comes first, costs shown as a share, hint to swipe
56. ✅ **Compare notes and progress**: compares strategies on your token first (seconds); the core six on request
56a. ✅ **Bounce check** (PUL-151): every past bounce off a 90-day low, what came 30 days later, always beside ordinary days; dollars or PLS; shareable
56b. ✅ **Test my trade** (PUL-168): your amount, target, stop and time limit, started on every past day; how often it hit each, what it needed to break even, year by year, what it means at today's price, alerts at both prices; shareable
56c. ✅ **Buy weekly** (PUL-171): the same money every week or month against all at once, from every past day; split by whether the price fell or rose
56d. ✅ **Pick dates** (PUL-170): your own From and To, a 14 October 2026 crash quick start, and always the all-history result beside it
56e. ✅ **Since you tested it** (PUL-169): every saved test keeps its first day and is scored only on the days after it

## G. The rest
57. ✅ **"How is this a fair test?"**: shorter; says where each token's prices come from
58. ✅ **Footer and the link to the AI lab**: the lab link is under Show all tools

## Supabase (free plan, measured 22 Dec 2026)
- The account is on the **free plan**. Over the limit, Supabase warns first and then restricts the project; it does not bill.
- Database: 20 MB of 500 MB. Backtest files: 0.37 MB of 1 GB.
- Server jobs: roughly 500 calls a day, about 15,000 a month, of 500,000.
- The big history files come from GitHub Pages, not Supabase. Opening a backtest takes about 0.03 to 0.08 MB from Supabase
  (only the newest days), mostly from its cache, against 5 GB cached + 5 GB uncached a month.
- Total data sent out is not visible to these tools: the owner can see it under Supabase → Organization → Usage.
- Rule for all the work above: maths, saved tests and links stay on the user's device. No new tables, jobs or server calls.
