const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('js/02-helpers.js','utf8');
let now = Date.UTC(2026,11,20), calls = 0, retry = '20';
const env = vm.createContext({
  Date:class extends Date {static now(){return now}}, URL, Response, AbortController, setTimeout, clearTimeout,
  netStats:{ok:0}, performance, hideNetBanner(){}, noteSrc(){},
  fetch:async url=>{
    calls++;
    return url.includes('dexscreener') ? new Response(null,{status:429,headers:{'Retry-After':retry}}) : new Response('ok');
  }
});
vm.runInContext(source.slice(source.indexOf('const marketPauses'),source.indexOf('function renderSrcHealth')),env);
(async()=>{
  const url = 'https://api.dexscreener.com/latest/';
  await Promise.all([env.fetchWithTimeout(url),env.fetchWithTimeout(url)]);
  now+=5000;
  assert.equal((await env.fetchWithTimeout(url+'other')).headers.get('retry-after'),'15');
  assert.equal(calls,2);
  assert.ok(env.marketBusy());
  assert.ok((await env.fetchWithTimeout('https://graph.pulsechain.com/')).ok);
  assert.equal(calls,3);
  now+=15000;
  assert.ok(!env.marketBusy());
  retry=new Date(now+30000).toUTCString();
  await env.fetchWithTimeout(url);
  assert.equal(calls,4);
  assert.ok(env.marketBusy(now+29000));
  assert.ok(!env.marketBusy(now+30000));
  now+=31000; retry='86400';                         // a day-long Retry-After is capped at 5 minutes
  await env.fetchWithTimeout(url);
  assert.ok(env.marketBusy(now+299000));
  assert.ok(!env.marketBusy(now+300001));
  assert.equal(env.marketHost('https://api.dexscreener.com.example.org/'),'');
  console.log('Busy feed cooldown and independent recovery passed');
})().catch(e=>{console.error(e);process.exitCode=1});
