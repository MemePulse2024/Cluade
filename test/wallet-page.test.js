// The Wallet page (owner, 20 Dec): one list of holdings split by daily trend, and swap dates that never look newer
// than they are. Run: node test/wallet-page.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/12-wallet.js'), 'utf8');
const ctx = vm.createContext({});
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
vm.runInContext(cut('function walletTrendSummary', 'function walletTrendOf') + cut('function walletDate', 'function renderWalletModal') + '\nthis.sum = walletTrendSummary; this.date = walletDate;', ctx);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const hold = [{ address: 'a', usd: 600 }, { address: 'b', usd: 300 }, { address: 'c', usd: 100 }, { address: 'd', usd: 0.5 }];
const trend = { a: false, b: true, c: null, d: false };
t('splits value by daily trend', () => { const s = ctx.sum(hold, (x) => trend[x]); assert.equal(s.downUsd, 600); assert.equal(s.upUsd, 300); assert.equal(s.none.length, 1); assert.equal(s.total, 1000); });
t('dust under $1 is left out', () => assert.equal(ctx.sum(hold, (x) => trend[x]).down.length, 1));
t('nothing held: all zero', () => { const s = ctx.sum([], () => true); assert.equal(s.total, 0); assert.equal(s.up.length + s.down.length + s.none.length, 0); });
t('a swap from an earlier year shows its year', () => assert.match(ctx.date(new Date(2025, 5, 19, 15, 28), new Date(2026, 11, 20)), /2025/));
t('a swap from this year shows the time, not the year', () => assert.doesNotMatch(ctx.date(new Date(2026, 8, 9, 10, 53), new Date(2026, 11, 20)), /2026/));
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
t('the wallet is a page, not a pop-up', () => { assert(!html.includes('id="wallet-modal"')); assert(/id="wallet-home"[^>]*data-m="wallet"/.test(html)); assert(html.includes('id="wallet-input"')); });
t('one place to type the address', () => assert(!fs.readFileSync(require.resolve('../js/12b-wallet-watch.js'), 'utf8').includes('id="ww-input"')));
console.log(`wallet-page: all ${n} checks passed`);
