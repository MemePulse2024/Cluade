const fs=require('fs'),rl=require('readline');const {batch}=require('./rpc.js');
const src=fs.readFileSync(__dirname+'/../../js/11b-contract-check.js','utf8');
const cut=src.slice(src.indexOf('const FEE_SWAP ='),src.indexOf('// One measurement is shared'));
const TOPIC_TRANSFER='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';const hexToBig=h=>h&&h!=='0x'?BigInt(h):0n;
const {tradeFee,usualFee}=new Function('TOPIC_TRANSFER','hexToBig',cut+';return {tradeFee,usualFee}')(TOPIC_TRANSFER,hexToBig);
(async()=>{const T=JSON.parse(fs.readFileSync('tokens.json')),P=new Map(JSON.parse(fs.readFileSync('spools.json')).map(p=>[p.a,p])),tx=new Map(T.map(t=>[t.t,{b:[],s:[]}]));
for await(const l of rl.createInterface({input:fs.createReadStream('logs.txt')})){const x=l.split(' ');if(x[3]!=='2')continue;const p=P.get(x[4]);if(!p)continue;const o0=BigInt('0x'+x[6].substr(128,64))>0n;for(const [t,buy] of [[p.t0,o0],[p.t1,!o0]]){const e=tx.get(t);const a=buy?e.b:e.s;a.push(x[5]);if(a.length>40)a.shift();}}
const need=[];for(const t of T){const e=tx.get(t.t);t.tx=[...new Set([...e.b.filter((_,i)=>i%4===0),...e.s.filter((_,i)=>i%4===0)])];need.push(...t.tx);}
const U=[...new Set(need)];console.log('receipts',U.length);const R=new Map();for(let i=0;i<U.length;i+=40){const r=await batch(U.slice(i,i+40).map(h=>({method:'eth_getTransactionReceipt',params:[h]})),40);r.forEach((x,j)=>R.set(U[i+j],x.result));}
for(const t of T){const f=usualFee(t.tx.map(h=>R.get(h)).filter(Boolean).map(r=>tradeFee(r.logs,t.t)));t.tax=f;delete t.tx;}
console.log('taxed:');for(const t of T)if(!t.tax||t.tax.buy>0||t.tax.sell>0)console.log(t.sym,t.t.slice(0,8),JSON.stringify(t.tax));fs.writeFileSync('tokens.json',JSON.stringify(T));})()
