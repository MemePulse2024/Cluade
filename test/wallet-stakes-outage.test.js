// Use the app's actual batch parser, fallback chain and card. No live requests.
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const read = name => fs.readFileSync(require.resolve('../js/' + name), 'utf8');
const excerpt = (file, a, b) => {
  const src = read(file), i = src.indexOf(a), j = src.indexOf(b, i);
  assert.ok(i >= 0 && j > i);
  return src.slice(i, j);
};
const word = n => BigInt(n).toString(16).padStart(64, '0');
const hx = (...values) => '0x' + values.map(word).join('');
const zero = hx(...Array(12).fill(0)), unit = 10n ** 18n;
const addr = '0x' + 'a'.repeat(40), card = { classList:{toggle:(_,off)=>{card.hidden=off;}} };
const ctx = vm.createContext({
  BTX_RPC:'publicnode', PULSECHAIN_RPCS:['rpc', 'publicnode'], LIQ_KNOWN:new Set(),
  pad32:a=>word(a), apvCall:(to,data)=>({method:'eth_call',params:[{to,data},'latest']}),
  wallet:{address:addr}, lpv:{addr,at:1}, isAddr:()=>true, ico:()=>'', setHTML:(el,html)=>{el.innerHTML=html;},
  formatCompactUnits:String, formatCompactUsd:n=>'$'+n, poolPrice:()=>({usd:1,liq:100000}),
  setTimeout:(fn,ms)=>setTimeout(fn,ms/1000), clearTimeout
});
const run = s => vm.runInContext(s,ctx);
run(excerpt('12-wallet.js','const RPC_WAIT','// hex wei') +
    excerpt('06d-pool-list.js','async function aplAsk','const aplCall') +
    read('12n-wallet-stakes.js'));
const app = run('WST_LOANS[0]'), data = {}, calls = [];
let fails = {};
ctx.fetchWithTimeout = async (url,opts) => {
  const source = opts.body ? url : 'prices';
  calls.push(source);
  if (fails[source] === 'down') throw Error('offline');
  if (fails[source] === 'slow') return {ok:true,json:()=>new Promise(()=>{})};
  return {ok:true,json:()=>opts.body ? JSON.parse(opts.body).reverse().map(({id,params:[{to,data:input}]})=>({
    id,result:input === '0xd1946dbc' ? hx(32,12,...Array(12).fill(1)) : data[to] ?? zero
  })) : []};
};
async function check(failure = {}) {
  fails = failure; calls.length = 0;
  ctx.lpv.apps = await run("wstRead(wallet.address,wstFirst(wallet.address))");
  ctx.wstRender(card);
  return card.innerHTML || '';
}
(async()=>{
  await check(); assert.ok(card.hidden); assert.deepEqual(calls,['publicnode']);
  data[app.loan] = hx(210n*unit,100n*unit);
  assert.match(await check({rpc:'down'}),/\$90/);
  assert.match(await check({publicnode:'down'}),/\$90/);
  assert.ok(calls.includes('rpc'));
  for (const down of ['slow','down']) {
    const unavailable = await check({rpc:down,publicnode:down});
    assert.ok(!card.hidden);
    assert.match(unavailable,/couldn't be read/); assert.doesNotMatch(unavailable,/\$0/);
    const unpriced = await check({prices:down});
    assert.match(unpriced,/DexScreener prices couldn't be read/); assert.doesNotMatch(unpriced,/\$0/);
  }
  for (const broken of ['0x',hx(230n*unit),'0x'+'g'.repeat(64)]) {
    data[app.loan] = broken;
    assert.match(await check(),/Liquid Loans couldn't be read/);
  }
  assert.equal((await ctx.wstHsi(addr,['0x',zero])).missed,1);
  for (const t of run('WST_DOLLARS')) {
    assert.equal(ctx.wstUsd(2,t,{}),null);
    assert.equal(ctx.wstUsd(2,t,null,true),null);
    assert.equal(ctx.wstUsd(2,t,{},true),null);
    assert.equal(ctx.wstUsd(2,t,{[t]:{usd:1.2,liq:8000}}),2);
    assert.equal(ctx.wstUsd(2,t,{[t]:{usd:1.2,liq:8000}},true),2.4);
    assert.equal(ctx.wstUsd(2,t,{[t]:{usd:0.7,liq:8000}}),1.4);
    assert.equal(ctx.wstUsd(20000,t,{[t]:{usd:1.2,liq:8000}}),20000);      // its app takes it back for about $1, so a small pool doesn't make it worthless
    assert.equal(ctx.wstUsd(20000,t,{[t]:{usd:0.4,liq:50}},true),20000);      // nobody can buy 20,000 of it at $0.40 from a $50 pool to pay a loan off
  }
  console.log('Wallet apps: outages, stalled responses, fallback, malformed batches and thin quotes passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
