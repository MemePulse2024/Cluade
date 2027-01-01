// Offline wallet and League API. No provider or database calls.
const vm = require('node:vm'), fs = require('node:fs'), assert = require('node:assert/strict');
const src = fs.readFileSync('js/23-league.js','utf8');
async function run(mode) {
  const provider = {request:async ({method})=>({
    eth_requestAccounts:['0x'+'a'.repeat(40)],eth_chainId:369,personal_sign:'fixture'
  }[method])};
  if(mode==='fallback') {
    provider.isWalletConnect=true;
    provider.request=async()=>{throw Error('offline');};
  }
  const ctx=vm.createContext({
    PLS_NATIVE:'a',PLSX_ADDR:'b',HEX_ADDR:'c',INC_ADDR:'d',EHEX_ADDR:'e',PRVX_ADDR:'f',
    crypto:require('node:crypto').webcrypto, TextEncoder, confirm:()=>false,
    connectProviders:()=>mode==='phone' ? [] : mode==='pick' ? [{provider},{provider}] : [{provider}]
  });
  vm.runInContext(src+';this.state=league',ctx);
  const state=ctx.state;
  state.session={uid:'old'}; state.me={id:'old'}; state.trades=[{id:1}];
  if (mode==='pick') { state.session=null; state.me=null; }
  let codes=0, claims=0, prompt=false;
  Object.assign(ctx,{
    renderLeague(){},lgRefresh:async()=>{},lgSiweMessage:()=>'',showWalletApps(link){prompt=link;},
    lgAuth:async()=>({user:{id:'wallet'},access_token:'fixture'}),
    lgApi:async(path,opts)=>{
      if(path==='rpc/league_transfer_code'){
        codes++; if(mode==='code'||mode==='phone')throw Error('offline');
        return 'fixture';
      }
      if(path==='rpc/league_claim'){
        claims++;
        assert.equal(opts.claimSession.user.id,'wallet');
        assert.equal(opts.body.p_code,'fixture');
        assert.equal(state.session?.uid,mode==='pick'?undefined:'old');
        if(mode==='expired') throw Error('expired');
        if(mode==='blocked') throw Object.assign(Error('still referenced'),{code:'23503'});
        return {moved:mode!=='existing',name:'Player'};
      }
    }
  });
  if(mode==='pick'){
    await ctx.lgSignInWallet(null,'fixture');
    await ctx.lgSignInWallet(1,state.pickCode);
  } else await ctx.lgSignInWallet();
  assert.equal(state.busy,false);
  if(mode==='fallback') {
    assert.equal(codes,1);
    assert.equal(prompt,'league-fixture');
    assert.equal(state.session.uid,'old');
    assert.equal(claims,0);
    return;
  }
  assert.equal(prompt,false);
  assert.equal(claims,['code','phone'].includes(mode)?0:1);
  if(['ok','pick'].includes(mode)) assert.equal(state.session.uid,'wallet');
  else {
    assert.equal(state.msg.bad,true);
    if(mode==='blocked') assert.match(state.msg.text,/safe and still in this browser/);
    assert.equal(state.session.uid,'old');
    assert.equal(state.trades.length,1);
  }
}
(async()=>{
  for(const mode of ['fallback','code','phone','expired','blocked','existing','ok','pick']) await run(mode);
  console.log('League transfer failures preserve browser account and carried links survive wallet selection');
})().catch(e=>{console.error(e);process.exitCode=1});
