// Fully offline. Use mock recipients and fail if a network request is attempted.
import assert from 'node:assert/strict';
import { notifyShieldAudience, shieldAudience } from '../supabase/functions/shield-daily/audience.mjs';
let requests = 0;
globalThis.fetch = async () => { requests++; throw Error("Unexpected network"); };
const rows = Array.from({length:2003}, (_,i) => ({
  id:String(i+1).padStart(5,'0'), shield_alerts:true, tg_chat_id:1, league_player:'one'
}));
const cursors = [];
const rest = async path => {
  const params = new URLSearchParams(path.split('?')[1]);
  assert.equal(params.get('order'),'id.asc');
  assert.equal(params.get('limit'),'1000');
  assert.equal(params.get('shield_alerts'),'is.true');
  const cursor = params.get('id')?.slice(3) || '';
  cursors.push(cursor);
  return rows.filter(d=>d.id>cursor).slice(0,1000);
};
rows[999].prefs={headsup:false};
const seen = new Set();
let active=0,peak=0;
const sent = await notifyShieldAudience(rest,'headsup',{},null,()=>{},null, async (_,dev)=>{
  assert.ok(!seen.has(dev.id));
  seen.add(dev.id);
  peak=Math.max(++active,peak);
  await Promise.resolve();
  active--;
  return ['push','telegram'];
});
assert.deepEqual(cursors,['','01000','02000']);
assert.equal(seen.has('01000'),false);
assert.equal(seen.has('02003'),true);
assert.equal(peak,4);
assert.deepEqual(sent,{accepted:2002,held:0,eligible:2002});
assert.equal((await shieldAudience(rest,'daily')).length,2003);
let deliveries=0;
await assert.rejects(notifyShieldAudience(async()=>rows.slice(0,1000),'daily',{},null,()=>{},null,async()=>{deliveries++;return []}),/Unordered/);
assert.equal(deliveries,0);
const linked = await shieldAudience(async path=>{
  assert.ok(path.includes('league_player=eq.one'));
  return [rows[0],{...rows[1],prefs:{autopilot:false}},{...rows[2],league_player:'two'},{...rows[3],tg_chat_id:null}];
},'autopilot','one');
assert.deepEqual(linked,[rows[0]]);
await assert.rejects(shieldAudience(rest,'autopilot'),/Missing/);
// Use the real quiet-hours decision against an in-memory holding queue.
const queue=[];
const fake = async (path,opts)=>{
  if(path==='alert_held'){queue.push(JSON.parse(opts.body));return;}
  return [{...rows[0],prefs:{quiet:{on:true,from:22,to:7,tz:0}}}];
};
const now=Date.now;
try {
  Date.now=()=>Date.UTC(2026,11,31,23);
  assert.deepEqual(await notifyShieldAudience(fake,'daily',{title:'Daily',body:'Fixture'},null,()=>{}),
    {accepted:0,held:1,eligible:1});
} finally {Date.now=now;}
assert.equal(queue.length,1);
assert.equal(requests,0);
console.log('Shield audience • page boundaries, four concurrent, opt-outs, quiet hours, no duplicates');
