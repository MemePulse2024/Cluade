// =========================================================================
// 1. CONSTANTS, TOKEN REGISTRY & STATE
// =========================================================================
const PLS_NATIVE  = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const PLSX_ADDR   = '0x95b303987a60c71504d99aa1b13b4da07b0790ab';
const HEX_ADDR    = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39';
const INC_ADDR    = '0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d';
const EHEX_ADDR   = '0x57fde0a71132198bbec939b98976993d8d89d225';
const PRVX_ADDR   = '0xf6f8db0aba00007681f8faf16a0fda1c9b030b11';
const USDC_NATIVE = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07';

const DEFAULT_TOKENS = [
  { address: PLSX_ADDR, symbol: 'PLSX', name: 'PulseX', decimals: 18 },
  { address: HEX_ADDR, symbol: 'HEX', name: 'HEX (PulseChain)', decimals: 8 },
  { address: INC_ADDR, symbol: 'INC', name: 'Incentive', decimals: 18 },
  { address: EHEX_ADDR, symbol: 'eHEX', name: 'HEX from Ethereum', decimals: 8 },
  { address: PRVX_ADDR, symbol: 'PRVX', name: 'ProveX', decimals: 18 },
  { address: PLS_NATIVE, symbol: 'PLS', name: 'Wrapped Pulse', decimals: 18 },
  { address: USDC_NATIVE, symbol: 'USDC', name: 'USDC (PulseChain)', decimals: 6 }
];

// Main PulseX pool per token (verified on-chain via DexScreener). Used for candles.
const KNOWN_PRIMARY_POOLS = {
  [PLS_NATIVE.toLowerCase()]: '0xe56043671df55de5cdf8459710433c10324de0ae',  // WPLS/DAI  v1
  [PLSX_ADDR.toLowerCase()]: '0x1b45b9148791d3a104184cd5dfe5ce57193a3ee9',   // PLSX/WPLS v1
  [HEX_ADDR.toLowerCase()]: '0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65',    // HEX/WPLS  v1
  [INC_ADDR.toLowerCase()]: '0xf808bb6265e9ca27002c0a04562bf50d4fe37eaa',    // INC/WPLS  v1
  [EHEX_ADDR.toLowerCase()]: '0xf0ea3efe42c11c8819948ec2d3179f4084863d3f',   // eHEX/WPLS v2
  [PRVX_ADDR.toLowerCase()]: '0x7f681a5ad615238357ba148c281e2eaefd2de55a',   // PRVX/USDC v2
  [USDC_NATIVE.toLowerCase()]: '0x6753560538eca67617a9ce605178f788be7e524e'  // WPLS/USDC v1
};

// Public PulseChain RPCs, tried in order. (rpc-pulsechain.g4mm4.io was removed: it no longer resolves.)
const PULSECHAIN_RPCS = [
  'https://rpc.pulsechain.com',
  'https://pulsechain.publicnode.com'
];

const STORAGE_KEYS = {
  CORE: 'pulsesignal_pro_core',
  ACTIVE_TRADE: 'pulsesignal_pro_active_trade',
  TRADE_LOG: 'pulsesignal_pro_trade_log',
  CUSTOM_TOKENS: 'pulsesignal_pro_custom_tokens',
  GENOMES: 'pulsesignal_pro_genomes',
  POSITIONS: 'pulsesignal_pro_positions',
  WATCH: 'pulsesignal_pro_line_watch',
  ALERTS: 'pulsesignal_pro_alert_log'
};

const state = {
  tokens: [...DEFAULT_TOKENS],
  selectedAddress: PLSX_ADDR,
  tradeCurrency: PLS_NATIVE,
  clipAmount: 100000,
  timeframe: '15m',
  strategy: 'SCALP',
  tradeMode: 'MANUAL',
  recommendation: null,
  accountUsd: 0,
  riskPct: 1,
  sizeBy: 'own',            // who sets SIZE: 'own' = typed in, 'risk' = worked out from the pot and the risk %
  chartMode: 'AI_CHART',
  usdPick: false,                                                             // dollars chosen with the unit buttons
  get chartInUsd() { return this.usdPick || String(this.selectedAddress).toLowerCase() === String(this.tradeCurrency).toLowerCase(); },   // PLS priced in PLS is always 1: its own chart is in dollars
  set chartInUsd(v) { this.usdPick = !!v; },
  chartType: 'CANDLE',
  showLevels: true,
  showEma20: true,
  showEma9: true,
  showBB: false,
  showVwap: false,
  showVolume: true,
  showEmaLong: false,
  showSupertrend: false,
  showSR: false,
  showRsiPane: false,
  showMacdPane: false,
  trendLock: true,
  sonarEnabled: true,
  swapFilter: 'ALL',
  customPlanOverrides: {},
  marketByAddr: {},
  orderflowByAddr: {},
  recentSwaps: [],
  candleCache: {},
  pairCandleCache: {},
  poolPins: {},
  analysisByAddr: {},
  tradeLog: [],
  backtestLab: {
    epoch: 1,
    selectedReplayPairKey: null,
    resultsByPair: {},
    genomesByPair: {},
    hallByPair: {},
    depth: 6000,
    cost: 'realistic',
    running: false,
    lastRunSig: '',
    lastRunAt: 0
  }
};

// Open trades you actually took — one per token. `state.activePosition` still works everywhere
// (it is the position on the selected token), so older code keeps running unchanged.
state.positions = [];
state.lineWatch = [];          // buy-order / wait-for-trigger plans to alert on
state.alertLog = [];
function normalizePosition(v, prev) {
  return {
    ...(prev || {}), ...v,
    id: (prev && prev.id) || v.id || `pos_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    address: v.address.toLowerCase(), quoteAddress: (v.quoteAddress || state.tradeCurrency).toLowerCase(),
    origStop: v.origStop || (prev && prev.origStop) || v.stopLoss,
    tf: v.tf || (prev && prev.tf) || state.timeframe,
    grade: v.grade || (prev && prev.grade) || null,
    tp1Done: v.tp1Done ?? (prev && prev.tp1Done) ?? false,
    fired: (prev && prev.fired) || v.fired || {},
    lockedAt: v.lockedAt || (prev && prev.lockedAt) || Date.now(),
    fills: typeof posInitialFills === 'function' ? posInitialFills({ ...(prev || {}), ...v }) : (v.fills || (prev && prev.fills))   // PUL-80 ledger
  };
}
Object.defineProperty(state, 'activePosition', {
  configurable: true, enumerable: false,
  get() { const a = String(state.selectedAddress || '').toLowerCase(); return state.positions.find(p => p.address === a) || null; },
  set(v) {
    const a = v ? String(v.address).toLowerCase() : String(state.selectedAddress || '').toLowerCase();
    const i = state.positions.findIndex(p => p.address === a);
    if (!v) { if (i >= 0) state.positions.splice(i, 1); return; }
    const pos = normalizePosition(v, i >= 0 ? state.positions[i] : null);
    if (i >= 0) state.positions[i] = pos; else state.positions.push(pos);
  }
});

let audioCtx = null;
let activeRenderedBars = [];
let chartRequestSeq = 0;

const chartView = {
  startIdx: 0,
  endIdx: 120,
  yMin: 0,
  yMax: 1,
  autoY: true,
  hoverX: -1,
  hoverY: -1,
  draggingPan: false,
  draggingYAxis: false,
  draggingLevelKey: null,
  dragStartX: 0,
  dragStartY: 0,
  dragStartStartIdx: 0,
  dragStartEndIdx: 0,
  dragStartYMin: 0,
  dragStartYMax: 1,
  pinchDist: 0,
  levelHitboxes: [],
  followAll: false,
  autoYBeforeDrag: true
};

// No placeholder prices: market data stays empty until a live feed fills it.
