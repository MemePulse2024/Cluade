const fs=require('fs');const {batch}=require('./rpc.js');const A=__dirname+'/../../js/';
global.sleep=ms=>new Promise(r=>setTimeout(r,ms));global.cleanLabel=(v,max=16)=>String(v||'').replace(/[^\p{L}\p{N} ._$+\-]/gu,'').slice(0,max)||'?';global.forkLabel=require(A+'02d-fork-copies.js').forkLabel;
global.stat={calls:0,up:0,down:0};global.rpcBatch=async calls=>{stat.calls++;stat.up+=JSON.stringify(calls).length;const r=await batch(calls,100);stat.down+=JSON.stringify(r).length;return r.map(x=>x?.result??null);};
Object.assign(global,require(A+'11c-sell-check.js'));
module.exports={...require(A+'lazy-price-gaps.js')};
