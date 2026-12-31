// The website's two script files (tools/site-split.js, js/00b-second-part.js). Run: node test/site-split.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
if (!process.execArgv.includes('--expose-internals')) { process.stdout.write(execFileSync(process.execPath, ['--expose-internals', __filename], { stdio: ['ignore', 'pipe', 'inherit'] })); process.exit(0); }
const { split, LATER, HELD } = require('../tools/site-split.js');
const files = [...src('index.html').matchAll(/src="(js\/[^"?]+)"/g)].map((m) => m[1]);

// ---- small made-up site: what may wait, what must come along, and what stops the cut ----
const SITE = { 'index.html': '<button onclick="inPage(1)">x</button>', 'js/00b-second-part.js': 'const part2 = {};', 'js/a.js': 'const a = 1; function start() { helper(); openLeague(); whenAll(() => onlyLater()); } function own(solo) { return solo; }',
  'js/23-league.js': 'const rate = 2; const deep = () => rate * 3;\nfunction helper() { return deep(); }\nfunction openLeague() { return onlyLater(); }\nfunction onlyLater() { return 9; }\nfunction inPage() {}\nfunction solo() {}\nif (typeof module !== \'undefined\') module.exports = { solo };',
  'js/08f-bt-any.js': 'function openBacktestFor() {}', 'js/08b-backtest-machine.js': 'function openBacktestMachine() {}', 'js/08l-test-my-trade.js': 'function tmtFor() {}', 'js/05d-chart-picture.js': 'async function cdShare() {}', 'js/08h-bt-other-dex.js': 'async function btxPool() {} async function btxAsk() {} async function btxLogs() {}' };
const tiny = (site) => split((f) => site[f], Object.keys(site).filter((f) => f !== 'index.html'), 'abc1234');
{ const p = tiny(SITE);
  assert.deepEqual([...p.hoisted].sort(), ['deep', 'helper', 'inPage', 'rate'], 'what the first part uses comes along, with what that needs; a local of the same name does not count');
  assert.deepEqual(p.stubs, ['openLeague']); assert.match(p.now, /function openLeague\(\) \{ return part2Do\('openLeague', arguments\); \}/);
  assert.match(p.later, /^part2Same\("abc1234"\);/); assert.match(p.later, /part2Ready\(\);$/); assert.ok(!/module\.exports/.test(p.now + p.later)); assert.match(p.later, /function solo/);
  assert.ok(p.now.indexOf('part2Start(') > p.now.indexOf('const part2') && p.now.indexOf('part2Start(') < p.now.indexOf('const a = 1'), 'it starts listening for taps before anything else runs');
  assert.throws(() => tiny({ ...SITE, 'js/a.js': 'const rate = 1;' }), /twice/);
  assert.throws(() => tiny({ ...SITE, 'js/08h-bt-other-dex.js': 'function btxPool() {} async function btxAsk() {} async function btxLogs() {}' }), /btxPool/, 'an answer that is not a promise cannot be waited for'); }

// ---- the real site ----
{ const p = split(src, files, 'abc1234'), whole = files.map(src).join('\n;\n');
  new vm.Script(p.now); new vm.Script(p.later);
  // nothing is lost and nothing is there twice: every function, const and let of the site is in exactly one part (a stand-in is only for one in the second)
  const acorn = require('internal/deps/acorn/acorn/dist/acorn'), id = (n) => (n.type === 'Identifier' ? [n.name] : (n.properties || n.elements).flatMap((x) => id(x.value || x)));
  const top = (code) => acorn.parse(code, { ecmaVersion: 'latest' }).body.flatMap((n) => (n.type === 'VariableDeclaration' ? n.declarations.flatMap((d) => id(d.id)) : n.id ? [n.id.name] : [])).sort();
  const stand = new Set(p.stubs), now = p.now.split('\n').filter((l) => !/^function \w+\(\) \{ return part2(Do|Ask)\(/.test(l)).join('\n');
  assert.deepEqual([...top(now), ...top(p.later)].sort(), top(whole));
  for (const k of stand) assert.ok(top(p.later).includes(k), k);
  assert.ok(p.now.length < whole.length * 0.68, `the first part has grown to ${Math.round(p.now.length / whole.length * 100)}% of the code: something new in it uses a file that was meant to wait`);
  assert.ok(p.hoisted.length < 60, 'too much of the second part had to move: ' + p.hoisted.join(' '));
  for (const f of LATER) assert.ok(files.includes(f), f);
  // a button only the second part listens to must be held while that part is on its way
  const own = /^(#tmt-res|#league-modal|#rp-modal|#how-modal|\[data-lh|\[data-bd)/;
  for (const f of LATER) for (const m of src(f).matchAll(/document\.addEventListener\('click', ?\(e\) => \{([\s\S]{0,260})/g)) { const s = m[1].match(/closest\('([^']+)'\)/)?.[1]; assert.ok(s && (own.test(s) || HELD.includes(s)), `${f}: add ${s} to HELD in tools/site-split.js`); }
  const html = src('index.html'); for (const f of LATER) for (const m of src(f).matchAll(/\$\('([\w-]+)'\)\??\.addEventListener\('click'/g)) if (html.includes(`id="${m[1]}"`)) assert.ok(HELD.includes('#' + m[1]), `${f}: add #${m[1]} to HELD`);
  for (const f of LATER) for (const m of src(f).matchAll(/bindReport\('([\w-]+)'/g)) assert.ok(HELD.includes('#' + m[1]), m[1]); }

// ---- waiting for the second part ----
const room = () => {
  const said = [], scripts = [], on = {}, clicks = [];
  const c = vm.createContext({ setTimeout: (f, ms) => (ms === 500 ? (c.slow = f, 1) : ms >= 3000 ? (c.retry = f, 2) : setTimeout(f, ms)), clearTimeout: () => { c.slow = null; }, Promise, Error, Object, console, showToast: (t) => said.push(t), showFatal: (w, e) => said.push('FATAL ' + e.message),
    addEventListener: (k, f) => { on[k] = f; }, MouseEvent: function (t) { this.type = t; }, sessionStorage: { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } }, location: { n: 0, reload() { this.n++; } },
    document: { createElement: () => ({}), head: { appendChild: (s) => scripts.push(s) }, addEventListener: (k, f) => { on['doc:' + k] = f; }, removeEventListener: (k) => { delete on['doc:' + k]; } } });
  c.window = c; vm.runInContext(src('js/00b-second-part.js'), c); return { c, run: (x) => vm.runInContext(x, c), said, scripts, on, clicks };
};
const tick = () => new Promise((r) => setTimeout(r, 5));
(async () => {
  { const { run, scripts } = room(); assert.equal(run('let n = 0; whenAll(() => n++); n'), 1, 'one file: nothing waits'); await run('part2Load()'); assert.equal(scripts.length, 0); }
  { const { c, run, said, scripts, on } = room(); run('part2Start("js/app2.js?v=1", "1", "#league-btn"); var log = []; whenAll(() => log.push("bind")); function openA(x) { return part2Do("openA", arguments); } function openB() { return part2Do("openB", arguments); } function askC(x) { return part2Ask("askC", arguments); }');
    run('openA(1); openB(); askC(4).then((x) => log.push("answer " + x));'); assert.equal(scripts.length, 1, 'asked for once'); assert.equal(scripts[0].src, 'js/app2.js?v=1');
    c.slow(); assert.deepEqual(said, ['Opening…'], 'a slow wait says so');
    run('part2Same("1"); openA = (x) => log.push("A" + x); openB = () => log.push("B"); askC = (x) => x * 2; part2Ready();'); scripts[0].onload(); await tick();
    assert.deepEqual([...run('log')], ['bind', 'B', 'answer 8'], 'set up first, then only the last tap, and every request gets its answer'); assert.equal(on['doc:click'], undefined, 'taps are not held any more');
    run('whenAll(() => log.push("now"))'); assert.equal(run('log.at(-1)'), 'now'); }
  { const { run, scripts, on } = room(); run('part2Start("x", "1", "#league-btn")'); let done = 0, again = 0; const b = { isConnected: true, dispatchEvent: () => { again++; } }, e = (hit) => ({ target: { ...b, closest: () => (hit ? b : null) }, preventDefault: () => done++, stopImmediatePropagation: () => done++ });
    on['doc:click'](e(false)); assert.equal(done, 0, 'other buttons work as always'); on['doc:click'](e(true)); assert.equal(done, 2); assert.equal(again, 0); run('part2Ready()'); assert.equal(again, 1, 'the held tap is made again'); assert.equal(scripts.length, 1); }
  { const { c, run, said, scripts } = room(); run('part2Start("x", "1", "#a"); function openA() { return part2Do("openA", arguments); } openA()'); scripts[0].onerror(); await tick();
    assert.match(said[0], /did not load/); assert.equal(run('part2.tap'), null); c.retry(); assert.equal(scripts.length, 2, 'it tries again by itself'); run('var ok = 0; openA = () => { ok++; }; openA(); part2Ready();'); assert.equal(run('ok'), 1); }
  { const { c, run } = room(); run('part2Start("x", "1", "#a")'); assert.throws(() => run('part2Same("2")'), /older/); assert.equal(c.location.n, 1); assert.throws(() => run('part2Same("2")')); assert.equal(c.location.n, 1, 'never a reload loop'); }
  console.log('site-split: every piece in one part, taps and requests wait, failures say so OK');
})().catch((e) => { console.error(e); process.exit(1); });
