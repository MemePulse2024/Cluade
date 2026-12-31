const fs=require('fs');const {mc}=require('./mc.js');const {start:START,end:B}=JSON.parse(require('fs').readFileSync('range.json'));
const W='0xa1077a294dde1b09bb078844df40758a5d0f9a27',DAI='0xefd766ccb38eaf1dfd701853bfce31359239f305',USDC='0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07',USDT='0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f';
(async()=>{const P=JSON.parse(fs.readFileSync('state_end.json')).filter(p=>p.t0&&p.t1&&(p.v===3||p.r0>0)),ad=a=>a.slice(2).padStart(64,'0');
const by=new Map();for(const p of P){for(const t of [p.t0,p.t1]){if(!by.has(t))by.set(t,[]);by.get(t).push(p);}}
const v3=P.filter(p=>p.v===3);const bal=await mc(v3.flatMap(p=>[[p.t0,'0x70a08231'+ad(p.a)],[p.t1,'0x70a08231'+ad(p.a)]]),B,1000);v3.forEach((p,i)=>{p.r0=Number(bal[2*i]||0);p.r1=Number(bal[2*i+1]||0);if(!isFinite(p.r0))p.r0=0;if(!isFinite(p.r1))p.r1=0;});
const px=p=>p.v===3?(p.sq/2**96)**2:p.r1/p.r0; // t1 per t0 raw
const usd={[DAI]:1e-18,[USDC]:1e-6,[USDT]:1e-6};
{const c=by.get(W).filter(p=>[DAI,USDC,USDT].includes(p.t0===W?p.t1:p.t0)).sort((a,b)=>(b.t0===W?b.r0:b.r1)-(a.t0===W?a.r0:a.r1))[0];usd[W]=c.t0===W?px(c)*usd[c.t1]:usd[c.t0]/px(c);console.log('PLS',usd[W]*1e18,c.a);}
const base=new Set([W,DAI,USDC,USDT]);
for(let round=0;round<2;round++)for(const [t,ps] of by){if(base.has(t))continue;let best=0,bu=0;for(const p of ps){const o=p.t0===t?p.t1:p.t0;if(round===0?!base.has(o):!usd[o]||(usd[t]))continue;const side=(p.t0===o?p.r0:p.r1)*usd[o];if(side>best){best=side;bu=p.t0===t?px(p)*usd[o]:usd[o]/px(p);}}if(best>(round?3000:200)&&bu>0){usd[t]=bu;}}
const core=new Set([W,DAI,USDC,USDT,'0x95b303987a60c71504d99aa1b13b4da07b0790ab','0x2b591e99afe9f32eaa6214f7b7629768c40eeb39','0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d','0x57fde0a71132198bbec939b98976993d8d89d225','0xf6f8db0aba00007681f8faf16a0fda1c9b030b11','0x6b175474e89094c44da98b954eedeac495271d0f','0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c','0xb17d901469b9208b17d916112988a3fed19b5ca1']);
const out=[];for(const [t,ps] of by){if(!usd[t])continue;const good=ps.map(p=>{const o=p.t0===t?p.t1:p.t0;if(!usd[o]||!(core.has(o)))return null;const so=(p.t0===o?p.r0:p.r1)*usd[o],st=(p.t0===t?p.r0:p.r1)*usd[t];return {a:p.a,side:Math.min(so,1e12),st,n:p.n};}).filter(x=>x&&x.side>1000);if(good.length>=2||core.has(t))out.push({t,good:good.length,money:good.reduce((a,x)=>a+x.side,0),n:good.reduce((a,x)=>a+x.n,0)});}
out.sort((a,b)=>b.money-a.money);const m=await mc(out.flatMap(x=>[[x.t,'0x313ce567'],[x.t,'0x95d89b41']]),B);
const str=h=>{try{const b=Buffer.from(h.slice(2),'hex');if(b.length>=96){const n=Number(BigInt('0x'+b.slice(32,64).toString('hex')));return b.slice(64,64+n).toString()}return b.toString().replace(/\0/g,'')}catch(e){return '?'}};
out.forEach((x,i)=>{x.dec=Number(m[2*i]||18);x.sym=str(m[2*i+1]||'0x');x.usd=usd[x.t];});
console.log(out.length);for(const x of out.slice(0,75))console.log(x.sym,x.dec,x.t,'$'+(x.usd*10**x.dec).toPrecision(4),x.good,'pools side$',Math.round(x.money),'swaps',x.n);
fs.writeFileSync('tokens.json',JSON.stringify(out));
})()
