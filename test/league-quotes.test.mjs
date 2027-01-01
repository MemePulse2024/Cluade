// No network. The same checks apply to direct prices and the PLS conversion pool.
import assert from 'node:assert/strict';
import { hourlyUsd } from '../supabase/functions/league-score/scoring.mjs';
const pls='0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const fork='0x6b175474e89094c44da98b954eedeac495271d0f';
const dai='0xefd766ccb38eaf1dfd701853bfce31359239f305';
const fetchBefore=globalThis.fetch;
let base=dai;
globalThis.fetch=async (_,opts)=>{
  const {query}=JSON.parse(opts.body);
  const id=query.match(/pair\(id:"([^"]+)"/)?.[1];
  const [a,b]=({base:[pls,base],fork:['copied',fork],good:[dai,'good'],wrong:['x',dai],via:['via',pls]})[id]||[];
  const data=id?{pair:{token0:{id:a},token1:{id:b}}}:{h:[{hourStartUnix:3600,reserve0:2,reserve1:4}]};
  return {json:async()=>({data})};
};
try {
  const pools={[pls]:'base',copied:'fork',good:'good',other:'wrong',via:'via'};
  const out=await hourlyUsd(Object.keys(pools),pools,0);
  assert.equal(out[pls].get(3600),2);
  assert.equal(out.via.get(3600),4);
  assert.equal(out.good.get(3600),.5);
  assert.equal(out.copied.size,0);
  assert.equal(out.other,undefined);
  base=fork;
  await assert.rejects(hourlyUsd([pls],pools,0),/bridged dollar/);
} finally {globalThis.fetch=fetchBefore;}
