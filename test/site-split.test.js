// The website's two script files (tools/site-split.js, js/00b-second-part.js). Run: node test/site-split.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
if (!process.execArgv.includes('--expose-internals')) { process.stdout.write(execFileSync(process.execPath, ['--expose-internals', __filename], { stdio: ['ignore', 'pipe', 'inherit'] })); process.exit(0); }
const { split, LATER, HELD: SEL } = require('../tools/site-split.js');
const HELD = SEL.join(','), LATE = LATER.flat(), files = [...src('index.html').matchAll(/src="(js\/[^"?]+)"/g)].map((m) => m[1]);

// ---- small made-up site: what may wait, what must come along, and what stops the cut ----
const SITE = { 'index.html': '<button onclick="inPage(1)">x</button>', 'js/00b-second-part.js': 'const part2 = {};', 'js/a.js': 'const a = 1; function start() { helper(); openLeague(); whenAll(() => onlyLater()); } function own(solo) { return solo; }',
  'js/23-league.js': 'const rate = 2; const deep = () => rate * 3;\nfunction helper() { return deep(); }\nfunction openLeague() { return onlyLater(); }\nfunction onlyLater() { return 9; }\nfunction inPage() {}\nfunction solo() {}\nif (typeof module !== \'undefined\') module.exports = { solo };',
  'js/08f-bt-any.js': 'function openBacktestAgain() {} function openBacktestFor() {} function openBacktestSignal() {}', 'js/08b-backtest-machine.js': 'function openBacktestMachine() {}', 'js/08l-test-my-trade.js': 'function tmtFor() {}', 'js/08n-copy-wallet.js': 'function cwlFor() {}', 'js/05d-chart-picture.js': 'async function cdShare() {}', 'js/08h-bt-other-dex.js': 'async function btxPool() {} async function btxAsk() {} async function btxLogs() {}' };
const tiny = (site) => split((f) => site[f], Object.keys(site).filter((f) => f !== 'index.html'), 'abc1234');
{ const p = tiny(SITE);
  assert.deepEqual([...p.hoisted].sort(), ['deep', 'helper', 'inPage', 'rate'], 'what the first part uses comes along, with what that needs; a local of the same name does not count');
  assert.deepEqual(p.stubs, ['openLeague']); assert.match(p.now, /function openLeague\(\) \{ return part2Do\('openLeague', arguments, 2\); \}/); const last = p.later[1].code;
  assert.deepEqual(p.later.map((x) => x.src), ['js/app2.js?v=abc1234', 'js/app3.js?v=abc1234']);
  assert.match(last, /^part2Same\("abc1234", 1\);/); assert.match(last, /part2Ready\(\);$/); assert.ok(!/module\.exports/.test(p.now + last)); assert.match(last, /function solo/);
  const q = tiny({ ...SITE, 'js/08f-bt-any.js': 'function openBacktestAgain() {} function openBacktestFor() { return onlyLater(); } function openBacktestSignal() {}' }); assert.match(q.later[0].code, /function onlyLater/, 'the second file never needs the third');
  assert.ok(p.now.indexOf('part2Start(') > p.now.indexOf('const part2') && p.now.indexOf('part2Start(') < p.now.indexOf('const a = 1'), 'it starts listening for taps before anything else runs');
  assert.throws(() => tiny({ ...SITE, 'js/a.js': 'const rate = 1;' }), /twice/);
  assert.throws(() => tiny({ ...SITE, 'js/08h-bt-other-dex.js': 'function btxPool() {} async function btxAsk() {} async function btxLogs() {}' }), /btxPool/, 'an answer that is not a promise cannot be waited for'); }

// ---- the real site ----
{ const p = split(src, files, 'abc1234'), whole = files.map(src).join('\n;\n');
  const rest = p.later.map((x) => x.code).join('\n'); new vm.Script(p.now); for (const x of p.later) new vm.Script(x.code);
  // nothing is lost and nothing is there twice: every function, const and let of the site is in exactly one part (a stand-in is only for one in the second)
  const acorn = require('internal/deps/acorn/acorn/dist/acorn'), id = (n) => (n.type === 'Identifier' ? [n.name] : (n.properties || n.elements).flatMap((x) => id(x.value || x)));
  const top = (code) => acorn.parse(code, { ecmaVersion: 'latest' }).body.flatMap((n) => (n.type === 'VariableDeclaration' ? n.declarations.flatMap((d) => id(d.id)) : n.id ? [n.id.name] : [])).sort();
  const stand = new Set(p.stubs), now = p.now.split('\n').filter((l) => !/^function \w+\(\) \{ return part2(Do|Ask)\(/.test(l)).join('\n');
  assert.deepEqual([...top(now), ...top(rest)].sort(), top(whole));
  for (const k of stand) assert.ok(top(rest).includes(k), k);
  assert.ok(p.now.length < whole.length * 0.6, `the first part has grown to ${Math.round(p.now.length / whole.length * 100)}% of the code: something new in it uses a file that was meant to wait`);
  for (const k of ['lqmRead', 'lqmBigRead', 'ltScan', 'mirrorPrices']) assert.ok(!top(now).includes(k), `${k} is only for a fold or a button: 35 KB the first screen doesn't wait for`);
  assert.ok(p.later[0].code.length < whole.length * 0.32, 'the Backtest file has grown too much');
  assert.ok(p.hoisted.length < 70, 'too much of the second part had to move: ' + p.hoisted.join(' '));
  for (const f of LATE) assert.ok(files.includes(f), f);
  // a button only the second part listens to must be held while that part is on its way
  const own = /^(#tmt-res|#league-modal|#rp-modal|#how-modal|\[data-lh|\[data-bd)/;
  for (const f of LATE) for (const m of src(f).matchAll(/document\.addEventListener\('click', ?\(e\) => \{([\s\S]{0,260})/g)) { const s = m[1].match(/closest\('([^']+)'\)/)?.[1]; assert.ok(s && (own.test(s) || HELD.includes(s)), `${f}: add ${s} to HELD in tools/site-split.js`); }
  const html = src('index.html'); for (const f of LATE) for (const m of src(f).matchAll(/\$\('([\w-]+)'\)\??\.addEventListener\('click'/g)) if (html.includes(`id="${m[1]}"`)) assert.ok(HELD.includes('#' + m[1]), `${f}: add #${m[1]} to HELD`);
  for (const f of LATE) for (const m of src(f).matchAll(/bindReport\('([\w-]+)'/g)) assert.ok(HELD.includes('#' + m[1]), m[1]); }

// ---- waiting for a later part ----
const room = () => {
  const said = [], scripts = [], on = {}, links = [];
  const c = vm.createContext({ setTimeout: (f, ms) => (ms === 500 ? (c.slow = f, 1) : ms >= 3000 ? (c.retry = f, 2) : setTimeout(f, ms)), clearTimeout: () => { c.slow = null; }, console, showToast: (t) => said.push(t), showFatal: (w, e) => said.push('FATAL ' + e.message),
    addEventListener: (k, f) => { on[k] = f; }, MouseEvent: function (t) { this.type = t; }, sessionStorage: { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } }, location: { n: 0, reload() { this.n++; } },
    document: { createElement: () => ({}), head: { appendChild: (s) => (s.rel === 'preload' ? links : scripts).push(s) }, addEventListener: (k, f) => { on['doc:' + k] = f; }, removeEventListener: (k) => { delete on['doc:' + k]; } } });
  c.window = c; vm.runInContext(src('js/00b-second-part.js') + '\nvar log = [];', c);
  const run = (x) => vm.runInContext(x, c), come = async (k, code = '') => { run(code + `; part2Same("1", ${k}); part2Ready();`); scripts.at(-1)?.onload?.(); await tick(); };
  return { c, run, said, scripts, on, links, come, start: () => run('part2Start(["a2", "a3"], "1", ["#low", "#league-btn"]); function openA(x) { return part2Do("openA", arguments, 1); } function openB() { return part2Do("openB", arguments, 2); } function askC(x) { return part2Ask("askC", arguments, 1); }') };
};
const tick = () => new Promise((r) => setTimeout(r, 5)), A = 'openA = (x) => log.push("A" + x); askC = (x) => x * 2', B = 'openB = () => log.push("B")';
(async () => {
  { const { run, scripts } = room(); assert.equal(run('let n = 0; whenAll(() => n++); n'), 1, 'one file: nothing waits'); await run('part2Load()'); assert.equal(scripts.length, 0); }
  { const { c, run, said, scripts, on, links, come, start } = room(); start(); assert.equal(links[0].href, 'a2'); run('whenAll(() => log.push("bind")); part2Load(); openA(1); askC(4).then((x) => log.push("answer " + x));');
    assert.equal(scripts.length, 1, 'asked for once'); assert.equal(scripts[0].src, 'a2'); c.slow(); assert.deepEqual(said, ['Opening…'], 'a slow wait says so');
    await come(0, A); assert.deepEqual([...run('log')], ['A1', 'answer 8'], 'the Backtest does not wait for the third file'); assert.equal(scripts[1].src, 'a3'); assert.ok(on['doc:click']);
    run('openA(2); openB(); openB();'); await come(1, B); assert.deepEqual([...run('log')], ['A1', 'answer 8', 'A2', 'bind', 'B'], 'set up first, then only the last tap');
    assert.equal(on['doc:click'], undefined, 'taps are not held any more'); run('whenAll(() => log.push("now"))'); assert.equal(run('log.at(-1)'), 'now'); assert.equal(scripts.length, 2); }
  { const { run, come, start } = room(); start(); run('openA(1); openB();'); await come(0, A); await come(1, B); assert.deepEqual([...run('log')], ['B'], 'a newer tap replaces the one before'); }
  { const { on, come, start } = room(); start(); let held = 0, again = 0; const b = { isConnected: true, dispatchEvent: () => { again++; } }, e = (id) => ({ target: { ...b, closest: (s) => (s === id ? b : null) }, preventDefault: () => held++, stopImmediatePropagation: () => held++ });
    on['doc:click'](e('#other')); assert.equal(held, 0, 'other buttons work as always'); on['doc:click'](e('#league-btn')); assert.equal(held, 2); await come(0, A); assert.equal(again, 0); on['doc:click'](e('#low')); assert.equal(held, 2, 'its part is in: not held'); await come(1, B); assert.equal(again, 1, 'the held tap is made again'); }
  { const { c, run, said, scripts, come, start } = room(); start(); run('openA(1)'); scripts[0].onerror(); await tick(); assert.match(said[0], /did not load/); assert.equal(run('part2.tap'), null); c.retry(); assert.equal(scripts.length, 2, 'it tries again by itself'); await come(0, A); run('openA(3)'); assert.deepEqual([...run('log')], ['A3']); }
  { const { run, come, start } = room(); start(); run('var kept = openA;'); await come(0, A); run('kept(7)'); assert.deepEqual([...run('log')], ['A7'], 'a button that kept the stand-in still works once the part is in'); }
  { const { run, on, scripts, come, start } = room(); start(); assert.equal(run('part2Early()'), '<script src="a2"></script><script src="a3"></script>'); run('part2Load()'); assert.equal(scripts.length, 0, 'not asked for twice'); await come(0, A); await come(1, B); on.load(); await tick(); assert.equal(scripts.length, 0); }
  { const { run, on, scripts, start } = room(); start(); run('part2Early(); part2Load()'); on.load(); await tick(); assert.equal(scripts[0].src, 'a2', 'the page could not get it: asked for again'); }
  { const { c, run, start } = room(); start(); assert.throws(() => run('part2Same("2", 0)'), /older/); assert.equal(c.location.n, 1); assert.throws(() => run('part2Same("2", 0)')); assert.equal(c.location.n, 1, 'never a reload loop'); }
  console.log('site-split: every piece in one part, taps and requests wait, failures say so OK');
})().catch((e) => { console.error(e); process.exit(1); });
