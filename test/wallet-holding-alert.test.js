// Holding → Alerts should preselect that token, never create or submit an alert itself.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(__dirname + '/../js/12-wallet.js', 'utf8');
const a = '0x' + 'a'.repeat(40), b = '0x' + 'b'.repeat(40);
const button = low => ({dataset:{walletAlert:low,symbol:'Example'}});
const opened = [], added = [];
const ctx = vm.createContext({
  wallet:{revision:1,tab:'holdings'}, state:{tokens:[{address:a}],selectedAddress:a},
  document:{body:{dataset:{mtab:'wallet'}},querySelector:()=>null},
  cleanLabel:String, isAddr:s=>/^0x[a-f0-9]{40}$/.test(s),
  confirm:()=>false, renderWatchlist(){}, renderPopular(){},
  openPriceAlerts:(_,low)=>opened.push(low),
  tokenListAdd:async low=>{added.push(low);ctx.state.tokens.push({address:low});return true;},
  syncDexScreenerPrices:async()=>{}
});
vm.runInContext(src.slice(src.indexOf('let walletAlertRequest'),src.indexOf('function renderWalletModal()')),ctx);
(async()=>{
  await ctx.walletAlertOpen(button(a));
  assert.deepEqual(opened,[a]);assert.deepEqual(added,[]);
  await ctx.walletAlertOpen(button(b));
  assert.deepEqual(added,[],'cancel leaves My tokens alone');
  ctx.confirm=()=>true;
  await ctx.walletAlertOpen(button(b));
  assert.deepEqual(added,[b]);assert.deepEqual(opened,[a,b]);
  assert.equal(ctx.state.selectedAddress,a,'chart stays put');
  ctx.state.tokens.pop();
  ctx.syncDexScreenerPrices=async()=>{ctx.wallet.revision++;};
  await ctx.walletAlertOpen(button(b));
  assert.deepEqual(opened,[a,b],'changing wallet cancels a late popup');
  ctx.state.tokens.pop();
  ctx.syncDexScreenerPrices=async()=>{ctx.state.tokens.pop();};
  await ctx.walletAlertOpen(button(b));
  assert.deepEqual(opened,[a,b],'removed tokens cannot fall back to a different price');
  console.log('Holding alert selection, consent and stale responses passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
