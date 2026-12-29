const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const tabs = ['trade','markets','signals','wallet'].map(name=>({
  getAttribute:()=>name, classList:{toggle(){}},
  setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];}
}));
const c=vm.createContext({document:{body:{dataset:{mtab:'trade'}},querySelectorAll:()=>tabs},requestAnimationFrame:()=>{},refreshPairSignal:()=>{},walletWake:()=>{}});
const s=fs.readFileSync('js/19-bootstrap.js','utf8');
vm.runInContext(s.slice(s.indexOf('const TABS ='),s.indexOf('function openSheet')),c);
for (const tab of tabs) {
  c.setMobileTab(tab.getAttribute(),true);
  assert.deepEqual(tabs.filter(b=>b['aria-current']==='page'),[tab]);
}
console.log('Navigation announces exactly one current section per bar');
