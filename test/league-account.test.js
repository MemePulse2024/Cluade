const vm = require('node:vm'), fs = require('node:fs'), assert = require('node:assert/strict');
const src = fs.readFileSync('js/23-league.js','utf8');
const league = {trades:[]};
const ctx = vm.createContext({league, LG_START:10000, LG_COST:.0059, LG_TOKENS:['a','b'],
  getLivePriceUsd:t=>t==='a'?20:0, priceAgeOk:()=>true,
  lgOn:()=>true, lgSeason:()=> '2026-12', renderLeague:()=>{}, lastCompletedDay:()=> '2026-12-20'});
vm.runInContext(src.slice(src.indexOf('function lgSaveSession'),src.indexOf('async function lgJoin')),ctx);
const buy=(qty,price)=>({token:'a',side:'buy',qty,amount:qty*price,cash_delta:-qty*price});
const sell=qty=>({token:'a',side:'sell',qty,cash_delta:qty*15});
league.trades=[buy(5,20),sell(10),buy(10,10)];
let p=ctx.lgPortfolio();
assert.equal(p.value,10050);
assert.ok(Math.abs(p.rows[0].pl+.59)<1e-8);
league.trades=[buy(5,20),sell(5),buy(10,10)];
assert.ok(Math.abs(ctx.lgPortfolio().rows[0].pl-(20*.9941/15-1)*100)<1e-8);
ctx.priceAgeOk=()=>false;
assert.equal(ctx.lgPortfolio().value,null);
assert.equal(ctx.lgPortfolio().rows[0].pl,null);
ctx.priceAgeOk=()=>true;
league.trades.unshift({...buy(2,10),token:'b'});
assert.equal(ctx.lgPortfolio().ret,null);
assert.equal(ctx.lgPortfolio().cash,9855);
