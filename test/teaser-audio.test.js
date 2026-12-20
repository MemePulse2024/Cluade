// A stalled optional feed or audio renderer must never force an unwanted silent recording.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync('js/15g-race-video.js','utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
async function simulate(failed) {
  const buttons = [], controls = {replaceChildren(){buttons.length=0;}, append(b){buttons.push(b);}};
  const tap = label => buttons.find(b=>b.textContent.includes(label)).onclick();
  const status = {}, canvas = {getContext:()=>({}), captureStream:()=>({})};
  const sheet = {querySelector:k=>({canvas,'.rv-status':status,'.rv-btns':controls}[k]), remove(){}};
  let recorded=0;
  const ctx = vm.createContext({
    document:{getElementById:()=>null,createElement:k=>k==='div'?sheet:{},body:{append(){}}},
    window:{AudioContext:class {state='running';resume(){} close(){}}},
    navigator:{},performance:{now:()=>0},requestAnimationFrame(){},
    MediaRecorder:class {start(){recorded++;}},
    setTimeout,clearTimeout,PLS_NATIVE:'pls',getLivePriceUsd:()=>null,displayChange24h:()=>null,
    tbBest:()=>new Promise(()=>{})
  });
  vm.runInContext(src,ctx);
  Object.assign(ctx,{rvBackground(){},raceVideoFrame(){},rvMime:()=> 'video/mp4',
    raceTrackRender:()=>failed?Promise.reject(Error('unavailable')):new Promise(()=>{})});
  const opened=ctx.openRaceVideo({movers:[{sym:'PLS',pct:1}]});
  tap('Use ready data only');
  await opened;
  const recording=tap('Record 60s');
  await tick();
  assert.equal(recorded,0);
  if(failed) assert.match(status.textContent,/Music unavailable/);
  tap('Continue without music');
  await recording;
  await tick();
  assert.equal(recorded,1);
}
(async()=>{await simulate(false);await simulate(true);console.log('Slow and failed audio require explicit silent recording');})()
  .catch(e=>{console.error(e);process.exitCode=1;});
