const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const wallet={revision:1,balances:{},pnl:{a:{tok:'a',buys:1,qty:2,cost:4,realized:1}}};
const ctx=vm.createContext({...require('../js/02c-pool-liquidity.js'),wallet,ww:{},isAddr:()=>true,STABLE_TOKENS_SET:new Set(),PLS_NATIVE:'pls',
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
  // a made-up token "worth" far more than the $28 in its pool never reaches the wallet's value; an honest one does
  const DAI='0xefd766ccb38eaf1dfd701853bfce31359239f305', F='0x'+'1'.repeat(40), H='0x'+'2'.repeat(40);
  const pair=(b,base,quote,usd)=>({chainId:'pulsechain',baseToken:{address:b},quoteToken:{address:DAI},priceUsd:'1',priceNative:'1',liquidity:{usd,base,quote}});
  const pairs=[pair(F,1e9,14,1e9),pair(H,5e4,5e4,1e5)];
  ctx.scanGet=async()=>[F,H].map((a,i)=>({token:{type:'ERC-20',address:a,symbol:'T'+i,decimals:'0'},value:'500'}));
  ctx.rpcBalance=async()=>'0x0';
  ctx.fetchWithTimeout=async u=>({ok:true,json:async()=>u.includes('/tokens/v1/')?pairs:{pairs}});
  await ctx.wwLoad(true);
  const by=Object.fromEntries(ctx.ww.tokens.map(t=>[t.address,t]));
  assert.ok(by[F].trapped&&by[F].usd===0); assert.ok(!by[H].trapped); assert.equal(by[H].usd,500);
})().catch(e=>{console.error(e);process.exitCode=1});
