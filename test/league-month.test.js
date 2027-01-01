// What a League player sees when the month changes, in the trade list, and after moving to a wallet. Made-up players, no network.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),read=f=>fs.readFileSync(__dirname+'/../js/'+f,'utf8');
const store=new Map(),localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
let now=Date.UTC(2027,0,1,0,5); class Clock extends Date{constructor(...a){a.length?super(...a):super(now);}static now(){return now;}}
const ctx=vm.createContext({Date:Clock,localStorage,sessionStorage:localStorage,PLS_NATIVE:'a',PLSX_ADDR:'b',HEX_ADDR:'c',INC_ADDR:'d',EHEX_ADDR:'e',PRVX_ADDR:'f',PUBLIC_LAUNCH:true,
  formatPrice:String,getTokenMeta:t=>({symbol:t.toUpperCase()}),formatCompactUnits:String,tokenLogoHtml:()=>'',lgVisitHtml:()=>'',ico:()=>'',psSite:()=>'garage369.win',tsWord:()=>'',getLivePriceUsd:()=>2,priceAgeOk:()=>true,lastCompletedDay:()=>''});
vm.runInContext(read('23-league.js')+read('23b-league-duels.js').split("if (typeof document !== 'undefined')")[0]+';this.state=league;this.dk=duelKey',ctx);
const L=ctx.state,ME='1'.repeat(8)+'-1111-4111-8111-'+'1'.repeat(12),OLD=ME.replace(/1/g,'2'),PAL=ME.replace(/1/g,'3');
const row=(player,o={})=>({season:'2026-12',player,name:'Made_Up',equity:10420,return_pct:4.2,max_dd_pct:6,trades:12,score:1.2,ranked:true,rank:1,is_bot:false,badges:['gold','beat_robot'],curve:[[1796083200,10000],[1798754400,10420]],updated_at:'2026-12-31T23:41:00Z',...o});
Object.assign(L,{me:{id:ME,name:'Made_Up'},session:{uid:ME},trades:[],loaded:true,season:'2027-01',last:row(ME),lastN:3,seasons:['2027-01','2026-12']});

// five past midnight on 1 January 2027: the scorer hasn't run since the month ended, so nobody is told a final place
let h=ctx.lgTradeView();
assert.match(h,/December 2026 is over\..*final scores arrive within about an hour/); assert.doesNotMatch(h,/You finished|Share your month|final table/); assert.match(h,/holdings are cleared.*\$10,000 of pretend money.*December result is kept/s);
Object.assign(L,{view:'2026-12',board:[row(ME)],boardAt:now}); assert.doesNotMatch(ctx.lgBoardView(),/Final table/); assert.match(ctx.lgBoardView(),/December 2026 is over/);
// after the first run of the new month it is final
now=Date.UTC(2027,0,1,0,45); L.last=row(ME,{updated_at:'2027-01-01T00:41:00Z'}); L.board=[L.last];
assert.match(ctx.lgBoardView(),/Final table for December 2026/); L.view=''; L.board=[]; h=ctx.lgTradeView(); assert.match(h,/You finished <b>#1 of 3<\/b>/); assert.match(h,/Share your month/); assert.match(h,/See the final table/);
// Autopilot carries on into the new month by itself, and says when
L.ap={is_on:true,tokens:['a']}; assert.match(ctx.lgTradeView(),/Autopilot is on\..*starts the month by itself/s); L.ap=null; assert.match(ctx.lgTradeView(),/Make your first trade/);

// the first week fills the chart; later it is the whole month; an old month is always whole
const line=[{curve:[[Date.UTC(2027,0,1)/1000,10000],[Date.UTC(2027,0,1,12)/1000,10100]],col:'#fff',label:'You',me:true}];
assert.match(ctx.lgMonthChart(line),/7 Jan/); now=Date.UTC(2027,0,9); assert.match(ctx.lgMonthChart(line),/end of Jan/); now=Date.UTC(2027,0,1,0,45); assert.match(ctx.lgMonthChart(line,'2026-12'),/end of Dec/);

// sales: pretend dollars and the result after both costs, from the checked price when there is one; every trade can be seen
const C=.0059,t=(id,side,amount,price,o={})=>({id,token:'c',side,amount,price,qty:1,cash_delta:0,ts:'2027-01-01T00:0'+id%10+':00Z',checked_price:price,source:'you',...o});
L.trades=[t(3,'sell',1,3,{checked_price:null}),t(2,'sell',.5,3,{checked_price:2.5}),t(1,'buy',1000,2)];
const s=[...ctx.lgSales(L.trades).values()]; const q=1000*(1-C)/2;
assert.ok(Math.abs(s[0].usd-q/2*2.5*(1-C))<1e-9&&Math.abs(s[0].pct-((1-C)**2*1.25-1)*100)<1e-9); assert.ok(Math.abs(s[1].usd-q/2*3*(1-C))<1e-9);
h=ctx.lgHistory(); assert.match(h,/Sell 100% C \$741\.\d\d <span class="ok">\+48\.2/); assert.match(h,/One trade was scored at a different price/);
L.trades=Array.from({length:20},(_,i)=>t(20-i,'buy',10,2)); assert.match(ctx.lgHistory(),/Show all 20 trades/); L.allTrades=true; assert.equal(ctx.lgHistory().match(/Buy C/g).length,20); L.allTrades=false;

// a browser whose player moved away says so, only for that login
assert.equal(ctx.lgWas('x',null),''); ctx.lgWas('x',{name:'Made_Up'}); assert.equal(ctx.lgWas('x',null),'Made_Up'); assert.equal(ctx.lgWas('y',null),'');

(async()=>{ // the player's id changes when the account moves to a wallet: duels follow and don't show twice
  const start=Date.UTC(2027,0,1)/1000,d=(a,b,an,bn)=>({a,b,an,bn,start,season:'2027-01'}),K='pulsesignal_duels',get=()=>JSON.parse(store.get(K));
  store.set(K,JSON.stringify([d(OLD,PAL,'Made_Up','Pal_1'),d(PAL,ME.replace(/1/g,'4'),'Pal_1','Pal_4')])); ctx.duelMoved(OLD,ME); assert.deepEqual(get().map(x=>x.a),[ME,PAL]);
  // another duel from the same minute (both start on the 1st) stays; the one under the old id is replaced
  store.set(K,JSON.stringify([d(OLD,PAL,'Made_Up','Pal_1'),d(ME,ME.replace(/1/g,'4'),'Made_Up','Pal_4')]));
  ctx.lgApi=async()=>[d(ME,PAL,'Made_Up','Pal_1')]; await ctx.duelSync(); assert.deepEqual(get().map(x=>[x.a,x.bn]).sort(),[[ME,'Pal_1'],[ME,'Pal_4']]);
  // pretend money is said on top of every tab and on both shared pictures
  assert.match(read('23-league.js'),/how-intro"><b class="lg-pretend">Pretend money<\/b>/); for(const f of ['23b-league-duels.js','23c-season-recap.js'])assert.match(read(f),/'PRETEND MONEY'/); assert.match(fs.readFileSync(__dirname+'/../css/look-clean.css','utf8'),/#league-modal \.how-intro \{ display: block/);
  console.log('League month change, trade list, moved accounts and pretend-money labels are right');
})().catch(e=>{console.error(e);process.exitCode=1});
