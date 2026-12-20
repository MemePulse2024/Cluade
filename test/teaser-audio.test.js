// A stalled optional feed or audio renderer must never force an unwanted silent recording.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync('js/15g-race-video.js','utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
async function simulate(failed) {
  const buttons = [], controls = {replaceChildren(){buttons.length=0;}, append(b){buttons.push(b);}};
  const tap = label => buttons.find(b=>b.textContent.includes(label)).onclick();
  const status = {}, canvas = {getContext:()=>({}), captureStream:()=>({})};
  const sheet = {setAttribute(){},querySelector:k=>({canvas,'.rv-status':status,'.rv-btns':controls}[k]), remove(){}};
  let recorded=0, renders=0;
  const ctx = vm.createContext({
    document:{getElementById:()=>null,createElement:k=>k==='dialog'?sheet:{},body:{append(){}}},
    window:{AudioContext:class {state='running';resume(){} close(){}}},
    navigator:{},performance:{now:()=>0},requestAnimationFrame(){},
    MediaRecorder:class {start(){recorded++;}},
    setTimeout,clearTimeout,PLS_NATIVE:'pls',priceAgeOk:()=>false,getLivePriceUsd:()=>null,displayChange24h:()=>null,
    tbBest:()=>new Promise(()=>{})
  });
  vm.runInContext(src,ctx);
  Object.assign(ctx,{rvBackground(){},raceVideoFrame(){},rvMime:()=> 'video/mp4',
    raceTrackRender:()=>{ renders++; return failed?Promise.reject(Error('unavailable')):new Promise(()=>{}); }});
  const opened=ctx.openRaceVideo({movers:[{sym:'PLS',pct:1}]});
  tap('Use ready data only');
  await opened;
  assert.equal(renders,0, 'image and caption tools do not start the audio renderer');
  const recording=tap('Record 60s');
  await tick();
  assert.equal(renders,1);
  assert.equal(recorded,0);
  if(failed) assert.match(status.textContent,/Music unavailable/);
  tap('Continue without music');
  await recording;
  await tick();
  assert.equal(recorded,1);
}
async function testCache() {
  const ctx = vm.createContext({});
  vm.runInContext(src,ctx);
  let calls=0;
  ctx.raceTrackRender=async()=>++calls;
  const a={scenes:[{start:0},{start:5}]}, b={scenes:[{start:0},{start:6}]};
  assert.equal(ctx.raceMusic(a),ctx.raceMusic(a));
  assert.equal(await ctx.raceMusic(a),1);
  assert.equal(await ctx.raceMusic(b),2);
  assert.equal(await ctx.raceMusic(a),3);
  ctx.raceTrackRender=async()=>{throw Error('unavailable');};
  assert.equal(await ctx.raceMusic(b),null);
  ctx.raceTrackRender=async()=>++calls;
  assert.equal(await ctx.raceMusic(b),4);
}
(async()=>{await testCache();await simulate(false);await simulate(true);console.log('Slow and failed audio require explicit silent recording');})()
  .catch(e=>{console.error(e);process.exitCode=1;});
