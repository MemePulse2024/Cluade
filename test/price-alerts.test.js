// Checks which price alerts fire.
const assert = require("assert");
const { paDue } = require("../js/14c-price-alerts.js");
const ok = (m) => console.log("  ✔ " + m);
const list = [
  { id: 1, t: "a", dir: "above", usd: 1.0 }, { id: 2, t: "a", dir: "below", usd: 0.5 },
  { id: 3, t: "b", dir: "below", usd: 2.0 }, { id: 4, t: "b", dir: "above", usd: 3.0, firedAt: 1 },
];
const ids = (px) => paDue(list, (t) => px[t] || 0).map((a) => a.id).join(",");
assert.strictEqual(ids({ a: 0.8, b: 2.5 }), ""); ok("nothing rings between the lines");
assert.strictEqual(ids({ a: 1.0, b: 2.5 }), "1"); ok("'above' rings when the price reaches the line");
assert.strictEqual(ids({ a: 0.49, b: 1.99 }), "2,3"); ok("'below' rings when the price falls to the line");
assert.strictEqual(ids({ a: 0, b: 0 }), ""); ok("no price (or a stale one) never rings");
assert.strictEqual(ids({ a: 0.8, b: 3.5 }), ""); ok("an alert that already rang doesn't ring again");
console.log("price-alerts: all checks passed");

const vm=require('node:vm'), src=require('node:fs').readFileSync('js/14c-price-alerts.js','utf8');
let saved, px=1;
const ctx=vm.createContext({localStorage:{getItem:()=>saved,setItem:(_,s)=>saved=s},
  paRenderButton(){},paRender(){},showToast(){},paFresh:()=>px});
vm.runInContext(src.slice(src.indexOf('const PA_KEY'),src.indexOf('const paFmt'))+';this.model=pa;',ctx);
const alertRow={t:'a',dir:'above',usd:2};
ctx.model.list=Array.from({length:50},(_,i)=>({...alertRow,id:'row'+i,firedAt:i<30?0:i}));
ctx.paSave(); ctx.paLoad();
assert.equal(ctx.model.list.length,40);
assert.equal(ctx.model.list[0].id,'row0');
ctx.paRearm('row49');
assert.equal(ctx.model.list.at(-1).firedAt,49);
ctx.model.list.shift(); px=3;
ctx.paRearm('row49');
assert.equal(ctx.model.list.at(-1).firedAt,49);
px=1; ctx.paRearm('row49'); ctx.paLoad();
assert.equal(ctx.model.list.filter(x=>!x.firedAt).length,30);
assert.ok(!ctx.model.list.some(x=>x.id==='row49'));
// a price typed in PLS: PLSX at $0.000003, PLS at $0.0000046, so 0.70 PLS is $0.00000322
const { paPlsGuess } = require("../js/14c-price-alerts.js");
assert.deepStrictEqual(paPlsGuess(0.7, 0.000003, 0.0000046, false), { usd: 0.00000322 });
assert.strictEqual(paPlsGuess(0.0000045, 0.000003, 0.0000046, false), null);               // a normal dollar target
assert.strictEqual(paPlsGuess(0.0002, 0.000003, 0.0000046, false), null);                  // hopeful, but could ring one day
assert.deepStrictEqual(paPlsGuess(9999, 0.000003, 0.0000046, false), { usd: 0 });          // not a likely PLS price either
assert.deepStrictEqual(paPlsGuess(1, 0.0000046, 0.0000046, true), { usd: 0 });             // PLS itself is never "1 PLS"
assert.strictEqual(paPlsGuess(0.7, 0, 0.0000046, false), null);                            // no price yet: nothing to compare with
ok("a target typed in PLS is caught, and offered in dollars");
