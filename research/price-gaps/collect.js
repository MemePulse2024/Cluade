const fs=require('fs');const {one,batch}=require('./rpc.js');
const V2S='0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822',V3S='0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67',CK='0x19b47279256b2a23a1665c810c8d55a1758940ee09377d4f8d26497a3577dc83',SYNC='0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1';
const K={[SYNC]:'y',[V2S]:'2',[V3S]:'3',[CK]:'3'};
(async()=>{const end=Number(process.argv[2]||await one('eth_blockNumber',[])-3),start=end-8640;fs.writeFileSync('range.json',JSON.stringify({start,end}));
const f=fs.openSync('logs.txt','w');let n=0;const t=Date.now();
async function get(a,b){try{return await one('eth_getLogs',[{topics:[[SYNC,V2S,V3S,CK]],fromBlock:'0x'+a.toString(16),toBlock:'0x'+b.toString(16)}]);}catch(e){if(a===b)throw e;const m=(a+b)>>1;return [...await get(a,m),...await get(m+1,b)];}}
for(let a=start;a<=end;a+=200){const b=Math.min(end,a+199);const l=await get(a,b);
 l.sort((x,y)=>Number(x.blockNumber)-Number(y.blockNumber)||Number(x.logIndex)-Number(y.logIndex));
 fs.writeSync(f,l.map(x=>[Number(x.blockNumber),Number(x.transactionIndex),Number(x.logIndex),K[x.topics[0]],x.address.toLowerCase(),x.transactionHash,x.data.slice(2).replace(/^0+(?=.)/,m=>m),(x.topics[1]||'').slice(26),(x.topics[2]||'').slice(26)].join(' ')).join('\n')+'\n');n+=l.length;}
console.log('done',n,(Date.now()-t)/1000,'s');})()
