# Claims audit, 21 December 2026

Brief: assume people say Garage369 is wrong or misleading, and check every claim against the source. Status: **live**
(site ee50bbb; alerts-check v15, telegram-bot v17, whale-daily v3, shield-daily v13).

## Wrong, now fixed
1. **Made-up liquidity was believed.** Price sites value a pool at its own price, so billions of an invented token against
   $14 of DAI was listed as $9.6 billion. This reached token search, wallet value, whale prices, alerts, Autopilot prices and the
   Telegram /check ("DAI liquidity $9.66B"; really about $1M). One shared rule (`js/02c-pool-liquidity.js`, copied to the
   server as `liq.mjs`) now counts a pool only for twice its well-known side.
2. **Token check could say "no one controls it now" without knowing**: when the owner couldn't be read, when control has
   another name (admin, minter, wards), or behind a replaceable proxy. It now says so only when ownership was read as given up
   and no other control was spotted; otherwise "We couldn't confirm who controls this".
3. **Telegram /check could show the other token's price** when a token was the second side of its deepest pool.
4. **Wallet watch missed prices.** It asked for 30 tokens at once but the service answers with 30 pools in total. It now gets
   one pool per token. Holdings "worth" more than their whole pool are listed apart, not added to the total.
5. **Searching "DAI" never offered the genuine DAI**, only copies. Genuine well-known tokens are now always looked up and first.

## Wording that said too much, now corrected
- AI Lab: "every number is on unseen data" (one column isn't).
- Guide and Best Trade: "only if it passed", "the one tested rule".
- Privacy: now lists what our server keeps (alerts, League, automatic AI training results under a random device ID).
- Token check: the dry run tests the first step of a sale, not the whole swap; it doesn't check whether liquidity can be pulled.
- Freshness, League price rule, wallet re-check times, which exchanges are covered, "every swap" (main core-token pools),
  "Holding is fine again", "Sell in smaller pieces".
- How it works now says the final settings are re-tuned on the full history, so that exact version has no unseen test yet.

## Checked and true
- Trend Shield public record: 48 of 48 rows rebuilt from the blockchain, no wrong directions.
- Hourly candles: fresh random sample, 36 of 36 hours matched the pools exactly. The full 31,399-hour check was not repeated.
- 200 random markets: none passed. Unseen-data test settings match the code. Trend Score figures match the research files.
- Live prices within 0.25% of the chain; HEX stake maths exact on the stake checked; scheduled server jobs all succeeding.

## Limits
- Liquidity in pools between two little-known tokens counts as zero, which can understate a genuine small token.
- The Popular list has no pool breakdown, so its volume and size are the data provider's own figures.
- Not covered in depth: the wording of every alert, every share card, and real phones (tested in emulated iPhone SE and 13).
