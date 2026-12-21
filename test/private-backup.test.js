const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const src=fs.readFileSync('js/14-positions-alerts.js','utf8');
const privateKeys=['league_session','alert_device','brain_device','pro_cg_key','pro_sg_urls','welcome','future_key'].map(k=>'pulsesignal_'+k);
const trades='pulsesignal_pro_trade_log';
const items=new Map([...privateKeys,trades].map(k=>[k,'local']));
let reloads=0;
const ctx=vm.createContext({
  localStorage:{getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v)},
  confirm:()=>true, showToast(){}, setTimeout(){reloads++;}
});
vm.runInContext(src.slice(src.indexOf('const BACKUP_KEYS'),src.indexOf('// ---------- settings card')),ctx);
const j=JSON.parse(ctx.makeBackup());
assert.deepEqual(j.data,{[trades]:'local'});
for(const k of [...privateKeys,trades]) j.data[k]='other';
ctx.confirm=()=>false;
assert.equal(ctx.restoreFrom(JSON.stringify(j)),false);
assert.equal(items.get(trades),'local');
ctx.confirm=()=>true;
assert.equal(ctx.restoreFrom(JSON.stringify(j)),true);
assert.equal(items.get(trades),'other');
for(const k of privateKeys) assert.equal(items.get(k),'local');
j.data[trades]='replacement'; j.data.pulsesignal_view='full';
ctx.localStorage.setItem=(k,v)=>{if(k==='pulsesignal_view') throw Error('full'); items.set(k,v)};
assert.equal(ctx.restoreFrom(JSON.stringify(j)),false);
assert.equal(reloads,1);
assert.equal(items.get(trades),'other');
ctx.localStorage.getItem=()=>{throw Error('blocked')};
assert.equal(ctx.makeBackup(),null);
