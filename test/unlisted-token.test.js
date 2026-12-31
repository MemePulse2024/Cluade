// What the page says about a token the price list leaves out (js/19-bootstrap.js). Real case, 31 Dec 2026: MOL, $3.9K in its pool and 2,098 trades,
// last traded 109 days ago. It said "DexScreener doesn't list it yet", as if it were new. Of 60 small pools, only those traded that day were listed.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const s = fs.readFileSync(path.join(__dirname, '../js/19-bootstrap.js'), 'utf8'), i = s.indexOf('async function unlistedTokenNote'), j = s.indexOf('\n}\n', i); assert.ok(i >= 0 && j > i);
let answer; const c = vm.createContext({ sgUrls: () => ['a'], sgQuery: async () => answer, cleanLabel: (x) => x, formatCompactUsd: (x) => `$${(x / 1000).toFixed(1)}K` });
vm.runInContext(s.slice(i, j + 3) + ';this.f = unlistedTokenNote;', c);
(async () => {
  answer = { data: { token: { symbol: 'MOL' }, a: [{ reserveUSD: '3905', totalTransactions: '2098' }], b: [] } };
  const t = await c.f('0x22b963ffa3f2593deb1dbe46ea10efde1156db48');
  assert.match(t, /^MOL is on PulseX with \$3\.9K in its pool and 2098 trades so far\./); assert.match(t, /leaves out tokens nobody traded in the last day/); assert.doesNotMatch(t, / yet/); assert.match(t, /Very little money/);
  answer = null; assert.match(await c.f('0x1'), /^Couldn't check/); answer = { data: { token: null, a: [], b: [] } }; assert.match(await c.f('0x1'), /^No PulseChain/);
  console.log('unlisted-token: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
