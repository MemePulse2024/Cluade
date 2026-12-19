import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const src = readFileSync('supabase/functions/telegram-bot/index.ts', 'utf8');
const setup = src.slice(src.indexOf('const cron = await cfg("cron_secret")'), src.indexOf('const me = await tg("getMe"')).replace('item: { command: string }', 'item');
const run = new Function('cfg','req','Deno','TG','u','tg', 'return (async()=>{'+setup+'})()');
for (const [authorized,visible,status] of [[false,false,401],[true,false,502],[true,true,200]]) {
  const calls = [];
  const res = await run(async()=> 'test', {headers:{get:()=>authorized?'test':null}}, {env:{get:()=> 'test'}}, true,
    new URL('https://example.org/?setup=1&menu=1'), async(method,body)=>{
      calls.push(method);
      if(method==='setMyCommands') assert(body.commands.some(c=>c.command==='whales'));
      return {ok:true,result:visible?[{command:'whales'}]:[]};
    });
  assert.equal(res.status,status);
  assert.deepEqual(calls,authorized?['setMyCommands','getMyCommands']:[]);
}
