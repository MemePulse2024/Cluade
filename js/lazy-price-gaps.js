// PRICE GAPS: the same coin priced differently in two or more pools, and what would really be left after every cost.
// Loaded by js/12j-price-gaps.js the first time the fold is opened; it is NOT in index.html's list on purpose.
//   All pools of a comparison are read in ONE eth_call (Multicall3), so every price is from the same block. V3 pools are summed
//   price range by price range, only as far as their ranges were read; beyond that there is no answer, never a guess.
//   Exchange fees: V2 from each router (and measured in 565,000 real swaps on 31 Dec 2026), V3 from the pool itself.
//   Left out: SwitchX (its fee changes by itself), PHUX and other kinds of pool this can't sum, and pools between two little-known coins.
//   Checked against the exchanges' own contracts and real past trades: research/price-gaps/ (verify.js, past.js) and test/price-gaps.test.js.
const PG_MC = '0xca11bde05977b3631167028862be2a173976ca11';
// Pools are only read against these. The first four are where a round trip starts and ends.
const PG_COINS = [['0xa1077a294dde1b09bb078844df40758a5d0f9a27', 18, 'PLS'], ['0xefd766ccb38eaf1dfd701853bfce31359239f305', 18, 'DAI'], ['0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', 6, 'USDC'],
  ['0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', 6, 'USDT'], ['0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c', 18, 'WETH'], ['0x95b303987a60c71504d99aa1b13b4da07b0790ab', 18, 'PLSX'],
  ['0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', 8, 'HEX'], ['0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d', 18, 'INC'], ['0x57fde0a71132198bbec939b98976993d8d89d225', 8, 'eHEX'],
  ['0xf6f8db0aba00007681f8faf16a0fda1c9b030b11', 18, 'PRVX'], ['0x6b175474e89094c44da98b954eedeac495271d0f', 18, 'pDAI']];
const PG_CORE = new Map(PG_COINS.map(([a, dec, sym], i) => [a, { i, dec, sym }])), PG_PLS = PG_COINS[0][0], PG_USD = PG_COINS.slice(1, 4).map((c) => c[0]), PG_START = [PG_PLS, ...PG_USD];
// factory -> [letter in the list below, name, what a V2 swap keeps after the fee (0 = V3: the pool says)]
const PG_DEX = { '0x1715a3e4a142d8b698131108995174f37aeba10d': ['a', 'PulseX v1', 0.9971], '0x29ea7545def87022badc76323f373ea1e707c523': ['b', 'PulseX v2', 0.9971],
  '0x3a0fa7884dd93f3cd234bbe2a0958ef04b05e13b': ['m', '9mm v2', 0.9975], '0x5b9f077a77db37f3be0a5b5d31baeff4bc5c0bd7': ['n', '9inch v2', 0.997], '0x5c69bee701ef814a2b6a3edd4b1652cb9cc5aa6f': ['u', 'Uniswap v2', 0.997],
  '0xc0aee478e3658e2610c5f7a4a2e1777ce9e4f2ac': ['s', 'SushiSwap', 0.997], '0xe2332e5297b18a21dce0e6ac461e821c353a00ca': ['r', 'Pulse Rate', 0.997], '0xa024e4574406bef89e624c75758c700b5bed27c7': ['t', 'TrenchDEX', 0.997],
  '0x796fcbdc956b85797efe21145aa97599b7fb36a6': ['L', 'Liberty', 0], '0xe50dbdc88e87a2c92984d794bcf3d1d76f619c68': ['M', '9mm v3', 0], '0xcfd33c867c9f031aadff7939cb8086ee5ae88c41': ['N', '9inch v3', 0],
  '0x1f98431c8ad98523631ae4a59f267346ea31f984': ['U', 'Uniswap v3', 0], '0x271fd3bdbd6e56c16c8b32b9a72d635191c9eccf': ['P', 'pDEX', 0] };
const PG_BY = Object.fromEntries(Object.values(PG_DEX).map((d) => [d[0], d]));
const PG_STEP = { 100: 1, 500: 10, 2500: 50, 3000: 60, 10000: 200, 20000: 400, 30000: 600 };          // V3 fee -> how far apart its price steps are
// "Biggest gaps": coins that take no cut of a transfer (measured 31 Dec 2026) with $3,000 or more in at least two pools, and those pools:
// exchange letter, the two coins and the V3 fee in base 36, address. A pool that empties later simply shows no gap.
const PG_TOKS = 'cc78a0acdf847a2c1714d2a925bb4477df5d48a6:18:ATROPA|0deed1486bc52aa0d3e6f8849cec5add6598a162:18:USDL|c10a4ed9b4042222d69ff0b374eddd47ed90fc1f:18:PCOCK|8da17db850315a34532108f0f5458fc0401525f6:18:SOLIDX|2260fac5e5542a773aa44fbcfedf7c193bc2c599:8:WBTC|6ba0876e30cce2a9afc4b82d8bd8a8349df4ca96:18:DOUBT|b17d901469b9208b17d916112988a3fed19b5ca1:8:WBTC|562866b6483894240739211049e109312e9a9a67:18:MAFIA|f18b09a5b358b720f23d736163d328dba0bddf41:18:H㉾X|a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48:6:USDC|c02aaa39b223fe8d0a0e5c4f27ead9083c756cc2:18:WETH|d6c31ba0754c4383a41c0e9df042c62b5e918f6d:18:TEDDY BEAR ㉾|e33a5ae21f93acec5cfc0b7b0fdbb65a0f0be5cc:18:MOST|ef7a713c3f10c12d8b12b7cbb78b79b92303ccd4:18:BONNIE|483287ded4f43552f201a103670853b5dc57d59d:18:CVRE|463413c579d29c26d59a65312657dfce30d545a1:18:TREASURY BILL ㉾|2556f7f8d82ebcdd7b821b0981c38d9da9439cdd:18:dOWN|3ca80d83277e721171284667829c686527b8b3c5:18:9INCH|1d177cb9efeea49a8b97ab1c72785a3a37abc9ff:18:F㉾D|4243568fa2bbad327ee36e06c16824cad8b37819:18:TSFi|dac17f958d2ee523a2206206994597c13d831ec7:6:USDT|89f5d1c22394b4761f3bf746b60d54de03b59ec6:18:Gizmo|1fe0319440a672526916c232eaee4808254bdb00:8:HEXDC';
const PG_POOLS = 'b0a00:ae8429918fdbf9a5867e3243697637dc56aa76a1 a0200:6753560538eca67617a9ce605178f788be7e524e a0300:322df7921f28f1146cdf62afdac0d6bc0ab80711 a0a00:947b4633e32e0c7f2c76753b43f008480715416d b0600:19bb45a7270177e303dee6eaa6f5ad700812ba98 a0400:42abdfdb63f3282033c766e72cc4810738571609 b0800:f0ea3efe42c11c8819948ec2d3179f4084863d3f b0400:29d66d5900eb0d629e1e6946195520065a6c5aee L0a001xg:096af49f24293318661cbbf749a1e3f93ce1fbb2 a0500:1b45b9148791d3a104184cd5dfe5ce57193a3ee9 b0200:8ebe62d5e9d26b637673d91f56900233d6a4910d b0500:149b2c629e652f2e89e11cd57e5d4d77ee166f9f a0600:f1f4ee610b2babb05c635f726ef8b0c568c8dc65 M04001xg:f91d0cbfba8e11ccd203e97aefda4352accffeeb M06001xg:8c357be2cf2c1de1c4dca8aea0af1529f789976b n0a00:8356edc1d60b0ede626bc52980e708a604b0e861 a0700:f808bb6265e9ca27002c0a04562bf50d4fe37eaa L04001xg:020dd2387736729135b95596071f612b793a8fbf M05001xg:98bb7fe00f82c495229eb302d1ae708ff931728e b0700:5b9661276708202dd1a0dd2346a3856b00d3c251 M08001xg:a1f3be1f62ad35e9d1e8faddf3ab56034dd83205 M0a007ps:55b432ad0518a4285ded6bb4d15e9a7182ef7a4d L06001xg:be4740421c142d15e79436ef443cedc5e0f5440b M07001xg:fc4745206d437ebb55a9590cbaf09724f068b726 n0500:b89ea01677529a8bbcece3a486404880f9463c45 M08007ps:a10c7f9fde0f3bfb75f45ad608649a50384110e0 M05007ps:96737676cb25396a9f857272cddc8e3a346d63da M07007ps:27b2a4b13d89b8b0c77bd1c936b99fc9c834d64d N02001xg:c561a5a6621c19386307b0fd09b92837a517b192 a0001:e56043671df55de5cdf8459710433c10324de0ae b0a01:fc64556faa683e6087f425819c7ca3c558e13ac1 b0001:146e1f1e060e5b5016db0d118d2c5a11a240ae32 a0401:2bb9baa3092ce864390bf3e687abf72be19e03dc a0601:6f1747370b1cacb911ad6d4477b718633db328c8 a0501:b2893cea8080bf43b7b60b589edaab5211d98f23 M0301dw:b107b57264a884a7152402b064e6d4e6b8ae3a29 M0201dw:d78f85e211db75082bdd3ddcedb15f9f378af246 L0201dw:fe126f2e3938f2deabbb5be1b117712134cbf61a a0701:4f0e991e170aa644763cb68ecc945bdf957473ee a0201:3225e3b0d3c6b97ec9848f7b40bb3030e5497709 b0201:52ca8c5c6a5c7c56cf5e01bde9473b3b7f7c0b1e b0501:790c996afe80efe313a9a28ef4221ef5a555b8b2 M00011xg:e37a2c1755151ff910ff895a14fad5570730f6e9 M06011xg:6ace474a9fde57e663e47a4c7965964440b35f71 a0301:f92322659bb23c73111df50a147b94d96e302cc1 b0301:c8bbdb5a0652877eb1f774cba684eb8fbdd7bbb7 M0302dw:f59f16e49f85aae43edaf20bc8d33c331eed04a8 b0605:8268de0b539d1c03fa693ca7ee47eaf70c8cd57d M06051xg:5935ab01ba5d841d663802e9a045a5ef94a678b8 a0705:7dbeca4c74d01cd8782d4ef5c05c0769723fb0ea b0705:d41e6f7bb349085ac65107bfb3fadd49f1cfde1f M07057ps:864da5b36da7cd93e54b1ed1582b2c622acd69a3 M02051xg:5b6c923c0b26ba6404b3af9c868fec085962093a b0206:c475332e92561cd58f278e4e2ed76c17d5b50f05 M02067ps:ec1ff11b2e75278271458e074205d3a396362da5 M03067ps:559dc601a69376bfb494713bb54595739777d981 U0608dw:a2e7b40297302ef5661fecd6a6aa70373ed058c7 b0608:922723fc4de3122f7dc837e2cd2b82dce9da81d2 M06081xg:ce743d8b493c81ae0164f619c43068021c5564fb a0608:1da059091d5fe9f2d3781e0fda238bb109fc6218 n0608:f34157a1aecfeef326c1c33d90802354abc5a702 b0209:7f681a5ad615238357ba148c281e2eaefd2de55a b0009:62f7d076c92db76cf84223b6309801ea461d7afe b0409:f9e860ba52f3da0d697a23108eeeea56dfb72d63 L00091xg:bbaa6fc15a684025b0e02f0c80dc3a12ac2b3b5b b0309:ba60d4c9f73e6934b01583cc275bb6c9b309ec72 b0109:f89037fb15d2f5dbeacae00ffa7df6b5d167e5fe b0509:8ef95e2a8bd406ce2f7692e706b83b8a12a53b8b M05097ps:ec0d643b992a01f63cfcdfd963e323879f349820 b060a:c708ccede78132fe8ba1ca40a2aff1a44eded8ac b080a:46785586bf19d55bbde879b745931684a37e0eab M060affk:fa6f1b0d93a92652d80bb0e47564947f4621cc23 a0a0b:5ef7aac0de4f2012cb36730da140025b113fada4 a000b:cbbad671ca3a46a565551335c10144e75554b367 b000b:f892d93199b4de0ab1cdf35799ccf9d5a425581b b040b:0ef2f3818fde891b2c0a2ab4ba07606e41442145 b0a0b:e936b1990b98152be81efafa40de6cb8c89eec0c b0c00:27557d148293d1c8e8f8c5deeab93545b1eb8410 N0c011xg:114fa985e8a7a77670021c3a4b57fa57324ed9b5 M0c01dw:c2e13c31fa3b87bb5b59f98f1d2e6b4ed3ed855e a000d:03250e1f707e9fb1cd41b8c2696c0e8eab5b42de L020d1xg:13500f3449e337464eb8b5897dc2b06fe3fa692a b000d:cb99800b71b7fb0696d19c3aaaa20c03d2d7e449 b0a0d:650efe29f3d5261ca86f26a4f02917c26df04bda L000d1xg:e8b0d62468802924662a21c8c666a2fec97affe6 b040d:c3459d138a31288a3d69a905d6b3fd2e05cb9009 L0a0d7ps:475e1f945427cc02bfb2d76f111c5541413505c0 L000d7ps:7bc88e202cf2d50a57da06d23958af54dd79740e b0e00:58ce9f72be187bb0cb44f4f0b05465d170ac4c86 b070e:89cfffb84016fbf4da34b400e847a61be1a7fe34 n0e00:a1186671046c7e19f1083b93b8e72c297e5ba7f7 b0f00:e0e1f83a1c64cf65c1a86d7f3445fc4f58f7dcbf b0f0a:78d58247be592f3cb7b87a5650c6b466ce4a5476 b0f06:90095bb4816922922afa8c8dab35c6cec9c71c16 b0f08:98061b457fcae8111fc8dfc03dc3ea692fca1bd1 L0f0a7ps:5ce1e7cfc8cb913f1e8234d1d7eafc45b4a972b5 M0f0affk:c9ec71281200d564d119918cb927f6c1ea2939f8 b0a0g:07a127c239d82df5c9179e77708e8eff7cd53132 b070g:762ad850270efc004326c4e670fa7465e2f44904 b0g00:bcc7b2473a0b83c939bf772a52fd94a4427b46b2 b060g:9d40a25ea65cc5225f82428eeff0efb23438c6f4 b0g09:61043b710ef12348a09a647a5f8fd482ca56d360 b080g:8d79f8ac425501c8353761fd0f8300ee28e5ed71 a0h01:ff1efdf60a84268cb5cdb310f05ff47b242ebc20 b000h:8c52470a05eeb2fce4905688ec59bfdd32e71d07 a000h:db82b0919584124a0eb176ab136a0cc9f148b2d1 b0a0h:34cc23d2b2bd7609f707d772c4ca0ea8372f8793 b040h:406aa75aece4b1ffee55f122766104f0ae4861a9 b0i00:02319a4cc92accc13971e8ac8860cb7d1dda86b5 b060i:ae3d99514eb331b27b4f45f056cade0be2af1980 b0i05:7d988f840d7e4c38f905a3299f1b995f2b9fee4e a080j:82684c2a4fca3bcfdd1ea116401cb7a23d0dac72 b080j:b04cce34b11be6f209a0c1c7b66fc2a0af1e7875 a0k00:6444456960c3f95b5b408f4d9e00220643f06f94 b0a0k:2db5ef4e8a7dbe195defae2d9b79948096a03274 U060k2bc:69d91b94f0aaf8e8a2586909fa77a5c2c89818d5 U0a0l2bc:c2e9f25be6257c210d7adf0d4cd6e3e881ba25f8 b000l:7994d526a127979bcb9ec7c98509bb5c7ebd78fd b000m:31ef9a41500e6bd18524404ac9c5b88d04aa924e b0a0m:9b2ecc7ffddf74a67600ee7e5a273561c626c99d b040m:1ee5c4ec1dafe9af57b1b38fa266b43a168ed29e b000n:908b5490414518981ce5c473ff120a6b338fef67 b050n:aaadce181de7f36e17c92287503195ecfd7ed49c b000o:b1e0fdc665ed45e78fc80a785986ed2cfa67b192 M020offk:6670ebfbcd4633d5b2cd855790f1798fb96b56b8 b0p00:1b34dabd5b9927a397801071714c98492c2a5b73 b060p:5d9fb5660e29dcdeedd69c1f654fd810069f4d58 b0p05:0fdc9026a927985a399cc5383967982008357064 b030q:4ebb1ee096ae1d55530428e216244a58c2396c95 b040q:6e812e4e9a97771ee22dac4110e1277d51e905b8 b060q:69ba9abedd39f7671fc89441e2424b386b3e8154 b0q08:1928e4ea873486a60affe11bae6b37a06af24b8d b040r:c85228c2a7bb5b1442c64cf69654d780d17f3205 b0r0a:352a78f03dce62c84f634acd98afe3943ba7690a n0s00:1164dab36cd7036668ddcbb430f7e0b15416ef0b n030s:5449a776797b55a4aac0b4a76b2ac878bff3d3e3 n020s:6c5a0f22b459973a0305e2a565fc208a35a13850 n0s01:31acf819060ae711f63bd6b682640598e250c689 b0t00:333502d557a40fec45350bef9c07f9c53244559a b0t01:99b6589ea6e6bcc03fda3a18908a6e13bca25991 b040t:3ed293c659b62316a73a43a4ef1bcab45c2ac445 b0t06:14df7ff1c448bf72aa5a3fca41843059f53a8ddf b030t:49c75001da5a603edc2676f65b150ce7a830acde b040u:44557d112f164b57f72e51d0026402507c46cde8 b0u0a:c87e78f1e585f1b6bafe2a8a0d9843c32b99c49d a000v:fadc475639131c1eac3655c37eda430851d53716 b0a0v:a9607906406cf2cf98bc1a1f0224c85d779042bd a0w00:e63a6ec88d612965cf9474bea7ebd69e3de29d61 b0a0w:94433237a0bb32acf1594aabd93bb9e4424dcf25 b0x06:9756f095dfa27d4c2eae0937a7b8a6603d99affb M0x017ps:29b27fae7781d70f9ac214016476725599abb065';
// Every swap of a day on PulseChain, replayed block by block with that block's network cost (research/price-gaps/run.sh; blocks 28,439,337 to 28,447,977,
// 30 Dec 13:37 to 31 Dec 2026 14:30 UTC). gaps: how often one left over $1; busy: how many of them came in the six hours when the network was busiest.
const PG_SEEN = { when: '30 to 31 Dec 2026', gaps: 102, busy: 99, next: 88, most: 5, trips: 4700, same: 89 };
const PG_WORTH = 1, PG_GAS = 165000, PG_AMT = 100, PG_DUST = 0.01;            // dollars left before it's called worth a look; gas of one swap and its approval (measured: 116,000 + 49,000)

const pgEsc = (s) => String(s ?? '').replace(/[<>&"]/g, '');
const pgName = (a, sym) => PG_CORE.get(a)?.sym || cleanLabel(forkLabel(a, sym), 14);
function pgList() {
  const toks = PG_TOKS.split('|').map((x) => { const [a, dec, ...sym] = x.split(':'); return { a: '0x' + a, dec: Number(dec), sym: sym.join(':') }; }), at = [...PG_COINS.map(([a, dec, sym]) => ({ a, dec, sym })), ...toks];
  const pools = PG_POOLS.split(' ').map((x) => { const [k, a] = x.split(':'), d = PG_BY[k[0]], fee = k.length > 5 ? parseInt(k.slice(5), 36) : 0, t = [k.slice(1, 3), k.slice(3, 5)].map((n) => at[parseInt(n, 36)].a);
    return { a: '0x' + a, v3: !d[2], dex: d[1], keep: d[2] || 1 - fee / 1e6, step: PG_STEP[fee], t0: t[0], t1: t[1] }; });
  return { toks: new Map(at.map((t) => [t.a, t])), pools };
}

// ---------- many questions in one: every answer from the same block ----------
const pgW = (n) => BigInt.asUintN(256, BigInt(n)).toString(16).padStart(64, '0');
function pgPack(calls) {                                       // aggregate3((address, bool, bytes)[]); calls: [to, data]
  let off = calls.length * 32, heads = ''; const tails = calls.map(([to, d]) => { const x = d.slice(2), n = x.length / 2; return to.slice(2).padStart(64, '0') + pgW(1) + pgW(96) + pgW(n) + x.padEnd(Math.ceil(n / 32) * 64, '0'); });
  for (const t of tails) { heads += pgW(off); off += t.length / 2; }
  return '0x82ad56cb' + pgW(32) + pgW(calls.length) + heads + tails.join('');
}
function pgUnpack(hex) {                                       // -> one hex string each, null where the call failed
  const h = String(hex || '').slice(2), w = (p) => Number(BigInt('0x' + h.substr(p * 2, 64))), base = w(0), n = w(base), out = [];
  for (let i = 0; i < n; i++) { const o = base + 32 + w(base + 32 + 32 * i), b = o + w(o + 32), len = w(b); out.push(w(o) && len ? '0x' + h.substr((b + 32) * 2, len * 2) : null); }
  return out;
}
const pgWord = (hex, i) => BigInt('0x' + hex.substr(2 + 64 * i, 64)), pgHas = (hex, words) => !!hex && hex.length >= 2 + 64 * words, pgInt = (hex, i, bits) => Number(BigInt.asIntN(bits, pgWord(hex, i)));
async function pgAsk(calls, block = 'latest', extra = []) {
  const tag = typeof block === 'number' ? '0x' + block.toString(16) : block;
  for (let go = 0; go < 2; go++) {                             // a node can be a block behind the one that answered first: once more
    const r = await rpcBatch([{ method: 'eth_call', params: [{ to: PG_MC, data: pgPack(calls) }, tag] }, ...extra]);
    if (r?.[0] && r[0].length > 130) return { got: pgUnpack(r[0]), extra: r.slice(1) };
    if (!go) await sleep(1200);
  }
  return null;
}

// ---------- the sums ----------
// One pool, one swap: what comes out for `x` going in (raw units), or null when that goes further than what was read. z: token0 goes in. (pure)
function pgSwap(p, z, x) {
  const inn = x * p.keep; if (!(x > 0)) return 0;
  if (!p.v3) { const [a, b] = z ? [p.x, p.y] : [p.y, p.x]; return inn * b / (a + inn); }
  let left = inn, out = 0, s = p.s, L = p.L;
  for (const step of z ? p.down || [] : p.up || []) {          // each stretch of price has its own amount of money in it
    if (z ? step.s < s : step.s > s) {
      const need = z ? L * (1 / step.s - 1 / s) : L * (step.s - s);
      if (left <= need) return out + (L > 0 ? (z ? L * left * s * s / (L + left * s) : left * L / (s * (L * s + left))) : 0);
      left -= need; out += z ? L * (s - step.s) : L * (1 / s - 1 / step.s); s = step.s;
    }
    if (step.net == null) return null;                         // the end of what was read
    L += step.net; if (L < 0) return null;
  }
  return null;
}
// The price in the pool before anybody trades: how much of the other coin for one going in. (pure)
const pgMid = (p, z) => (p.v3 ? (z ? p.s * p.s : 1 / (p.s * p.s)) : z ? p.y / p.x : p.x / p.y);
// tax: token -> what is kept of each { buy, sell }. A coin that takes a cut takes it twice in a round trip: out of one pool, into the next.
const pgKept = (tax, t) => { const f = tax?.get(t); return f ? (1 - (f.buy || 0)) * (1 - (f.sell || 0)) : 1; };
function pgGo(loop, x, tax) {
  let v = x; for (const h of loop.hops) { v = pgSwap(h.p, h.z, v); if (v == null) return null; if (h.out !== loop.start) v *= pgKept(tax, h.out); }
  return v;
}
// raw: the gap before any cost (0.01 = 1%); keep: what the exchanges' fees and the coin's own cut leave of it.
function pgRate(loop, tax) {
  let raw = 1, fee = 1, cut = 1; for (const h of loop.hops) { raw *= pgMid(h.p, h.z); fee *= h.p.keep; if (h.out !== loop.start) cut *= pgKept(tax, h.out); }
  return { raw: raw - 1, fee, cut, after: raw * fee * cut - 1 };
}
// Every round trip through two or three pools that starts and ends in PLS or a dollar coin and passes through `tok` (any coin when left out). (pure)
function pgLoops(pools, tok) {
  const by = new Map(), out = [], rank = (t) => { const i = PG_START.indexOf(t); return i < 0 ? 99 : i; };
  for (const p of pools) if (p.ok) for (const [a, b, z] of [[p.t0, p.t1, true], [p.t1, p.t0, false]]) { if (!by.has(a)) by.set(a, []); by.get(a).push({ p, z, inn: a, out: b }); }
  const add = (start, hops) => { const on = hops.map((h) => h.inn); if (tok && !on.includes(tok)) return; if (on.some((t) => rank(t) < rank(start))) return; out.push({ start, hops }); };
  for (const S of PG_START) for (const h1 of by.get(S) || []) for (const h2 of by.get(h1.out) || []) {
    if (h2.p === h1.p) continue;
    if (h2.out === S) { add(S, [h1, h2]); continue; }
    for (const h3 of by.get(h2.out) || []) if (h3.out === S && h3.p !== h1.p && h3.p !== h2.p) add(S, [h1, h2, h3]);
  }
  return out;
}
// The amount that leaves the most, by trying: what's left rises to one top and then falls. usd: dollars per raw unit of the start coin. (pure)
function pgBest(loop, tax, usd, gas) {
  const net = (x) => { const o = pgGo(loop, x, tax); return o == null ? null : o - x; };
  let hi = 1 / usd, cap = false; if (!(hi > 0) || net(hi / 1e3) == null) return null;
  for (let i = 0; i < 40; i++) { const a = net(hi), b = net(hi * 2); if (b == null) { cap = true; let lo = hi, up = hi * 2; if (a == null) lo = hi / 1e3; for (let k = 0; k < 40; k++) { const m = (lo + up) / 2; if (net(m) == null) up = m; else lo = m; } hi = lo; break; } if (b <= a) { hi *= 2; break; } hi *= 2; }
  let lo = 0, up = hi; for (let i = 0; i < 80; i++) { const a = lo + (up - lo) / 3, b = up - (up - lo) / 3; if (net(a) < net(b)) lo = a; else up = b; }
  const x = (lo + up) / 2; return { ...pgBill(loop, x, tax, usd, gas), cap: cap && x > hi * 0.99 };
}
// The whole bill for one amount, in dollars; the lines add up. null: more than what was read can answer. (pure)
function pgBill(loop, x, tax, usd, gas) {
  const out = pgGo(loop, x, tax); if (out == null) return null;
  const r = pgRate(loop, tax), size = x * usd, all = size * (1 + r.raw), fees = all * (1 - r.fee), cut = all * r.fee * (1 - r.cut), got = out * usd;
  return { size, x, got, gap: size * r.raw, raw: r.raw, fees, cut, move: all - fees - cut - got, gas: gas * loop.hops.length, left: got - size - gas * loop.hops.length };
}
// Dollars per raw unit of every coin, at this block: PLS from its deepest dollar pool, the rest from their deepest pool with a coin already known. (pure)
function pgUsd(pools, toks) {
  const usd = new Map(PG_USD.map((a) => [a, 10 ** -toks.get(a).dec])), depth = (p, a) => (p.v3 ? (a === p.t0 ? p.L / p.s : p.L * p.s) / 50 : a === p.t0 ? p.x : p.y);   // V3: about what lies within 2% of the price
  for (let round = 0; round < 3; round++) for (const t of round ? toks.keys() : [PG_PLS]) {
    if (usd.has(t)) continue; let best = 0, px = 0;
    for (const p of pools) { if (!p.ok || (p.t0 !== t && p.t1 !== t)) continue; const o = p.t0 === t ? p.t1 : p.t0; if (!usd.has(o)) continue; const d = depth(p, o) * usd.get(o); if (d > best) { best = d; px = pgMid(p, p.t0 === t) * usd.get(o); } }
    if (px > 0) usd.set(t, px);
  }
  return usd;
}
// The coin a round trip is about: the one being looked at, else the least known one in it.
const pgAbout = (loop, tok) => tok && tok !== loop.start ? tok : loop.hops.map((h) => h.inn).filter((t) => t !== loop.start).sort((a, b) => (PG_CORE.get(b)?.i ?? 99) - (PG_CORE.get(a)?.i ?? 99))[0];
// Where it's bought and sold, and at what dollar price in each. Any third pool is counted in the price it is needed for, so sell / buy is the raw gap. (pure)
function pgEnds(loop, tok, usd, toks) {
  const t = pgAbout(loop, tok), i = loop.hops.findIndex((h) => h.out === t), u = usd.get(loop.start), dec = (a) => 10 ** toks.get(a).dec; let buy = 1, sell = 1;
  loop.hops.forEach((h, k) => { if (k <= i) buy *= pgMid(h.p, h.z); else sell *= pgMid(h.p, h.z); });
  return { t, buyAt: loop.hops[i], sellAt: loop.hops[i + 1], before: loop.hops.slice(0, i), after: loop.hops.slice(i + 2), buy: u / buy * dec(t), sell: sell * u * dec(t) };
}

// ---------- reading ----------
// Prices of all these pools in one question. Sets p.ok, and { x, y } or { s, L, tick }. Returns { block, gas (wei), kb } or null.
async function pgRead(pools, block = 'latest') {
  const calls = [[PG_MC, '0x42cbb15c'], ...pools.flatMap((p) => (p.v3 ? [[p.a, '0x3850c7bd'], [p.a, '0x1a686502']] : [[p.a, '0x0902f1ac']]))];
  const r = await pgAsk(calls, block, [{ method: 'eth_gasPrice', params: [] }]); if (!r || !r.got[0]) return null;
  let i = 1; for (const p of pools) {
    p.up = p.down = null;
    if (p.v3) { const s = r.got[i++], l = r.got[i++]; p.ok = pgHas(s, 2) && pgHas(l, 1); if (p.ok) { p.s = Number(pgWord(s, 0)) / 2 ** 96; p.tick = pgInt(s, 1, 24); p.L = Number(pgWord(l, 0)); p.ok = p.s > 0 && p.L > 0; } }
    else { const g = r.got[i++]; p.ok = pgHas(g, 2); if (p.ok) { p.x = Number(pgWord(g, 0)); p.y = Number(pgWord(g, 1)); p.ok = p.x > 0 && p.y > 0; } }
  }
  return { block: Number(pgWord(r.got[0], 0)), gas: Number(r.extra[0] || 0) };
}
// The next price steps of these V3 pools, at the same block: first which exist, then how much money starts or stops at each.
// want: [{ p, z }]. Up to PG_NEAR steps in the direction the swap goes; the last one marks where the reading ends.
const PG_NEAR = 12;
async function pgSteps(want, block) {
  const list = [...new Map(want.filter((w) => w.p.v3 && w.p.ok && !(w.z ? w.p.down : w.p.up)).map((w) => [w.p.a + w.z, w])).values()]; if (!list.length) return true;
  const sq = (t) => Math.pow(1.0001, t / 2), ask = [];
  for (const w of list) { const c = Math.floor(w.p.tick / w.p.step), k = c >> 8; w.c = c; w.words = w.z ? [k, k - 1] : [k, k + 1]; for (const n of w.words) ask.push([w.p.a, '0x5339c296' + pgW(n)]); }
  const a = await pgAsk(ask, block); if (!a) return false;
  let i = 0; const more = [];
  for (const w of list) {
    const got = [], read = []; for (const n of w.words) { const h = a.got[i++]; if (!pgHas(h, 1) || read.length !== w.words.indexOf(n)) continue; read.push(n); const bits = pgWord(h, 0); for (let b = 0; b < 256; b++) if ((bits >> BigInt(b)) & 1n) got.push((n * 256 + b)); }
    w.ticks = got.filter((c) => (w.z ? c <= w.c : c > w.c)).sort((x, y) => (w.z ? y - x : x - y)).slice(0, PG_NEAR + 1);
    const last = read[read.length - 1]; w.end = !read.length ? (w.z ? w.c : w.c + 1) : w.ticks.length > PG_NEAR ? w.ticks.pop() : w.z ? last * 256 : last * 256 + 255;
    for (const c of w.ticks) more.push([w.p.a, '0xf30dba93' + pgW(c * w.p.step)]);
  }
  const b = more.length ? await pgAsk(more, block) : { got: [] }; if (!b) return false;
  i = 0;
  for (const w of list) {
    const steps = []; let good = true;
    for (const c of w.ticks) { const h = b.got[i++]; if (!good) continue; good = pgHas(h, 2); const net = good ? Number(BigInt.asIntN(128, pgWord(h, 1))) : null; steps.push({ s: sq(c * w.p.step), net: good ? (w.z ? -net : net) : null }); }
    if (good) steps.push({ s: sq(w.end * w.p.step), net: null });
    if (w.z) w.p.down = steps; else w.p.up = steps;
  }
  return true;
}
// What kind of pool each address is, asked once: [{ a, v3, dex, keep, step, t0, t1 }]. An exchange whose fee we haven't checked is left out.
const pgKinds = new Map();
async function pgKind(addrs) {
  const need = addrs.filter((a) => !pgKinds.has(a));
  if (need.length) {
    const r = await pgAsk(need.flatMap((a) => ['0xc45a0155', '0x0dfe1681', '0xd21220a7', '0xddca3f43', '0xd0c93a7c'].map((d) => [a, d]))); if (!r) return null;
    need.forEach((a, i) => {
      const [f, t0, t1, fee, step] = r.got.slice(i * 5, i * 5 + 5), at = (h) => (pgHas(h, 1) ? '0x' + h.slice(26, 66) : ''), d = PG_DEX[at(f)];
      pgKinds.set(a, !d || !at(t0) || !at(t1) || (!d[2] && !(pgHas(fee, 1) && pgHas(step, 1))) ? null : { a, v3: !d[2], dex: d[1], keep: d[2] || 1 - Number(BigInt(fee)) / 1e6, step: d[2] ? 0 : Number(BigInt(step)), t0: at(t0), t1: at(t1) });
    });
  }
  return addrs.map((a) => pgKinds.get(a)).filter(Boolean);
}
// A quick guess before any V3 price steps are read, as if each pool's money at today's price went on for ever: what the best of a few
// sizes leaves, else what `amt` loses. It only decides whose steps are worth reading; no figure on screen comes from it. (pure)
function pgRough(loop, tax, usd, gas, amt) {
  const net = (d) => { let v = d / usd; for (const h of loop.hops) { const p = h.p, [a, b] = p.v3 ? (h.z ? [p.L / p.s, p.L * p.s] : [p.L * p.s, p.L / p.s]) : h.z ? [p.x, p.y] : [p.y, p.x], i = v * p.keep; v = i * b / (a + i) * (h.out === loop.start ? 1 : pgKept(tax, h.out)); } return v * usd - d - gas * loop.hops.length; };
  const top = pgRate(loop, tax).after > 0 ? Math.max(...[0.3, 1, 3, 10, 30, 100, 300, 1000, 3000, 10000].map(net)) : 0;
  return top >= PG_DUST ? top : net(amt);
}
// The ranked answer: rows best first, one for each pair of pools (one coin) or for each coin (the list).
// What's left decides, so a pool with next to no money at its price can't top the list. Only the 14 most promising get their V3 price steps read.
async function pgFind({ pools, toks, tok, tax, block, amt = PG_AMT }) {
  const at = await pgRead(pools, block); if (!at) return null;
  const usd = pgUsd(pools, toks), gas = at.gas * PG_GAS * (usd.get(PG_PLS) || 0), loops = pgLoops(pools, tok).filter((l) => usd.has(l.start)), seen = new Map();
  for (const l of loops) { l.about = pgAbout(l, tok); l.guess = pgRough(l, tax, usd.get(l.start), gas, amt); }
  loops.sort((a, b) => b.guess - a.guess);
  const pick = []; for (const l of loops) { const e = l.hops.findIndex((h) => h.out === l.about), key = tok ? l.hops[e].p.a + l.hops[e + 1].p.a : l.about, n = seen.get(key) || 0; if (n >= 2 || pick.length >= 14) continue; seen.set(key, n + 1); pick.push(l); }
  const whole = await pgSteps(pick.flatMap((l) => l.hops), at.block), rows = new Map();
  for (const l of pick) {
    const u = usd.get(l.start), e = pgEnds(l, tok, usd, toks), key = tok ? e.buyAt.p.a + e.sellAt.p.a : l.about, row = pgScore({ l, u, e }, tax, gas, amt), had = rows.get(key);
    if (!had || row.score > had.score) rows.set(key, row);
  }
  return { ...at, usd, gasUsd: gas, tax, whole, tried: loops.length, pools: pools.filter((p) => p.ok).length, rows: [...rows.values()].sort((a, b) => b.score - a.score), readAt: Date.now() };
}

// best: only when it leaves a cent or more. score: that, else what `amt` loses; last when even that goes past what was read. (pure)
function pgScore(r, tax, gas, amt) {
  const q = pgRate(r.l, tax), top = q.after > 0 ? pgBest(r.l, tax, r.u, gas) : null; r.raw = q.raw; r.best = top && top.left >= PG_DUST ? top : null;
  r.score = r.best ? r.best.left : pgBill(r.l, amt / r.u, tax, r.u, gas)?.left ?? -1e9; return r;
}

// ---------- one coin, or the list ----------
const PG = { run: 0, amt: String(PG_AMT), open: 0, R: null, tok: '', mode: 'one', timer: 0, clear: new Map() };
async function pgPoolsOf(low) {
  const listed = lastPairs[low] || await fetchDexPairsForToken(low); if (!listed) return null;
  await Promise.race([loadExtraPools(low).catch(() => {}), sleep(2500)]);
  const base = pgList(), have = new Set(base.pools.map((p) => p.a)), roads = base.pools.filter((p) => PG_CORE.has(p.t0) && PG_CORE.has(p.t1) || p.t0 === low || p.t1 === low);
  const found = withExtraPools(low, listed).filter((p) => p.chainId === 'pulsechain' && isAddr(p.pairAddress) && realLiq(p) >= 200 && [p.baseToken, p.quoteToken].every((t) => liqAddr(t) === low || PG_CORE.has(liqAddr(t))));
  const extra = await pgKind([...new Set(found.sort((a, b) => realLiq(b) - realLiq(a)).map((p) => liqAddr({ address: p.pairAddress })))].filter((a) => !have.has(a)).slice(0, 30)); if (!extra) return null;
  if (!base.toks.has(low)) { const dec = await chainDecOf(low); if (dec == null) return null; base.toks.set(low, { a: low, dec, sym: getTokenMeta(low).symbol }); }
  return { toks: base.toks, pools: [...roads, ...extra], own: [...roads, ...extra].filter((p) => p.t0 === low || p.t1 === low).length };
}
async function pgShow(mode = PG.mode, fresh = false) {
  const low = state.selectedAddress.toLowerCase(), run = ++PG.run, same = PG.R && PG.mode === mode && (mode === 'all' || PG.tok === low), gone = () => run !== PG.run || !$('price-gaps')?.open || (mode === 'one' && state.selectedAddress.toLowerCase() !== low);
  if (same && !fresh && Date.now() - PG.R.readAt < 30000) { PG.busy = false; return pgDraw(); }
  Object.assign(PG, { mode, tok: mode === 'one' ? low : '', busy: true, bad: '' }); if (!same) { PG.R = null; PG.open = 0; } pgDraw();
  const t0 = performance.now(); let R = null, bad = '';
  try {
    const set = mode === 'all' ? pgList() : await pgPoolsOf(low), tax = new Map(); if (gone()) return;
    if (!set) bad = 'net';
    else if (mode === 'one' && set.own < 2) bad = 'few';
    else {
      if (mode === 'one' && !PG_CORE.has(low)) { const f = await Promise.race([measuredFee(low).catch(() => null), sleep(9000).then(() => null)]); tax.set(low, f); if (gone()) return; }
      R = await pgFind({ ...set, tok: mode === 'one' ? low : '', tax, amt: pgAmount() || PG_AMT }); if (gone()) return;
      if (!R) bad = 'net'; else if (!R.rows.length) bad = 'few';
      else { R.toks = set.toks; R.took = performance.now() - t0; await pgProve(R); if (gone()) return; }
    }
  } catch (_) { bad = 'net'; }
  if (gone()) return;
  PG.busy = false; PG.bad = bad; if (R && !bad) { PG.R = R; if (PG.open >= R.rows.length) PG.open = 0; } pgDraw();
}
// Before the list calls anything worth a look: does that coin take a cut of a transfer today? (The coins above never do.)
async function pgProve(R) {
  for (const r of R.rows.filter((x) => pgLeft(x) >= PG_WORTH && !PG_CORE.has(x.l.about)).slice(0, 2)) if (!R.tax.has(r.l.about)) {
    const f = await Promise.race([measuredFee(r.l.about).catch(() => null), sleep(6000).then(() => null)]); R.tax.set(r.l.about, f);
    if (f && (f.buy || f.sell)) pgScore(r, R.tax, R.gasUsd, pgAmount() || PG_AMT);
  }
  R.rows.sort((a, b) => b.score - a.score);
}

// ---------- the words ----------
const pgLeft = (r) => (r.best ? r.best.left : -Infinity), pgAmount = () => { const v = Number(String(PG.amt).replace(/[,\s$]/g, '')); return v > 0 && v < 1e9 ? v : 0; };
const pgMoney = (v) => { const a = Math.abs(v), s = a >= 1000 ? Math.round(a).toLocaleString('en-GB') : a >= 0.005 ? a.toFixed(2).replace(/\.00$/, '') : ''; return s ? `${v < 0 ? '−' : ''}$${s}` : a > 0 ? 'under 1 cent' : '$0'; };
const pgSigned = (v) => (Math.abs(v) < 0.005 ? 'about $0' : (v > 0 ? '+' : '') + pgMoney(v)), pgPc = (v) => `${(v * 100).toFixed(Math.abs(v) < 0.1 ? 2 : 1)}%`;
const pgGap = (v) => (v < 5e-5 ? 'no gap' : `gap ${pgPc(v)}`), pgPx = (v) => (v >= 1000 ? '$' + v.toLocaleString('en-GB', { maximumFractionDigits: 2 }) : v > 0 ? '$' + v.toFixed(Math.min(18, Math.max(2, 5 - Math.floor(Math.log10(v))))) : '?');
const pgNm = (t) => pgEsc(pgName(t, PG.R.toks.get(t)?.sym || '?')), pgFee = (p) => `${+((1 - p.keep) * 100).toFixed(2)}%`;
const pgWho = () => `<p><b>Why it's usually gone.</b> We replayed a day of swaps, block by block (${PG_SEEN.when}). A gap that left more than $1 was still open at the end of a block ${PG_SEEN.gaps} times, ${PG_SEEN.busy} of them in one busy stretch of six hours. ${PG_SEEN.next} in 100 were gone one block later, about 10 seconds. None lasted more than ${PG_SEEN.most} blocks. Trading programs made about ${PG_SEEN.trips.toLocaleString('en-GB')} such round trips that day, ${PG_SEEN.same} in 100 inside the very block that opened the gap.</p>
  <p>Doing it by hand takes two or three separate swaps. Anybody can trade in between, and then you hold a coin you didn't want at a worse price.</p>`;
// One round trip: the two prices, then the bill for the best amount and for yours.
function pgCard(r) {
  const R = PG.R, e = r.e, n = pgNm(e.t), S = pgNm(r.l.start), good = pgLeft(r) > 0, amt = pgAmount(), m = amt ? pgBill(r.l, amt / r.u, R.tax, r.u, R.gasUsd) : null, b = good ? r.best : m, row = (k, v, c = '') => `<li class="${c}"><span>${k}</span><b>${v}</b></li>`;
  const via = (hops, w) => hops.map((h) => `${w} ${pgNm(h.inn)} to ${pgNm(h.out)} on ${h.p.dex}`).join('');
  const bill = (x) => `<ul class="tmt-facts">${row(`${x.raw < 0 ? 'It sells for less there, on' : 'Gap on'} ${pgMoney(x.size)}`, pgSigned(x.gap))}${row(`Exchange fees (${r.l.hops.map((h) => pgFee(h.p)).join(' + ')})`, pgSigned(-x.fees))}${x.cut > 0 ? row(`${n} takes its own cut`, pgSigned(-x.cut)) : ''}${row('Your own trades moving the prices', pgSigned(-x.move))}${row(`Network cost of ${r.l.hops.length} swaps`, x.gas < 0.005 ? 'under 1 cent' : pgSigned(-x.gas))}${row(x.left < 0 ? 'You would lose' : 'Left', x.left < 0 ? pgMoney(-x.left) : pgMoney(x.left), x.left < 0 ? 'pg-bad' : 'pg-sum')}</ul>`;
  return `<div class="pg-two"><div><small>Buy ${n} on</small><b>${e.buyAt.p.dex}</b><span>${pgPx(e.buy)}</span><small>paying ${pgNm(e.buyAt.inn)}</small></div><div><small>Sell ${n} on</small><b>${e.sellAt.p.dex}</b><span>${pgPx(e.sell)}</span><small>for ${pgNm(e.sellAt.out)}</small></div></div>
    <p class="pg-dim">${r.raw < 5e-5 ? 'There is no gap at all here.' : `Before costs the gap is ${pgPc(r.raw)}.`}${e.before.length ? via(e.before, ' First swap') + '.' : ''}${e.after.length ? via(e.after, ' Then swap') + '.' : ''} It starts and ends in ${S}.</p>
    ${good ? `<h4>Best amount: ${r.best.cap ? 'at least ' : ''}${pgMoney(r.best.size)}</h4>${bill(r.best)}${r.best.cap ? '<p class="pg-dim">We could only check it up to this amount.</p>' : ''}` : ''}
    <label class="pg-amt"><span>${good ? 'Or your own amount' : 'Try an amount'}</span><span class="tmt-in"><i>$</i><input id="pg-amt" type="text" inputmode="decimal" autocomplete="off" value="${pgEsc(PG.amt)}" aria-label="Amount in dollars"></span></label>
    <div id="pg-mine">${!amt ? '<p>Type an amount in dollars.</p>' : m ? bill(m) : `<p>${pgMoney(amt)} goes past the prices we read in one of these pools, so we can't say. Try less.</p>`}</div>`;
}
function pgRow(r, i) {
  const where = `${r.e.buyAt.p.dex} to ${r.e.sellAt.p.dex}`, named = PG.mode === 'all' || r.e.t !== PG.tok, amt = pgAmount() || PG_AMT, m = pgBill(r.l, amt / r.u, PG.R.tax, r.u, PG.R.gasUsd), good = pgLeft(r) > 0, on = (v) => `<small>on ${pgMoney(v)}</small>`, say = good ? `leaves ${pgMoney(r.best.left)}${on(r.best.size)}` : m ? `${m.left < 0 ? 'loses' : 'leaves'} ${pgMoney(Math.abs(m.left))}${on(amt)}` : `can't check${on(amt)}`;
  return `<button type="button" data-pgr="${i}" class="pg-row" aria-expanded="${i === PG.open}"><span><b>${named ? pgNm(r.e.t) : where}</b><small>${named ? `${where} · ` : ''}${pgGap(r.raw)}${!named ? ` · ${pgNm(r.e.buyAt.inn)} in, ${pgNm(r.e.sellAt.out)} out` : ''}</small></span><i class="${!good ? 'bad' : r.best.left >= PG_WORTH ? 'ok' : ''}">${say}</i></button>`;
}
function pgHead(R) {
  const top = R.rows[0], left = pgLeft(top), one = PG.mode === 'one', cc = one && contractChecks[PG.tok], amt = pgAmount() || PG_AMT, tax = one ? R.tax.get(PG.tok) : null, n = one ? pgNm(PG.tok) : '', lose = !(left > 0) && pgBill(top.l, amt / top.u, R.tax, top.u, R.gasUsd);
  const cut = tax && (tax.buy || tax.sell) ? ` ${n} takes a cut each time it's bought or sold, and that eats the gap.` : '', unsure = one && !PG_CORE.has(PG.tok) && !tax;
  const warn = cc?.verdict?.lvl === 'danger' ? `<p class="pg-warn">The Token check has a serious warning about ${n}. Read that first: you may not be able to sell it again.</p>` : unsure ? `<p class="pg-warn">We couldn't measure whether ${n} takes a cut of each trade. If it does, every figure here is too high.</p>` : '';
  const head = left >= PG_WORTH ? `<p class="pg-say"><b>A gap would leave ${pgMoney(left)} on ${pgMoney(top.best.size)}, if nobody gets there first.</b> Usually somebody does, within seconds.</p>`
    : `<p class="pg-say"><b>Nothing worth doing right now.</b> ${left > 0 ? `The best one would leave ${pgMoney(left)}.` : lose ? (lose.left < 0 ? `The closest one would lose ${pgMoney(-lose.left)} on ${pgMoney(amt)}.` : 'The closest one breaks even.') : ''}${cut}</p>`;
  return head + warn;
}
const pgAge = () => { const s = Math.max(0, Math.round((Date.now() - PG.R.readAt) / 1000)); return `${s < 100 ? `${s} second${s === 1 ? '' : 's'}` : `${Math.round(s / 60)} minutes`} ago`; };
function pgDraw() {
  const out = $('pg-out'), R = PG.R; if (!out) return; clearInterval(PG.timer);
  const sym = pgEsc(pgName(PG.tok || state.selectedAddress.toLowerCase(), getTokenMeta(state.selectedAddress).symbol)), sw = `<div class="pa-dir"><button type="button" data-pgm="one" class="${PG.mode === 'one' ? 'on' : ''}" aria-pressed="${PG.mode === 'one'}">${sym}</button><button type="button" data-pgm="all" class="${PG.mode === 'all' ? 'on' : ''}" aria-pressed="${PG.mode === 'all'}">Biggest right now</button></div>`;
  const again = `<button type="button" data-pgm="fresh" class="wm-sec" ${PG.busy ? 'disabled' : ''}>${PG.busy ? 'Reading…' : 'Read again'}</button>`;
  if (!R) { out.innerHTML = sw + (PG.busy ? `<p>Reading ${PG.mode === 'one' ? `${sym}'s pools` : 'about 150 pools'}, all at the same block…</p>` : PG.bad === 'few' ? `<p>We can only read one pool of ${sym} with real money in it, so there is nothing to compare.</p>` : `<p>PulseChain didn't answer. ${again}</p>`); return; }
  const rows = R.rows.slice(0, PG.mode === 'one' ? 4 : 10);
  out.innerHTML = `${sw}<div class="pg-when"><span>${PG.bad && !PG.busy ? 'Couldn\'t read again. ' : ''}Read <b id="pg-age" aria-live="off">${pgAge()}</b>, block ${R.block.toLocaleString('en-GB')}</span>${again}</div>${pgHead(R)}
    ${rows.map((r, i) => pgRow(r, i) + (i === PG.open ? `<div class="pg-card">${pgCard(r)}</div>` : '')).join('')}
    <p>This is a sum, not an offer. The app never trades and never asks your wallet to sign.</p>${pgWho()}
    <details class="pg-how"><summary>What is counted</summary><p>${R.pools} pools read at one block on PulseX, 9mm, 9inch, Liberty, Uniswap and a few others; ${R.tried.toLocaleString('en-GB')} ways round through two or three of them, starting and ending in PLS or a dollar coin. Ranked by what is left, not by the gap. Pools are matched by coin address, so copies with the same name are never mixed: HEX and eHEX are two coins, and pDAI is not a dollar.</p>
    <p>Not counted: SwitchX and PHUX, pools with too little money, and pools between two little-known coins.${PG.mode === 'all' ? ' Coins that take a cut of each trade are left out here: their pools often look 3% to 10% apart for days, and the cut is why.' : ''}</p></details>`;
  PG.timer = setInterval(() => { const a = $('pg-age'); if (!a || !$('price-gaps').open) return clearInterval(PG.timer); a.textContent = pgAge(); a.classList.toggle('old', Date.now() - R.readAt > 30000); }, 1000);
}
function pgRetype() {                                          // only the sums change, in place: the box keeps the keyboard, and the next tap still lands
  const r = PG.R?.rows[PG.open], box = $('pg-mine'); if (!r || !box) return;
  const t = document.createElement('div'); t.innerHTML = pgCard(r); box.innerHTML = t.querySelector('#pg-mine').innerHTML;
  document.querySelectorAll('#pg-out .pg-row').forEach((el) => { t.innerHTML = pgRow(PG.R.rows[el.dataset.pgr], 0); el.querySelector('i').innerHTML = t.querySelector('i').innerHTML; });
  t.innerHTML = pgHead(PG.R); document.querySelector('#pg-out .pg-say').innerHTML = t.querySelector('.pg-say').innerHTML;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  const out = $('pg-out');
  out?.addEventListener('input', (e) => { if (e.target.id === 'pg-amt') { PG.amt = e.target.value.slice(0, 12); pgRetype(); } });
  out?.addEventListener('click', (e) => {
    const m = e.target.closest('[data-pgm]')?.dataset.pgm, r = e.target.closest('[data-pgr]');
    if (m === 'fresh') pgShow(PG.mode, true); else if (m) { pgHook.mode = m; pgShow(m); }
    if (r) { const i = Number(r.dataset.pgr); PG.open = PG.open === i ? -1 : i; pgDraw(); }
  });
}
if (typeof module !== 'undefined') module.exports = { pgPack, pgUnpack, pgSwap, pgMid, pgGo, pgRate, pgLoops, pgBest, pgBill, pgUsd, pgEnds, pgAbout, pgList, pgRead, pgSteps, pgFind, pgScore, pgKind, PG_CORE, PG_START, PG_PLS, PG_DEX, PG_GAS, PG };
