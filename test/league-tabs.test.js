// One League login, several tabs; and trades whose answer got lost. Made-up accounts, no network.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../js/23-league.js','utf8'),KEY='pulsesignal_league_session',tick=()=>new Promise(r=>setTimeout(r,5));
// The server as Supabase does it: a renewal key works once, and using an old one again cancels the whole login.
function server(){const s={valid:'r0',n:0,dead:false,calls:0};s.renew=(k)=>{s.calls++;if(s.dead||k!==s.valid){s.dead=true;throw Error('Invalid Refresh Token: Already Used');}s.valid='r'+(++s.n);return{access_token:'a'+s.n,refresh_token:s.valid,expires_in:3600,user:{id:'one'}};};return s;}
function tab(store,srv,locks){
  const ctx=vm.createContext({PLS_NATIVE:'a',PLSX_ADDR:'b',HEX_ADDR:'c',INC_ADDR:'d',EHEX_ADDR:'e',PRVX_ADDR:'f',localStorage:store,navigator:locks?{locks}:{},
    formatPrice:String,getTokenMeta:t=>({symbol:t.toUpperCase()}),getLivePriceUsd:()=>2,priceAgeOk:()=>true,lastCompletedDay:()=>'',duelFetch:async()=>({}),duelSync:async()=>{},lgLook(){}});
  vm.runInContext(src+';this.state=league',ctx);ctx.renderLeague=()=>{};
  ctx.lgAuth=async(path,b)=>{await tick();return srv.renew(b.refresh_token);};
  ctx.lgLoadSession();return ctx;
}
const box=(o)=>{const m=new Map(Object.entries(o));return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const start=(o={})=>box({[KEY]:JSON.stringify({access_token:'a0',refresh_token:'r0',expires_at:1,uid:'one',wallet:null,...o})});
const oneByOne=()=>{let last=Promise.resolve();return{request:(_,job)=>(last=last.then(job,job))};};
(async()=>{
  { // two tabs, an hour later, one after the other, twice: the second tab must not use the spent key
    const st=start(),srv=server(),A=tab(st,srv),B=tab(st,srv);
    assert.equal(await A.lgToken(),'a1'); assert.equal(await B.lgToken(),'a1'); assert.equal(srv.calls,1);
    for(const t of [A,B])t.state.session.expires_at=1; st.setItem(KEY,JSON.stringify({...JSON.parse(st.getItem(KEY)),expires_at:1}));
    assert.equal(await A.lgToken(),'a2'); assert.equal(await B.lgToken(),'a2');
    assert.equal(srv.dead,false); assert.ok(JSON.parse(st.getItem(KEY)).uid==='one');
  }
  { // both at the same moment
    const st=start(),srv=server(),lk=oneByOne(),A=tab(st,srv,lk),B=tab(st,srv,lk);
    assert.deepEqual(await Promise.all([A.lgToken(),B.lgToken()]),['a1','a1']); assert.equal(srv.dead,false); assert.equal(srv.calls,1);
  }
  { // the saved login is newer but spent its hour too: renew that one, not the old one
    const st=start(),srv=server(),B=tab(st,srv); srv.renew('r0'); st.setItem(KEY,JSON.stringify({access_token:'a1',refresh_token:'r1',expires_at:1,uid:'one'}));
    assert.equal(await B.lgToken(),'a2'); assert.equal(srv.dead,false);
  }
  { // another tab signed in with a wallet: this tab follows it and never writes its old account over it
    const st=start(),srv=server(),B=tab(st,srv); B.state.me={id:'one'};
    st.setItem(KEY,JSON.stringify({access_token:'w',refresh_token:'rw',expires_at:4e9,uid:'two',wallet:'0xabc'}));
    await assert.rejects(B.lgToken(),/Account changed/); assert.equal(B.state.session.uid,'two'); assert.equal(B.state.me,null); assert.equal(JSON.parse(st.getItem(KEY)).uid,'two'); assert.equal(srv.calls,0);
  }
  { // really over: say what it means, once, for each kind of account
    for(const wallet of [null,'0xabc']){const st=start({wallet}),srv=server();srv.dead=true;const A=tab(st,srv);
      await assert.rejects(A.lgToken()); assert.equal(A.state.session,null); assert.equal(st.getItem(KEY),null); assert.match(A.state.out,wallet?/sign in with the same wallet/:/can't be brought back/);}
    const st=start(),srv=server(),A=tab(st,srv); srv.renew=()=>{throw Error('Failed to fetch');}; await assert.rejects(A.lgToken()); assert.ok(A.state.session); assert.ok(st.getItem(KEY));   // no connection is not a sign-out
  }
  // ---------- the answer to a trade gets lost ----------
  const trade=async({taken,back=true,err='Failed to fetch',code,auto})=>{
    const A=tab(start({expires_at:4e9}),server()),rows=[{id:7,token:'b',side:'buy',amount:5,qty:1,price:2,cash_delta:-5,source:'you'}];let orders=0,up=true;
    Object.assign(A.state,{me:{id:'one'},trades:rows.slice(),season:new Date().toISOString().slice(0,7),sel:'b',amt:'50'});
    A.lgApi=async(p)=>{if(p==='rpc/place_trade'){orders++;if(taken||auto)rows.unshift({id:8,token:'b',side:'buy',amount:50,qty:20,price:2,cash_delta:-50,source:auto?'autopilot':'you'});up=back;throw Object.assign(Error(err),code?{code}:{});}
      if(!up)throw Error('Failed to fetch'); if(p.startsWith('league_players?select=id,name'))return[{id:'one'}]; if(p.startsWith('league_trades?'))return rows.slice(); return[];};
    await A.lgTrade('buy',50); return{A,msg:A.state.msg,orders:()=>orders,rise(){up=true;}};
  };
  let t=await trade({taken:true}); assert.match(t.msg.text,/^Bought B with \$50\.00 of pretend money/); assert.ok(!t.msg.bad); assert.equal(t.A.state.amt,'');
  t=await trade({taken:false}); assert.match(t.msg.text,/no trade was made/); assert.ok(t.msg.bad); assert.equal(t.A.state.amt,'50');
  t=await trade({taken:false,auto:true}); assert.match(t.msg.text,/no trade was made/);   // Autopilot's trade is not yours
  t=await trade({taken:true,back:false}); assert.match(t.msg.text,/may have gone through/); await t.A.lgTrade('buy',50); assert.equal(t.orders(),1);   // no second order until the balance is back
  t.rise(); await t.A.lgRefresh(); assert.equal(t.A.lgNeedsBalance(),false); assert.equal(t.A.state.msg,null); assert.equal(t.A.state.trades.length,2);
  t=await trade({taken:false,err:'Not enough pretend cash',code:'P0001'}); assert.equal(t.msg.text,'Not enough pretend cash');
  console.log('League: one login in many tabs, and no trade made twice after a lost answer');
})().catch(e=>{console.error(e);process.exitCode=1});
