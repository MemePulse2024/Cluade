// Tapping a notification (sw.js): opens what it is about, also when the app is already open. Run: node test/notification-tap.test.js
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
async function tap(url, windows) {
  const on = {}, log = [];
  const cs = windows.map((w, i) => ({ ...w, postMessage: (m) => log.push([i, m]), focus: () => log.push([i, 'focus']) }));
  vm.runInNewContext(fs.readFileSync(require.resolve('../sw.js'), 'utf8'), { URL, self: { registration: { scope: 'https://garage369.win/' }, addEventListener: (e, f) => { on[e] = f; }, clients: { matchAll: async () => cs, openWindow: (u) => log.push(['open', u]) } } });
  let p; on.notificationclick({ notification: { close() {}, data: { url } }, waitUntil: (x) => { p = x; } }); await p; return JSON.parse(JSON.stringify(log));
}
(async () => {
  const L = 'https://garage369.win/#act=part&id=1', home = { url: 'https://garage369.win/', visibilityState: 'hidden' };
  assert.deepEqual(await tap(L, []), [['open', L]], 'closed: opens at the link');
  assert.deepEqual(await tap(L, [home]), [[0, { psOpen: '#act=part&id=1' }], [0, 'focus']], 'open: told what was tapped');
  assert.deepEqual(await tap('https://garage369.win/', [home]), [[0, 'focus']], 'no link: just brought forward');
  assert.deepEqual(await tap(L, [home, { ...home, visibilityState: 'visible' }]), [[1, { psOpen: '#act=part&id=1' }], [1, 'focus']], 'the window on screen wins');
  assert.deepEqual(await tap('https://evil.example/#act=1', [home]), [[0, 'focus']], "another site's link is not passed on");
  assert.deepEqual(await tap(L, [{ ...home, url: 'https://other.example/' }]), [['open', L]]);
  assert.deepEqual(await tap(L, [{ url: 'https://garage369.win/stake/', visibilityState: 'visible' }]), [['open', L]], 'a reading page is not the app');
  assert.deepEqual(await tap(L, [{ url: 'https://garage369.win/stake/', visibilityState: 'visible' }, { ...home, url: 'https://garage369.win/index.html#x' }]), [[1, { psOpen: '#act=part&id=1' }], [1, 'focus']]);
  console.log('notification taps: all good');
})();
