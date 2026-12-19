const vm = require('node:vm'), assert = require('node:assert/strict'), fs = require('node:fs');
let requests = 0;
const ctx = vm.createContext({
  league:{}, LEAGUE_URL:'https://example.invalid', LEAGUE_KEY:'fixture',
  AbortSignal:{ timeout(ms) { assert.equal(ms,20000); return AbortSignal.abort(new Error('deadline')); } },
  fetch: async (_,opts) => {
    requests++;
    const read = async () => opts.signal.throwIfAborted();
    return {ok:true,status:200,text:read,json:read};
  }
});
for (const [file,start,end] of [['23-league','async function lgAuth','async function lgRefresh'],['14d-server-alerts','async function srvRpc','const srvOn']]) {
  const s = fs.readFileSync('js/'+file+'.js','utf8');
  vm.runInContext(s.slice(s.indexOf(start),s.indexOf(end)),ctx);
}
(async()=>{
  await assert.rejects(ctx.lgAuth('test',{}),/deadline/);
  await assert.rejects(ctx.lgApi('test',{method:'POST'}),/deadline/);
  await assert.rejects(ctx.srvRpc('test',{}),/deadline/);
  assert.equal(requests,3);
  // a gateway error page (HTML) gives a plain error, not a JSON parse error; a cut-off success is an error
  ctx.fetch = async () => ({ ok: false, status: 502, text: async () => '<html>Bad gateway</html>' });
  ctx.lgToken = async () => null;
  await assert.rejects(ctx.lgApi('x'), /League server error \(502\)/);
  ctx.fetch = async () => ({ ok: true, status: 200, text: async () => '[{"a":1' });
  await assert.rejects(ctx.lgApi('x'), /incomplete reply/);
  ctx.fetch = async () => ({ ok: true, status: 200, text: async () => '[{"a":1}]' });
  assert.equal((await ctx.lgApi('x'))[0].a, 1);
  console.log('Stalled bodies fail without retrying writes');
})();
