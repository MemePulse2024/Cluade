import assert from 'node:assert/strict';
import { checkNewTrades, checkedPortfolios } from '../supabase/functions/league-score/scoring.mjs';
const hour = 360000, ts = hour+42, at = new Date(ts*1000).toISOString();
const trade = {token:'x',price:999,side:'buy',ts:at,player:'a'};
for (const [age,price,expected] of [[86399,2,0],[86400,2,2],[90000,undefined,0],[90000,Infinity,0]]) {
  const writes = []; let calls=0;
  const r = await checkNewTrades({x:'pool'},ts+age,{
    read:async()=>[trade,{...trade,side:'sell'}], write:async(_,opt)=>writes.push(opt.body.checked_price),
    minutes:async()=>{if(age===86400)throw Error();return [];},
    hours:async()=>{calls++;return {x:new Map([[hour,price],[hour+3600,20]])};}
  });
  assert.equal(calls,age<86400?0:1);
  assert.equal(r.checked,expected);
  assert.deepEqual(writes,expected?[2,2]:[]);
}
const verified={...trade,checked_price:2};
const by=checkedPortfolios([verified,trade,verified,{...verified,player:'b'}]);
assert.deepEqual([...by.values()].map(v=>v.map(t=>t.price)),[[2],[2]]);
console.log('Missing minutes, exact hour, outage and pending fills passed');
