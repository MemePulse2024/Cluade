const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const cards = [
  ['bt-chart', '01', 'Test it <span>before you trade it</span>', 'Replay real PulseChain history one candle at a time. The future stays hidden, and every trade pays real fees and price impact.'],
  ['bt-result', '02', 'The <span>honest</span> scoreboard', 'Every test is measured against simply holding, with costs counted. This tested strategy beat holding HEX in the past. Past results, not a promise.'],
  ['bt-settings', '03', 'Your idea, <span>your rules</span>', 'Pick a token, a strategy and a period, or trade it yourself without seeing what comes next. Every strategy is labelled: held up, partly, or weak.'],
  ['tokencheck', '04', 'Check <span>before you buy</span>', 'Contract powers, top holders, liquidity and a simulated sale, in one tap. A clean check can still miss things.'],
];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 1500 } });
  await p.goto('file://' + path.resolve('card.html')); await p.waitForTimeout(2500);
  for (const [k, n, h, s] of cards) {
    const img = 'data:image/png;base64,' + fs.readFileSync(`feat/${k}-c.png`).toString('base64');
    await p.evaluate(([n, h, s, img]) => { document.getElementById('num').textContent = n + ' / 04'; document.getElementById('h').innerHTML = h; document.getElementById('s').textContent = s; document.getElementById('img').src = img; }, [n, h, s, img]);
    await p.waitForTimeout(400);
    await p.screenshot({ path: `/home/user/Cluade/promo-drafts/launch-${n}-${k}.png` }); console.log('made', k);
  }
  await b.close();
})();
