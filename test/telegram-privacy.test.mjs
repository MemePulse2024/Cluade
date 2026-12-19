// Run the webhook with a fake Deno host and a local mock of configuration reads.
import assert from 'node:assert/strict';
let handler;
const calls = [];
globalThis.Deno = {env:{get:()=>''}, serve:fn=>{handler=fn}};
globalThis.fetch = async url => {
  calls.push(url.split('?')[0]);
  return Response.json([{value:'test-only'}]);
};
await import('../supabase/functions/telegram-bot/index.ts');
const request = (type,text) => new Request('https://local.invalid/', {
  method:'POST',headers:{'x-telegram-bot-api-secret-token':'test-only'},
  body:JSON.stringify({message:{chat:{type,id:123},text}})
});
for (const type of ['group','supergroup','channel']) {
  for (const text of ['/start 0000000000','/trades','/alerts','/autopilot']) {
    calls.length = 0;
    assert.equal((await handler(request(type,text))).status,200);
    assert.deepEqual(calls,['/rest/v1/league_config']);
  }
}
console.log('Telegram group chats cannot link a device or request private reports');
