const fs=require('fs');const {mc}=require('./mc.js');const B=JSON.parse(require('fs').readFileSync('range.json')).end;
(async()=>{const m={};for(const l of fs.readFileSync('pools.txt','utf8').trim().split('\n')){const [n,a,k]=l.trim().split(/\s+/);const p=m[a]||(m[a]={a,v:0,n:0});if(k==='2')p.v=2;if(k==='3')p.v=3;if(k!=='y')p.n+=+n;}
const P=Object.values(m).filter(p=>p.v&&(p.n>=2));const ad=h=>h&&h.length>=66?'0x'+h.slice(26,66):null;const t=Date.now();
const r=await mc(P.flatMap(p=>[[p.a,'0x0dfe1681'],[p.a,'0xd21220a7'],[p.a,'0xc45a0155']]),B,1500);console.log((Date.now()-t)/1e3,'s');
P.forEach((p,i)=>{p.t0=ad(r[i*3]);p.t1=ad(r[i*3+1]);p.f=ad(r[i*3+2]);});
const V=P.filter(p=>p.v===3),q=await mc(V.flatMap(p=>[[p.a,'0xddca3f43'],[p.a,'0xd0c93a7c'],[p.a,'0xe76c01e4'],[p.a,'0x3850c7bd']]),B,1000);
V.forEach((p,i)=>{const [f,s,g,z]=q.slice(4*i,4*i+4);p.fee=f&&f.length>2?Number(f):null;p.ts=s&&s.length>2?Number(BigInt(s)):null;p.gs=g&&g.length>2?g:null;p.s0=z&&z.length>2?z.length:0;});
fs.writeFileSync('meta.json',JSON.stringify(P));
const by={};for(const p of P){const k=p.f+' v'+p.v;const x=(by[k]=by[k]||{pools:0,swaps:0,ex:p.a,fees:{}});x.pools++;x.swaps+=p.n;if(p.v===3){const e=(p.fee??'nofee')+'/'+p.ts+(p.gs?'alg':'')+'/s0:'+p.s0;x.fees[e]=(x.fees[e]||0)+1;}}
console.log(P.length);for(const [k,v] of Object.entries(by).sort((a,b)=>b[1].swaps-a[1].swaps).slice(0,45))console.log(k,v.pools,v.swaps,v.ex,JSON.stringify(v.fees).slice(0,300));
const T=[...new Set(P.flatMap(p=>[p.t0,p.t1]).filter(Boolean))];console.log('tokens',T.length);
const d=await mc(T.flatMap(t=>[[t,'0x313ce567'],[t,'0x95d89b41']]),B,1000);
const str=h=>{try{const b=Buffer.from(h.slice(2),'hex');if(b.length>=96){const n=Number(BigInt('0x'+b.slice(32,64).toString('hex')));return b.slice(64,64+n).toString()}return b.toString().replace(/\0/g,'')}catch(e){return '?'}};
fs.writeFileSync('tok.json',JSON.stringify(Object.fromEntries(T.map((t,i)=>[t,{dec:d[2*i]&&d[2*i].length===66?Number(d[2*i]):18,sym:str(d[2*i+1]||'0x')}]))));console.log((Date.now()-t)/1e3,'s');
})()
