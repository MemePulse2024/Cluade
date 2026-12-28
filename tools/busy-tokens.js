// Prints a fresh starter list for the Tokens page (MV_SEED in js/07d-popular.js): the tokens in PulseChain's 100 busiest pools.
// Run: node tools/busy-tokens.js   (free, no key; stops with an error rather than print a short list)
const { execFileSync } = require('node:child_process');
const { LIQ_KNOWN } = require('../js/02c-pool-liquidity.js'), { POP_SKIP } = require('../js/07d-popular.js');
const vol = new Map();
for (let page = 1; page <= 5; page++) {
  const txt = execFileSync('curl', ['-sf', '--max-time', '20', '--retry', '3', '--retry-delay', '5', `https://api.geckoterminal.com/api/v2/networks/pulsechain/pools?page=${page}&sort=h24_volume_usd_desc`], { encoding: 'utf8' });
  for (const p of JSON.parse(txt).data) {
    const [a, b] = ['base_token', 'quote_token'].map((k) => p.relationships[k].data.id.replace('pulsechain_', '').toLowerCase());
    for (const [x, other] of [[a, b], [b, a]]) if (!POP_SKIP.has(x) && LIQ_KNOWN.has(other)) vol.set(x, (vol.get(x) || 0) + Number(p.attributes.volume_usd.h24));
  }
}
const list = [...vol].sort((x, y) => y[1] - x[1]).map(([a]) => a.slice(2));
for (let i = 0; i < list.length; i += 4) console.log('  ' + list.slice(i, i + 4).join(' '));
