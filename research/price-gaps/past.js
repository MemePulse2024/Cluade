const fs=require('fs');const G=require('./app.js');const {batch}=require('./rpc.js');(async()=>{const L=G.pgList(),by=new Map(L.pools.map(p=>[p.a,p]));
const A=JSON.parse(fs.readFileSync('arbs.json')).filter(x=>x.lag>=1&&x.n<=3&&x.usd>0.8&&G.PG_START.includes(x.pos)&&new Set(x.pools).size===x.n&&x.pools.every(p=>by.has(p))).sort((a,b)=>b.usd-a.usd);console.log('candidates',A.length);
const pick=[...A.slice(0,7),...A.filter(x=>x.pools.some(p=>by.get(p).v3)).slice(0,6)];const out=[];
for(const x of [...new Set(pick)]){const [r]=await batch([{method:'eth_getTransactionReceipt',params:[x.tx]}]);const sw=r.result.logs.filter(l=>x.pools.includes(l.address.toLowerCase())&&/^0x(d78ad|c42079|19b47)/.test(l.topics[0]));
 const pools=x.pools.map(p=>by.get(p));const at=await G.pgRead(pools,x.b-1);if(!at){console.log('no read');continue;}
 const loops=G.pgLoops(pools).filter(l=>l.start===x.pos&&l.hops.length===x.n);const usd=L.toks;
 // real in: per pool amounts
 const flow=new Map();for(const l of sw){const d=l.data.slice(2),w=i=>BigInt('0x'+d.substr(i*64,64));const v2=l.topics[0].startsWith('0xd78');const d0=v2?w(0)-w(2):BigInt.asIntN(256,w(0)),d1=v2?w(1)-w(3):BigInt.asIntN(256,w(1));flow.set(l.address.toLowerCase(),[Number(d0),Number(d1)]);}
 const loop=loops.find(l=>l.hops.every(h=>{const f=flow.get(h.p.a);return f&&(h.z?f[0]>0:f[1]>0);}));if(!loop){console.log(x.tx.slice(0,12),'direction not found',loops.length);continue;}
 await G.pgSteps(loop.hops,x.b-1);const f0=flow.get(loop.hops[0].p.a),inn=loop.hops[0].z?f0[0]:f0[1],hl=loop.hops[x.n-1],fl=flow.get(hl.p.a),ret=-(hl.z?fl[1]:fl[0]);
 const u=(x.pos===G.PG_PLS?4.655e-24:10**-L.toks.get(x.pos).dec),mine=G.pgGo(loop,inn),best=G.pgBest(loop,null,u,0);
 console.log(x.tx,'block',x.b,'lag',x.lag,loop.hops.map(h=>h.p.dex+(h.p.v3?'*':'')).join(' > '),'| really put in $'+(inn*u).toFixed(2),'made $'+((ret-inn)*u).toFixed(4),'| ours same size $'+(mine==null?'null':((mine-inn)*u).toFixed(4)),'| ours best $'+best.left.toFixed(4),'on $'+best.size.toFixed(2),best.cap?'cap':'');out.push({tx:x.tx,b:x.b,start:x.pos,inn,ret,u,hops:loop.hops.map(h=>({z:h.z,out:h.out,inn:h.inn,p:JSON.parse(JSON.stringify(h.p))})),mine,best});}
fs.writeFileSync('past.json',JSON.stringify(out));})()
