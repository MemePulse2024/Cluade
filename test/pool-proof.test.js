const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const cc=fs.readFileSync('js/11b-contract-check.js','utf8');
const ctx=vm.createContext({...require('../js/06b-other-dexes'),isAddr:s=>/^0x[0-9a-f]{40}$/.test(s),pad32:a=>a.slice(2).padStart(64,'0')});
vm.runInContext(fs.readFileSync('js/06d-pool-list.js','utf8')+'\n'+cc.match(/^const BURN_ADDRS.*$/m)[0]+'\n'+cc.slice(cc.indexOf('const ccLpWord'),cc.indexOf('let ccLpView')),ctx);
const word=n=>'0x'+BigInt(n).toString(16).padStart(64,'0');
const [a,b,id]=[1,2,3].map(n=>'0x'+word(n).slice(-40));
const root=2n**96n;
const swap=(i,k)=>({address:id,blockNumber:'0x1000',logIndex:'0x'+i,topics:[ctx.SWAP_V3],
 data:'0x'+'0'.repeat(128)+word(root*k).slice(2)+'0'.repeat(128)});
const logs=[swap(2,3n),swap(1,2n)];
const prices=ctx.aplTracePrices(logs,false,18,6);
assert.equal(prices[0].price,4e12);assert.equal(prices[1].price,9e12);
assert.equal(ctx.aplTracePrices(logs,true,18,6)[0].price,1/4e12);
assert.throws(()=>ctx.aplTracePrices(logs,false,18,null));
assert.throws(()=>ctx.aplTracePrices([logs[0],logs[0]],false,18,6));
assert.throws(()=>ctx.aplTracePrices([{...logs[1],removed:true}],false,18,6));
assert.equal(ctx.ccLpPct(word(100),[word(1),word(2)]),'3.00%');
assert.equal(ctx.ccLpPct(word(1000000),[word(1)]),'under 0.01%');
assert.equal(ctx.ccLpPct(word(100),[word(101)]),null);
assert.equal(ctx.ccLpPct(word(100),[null]),null);
// in words: two hours, not "720 blocks ending at 28457336", how big the whole move was (the line always fills its box), and never 4.7e-7
ctx.formatPrice=new Function(`${fs.readFileSync('js/02-helpers.js','utf8').match(/function formatPrice[\s\S]*?\n}\n/)[0]}; return formatPrice;`)();
ctx.show=(rows)=>vm.runInContext(`apl.trace={low:'t',id:'p',data:{rows:${JSON.stringify(rows)},head:28457336}};aplTraceHtml('t',{id:'p',sym:'PLS'},'X')`,ctx);
const said=ctx.show([{price:4.7e-7},{price:4.71e-7}]);
assert.match(said,/The last 2 hours: 2 swaps, oldest on the left \(up to block 28,457,336\)\. Lowest to highest is 0\.21%/);assert.match(said,/first 0\.0000004700, last 0\.0000004710/);assert.doesNotMatch(said,/e-7|720 blocks/);
assert.match(ctx.show([]),/No swaps in the last 2 hours/);
(async()=>{
 let wrong=false;
 ctx.rpcBatch=async calls=>calls.length===1?['0x1000']:[word(a),word(b),word(18),word(6),logs,word(wrong?root:3n*root)];
 assert.equal((await ctx.aplTraceRead(a,{other:b,id})).rows.length,2);
 wrong=true;await assert.rejects(ctx.aplTraceRead(a,{other:b,id}),/Incomplete/);
 ctx.rpcBatch=async calls=>calls.length===4?['0x1234',word('0x1715a3e4a142d8b698131108995174f37aeba10d'),word(a),word(b)]:
   [word(wrong?a:id),word(100),word(1),word(0),word(2)];
 assert.equal(await ctx.ccLpRead(a,id),null);
 wrong=false;assert.equal((await ctx.ccLpRead(a,id)).pct,'3.00%');
 console.log('Pool identity, LP arithmetic, V3 direction, decimals and final price checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
