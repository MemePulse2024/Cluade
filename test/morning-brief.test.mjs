// The morning summary (supabase/functions/morning-brief/brief.mjs). Run: node test/morning-brief.test.mjs
import assert from 'node:assert/strict';
import { morningBrief } from '../supabase/functions/morning-brief/brief.mjs';
const r = (day, sym, on, c) => ({ day, sym, on_trend: on, close_usd: String(c) });
const rows = [r('2026-12-20', 'PLS', true, 0.0000052), r('2026-12-20', 'HEX', false, 0.0011), r('2026-12-20', 'INC', true, 0.26),
  r('2026-12-19', 'PLS', true, 0.000005), r('2026-12-19', 'HEX', true, 0.00123), r('2026-12-19', 'INC', true, 0.24)];
const whale = { buys: { real: [{ usd: 6200, sym: 'pDAI' }] }, sells: { real: [{ usd: 3900, sym: 'PLS' }] } };
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const b = morningBrief(rows, whale);
t('PLS price and its move on the day', () => assert.match(b.body, /PLS \$0\.00000520 \(\+4\.0% on the day\)/));
t('trend count and what changed overnight', () => { assert.match(b.body, /▲ 2 up · ▼ 1 down/); assert.match(b.body, /HEX turned down ▼/); });
t('biggest moves, largest first, PLS not repeated', () => assert.match(b.body, /Biggest moves: HEX −10\.6% · INC \+8\.3%/));
t("yesterday's biggest whale buy and sell", () => { assert.match(b.body, /\$6\.2K of pDAI/); assert.match(b.body, /\$3\.9K of PLS/); });
t('dated by the close it describes, never advice', () => { assert.equal(b.day, '2026-12-20'); assert.match(b.title, /close 2026-12-20/); assert.match(b.body, /not financial advice/); });
t('no changes overnight is said plainly', () => assert.match(morningBrief(rows.map((x) => ({ ...x, on_trend: true })), null).body, /No changes overnight/));
t('one day only, no whale report: still a summary', () => { const one = morningBrief(rows.filter((x) => x.day === '2026-12-20'), null); assert.ok(one.body.includes('PLS')); assert.doesNotMatch(one.body, /Biggest moves|🐋/); });
t('nothing recorded: nothing sent', () => assert.equal(morningBrief([], null), null));
t('outside labels are cleaned (sent as plain text)', () => assert.match(morningBrief(rows, { buys: { real: [{ usd: 9, sym: '<b>x' }] } }).body, /\$9 of bx/));
console.log(`morning-brief: all ${n} checks passed`);
