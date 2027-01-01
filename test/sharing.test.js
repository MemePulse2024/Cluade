// What people share: the picture tells the whole truth by itself, a tap saves one file, and a broken recording is never handed over.
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8'), tick = () => new Promise((r) => setImmediate(r));
let n = 0; const ok = async (name, fn) => { await fn(); n++; console.log('  ✔ ' + name); };
const said = [];   // every word drawn: { s, x, y }
const pen = (width = 10) => new Proxy({ fillText: (s, x, y) => said.push({ s: String(s), x, y }), measureText: (s) => ({ width: String(s).length * width }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
const words = () => said.map((w) => w.s).join('\n');

(async () => {
  await ok('sharing: cancel says nothing, a second tap saves nothing behind the open menu, and two taps save one file', async () => {
    let fails = null, saved = [], copied = [], now = 1e6; const nav = { clipboard: { writeText: async (t) => { copied.push(t); } } };
    const env = vm.createContext({ navigator: nav, Date: { now: () => now }, setTimeout() {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
      document: { body: { append() {} }, createElement: () => ({ click() { saved.push(this.download); }, remove() {} }) } });
    vm.runInContext(read('15h-year-run').split("if (typeof document!=='undefined')")[0], env);
    const file = { name: 'a.png' };
    nav.canShare = () => true; nav.share = async () => { if (fails) throw Object.assign(Error(), { name: fails }); };
    assert.equal(await env.shareWithWords(file, 'hi'), '');
    fails = 'AbortError'; assert.equal(await env.shareWithWords(file, 'hi'), '');
    fails = 'InvalidStateError'; assert.match(await env.shareWithWords(file, 'hi'), /already open/); assert.equal(saved.length, 0);
    fails = 'NotAllowedError'; assert.match(await env.shareWithWords(file, 'hi'), /words are copied/); await env.shareWithWords(file, 'hi'); assert.deepEqual(saved, ['a.png']); assert.equal(copied[0], 'hi');
    now += 2000; delete nav.share; await env.shareWithWords(file, 'hi'); assert.equal(saved.length, 2);
  });

  const low = '0x' + 'a'.repeat(40), cards = (more) => { const env = vm.createContext({ PUBLIC_LAUNCH: true, PLS_NATIVE: 'pls', psSite: () => 'garage369.win', priceAgeOk: () => false, getTokenMeta: () => ({ symbol: 'HEX' }), Promise,
    document: { createElement: () => { const c = { getContext: () => pen(14) }; env.canvas = c; return c; } }, signalFresh: (r) => !!r, shToday: () => true, ...more }); vm.runInContext(read('25-share-card'), env); return env; };
  await ok('token picture: history still loading is never "not enough history"; the saved reading stands in', async () => {
    const env = cards({ shield: { res: { [low]: { loading: true } } }, liveNow: { rows: { [low]: { t: 1, shield_official: false, shield_n: 20 } } } });
    assert.match(env.cardTrend(low).text, /Downtrend.*below its 20-day average/); assert.equal(env.cardTrend(low).lvl, 'danger');
    env.liveNow.rows = {}; assert.equal(env.cardTrend(low), null); assert.equal(vm.runInContext('shareReady', env)(low).shield, false);
    said.length = 0; env.drawShareCard(low); assert.doesNotMatch(words(), /Not enough daily history/); assert.match(words(), /Not read yet/);
    env.shield.res[low] = { ready: false, n: 30 }; assert.match(env.cardTrend(low).text, /Not enough daily history/);
    env.shield.res[low] = { ready: true, on: true, N: 50, since: 1798675200 }; assert.match(env.cardTrend(low).text, /Uptrend since 31 Dec: last daily close above its 50-day/);
  });
  await ok('token picture: every warning is on it in full, above the footer, with the time; good news is what gets left out, and it says so', async () => {
    const bad = Array.from({ length: 9 }, (_, i) => ({ lvl: 'danger', text: `Warning number ${i} about this token that is long enough to need three whole lines on the picture because it explains at some length what the owner of the contract can still do, ending with last${i}` }));
    const env = cards({ contractChecks: { [low]: { verdict: { lvl: 'danger', text: 'Careful' }, items: [{ lvl: 'ok', text: 'fine one' }, ...bad, { lvl: 'info', unread: true, text: "Couldn't check who owns it" }] } } });
    said.length = 0; env.drawShareCard(low); const out = words(), foot = said.filter((w) => w.s === 'garage369.win').at(-1).y;
    for (let i = 0; i < 9; i++) assert.match(out, new RegExp('last' + i)); assert.match(out, /Couldn't check who owns it/); assert.match(out, /1 more on the site/); assert.doesNotMatch(out, /fine one/);
    assert.ok(said.filter((w) => /last8/.test(w.s)).at(-1).y < foot - 40); assert.ok(env.canvas.height > 1350); assert.match(out, /\d{4}, \d\d:\d\d UTC/);
  });

  const race = (more) => { const env = vm.createContext({ PUBLIC_LAUNCH: true, ...more }); vm.runInContext(read('15g-race-video'), env); return env; };
  const day = { capturedAt: Date.parse('2027-01-01T20:22Z'), flips: [], rpm: { score: 50, label: 'Cruising', n: 6, up: 2, yesterday: 9, liquidity: 9, activity: 0 }, whales: [{ sym: 'PLS', usd: 9 }, { sym: 'HEX', usd: 8 }], whale: { sym: 'PLS', usd: 9 } };
  const mv = (...x) => x.map(([sym, pct]) => ({ sym, pct }));
  await ok('race picture: the biggest fall is always on it, and a red day shows the worst, not the mildest', async () => {
    const env = race(), top = (...x) => Array.from(env.rvPosterTop(mv(...x).sort((a, b) => b.pct - a.pct)).list, (m) => m.sym).join();
    assert.equal(top(['A', 9], ['B', 5], ['C', 4], ['D', -8]), 'A,B,D'); assert.equal(top(['A', -1], ['B', -2], ['C', -3], ['D', -88]), 'D,C,B');
    assert.equal(top(['A', 9], ['B', 5], ['C', 4], ['D', -0.01]), 'A,B,C'); assert.equal(top(['A', 9], ['B', -5], ['C', -6], ['D', -7]), 'A,D,C');
    said.length = 0; env.rvPoster(pen(), { ...day, movers: mv(['A', 9], ['B', 5], ['C', 4], ['EFALL', -8]) }); assert.match(words(), /EFALL\n−8\.0%/); assert.match(words(), /BIGGEST DROP/); assert.match(words(), /24 hours to 1 Jan 2027, 20:22 UTC/);
  });
  await ok('race video: a move of 0.0% is neither a riser nor a faller, and the site and the date are on every frame', async () => {
    const env = race(), P = env.raceVideoPlan({ ...day, movers: mv(['A', 3], ['B', 2], ['C', 0.01], ['D', -0.02]) });
    assert.ok(!P.scenes.some((s) => s.kind === 'pit')); assert.equal(vm.runInContext('rvPct', env)(-0.02), '0.0%'); assert.equal(vm.runInContext('rvPct', env)(-1), '−1.0%');
    for (let t = 0.5; t < 60; t += 1) { said.length = 0; env.raceVideoFrame(pen(), P, t); assert.match(words(), /garage369\.win/, 't=' + t); assert.match(words(), /1 Jan 2027, 20:22 UTC/, 't=' + t); }
    assert.doesNotMatch(env.rvTeaserCaption({ ...day, movers: mv(['A', 3], ['D', -0.02]) }), /drop/);
  });
  await ok('race video: leaving the screen stops the recording, says so and offers nothing to save', async () => {
    const buttons = [], on = {}, status = {}, recs = [], controls = { children: buttons, replaceChildren() { buttons.length = 0; }, append(b) { b.focus = () => {}; buttons.push(b); } };
    const track = { stop() {} }, canvas = { getContext: () => pen(), captureStream: () => ({ getTracks: () => [track], addTrack() {} }) }, sheet = { setAttribute() {}, remove() {}, querySelector: (k) => ({ canvas, '.rv-status': status, '.rv-btns': controls, '.rv-bar i': { style: {} } }[k]) };
    const document = { hidden: false, body: { append() {} }, getElementById: () => null, createElement: (k) => (k === 'dialog' ? sheet : {}), addEventListener: (k, f) => { on[k] = f; }, removeEventListener: (k) => { delete on[k]; } };
    const env = race({ document, window: {}, navigator: {}, performance: { now: () => 0 }, requestAnimationFrame() {}, setTimeout, clearTimeout, File, Blob, PLS_NATIVE: 'pls', priceAgeOk: () => false,
      MediaRecorder: class { static isTypeSupported() { return true; } constructor() { this.state = 'inactive'; recs.push(this); } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable({ data: { size: 9 } }); this.onstop(); } } });
    const tap = (t) => buttons.find((b) => b.textContent.includes(t)).onclick();
    await env.openRaceVideo({ movers: mv(['PLS', 1]) }); tap('Music on'); tap('Record 60s'); await tick(); await tick(); assert.equal(recs[0].state, 'recording'); assert.match(status.textContent, /Recording/);
    document.hidden = true; on.visibilitychange(); await tick();
    assert.equal(recs[0].state, 'inactive'); assert.match(status.textContent, /Stopped.*Nothing was saved/); assert.ok(!buttons.some((b) => /Save video|Share video/.test(b.textContent))); assert.ok(buttons.some((b) => /Record 60s/.test(b.textContent)));
    document.hidden = false; tap('Record 60s'); await tick(); await tick(); assert.equal(recs.length, 2); assert.equal(recs[1].state, 'recording');   // and it can be started again
    tap('Cancel'); assert.ok(!on.visibilitychange);
  });

  await ok('test pictures carry PRETEND MONEY at the top, and the result itself says past prices', async () => {
    for (const [f, kind] of [['08d-replay-card', "'BACKTEST'"], ['08d-replay-card', "'EVERY STRATEGY'"], ['08l-test-my-trade', "'TEST MY TRADE'"], ['08m-weekly-buy', '`BUY '], ['08n-copy-wallet', "'COPY A WALLET'"], ['08n-stake-or-hold', "'STAKE, HOLD OR TRADE'"]]) assert.ok(read(f).split('\n').some((l) => l.includes('cardKind(g, ') && l.includes(kind)), f + kind);
    const env = cards(); said.length = 0; env.cardKind(pen(), 'BACKTEST'); assert.match(words(), /BACKTEST\nPRETEND MONEY/); assert.match(read('08d-replay-card'), /'Past prices, pretend money',y\+47/);
  });
  await ok('every strategy: beating a holder who lost most of it is not called a win without how many made money', async () => {
    const { rpCmpPost } = require('../js/08d-replay-card.js'), row = (name, ret) => ({ name, ret, bh: -70.6, trades: 9, trust: { title: 'Not proven' } });
    const post = (unit, ...r) => rpCmpPost({ sym: 'PLSX', from: '1 Jan 2026', to: '31 Dec 2026', unit, hold: -70.6, pct: (v) => v + '%', risks: [], url: 'https://garage369.win/x', rows: r });
    assert.match(post('dollars', row('A', 22), row('B', -5), row('C', -30)), /3 of 3 beat just holding \(-70\.6%\), 1 made money/); assert.match(post('dollars', row('A', -2), row('B', -5)), /2 of 2 beat.*, none made money/); assert.match(post('PLS', row('A', 2), row('B', 5)), /all made PLS/);
  });
  await ok('whale picture: real dates, never "yesterday" or "last 24 hours"', async () => {
    global.tbWindow = require('../js/17a-whale-core.js').tbWindow; const { tbWhen } = require('../js/17c-whale-board.js'), now = Date.parse('2027-01-01T20:22Z');
    assert.equal(tbWhen(1, 0, now), '31 Dec 2026 (UTC)'); assert.equal(tbWhen(0, now - 3600e3, now), '24 hours to 1 Jan 2027, 19:22 UTC');
  });
  await ok('Year Run picture says the year and where it is from by itself; Wallet DNA words read as sentences', async () => {
    const env = vm.createContext({}); vm.runInContext(read('15g-race-video') + ';var cardLogo=()=>{};\n' + read('15h-year-run').split("if (typeof document!=='undefined')")[0], env);
    const d = { start: Date.UTC(2026, 0, 1) / 1000, end: Date.UTC(2027, 0, 1) / 1000, count: 1234, active: 90, streak: 5, contracts: 9, weekends: 1000, hour: 3, month: ['2026-05', 9], busy: [20600, 9], months: [], daily: [], route: ['HEX', 7], matched: 0 }, sc = env.yearScenes(d);
    said.length = 0; env.yearFrame(pen(), d, sc, sc.length * 4 - 0.05, true); const out = words(); assert.match(out, /MY 2026 ON PULSECHAIN/); assert.match(out, /garage369\.win/); assert.match(out, /1 Jan 2026 – 31 Dec 2026 UTC/); assert.doesNotMatch(out, /\d of \d|RACER|pool tokens/);
    assert.match(env.yearPost(d, 'garage369.win'), /https:\/\/garage369\.win\/#year-run$/);
    global.yearRange = env.yearRange; const { dnaCaption } = require('../js/15i-wallet-dna.js'), c = dnaCaption({ title: 'Night Owl', n: 1, active: 1, primary: 2, ranked: [{ fact: '9 from 00:00 to 05:59 UTC' }], start: d.start, end: d.end });
    assert.match(c, /^My PulseChain Wallet DNA: Night Owl\n1 PulseX swap on 1 day\. 9 from 00:00 to 05:59 UTC\.\n/); assert.ok(c.length <= 280);
  });
  console.log(`sharing: all ${n} checks passed`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
