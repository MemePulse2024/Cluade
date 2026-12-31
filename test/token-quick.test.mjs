// Telegram /check: quick token look (supabase/functions/telegram-bot/token-quick.mjs). Run: node test/token-quick.test.mjs
import assert from 'node:assert/strict';
import { parseCheck, quickFacts, quickText } from '../supabase/functions/telegram-bot/token-quick.mjs';
const A = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', now = Date.UTC(2026, 11, 20);
const pair = (o = {}) => ({ chainId: 'pulsechain', baseToken: { address: A, symbol: 'HEX', name: 'HEX' }, quoteToken: { address: '0xa1077a294dde1b09bb078844df40758a5d0f9a27', symbol: 'WPLS' }, priceUsd: '0.0012', priceChange: { h24: -4.4 }, volume: { h24: 1000 }, liquidity: { usd: 500000 }, pairCreatedAt: now - 400 * 86400e3, ...o });
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
t('reads /check 0x… (and /check@bot 0x…), nothing else', () => {
  assert.equal(parseCheck('/check ' + A.toUpperCase().replace('0X', '0x')), A);
  assert.equal(parseCheck('/check@Pulsetermalbot ' + A), A);
  for (const bad of ['/check', '/check 0x123', '/check ' + A + ' extra', 'check ' + A]) assert.equal(parseCheck(bad), null);
});
t('a healthy token: liquidity, published code, holders', () => {
  const f = quickFacts(A, { pairs: [pair(), pair({ liquidity: { usd: 100000 } })], token: { symbol: 'HEX', name: 'HEX', holders: '381413' }, verified: true, now });
  assert.equal(f.flags.length, 0); assert.equal(f.good.length, 3); assert.match(f.good[0], /\$600\.0K across 2 pools/);
});
t('thin, new, unpublished and few holders are all flagged', () => {
  const f = quickFacts(A, { pairs: [pair({ liquidity: { usd: 3000 }, pairCreatedAt: now - 2 * 86400e3 })], token: { symbol: 'NEW', holders: '40' }, verified: false, now });
  assert.equal(f.flags.length, 4);
});
t('pDAI is named as the fork copy, never the $1 coin', () => {
  const P = '0x6b175474e89094c44da98b954eedeac495271d0f';
  const f = quickFacts(P, { pairs: [pair({ baseToken: { address: P, symbol: 'DAI', name: 'Dai Stablecoin' } })], token: { symbol: 'DAI', name: 'Dai Stablecoin' }, verified: true, now });
  assert.equal(f.sym, 'pDAI'); assert.doesNotMatch(f.name, /Stablecoin/); assert.match(f.flags[0], /isn't worth \$1/);
});
t('every copied Ethereum coin is named as one: "WETH" at $0.000005 is not Ether', () => {
  const W = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
  const f = quickFacts(W, { pairs: [pair({ baseToken: { address: W, symbol: 'WETH', name: 'Wrapped Ether' } })], token: { symbol: 'WETH', name: 'Wrapped Ether' }, verified: true, now });
  assert.equal(f.sym, 'pWETH'); assert.match(f.flags[0], /own copy of the Ethereum coin.*isn't worth the same$/);
});
t('a scam airdrop: name hidden (no tappable link), no "good" points', () => {
  const f = quickFacts(A, { pairs: [], token: { symbol: 'https://pcock.page.gd', name: 'Claim your reward', holders: '7283' }, verified: true, now });
  const txt = quickText(A, f, 'https://garage369.win/');
  assert.doesNotMatch(txt, /pcock|page\.gd|Claim your/); assert.equal(f.good.length, 0); assert.match(txt, /scam airdrop/);
});
t('a website in the name of a token with a real market is no scam, but is never repeated', () => {
  const f = quickFacts(A, { pairs: [pair()], token: { symbol: 'XGAME', name: 'XGAME.IO', holders: '7283' }, verified: true, now });
  const txt = quickText(A, f, 'https://garage369.win/');
  assert.doesNotMatch(txt, /scam airdrop|XGAME\.IO/); assert.match(txt, /XGAME/); assert.ok(f.good.length > 0);
});
t('every answer says it is not advice and not the full check', () => {
  const txt = quickText(A, quickFacts(A, { pairs: [pair()], token: null, verified: null, now }), 'https://garage369.win/');
  assert.match(txt, /not financial advice/); assert.match(txt, /not the full check/); assert.match(txt, /#t=0x2b59/);
});
// the whole answer, with every outside service played by the test
const PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', X = (c) => '0x' + c.repeat(40), TOK = X('7'), MID = X('9');
const pool = (id, dexId, b, q, usd, bp, qp) => ({ chainId: 'pulsechain', dexId, pairAddress: id, baseToken: { address: b, symbol: b === TOK ? 'TOK' : 'X' }, quoteToken: { address: q, symbol: q === TOK ? 'TOK' : 'X' }, priceUsd: String(bp), priceNative: String(bp / qp), liquidity: { usd, base: usd / 2 / bp, quote: usd / 2 / qp }, volume: { h24: 900 }, priceChange: { h24: 5 } });
const world = (down) => async (url, init) => {
  if (down.some((d) => url.includes(d))) throw new Error('down');
  const j = url.includes('search?') ? { pairs: [pool(X('b'), 'pulsex', PLS, TOK, 40000, 0.00001, 0.01)] } : url.includes('token-pairs/v1/pulsechain/' + TOK) ? [pool(X('a'), 'pulsex', TOK, PLS, 3000, 0.009, 0.00001), pool(X('c'), 'liberty-swap', TOK, MID, 900000, 0.01, 0.02)]
    : url.includes('pulsechain/' + MID) ? [pool(X('e'), 'pulsex', MID, PLS, 300000, 0.02, 0.00001), pool(X('f'), 'pulsex', MID, X('8'), 9e9, 0.02, 1)] : url.includes('graph.') ? { data: { token0: [], token1: [{ id: X('d') }, { id: X('a') }] } }
    : url.includes('pairs/pulsechain/') ? (assert.ok(url.endsWith('/' + X('d'))), { pairs: [pool(X('d'), 'pulsex', PLS, TOK, 20000, 0.00001, 0.01)] }) : url.includes('smart-contracts') ? { is_verified: true } : { symbol: 'TOK', name: 'Token', holders: '500' };
  return { ok: true, status: 200, json: async () => j };
};
const { tokenQuick } = await import('../supabase/functions/telegram-bot/token-quick.mjs'), { viaTok } = await import('../supabase/functions/telegram-bot/money.mjs');
let out = await tokenQuick(TOK, 'https://garage369.win/', world(['pulsechain/' + MID])); assert.match(out, /Liquidity \$63\.0K across 3 pools/); assert.match(out, /Price \$0\.01/); n++;
out = await tokenQuick(TOK, 'https://garage369.win/', world([])); assert.match(out, /Liquidity \$288\.0K across 4 pools, most of it on Liberty/, 'a pool against another token counts for what that one can pay out'); assert.match(out, /Price \$0\.01000 \(\+5\.0% 24h\)/); n++;
delete viaTok[MID]; out = await tokenQuick(TOK, 'https://garage369.win/', world(['search', 'graph.', 'pulsechain/' + MID])); assert.match(out, /Thin liquidity \(\$3\.0K\)/, 'the extras are down: the list as it is'); n++;
console.log(`token-quick: all ${n} checks passed`);
// group chats stay off until the owner switches them on at launch
import { readFileSync } from 'node:fs';
const bot = readFileSync(new URL('../supabase/functions/telegram-bot/index.ts', import.meta.url), 'utf8');
assert.match(bot, /\(await cfg\("tg_groups"\)\) !== "on"\) return new Response\("ok"\)/, 'groups gated by league_config tg_groups');
assert.match(bot, /\/\^\\\/\(check\|whales\)/, 'only /check and /whales in groups');
assert.match(bot, /< 10000\) return new Response\("ok"\)/, 'one answer per group every 10 seconds');
console.log('token-quick: group chat gate passed');
