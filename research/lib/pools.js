// Each core token's main PulseX pool: the same pools the app uses for candles (js/01-state.js KNOWN_PRIMARY_POOLS).
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";
module.exports = {
  PLS: { pool: "0xe56043671df55de5cdf8459710433c10324de0ae", token: WPLS },                                          // WPLS/DAI v1
  PLSX: { pool: "0x1b45b9148791d3a104184cd5dfe5ce57193a3ee9", token: "0x95b303987a60c71504d99aa1b13b4da07b0790ab" },   // PLSX/WPLS v1
  HEX: { pool: "0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65", token: "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39" },    // HEX/WPLS v1
  INC: { pool: "0xf808bb6265e9ca27002c0a04562bf50d4fe37eaa", token: "0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d" },    // INC/WPLS v1
  EHEX: { pool: "0xf0ea3efe42c11c8819948ec2d3179f4084863d3f", token: "0x57fde0a71132198bbec939b98976993d8d89d225" },   // eHEX/WPLS v2
  PRVX: { pool: "0x7f681a5ad615238357ba148c281e2eaefd2de55a", token: "0xf6f8db0aba00007681f8faf16a0fda1c9b030b11" },   // PRVX/USDC v2
};
