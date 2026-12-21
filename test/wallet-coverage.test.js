const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const wallet={revision:1,balances:{},pnl:{a:{tok:'a',buys:1,qty:2,cost:4,realized:1}}};
const ctx=vm.createContext({wallet,ww:{},isAddr:()=>true,STABLE_TOKENS_SET:new Set(),PLS_NATIVE:'pls',
  priceAgeOk:()=>false,getLivePriceUsd:()=>3,scanGet:async()=>[{token:{type:'ERC-20',address:'a',decimals:'0'},value:'3'}],
  rpcBalance:async()=>null,renderWalletWatch(){},wwCheckHeld(){},fetchWithTimeout:async()=>({ok:false})});
for(const [file,start,end] of [
  ['02-helpers','function tokenDecimals','function getLivePriceUsd'],
  ['12-wallet','function walletPnlRows','const wSign'],
  ['12b-wallet-watch','function looksLikeScamAirdrop','async function rpcBalance']
]) {
  const src=fs.readFileSync('js/'+file+'.js','utf8');
  vm.runInContext(src.slice(src.indexOf(start),src.indexOf(end)),ctx);
}
for (const v of [null,'',-1,1.2,'?']) assert.equal(ctx.tokenDecimals(v),null);
assert.equal(ctx.tokenDecimals(0),0);
assert.equal(ctx.walletPnlRows().totU,null);
assert.equal(ctx.walletPnlRows().totR,1);
ctx.priceAgeOk=()=>true;
assert.equal(ctx.walletPnlRows().totU,2);
(async()=>{
  await ctx.wwLoad(true);
  assert.equal(ctx.ww.tokens[0].amount,3);
  assert.equal(ctx.ww.tokens[0].noMarket,true);
  assert.match(ctx.ww.err,/unavailable/);
})().catch(e=>{console.error(e);process.exitCode=1});
