const assert=require('node:assert/strict');
const {yearWindow,yearStats,yearPages,yearScenes}=require('../js/15h-year-run.js');
const day=86400,now=Date.parse('2026-12-21T15:01Z');
assert.deepEqual(yearWindow(2026,now),{start:Date.parse('2026-01-01')/1000,end:Date.parse('2026-12-21')/1000});
const leap=yearWindow(2024,now);
assert.equal(leap.end-leap.start,366*day);
const span=yearWindow('rolling',now);
assert.equal(span.end-span.start,365*day);
const tokens=[{address:'pls',symbol:'PLS'},{address:'hex',symbol:'HEX'}];
const range={start:0,end:10*day};
let next=0;
function swap(timestamp,amount,pls,token='hex') {
  return {id:String(++next),timestamp,transaction:{id:'tx'+next},pair:{id:'pool',token0:{id:'pls'},token1:{id:token}},
    amount0In:amount>0?pls:0,amount0Out:amount<0?pls:0,amount1In:Math.max(-amount,0),amount1Out:Math.max(amount,0)};
}
const stats=list=>yearStats(list,range,tokens,'pls');
const buys=[swap(1,10,100),swap(day,10,200)];
const d=stats([swap(3*day,-20,200),...buys,swap(2*day,-10,180),swap(10*day,1,100,'ignored')]);
assert.equal(d.count,4);
assert.equal(d.active,4);
assert.equal(d.streak,4);
assert.equal(d.weekends,2);
assert.equal(d.contracts,2);
assert.equal(d.matched,2);
assert.equal(d.unmatched,1);
assert.equal(d.wins,1);
assert.equal(d.losses,1);
assert.ok(Math.abs(d.change-(280/300-1)*100)<1e-8);
assert.equal(Math.round(d.high.pct),20);
assert.equal(Math.round(d.low.pct),-33);
const leg=swap(5,1,1);
const multi=stats([leg,{...leg,id:'two'},swap(6,-1,10)]);
assert.equal(multi.count,2);
assert.equal(multi.direct,1);
assert.equal(multi.change,null);
assert.equal(stats([swap(100,4,150),swap(100,-4,180)]).matched,0);
assert.equal(stats([swap(1,1,100,'fake'),swap(2,-1,200,'fake')]).matched,0);
assert.equal(stats([swap(2,-1,200)]).matched,0);
assert.ok(!JSON.stringify(d).includes('tx'));
assert.ok(!yearScenes(d,false).some(x=>['return','split'].includes(x[4])));
assert.ok(!yearScenes(multi).some(x=>x[4]==='return'));
assert.ok(yearScenes(d).some(x=>x[4]==='return'));
(async()=>{
  const data=[swap(3*day,1,1),swap(day,1,1),swap(day,1,1),swap(10,1,1)];
  const read=async(until,n)=>data.filter(x=>x.timestamp<until).slice(0,n);
  const full=await yearPages(range,read,3,4);
  assert.deepEqual(full.rows,data);
  const cut=await yearPages(range,read,3,1);
  assert.equal(cut.start,2*day);
  assert.equal(cut.rows.length,1);
  await assert.rejects(yearPages(range,async()=>[data[3],data[0]]));
  await assert.rejects(yearPages(range,async()=>null));
  console.log('Year Run dates, overlaps, coverage, privacy and PLS matches passed');
})().catch(e=>{console.error(e);process.exitCode=1});

// A failed version must not leak incomplete routes into an existing recap.
(async()=>{
  const vm=require('node:vm'),fs=require('node:fs');
  const previous=[{prior:true}], urls=['v1','v2'];
  let mode='fail',calls=0;
  const c=vm.createContext({
    SG_DEFAULT_URLS:urls,isAddr:()=>true,uniqueWalletLegs:x=>x,
    fetch:async (url,{body})=>{
      calls++;
      const q=JSON.parse(body).query;
      assert.match(q,/from:"example"/);
      assert.match(q,/timestamp_gte:0,timestamp_lt:864000/);
      assert.ok(!q.includes('amountUSD'));
      if (mode==='fail' && url==='v2') return {ok:false,status:429};
      return {ok:true,json:async()=>({data:{_meta:{hasIndexingErrors:false},swaps:[swap(1,2,3)]}})};
    }
  });
  vm.runInContext(fs.readFileSync('js/15h-year-run.js','utf8'),c);
  await assert.rejects(c.yearFetch('example',range,{},()=>{},previous),/busy/);
  assert.equal(previous.length,1);
  assert.equal(calls,2);
  mode='ok';
  await assert.rejects(c.yearFetch('example',range,{aborted:true},()=>{},previous),/Cancelled/);
  assert.equal(previous.length,1);
  assert.equal(await c.yearFetch('example',range,{},()=>{},previous),0);
  assert.equal(previous.length,3);
  console.log('Year Run keeps the previous recap intact after failure or cancellation');
})().catch(e=>{console.error(e);process.exitCode=1});

{
  const {yearChoice,yearOf,yearPost,yearWindow,yearScenes}=require('../js/15h-year-run.js'), at=(...d)=>Date.UTC(...d);
  assert.deepEqual([at(2026,10,30),at(2026,11,1),at(2026,11,25),at(2027,0,1),at(2027,0,31),at(2027,1,1)].map(yearChoice),['rolling','rolling','2026','2026','2026','rolling']);
  const y=yearWindow('2026',at(2026,11,25));
  assert.equal(yearOf(y),2026); assert.equal(yearOf(yearWindow('2026',at(2027,0,9))),2026);
  assert.equal(yearOf(yearWindow('rolling',at(2026,11,25))),0); assert.equal(yearOf({...y,start:y.start+86400}),0);
  const d={...y,count:12345,active:358,streak:214,route:['LONGSYMBOL',9999],change:-42,high:{pct:900},low:{pct:-90},matched:9,month:['2026-05',9],busy:[20000,99],months:[],contracts:9,weekends:1,direct:1,hour:3,wins:1,losses:1};
  const text=yearPost(d,'garage369.win');
  assert.match(text,/^My 2026 on PulseChain:/); assert.match(text,/garage369\.win\/#year-run$/);
  assert.ok(!/0x|%|42|900|profit|gain/i.test(text));   // activity only
  assert.ok(yearPost({...d,partial:true,start:y.start+86400},'garage369.win').length<=280);
  assert.match(yearPost({...d,count:1,active:1,streak:1,route:null},'g'),/1 PulseX transaction\n1 active day\n\n/);
  assert.equal(yearScenes(d)[0][0],'MY PULSECHAIN 2026'); assert.equal(yearScenes({...d,start:d.start+86400})[0][0],'MY PULSECHAIN RUN');
  console.log('Year Run opens on the right year and its words share activity only');
}
