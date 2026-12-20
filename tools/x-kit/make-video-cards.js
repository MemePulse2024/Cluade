const { chromium } = require('playwright'); const path = require('path');
const B = '<div class="brand"><span class="stripes"><i></i><i></i></span>Garage<b>369</b></div>';
const cards = {
  intro: `${B}<h1>Test it <span>before you trade it</span></h1><p>Real PulseChain history, replayed candle by candle. Real fees. Real price impact. No peeking at the future.</p><div class="k">HEX ⇄ eHEX · ALL HISTORY · 10M PLS</div>`,
  outro: `${B}<h1>Your idea. <span>Tested.</span></h1><p>Free backtesting for PulseChain, plus token checks, whales and alerts.</p><div class="u">garage369.win</div><div class="n">Past results are not a promise. Information only, not financial advice.</div>`,
};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 780, height: 1386 } });
  await p.goto('file://' + path.resolve('vcard.html')); await p.waitForTimeout(2500);
  for (const [k, html] of Object.entries(cards)) { await p.evaluate((h) => { document.getElementById('c').innerHTML = h; }, html); await p.waitForTimeout(300); await p.screenshot({ path: `vid/${k}.png` }); }
  await b.close();
})();
