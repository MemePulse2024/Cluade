// =========================================================================
// 7h. LENT, BORROWED AND STAKED: what the watched wallet keeps inside other PulseChain apps, and what it owes them.
//     Liquid Loans, EARN, FLEX and INC Printer (a loan against locked coins, the stability pool, the staked token), Phiat (deposits and loans),
//     staked VOUCH and its vPLS pool, staked PHAME and PHIAT. Also, for "Your liquidity": PulseX's dollar pool, the 9inch farm and the fees a V3
//     deposit has earned, and for "HEX stakes": the ones made through Hedron.
//     Every address below was found in the contracts themselves and checked against the explorer's published code, 2 Jan 2027: each app's loan
//     contract names its pool, its staking and its tokens, and they name it back. Phiat's tokens come from its own lending pool's list.
//     One request of 99 small questions for every wallet, asked beside the INC farm's; a second only for someone who has something.
//     A loan counts as money owed. If one side of a position has no price, none of it is counted. Read-only.
// =========================================================================
const WST_PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', WST_INC = '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d', WST_PLSX = '0x95b303987a60c71504d99aa1b13b4da07b0790ab', WST_HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39';
const WST_USDL = '0x0deed1486bc52aa0d3e6f8849cec5add6598a162', WST_PXDC = '0xeb6b7932da20c6d7b3a899d5887d86dfb09a6408', WST_HEXDC = '0x1fe0319440a672526916c232eaee4808254bdb00', WST_INCD = '0x144cd22aaa2a80fed0bb8b1deaddc51a53df1d50';
const WST_VPLS = '0x79bb3a0ee435f957ce4f54ee8c3cfadc7278da0c', WST_VOUCH = '0xd34f5adc24d8cc55c1e832bdf65fffdf80d1314f', WST_BBC = '0x8b4cfb020af9acad95ad80020ce8f67fbb2c700e';
const WST_DOLLARS = new Set([WST_USDL, WST_PXDC, WST_HEXDC, WST_INCD]);   // each app buys its own back for $1 of the locked coins
// [name, decimals]
const WST_T = { [WST_PLS]: ['PLS', 18], [WST_INC]: ['INC', 18], [WST_PLSX]: ['PLSX', 18], [WST_HEX]: ['HEX', 8], [WST_USDL]: ['USDL', 18], [WST_PXDC]: ['PXDC', 18], [WST_HEXDC]: ['HEXDC', 8], [WST_INCD]: ['INCD', 18],
  '0x9159f1d2a9f51998fc9ab03fbd8f265ab14a1b3b': ['LOAN', 18], '0xb513038bbfdf9d40b676f41606f4f61d4b02c4a2': ['EARN', 18], '0x9c6fa17d92898b684676993828143596894aa2a6': ['FLEX', 8], '0x6c203a555824ec90a215f37916cf8db58ebe2fa3': ['PRINT', 18],
  '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07': ['USDC', 6], '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f': ['USDT', 6], '0xefd766ccb38eaf1dfd701853bfce31359239f305': ['DAI', 18],
  '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c': ['WETH', 18], '0xb17d901469b9208b17d916112988a3fed19b5ca1': ['WBTC', 8], [WST_VPLS]: ['vPLS', 18], [WST_VOUCH]: ['VOUCH', 18], [WST_BBC]: ['BBC', 18],
  '0x8854bc985fb5725f872c8856bea11b917caeb2fe': ['PHAME', 18], '0x96e035ae0905efac8f733f133462f971cfa45db1': ['PHIAT', 18], '0x9663c2d75ffd5f4017310405fce61720af45b829': ['PHUX', 18],
  '0xf8bba8b1b1a05992b18051e4e79415364cbf4539': ['PHLP', 18], '0x7ee9946b082e197652bf5d4bdc2a034dbff4121b': ['PHLPv2', 18] };
// Four copies of one design. loan, pool, stake, left: their contracts; coin is locked, dollar is borrowed, gov is staked. back: how much of the debt the app
// put aside itself and takes care of when the loan is closed, so it isn't owed (the app's own closing function subtracts it too).
const WST_LOANS = [
  { app: 'Liquid Loans', loan: '0xd79bfb86fa06e8782b401bc0197d92563602d2ab', pool: '0x7bfd406632483ad00c6edf655e04de91a96f84bc', stake: '0x853f0cd4b0083edf7cff5ad9a296f02ffb71c995', left: '0x88742a6fd16a00fc671fff371e4cc8ff58378596', coin: WST_PLS, dollar: WST_USDL, gov: '0x9159f1d2a9f51998fc9ab03fbd8f265ab14a1b3b', back: 200, f: ['0xa957c0c2', '0x22052a34', '0x9f9d78ba', '0x4dd0dae3', '0x816ddaa1'] },
  { app: 'EARN', loan: '0x118b7cf595f6476a18538eaf4fbecbf594338b39', pool: '0x02e842db8d6c78d17cf8146009fb864094d95319', stake: '0xd92df13b6cd9ea8fc116b1865d2d72be41d74b1a', left: '0x4efe70632a7245e165164a0207a0e31a2b8cd63a', coin: WST_PLSX, dollar: WST_PXDC, gov: '0xb513038bbfdf9d40b676f41606f4f61d4b02c4a2', back: 50 },
  { app: 'FLEX', loan: '0xc2d0720721d48ce85e20dc9e01b8449d7edd14ce', pool: '0x271f576fd6de465231320a0f9997acb0c8b97e07', stake: '0xcec2c718cefdb3a515d3cc22e430b46933922ce4', left: '0xcdec6212560c03e62d7e2a74de22af70dea9a288', coin: WST_HEX, dollar: WST_HEXDC, gov: '0x9c6fa17d92898b684676993828143596894aa2a6', back: 50 },
  { app: 'INC Printer', loan: '0x248262ea52198643dd1512ce7a2c93b32a03e45f', pool: '0xfd2689b36e34453cb844637a7c8f1406a56ede92', stake: '0x35b99f29b3ec3276a2b3bb5863326b1c100aa160', left: '0xe295e3771bc62e1fa96e2adca7df803f5ba81d09', coin: WST_INC, dollar: WST_INCD, gov: '0x6c203a555824ec90a215f37916cf8db58ebe2fa3', back: 50 },
];
// Where a wallet's coins go to be locked, staked or lent, and come back from: calling one of these is never a sale (js/12's trades). open: where a loan is made and closed.
const WST_OPEN = ['0xa09bb56b39d652988c7e7d3665aa7ec7308bbf09', '0x9861ad36e1fcf4ae780e438fd101cab93e1039f1', '0x5b8575bd870a06a88fd6a2e4c68a66b2f74628cb', '0x41dcd47f482629e7f6db339b523b590fd8ed9ed9'];   // each named by its own loan contract
const WST_LOAN_F = ['0x1cdc4700', '0x389e92a5', '0xf5f1595d', '0x8b9345ad', '0x9beab5c0'];   // pool: deposit left, coins won, gov earned; stake: coins earned, dollars earned
// Phiat: [coin, its deposit token, its debt token]. Its other kind of loan (fixed rate) is switched off for every coin and nobody has one.
const WST_PHIAT = '0xc14b5de7fbdff428f64aa9e7e240ea342ee9a3a3', WST_PH = [
  [WST_PLS, '0x074e0878648de80359e1c07772a617899dd7b42a', '0x24acb8c0d86126ef0bd1e3454cf52c042b6e830a'], [WST_HEX, '0xb2b9ef896d5f3e519c18771f0ee4f62f188d89d4', '0x7ef0fdf765bc8cdda6878c5b14e62acfaa155e98'],
  [WST_PLSX, '0x2242e5fa475b07cc6d8e88cbe237f3ca3bfa9be0', '0x0d29b861cfa52f24dda9d3ae4637ce3c1179d453'], ['0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0x82ef9a75218a2bb3fa8f428dd07d813c935970c9', '0xc6794cdf9143cc571ed48a3f354496c95ffd74f4'],
  ['0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c', '0x97e15ba1f6abaec1209f4895aaa09a73ac71bf59', '0xbfa7d0ef04119b8c3b4d6794baed7ec6bc682e06'], ['0xb17d901469b9208b17d916112988a3fed19b5ca1', '0xb33b68d77b431227017206705671ddaf567d366e', '0xaed4849ec13f83c91f570a9d7749692e5e93a624'],
  ['0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x781ab98d69cea221abbb73f615b31632173b64fb', '0x3c81e9e18fbe4b1af7bb6ed249b92f905f6f9d7c'], ['0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', '0xb802659175de510d04f6d945970eafa68141fed6', '0xef66b290bec401cb04ffec06c101c47dbae8beca'],
  [WST_INC, '0xa6233896b1297440b89189b5349e7510fa0ee095', '0x5d70147d7f3d823cced17a0d93410f1af776e686'], [WST_USDL, '0x88dd843bf70f173ed549ed39f35222045592536a', '0x74581b2d6bfd4a680756ea31c9ed7a4e1e53f649'],
  [WST_HEXDC, '0x65856baf0244fd163a5400cc4832d713474fc9f9', '0xbe6d1f03e60b2701c1e3a5ab706515ba4f30ab1b'], [WST_PXDC, '0x7f78774e8a42e3d50bcaf1605d6ddde9572f9570', '0x20d5aa297b20f24f10cb7145a0cf6878efe8352a']];
const WST_STAKED = [['Phame', '0x42a0744fbc3d5d103856d61d14d45871ef533379', '0x8854bc985fb5725f872c8856bea11b917caeb2fe'], ['Phiat', '0xeaa92f835757a8b3fa4cbca3db9d2ea342651d44', '0x96e035ae0905efac8f733f133462f971cfa45db1']];
const WST_VSTAKE = '0x1e6ea7b288a6b07ec5efe4b28b1059d5643bcbba', WST_VPOOL = '0xf12894656c265d6bc5f3245fc92b224fa68bbf17';
const WST_3POOL = '0xe3acfa6c40d53c3faf2aa62d0a715c737071511c', WST_3LP = '0xc607606c0dc9b084d4e4458449963a975a762093', WST_3COINS = ['0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0xefd766ccb38eaf1dfd701853bfce31359239f305'];
const WST_APPS = new Set([...WST_OPEN, ...WST_LOANS.flatMap((L) => [L.pool, L.stake]), ...WST_STAKED.map(([, c]) => c), WST_VSTAKE, WST_VPOOL]);
const WST_9FARM = '0x444775ae2c82560337c86f6d62909a63381de4fd', WST_9MOST = 52, WST_HSIM = '0x8bd3d1472a656e312e94fb1bbdd599b8c51d18e3', WST_HSI_MOST = 300;
// Receipts for something counted here: never a token as well. (The dollar pool's share has no price of its own, and Phiat's deposit tokens can get a pool any day.)
const WST_RECEIPTS = new Set([WST_3LP, ...WST_PH.flatMap(([, d, o]) => [d, o])]);

// ---------- pure parts (tested in test/wallet-stakes.test.js) ----------
const wstWord = (h, i = 0) => {
  const word = typeof h === 'string' && h.startsWith('0x') && h.slice(2 + i * 64, 66 + i * 64);
  return /^[0-9a-f]{64}$/i.test(word) ? BigInt('0x' + word) : null;
};
const wstN = (big, t) => (big == null ? null : Number(big) / 10 ** WST_T[t][1]);
// Dollars for n of a token, or null when that can't be said. px: { address: { usd, liq } }, null when the price site didn't answer. The same rule as for tokens
// in the wallet: never more than the token's pool holds. Never invent a missing asset price. A loan in app dollars still owes its face amount when only its own quote is missing.
// An app dollar isn't tied to its pool: its own loan contract takes it in at any time for $1 of the locked coins, less about half a percent. So in a thin market it counts
// as $1, or less when quoted for less; what is owed never counts for less than $1 there, because nobody can buy that much at such a quote.
// (2 Jan 2027: every stability pool deposit above $3,820 PXDC was left out as "no reliable price": $62,000 of three people, in an app with $722,000 locked for $220,000.)
function wstUsd(n, t, px, debt = false) {
  if (!(n > 0)) return 0; if (!px) return null; const p = px[t];
  if (WST_DOLLARS.has(t)) {
    if (!(p?.usd > 0)) return debt && Object.keys(px).length ? n : null;
    return n * (p.liq >= 10000 && n * p.usd <= p.liq ? p.usd : debt ? Math.max(1, p.usd) : Math.min(1, p.usd));
  }
  if (!p || !(p.usd > 0)) return null; const v = n * p.usd;
  return LIQ_KNOWN.has(t) || v <= p.liq ? v : null;
}
// A position { app, what, has: [[token, n]], owes: [[token, n]], more: [[token, n]] } with its dollars. usd: what it holds, owe: what it owes, rew: what is waiting to
// be claimed. usd is null when a part of it has no price: a loan is never counted without what stands against it, nor the other way round.
function wstValue(p, px) {
  const sum = (l, debt = false) => l.reduce((a, [t, n]) => { const v = wstUsd(n, t, px, debt); return a == null || v == null ? null : a + v; }, 0), usd = sum(p.has), owe = sum(p.owes || [], true);
  const face = owe != null && !!px && (p.owes || []).some(([t]) => WST_DOLLARS.has(t) && !(px[t]?.usd > 0));
  const missingReward = (p.more || []).some(([t, n]) => wstUsd(n, t, px) == null);
  return { ...p, face, missingReward, usd: usd == null || owe == null ? null : usd, owe: usd == null || owe == null ? null : owe, rew: (p.more || []).reduce((a, [t, n]) => a + (wstUsd(n, t, px) || 0), 0) };
}
// Everything in apps, for the wallet's total. A = { rows, miss }; null = not read yet.
function wstSum(A) {
  if (!A) return null; const on = A.rows.filter((r) => r.usd != null);
  return { n: A.rows.length, usd: on.reduce((s, r) => s + r.usd + r.rew, 0), owe: on.reduce((s, r) => s + r.owe, 0), miss: A.miss, noPx: [...new Set(A.rows.flatMap(r => {
    if (r.usd == null) return [r.what.endsWith(' staked') ? r.what : `${r.app} ${r.what}`];
    return r.missingReward ? [`${r.app} rewards`] : [];
  }))] };
}
// Keep small debts too, even when deposits fall below the display threshold: the same rule for one wallet and for several. (pure)
const wstCounts = (X) => !!X && X.n > 0 && (X.usd >= 1 || X.owe > 0);
// The line under the wallet's value, or '' when there is nothing. X: as wstSum.
function wstLine(X, usd) {
  if (!wstCounts(X)) return ''; const net = X.usd - X.owe;
  return X.owe > 0 ? `${net < 0 ? '−' : ''}${usd(Math.abs(net))} in lending and staking apps: ${usd(X.usd)} there, ${usd(X.owe)} owed` : `${usd(X.usd)} in lending and staking apps`;
}
const wstOut = (X) => [X?.miss?.length ? `${X.miss.join(', ')} (couldn't be read just now)` : '', X?.noPx?.length ? `${X.noPx.join(', ')} (no reliable price)` : ''].filter(Boolean);
// Several wallets as one. (js/12m)
function wstAdd(a, b) { if (!b) return a; if (!a) return { ...b }; const u = (x, y) => [...new Set([...(x || []), ...(y || [])])]; return { n: a.n + b.n, usd: a.usd + b.usd, owe: a.owe + b.owe, miss: u(a.miss, b.miss), noPx: u(a.noPx, b.noPx) }; }

// ---------- reading the chain ----------
// The one request every wallet gets. Answers stay in this order: see wstSplit.
function wstAsk(addr) {
  const me = pad32(addr), q = (to, f) => apvCall(to, f + me), n64 = (n) => n.toString(16).padStart(64, '0');
  return [...WST_LOANS.flatMap((L) => [q(L.loan, '0xb91af97c'), q(L.pool, '0xfc7e286d'), q(L.stake, '0x16934fc4'), q(L.left, '0x9b56d6c9')]), ...WST_PH.flatMap(([, d, o]) => [q(d, '0x70a08231'), q(o, '0x70a08231')]),
    ...WST_STAKED.map(([, c]) => q(c, '0x60217267')), q(WST_VSTAKE, '0xdb0987a7'), q(WST_VPOOL, '0xec7d5860'), q(WST_VPOOL, '0xf51c1296'), q(WST_3LP, '0x70a08231'), apvCall(WST_PHIAT, '0xd1946dbc'),
    ...Array.from({ length: WST_9MOST }, (_, i) => apvCall(WST_9FARM, '0x93f1a40b' + n64(i) + me))];
}
function wstSplit(r) {
  let i = 0; const take = (n) => r.slice(i, i += n);
  return { loans: WST_LOANS.map(() => take(4)), ph: WST_PH.map(() => take(2)), staked: take(WST_STAKED.length), vouch: take(3), lp3: take(1)[0], phList: take(1)[0], farm: take(WST_9MOST) };
}
// The RPC helper can fall back to the second server. Bound the entire read too:
// a server can send headers in time but stall while returning the JSON body.
async function wstBound(read, ms) {
  let timer;
  try {
    return await Promise.race([read(), new Promise(resolve => { timer = setTimeout(() => resolve(null), ms); })]);
  } catch (_) { return null; }
  finally { if (timer != null) clearTimeout(timer); }
}
async function wstBatch(calls) {
  const r = await wstBound(() => aplAsk(calls), 24000);
  return calls.map((_, i) => typeof r?.[i] === 'string' && /^0x(?:[0-9a-f]{64})+$/i.test(r[i]) ? r[i] : null);
}
const wstFirst = (addr) => wstBatch(wstAsk(addr)).then(wstSplit);
// Pool shares staked in the 9inch farm, added to those in the INC farm (js/12g): staked[pair] gets amt, f9 (the 9inch part) and bbc (waiting to be claimed).
async function wstFarm9(addr, W, staked, doubt) {
  if (W.farm.some((x) => x == null)) doubt.push('the 9inch farm couldn\'t be read');
  const on = W.farm.map((h, i) => ({ i, amt: wstWord(h) })).filter((x) => x.amt > 0n); if (!on.length) return;
  const n64 = (n) => n.toString(16).padStart(64, '0'), r = await wstBatch(on.flatMap((x) => [apvCall(WST_9FARM, '0x78ed5d1f' + n64(x.i)), apvCall(WST_9FARM, '0xddaf5c4c' + n64(x.i) + pad32(addr))]));
  on.forEach((x, k) => {
    const pair = r[k * 2] && r[k * 2].length >= 66 ? '0x' + r[k * 2].slice(26, 66).toLowerCase() : ''; if (!pair || r[k * 2 + 1] == null) doubt.push('some 9inch farm stakes couldn\'t be read'); if (!pair) return;
    const o = staked[pair] ||= { amt: 0n, inc: 0n }; o.amt += x.amt; o.f9 = (o.f9 || 0n) + x.amt; o.bbc = (o.bbc || 0n) + (wstWord(r[k * 2 + 1]) || 0n);
  });
}
// What is in the apps, in tokens. miss: apps that didn't answer.
async function wstApps(addr, W) {
  const rows = [], miss = new Set(), me = pad32(addr), big = (h, i) => wstWord(h, i) || 0n, more = [];
  const ask = (app, calls, then) => more.push({ app, calls, then }), pos = (app, what, has, o = {}) => rows.push({ app, what, has: has.filter(([, n]) => n > 0), owes: [], more: [], ...o });
  WST_LOANS.forEach((L, k) => {
    const [loan, pool, stake, left] = W.loans[k], f = L.f || WST_LOAN_F; if (wstWord(loan, 1) == null || [pool, stake, left].some((x) => x == null)) miss.add(L.app);
    const debt = Math.max(0, (wstN(wstWord(loan, 0), L.dollar) || 0) - L.back), coin = wstN(wstWord(loan, 1), L.coin) || 0;
    if (coin > 0) pos(L.app, 'loan', [[L.coin, coin]], { owes: debt > 0 ? [[L.dollar, debt]] : [] });
    if (big(left) > 0n) pos(L.app, 'left over from a closed loan, waiting to be claimed', [[L.coin, wstN(wstWord(left), L.coin)]]);
    if (big(pool) > 0n) ask(L.app, [0, 1, 2].map((i) => apvCall(L.pool, f[i] + me)), (r) => pos(L.app, 'stability pool', [[L.dollar, wstN(wstWord(r[0]), L.dollar)]], { more: [[L.coin, wstN(wstWord(r[1]), L.coin)], [L.gov, wstN(wstWord(r[2]), L.gov)]] }));
    if (big(stake) > 0n) ask(L.app, [3, 4].map((i) => apvCall(L.stake, f[i] + me)), (r) => pos(L.app, `${WST_T[L.gov][0]} staked`, [[L.gov, wstN(wstWord(stake), L.gov)]], { more: [[L.coin, wstN(wstWord(r[0]), L.coin)], [L.dollar, wstN(wstWord(r[1]), L.dollar)]] }));
  });
  const phComplete = W.ph.flat().every(x => x != null) && wstWord(W.phList, 1) === BigInt(WST_PH.length) && wstWord(W.phList, 1 + WST_PH.length) != null;
  if (!phComplete) miss.add('Phiat');   // a coin Phiat added since would be missed: say so
  const inn = WST_PH.map(([t], i) => [t, wstN(wstWord(W.ph[i][0]), t) || 0]).filter(([, n]) => n > 0), owes = WST_PH.map(([t], i) => [t, wstN(wstWord(W.ph[i][1]), t) || 0]).filter(([, n]) => n > 0);
  if (inn.length || owes.length) { if (phComplete) pos('Phiat', owes.length ? 'deposits and loans' : 'deposits', inn, { owes }); }
  const under = Object.fromEntries(WST_PH.map(([t, d]) => [d, t]));
  WST_STAKED.forEach(([app, c, t], k) => {
    if (W.staked[k] == null) miss.add(app); if (!(big(W.staked[k]) > 0n)) return;
    ask(app, [apvCall(c, '0xdc01f60d' + me)], ([r]) => {
      const count = Number(wstWord(r, 1)), rewards = [];
      if (wstWord(r) !== 32n || count > 30 || wstWord(r, 1 + count * 2) == null) { miss.add(app); return; }
      for (let i = 0; i < count; i++) {
        const a = '0x' + r.slice(2 + (2 + i * 2) * 64 + 24, 2 + (3 + i * 2) * 64).toLowerCase(), u = under[a] || a;
        if (WST_T[u]) rewards.push([u, wstN(wstWord(r, 3 + i * 2), u)]);
        else if (big(r, 3 + i * 2)) miss.add(app + ' rewards');
      }
      pos(app, `${WST_T[t][0]} staked`, [[t, wstN(wstWord(W.staked[k]), t)]], { more: rewards });
    });
  });
  const [vs, vp, vu] = W.vouch; if (!vs || wstWord(vp, 2) == null || wstWord(vu, 1) == null) miss.add('Vouch');
  // the vPLS pool pays in vPLS, which is worth what it can be handed in for in PLS: word 2 is that, in PLS
  const inPool = wstN(wstWord(vp, 1), WST_VPLS) || 0, each = inPool > 0 ? wstN(wstWord(vp, 2), WST_PLS) / inPool : 0, going = wstN(wstWord(vu, 1), WST_VPLS) || 0;
  if (big(vs) > 0n || inPool > 0) ask('Vouch', [apvCall(WST_VSTAKE, '0x8e09136f' + me)], ([r]) => {
    if (wstWord(r, 8) == null) { miss.add('Vouch'); return; }
    const w = (a) => a.reduce((s, i) => s + Number(big(r, i)) / 1e18, 0), rew = [[WST_VOUCH, w([0, 3, 6])], [WST_VPLS, w([1, 4, 7])], [WST_PLS, w([2, 5, 8])]];
    if (big(vs) > 0n) pos('Vouch', 'VOUCH staked', [[WST_VOUCH, wstN(wstWord(vs), WST_VOUCH)]], { more: rew });
    if (inPool > 0 && !(each > 0)) miss.add('Vouch');
    if (inPool > 0 && each > 0) pos('Vouch', 'vPLS pool', [[WST_VPLS, inPool]], { each, more: big(vs) > 0n ? [] : rew });
  });
  if (going > 0) pos('Vouch', 'vPLS being unlocked', [[WST_VPLS, going]]);
  if (more.length) {
    const r = await wstBatch(more.flatMap((x) => x.calls)); let i = 0;
    for (const x of more) { const part = r.slice(i, i += x.calls.length); if (part.some((h) => h == null || h === '0x')) miss.add(x.app); else x.then(part); }
  }
  const keep = rows.filter((x) => x.has.length || x.owes.length); for (const x of keep) x.more = x.more.filter(([, n]) => n > 0);
  return { rows: keep, miss: [...miss] };
}
// { address: { usd, liq } }, or null when the price site didn't answer.
async function wstPrices(toks) {
  const want = [...new Set(toks)], px = {}; if (!want.length) return px;
  try {
    for (let i = 0; i < want.length; i += 30) {
      const r = await fetchWithTimeout(`https://api.dexscreener.com/tokens/v1/pulsechain/${want.slice(i, i + 30).join(',')}`, {}, 10000), j = r.ok ? await r.json() : null; if (!Array.isArray(j)) return null;
      for (const t of want.slice(i, i + 30)) { const q = poolPrice(t, j); if (Number.isFinite(q.usd) && q.usd > 0) px[t] = { usd: q.usd, liq: q.liq }; }
    }
    return px;
  } catch (_) { return null; }
}
// The apps with their dollars, for lpv.apps.
async function wstRead(addr, first) {
  const A = await wstApps(addr, await first); if (!A.rows.length) return A;
  const px = await wstBound(() => wstPrices([...A.rows.flatMap((r) => [...r.has, ...r.owes, ...r.more].map(([t]) => t)), ...(A.rows.some((r) => r.app === 'Vouch') ? [WST_VPLS, WST_PLS] : [])]), 12000), each = A.rows.find((r) => r.each)?.each || 0;
  if (px?.[WST_VPLS] && each > 0 && px[WST_PLS]) px[WST_VPLS] = { usd: Math.min(px[WST_VPLS].usd, each * px[WST_PLS].usd), liq: Infinity };   // can be handed in for PLS, so a thin market doesn't matter
  return { rows: A.rows.map((r) => wstValue(r, px)), miss: px ? A.miss : [...A.miss, 'DexScreener prices'] };
}
// PulseX's dollar pool (USDT, USDC, DAI): a share of it, as a row for "Your liquidity".
async function wstThree(addr, W, doubt) {
  if (W.lp3 == null) { doubt.push('PulseX\'s dollar pool couldn\'t be read'); return []; }
  const mine = wstWord(W.lp3) || 0n; if (!(mine > 0n)) return [];
  const n64 = (n) => n.toString(16).padStart(64, '0'), r = await wstBatch([...[0, 1, 2].map((i) => apvCall(WST_3POOL, '0x4903b0d1' + n64(i))), apvCall(WST_3LP, '0x18160ddd')]), all = wstWord(r[3]);
  if (r.some((x) => x == null) || !(all > 0n)) { doubt.push('PulseX\'s dollar pool couldn\'t be read'); return []; }
  return [{ pair: WST_3POOL, dex: 'PulseX stable', lp: Number(mine) / 1e18, share: Number(mine) / Number(all), three: WST_3COINS.map((t, i) => [t, wstN(wstWord(r[i]), t) * (Number(mine) / Number(all))]), inc: 0n, incN: 0, incUsd: 0, farmPart: 0 }];
}
// Fees a V3 deposit has earned and not collected: what its contract would pay out if the owner collected now. Only asked, never done.
const wstFeeAsk = (addr, x) => ({ method: 'eth_call', params: [{ from: addr, to: x.m, data: '0xfc6f7865' + BigInt(x.id).toString(16).padStart(64, '0') + pad32(addr) + 'f'.repeat(32).padStart(64, '0').repeat(2) }, 'latest'] });
// HEX stakes made through Hedron: each is a small contract with one HEX stake in it, in the wallet's list at Hedron or as a collectible. h: the two counts
// (asked with the wallet's own stakes). → { list: [{ hsi, hex: answer of stakeLists }], missed }
// (Hedron also lends against them, but on 2 Jan 2027 all such loans together were 3,940 HDRN, under a cent: not read.)
async function wstHsi(addr, h) {
  if (wstWord(h?.[0]) == null || wstWord(h?.[1]) == null) return { list: [], missed: 1 };
  const n = Number(wstWord(h[0]) || 0n), m = Number(wstWord(h[1]) || 0n); if (!(n + m)) return { list: [], missed: 0 };
  const n64 = (x) => x.toString(16).padStart(64, '0'), me = pad32(addr), a = Math.min(n, WST_HSI_MOST), b = Math.min(m, WST_HSI_MOST), adr = (x) => (x && x.length >= 66 && BigInt(x.slice(0, 66)) > 0n ? '0x' + x.slice(26, 66).toLowerCase() : '');
  const first = await wstBatch([...Array.from({ length: a }, (_, i) => apvCall(WST_HSIM, '0xf2b29141' + me + n64(i))), ...Array.from({ length: b }, (_, i) => apvCall(WST_HSIM, '0x2f745c59' + me + n64(i)))]);
  const ids = first.slice(a).filter((x) => x && x.length >= 66), tok = ids.length ? await wstBatch(ids.map((x) => apvCall(WST_HSIM, '0x1322e104' + x.slice(2, 66)))) : [];
  const at = [...first.slice(0, a), ...tok].map(adr).filter(Boolean), r = at.length ? await wstBatch(at.map((x) => apvCall(HEX_C, '0x2607443b' + pad32(x) + n64(0)))) : [];
  const list = at.map((hsi, k) => ({ hsi, hex: r[k] })).filter(x => wstWord(x.hex, 6) != null);
  return { list, missed: n + m - list.length };
}

// ---------- the card ----------
function wstRow(r) {
  const say = (l) => l.map(([t, n]) => `${formatCompactUnits(n)} ${WST_T[t][0]}`).join(' + '), net = r.usd == null ? null : r.usd - r.owe, rew = r.more.filter(([t, n]) => n >= 0.005 || WST_T[t][1] === 8 && n > 0.0001);
  const shown = rew.length && (r.rew >= 0.01 || rew.some(([, n]) => n >= 1));
  return `<div class="hx-row">
    <div class="flex justify-between gap-2 text-[12px]"><b class="text-white">${r.app} <span class="font-normal text-slate-400">· ${r.what}</span></b><b class="text-white text-right whitespace-nowrap">${net == null ? 'no reliable price' : `${net < 0 ? '−' : ''}${formatCompactUsd(Math.abs(net))}`}</b></div>
    ${r.has.length ? `<div class="text-[11px] text-slate-200">${r.owes.length || r.what === 'loan' ? 'Locked' : 'Inside now'}: ${say(r.has)}${r.owes.length && r.usd != null ? ` (${formatCompactUsd(r.usd)})` : ''}</div>` : ''}
    ${r.owes.length ? `<div class="text-[11px] text-solarAmber">Owed: ${say(r.owes)}${r.owe != null ? ` (${formatCompactUsd(r.owe)})` : ''}</div>` : ''}
    ${r.face ? `<div class="text-[11px] text-solarAmber">No market quote for the debt. Estimated at $1 per app dollar owed.</div>` : ''}
    ${r.missingReward ? `<div class="text-[11px] text-solarAmber">Rewards without a reliable price are left out.</div>` : ''}
    ${shown ? `<div class="text-[11px] text-pulseCyan">${say(rew)} waiting to be claimed${r.rew >= 0.01 ? ` (${formatCompactUsd(r.rew)})` : ''}</div>` : ''}</div>`;
}
// Only there for a wallet that has something in these apps, or when one of them couldn't be read.
function wstRender(el = $('apps-card')) {
  if (!el) return; const A = isAddr(wallet.address) && lpv.addr === wallet.address && lpv.at > 0 ? lpv.apps : null, on = !!A && (A.rows.length > 0 || A.miss.length > 0);
  el.classList.toggle('hidden', !on); if (!on) { if (el.innerHTML) el.innerHTML = ''; return; }
  const S = wstSum(A), R = A.rows.slice().sort((a, b) => (b.usd == null ? -1 : b.usd) - (a.usd == null ? -1 : a.usd)), worth = (r) => r.usd == null || r.usd + r.owe + r.rew >= 1, big = R.filter(worth), small = R.filter((r) => !worth(r)), net = S.usd - S.owe;
  setHTML(el, `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('flow')} Lent, borrowed and staked</h2></div>
    <p class="text-[13px] text-white font-bold mt-2">${!A.rows.length || (!net && (S.noPx.length || A.miss.length) && A.rows.some(r => r.usd != null)) ? 'App balances unavailable' : A.rows.every((r) => r.usd == null) ? 'Without a reliable price' : `${net < 0 ? '−' : ''}${formatCompactUsd(Math.abs(net))}${S.owe > 0 ? ` after ${formatCompactUsd(S.owe)} owed` : ''}`}</p>
    ${S.noPx.length && R.some(r => r.usd != null) ? '<p class="text-[12px] text-solarAmber mt-1">Only positions with reliable prices are in this total.</p>' : ''}
    ${A.miss.length ? `<p class="text-[12px] text-solarAmber mt-1">Not complete: ${A.miss.join(', ')} couldn't be read just now. Refresh "Your liquidity" in a minute.</p>` : ''}
    ${lpv.appsGood ? `<p class="text-[12px] text-solarAmber mt-1">Couldn't refresh everything just now. Some of this is as read at ${walletHm(lpv.appsGood)}.</p>` : ''}
    <div class="flex flex-col gap-2 mt-2">${big.map(wstRow).join('')}</div>
    ${small.length ? `<details class="mt-2"><summary class="cursor-pointer text-[12px] text-slate-300 font-bold py-2">${small.length} worth under $1</summary><div class="flex flex-col gap-2">${small.map(wstRow).join('')}</div></details>` : ''}
    <details class="wl-how"><summary>How these are counted</summary>${R.some(r => [...r.has, ...r.owes, ...r.more].some(([t]) => WST_DOLLARS.has(t))) ? `<p>App dollars count at their market price. When their pool is small, what you have counts for at most $1 each and what you owe for at least $1: the app itself takes them back for about $1.</p>` : ''}
    <p>Covers Liquid Loans, EARN, FLEX, INC Printer, Phiat, Phame and Vouch. Any other coin worth more than its own pool holds has no reliable price and isn't counted. pTGC you staked stays in your wallet, so it's already in your tokens. Read-only estimates, not advice.</p></details>`);
}
if (typeof module !== 'undefined') module.exports = { wstAsk, wstSplit, wstApps, wstUsd, wstValue, wstSum, wstCounts, wstLine, wstOut, wstAdd, wstThree, wstFarm9, wstHsi, wstFeeAsk, WST_LOANS, WST_PH, WST_T, WST_USDL, WST_PXDC, WST_RECEIPTS };
