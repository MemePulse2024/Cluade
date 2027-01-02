// Offline first visit, a two-token fixture and real Chromium touch gestures.
// Build first: python3 tools/build.py && node test/wallet-phone.js
const { chromium } = require('playwright');
const fs = require('node:fs'), assert = require('node:assert/strict');
const html = fs.readFileSync(require.resolve('../PulseSignal.html'), 'utf8');

function twoCoins() {
  const addr = '0x' + 'a'.repeat(40), at = Math.floor(Date.now() / 86400000) * 86400000 + 60000, rec = whxNew();
  Object.assign(wallet, { address: addr, loading: false, tab: 'overview', error: '', subLoadedAt: at, loadedAt: at, trades: [], pnl: walletPnl([]) });
  const tokens = [1, 2].map(i => ({ symbol: 'COIN' + i, address: '0x' + String(i).repeat(40), usd: i * 100, amount: 100, px: i }));
  Object.assign(ww, { at, err: '', tokens });
  Object.assign(lpv, { addr, at, loading: false, doubt: [], capped: '', rows: [] });
  const [a, b] = tokens.map(t => t.address);
  whxMarks(at / 1000, '7D').forEach((t, i) => {
    rec.marks[t] = { t, b: { [a]: 100, [b]: 100 }, p: { [a]: [1, 1e6], [b]: [1.2 + i / 10, 1e6] } };
  });
  Object.assign(whx, { addr, rec, range: '7D' });
  renderLiquidity(); renderApprovals(); renderWalletWatch(); renderWalletModal();
  window.scrollTo(0, 0);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const width of [320, 390, 820, 1440]) {
      const c = await browser.newContext({ viewport: { width, height: width === 320 ? 568 : 844 },
        isMobile: width < 1000, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await c.route('**/*', r => r.request().url() === 'http://wallet.test/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.abort());
      const p = await c.newPage(), errors = [];
      p.on('pageerror', e => errors.push(e.message));
      await p.goto('http://wallet.test/', { waitUntil: 'domcontentloaded' });
      await p.locator('#welcome-ok').check();
      await p.locator('#welcome-next').click();
      await p.locator('[data-w=skip]').click();
      await p.locator('[data-mt=wallet]:visible').first().click();
      await p.locator('#wallet-input').waitFor();
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      await p.evaluate(twoCoins);
      const plot = p.locator('.whx-plot');
      await plot.waitFor();
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      assert.equal(await p.evaluate(() => $('wallet-body').scrollWidth - $('wallet-body').clientWidth), 0);
      assert.equal(await p.locator('#apps-card').isVisible(), false);
      assert.doesNotMatch(await p.locator('#wallet-body').innerText(), /last daily close/);
      // Check distant panels before scrolling them into view. Chrome's auto placeholder was 390px of empty space.
      for (const id of ['liquidity-card', 'approvals-card']) {
        assert.equal(await p.evaluate(id => $(id).checkVisibility({ contentVisibilityAuto: true }), id), true, id);
      }
      await plot.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const r = await plot.boundingBox(), dev = await c.newCDPSession(p);
      const drag = (type, x) => dev.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: r.y + r.height / 2 }] });
      await drag('touchStart', r.x + 2);
      await p.waitForFunction(() => whx.sel === 0);
      assert.match(await p.locator('#whx-at').innerText(), /\$220\.00/);
      await drag('touchMove', r.x + r.width / 2);
      await p.waitForFunction(() => whx.sel > 0 && whx.sel < 7);
      await drag('touchMove', r.x + r.width - 1);
      await drag('touchEnd');
      await p.waitForFunction(() => !whx.hold);
      // At 00:01 UTC the final midnight and Now share a pixel.
      assert.equal(await plot.getAttribute('aria-valuenow'), '8');
      assert.equal(await p.locator('#whx-at').innerText(), 'Now: $300.00');
      assert.equal(await plot.getAttribute('aria-valuetext'), await p.locator('#whx-at').innerText());
      await plot.press('ArrowLeft');
      assert.equal(await plot.getAttribute('aria-valuenow'), '7');
      await plot.press('End');
      assert.equal(await p.locator('#whx-at').innerText(), 'Now: $300.00');
      // A vertical gesture starting on the chart must still move the page.
      const top = await p.evaluate(() => scrollY);
      for (let step = 0; step < 6; step++) {
        await dev.send('Input.dispatchTouchEvent', { type: step ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 - 12 * step }] });
      }
      await drag('touchEnd');
      await p.waitForFunction(y => scrollY > y && !whx.hold, top, { timeout: 3000 });
      assert.deepEqual(errors, []);
      console.log(width, 'Wallet first visit, two tokens, cards and chart drag passed');
      await c.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
