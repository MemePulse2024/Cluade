// The daily whale report's message: top buys and sells, money flow, bridge, honest notes.
import assert from 'node:assert';
import { reportText } from '../supabase/functions/whale-daily/report.mjs';
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const r = { at: Date.UTC(2026, 11, 19, 19, 7) / 1000, n: 300, missing: [],
  buys: { real: [{ usd: 6294, sym: 'pDAI', who: '0x400555468cccae1c1b7dc3955319cd4b0f037a52' }, { usd: 5000, sym: 'PRVX', who: '0xb1add52b00000000000000000000000000c4a3' }], bots: 1 },
  sells: { real: [{ usd: 3900, sym: 'PLSX', who: '0xfe0a00000000000000000000000000000000a78d' }], bots: 0 },
  flowIn: [{ sym: 'pDAI', net: 24700 }], flowOut: [{ sym: 'WETH', net: -7600 }], bridge: { in: 232100, out: 130700 } };
const t = reportText(r, 'https://site/');
ok('top buys and sells, numbered, with short wallets', () => {
  assert.match(t, /🏆 Top buys \(real wallets\)\n1\. \$6\.3K pDAI · 0x4005…7a52\n2\. \$5\.0K PRVX/);
  assert.match(t, /🔻 Top sells \(real wallets\)\n1\. \$3\.9K PLSX · 0xfe0a…a78d/);
});
ok('money flow and the bridge', () => {
  assert.match(t, /💸 Money in: pDAI \+\$24\.7K/); assert.match(t, /🚪 Money out: WETH −\$7\.6K/);
  assert.match(t, /🌉 Bridge from Ethereum: \$232\.1K in · \$130\.7K out \(net \+\$101\.4K\)/);
});
ok('honest notes: bots left out, not advice, a link', () => {
  assert.match(t, /1 bigger trade by bot-like wallets left out/); assert.match(t, /not advice/); assert.match(t, /https:\/\/site\//);
  assert.match(t, /Sat 19 Dec/);
});
ok('missing data is said, empty lists say so, short enough for Telegram', () => {
  const m = reportText({ ...r, missing: ['PulseX v2'], sells: { real: [], bots: 0 }, bridge: null, flowIn: [], flowOut: [] }, 'x');
  assert.match(m, /⚠ PulseX v2 didn't fully answer/); assert.match(m, /🔻 Top sells \(real wallets\)\nnone found/);
  assert.doesNotMatch(m, /Bridge|Money in/);
  assert(t.length < 1500);
});
console.log(`whale-daily: all ${n} checks passed`);
