// Race report video: the scene plan always lasts exactly 60 seconds and drops scenes that have no data.
const assert = require('assert');
const { raceVideoPlan, raceTrackEvents, rvTeaserCaption, RV_LEN, RV_BPM } = require('../js/15g-race-video.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const full = { movers: [{ sym: 'A', pct: 5 }, { sym: 'B', pct: 3 }, { sym: 'C', pct: 1 }, { sym: 'D', pct: -2 }, { sym: 'E', pct: -6 }],
  flips: [], whale: { usd: 3000, sym: 'PLS', side: 'bought' }, leader: { name: 'X', ret: 8 }, robot: 0.4, rpm: { score: 60, label: 'Cruising', n: 6, up: 4, yesterday: 12345, liquidity: 4.2e6, activity: 0.1 }, pls: { usd: 5.2e-6, pct: 4.7 }, sell: { usd: 3900, sym: 'PLSX' }, move: { sym: 'A', headline: 'h' }, site: 's',
  whales: [{ usd: 6294, sym: 'pDAI', who: '0x400555468cccae1c1b7dc3955319cd4b0f037a52' }, { usd: 5000, sym: 'PRVX', who: '0xb1add52b00000000000000000000000000c4a3aa' }],
  flowIn: [{ sym: 'pDAI', net: 24700 }], flowOut: [{ sym: 'WETH', net: -7600 }], bridge: { in: 232100, out: 130700 } };
const total = (p) => p.scenes.reduce((s, x) => s + x.dur, 0);
const joined = (p) => p.scenes.every((x, i) => i === 0 ? x.start === 0 : Math.abs(x.start - (p.scenes[i - 1].start + p.scenes[i - 1].dur)) < 1e-9);
ok('all scenes with full data, 60 seconds', () => {
  const p = raceVideoPlan(full);
  assert.deepStrictEqual(p.scenes.map((s) => s.kind), ['intro', 'podium', 'grid', 'pit', 'pls', 'engine', 'shield', 'buy', 'whales', 'sell', 'flow', 'moved', 'bridge', 'dex', 'outro']);
  assert(Math.abs(total(p) - RV_LEN) < 1e-9); assert(joined(p));
});
ok('fallers sorted worst first, podium best first', () => {
  const p = raceVideoPlan(full);
  assert.deepStrictEqual(p.fallers.map((m) => m.sym), ['E', 'D']); assert.strictEqual(p.movers[0].sym, 'A');
});
ok('no fallers: pit lane dropped, still 60 seconds', () => {
  const p = raceVideoPlan({ ...full, movers: full.movers.map((m) => ({ ...m, pct: Math.abs(m.pct) })) });
  assert(!p.scenes.some((s) => s.kind === 'pit')); assert(Math.abs(total(p) - RV_LEN) < 1e-9); assert(joined(p));
});
ok('teaser: no Paper League scene even with a leader; scenes without data are dropped', () => {
  const p = raceVideoPlan({ ...full, whale: null, move: null, whales: [], flowIn: [], flowOut: [], bridge: null, sell: null, pls: null });
  assert.deepStrictEqual(p.scenes.map((s) => s.kind), ['intro', 'podium', 'grid', 'pit', 'engine', 'shield', 'dex', 'outro']);
  assert(Math.abs(total(p) - RV_LEN) < 1e-9);
});
ok('fast cut: every middle scene is between 3 and 6 seconds with full data', () => {
  const p = raceVideoPlan(full);
  assert(p.scenes.length >= 15); assert(p.scenes.slice(1, -1).every((s) => s.dur >= 3 && s.dur <= 6));
  assert(!raceVideoPlan({ ...full, whale: null }).scenes.some((s) => s.kind === 'buy'));
});
ok('nothing but the engine still makes a 60 second clip', () => {
  const p = raceVideoPlan({ movers: [], flips: [], whale: null, leader: null, move: null, rpm: { score: 50, label: 'Cruising' } });
  assert.deepStrictEqual(p.scenes.map((s) => s.kind), ['intro', 'engine', 'outro']); assert(Math.abs(total(p) - RV_LEN) < 1e-9);
  assert.strictEqual(p.scenes[0].dur, 3); assert.strictEqual(p.scenes[2].dur, 4);
});
ok('theme: five light beeps then GO, revs before the beat drops', () => {
  const ev = raceTrackEvents(raceVideoPlan(full)), beeps = ev.filter((e) => e.type === 'beep');
  assert.deepStrictEqual(beeps.map((e) => e.t), [0.35, 0.7, 1.05, 1.4, 1.75, 2]); assert.strictEqual(beeps[5].f, 1760);
  assert(ev.filter((e) => e.type === 'kick')[0].t === 2, 'beat drops on GO');
  assert(ev.some((e) => e.type === 'rev' && e.t < 2));
});
ok('theme: everything inside 60 seconds, on the 128 BPM grid', () => {
  const ev = raceTrackEvents(raceVideoPlan(full));
  assert(ev.every((e) => e.t >= 0 && e.t + e.d <= RV_LEN + 1e-9));
  const kicks = ev.filter((e) => e.type === 'kick' && e.t < RV_LEN - 4);
  assert(kicks.every((e) => Math.abs(((e.t - 2) / (60 / RV_BPM)) - Math.round((e.t - 2) / (60 / RV_BPM))) < 1e-6));
  assert(kicks.length > 60);
});
ok('theme: a whoosh before each scene change, a final hit at the outro', () => {
  const p = raceVideoPlan(full), ev = raceTrackEvents(p), w = ev.filter((e) => e.type === 'whoosh');
  assert.strictEqual(w.length, p.scenes.length - 2);
  assert(ev.some((e) => e.type === 'crash' && e.t === RV_LEN - 4));
  assert(!ev.some((e) => ['lead', 'arp', 'hat'].includes(e.type) && e.t >= RV_LEN - 4), 'music settles for the outro');
});
ok('teaser caption: the day\'s highlights with no project name, link or Paper League', () => {
  const c = rvTeaserCaption({ ...full, whale: { usd: 6294, sym: 'pDAI' }, leader: { name: 'Wapx2', ret: 8.6 }, site: 'memepulse2024.github.io/Cluade' });
  assert.match(c, /🥇 A \+5\.0%  🥈 B \+3\.0%  🥉 C \+1\.0%/); assert.match(c, /🐋 Largest buy seen ≈ \$6\.3K of pDAI/);
  assert.match(c, /💸 Money in: pDAI \+\$24\.7K/); assert.match(c, /🌉 Ethereum bridge: \+\$101\.4K net/);
  assert.doesNotMatch(c, /coming|garage369/i); assert.match(c, /Not financial advice/);
  assert.doesNotMatch(c, /PulseSignal|memepulse|github|http|League|Wapx|robot|pretend/i);
});
ok('red days have no riser podium, even for a single token', () => {
  const d = {movers:[{sym:'A',pct:-4}]};
  assert.deepEqual(raceVideoPlan(d).scenes.map(x=>x.kind),['intro','pit','outro']);
  assert.match(rvTeaserCaption(d), /A −4.0%/);
  assert.doesNotMatch(rvTeaserCaption(d), /🥇/);
});
ok('untrusted symbols and internal fields cannot supply teaser links or branding', () => {
  const d = {...full, movers:[{sym:'PulseSignal',pct:1}], whale:{sym:'example.org',usd:300},
    flowIn:[{sym:'https://test',net:1}], move:{sym:'A',headline:'Visit example.com'}};
  assert.doesNotMatch(rvTeaserCaption(d),/PulseSignal|example|http|league/i);
  const p = raceVideoPlan(d);
  assert(!p.d.site && !p.d.leader && !p.d.move && !p.d.whale && !p.movers.length);
});
ok('red day: a single riser gets no podium (the grid and pit lane tell the story)', () => {
  const red = raceVideoPlan({ ...full, movers: [{ sym: 'A', pct: 0.8 }, { sym: 'B', pct: -1.1 }, { sym: 'C', pct: -1.9 }, { sym: 'D', pct: -5.2 }, { sym: 'E', pct: -7.2 }] });
  const kinds = red.scenes.map((s) => s.kind);
  assert(!kinds.includes('podium')); assert(kinds.includes('grid')); assert(kinds.includes('pit'));
  assert(raceVideoPlan(full).scenes.some((s) => s.kind === 'podium'));
});
// Capture text actually drawn on every scene and both poster layouts.
{
  const vm = require('node:vm');
  const sandbox = vm.createContext({formatPrice:v=>String(v)});
  vm.runInContext(require('node:fs').readFileSync('js/15g-race-video.js','utf8'),sandbox);
  const labels = [];
  const gradient = ()=>({addColorStop(){}});
  const ctx = new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    measureText:s=>({width:s.length*10}),fillText:s=>labels.push(s)}, {get:(o,k)=>o[k] || (()=>{})});
  const data = {...full, capturedAt:Date.parse('2026-12-20T23:59Z'), site:'secret.example', leader:{name:'Paper League'},rpm:{...full.rpm,score:100,label:'Redline'}};
  const plan = sandbox.raceVideoPlan(data);
  for(let frame=0; frame<600; frame++) sandbox.raceVideoFrame(ctx,plan,frame/10);
  sandbox.rvPoster(ctx,data);
  sandbox.rvPoster(ctx,{movers:full.movers});
  const output = labels.join('\n');
  assert.match(output,/REDLINE · 100\/100/);
  assert.match(output,/TRACKED MOVES/);
  assert.match(output,/20 Dec 2026, 23:59 UTC/);
  assert.match(rvTeaserCaption(data),/20 Dec 2026, 23:59 UTC/);
  assert.deepEqual([...new Set(labels.filter(l=>/^\$0\./.test(l)))],['$0.000005200']);
  const down = {...full, bridge:{in:0,out:9000}};
  assert.match(rvTeaserCaption(down), /Ethereum bridge: −\$9.0K net/);
  assert(raceVideoPlan(down).scenes.some(s=>s.kind==='bridge'));
  assert(!raceVideoPlan({...full,bridge:{in:12000}}).scenes.some(s=>s.kind==='bridge'));
  assert.doesNotMatch(output,/secret.example|pulsesignal|league|github|https?:|10[1-9]\/100|0x4005/i);
}

for (const launched of [true,false]) {
  ok('daily recap respects PUBLIC_LAUNCH=' + launched + ' on all four exports', () => {
    const vm = require('node:vm');
    const env = vm.createContext({PUBLIC_LAUNCH:launched});
    vm.runInContext(require('node:fs').readFileSync('js/15g-race-video.js','utf8'),env);
    const text = [];
    const gradient = () => ({addColorStop(){}});
    const ctx = new Proxy({fillText:s=>text.push(s),measureText:()=>({width:10}),
      createLinearGradient:gradient,createRadialGradient:gradient}, {get:(o,k)=>o[k] ?? (()=>{})});
    function check() {
      const output = text.join(' ');
      assert.doesNotMatch(output,/coming soon|where.s this from|something.s coming|example\.org|Paper League/i);
      assert.match(output,/not financial advice/i);
      if (launched) assert.match(output,/garage369\.win/);
      else assert.doesNotMatch(output,/garage369|https?:/i);
      text.length=0;
    }
    const data={movers:[{sym:'HEX',pct:-1}],site:'example.org'};
    env.raceVideoFrame(ctx,env.raceVideoPlan(data),59);
    if (launched) assert.ok(text.includes('GARAGE369'));
    check();
    env.rvPoster(ctx,data);check();
    env.rvPoster(ctx,{...data,bridge:{in:100,out:200}});check();
    text.push(env.rvTeaserCaption(data));check();
  });
}
console.log(`race video: all ${n} checks passed`);
