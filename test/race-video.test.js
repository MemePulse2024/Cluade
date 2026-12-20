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
  assert.match(c, /🥇 A \+5\.0%  🥈 B \+3\.0%  🥉 C \+1\.0%/); assert.match(c, /🐋 Biggest buy: \$6\.3K of pDAI/);
  assert.match(c, /💸 Money in: pDAI \+\$24\.7K/); assert.match(c, /🌉 New money from Ethereum: \+\$101\.4K net/);
  assert.match(c, /Something’s coming to PulseChain/); assert.match(c, /Not financial advice/);
  assert.doesNotMatch(c, /PulseSignal|memepulse|github|http|League|Wapx|robot|pretend/i);
});
console.log(`race video: all ${n} checks passed`);
