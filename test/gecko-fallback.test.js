// Force a burst refusal without relying on provider outages or real timers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = name => fs.readFileSync(require.resolve('../js/' + name), 'utf8');
const history = source('04-history.js');
const market = source('03-market-data.js');
const queue = history.slice(history.indexOf('function makeQueue'), history.indexOf('// ---------- IndexedDB'));
const page = history.slice(history.indexOf('async function fetchOhlcvPage'), history.indexOf('window.sgDiag'));
const gecko = history.slice(history.indexOf('async function fetchGeckoPage'), history.indexOf('// Newest candles'));
const prices = market.slice(market.indexOf('const MAIN_TIMES'), market.indexOf('function computeEma'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function run(cors) {
  const requests = [];
  const state = { poolPins:{}, selectedAddress:'abc', tokens: [{address:'abc'}], marketByAddr:{}, orderflowByAddr:{} };
  const ctx = vm.createContext({ setTimeout, clearTimeout,
    ...require('../js/02c-pool-liquidity.js'), dexName: (x) => x, netStats: { ok: 0 }, state, sleep, PLS_NATIVE:'abc', $: () => null,
    getLivePriceUsd: low => state.marketByAddr[low]?.priceUsd,
    geckoNoTokenParam: new Set(), TF_CFG: {'15m': { unit:'minute', agg:15 }},
    getDataSource: () => 'auto', sgUsable: () => true, geckoHealthy: () => true,
    fetchSubgraphPage: async () => ({ status:'ok', bars:[{close:5}] }),
    fetchWithTimeout: async url => {
      requests.push(url);
      if (url.includes('/token-pairs/')) return {ok:true,json:async()=>[
        { chainId:'pulsechain', dexId:'pulsex', baseToken:{address:'abc'}, pairAddress:'pool', priceUsd:2 }
      ]};
      if (url.includes('/latest/')) return {ok:false};
      if (cors) throw new TypeError('Failed to fetch');
      return { ok:false, status:429, headers:{get:()=> '60'} };
    }
  });
  vm.runInContext(queue + page + gecko + prices + '\ngeckoQ.maxInflight=1;', ctx);
  const h = {low:'abc',poolAddr:'pool',tf:'15m'};
  const queued = Array.from({length:4}, () => ctx.fetchOhlcvPage(h, 0, 1));
  const replies = await Promise.all(queued);
  assert.ok(replies.every(r => r.bars[0].close === 5));
  assert.equal(h.src, 'subgraph');
  assert.equal(requests.length, 1);
  await Promise.all([ctx.syncDexScreenerPrices(),ctx.syncDexScreenerPrices()]);
  assert.equal(state.marketByAddr.abc.priceUsd, 2);
  assert.equal(requests.length, 3);
  assert.equal(vm.runInContext('priceFeedStatus', ctx), 'live');
  ctx.checkNetworkBlocked = () => {};
  ctx.fetchDexPairsForToken = async () => null;
  ctx.fetchChainStats = async () => null;
  ctx.geckoFetch = async () => null;
  await ctx.syncDexScreenerPrices();
  assert.equal(vm.runInContext('priceFeedStatus', ctx), 'down');
  assert.equal(state.marketByAddr.abc.priceUsd, 2);
  assert.equal(state.marketByAddr.abc.refreshFailed, true);
  assert.equal(vm.runInContext('geckoQ.queue.length', ctx), 0);
  assert.ok(vm.runInContext('geckoQ.blockedUntil', ctx) > Date.now());
}
const timer = setTimeout(() => { throw Error('Waited for cooldown instead of switching'); }, 2000);
(async () => {
  await run(false);
  await run(true);
  console.log('HTTP 429 and CORS errors immediately fall back to PulseX and DexScreener');
})().finally(() => clearTimeout(timer));
