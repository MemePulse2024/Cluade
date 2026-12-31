const {one}=require('./rpc.js');const MC='0xca11bde05977b3631167028862be2a173976ca11';
const w=n=>BigInt(n).toString(16).padStart(64,'0');
function enc(calls){const tails=calls.map(([to,d])=>{const x=d.slice(2),n=x.length/2;return to.slice(2).toLowerCase().padStart(64,'0')+w(1)+w(96)+w(n)+x.padEnd(Math.ceil(n/32)*64,'0');});let off=calls.length*32,heads='';for(const t of tails){heads+=w(off);off+=t.length/2;}return '0x82ad56cb'+w(32)+w(calls.length)+heads+tails.join('');}
function dec(hex){const h=hex.slice(2),W=(p)=>Number(BigInt('0x'+h.substr(p*2,64)));const base=W(0),n=W(base),out=[];const s=base+32;for(let i=0;i<n;i++){const o=s+W(s+32*i),ok=W(o),bo=o+W(o+32),len=W(bo);out.push(ok?'0x'+h.substr((bo+32)*2,len*2):null);}return out;}
async function mc(calls,block='latest',size=400){const out=[];for(let i=0;i<calls.length;i+=size)out.push(...dec(await one('eth_call',[{to:MC,data:enc(calls.slice(i,i+size)),gas:'0x1dcd6500'},typeof block==='number'?'0x'+block.toString(16):block])));return out;}
module.exports={mc,enc,dec,w};
