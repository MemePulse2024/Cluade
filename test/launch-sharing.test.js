// Exercise the actual canvas text, file and share actions without a real wallet.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = name => require('node:fs').readFileSync('js/' + name + '.js','utf8');
const lines = [];
const ctx = new Proxy({
  fillText: s => lines.push(s), measureText: () => ({width:10}),
  createLinearGradient: () => ({addColorStop(){}})
}, {get:(o,k)=>o[k] || (()=>{})});
const env = vm.createContext({
  File, Blob, document:{createElement:()=>({getContext:()=>ctx,toBlob:cb=>cb(new Blob())})},
  psSite:()=> 'garage369.win', priceAgeOk:()=>false, getLivePriceUsd:()=>12, getTokenMeta:()=>({symbol:'Garage-369',name:'garage369.win'})
});
(async()=>{
  vm.runInContext('const PUBLIC_LAUNCH=false;'+read('25-share-card'),env);
  const file = await env.shareCardFile('0x'+'a'.repeat(40));
  assert.doesNotMatch([...lines,file.text,file.name].join(' '),/garage|https?:|pulsesignal|league/i);
  assert.ok(lines.includes('PULSECHAIN'));
  assert.ok(lines.includes('Price unavailable'));
  assert.equal(file.name,'card-Token.png');
  assert.equal(env.cardCheckText('Code is public (verified on the explorer): Garage369'), 'Code is public (verified on the explorer)');
  assert.equal(env.cardCheckText('Can mint, through the garage369.win contract (e.g. rewards), as its code allows'), 'Can mint, through a contract with published code');
  assert.equal(env.cardCheckText('Selling may be blocked.'), 'Selling may be blocked.');
  const {rvTeaserCaption} = require('../js/15g-race-video.js');
  assert.doesNotMatch(rvTeaserCaption({movers:[{sym:'Garage_369',pct:5}]}),/garage/i);
  assert.equal(env.cardSymbol('HEX'),'HEX');
  assert.equal(env.cardSymbol('x.win'),'Token');
  assert.doesNotMatch(read('08d-replay-card').replaceAll("PUBLIC_LAUNCH ? 'Garage369' : ",''),/garage369|pulsesignal/i);
  // A direct event call must also stop before reading a player or writing a duel.
  for (const [name,fn] of [['23-league','lgSendCard'],['23b-league-duels','lgStartDuel'],['23b-league-duels','lgShareDuel']]){
    const code = read(name).split('async function '+fn)[1].split('\n}')[0];
    await vm.runInContext('(async function '+fn+code+'\n})()',env);
  }
  console.log('Launch sharing passed');
})().catch(e=>{console.error(e);process.exitCode=1});
