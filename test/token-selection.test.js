const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../js/19-bootstrap.js'), 'utf8');
const a = source.indexOf("$('add-token-form')?.addEventListener"), b = source.indexOf('// Backtest Machine', a);
assert.ok(a >= 0 && b > a);
const first = '0x'+'a'.repeat(40), next = '0x'+'b'.repeat(40);
let submit, release, batches = 0;
const box = {value:first}, picks = [];
const page = {
  $:id=>id==='add-token-form'?{addEventListener:(_,f)=>{submit=f;}}:box,
  coinSelectionId:0, state:{tokens:[{address:next}]}, tokenInPool:async a=>a,
  tokenListAdd:async()=>true, syncDexScreenerPrices:()=>new Promise(resolve=>{ batches++; release=resolve; }),
  selectCoin:addr=>{page.coinSelectionId++;picks.push(addr);},
  document:{body:{dataset:{mtab:'trade'}}},shield:{started:false}
};
vm.runInNewContext(source.slice(a,b),page);
(async()=>{
  const event={preventDefault(){}}, pending=submit(event);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(batches,1);
  box.value=next;
  const second=submit(event);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(picks,[next]);
  release();
  await Promise.all([pending,second]);
  assert.equal(batches,1);
  assert.deepEqual(picks,[next]);
  console.log('Delayed quote batch cannot replace a newer token choice');
})().catch(e=>{console.error(e);process.exitCode=1;});
