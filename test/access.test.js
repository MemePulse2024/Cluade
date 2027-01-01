// Names, roles, contrast and plain words that a screen reader, a weak eye or a newcomer relies on (js/29-access.js, the "Access" part of
// css/look-clean.css). No browser needed; what needs one is in test/access-browser.js. Run: node test/access.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('index.html'), css = read('css/look-clean.css');
const { accChartText } = require('../js/29-access.js');

// ---------- the chart in one sentence ----------
const bar = (time, open, high, low, close) => ({ time, open, high, low, close }), px = (v) => String(v), when = (t) => `day ${t}`;
assert.equal(accChartText('HEX', 'daily', [bar(1, 10, 12, 9, 11), bar(2, 11, 15, 8, 12)], px, when), 'HEX price chart, 2 daily candles, day 1 to day 2. Up 20.0%: from 10 to 12. Lowest 8, highest 15.');
assert.match(accChartText('HEX', 'daily', [bar(1, 10, 10, 5, 5)], px, when), /Down 50\.0%: from 10 to 5\./);
assert.match(accChartText('HEX', 'daily', [bar(1, 10, 11, 9, 10)], px, when), /About the same: from 10 to 10\./);
assert.equal(accChartText('HEX', 'daily', [], px, when), 'HEX price chart, still loading');           // no candles: no numbers
assert.ok(!/NaN|Infinity/.test(accChartText('X', 'daily', [bar(1, 0, 1, 0, 1)], px, when)));           // a first price of nothing

// ---------- a message stays up long enough to read ----------
const stay = vm.runInNewContext(`${read('js/02-helpers.js').match(/const toastStay = .*/)[0]}; toastStay`);
assert.equal(stay('Copied'), 3200); assert.ok(stay('x'.repeat(100)) >= 6000); assert.equal(stay('x'.repeat(900)), 9000);

// ---------- controls that had no name ----------
const tag = (id) => html.match(new RegExp(`<[a-z0-9]+ [^>]*id="${id}"[^>]*>`))[0];
for (const id of ['clip-amount-input', 'trade-currency-select', 'watchlist-panel', 'right-panel']) assert.match(tag(id), /aria-label="[A-Z][^"]+"/, id);
assert.match(read('js/17c-whale-board.js'), /<select data-tb="day" aria-label="/);
for (const [f, n] of [['js/07-watchlist.js', 1], ['js/07d-popular.js', 1]]) assert.equal(read(f).split('aria-label="Test ${sym} on past prices">').length - 1, n, `${f}: the name starts with the word on the button`);
assert.match(tag('page-name'), /^<h1 .*hidden/);                                                     // Tokens, Signals and Wallet have a main heading

// ---------- roles that promised something else ----------
assert.doesNotMatch(html.match(/<div[^>]*id="tok-switch"[^>]*>/)?.[0] || html.match(/<div[^>]*class="tok-switch[^>]*>/)[0], /tablist/);
assert.doesNotMatch(read('js/08b-backtest-machine.js'), /rp-eqtabs" role="tablist"/);
// a screen reader hears the result of a replay, not every candle; and a count of seconds is not read out every second
assert.match(read('js/08b-backtest-machine.js'), /setAttribute\('aria-live', rp\.playing \? 'off' : 'polite'\)/);
assert.match(read('js/lazy-price-gaps.js'), /id="pg-age" aria-live="off"/);
assert.doesNotMatch(tag('pair-reading'), /role="status"/);

// ---------- contrast: every colour picked here, on the lightest ground it stands on ----------
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16))).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
assert.ok(ratio('#64748b', '#1d1e22') < 4.5 && ratio('#ff2a3d', '#34151b') < 4.5);                      // the colours that were too dark
const colour = (sel) => { const i = css.lastIndexOf(sel); assert.ok(i > 0, `${sel} has no readable colour`); return css.slice(i).match(/[^-]color: (#[0-9a-f]{6})/)[1]; };
for (const [sel, ground] of [['.tok-signal .go', '#1d1e22'], ['.lg-chart-x', '#1d1e22'], ['html.look-street .text-slate-600', '#1d1e22'], ['.sh-row .text-dangerRed', '#34151b'], ['.swap-filter-btn.text-dangerRed', '#1d1e22'], ['.rp-ladder', '#1d1e22'], ['.wm-toks', '#1d1e22']])
  assert.ok(ratio(colour(sel), ground) >= 4.5, `${sel}: ${ratio(colour(sel), ground).toFixed(2)} to 1`);
assert.ok(!/['"]#334155['"] : hasEdge/.test(read('js/18-recommendation.js')));                        // candle sizes not studied yet: 1.8 to 1
assert.match(html, /● signal now.*✓ passed, waiting/);                                                // and a mark, not only a colour

// ---------- one word per thing ----------
const all = fs.readdirSync(path.join(__dirname, '..', 'js')).filter((f) => f.endsWith('.js')).map((f) => [f, read(`js/${f}`).replace(/^\s*\/\/.*$/gm, '')]);
for (const [f, s] of all) { assert.doesNotMatch(s, /paper-traded|Live paper calls|No open paper trades|Practice · pretend/, f); }
assert.doesNotMatch(read('js/08b-backtest-machine.js'), /Holding stablecoins|you hold stablecoins|rest in stablecoins|settings holding/);
assert.match(read('js/08e-bt-insights.js'), /<button type="button" data-league>Paper League<\/button> gives you \$10,000 of pretend money/);
assert.match(read('js/12-wallet.js'), /return `Wallet\$\{v > 0 \?/);                                  // Menu: "Wallet · $106", not a bare number

// zoom is never blocked
assert.doesNotMatch(html.match(/<meta name="viewport"[^>]*>/)[0], /user-scalable|maximum-scale/);
console.log('access: all passed');
