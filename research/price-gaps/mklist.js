const fs=require('fs');const MIN=+process.argv[2]||3000;
const S=JSON.parse(fs.readFileSync('spools.json')),T=JSON.parse(fs.readFileSync('tokens.json')),u=new Map(T.map(t=>[t.t,t]));
const core=['0xa1077a294dde1b09bb078844df40758a5d0f9a27','0xefd766ccb38eaf1dfd701853bfce31359239f305','0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07','0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f','0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c','0x95b303987a60c71504d99aa1b13b4da07b0790ab','0x2b591e99afe9f32eaa6214f7b7629768c40eeb39','0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d','0x57fde0a71132198bbec939b98976993d8d89d225','0xf6f8db0aba00007681f8faf16a0fda1c9b030b11','0x6b175474e89094c44da98b954eedeac495271d0f'];
const F={'0x29ea7545def87022badc76323f373ea1e707c523':'b','0x1715a3e4a142d8b698131108995174f37aeba10d':'a','0x796fcbdc956b85797efe21145aa97599b7fb36a6':'L','0xe50dbdc88e87a2c92984d794bcf3d1d76f619c68':'M','0x5b9f077a77db37f3be0a5b5d31baeff4bc5c0bd7':'n','0x1f98431c8ad98523631ae4a59f267346ea31f984':'U','0xcfd33c867c9f031aadff7939cb8086ee5ae88c41':'N','0x3a0fa7884dd93f3cd234bbe2a0958ef04b05e13b':'m','0x271fd3bdbd6e56c16c8b32b9a72d635191c9eccf':'P'};
let f=S.filter(p=>{if(!F[p.f])return false;const a=p.r0*u.get(p.t0).usd,b=p.r1*u.get(p.t1).usd,k0=core.includes(p.t0),k1=core.includes(p.t1);if(!k0&&!k1)return false;const side=p.v===3?(a+b)/2:k0&&k1?Math.min(a,b):k0?a:b;return side>MIN;});
for(;;){const c={};for(const p of f)for(const t of [p.t0,p.t1])c[t]=(c[t]||0)+1;const g=f.filter(p=>[p.t0,p.t1].every(t=>core.includes(t)||c[t]>=2));if(g.length===f.length)break;f=g;}
const ex=[...new Set(f.flatMap(p=>[p.t0,p.t1]))].filter(t=>!core.includes(t)).sort((a,b)=>u.get(b).money-u.get(a).money);
const all=[...core,...ex];f.sort((a,b)=>all.indexOf(core.includes(a.t0)?a.t1:a.t0)-all.indexOf(core.includes(b.t0)?b.t1:b.t0)||(core.includes(b.t0)+core.includes(b.t1))-(core.includes(a.t0)+core.includes(a.t1)));
const A=n=>n.toString(36).padStart(2,'0');
const pools=f.map(p=>F[p.f]+A(all.indexOf(p.t0))+A(all.indexOf(p.t1))+(p.v===3?p.fee.toString(36):'')+':'+p.a.slice(2)).join(' ');
const toks=ex.map(t=>t.slice(2)+':'+u.get(t).dec+':'+u.get(t).sym).join('|');
fs.writeFileSync('list.json',JSON.stringify({toks,pools}));console.log(f.length,'v3',f.filter(p=>p.v===3).length,'tokens',all.length,ex.map(t=>u.get(t).sym+' '+t.slice(0,6)).join(', '),pools.length+toks.length,'bytes');
