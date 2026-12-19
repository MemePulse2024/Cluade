// pDAI (0x6b17…1d0f, the PulseChain fork copy of Ethereum DAI, worth a fraction of a cent) must never count as a $1
// stablecoin. Found in review 19 Dec: it turned a ~$270 pDAI sale into $194,527 in the Honest mirror. Run: node test/stables.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/04-history.js'), 'utf8');
const block = src.slice(src.indexOf('const STABLE_TOKENS_SET'), src.indexOf(']);', src.indexOf('const STABLE_TOKENS_SET')) + 3);
const ctx = vm.createContext({}); vm.runInContext(block + '\nthis.S = STABLE_TOKENS_SET;', ctx);
assert.equal(ctx.S.has('0x6b175474e89094c44da98b954eedeac495271d0f'), false, 'pDAI is not a $1 stablecoin');
for (const real of ['0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f'])
  assert.equal(ctx.S.has(real), true, 'bridged stablecoin ' + real);
console.log('Stablecoin list checks passed');
