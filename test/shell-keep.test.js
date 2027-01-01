// Opening without internet: every file of this version is kept after the first visit, and older versions' files go only then. Run: node test/shell-keep.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), src = read('js/24-connect.js'), i = src.indexOf('const SHELL_CACHE'), code = src.slice(i, src.indexOf('function registerServiceWorker()', i)); assert.ok(i > 0);
assert.equal(code.match(/SHELL_CACHE = '([^']+)'/)[1], read('sw.js').match(/const CACHE = '([^']+)'/)[1], 'the page tidies the same box sw.js fills');
const H = 'https://x.io/app/', F = ['css/app.css', 'js/app.js', 'js/app2.js', 'js/app3.js'], page = (v) => `<script src="js/app.js?v=${v}">`, res = (t, ok = true) => ({ ok, t, clone() { return this; }, text: async () => t });
async function run({ v = 'bbbbbbb', kept = {}, server = 'bbbbbbb', down = [], url = H + '?t=1#x' }) {
  const box = new Map(Object.entries(kept)), asked = [], node = (f) => ({ [f.endsWith('css') ? 'href' : 'src']: H + f + (v ? '?v=' + v : '') });
  const ctx = vm.createContext({ URL, location: { href: url }, navigator: { serviceWorker: { ready: Promise.resolve() } }, document: { querySelectorAll: () => [...F.map(node), { src: 'https://other.io/a.js?v=aaaaaaa' }] },
    caches: { open: async () => ({ match: async (u) => box.get(u), put: async (u, r) => box.set(u, r), keys: async () => [...box.keys()].map((u) => ({ url: u })), delete: async (q) => box.delete(q.url) }) },
    fetch: async (u, o) => { asked.push(u); assert.equal(o.cache, 'force-cache', 'out of the browser\'s own memory, not the network again'); return down.some((d) => u.includes(d)) ? res('', false) : res(u === H ? page(server) : u); } });
  vm.runInContext(code + '; this.go = shellKeep;', ctx); await ctx.go(); return { box, asked };
}
const all = (v) => Object.fromEntries([[H, res(page(v))], ...F.map((f) => [`${H}${f}?v=${v}`, res('x')])]), other = { [H + 'icons/a.png']: res('p'), [H + 'about.html']: res('p') };
(async () => {
  let r = await run({}); assert.deepEqual([...r.box.keys()].sort(), Object.keys(all('bbbbbbb')).sort(), 'first visit: all of it is there now');
  r = await run({ kept: { ...all('aaaaaaa'), ...all('bbbbbbb'), ...other } }); assert.equal(r.asked.length, 0, 'nothing is read twice'); assert.deepEqual([...r.box.keys()].sort(), [...Object.keys(all('bbbbbbb')), ...Object.keys(other)].sort(), 'the older version goes, pictures and other pages stay');
  r = await run({ kept: { ...all('aaaaaaa'), [H]: res(page('bbbbbbb')) }, down: ['app3'] }); assert.ok(r.box.has(`${H}js/app.js?v=aaaaaaa`), 'not all in: nothing is thrown away');
  r = await run({ kept: { ...all('bbbbbbb'), ...all('ccccccc') } }); assert.ok(r.box.has(`${H}js/app.js?v=ccccccc`), 'a newer one opened in another tab is left alone');
  r = await run({ server: 'ccccccc' }); assert.equal(r.box.size, 0, 'published again in between: not a page of one version and files of another');
  r = await run({ v: '', kept: all('aaaaaaa') }); assert.equal(r.box.size, 5); assert.equal(r.asked.length, 0);
  assert.match(src, /whenAll\(\(\) => setTimeout\(\(\) => shellKeep\(\)/);
  console.log('shell-keep: one whole version on the device, older ones gone');
})().catch((e) => { console.error(e); process.exit(1); });
