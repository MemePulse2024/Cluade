const assert = require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const marks=Object.fromEntries(Array.from({length:5000},(_,i)=>['tx'+i,'ignore']));
let fail=false, saved;
const ctx=vm.createContext({showToast(){},localStorage:{
  getItem:key=>key.endsWith('wallet_sync')?JSON.stringify({marks}):null,
  setItem(k,data){if(fail)throw Error();saved=JSON.parse(data);}
}});
vm.runInContext(fs.readFileSync('js/12-wallet.js','utf8'),ctx);
assert.equal(ctx.storeWalletMark('extra','trade'),false);
assert.equal(ctx.storeWalletMark('tx0','trade'),true);
assert.equal(saved.marks.tx0,'trade');
assert.equal(Object.keys(saved.marks).length,5000);
fail=true;
assert.equal(ctx.storeWalletMark('tx0','ignore'),false);
assert.equal(vm.runInContext('walletSync.marks.tx0',ctx),'trade');
console.log('Mark limits and storage failure preserve previous decisions');
