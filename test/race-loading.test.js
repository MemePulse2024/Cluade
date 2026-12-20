// Exercise the app's report controls without a network or timers advancing.
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const el = () => ({ children:[], append(...xs){this.children.push(...xs);} });
async function report(close) {
  let finish, current = true, copied, shared, priceChange = -4;
  const ctx = vm.createContext({bindReport(){},document:{createElement:el, createDocumentFragment:el},
    navigator:{clipboard:{writeText:s=>{copied=s}},share:obj=>{shared=obj.text}}, showToast(){},
    state:{tokens:[{address:'token'}],tradeCurrency:'USD'},isTradeTarget:()=>true,
    cleanLabel:x=>x,getTokenMeta:()=>({symbol:'HEX'}),displayChange24h:()=>({pct:priceChange}),
    liveRec:{},recordDate:()=>'',lastCompletedDay:()=>'',recordDay:86400000, psSite:()=> 'private.example',
    tbBest:()=>new Promise(resolve=>{ finish=resolve; }),setTimeout,clearTimeout});
  for(const f of ['15f-race-report','15g-race-video']) vm.runInContext(fs.readFileSync('js/'+f+'.js','utf8'),ctx);
  ctx.raceVideoPrefetch=()=>{};
  ctx.raceStandings=async()=>({leader:{name:'Private',ret:2}});
  const [pre,row]=ctx.raceReport(()=>current).children;
  const [share,copy,video]=row.children, event={stopPropagation(){}};
  assert.equal(video.disabled,false);
  assert.match(pre.textContent,/Checking large buys/);
  assert.doesNotMatch(pre.textContent,/Podium|every trend/);
  await copy.onclick(event);
  assert.match(copied,/HEX −4.0%/);
  assert.doesNotMatch(copied,/Private|example|League|Largest buy/);
  current=!close;
  finish({trades:[{side:'buy',usd:12345,sym:'PLS'}]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(pre.textContent.includes('12,345'),!close);
  await share.onclick(event);
  assert.equal(shared.includes('12.3K'),!close);
  assert.doesNotMatch(shared,/Private|example|League/);
  priceChange=4.25;
  await copy.onclick(event);
  assert.match(copied,/HEX \+4.3%/);
  assert.doesNotMatch(copied,/HEX −4.0%/);
}
Promise.all([report(false),report(true)]).then(()=>console.log('Report opens before whale data and ignores late results after closing'));
