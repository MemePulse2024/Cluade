const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const context = vm.createContext({
  $: () => null, renderNativeCanvasChart() {}, document: {querySelectorAll: () => []},
  state: {tokens: [{address:'token'}]}, localStorage: {getItem:()=>null,removeItem(){},setItem(){}}
});
for (const file of ['12-wallet','24b-walletconnect'])
  vm.runInContext(fs.readFileSync(__dirname + '/../js/' + file + '.js','utf8'),context);
const run = src => vm.runInContext(src, context);
(async () => {
  await assert.rejects(run("wcProvider.request({method:'eth_sendTransaction'})"), /Unsupported/);
  run("rpcBatch = async () => ['0x0',null,'0x12']");
  const balances = await run("loadWalletBalances('a')");
  assert.equal(balances.PLS_NATIVE_BAL.amount,0);
  assert.equal(balances.token,undefined);
  run("rpcBatch = async () => [null,null,null]");
  await assert.rejects(run("loadWalletBalances('a')"), /Incomplete/);
  run(`
    let finish;
    loadWalletBalances = () => new Promise(r => finish = r);
    loadWalletSwaps = async () => [];
    scanWalletChain = async () => [];
    renderWalletModal = () => {};
    selectWalletAddress('0x' + '1'.repeat(40));
    wallet.subTrades = [{tx:'old'}];
    const pending = refreshWallet(true);
    selectWalletAddress('0x' + '2'.repeat(40));
    wallet.loading = true;
    finish({old:{amount:999}});
  `);
  await run('pending');
  assert.equal(run('wallet.loading'),true);
  assert.equal(run('wallet.balances.old'),undefined);
  assert.equal(run('wallet.subTrades.length'),0);
  run("selectWalletAddress('')");
  assert.equal(run('walletChain.addr'),'');
  console.log('Wallet switching, missing balances and provider limits passed');
})().catch(e=>{console.error(e);process.exitCode=1});
