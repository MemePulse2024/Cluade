const {execFile}=require('child_process');
const RPC=process.env.RPC||'https://rpc.pulsechain.com';
let id=0;
async function post(body,tries=4){for(let i=0;i<tries;i++){try{const out=await new Promise((res,rej)=>{const c=execFile('curl',['-s','-m','60','--compressed','-H','content-type: application/json','--data-binary','@-',RPC],{maxBuffer:1<<30},(e,o)=>e?rej(e):res(o));c.stdin.end(JSON.stringify(body));});const j=JSON.parse(out);return j;}catch(e){if(i===tries-1)throw e;await new Promise(r=>setTimeout(r,1500*(i+1)));}}}
async function batch(calls,size=100){const out=[];for(let i=0;i<calls.length;i+=size){const part=calls.slice(i,i+size).map(c=>({jsonrpc:'2.0',id:++id,...c}));const r=await post(part);if(!Array.isArray(r))throw new Error(JSON.stringify(r).slice(0,300));const by=new Map(r.map(x=>[x.id,x]));out.push(...part.map(p=>by.get(p.id)));}return out;}
async function one(method,params){const r=await post({jsonrpc:'2.0',id:++id,method,params});if(r.error)throw new Error(JSON.stringify(r.error));return r.result;}
module.exports={post,batch,one};
