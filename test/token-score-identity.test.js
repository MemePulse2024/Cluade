const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const src=fs.readFileSync('js/26-ui.js','utf8');
const ctx=vm.createContext({ DEFAULT_TOKENS:[{address:'Real',symbol:'HEX'}],
  getTokenMeta:()=>({symbol:'HEX'}),lastCompletedDay:()=> 'today',
  tsc:{days:{prior:{HEX:{score:.8}},today:{HEX:{score:0}}}} });
vm.runInContext(src.slice(src.indexOf('function officialTokenScore'),src.indexOf('function renderTokSignal')),ctx);
assert.equal(ctx.officialTokenScore('copy'),null);
assert.equal(ctx.officialTokenScore('real'),0);
for(const bad of [null,undefined,1.5,Infinity]) {
  ctx.tsc.days.today.HEX.score=bad;
  assert.equal(ctx.officialTokenScore('real'),null);
}
delete ctx.tsc.days.today;
assert.equal(ctx.officialTokenScore('real'),null);
