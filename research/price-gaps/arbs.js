const fs=require('fs'),rl=require('readline');
const P=new Map(JSON.parse(fs.readFileSync('meta.json')).map(p=>[p.a,p]));const T=new Map(JSON.parse(fs.readFileSync('tokens.json')).map(t=>[t.t,t]));
const w=(s,i)=>Number(BigInt('0x'+s.substr(i*64,64))),sg=(s,i)=>Number(BigInt.asIntN(256,BigInt('0x'+s.substr(i*64,64))));
(async()=>{let cur=null,out=[],multi=0,txs=0;const last=new Map();
function fin(t){if(!t)return;txs++;let trig=null;for(const s of t.sw){const l=last.get(s.p);if(l&&(!trig||l[0]>trig[0]||(l[0]===trig[0]&&l[1]>trig[1])))trig=l;}
 for(const s of t.sw)last.set(s.p,[t.b,t.i]);
 if(t.sw.length<2||t.bad)return;multi++;const net=new Map(),gross=new Map();for(const s of t.sw){net.set(s.t0,(net.get(s.t0)||0)-s.d0);net.set(s.t1,(net.get(s.t1)||0)-s.d1);for(const [k,v] of [[s.t0,s.d0],[s.t1,s.d1]])gross.set(k,(gross.get(k)||0)+Math.abs(v));}
 let usd=0,neg=false,pos=null,vol=0;for(const [k,v] of net){const rel=v/gross.get(k);if(rel<-1e-6)neg=true;if(rel>1e-9&&v>0){const u=T.get(k)?.usd;if(u)usd+=v*u;pos=pos||k;}vol=Math.max(vol,gross.get(k)/2*(T.get(k)?.usd||0));}
 if(neg||!pos)return;out.push({tx:t.h,b:t.b,i:t.i,usd,pos,vol,n:t.sw.length,pools:t.sw.map(s=>s.p),lag:trig?t.b-trig[0]:null,near:trig&&trig[0]===t.b?t.i-trig[1]:null});}
for await(const l of rl.createInterface({input:fs.createReadStream('logs.txt')})){const x=l.split(' ');if(x[3]==='y')continue;if(!cur||cur.h!==x[5]){fin(cur);cur={h:x[5],b:+x[0],i:+x[1],sw:[]};}
 const p=P.get(x[4]),d=x[6];if(!p||!p.t0){cur.bad=1;continue;}let d0,d1;if(x[3]==='2'){d0=w(d,0)-w(d,2);d1=w(d,1)-w(d,3);}else{d0=sg(d,0);d1=sg(d,1);}cur.sw.push({p:x[4],t0:p.t0,t1:p.t1,d0,d1});}
fin(cur);console.log('swap txs',txs,'multi',multi,'round trips',out.length);
const S=out.reduce((a,x)=>a+x.usd,0);console.log('gross $',S.toFixed(0));for(const th of [0.01,0.1,1,5,20,100])console.log('>$'+th,out.filter(x=>x.usd>th).length,'$',out.filter(x=>x.usd>th).reduce((a,x)=>a+x.usd,0).toFixed(0));
const lag=(f)=>{const a=out.filter(f);const c={same:0,next:0,two:0,more:0};for(const x of a)c[x.lag===0?'same':x.lag===1?'next':x.lag===2?'two':'more']++;return JSON.stringify(c)+' right behind: '+a.filter(x=>x.near===1).length;};console.log('all',lag(x=>1));console.log('>1',lag(x=>x.usd>1));
fs.writeFileSync('arbs.json',JSON.stringify(out));console.log(out.sort((a,b)=>b.usd-a.usd).slice(0,8));})()
