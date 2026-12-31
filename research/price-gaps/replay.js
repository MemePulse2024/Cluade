const fs=require('fs'),rl=require('readline');const {mc}=require('./mc.js');const {start:START,end:B}=JSON.parse(require('fs').readFileSync('range.json'));
const W='0xa1077a294dde1b09bb078844df40758a5d0f9a27',DAI='0xefd766ccb38eaf1dfd701853bfce31359239f305',USDC='0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07',USDT='0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f';
const FK={'0x29ea7545def87022badc76323f373ea1e707c523':.9971,'0x1715a3e4a142d8b698131108995174f37aeba10d':.9971,'0x5b9f077a77db37f3be0a5b5d31baeff4bc5c0bd7':.9971,'0x3a0fa7884dd93f3cd234bbe2a0958ef04b05e13b':.9975,'0xd56b9f53a1caf0a6b66b209a54dae5c5d40de622':.9975,'0x696708db871b77355d6c2be7290b27cf0bb9b24b':.9975,'0xa024e4574406bef89e624c75758c700b5bed27c7':.9975,'0x556f4c3aaa6c6b76e1bba0409d99d4a483b29997':.9971,'0x3c75cb212e3a70c407c05be35ae4f12e2195e6e6':.9971,'0xbb263590f55d891b885d077c224275de4f414e8b':.998,'0xbee82c502ec48a962510aa4505595259c3ba631f':.9972,'0x525cb578f421d50fe6f531028487535d07b0ab56':.9971,'0x0a0a2aa42d96e840cc6e3ca7556c300a7005fa0e':.99,'0xb19b28dd610a6030e6e48904147c5e25610b2c4b':.9898,'0x91fae1bc94a9793708fbc66adcb59087c46dee10':.999,'0xb338db3b4af779f369d7f6cdbd73d5b79e3454d3':.9971,'0x1b1fcffdd7de9202ec24a41265b7f02ae2e2619d':.9971,'0x1097053fd2ea711dad45caccc45eff7548fcb362':.9975};
const MINSIDE=+process.env.SIDE||300,GAS=300000*6.5e14*4.655e-24; // $ per 3e5 gas
const ad=a=>a.slice(2).padStart(64,'0'),wd=(s,i)=>Number(BigInt('0x'+(s.substr(i*64,64)||'0')));
(async()=>{
const T=JSON.parse(fs.readFileSync('tokens.json')).filter(t=>process.env.ALL||t.tax&&!(t.tax.buy>0)&&!(t.tax.sell>0)||t.t===W),ti=new Map(T.map((t,i)=>[t.t,i]));const usd=T.map(t=>t.usd);
let P=JSON.parse(fs.readFileSync('state_end.json')).filter(p=>ti.has(p.t0)&&ti.has(p.t1)&&!(p.v===3&&p.fee===null&&!p.gs));
// sizes at end
{const v3=P.filter(p=>p.v===3),b=await mc(v3.flatMap(p=>[[p.t0,'0x70a08231'+ad(p.a)],[p.t1,'0x70a08231'+ad(p.a)]]),B,800);v3.forEach((p,i)=>{p.r0=Number(b[2*i]||0);p.r1=Number(b[2*i+1]||0);});}
P=P.filter(p=>Math.min(p.r0*usd[ti.get(p.t0)],p.v===3?1e18:p.r1*usd[ti.get(p.t1)])>MINSIDE||(p.v===3&&p.r0*usd[ti.get(p.t0)]+p.r1*usd[ti.get(p.t1)]>2*MINSIDE));
const alg=P.filter(p=>p.gs);// start state
const s=await mc(P.flatMap(p=>p.v===2?[[p.a,'0x0902f1ac'],[p.a,'0x0902f1ac']]:[[p.a,p.gs?'0xe76c01e4':'0x3850c7bd'],[p.a,'0x1a686502']]),START-1,600);
P.forEach((p,i)=>{p.i=i;p.a0=ti.get(p.t0);p.a1=ti.get(p.t1);p.ok=false;const x=s[2*i],l=s[2*i+1];if(p.v===2){p.g=FK[p.f]||.997;if(x&&x.length>130){p.X=wd(x.slice(2),0);p.Y=wd(x.slice(2),1);p.ok=p.X>0&&p.Y>0;}}
 else {p.g=1-(p.fee||(p.gs?wd(p.gs.slice(2),2):0))/1e6;if(x&&l&&x.length>130){set3(p,wd(x.slice(2),0),wd(l.slice(2),0));}}});
function set3(p,sq,L){const r=sq/2**96;p.sr=r;p.L=L;p.ok=r>0&&L>0;p.X=L/r;p.Y=L*r;const lg=Math.log(r)*2/Math.log(1.0001),lo=Math.floor(lg/p.ts+1e-9)*p.ts;p.c0=L*(1/Math.pow(1.0001,lo/2)-1/r);p.c1=L*(Math.pow(1.0001,(lo+p.ts)/2)-r);}
console.log('pools',P.length,'v3',P.filter(p=>p.v===3).length,'alg',alg.length,'tokens',T.length);
// cycles
const pair=new Map(),key=(a,b)=>a<b?a+'_'+b:b+'_'+a;for(const p of P){const k=key(p.a0,p.a1);if(!pair.has(k))pair.set(k,[]);pair.get(k).push(p);}
const rank=new Map([W,DAI,USDC,USDT].map((t,i)=>[ti.get(t),i]));const rk=t=>rank.has(t)?rank.get(t):10+t;
const C=[];const add=(h,st)=>{C.push({h,st});};
for(const [k,ps] of pair){if(ps.length<2)continue;const [a,b]=k.split('_').map(Number),st=rk(a)<rk(b)?a:b,o=st===a?b:a;for(const p of ps)for(const q of ps)if(p!==q)add([[p,st===p.a0],[q,o===q.a0]],st);}
const n2=C.length;const nb=T.map(()=>new Set());for(const k of pair.keys()){const [a,b]=k.split('_').map(Number);nb[a].add(b);nb[b].add(a);}
for(let a=0;a<T.length;a++)for(const b of nb[a])if(b!==a)for(const c of nb[b])if(c!==a&&nb[c].has(a)&&rk(a)<rk(b)&&rk(a)<rk(c)){for(const p of pair.get(key(a,b)))for(const q of pair.get(key(b,c)))for(const r of pair.get(key(c,a)))add([[p,a===p.a0],[q,b===q.a0],[r,c===r.a0]],a);}
console.log('cycles',C.length,'two-pool',n2);
for(const p of P)p.cy=[];C.forEach((c,i)=>{c.i=i;c.v=0;for(const [p] of c.h)p.cy.push(i);c.toks=[...new Set(c.h.flatMap(([p])=>[p.a0,p.a1]))];});
function ev(c){let A=1,Bb=1,Cc=0;for(const [p,z] of c.h){if(!p.ok)return 0;const X=z?p.X:p.Y,Y=z?p.Y:p.X,g=p.g;const A2=g*Y,B2=X,C2=g;Cc=B2*Cc+C2*A;A*=A2;Bb*=B2;}
 if(!(A>Bb))return 0;let x=(Math.sqrt(A)*Math.sqrt(Bb)-Bb)/Cc;
 // caps
 let o=x,sc=1;let a=1,b=1,cc=0;for(const [p,z] of c.h){if(p.v===3){const cap=(z?p.c0:p.c1)/p.g;/* max input here */ // invert prefix: o=a x/(b+cc x) <=cap -> x<= b cap/(a-cc cap)
   const d=a-cc*cap;if(d>0){const xm=b*cap/d;if(xm<x)x=xm;}}
  const X=z?p.X:p.Y,Y=z?p.Y:p.X,g=p.g;cc=X*cc+g*a;a*=g*Y;b*=X;}
 const out=A*x/(Bb+Cc*x);c.x=x;c.raw=A/Bb;return (out-x)*usd[c.st]-(BF[globalThis.CB]+6e13)*165000*c.h.length*4.655e-24;}
module.exports={};
const by=new Map(P.map(p=>[p.a,p]));const act=new Set();const BF=JSON.parse(fs.readFileSync('basefee.json'));let GN=0;const TH=[0.01,0.1,1,5,20,100];
const best=[];// per block global best
const ep=TH.map(()=>({cur:new Map(),list:[]}));// per token episodes
const gl=TH.map(()=>({on:0,list:[],blocks:0}));
const tb=T.map(()=>TH.map(()=>0));const tops=[];
let touched=new Set(),cur=START,first=true;
function endBlock(b){globalThis.CB=b;const cs=new Set();for(const p of touched)for(const i of p.cy)cs.add(i);touched.clear();
 if(first){for(const c of C)cs.add(c.i);first=false;}
 for(const i of cs){const c=C[i];const v=ev(c);c.v=v;if(v>TH[0])act.add(i);else act.delete(i);}
 let bv=0,bc=null;const tv=new Map();for(const i of act){const c=C[i];if(c.v>bv){bv=c.v;bc=c;}for(const t of c.toks){const o=tv.get(t);if(!o||o.v<c.v)tv.set(t,c);}}
 best.push([b,bv,bc?bc.i:-1,act.size]);
 TH.forEach((th,k)=>{const E=ep[k];for(const [t,c] of tv)if(c.v>th){tb[t][k]++;const o=E.cur.get(t);if(!o)E.cur.set(t,{t,b,max:c.v,c:c.i});else if(c.v>o.max){o.max=c.v;o.c=c.i;}}
  for(const [t,o] of E.cur){const c=tv.get(t);if(!c||c.v<=th){E.list.push({...o,n:b-o.b});E.cur.delete(t);}}
  const G=gl[k];if(bv>th){G.blocks++;if(!G.on){G.on={b,max:bv,c:bc.i};}else if(bv>G.on.max){G.on.max=bv;G.on.c=bc.i;}}else if(G.on){G.list.push({...G.on,n:b-G.on.b});G.on=0;}});
}
for await(const l of rl.createInterface({input:fs.createReadStream('logs.txt')})){const sp=l.indexOf(' '),b=+l.slice(0,sp);while(b>cur){endBlock(cur);cur++;}
 const x=l.split(' '),p=by.get(x[4]);if(!p||x[3]==='2')continue;if(x[3]==='y'){p.X=wd(x[6],0);p.Y=wd(x[6],1);p.ok=p.X>0&&p.Y>0;}else set3(p,wd(x[6],2),wd(x[6],3));touched.add(p);}
endBlock(cur);
const med=a=>{a=[...a].sort((x,y)=>x-y);return a.length?a[a.length>>1]:0},pc=(a,q)=>{a=[...a].sort((x,y)=>x-y);return a.length?a[Math.floor(a.length*q)]:0};
console.log('blocks',best.length,'gas$',GAS);
TH.forEach((th,k)=>{const G=gl[k],L=G.list;console.log('ANY gap >$'+th,'blocks with one',(G.blocks/best.length*100).toFixed(1)+'%');
 const E=ep[k].list;const d=E.map(e=>e.n);console.log('   token-gaps',E.length,'still open',ep[k].cur.size,'median blocks',med(d),'p75',pc(d,.75),'p90',pc(d,.9),'1 block',(d.filter(x=>x===1).length/d.length*100).toFixed(0)+'%','<=2',(d.filter(x=>x<=2).length/d.length*100).toFixed(0)+'%','<=6',(d.filter(x=>x<=6).length/d.length*100).toFixed(0)+'%','median size $'+med(E.map(e=>e.max)).toFixed(2));});
const nm=c=>c.h.map(([p,z])=>`${T[z?p.a0:p.a1].sym}>${T[z?p.a1:p.a0].sym}(v${p.v} ${p.f.slice(0,6)} ${p.a.slice(0,8)} ${(100-p.g*100).toFixed(2)}%)`).join(' ');
console.log('token share of blocks with gap > .01/.1/1/5/20/100');T.map((t,i)=>[t.sym,t.t.slice(0,8),...tb[i].map(x=>(x/best.length*100).toFixed(1))]).sort((a,b)=>b[4]-a[4]).slice(0,45).forEach(x=>console.log(x.join(' ')));
console.log('NOW best at end:');[...act].map(i=>C[i]).sort((a,b)=>b.v-a.v).slice(0,25).forEach(c=>console.log('$'+c.v.toFixed(3),'in $'+(c.x*usd[c.st]).toFixed(1),'raw',((c.raw-1)*100).toFixed(3)+'%',nm(c)));
fs.writeFileSync('episodes.json',JSON.stringify({ep:ep.map(e=>[...e.list,...[...e.cur.values()].map(o=>({...o,open:1}))]),gl:gl.map(g=>g.list),best}));
fs.writeFileSync('cycles_used.json',JSON.stringify(Object.fromEntries([...new Set(ep.flatMap(e=>e.list.map(o=>o.c)))].map(i=>[i,{n:nm(C[i]),h:C[i].h.map(([p,z])=>[p.a,z]),st:T[C[i].st].t}]))));
fs.writeFileSync('spools.json',JSON.stringify(P.map(({cy,...p})=>p)));
})()
