// What if prices changed? Sums on holdings with known prices.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const c = vm.createContext({}); vm.runInContext(fs.readFileSync(require.resolve('../js/12o-wallet-whatif.js'), 'utf8') + ';this.N=wifNum;this.P=wifPx', c);
const K = { pls: '0xpls', hex: '0xhex', stable: new Set(['0xusdc']) };
const rows = c.wifRows([{ address: '0xPLS', native: true, symbol: 'PLS', usd: 100 }, { address: '0xpls', symbol: 'WPLS', usd: 50 }, { address: '0xhex', symbol: 'HEX', usd: 200 }, { address: '0xusdc', symbol: 'USDC', usd: 1000 }], 300, K);
assert.deepEqual(JSON.parse(JSON.stringify(rows)), [{ key: '0xhex', symbol: 'HEX', usd: 500 }, { key: '0xpls', symbol: 'PLS', usd: 150 }]);   // stakes join HEX, WPLS joins PLS, dollars don't move
const rest = 1000 + 70;                                                        // the dollars and a pool worth $70
assert.deepEqual({ ...c.wifSum(rows, rest, {}) }, { now: 1720, then: 1720 });
assert.deepEqual({ ...c.wifSum(rows, rest, { '0xhex': 0.5, '0xpls': 0.5 }) }, { now: 1720, then: 1395 });
assert.deepEqual({ ...c.wifSum(rows, rest, { '0xhex': 2 }) }, { now: 1720, then: 2220 });
assert.equal(c.N('$1,200.5'), 1200.5); for (const bad of ['', '0', '-1', 'abc', 'Infinity', '1e999']) assert.equal(c.N(bad), null, bad);
assert.equal(c.P(0.000004586), '0.000004586'); assert.equal(c.P(1e-12), '0.000000000001'); assert.equal(c.P(3.5), '3.5000'); assert.equal(Number(c.P(0.0010061)), 0.001006);
assert.equal(c.P(0.0003529), '0.0003529'); assert.equal(c.P(0.1867), '0.1867');
// Toggling the eye while a custom scenario is open removes its inputs. Showing amounts restores the edits.
const box = {}, el = { open: true, querySelector: () => box };
let hidden = false;
Object.assign(c, { $: () => el, wallet: { address: 'wallet' }, wgrHidden: () => hidden,
  wifRead: () => ({ rows: [{ key: 'hex', symbol: 'HEX', usd: 333, px: 1.25 }], rest: 0 }),
  tokenLogoHtml: () => '', cleanLabel: x => x, walletUsd: x => '$' + x, formatCompactUsd: x => '$' + x });
c.wifDraw();
vm.runInContext('wifState.px.hex = 2', c);
c.wifDraw();
assert.match(box.innerHTML, /2\.5000/);
hidden = true;
c.wifDraw();
assert.doesNotMatch(box.innerHTML, /input|666|333|2\.5000/);
hidden = false;
c.wifDraw();
assert.match(box.innerHTML, /2\.5000/);
console.log('What-if sums and privacy checked');

// Negative or zero starting equity has no meaningful percentage change.
for (const rest of [-100, -150]) {
  const text = c.wifTotal({ rows: [{ key: 'hex', usd:100 }], rest, partial:true });
  assert.match(text, /against today's/);
  assert.match(text, /Partial value/);
  assert.doesNotMatch(text, /%|as it is today/);
}
assert.match(c.wifTotal({rows:[{key:'hex',usd:Number.MAX_VALUE}],rest:0}), /too large/);
let redraws = 0;
Object.assign(c, {wifDraw:()=>redraws++, document:{activeElement:null}, ww:{at:1}, hexStakes:{at:0}, lpv:{at:0}});
el.contains=()=>false;
c.wifSync(); c.wifSync();
assert.equal(redraws,1);
c.lpv.at=1; c.wifSync();
assert.equal(redraws,2, 'late loans update an open scenario');
c.document.activeElement={matches:()=>false}; el.contains=()=>true; c.lpv.at=2; c.wifSync();
assert.equal(redraws,3, 'a card just opened with a tap has the focus and must still update');
c.document.activeElement={matches:(q)=>q==='#wallet-whatif input'}; c.lpv.at=3; c.wifSync();
assert.equal(redraws,3, 'a price being typed is left alone');
