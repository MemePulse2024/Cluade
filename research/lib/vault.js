// THE VAULT: the last 25% of every chart is kept away from all tuning. Tuning scripts only ever get candles up to
// devEnd(n), cut off before the indicators are even built, so nothing they do can see the vault. The vault is
// opened once, at the very end (research/tune/vault.js), to judge the finished strategies on data they never met.
const FULL_START = 30, DEV_SHARE = 0.75;
const devEnd = (n) => FULL_START + Math.floor((n - FULL_START) * DEV_SHARE);
// candles the tuner may use (a copy: changing it can't touch the full list)
const devBars = (bars) => bars.slice(0, devEnd(bars.length));
module.exports = { FULL_START, DEV_SHARE, devEnd, devBars };
