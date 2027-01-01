// =========================================================================
// 7f5. SIGNALS IN PLAIN WORDS: how often a signal has been wrong, how its public record stands next to just holding, and
//      the way from a signal straight to the same rule in the Backtest Machine. No new downloads: it only uses the daily
//      candles and the public record the Trend Shield and Trend Score cards have already loaded.
// =========================================================================
// Every finished buy of "in above the N-day average, out below it" over these daily closes, and how many lost money
// after costs. Decided at a day's close and filled at that close, the same as shieldCompute's own sums. (pure)
function swdTrips(days, N, cost) {
  let sum = 0, paid = 0, buys = 0, lost = 0;
  for (let i = 0; i < days.length; i++) {
    const c = days[i].close; sum += c; if (i >= N) sum -= days[i - N].close;
    const up = i >= N - 1 && i > 0 && c > sum / N;
    if (up && !paid) paid = c;
    if (!up && paid) { buys++; if (c / paid * (1 - cost) ** 2 <= 1) lost++; paid = 0; }
  }
  return { buys, lost, from: days.length ? days[0].time : 0 };
}
// A "1 minus p" from the t test is not a chance of being right, so it is never shown as one. This says what it really is. (pure)
function swdLuck(p) {
  const x = (1 - p) * 100;
  return !Number.isFinite(x) ? 'not worked out' : x < 0.1 ? 'less than 1 time in 1,000' : x < 1 ? `about ${Math.round(x * 10)} ${Math.round(x * 10) === 1 ? 'time' : 'times'} in 1,000` : `about ${Math.round(x)} ${Math.round(x) === 1 ? 'time' : 'times'} in 100`;
}
const swdPct = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;
// The public record so far against just holding, in one line. Worse is said as plainly as better. (pure)
function swdLiveText(per, inOut) {
  const avg = signalAverage(per), v = signalVerdict(per, inOut), gap = recordSymbols.flatMap((s) => per[s]?.missing || []).sort()[0];
  if (!avg) return gap ? `<b>No result to show.</b> The public record has no checked reading for ${gap}, and we don't guess across a gap.` : '';
  const d = avg.follow - avg.hold, same = Math.abs(d) < 0.0005;
  return `<b>${v.early ? 'Too early to tell.' : 'Live record.'}</b> Since ${new Date(per[recordSymbols[0]].from + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })} following it made ${swdPct(avg.follow)} on average and just holding made ${swdPct(avg.hold)}, costs included: ${same ? 'about the same' : d > 0 ? 'better than holding' : 'worse than holding'} so far.${inOut && v.buys ? ` ${v.lost} of its ${v.buys} finished buys lost money.` : ''}`;
}
const swdLive = (per, inOut) => { const t = swdLiveText(per, inOut); return t ? `<p class="swd-live">${t} <button type="button" data-swd-rec>See the record</button></p>` : ''; };
// "Test it" for each token: [{ low, sym, n }]. The same rule, in dollars, on daily candles.
const swdTests = (strat, list, note) => (!list.length ? '' : `<div class="swd-tests"><p><b>Test it yourself on past prices</b>${note ? ` ${note}` : ''}</p><div>${list.map((x) => `<button type="button" data-swd-test="${x.low}" data-swd-strat="${strat}" data-swd-n="${x.n || ''}">${x.sym}</button>`).join('')}</div></div>`);
// The same history in two sentences for the top of the card, counted from what is loaded. (pure)
function swdPastLine(rows) {
  const done = rows.filter((r) => r.trips && r.trips.buys); if (!done.length) return '';
  const sum = (k) => done.reduce((n, r) => n + r.trips[k], 0), T = done.filter((r) => r.track), down = T.filter((r) => r.track.rule < 0).length, less = T.filter((r) => r.track.rule > r.track.hold).length;
  const of = (n) => (n === T.length ? T.length === 1 ? 'the one token' : `all ${n} tokens` : `${n} of ${T.length} tokens`);
  return `<p class="swd-past-line">On past prices <b>${sum('lost')} of ${sum('buys')} buys lost money</b> (${done.map((r) => r.sym).join(', ')}). The rule needs a few long rises to make up for many small losses.${T.length ? ` In our tests it still ended with a loss on ${of(down)} and did better than holding on ${of(less)}.` : ''}</p>`;
}
// The Shield's own history, token by token: its buys that lost, and what it made when its average was chosen without hindsight.
function swdShieldPast(rows) {
  const done = rows.filter((r) => r.trips && r.trips.buys); if (!done.length) return '';
  const p0 = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(0)}%`;
  return `<table class="swd-past"><tr><th>Token</th><th>Buys that lost</th><th>Result in tests</th><th>Just holding</th></tr>${done.map((r) => `<tr><td>${r.sym}</td><td>${r.trips.lost} of ${r.trips.buys}</td><td>${r.track ? `${p0(r.track.rule)}<small>${r.track.starts > 1 ? `${p0(r.track.min)} to ${p0(r.track.max)}` : 'one start date'}</small>` : 'too new'}</td><td>${r.track ? p0(r.track.hold) : 'too new'}</td></tr>`).join('')}</table>`;
}
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-swd-test],[data-swd-rec]'); if (!b) return;
  if (b.hasAttribute('data-swd-rec')) { openRecords(); return; }
  openBacktestSignal(b.dataset.swdTest, b.dataset.swdStrat, Number(b.dataset.swdN) || 0);
});
if (typeof module !== 'undefined') module.exports = { swdTrips, swdLuck, swdLiveText, swdTests, swdShieldPast, swdPastLine };
