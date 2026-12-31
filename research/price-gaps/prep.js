const fs=require('fs'),rl=require('readline');const {mc}=require('./mc.js');const B=JSON.parse(require('fs').readFileSync('range.json')).end;
const P=new Map(JSON.parse(fs.readFileSync('meta.json')).map(p=>[p.a,p]));
const W='0xa1077a294dde1b09bb078844df40758a5d0f9a27';
(async()=>{const g={};const h=(s,i)=>Number(BigInt('0x'+s.substr(i*64,64)));
for await(const l of rl.createInterface({input:fs.createReadStream('logs.txt')})){const x=l.split(' ');const p=P.get(x[4]);if(!p)continue;const d=x[6];
 if(x[3]==='y'){p.r0=h(d,0);p.r1=h(d,1);}
 else if(x[3]==='2'){const i0=h(d,0),i1=h(d,1),o0=h(d,2),o1=h(d,3);let k;if(i0>0&&i1===0&&o1>0&&o0===0)k=o1*(p.r0-i0)/(i0*p.r1);else if(i1>0&&i0===0&&o0>0&&o1===0)k=o0*(p.r1-i1)/(i1*p.r0);if(k>0&&i0+i1>1e7&&o0+o1>1e7){(g[p.f]=g[p.f]||[]).push(k);}}
 else {p.sq=h(d,2);p.L=h(d,3);p.tick=Number(BigInt.asIntN(24,BigInt('0x'+d.substr(4*64,64))));}
}
for(const [f,a] of Object.entries(g)){a.sort((x,y)=>x-y);const c={};for(const k of a){const q=k.toFixed(4);c[q]=(c[q]||0)+1;}const top=Object.entries(c).sort((x,y)=>y[1]-x[1]).slice(0,3);if(a.length>=20)console.log(f,a.length,'max',a[a.length-1].toFixed(5),'p99',a[Math.floor(a.length*.99)].toFixed(5),top.map(t=>t.join('x')).join(' '));}
fs.writeFileSync('state_end.json',JSON.stringify([...P.values()]));
})()
