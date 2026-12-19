import assert from 'node:assert/strict';
import {restClient, notifyDevice} from '../supabase/functions/_shared/notify.mjs';
const marker = 'private-fixture', rest = restClient('https://example.invalid','fixture');
for (const status of [400,200,0]) {
  globalThis.fetch = async () => {
    if (!status) throw new Error(marker);
    return new Response(marker,{status});
  };
  await assert.rejects(rest('alert_devices?id=eq.'+marker),err=>!err.message.includes(marker));
}
// a PostgREST error keeps its short code but never its message or details
globalThis.fetch = async () => Response.json({ code: '23505', message: marker, details: marker }, { status: 409 });
await assert.rejects(rest('alert_held'), (err) => err.message.endsWith('409 23505') && !err.message.includes(marker));
globalThis.fetch = async () => Response.json({ code: marker + '<script>', message: 'x' }, { status: 400 });
await assert.rejects(rest('alert_held'), (err) => err.message === 'Supabase GET alert_held: 400');
globalThis.fetch = async () => Response.json({description:marker},{status:400});
const logs = [];
await notifyDevice(rest,{tg_chat_id:123},{title:'test'},null,'fixture',s=>logs.push(s));
assert.deepEqual(logs,['telegram failed: 400']);
console.log('Notification errors omit payloads and URLs');
