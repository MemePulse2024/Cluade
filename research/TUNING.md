# Strategy tuning: what turns a losing strategy into a working one (16 Dec 2026)

Data: every PulseX swap in the core tokens' main pools since launch (17.4M swaps, every day proven complete).
Costs on every buy and every sell: PulseX 0.29% fee + 0.3% slippage (also re-run with 1% slippage).

**The vault.** The last 25% of every chart was cut off before any tuning started (`lib/vault.js`): no tuning script
could see it. Everything was tuned on the first 75%. The candidates were written down and committed to git
(`results/tune/preregistered.json`, commit e6b7e87) BEFORE the vault was opened, then judged on it once
(`tune/vault.js`). Checks: `node research/test-lab.js` (15 checks, incl. no peeking for every new strategy).

## 1. The app's 8 AI rules can't be tuned into winners (`tune/factors.js`, `tune/combos.js`)

- Standard settings make money per trade in **6 of 304** token/timeframe/unit combinations (2%).
- Changing one setting at a time: no change lifts that above 5%. The "improvements" (only trade with room before
  resistance, only with PLS trending, ADX 25+, money flowing in) mostly just **take fewer trades**, so they lose less.
- 300 random combinations of every setting per rule, per timeframe: the best is profitable on 5 of 11 charts at ~0%.
- Why: they take small, capped profits (6-20%) and pay ~1.2% a round trip. The costs eat the edge.

## 2. What does work: hold a trend, only while PLS itself is rising, on slow candles

Strategies that hold while a trend lasts (price above its average, EMA crossover, Supertrend, Donchian channel,
momentum), ~4,400 settings, each on all 11 charts at once (6 tokens in dollars, 5 in PLS):

- **The PLS filter is the biggest single factor**: "only while PLS is above its 21-45 day average" roughly doubles
  the number of charts a setting makes money on. On PulseChain everything moves with PLS.
- **Slow candles**: 4h and daily work; 1h barely; 15m never (costs).
- **Confirmation** (2-4 candles agreeing before acting) helps on 4h (fewer false switches).
- Dip-buying in an uptrend: weak everywhere.

## 3. Picking "the best setting" does NOT carry forward (`tune/refine.js`)

Inside the development part: pick on the past, trade the next stretch, four times.
The hand-picked best (one for all, or per token) did **no better than a typical setting** from the same family,
and per-token picking did worst. The edge belongs to the family, not to any one setting. So the robust way is to
**split the money across many settings** (equivalently: hold the share of settings that currently say "hold").

## 4. The vault (last 25%, never seen; opened once)

| Candidate (chosen before the vault) | Profitable | Beat holding | Median (1% slippage) | Holding | Beat random timing |
|---|---|---|---|---|---|
| **Daily, split across all settings** | 8/11 | 8/11 | **+4.5%** (0.0%) | −37.7% | 8/11 |
| Daily, split across the good ones | 8/11 | 8/11 | +3.4% (−0.1%) | −37.7% | 9/11 |
| Daily, one best setting | 7/11 | 9/11 | +3.3% | −37.7% | **0/11** |
| Daily, best per token | 6/11 | 8/11 | +7.3% | −37.7% | **0/11** |
| 4h, split across all | 4/11 | 7/11 | −3.0% (−15.7%) | −53.4% | 5/11 |
| 4h, split across the good ones | 5/11 | 8/11 | −4.2% (−7.4%) | −53.4% | 8/11 |
| 4h, one best setting | 2/11 | 9/11 | −13.8% | −53.4% | 0/11 |
| 4h, best per token | 4/11 | 8/11 | 0.0% | −53.4% | 0/11 |

**Best: daily, split across all settings, in US dollars** — PLS +7% (holding −67%), PLSX +23% (−72%), HEX +35% (−53%),
INC +3.5% (−63%), eHEX +41% (−47%), PRVX −0.4% (−38%, only 69 days). It beat random timing (100% of 300 slid
versions) on 5 of 6 tokens.

## What this means

- There is **no trustworthy "best setting per token"**. Settings that look best per token are mostly luck (0/11 beat
  random timing in the vault). The same approach for every token is the best-supported answer.
- The approach that held up: **daily candles, hold a token only while its trend is up AND PLS's own trend is up,
  spread across many trend settings**. In a falling market it kept money in stablecoins and caught the rallies.
- In PLS terms it did not beat simply holding HEX, INC or eHEX (it's a dollar-protection tool, not a PLS-stacker).
- The vault covered a falling market (holding lost 38-72%). Gains are modest; the big effect is avoiding the losses.
- The vault is now used: further tuning on it would be peeking. The next honest test is forward, from today
  (paper trading).
