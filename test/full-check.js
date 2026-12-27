// Full feature check: every menu item, live data, Token check, HEX stakes, search, swaps, share, League, Trend Shield.
// Needs Playwright. Run: node test/full-check.js   (serves the app on localhost:8790)
// Full feature check of the published files, served over http like GitHub Pages.
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const ADDR = '0x15a84facf5a193f7fb88ad27bd81d8b143c645b9';   // a real wallet with a HEX stake
const R = []; const ok = (n, v, extra = '') => { R.push([v ? 'PASS' : 'FAIL', n, extra]); };
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', process.env.FC_PORT || '8790', '--bind', '127.0.0.1', '--directory', process.env.FC_DIR || require('path').resolve(__dirname, '..')], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 800));
  const URL = `http://127.0.0.1:${process.env.FC_PORT || 8790}/` + (process.env.FC_PAGE || 'PulseSignal.html');   // FC_DIR + FC_PAGE=index.html: check a staged website build
  process.on('exit', () => srv.kill());
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  // ---------- first visit (phone) ----------
  let c = await b.newContext(devices['iPhone 13']); let p = await c.newPage(); let errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'pulsesignal_welcome') throw new Error('Storage blocked');
      return save.call(this, key, value);
    };
  });
  await p.goto(URL + '#league'); await p.waitForTimeout(1500);
  ok('League invitation waits for the notice', !(await p.isVisible('#league-modal')));
  ok('First visit: not-advice notice shows', await p.isVisible('#welcome-modal'));
  ok('Notice cannot be skipped before agreeing', (await p.$$('[data-w="skip"]')).length === 0);
  await p.click('#welcome-ok'); await p.click('#welcome-next'); await p.waitForTimeout(200);
  for (let i = 0; i < 5 && await p.isVisible('#welcome-modal'); i++) { await p.click('#welcome-next'); await p.waitForTimeout(150); }
  ok('Guide finishes and closes', !(await p.isVisible('#welcome-modal')));
  ok('League opens after the guide even when storage fails', await p.isVisible('#league-modal'));
  await p.keyboard.press('Escape');
  await p.evaluate(() => { location.hash='year-run'; });
  await p.waitForSelector('#year-dialog[open]');
  ok('Year Run link opens Wallet without a connection', await p.isVisible('#yr-public') && await p.evaluate(()=>document.body.dataset.mtab==='wallet'));
  ok('Year Run starts on the right period for the time of year', await p.$eval('#year-dialog select', (e) => e.value === yearChoice()));
  ok('Wallet cards: no button sits on top of the words above it', await p.evaluate(() => [...document.querySelectorAll('[data-m="wallet"] p + button.w-full')].filter((b) => b.offsetHeight).every((b) => b.getBoundingClientRect().top >= b.previousElementSibling.getBoundingClientRect().bottom)));
  await p.fill('#yr-public','invalid');
  await p.click('#year-dialog .yr-main');
  ok('Invalid Year Run input is cleared locally', await p.inputValue('#yr-public')==='' && (await p.innerText('.yr-status')).includes('0x'));
  // a made-up recap (no network): the card goes out with its words, and each one leads to the other with the address kept
  const pair = await p.evaluate(async () => { const real = yearFetch, had = navigator.share, can = navigator.canShare, wait = async (f) => { for (let i = 0; i < 80 && !f(); i++) await new Promise((r) => setTimeout(r, 100)); return f(); }, A = '0x' + '1'.repeat(40), got = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, writable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: async (d) => { got.push(d); } });
    yearFetch = async (addr, range, sig, prog, hist) => { if (addr !== A) throw Error('address lost'); for (let i = 0; i < 14; i++) hist.push({ id: 'm' + i, timestamp: String(range.end - 86400 * (i % 5 + 1) + 4000 * i + 60), transaction: { id: 't' + i }, pair: { id: 'p', token0: { id: 'a' }, token1: { id: 'b' + i % 3 } }, amount0In: '1', amount1In: '0', amount0Out: '0', amount1Out: '1' }); return range.start; };
    const btn = (d, t) => [...document.querySelectorAll(d + ' button')].find((b) => b.textContent.startsWith(t) && !b.disabled && b.offsetHeight);
    try { document.getElementById('yr-public').value = A; btn('#year-dialog', 'Build my recap').click(); (await wait(() => btn('#year-dialog', 'Share picture'))).click(); await wait(() => got.length); btn('#year-dialog', 'Which car').click();
      const kept = document.querySelector('#dna-dialog input').value === A; document.querySelector('#dna-dialog form .dna-go').click(); (await wait(() => btn('#dna-dialog', 'Share card'))).click(); await wait(() => got.length > 1); const small = [...document.querySelectorAll('#dna-dialog .dna-tools button')].filter((b) => b.offsetHeight < 40).length;
      document.querySelector('#dna-dialog .dna-year').click(); const back = !!document.querySelector('#year-dialog[open]') && document.querySelector('.yr-address').hidden;
      return { kept, back, small, year: /#year-run$/.test(got[0]?.text), dna: /#wallet-dna$/.test(got[1]?.text), files: got.every((g) => g.files[0].size > 9999), wallet: got.some((g) => /0x/.test(g.text)) };
    } catch (e) { return { err: e.message }; } finally { yearFetch = real; Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: had }); Object.defineProperty(navigator, 'canShare', { configurable: true, writable: true, value: can }); } });
  ok('Year Run and Wallet DNA share with words, and lead to each other', pair.kept && pair.back && !pair.small && pair.year && pair.dna && pair.files && !pair.wallet, JSON.stringify(pair));
  await p.keyboard.press('Escape');
  await p.evaluate(()=>setMobileTab('trade'));
  // ---------- phone layout + menu ----------
  const hdrH = await p.$eval('header', h => h.getBoundingClientRect().height);
  ok('Phone header is compact', hdrH < 140, `${Math.round(hdrH)}px tall`);
  await p.click('#menu-btn'); await p.waitForTimeout(350);
  const items = await p.$$eval('.psm-item', e => e.map(x => x.textContent.trim()));
  ok('Phone menu lists all tools', items.length >= 8, items.join(', '));
  const menuOpens = async (label, sel) => { if (!(await p.isVisible('.psm-panel'))) { await p.click('#menu-btn'); await p.waitForTimeout(300); } await p.click(`.psm-item:has-text("${label}")`); await p.waitForTimeout(600); const v = await p.isVisible(sel); ok(`Menu → ${label} opens`, v); await p.keyboard.press('Escape'); await p.waitForTimeout(250); };
  await menuOpens('How it works', '#how-modal');
  await menuOpens('Guide', '#welcome-modal');
  await menuOpens('League', '#league-modal');
  const shown = (ids) => p.evaluate((ids) => ids.filter((id) => document.getElementById(id)?.offsetParent), ids), extra = ['best-trade-bar', 'right-panel', 'volume-check', 'price-move'], main = ['chart-card', 'go-card', 'contract-card', 'swap-calc'];
  await p.evaluate(() => { setView(false); setMobileTab('trade', true); });
  ok('Main view shows only the main tools', (await shown(extra)).length === 0 && (await shown(main)).length === main.length);
  await p.evaluate(() => setView(true));
  ok('Show all tools brings the rest back', (await shown(extra)).length === extra.length && await p.isVisible('#mtabs [data-mt="signals"]'));
  await p.evaluate(() => { setMobileTab('signals', true); setView(false); });
  ok('Main view never leaves you on a hidden page', await p.evaluate(() => document.body.dataset.mtab === 'trade'));
  // a token found by search or in Popular opens its chart, like tapping a row does
  { const r = await p.evaluate(async () => { const was = state.selectedAddress, other = state.tokens.find((x) => x.address.toLowerCase() !== was.toLowerCase() && x.symbol === 'HEX') || state.tokens.find((x) => x.address.toLowerCase() !== was.toLowerCase()); setMobileTab('markets'); document.getElementById('custom-token-input').value = other.address; document.getElementById('add-token-form').requestSubmit();
      for (let i = 0; i < 100 && document.body.dataset.mtab !== 'trade'; i++) await new Promise((f) => setTimeout(f, 150)); return { tab: document.body.dataset.mtab, right: state.selectedAddress.toLowerCase() === other.address.toLowerCase() }; });
    ok('Token search: picking a token opens its chart', r.tab === 'trade' && r.right, JSON.stringify(r)); }
  // "Draw this chart for me": draws in steps, explains itself, and goes away when the chart changes
  { await p.waitForFunction(() => activeRenderedBars.length >= 100, null, { timeout: 45000 }).catch(() => {}); await p.evaluate(() => { fitChartViewport(); document.getElementById('cd-btn').click(); }); await p.waitForFunction(() => cd.read && cd.step >= cd.read.items.length, null, { timeout: 20000 }).catch(() => {});
    const a = await p.evaluate(() => ({ n: cd.read?.items.length, li: document.querySelectorAll('#cd-notes li').length, foot: /not what comes next/.test(document.getElementById('cd-notes').textContent) }));
    const pic = await p.evaluate(() => { const c = cdPicture(), d = c.getContext('2d').getImageData(0, 200, 1080, 600).data, seen = new Set(); for (let i = 0; i < d.length; i += 404) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return { w: c.width, h: c.height, colours: seen.size }; });
    await p.evaluate(() => document.getElementById('lt-go').click()); await p.waitForFunction(() => document.querySelector('#lt-box h3') || /isn't enough/.test(document.getElementById('lt-box').textContent), null, { timeout: 30000 }).catch(() => {});
    const lv = await p.evaluate(() => document.getElementById('lt-box').innerText.replace(/\s+/g, ' ')); ok('Test these levels: gives an answer for support and resistance', /After touching support:.*After touching resistance:|isn't enough history/.test(lv), lv.slice(0, 160));
    { const q = await b.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true }); await q.addInitScript(() => localStorage.setItem('pulsesignal_welcome', '1')); await q.goto(URL); await q.waitForTimeout(2500);
      await q.locator('#mtab-go').tap(); await q.waitForFunction(() => rp.sim && !rp.loading, null, { timeout: 60000 }).catch(() => {}); await q.waitForTimeout(400);
      const pl = await q.evaluate(() => { const y = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.height ? [Math.round(r.top), Math.round(r.bottom)] : null; }; return { play: y('#rp-play'), result: y('#rp-end'), chart: y('#rp-canvas'), open: document.querySelector('.rp-setupbox').open }; });
      ok('Phone: the red Backtest button shows Play on the first screen, settings closed', !pl.open && pl.play && pl.play[0] > 0 && pl.play[1] <= 667 && pl.result[1] <= 667 && pl.chart[0] < 400, JSON.stringify(pl));
      // the notices a new token gets are one line each on a phone (the rest a tap away), so the chart still starts on the first screen; a late progress message never covers a failure
      const nt = await q.evaluate(async () => { const y = () => Math.round(document.getElementById('rp-wrap').getBoundingClientRect().top), was = rpRisks, note = rp.note, make = rpMake, R = document.querySelector('.rp-risk[data-short]'), N = document.getElementById('rp-note');
        window.rpRisks = () => rpRiskLines({ warn: 'Top 10 ordinary wallets hold 80% of the supply', loss: 40 }); rp.note = 'Too new. '.repeat(30); rp.noteShort = 'Too new for daily candles: uses 4-hour ones'; R.innerHTML = rpRiskHtml(true); N.innerHTML = rpNoteHtml();
        const shut = y(), taps = [...document.querySelectorAll('#rp-modal .rp-tap > summary')].map((x) => Math.round(x.getBoundingClientRect().height)), says = R.innerText; document.querySelectorAll('#rp-modal .rp-tap').forEach((d) => { d.open = true; }); const all = R.innerText + document.querySelector('.rp-hello').innerText;
        window.rpRisks = was; rp.note = note; let say; window.rpMake = async (a, b, d, f) => { say = f; throw new Error('history file missing'); }; await rpLoad(); say('Reading… 100%'); const msg = document.getElementById('rp-msg0').textContent; window.rpMake = make; await rpLoad(); return { shut, taps, says, all, msg, back: !!rp.sim }; });
      ok('Phone: a new token\'s notices and the intro are one line each, open with a tap, and leave the chart on the first screen', nt.shut < 400 && nt.taps.length === 3 && nt.taps.every((h) => h >= 40) && /High risk token · Tiny pool/.test(nt.says) && !/safe to buy/.test(nt.says) && /safe to buy/.test(nt.all) && /pretend money/.test(nt.all), JSON.stringify(nt));
      ok('A failed load keeps its reason when progress arrives late', /isn't on the website/.test(nt.msg) && nt.back, nt.msg);
      await q.locator('[data-rp-close]').tap(); await q.waitForTimeout(300);
      const top = await q.evaluate(() => Math.round(document.getElementById('native-chart-stage').getBoundingClientRect().top)); ok('Phone: the chart is on the first screen', top > 0 && top < 400, 'starts ' + top + 'px down');
      { // the chart over the whole screen (js/05f): covers the page and the bottom bar, bigger, and back where you were
        const st = () => q.evaluate(() => { const r = document.getElementById('native-chart-stage').getBoundingClientRect(), c = document.getElementById('chart-card'); return { on: document.body.classList.contains('chart-fs'), h: Math.round(r.height), bottom: r.bottom, w: r.width, y: Math.round(scrollY), covers: [[4, 4], [innerWidth / 2, innerHeight - 6]].every(([x, y]) => c.contains(document.elementFromPoint(x, y))) }; });
        await q.locator('#fs-btn').scrollIntoViewIfNeeded(); const a = await st(); await q.locator('#fs-btn').tap(); await q.waitForTimeout(500); const b = await st(), name = await q.locator('#selected-pair-title').isVisible();
        await q.locator('#fs-close').tap(); await q.waitForTimeout(500); const c = await st();
        ok('Phone: the chart opens full screen and closes back where you were', !a.on && b.on && b.covers && name && b.bottom <= 667 && b.w >= a.w && !c.on && Math.abs(c.y - a.y) < 3, JSON.stringify([a, b, c])); await q.evaluate(() => scrollTo(0, 0)); }
      ok('Phone: chart buttons have names', await q.evaluate(() => [...document.querySelectorAll('.chart-tools-2 > button, .chart-tools-2 > a, #settings-btn')].filter((x) => x.offsetHeight).every((x) => /[a-z]{4}/i.test(x.innerText) && x.offsetHeight >= 40)));
      // rows that swipe say so, and nothing is cut off or wraps badly
      await q.waitForSelector('#contract-card h2', { timeout: 20000 }).catch(() => {});
      const po = await q.evaluate(async () => { const row = document.querySelector('.trade-chart-tools'), more = document.getElementById('chart-tools-more'), h = () => document.querySelector('#contract-card h2'), op = () => getComputedStyle(more).opacity; edgeHints(); await new Promise((r) => setTimeout(r, 400));
        const before = op(), head = Math.round(h()?.getBoundingClientRect().height || 0); row.scrollLeft = 9999; await new Promise((r) => setTimeout(r, 500)); const after = op(), last = Math.round(row.querySelector('[data-chart-type="LINE"]').getBoundingClientRect().right); row.scrollLeft = 0;
        const links = [...document.querySelectorAll('.foot-links button')].filter((x) => x.offsetHeight).map((x) => Math.round(x.getBoundingClientRect().top)), who = tapeWho({ txHash: '0x' + 'c'.repeat(64) }); return { before, after, last, head, links, who }; });
      ok('Phone: the chart buttons show there are more, Token check heading fits, footer links share a line', po.before === '1' && po.after === '0' && po.last <= 375 && po.head > 8 && po.head < 32 && new Set(po.links).size === 1 && po.who === 'finding…', JSON.stringify(po));
      { const pr = []; const z = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await z.addInitScript(() => localStorage.setItem('pulsesignal_welcome', '1')); await z.goto(URL); await z.waitForTimeout(1500); await z.locator('#mtab-go').tap(); await z.waitForFunction(() => rp.sim && !rp.loading, null, { timeout: 60000 }).catch(() => {});
        await z.evaluate(() => [...document.querySelectorAll('#rp-modal button')].find((x) => x.offsetHeight && /Practise/.test(x.textContent))?.click()); await z.waitForFunction(() => rp.sim && !rp.loading && document.getElementById('rp-buy'), null, { timeout: 60000 }).catch(() => {});
        for (const width of [390, 375]) { await z.setViewportSize({ width, height: 844 }); await z.waitForTimeout(300); pr.push(await z.evaluate(() => { const box = document.querySelector('.rp2-bar').getBoundingClientRect(), bs = [...document.querySelectorAll('.rp2-ctrl button, .rp2-ctrl select')].filter((x) => x.offsetHeight); return { over: bs.filter((x) => x.getBoundingClientRect().right > box.right + 1 || x.scrollWidth > x.clientWidth + 1).map((x) => x.id || x.textContent), n: bs.length }; })); }
        await z.close(); ok('Phone: Practise keeps every replay button inside its bar', pr.every((x) => x.n === 5 && !x.over.length), JSON.stringify(pr)); }
      const wh = await q.evaluate(async () => { const rep = { at: Date.now() / 1000 - 3600, buys: { real: [{ usd: 23000, sym: 'HEX', who: '0x' + 'a'.repeat(40), tx: '0x' + 'b'.repeat(64), t: Date.now() / 1000 - 7200, exact: true }, { usd: 900, sym: '<img src=x onerror=window.__xss=1>', who: '"><b>', tx: 'javascript:1', t: 0 }] }, sells: { real: [] }, flowIn: [{ sym: 'HEX', tok: '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', net: 500 }], flowOut: [{ sym: 'PLS', net: -900 }], missing: [] };
        setView(false); setMobileTab('markets'); Object.assign(whaleRep, { r: rep, at: Date.now(), tab: 'buy', live: false }); renderWhales(); await new Promise((r) => setTimeout(r, 1300)); const el = document.getElementById('whale-card'); el.scrollIntoView(); await new Promise((r) => setTimeout(r, 300));
        const buy = el.textContent, bad = !!el.querySelector('img, a[href^="java"]') || !!window.__xss, live = tb.loading, small = [...el.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 40).map((b) => b.textContent); el.querySelector('[data-addr="flow"]').click(); return { shown: el.getBoundingClientRect().height > 100, old: buy.includes('of HEX/eHEX') && !/Test HEX/.test(buy), test: el.querySelector('[data-wh="wr-test"]')?.dataset.addr === '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', buy: buy.includes('$23.0K'), flow: el.textContent.includes('+$500') && el.textContent.includes('−$900'), bad, live, small }; });
      const wp = await q.evaluate(async () => { const was = [navigator.share, navigator.canShare], got = []; Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { got.push(d); } });
        for (const t of ['buy', 'flow']) { document.querySelector(`#whale-card [data-addr="${t}"]`).click(); const n = got.length; document.querySelector('[data-wh="wr-share"]').click(); for (let i = 0; i < 80 && (got.length === n || tbSharePost.busy); i++) await new Promise((r) => setTimeout(r, 100)); }
        ['share', 'canShare'].forEach((k, i) => Object.defineProperty(navigator, k, { configurable: true, value: was[i] })); return got.map((d) => ({ kb: Math.round(d.files[0].size / 1024), type: d.files[0].type, len: d.text.length, utc: / UTC:/.test(d.text), wallet: /0x/.test(d.text), link: /#whales(-flow)?$/.test(d.text) })); });
      const wl = await q.evaluate(async () => { setMobileTab('trade'); location.hash = '#whales-flow'; await new Promise((r) => setTimeout(r, 2600)); const y = Math.round(document.getElementById('whale-card').getBoundingClientRect().top); return { tab: document.body.dataset.mtab, view: whaleRep.tab, y, hash: location.hash, h: innerHeight }; });
      const wt = await q.evaluate(async () => { document.querySelector('#whale-card [data-addr="flow"]').click(); document.querySelector('[data-wh="wr-test"]').click(); await new Promise((r) => setTimeout(r, 1500)); const r = { open: !document.getElementById('rp-modal').classList.contains('hidden'), tok: rp.cfg.t }; closeBacktestMachine(); return r; });
      ok('Whale watch leads into a backtest of that token', wt.open && /^(HEX|0x2b591e99afe9f32eaa6214f7b7629768c40eeb39)$/i.test(wt.tok), JSON.stringify(wt));
      ok('A shared whale link opens Whale watch on the right tab', wl.tab === 'markets' && wl.view === 'flow' && wl.hash === '' && wl.y < wl.h * 0.4 && wl.y > -50, JSON.stringify(wl)); await q.evaluate(() => { whaleRep.tab = 'buy'; renderWhales(); });
      ok('Whale watch shares a picture with a post that fits, and no wallet', wp.length === 2 && wp.every((x) => x.kb > 20 && x.type === 'image/png' && x.len <= 280 && x.utc && x.link && !x.wallet), JSON.stringify(wp));
      ok('Phone: Whale watch shows the saved report on Tokens, safely, without loading every trade', wh.shown && wh.buy && wh.old && wh.test && wh.flow && !wh.bad && !wh.live && !wh.small.length, JSON.stringify(wh)); await q.evaluate(() => window.scrollTo(0, 0));
      const short = []; for (const t of ['trade', 'markets', 'wallet']) { await q.evaluate((t) => setMobileTab(t), t); await q.waitForTimeout(400);
        short.push(...await q.evaluate((t) => { const h = document.querySelector('#menu-btn'); const o = [...document.querySelectorAll('button, select, summary, input:not([type=checkbox]):not([type=radio]):not([type=range])')].filter((e) => e !== h && e.checkVisibility() && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 39.5).map((e) => t + ': ' + (e.id || e.innerText.slice(0, 20) || e.className.slice(0, 24)) + ' ' + Math.round(e.getBoundingClientRect().height));
          if (h.getBoundingClientRect().bottom > h.closest('header').getBoundingClientRect().bottom + 1) o.push('menu button leaves the header'); if (document.documentElement.scrollWidth > 376) o.push(t + ' scrolls sideways'); return o; }, t)); }
      ok('Phone: every button on the main pages is thumb-sized', !short.length, short.slice(0, 8).join(' | ')); await q.evaluate(() => setMobileTab('trade'));
      await q.evaluate(() => setMobileTab('wallet')); await q.waitForTimeout(1200);   // the page slides in: measure it once it has stopped
      const W = await q.evaluate(() => {
        const keep = { address: wallet.address, trades: wallet.trades, pnl: wallet.pnl, tab: wallet.tab, loading: wallet.loading, error: wallet.error, subLoadedAt: wallet.subLoadedAt }, el = document.getElementById('wallet-body'), hex = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', ehex = '0x57fde0a71132198bbec939b98976993d8d89d225', other = '0x' + '9'.repeat(40);
        const T = (i, sell, buy, usd) => ({ tx: '0x' + String(i).padStart(64, '0'), time: Date.now() / 1000 - i * 60, usd, legs: 1, sellTok: sell, sellAmt: 1000, sellSym: 'HEX', buyTok: buy, buyAmt: 1000, buySym: 'HEX' });
        Object.assign(wallet, { address: '0x' + 'a'.repeat(40), loading: false, error: '', subLoadedAt: Date.now(), trades: [...Array(60)].map((_, i) => T(i, i % 2 ? hex : other, i % 2 ? ehex : hex, 10 + i)) }); wallet.pnl = walletPnl(wallet.trades);
        const n = () => el.querySelectorAll('.wl-swap').length, r = {}; wallet.tab = 'trades'; renderWalletModal(); r.first = n(); r.names = el.querySelectorAll('.wl-swap')[1].innerText.replace(/\s+/g, ' '); el.querySelector('[data-wmore]').click(); r.more = n(); renderWalletModal(); r.after = n(); r.end = !el.querySelector('[data-wmore]');
        wallet.tab = 'pnl'; renderWalletModal(); r.pnl = [...el.querySelectorAll('.wl-pnl')].map((e) => e.innerText.replace(/\s+/g, ' ')); r.cut = [...el.querySelectorAll('.wl-pnl b')].some((e) => e.getBoundingClientRect().right > innerWidth - 20); r.same = unreviewedSwaps().length; wallet.tab = 'overview'; renderWalletModal(); r.tile = Number(el.querySelector('[data-wtab="review"]').innerText.replace(/\D/g, ''));
        const L = { ...lpv }; r.out = [el.innerText.match(/Not in this total: .*/)?.[0]]; Object.assign(lpv, { addr: wallet.address, at: 1, loading: false, doubt: [], capped: '', rows: [{ usd: 1200, incUsd: 34 }] }); renderWalletModal(); r.out.push(el.innerText.match(/Not in this total: .*/)?.[0]); lpv.rows = []; renderWalletModal(); r.out.push(/Not in this total/.test(el.innerText)); Object.assign(lpv, L);
        Object.assign(wallet, keep); renderWalletModal(); return r; });
      ok('Wallet total says what it leaves out: pools before and after a check, nothing when there are none', /pools \(not checked yet\)/.test(W.out[0]) && /\$1\.2K in liquidity pools$/.test(W.out[1]) && W.out[2] === false, JSON.stringify(W.out));
      ok('Phone wallet: swaps open 25 at a time, look-alike tokens named apart, every profit on screen', W.first === 25 && W.more === 60 && W.after === 60 && W.end && / HEX .* eHEX/.test(' ' + W.names) && W.pnl.length === 3 && !W.cut && W.pnl.some((x) => /cost unknown/.test(x)) && W.same === W.tile, JSON.stringify(W));
      await q.evaluate(() => setMobileTab('markets')); await q.locator('#custom-token-input').fill('pdai');
      const res = q.locator('#token-search-results [data-pick]').first(); await res.waitFor({ timeout: 20000 }).catch(() => {}); const pick = await res.getAttribute('data-pick').catch(() => ''), flag = await res.innerText().catch(() => '');
      ok('Search: "pdai" finds the real pDAI first, with its warning', pick === '0x6b175474e89094c44da98b954eedeac495271d0f' && /not worth \$1/.test(flag), pick + ' ' + flag.slice(0, 60));
      await res.tap().catch(() => {}); const on = await q.waitForFunction(() => { const r = document.querySelector('#tok-switch .tsw.on')?.getBoundingClientRect(); return state.selectedAddress.toLowerCase() === '0x6b175474e89094c44da98b954eedeac495271d0f' && r && r.width && r.left >= 0 && r.right <= 375; }, null, { timeout: 8000 }).then(() => 1, () => 0);
      ok('Phone: a token picked by search is shown in the token row', on, ''); await q.evaluate(() => selectCoin(PLSX_ADDR)); await q.waitForTimeout(300);
      await q.locator('#settings-btn').scrollIntoViewIfNeeded(); await q.locator('#settings-btn').tap(); await q.waitForTimeout(300);
      ok('Phone: chart settings menu can be seen and tapped', await q.evaluate(() => { const k = document.getElementById('key-btn'), r = k.getBoundingClientRect(); if (r.bottom > innerHeight - 70) scrollBy(0, 200); const z = k.getBoundingClientRect(), m = document.getElementById('settings-menu').getBoundingClientRect(); return m.left >= 0 && m.right <= innerWidth && k.contains(document.elementFromPoint(z.left + z.width / 2, z.top + z.height / 2)); }));
      const strip = await q.evaluate(() => { const l = state.selectedAddress.toLowerCase(), was = contractChecks[l], el = document.getElementById('tok-warn'); scrollTo(0, 0);
        contractChecks[l] = { at: Date.now(), verdict: { lvl: 'danger', text: 'High risk: 1 serious warning' }, items: [{ lvl: 'danger', text: 'Money was pulled out of its main pool: over 99% went at once around 23 Dec 2026, and more' }] }; renderContractCard(); const r = el.getBoundingClientRect(), text = el.textContent;
        contractChecks[l] = { at: Date.now(), verdict: { lvl: 'caution', text: '1 thing' }, items: [{ lvl: 'caution', text: 'x' }] }; renderContractCard(); const quiet = el.classList.contains('quiet') && /Token check:\s*1 thing/.test(el.textContent) && !/High risk/.test(el.textContent) && el.getBoundingClientRect().height >= 40; if (was) contractChecks[l] = was; else delete contractChecks[l]; renderContractCard(); return { text, bottom: Math.round(r.bottom), quiet }; });
      ok('Phone: the token check shows by the price, in red only when serious', /over 99% went at once around 23 Dec 2026/.test(strip.text) && strip.bottom > 0 && strip.bottom < 500 && strip.quiet, JSON.stringify(strip));
      const seen = await q.evaluate(async () => { ccOpen = false; renderContractCard(); document.getElementById('tok-warn').click(); const gap = document.createElement('div'); gap.style.height = '55px'; document.getElementById('contract-card').before(gap); setTimeout(() => gap.remove(), 700); await new Promise((r) => setTimeout(r, 1800)); const c = document.getElementById('contract-card'), r = c.getBoundingClientRect(), open = ccOpen; ccOpen = false; renderContractCard(); scrollTo(0, 0); return { top: Math.round(r.top), open }; });
      ok('Phone: tapping it opens the full Token check', seen.open && seen.top > -20 && seen.top < 300, JSON.stringify(seen));
      // a token with too few candles says so (made-up history, no network): it used to say "Loading candles…" for ever
      const few = await q.evaluate(() => { const l = '0x' + '9'.repeat(40), was = state.selectedAddress, syn = lastChartSynthetic, bars = activeRenderedBars, k = histKey(l, state.timeframe); state.candleCache[k] = { bars: [1, 2, 3, 4].map((i) => ({ time: i * 900, open: 1, high: 1, low: 1, close: 1 })), exhausted: true, status: 'done' };
        state.selectedAddress = l; lastChartSynthetic = true; activeRenderedBars = []; updateChartBadge(); renderNativeCanvasChartNow(); const t = document.getElementById('chart-source-badge').textContent + ' | ' + document.getElementById('hud-rsi-top').textContent; state.selectedAddress = was; lastChartSynthetic = syn; activeRenderedBars = bars; delete state.candleCache[k]; updateChartBadge(); return t; });
      ok('A token with only a few candles says so', /^Only 4 candles so far.* \| RSI —$/.test(few), few);
      
      const mw = await q.evaluate(() => { const bar = () => [...document.querySelectorAll('#mtabs .mtab')].filter((x) => x.offsetHeight).map((x) => x.textContent.trim()).join(), go = (a) => document.querySelector(`#whale-card [data-wh="${a}"]`)?.click(), simple = document.body.classList.contains('simple'); setMobileTab('markets', true); const was = bar(); renderWhales(); go('all-tools');
        const open = !!document.querySelector('[data-wh="fewer-tools"]'), kept = document.body.classList.contains('simple') === simple && bar() === was; go('fewer-tools'); const back = !!document.querySelector('#whale-card [data-wh="all-tools"]'); setMobileTab('trade', true); return { simple, open, kept, back }; });
      ok('Phone: More whale tools opens in place, the bottom bar stays as it was', mw.simple && mw.open && mw.kept && mw.back, JSON.stringify(mw));
      await q.close(); }
    ok('Draw this chart: makes a picture to share', pic.w === 1080 && pic.h > 1000 && pic.colours > 10, JSON.stringify(pic));
    await p.evaluate(() => { document.querySelector('.tf-btn[data-tf="' + (state.timeframe === '4h' ? '1h' : '4h') + '"]').click(); }); const gone = await p.waitForFunction(() => !cd.read && !document.getElementById('cd-notes').textContent, null, { timeout: 15000 }).then(() => true, () => false);
    ok('Draw this chart: every drawing is explained, and it clears when the chart changes', a.n === a.li && a.foot && gone, JSON.stringify({ ...a, gone })); }
  // the swap calculator, on the live routers: parts add up, a big trade costs more, and a sale works too
  { const calc = async (act) => { await p.evaluate(act); await p.waitForTimeout(100); await p.waitForFunction(() => document.querySelector('#swc-out .swc-get') && !document.querySelector('#swc-out.wait'), null, { timeout: 25000 }).catch(() => {}); return p.evaluate(() => { const n = (x) => parseFloat(String(x).replace(/[$,]/g, '')), r = [...document.querySelectorAll('#swc-out > .swc-row')].map((d) => d.lastElementChild.textContent), ex = [...document.querySelectorAll('.swc-ex .swc-row')].map((d) => d.textContent); return { ex: ex.length, top: ex.length > 1 && /best$/.test(ex[0]) && ex.slice(1).every((x) => /less$|the same$|no pool for this$/.test(x)) && ex[0].includes(document.querySelector('.swc-get').firstChild.textContent.trim()), cost: n(r[0]), pct: n((r[0] || '').split('·')[1]), parts: n(r[1]) + n(r[2]), rows: r.length }; }); };
    const a = await calc(() => { document.getElementById('swap-calc').open = true; }), c = await calc(() => document.querySelector('[data-swc-q="10000"]').click()), s = await calc(() => document.querySelector('[data-swc-side="sell"]').click());
    ok('Swap calculator: costs add up, big trades cost more, buying and selling, every exchange compared', [a, c, s].every((x) => x.top && x.cost > 0 && Math.abs(x.cost - x.parts) <= Math.max(0.03, x.cost * 0.01)) && c.pct > a.pct && a.rows === 4 && s.rows === 3, JSON.stringify([a, c, s])); }
  await p.evaluate(() => document.getElementById('price-alert-btn').click()); await p.waitForTimeout(300);
  ok('Set price alert goes straight to the price box', await p.evaluate(() => { const r = document.getElementById('pa-usd').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; })); await p.keyboard.press('Escape');
  await menuOpens('Wallet', '#wallet-home'); ok('Wallet is its own page', await p.evaluate(() => document.body.dataset.mtab === 'wallet' && !!document.getElementById('wallet-input').offsetParent));
  await menuOpens('Backtest', '#rp-modal'); ok('Esc closes the Backtest Machine', !(await p.isVisible('#rp-modal')));
  await p.evaluate(() => { location.hash = 'bt=t=HEX&q=pls&tf=4h&d=180&s=ema&p=fast.9_slow.21&b=100000000'; });
  await p.waitForFunction(() => rp.sim && !rp.loading && rp.cfg.strat === 'ema', null, { timeout: 60000 }).catch(() => {});
  await p.evaluate(() => document.querySelector('[data-rpa="end"]')?.click()); await p.waitForTimeout(500);
  const btText = await p.evaluate(() => document.getElementById('rp-endbox')?.textContent || '');
  ok('Backtest link opens the test and its result', ['Does it hold up?', 'separate periods', 'Do nearby settings agree?', 'Skill or luck?', 'Month by month', 'More numbers'].every((x) => btText.includes(x)) && (await p.$$('.rp-savedrow')).length === 1);
  ok('Backtest trust summary gives one answer with a line per check', await p.waitForFunction(() => document.querySelectorAll('#rp-trust details:not(.rp-how)').length === 3 && /passed|judge|tell/i.test(document.getElementById('rp-trust-h').textContent), null, { timeout: 15000 }).then(() => true, () => false));
  ok('Backtest picture carries the same trust answer as the page', await p.evaluate(async () => {
    const said = [], P = CanvasRenderingContext2D.prototype, real = P.fillText, click = HTMLAnchorElement.prototype.click; let file = '';
    P.fillText = function (t, ...a) { said.push(String(t)); return real.call(this, t, ...a); }; HTMLAnchorElement.prototype.click = function () { file = this.download; };
    try { await rpExportCard('download'); } finally { P.fillText = real; HTMLAnchorElement.prototype.click = click; }
    const title = document.querySelector('#rp-trust-h b').textContent.replace(/\.$/, ''), lines = [...document.querySelectorAll('#rp-trust summary em')].map((e) => e.textContent);
    return file.endsWith('.png') && said.includes('Can you trust it?') && said.includes(title) && lines.length === 3 && lines.every((l) => said.includes(l));
  }));
  ok('Backtest picture and result carry a high-risk warning', await p.evaluate(() => {
    const said = [], P = CanvasRenderingContext2D.prototype, real = P.fillText, was = rpRisks; let html = '', clean = 0, tall = 0;
    P.fillText = function (t, ...a) { said.push(String(t)); return real.call(this, t, ...a); };
    try { clean = rpCardCanvas(rp.sim, null, []).height; window.rpRisks = () => rpRiskLines({ warn: 'Money was pulled out of its main pool', loss: 40 }); tall = rpCardCanvas(rp.sim, null, []).height; html = rpEndHtml(rp.sim, rpStats(rp.sim)); } finally { P.fillText = real; window.rpRisks = was; }
    return tall === clean + 232 && said.includes('✕ High risk token') && said.includes('The first buy alone loses 40% to slippage') && /safe to buy/.test(html);
  }));
  await p.evaluate(() => { rpCompare(); }); await p.waitForFunction(() => rp.cmp && !rp.cmp.running, null, { timeout: 60000 }).catch(() => {});
  ok('Compare gives a trust answer for every strategy it tested', await p.evaluate(() => { const c = [...document.querySelectorAll('.rp-cmp-cell')]; return c.length >= 4 && c.every((x) => /No edge|Probably not|Not proven|Good signs|judge|tell/.test(x.querySelector('.rp-cmp-tr')?.textContent || '')) && /good signs|None of the/.test(document.getElementById('rp-cmp-answer')?.textContent || ''); }));
  ok('Compare lists every result once, best first, with holding in its place', await p.evaluate(() => { const li = [...document.querySelectorAll('.rp-cmp-list > li')], v = li.map((x) => parseFloat(x.querySelector('strong').textContent.replace(/[−–]/, '-').replace(/,/g, ''))), names = li.map((x) => x.querySelector('b').textContent), e = document.querySelector('.rp-cmp');
    return li.length >= 6 && v.every((x, i) => isFinite(x) && (!i || x <= v[i - 1])) && new Set(names).size === names.length && names.some((x) => /^Just holding/.test(x)) && li.every((x) => x.classList.contains('ref') || /drop .* trades? · costs/.test(x.textContent)) && e.scrollWidth <= e.clientWidth + 1; }));
  const cs = await p.evaluate(async () => { const was = [navigator.share, navigator.canShare], put = (k, v) => Object.defineProperty(navigator, k, { configurable: true, writable: true, value: v }); let got = null, said = [], P = CanvasRenderingContext2D.prototype, real = P.fillText; P.fillText = function (s, ...r) { said.push(String(s)); return real.call(this, s, ...r); };
    put('canShare', () => true); put('share', async (d) => { got = d; }); const btn = document.querySelector('[data-rpa="cmp-share"]'), h = btn?.getBoundingClientRect().height; try { await rpCmpShare(); } finally { P.fillText = real; put('share', was[0]); put('canShare', was[1]); }
    const rows = rpCmpRows(rp.cmp), t = got?.text || '', u = t.split('\n').pop(); return { h, n: rows.length, all: rows.every((r) => said.includes(r.name) && said.includes(rpPct(r.ret))), hold: said.includes(rpPct(rows[0].bh)) && t.includes(rpPct(rows[0].bh)), len: [...t].length - u.length + 23, u, t }; });
  ok('Compare shares a picture with every strategy on it and a post that fits', cs.h >= 40 && cs.n >= 4 && cs.all && cs.hold && cs.len <= 280 && /&all=1$/.test(cs.u) && /beat just holding/.test(cs.t), JSON.stringify(cs));
  await p.evaluate(() => document.querySelector('[data-rpa="cmp-close"]')?.click());
  // a first-time visitor on a phone: told why they can't go on, then one tap to a test with Play on the first screen
  { const c2 = await p.context().browser().newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true }), v = await c2.newPage(); await v.goto(p.url().split('#')[0]);
    await v.tap('#welcome-next'); const told = await v.isVisible('#welcome-need'); await v.check('#welcome-ok'); await v.tap('#welcome-next');
    // after the notice: one choice, not four pages; each choice lands where it says, and the guide is still there
    { const start = await v.evaluate(() => { const r = [...document.querySelectorAll('#welcome-modal button')].map((x) => x.getBoundingClientRect()); return r.length === 5 && r.every((x) => x.height >= 40 && x.top >= 0 && x.bottom <= innerHeight); }), again = async (k) => { const c4 = await p.context().browser().newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true }), w = await c4.newPage(); await w.goto(p.url().split('#')[0]); await w.check('#welcome-ok'); await w.tap('#welcome-next'); await w.tap(`[data-w="${k}"]`); await w.waitForTimeout(2200); const r = await w.evaluate(() => ({ shut: document.getElementById('welcome-modal').classList.contains('hidden'), tab: document.body.dataset.mtab, focus: document.activeElement?.id, whale: Math.round(document.getElementById('whale-card').getBoundingClientRect().top), h: document.querySelector('#welcome-modal h2')?.textContent })); await c4.close(); return r; };
      const [ch, wh, gu] = await Promise.all(['check', 'whales', 'guide'].map(again)); ok('First visit: one choice after the notice, and each one lands where it says', start && ch.shut && ch.tab === 'markets' && ch.focus === 'custom-token-input' && wh.shut && wh.tab === 'markets' && wh.whale > -50 && wh.whale < 400 && !gu.shut && /Test it first/.test(gu.h), JSON.stringify([start, ch, wh, gu])); }
    await v.tap('[data-w="try"]');
    await v.waitForFunction(() => rp.sim && !rp.loading, null, { timeout: 60000 }).catch(() => {});
    const seen = (q) => v.evaluate((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return !!r && r.height >= 40 && r.top >= 0 && r.bottom <= innerHeight; }, q);
    ok('First visit on a phone: a clear way in, and Play on the first screen', told && await seen('#rp-play') && await seen('#rp-end'));
    await v.tap('[data-rpa="settings"]'); const open = await v.isVisible('#rp-tokq'); await v.tap('.rp-setupbox > summary'); ok('Change test opens and closes the settings', open && !(await v.isVisible('#rp-tokq')));
    // a first-ever visitor who tapped a shared link: the notice still has to be accepted, then the thing they tapped opens with no guide in between
    { const c3 = await b.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true }), w = await c3.newPage(); await w.goto(p.url().split('#')[0] + '#whales-flow'); await w.waitForSelector('#welcome-ok', { state: 'visible', timeout: 20000 });
      await w.tap('#welcome-next'); const held = await w.isVisible('#welcome-need') && await w.evaluate(() => document.body.dataset.mtab !== 'markets'); await w.check('#welcome-ok'); await w.tap('#welcome-next');
      const r = await w.waitForFunction(() => document.body.dataset.mtab === 'markets' && whaleRep.tab === 'flow' && document.getElementById('whale-card').getBoundingClientRect().top < innerHeight * 0.4, null, { timeout: 10000 }).then(() => true, () => false);
      ok('New visitor from a shared link: accept the notice, then straight to it', held && r && !(await w.isVisible('#welcome-modal')), `${held}/${r}`); await c3.close(); }
    // the same visitor comes back through shared links: each has to open by itself, on a fresh page
    const back = async (hash, q) => { const w = await c2.newPage(); await w.goto(p.url().split('#')[0] + hash); const r = await w.waitForSelector(q, { state: 'visible', timeout: 20000 }).then(() => true, () => false); await w.close(); return r; };
    const got = await Promise.all([back('#bt=t=HEX&q=pls&tf=1D&d=365&s=ema&b=10000000', '#rp-modal .rp-card'), back('#league', '#league-modal'), back('#how', '#how-modal')]);
    { const w = await c2.newPage(); await w.goto(p.url().split('#')[0] + '#bt=t=HEX&q=pls&tf=1D&d=365&s=ema&b=10000000'); await w.waitForFunction(() => rp.sim && !rp.loading, null, { timeout: 30000 }).catch(() => {}); const told = await w.evaluate(() => { const has = () => /shared test/.test(document.querySelector('.rp-hello').textContent), a = has(); rp.cfg.days = 730; rpRender(); return a && !has(); });
      ok('A shared test says so, until its settings are changed', told); await w.close(); }
    ok('Shared links open for a returning visitor (backtest, League, How it works)', got.every(Boolean), got.join('/'));
    // a link to every strategy on a token goes straight to that table, and on to your own token
    { const w = await c2.newPage(); await w.goto(p.url().split('#')[0] + '#bt=t=PLSX&q=pls&tf=1D&d=365&s=ema&b=10000000&all=1'); const done = (sym) => w.waitForFunction((k) => rp.cmp && !rp.cmp.running && btSymOf(rp.cmp.cfg.t) === k, sym, { timeout: 40000 }).then(() => true, () => false);
      const a = await done('PLSX'), b = a && await w.evaluate(() => /every strategy on PLSX/.test(document.querySelector('.rp-hello').textContent)), k = await w.locator('[data-rpa="cmp-mine"]').first().getAttribute('data-sym'); await w.locator('[data-rpa="cmp-mine"]').first().tap();
      ok('A link to every strategy opens that table, then yours in one tap', a && b && await done(k), `${a}/${b}/${k}`); await w.close(); }
    // "Find mine": any token, by its address, ends on the same table with the same pretend money
    { const w = await c2.newPage(); await w.goto(p.url().split('#')[0] + '#bt=t=PLSX&q=pls&tf=1D&d=365&s=ema&b=10000000&all=1'); await w.waitForFunction(() => rp.cmp && !rp.cmp.running, null, { timeout: 40000 }).catch(() => {}); await w.locator('#rp-compare [data-rpa="mine-find"]').tap(); await w.fill('#rp-tokq', '0x6b175474e89094c44da98b954eedeac495271d0f');
      const r = await w.waitForFunction(() => rp.cfg.t.startsWith('0x6b17') && rp.cmp && !rp.cmp.running && document.querySelector('[data-rpa="cmp-share"]'), null, { timeout: 60000 }).then(() => true, () => false); ok('Find mine: any token ends on the same table, with the same money', r && await w.evaluate(() => rp.cfg.size.pls === 1e7 && !document.querySelector('.rp-setupbox').open), String(r)); await w.close(); }
    // after someone else's result: the same test on your own token, straight to its result; the row goes once it is your test
    { const w = await c2.newPage(); await w.goto(p.url().split('#')[0] + '#bt=t=PLSX&q=pls&tf=1D&d=365&s=ema&b=10000000'); await w.waitForFunction(() => rp.sim && !rp.loading, null, { timeout: 30000 }).catch(() => {}); await w.tap('#rp-end'); await w.locator('[data-rpa="mine-find"]').tap(); const find = await w.evaluate(() => document.activeElement?.id === 'rp-tokq');
      await w.locator('[data-rpa="mine"]').first().tap(); const done = await w.waitForFunction(() => rp.sym !== 'PLSX' && rp.sim?.done && !!document.querySelector('.rp-end') && !document.getElementById('rp-mine'), null, { timeout: 30000 }).then(() => true, () => false);
      ok('After a shared result: the same test on your own token in one tap', find && done, `${find}/${done}`); await w.close(); }
    // the words that go with a shared backtest: the real result, just holding, the trust answer and the link, short enough for X
    { await v.tap('#rp-end'); await v.waitForSelector('[data-rpa="others"]', { timeout: 20000 }); await v.waitForTimeout(1500);
      const once = await v.evaluate(() => { const see = (q) => !!document.querySelector(q)?.offsetHeight, f = document.querySelector('.rp-facts')?.textContent || ''; return { tiles: see('.rp2-kpis'), dead: see('#rp-end') || see('.rp-manual'), facts: ['Worst drop', 'Trades', 'In the market'].every((x) => f.includes(x)), again: (() => { const b = document.getElementById('rp-play'); return b.scrollWidth <= b.clientWidth + 1; })() }; });
      ok('The result shows each figure once, with no dead buttons left', !once.tiles && !once.dead && once.facts && once.again, JSON.stringify(once));
      const sb = await v.evaluate(() => { const y = (q) => document.querySelector(q).getBoundingClientRect(); return { below: Math.round(y('[data-rpa="share"]').top - y('.rp-end').top), h: Math.round(y('[data-rpa="share"]').height), before: y('[data-rpa="share"]').top < y('#rp-months').top }; });
      ok('The share button is on the first screen of the result', sb.below > 0 && sb.below < 560 && sb.h >= 40 && sb.before, JSON.stringify(sb));
      const s = await v.evaluate(async () => { const got = []; Object.defineProperty(navigator, 'canShare', { configurable: true, writable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: async (d) => { got.push(d); } }); await rpExportCard('share'); const st = rpStats(rp.sim), t = got[0]?.text || '', u = t.split('\n').pop(); return { t, len: [...t].length - u.length + 23, ret: t.includes(rpPct(st.ret)), hold: t.includes(`Just holding: ${rpPct(st.bh)}`), link: /^https:\/\/garage369\.win\/#bt=/.test(u), kb: Math.round((got[0]?.files?.[0]?.size || 0) / 1024) }; });
      ok('Sharing a backtest writes an honest post that fits', s.len <= 280 && s.ret && s.hold && s.link && s.kb > 20 && /\(trust: (?!not checked)/.test(s.t) && /not advice/.test(s.t), JSON.stringify(s)); }
    // a finished test can be tried on the other tokens, and a row opens the same result
    await v.locator('[data-rpa="others"]').tap();
    await v.waitForFunction(() => rp.sim.others && !rp.sim.others.running, null, { timeout: 60000 }).catch(() => {});
    const row = await v.evaluate(() => rp.sim.others.rows.find((r) => !r.err)); await v.locator('[data-rpa="oth-open"]').first().tap(); await v.waitForTimeout(500);
    await v.waitForFunction(() => rp.sim && !rp.loading, null, { timeout: 30000 }).catch(() => {});
    ok('The same strategy on other tokens, and a row opens the same result', !!row && await v.evaluate((r) => { rpRunAll(rp.sim); return btSymOf(rp.cfg.t) === r.k && Math.abs(rpStats(rp.sim).ret - r.ret) < 1e-6; }, row));
    await v.locator('.fd-open').tap(); await v.locator('[data-rpa="fd-go"]').tap(); await v.waitForFunction(() => rp.find && rp.find.step !== 'run', null, { timeout: 60000 }).catch(() => {});
    ok('Find a strategy: tries them all, keeps the hidden part for one, and gives an answer', await v.evaluate(() => { const F = rp.find; return F.step === 'done' && F.tries.length === FD_PLAN.length && !!F.exam === !!F.best && document.querySelector('.fd-ans h4').textContent.includes(fdSay(F).title) && document.querySelector('.rp-card').scrollWidth <= innerWidth; }), await v.evaluate(() => rp.find.err || fdSay(rp.find).title));
    await v.locator('[data-rpa="fd-close"]').tap();
    // practice rounds: a random stretch each time, only the first try counts, and its link opens the same round
    const was = await v.evaluate(() => rp.cfg.t); await v.locator('.rp2-headbtns [data-v="manual"]').tap(); const up = () => v.waitForFunction(() => rp.sim && !rp.loading && rp.cfg.end !== 'random', null, { timeout: 30000 }).catch(() => {}); await v.waitForTimeout(300); await up();
    const go = async () => { await v.tap('#rp-play'); await v.waitForFunction(() => rp.sim.i > rp.sim.start + 1, null, { timeout: 10000 }); await v.locator('[data-rpa="buy"]').tap(); await v.waitForFunction(() => rpStats(rp.sim).open, null, { timeout: 10000 }); await v.tap('#rp-end'); await v.waitForSelector('#rp-rounds'); return v.evaluate(() => rpRoundsLoad().length); };
    const n1 = await go(), n2 = await go(), txt = await v.evaluate(() => rpCfgText(rp.cfg)), id = await v.evaluate(() => rpRoundKey(rp.sim));
    const w = await c2.newPage(); await w.goto(p.url().split('#')[0] + '#bt=' + txt); await w.waitForFunction(() => rp.sim && !rp.loading, null, { timeout: 30000 }).catch(() => {});
    ok('Practise stays on the token you were looking at', was === await v.evaluate(() => rp.cfg.t));
    ok('Practice picture invites a friend, shows the site and gives no price chart away', await v.evaluate(async () => {
      const said = [], P = CanvasRenderingContext2D.prototype, real = P.fillText; P.fillText = function (x, ...a) { said.push(String(x)); return real.call(this, x, ...a); };
      let sent = null; navigator.canShare = () => true; navigator.share = async (d) => { sent = d; };
      try { await rpExportCard('share'); } finally { P.fillText = real; }
      return said.some((x) => /^Can you beat this on /.test(x)) && said.includes('Practise free at garage369.win') && !said.includes('This test') && sent.files.length === 1 && sent.text.includes('e=' + rp.cfg.end);
    }));
    ok('Practice round: first try counts once, and its link opens the same round', n1 === 1 && n2 === 1 && await w.evaluate(() => rp.sim && rpRoundKey(rp.sim)) === id, `${n1}/${n2}`); await w.close();
    await c2.close(); }
  ok('Backtest Play button is big enough to tap', await p.$eval('#rp-play', (e) => e.offsetHeight >= 44));
  await p.keyboard.press('Escape');
  await menuOpens('Log', '#wallet-home'); await p.evaluate(() => setMobileTab('trade'));
  await p.click('#menu-btn'); await p.waitForTimeout(300); await p.click('.psm-item:has-text("Alerts")'); await p.waitForTimeout(500);
  const alw = await p.evaluate(() => { const el = document.getElementById('pa-sheet'); return el && !el.classList.contains('hidden') ? el.querySelectorAll('.al-step').length : 0; });
  ok('Menu → Alerts opens the Alerts window', alw === 3, `${alw} steps`);
  // what you'd get comes before where to send it; the choice is sent once, when a phone or Telegram is linked, and kept if that fails (no real server here)
  const wish = await p.evaluate(async () => { const q = (s) => document.querySelector('#pa-sheet ' + s), first = q('.al-step').textContent, box = q('[data-srv-wish="daily"]'), was = box.checked; box.click(); await new Promise((r) => setTimeout(r, 50));
    const real = srvRpc, st = srv.status, calls = []; let fail = true; srvRpc = async (fn, b) => { calls.push([fn, b]); if (fail) throw Error('offline'); return fn === 'alerts_prefs' ? b.p_prefs : null; };
    try { srv.status = { known: true, push: true, shield: true, prefs: {} }; await srvWishApply().catch(() => {}); const kept = srvWish().saved; fail = false; await srvWishApply(); const n = calls.length; await srvWishApply(); return { first: /What should we tell you/.test(first), was, kept, n, again: calls.length, daily: calls[1]?.[1].p_prefs.whale.daily, morning: calls[1]?.[1].p_prefs.morning, gone: !srvWish().saved }; } finally { srvRpc = real; srv.status = st; paRender(); } });
  ok('Alerts: choose what first; the choice is sent once linked, and survives a failure', wish.first && !wish.was && wish.kept && wish.n === 2 && wish.again === 2 && wish.daily === true && wish.morning === false && wish.gone, JSON.stringify(wish));
  await p.fill('#pa-usd','0.000015');
  await p.evaluate(() => paRender());
  ok('Alert price and keyboard focus survive a refresh', await p.inputValue('#pa-usd') === '0.000015' &&
    await p.evaluate(() => document.activeElement.id === 'pa-usd'));
  await p.evaluate(() => document.querySelector('[data-pa-tok]:not(.on)').click());
  ok('Switching tokens clears the old alert price', !(await p.inputValue('#pa-usd')));
  await p.evaluate(() => closePriceAlerts());
  await p.evaluate(() => { showSafetyAlarm('First <b>token</b>'); showSafetyAlarm('Second token'); });
  ok('Simultaneous safety messages display as plain text', await p.locator('#safety-alarm .warnings div').count() === 2 &&
    await p.locator('#safety-alarm .warnings b').count() === 0);
  await p.locator('#safety-alarm button').press('Enter');
  ok('Safety warnings dismiss by keyboard', !await p.isVisible('#safety-alarm'));
  ok('No page errors (phone)', errs.length === 0, errs.join(' | ')); await c.close();
  // ---------- desktop: data features ----------
  c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.addInitScript((a) => { localStorage.setItem('pulsesignal_welcome', '9'); localStorage.setItem('pulsesignal_pro_wallet', a); }, ADDR);
  p = await c.newPage(); errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  await p.waitForFunction(() => getLivePriceUsd(PLSX_ADDR) > 0, null, { timeout: 60000 }).then(() => ok('Live prices load', true)).catch(() => ok('Live prices load', false));
  ok('Desktop header on one line', (await p.$eval('header', h => h.getBoundingClientRect().height)) < 110);
  await p.waitForFunction(() => /ago/.test(document.getElementById('price-trust')?.textContent || ''), null, { timeout: 20000 }).catch(() => {}); ok('Price freshness line', /ago/.test(await p.textContent('#price-trust')), (await p.textContent('#price-trust')).trim());
  await p.waitForFunction(() => { const t = state.selectedAddress.toLowerCase(); return contractChecks[t]?.items?.length && sellChecks[t]?.rows; }, null, { timeout: 90000 }).catch(() => {});
  // PUL-23: the simulated sale is a live blockchain call; give a slow network one more minute before calling it a failure
  if (!(await p.evaluate(() => { const t = state.selectedAddress.toLowerCase(); return (contractChecks[t]?.items || []).some(i => /simulated sale/.test(i.text)) && !!sellChecks[t]?.rows; })))
    await p.waitForFunction(() => { const t = state.selectedAddress.toLowerCase(); return (contractChecks[t]?.items || []).some(i => /simulated sale/.test(i.text)) && sellChecks[t]?.rows; }, null, { timeout: 60000 }).catch(() => {});
  const cc = await p.evaluate(() => { const t = state.selectedAddress.toLowerCase(); return { v: contractChecks[t]?.verdict?.text, sim: (contractChecks[t]?.items || []).some(i => /simulated sale/.test(i.text)), sell: sellChecks[t]?.rows?.map(r => (r.loss * 100).toFixed(1) + '%').join('/') }; });
  ok('Token check runs', !!cc.v, cc.v); ok('Simulated sale test', cc.sim); ok('Selling check', !!cc.sell, cc.sell);
  await p.waitForFunction(() => hexStakes.at > 0 && !hexStakes.loading && (!hexStakes.stakes.length || /T-shares/.test(document.getElementById('hex-stakes-card')?.textContent || '')), null, { timeout: 60000 }).catch(() => {});   // loaded AND drawn (the card draws just after)
  ok('HEX stakes card', await p.evaluate(() => hexStakes.stakes.length > 0 && /T-shares/.test(document.getElementById('hex-stakes-card').textContent)   /* textContent: panels off-screen aren't drawn (content-visibility), so their innerText is empty */), await p.evaluate(() => `${hexStakes.stakes.length} stake(s)`));
  await p.evaluate(() => { document.querySelector('[data-apv="go"]').click(); document.querySelector('[data-lpv="go"]').click(); });
  await p.waitForFunction(() => !apv.loading && !lpv.loading, null, { timeout: 90000 }).catch(() => {});
  ok('Approvals and liquidity cards finish with a plain answer', await p.evaluate(() => !apv.loading && !lpv.loading && /approval|can move/i.test(document.getElementById('approvals-card').textContent) && /pool|liquidity in this wallet/i.test(document.getElementById('liquidity-card').textContent)), await p.evaluate(() => `${apv.rows.length} approvals, ${lpv.rows.length} pools${apv.error || lpv.error ? ' (source down: said so)' : ''}`));
  ok('Wallet watch card', /Wallet watch/i.test(await p.textContent('#wallet-watch-card')));
  const flow = await p.evaluate(async () => { const f0 = state.swapFilter; document.querySelector('[data-swap-filter=WHALE]').click(); for (let i = 0; i < 60 && !(bigTape.state === 'ok' && bigTape.low === state.selectedAddress.toLowerCase()); i++) await sleep(250);
    const big = [...document.querySelectorAll('#orderflow-swaps-tbody tr')], usd = (bigTape.list || []).map((r) => r.volumeUsd), out = { rows: big.length, links: big[0]?.querySelectorAll('a.tape-link').length, sorted: usd.every((v, i) => !i || v <= usd[i - 1]), cols: document.querySelectorAll('#bottom-orderflow-section th').length };
    document.querySelector('[data-swap-filter=ALL]').click(); out.back = state.swapFilter === f0; out.live = document.querySelectorAll('#orderflow-swaps-tbody a.tape-link').length; const f = state.orderflowByAddr[state.selectedAddress.toLowerCase()];
    for (let i = 0; i < 40 && !state.recentSwaps.others; i++) await sleep(250); out.others = !!state.recentSwaps.others; out.dexes = f.byDex.map((d) => d.name).join(); return out; });
  ok('Live buys & sells: every exchange, biggest trades of 24h, wallets and transactions to tap', flow.rows > 3 && flow.links === 2 && flow.sorted && flow.cols === 5 && flow.back && flow.live > 3 && flow.others && /PulseX/.test(flow.dexes) && /9mm/.test(flow.dexes), JSON.stringify(flow));
  const look = await p.evaluate(() => { const T = (x) => ({ address: '0x' + '9'.repeat(40), symbol: 'X', name: 'X', liq: 3000, born: 0, ...x }), h = (x) => searchFlagsHtml(T(x)).replace(/<[^>]+>/g, '|');
    return [/Not the real HEX/.test(h({ symbol: 'HEX' })), /Looks like HEX, but it isn/.test(h({ symbol: 'H\u0395X' })), /Shares its name with a much bigger token/.test(h({ symbol: 'Atropa', twin: { address: '0x' + '8'.repeat(40) } })), !/copy/.test(h({ symbol: 'USDC' })) && /Not the USDC most/.test(h({ symbol: 'USDC' })), /Very little money/.test(h({})) && !/Shares|Looks like|Not the/.test(h({}))]; });
  ok('Token search warns about look-alike names', look.every(Boolean), JSON.stringify(look));
  await p.fill('#custom-token-input', 'HEX'); await p.waitForSelector('#token-search-results [data-pick]', { timeout: 15000 }).catch(() => {});
  await p.waitForFunction(() => /The real one/.test(document.getElementById('token-search-results').innerText), null, { timeout: 20000 }).catch(() => {});
  const sr = await p.textContent('#token-search-results'); ok('Search flags real + fake', /The real one/.test(sr) && /Not the real/.test(sr)); await p.fill('#custom-token-input', ''); await p.keyboard.press('Escape');
  ok('PulseX + Piteas swap links', /outputCurrency=0x/.test(await p.getAttribute('#pulsex-swap-link', 'href')) && /outputCurrency=0x/.test(await p.getAttribute('#piteas-swap-link', 'href')));
  await p.click('[data-share-card]'); await p.waitForTimeout(800); ok('Share preview opens with picture', await p.evaluate(() => (document.querySelector('.sp-img')?.src || '').startsWith('data:image/png')));
  await p.keyboard.press('Escape');
  await p.click('#league-btn'); await p.waitForFunction(() => league.loaded, null, { timeout: 20000 }).catch(() => {});
  await p.click('[data-lg-tab="board"]'); await p.waitForTimeout(2000);
  const board = await p.evaluate(() => [...document.querySelectorAll('.lg-blist')].map((x) => x.innerText).join('\n'));
  const lgj = await p.evaluate(async () => { const was = league.tab; league.tab = 'trade'; renderLeague(); const m = document.getElementById('league-modal'), r = { join: !!m.querySelector('[data-lg-join]'), note: !!m.querySelector('.lg-note'), want: !!lgMonthNote(), today: [...m.querySelectorAll('.lg-chart-x span')].filter((x) => /today/.test(x.textContent)).length }; league.tab = was; renderLeague(); return r; });
  ok('League: newcomers are told when everyone starts level again', lgj.join && lgj.note === lgj.want && lgj.today <= 1, JSON.stringify(lgj));
  // challenge a friend: open the link, join, the duel starts, and the link goes back (joining is mocked: nothing reaches the real League)
  const vs = await p.evaluate(async () => { const keep = [lgApi, lgAuth, lgRefresh, lgSaveSession, league.me, league.session, league.tab, localStorage.getItem(LG_DUEL_KEY)], A = '1'.repeat(8) + '-1111-4111-8111-' + '1'.repeat(12), B = '2'.repeat(8) + '-2222-4222-8222-' + '2'.repeat(12), sent = [], had = navigator.share, m = () => document.getElementById('league-modal'), out = {};
    Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: async (d) => { sent.push(d.text); } });
    lgApi = async () => []; lgAuth = async () => ({}); lgSaveSession = () => { league.session = {}; }; lgRefresh = async () => { if (league.session) league.me = { id: B, name: 'NewFriend' }; renderLeague(); };
    try { league.me = null; league.session = null; location.hash = `#vs-${A}-Boss_Fox`; vsFromHash(); out.ask = /Boss_Fox challenged you/.test(m().innerText) && m().querySelector('[data-lg-join]').textContent === 'Accept and join'; await lgJoin('NewFriend'); out.on = /Duel on!/.test(m().innerText) && /Tell Boss_Fox you accepted/.test(m().innerText) && league.tab === 'board';
      m().querySelector('.lg-duels .wm-pri').click(); await new Promise((r) => setTimeout(r, 100)); const back = duelParse((sent[0] || '').match(/#duel-\S+/)?.[0]); out.back = !!back && back.a === A && back.b === B && !/Tell Boss_Fox/.test(m().innerText);
      league.tab = 'trade'; league.msg = null; league.trades = []; renderLeague(); out.buyFirst = m().querySelector('[data-lg-buy]').getBoundingClientRect().top < m().querySelector('.lg-chart').getBoundingClientRect().top; const c = m().querySelector('.lg-vs-btn'); out.tap = c.offsetHeight >= 40; c.click(); await new Promise((r) => setTimeout(r, 50)); out.link = sent[1]?.endsWith(`/#vs-${B}-NewFriend`) && sent[1].length <= 280; out.fit = [...m().querySelectorAll('.lg-stats b')].every((b) => b.scrollWidth <= b.parentElement.clientWidth - 8);
    } catch (e) { out.err = e.message; } finally { [lgApi, lgAuth, lgRefresh, lgSaveSession, league.me, league.session, league.tab] = keep.slice(0, 7); vsSet(null); if (keep[7] === null) localStorage.removeItem(LG_DUEL_KEY); else localStorage.setItem(LG_DUEL_KEY, keep[7]); Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: had }); league.msg = null; renderLeague(); } return out; });
  ok('League: a friend can be challenged, joins, and the duel link goes back', Object.keys(vs).length === 7 && Object.values(vs).every((x) => x === true), JSON.stringify(vs));
  // a finished duel from last month: still there, the result makes a picture and words, and a rematch replaces the button (nothing is sent)
  const dr = await p.evaluate(async () => { const keep = [league.me, league.tab, league.card, league.duelRows, localStorage.getItem(LG_DUEL_KEY)], had = navigator.share, can = navigator.canShare, sent = [], out = {}, m = () => document.getElementById('league-modal'), A = '1'.repeat(8) + '-1111-4111-8111-' + '1'.repeat(12), B = '2'.repeat(8) + '-2222-4222-8222-' + '2'.repeat(12);
    const wait = async (f) => { for (let i = 0; i < 60 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); };
    try { Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: async (d) => { sent.push(d); } }); Object.defineProperty(navigator, 'canShare', { configurable: true, writable: true, value: () => true });
      const season = lgPrevSeason(), end = duelSeasonEnd(season), start = end - 5 * 86400, d = { a: A, b: B, an: 'Boss_Fox', bn: 'NewFriend', start, season }, at = new Date((end + 7200) * 1000).toISOString();
      const past = Date.now() / 1000 - duelEnd(d) > LG_DUEL_KEEP; if (past) { d.start = Math.floor(Date.now() / 1000) - 8 * 86400; d.season = 'test-old'; }   // late in a month, last month's duels have gone: use one that ended yesterday
      const realEnd = duelSeasonEnd; if (past) duelSeasonEnd = (s) => (s === 'test-old' ? Infinity : realEnd(s));
      try { league.me = { id: B, name: 'NewFriend' }; league.duelRows = { [d.season]: [{ player: A, name: 'Boss_Fox', curve: [[duelMark(d.start), 10000], [duelMark(d.start) + 86400, 10300]], updated_at: past ? new Date().toISOString() : at }, { player: B, name: 'NewFriend', curve: [[duelMark(d.start), 10000], [duelMark(d.start) + 86400, 10500]], updated_at: past ? new Date().toISOString() : at }] };
        localStorage.setItem(LG_DUEL_KEY, JSON.stringify([d])); league.tab = 'board'; renderLeague(); out.won = /You won/.test(m().innerText) && /\+5\.00%/.test(m().innerText); out.tap = [...m().querySelectorAll('.lg-duel button')].every((b) => b.offsetHeight >= 40);
        m().querySelector('[data-lg-duel-share]').click(); await wait(() => m().querySelector('.sp-frame img')?.naturalWidth); const i = m().querySelector('.sp-frame img'); out.pic = i?.naturalWidth === 1080 && i.naturalHeight === 1350;
        m().querySelector('[data-lg-card="share"]').click(); await wait(() => sent.length); out.words = /I beat Boss_Fox/.test(sent[0]?.text) && sent[0].text.endsWith(`#vs-${B}-NewFriend`) && sent[0].files?.[0]?.name === 'garage369-duel.png';
        league.tab = 'board'; renderLeague(); m().querySelector('[data-lg-rematch]').click(); await wait(() => duelsLoad().length === 2 && !m().querySelector('[data-lg-rematch]')); out.again = duelsLoad().length === 2 && !m().querySelector('[data-lg-rematch]'); } finally { duelSeasonEnd = realEnd; }
    } catch (e) { out.err = e.message; } finally { [league.me, league.tab, league.card, league.duelRows] = keep; if (keep[4] === null) localStorage.removeItem(LG_DUEL_KEY); else localStorage.setItem(LG_DUEL_KEY, keep[4]); Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: had }); Object.defineProperty(navigator, 'canShare', { configurable: true, writable: true, value: can }); league.msg = null; renderLeague(); } return out; });
  ok('League: a finished duel keeps its result, makes a picture, and offers a rematch', Object.keys(dr).length === 5 && Object.values(dr).every((x) => x === true), JSON.stringify(dr));
  // the month recap: a picture and words from your own row, nobody else named; what you typed survives a redraw
  const rc = await p.evaluate(async () => { const keep = [league.me, league.tab, league.card, league.board, league.trades, league.view, league.amt, league.msg, league.loaded, league.boardAt], m = () => document.getElementById('league-modal'), out = {}, s = lgSeason(), t0 = Date.UTC(...s.split('-').map((v, i) => v - i), 1), at = (h) => new Date(t0 + h * 36e5).toISOString();
    try { openLeague(); lgRefreshId++; league.loaded = true; league.view = ''; league.boardAt = Date.now(); league.me = { id: 'me', name: 'NightOwl7' };
      const row = (player, name, r, x) => ({ player, name, equity: 10000 + r * 100, return_pct: r, max_dd_pct: 2, trades: 2, score: r - 1, ranked: true, rank: 1, badges: [], curve: [[t0 / 1000, 10000], [t0 / 1000 + 21600, 10000 + r * 100]], updated_at: new Date().toISOString(), ...x });
      league.board = [row('b', 'Yardstick: hold all 6', 3, { is_bot: true, ranked: false, rank: null }), row('x', 'Other_Player', 9), row('me', 'NightOwl7', 5, { rank: 2 })];
      league.trades = [{ id: 2, token: HEX_ADDR, side: 'sell', amount: 1, qty: 1, price: 2, cash_delta: 1900, ts: at(2), checked_price: 2, source: 'app' }, { id: 1, token: HEX_ADDR, side: 'buy', amount: 1000, qty: 1, price: 1, cash_delta: -1000, ts: at(1), checked_price: 1, source: 'app' }];
      league.tab = 'trade'; renderLeague(); const i = document.getElementById('lg-amt'); i.value = '25'; i.dispatchEvent(new Event('input', { bubbles: true })); renderLeague(); out.typed = document.getElementById('lg-amt').value === '25';
      league.msg = { text: 'Bought', box: true }; renderLeague(); out.near = !!m().querySelector('.lg-box .lg-msg') && m().querySelectorAll('.lg-msg').length === 1;
      league.tab = 'board'; renderLeague(); m().querySelector('[data-lg-mycard]').click(); for (let k = 0; k < 60 && !m().querySelector('.sp-frame img'); k++) await new Promise((r) => setTimeout(r, 100));
      const img = m().querySelector('.sp-frame img'); await img.decode(); out.picture = img.naturalWidth === 1080 && img.naturalHeight === 1350; const w = m().querySelector('.lg-words').innerText;
      out.words = /\+5\.00%, #2 of 2/.test(w) && /Just holding: \+3\.00%/.test(w) && /Best sale: HEX/.test(w) && /Pretend money/.test(w) && !/Other_Player/.test(w); out.fits = m().querySelector('.lg-card').scrollWidth <= m().querySelector('.lg-card').clientWidth;
    } catch (e) { out.err = e.message; } finally { [league.me, league.tab, league.card, league.board, league.trades, league.view, league.amt, league.msg, league.loaded, league.boardAt] = keep; renderLeague(); } return out; });
  ok('League: the month recap picture has your own numbers, and typed amounts stay', Object.keys(rc).length === 5 && Object.values(rc).every((x) => x === true), JSON.stringify(rc));
  // your duel on the main screen: shown above the bottom bar, opens the League, and nothing for people without one
  const bar = await p.evaluate(async () => { const keep = [league.session, league.duelRows, league.tab, localStorage.getItem(LG_DUEL_KEY), localStorage.getItem(LG_BAR_KEY)], hidden = document.getElementById('league-modal').classList.contains('hidden'), out = {}, A = '1'.repeat(8) + '-1111-4111-8111-' + '1'.repeat(12), B = '2'.repeat(8) + '-2222-4222-8222-' + '2'.repeat(12), el = () => document.getElementById('duel-bar'), open = openLeague;
    try { closeLeague(); out.none = !el(); const s = lgSeason(), start = Math.floor(Date.now() / 1000) - 60, row = (id, name) => ({ player: id, name, curve: [[duelMark(start) - 9, 10000]], updated_at: new Date().toISOString() });
      league.board = []; league.session = { uid: B }; league.duelRows = { [s]: [row(A, '<Boss_Fox>'), row(B, 'NewFriend')] }; localStorage.removeItem(LG_BAR_KEY); localStorage.setItem(LG_DUEL_KEY, JSON.stringify([{ a: A, b: B, an: 'Boss_Fox', bn: 'NewFriend', start, season: s }])); duelBar();
      out.says = /Level with <Boss_Fox>/.test(el().innerText); const r = el().getBoundingClientRect(), n = document.getElementById('mtabs').getBoundingClientRect(); out.fits = r.left >= 0 && r.right <= innerWidth && r.bottom <= (n.height ? n.top : innerHeight) && [...el().querySelectorAll('button')].every((b) => b.offsetHeight >= 40);
      let went = 0; openLeague = () => { went++; }; el().querySelector('[data-bar="go"]').click(); out.opens = went === 1 && league.tab === 'board' && !!el(); el().querySelector('[data-bar="x"]').click(); out.hides = !el();
    } catch (e) { out.err = e.message; } finally { openLeague = open; [league.session, league.duelRows, league.tab] = keep; [[LG_DUEL_KEY, keep[3]], [LG_BAR_KEY, keep[4]]].forEach(([k, v]) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v))); duelBar(); if (!hidden) { openLeague(); await lgRefresh(); } } return out; });
  ok('League: your duel shows on the main screen, and only if you have one', Object.keys(bar).length === 5 && Object.values(bar).every((x) => x === true), JSON.stringify(bar));
  // accepting is saved on the (mocked) server, and the challenger's app announces it by itself; removing it keeps it gone
  const acc = await p.evaluate(async () => { const K = [LG_DUEL_KEY, LG_BAR_KEY, LG_GONE_KEY, LG_SENT_KEY], ls = K.map((k) => localStorage.getItem(k)), keep = [lgApi, league.me, league.session, league.tab, league.duelRows, league.trades], out = {}, m = () => document.getElementById('league-modal'), A = '1'.repeat(8) + '-1111-4111-8111-' + '1'.repeat(12), B = '2'.repeat(8) + '-2222-4222-8222-' + '2'.repeat(12), db = [], calls = [];
    try { K.forEach((k) => localStorage.removeItem(k)); const start = Math.floor(Date.now() / 1000) - 5;
      lgApi = async (path, o) => { calls.push(path); if (path === 'rpc/accept_duel') { db.push({ a: o.body.p_from, b: B, an: 'Boss_Fox', bn: 'NewFriend', start }); return { a: o.body.p_from, b: B, start }; } if (path === 'rpc/my_duels') return db; return []; };
      league.session = { uid: B }; league.me = { id: B, name: 'NewFriend' }; league.trades = []; vsSet({ id: A, name: 'Boss_Fox' }); await vsAccept(); out.friend = /Duel on! Boss_Fox will see it/.test(m().innerText) && !/Tell Boss_Fox/.test(m().innerText) && duelsLoad().length === 1;
      localStorage.removeItem(LG_DUEL_KEY); league.session = { uid: A }; league.me = { id: A, name: 'Boss_Fox' }; calls.length = 0; duelBarAt = 0; await duelBarLoad(); out.quiet = calls.length === 0; vsSent(); await duelBarLoad(); out.told = /NewFriend accepted your duel!/.test(document.getElementById('duel-bar')?.innerText);
      league.tab = 'board'; renderLeague(); out.board = /Accepted!/.test(m().querySelector('.lg-duels').innerText); m().querySelector('[data-lg-duel-del]').click(); await duelSync(); out.gone = duelsLoad().length === 0;
      localStorage.setItem(LG_DUEL_KEY, JSON.stringify(Array.from({ length: 9 }, (_, i) => ({ a: A, b: B, an: 'Boss_Fox', bn: 'NewFriend', start: start - i, season: lgSeason() })))); renderLeague(); const few = m().querySelectorAll('.lg-duel').length; m().querySelector('[data-lg-duels-all]').click(); out.many = few === 4 && m().querySelectorAll('.lg-duel').length === 9;
    } catch (e) { out.err = e.message; } finally { [lgApi, league.me, league.session, league.tab, league.duelRows, league.trades] = keep; league.allDuels = false; league.msg = null; vsSet(null); K.forEach((k, i) => (ls[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, ls[i]))); duelBarAt = 0; renderLeague(); duelBar(); } return out; });
  ok('League: the challenger is told when a friend accepts', Object.keys(acc).length === 6 && Object.values(acc).every((x) => x === true), JSON.stringify(acc));
  // challenge a friend from the main screen: name first, then "send your challenge" (joining is mocked)
  const ch = await p.evaluate(async () => { const K = [LG_SENT_KEY, LG_DUEL_KEY], ls = K.map((k) => localStorage.getItem(k)), keep = [lgApi, lgAuth, lgRefresh, lgSaveSession, league.me, league.session, league.tab, league.trades], share = navigator.share, wopen = window.open, sent = [], out = {}, m = () => document.getElementById('league-modal'), B = '2'.repeat(8) + '-2222-4222-8222-' + '2'.repeat(12);
    try { closeLeague(); Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: async (d) => { sent.push(d.text); } }); window.open = (u) => { sent.push(u); };
      lgApi = async () => []; lgAuth = async () => ({}); lgSaveSession = () => { league.session = { uid: B }; }; lgRefresh = async () => { if (league.session) league.me = { id: B, name: 'NewFriend' }; renderLeague(); }; league.me = null; league.session = null; league.trades = []; vsSet(null);
      const b = document.getElementById('duel-open'); out.banner = !!b && b.dataset.m === 'trade' && getComputedStyle(b).order === getComputedStyle(document.getElementById('go-card')).order; b.click(); out.name = /Pick your name first/.test(m().innerText) && m().querySelector('[data-lg-join]').textContent === 'Join and challenge';
      await lgJoin('NewFriend'); const go = m().querySelector('.lg-vs [data-lg-vs="send"]'); out.send = /Send your challenge/i.test(m().innerText) && go.offsetHeight >= 40 && m().querySelectorAll('[data-lg-vs="send"]').length === 1;
      m().querySelector('[data-lg-vs="x"]').click(); out.x = /^https:\/\/x\.com\/intent\/post\?text=/.test(sent[0]) && decodeURIComponent(sent[0]).includes(`/duel/#vs-${B}-NewFriend`); go.click(); await new Promise((r) => setTimeout(r, 50)); out.done = sent[1]?.includes('/duel/#vs-') && /When they accept/.test(m().innerText) && !league.wantVs && vsWaiting();
      closeLeague(); location.hash = '#challenge'; for (let i = 0; i < 40 && !league.wantVs; i++) await new Promise((r) => setTimeout(r, 50)); out.link = league.wantVs === true && location.hash === ''; const f = document.querySelector('footer.ps-foot'); out.foot = f.scrollHeight <= f.clientHeight + 1;
    } catch (e) { out.err = e.message; } finally { closeLeague(); [lgApi, lgAuth, lgRefresh, lgSaveSession, league.me, league.session, league.tab, league.trades] = keep; window.open = wopen; Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: share }); K.forEach((k, i) => (ls[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, ls[i]))); openLeague(); await lgRefresh(); } return out; });
  ok('League: challenge a friend from the main screen, in two taps', Object.keys(ch).length === 7 && Object.values(ch).every((x) => x === true), JSON.stringify(ch));
  ok('League leaderboard from live database', /Yardstick/.test(board) && /#1/.test(board), board.split('\n').slice(1, 4).join(' / ').replace(/\t/g, ' '));
  await p.keyboard.press('Escape');
  await p.click('#menu-btn'); await p.waitForTimeout(300); ok('Desktop "More" menu', (await p.$$('.psm-item')).length >= 3); await p.keyboard.press('Escape');
  await p.waitForFunction(() => Object.values(shield.res).some(r => r.ready), null, { timeout: 150000 }).catch(() => {});
  // PUL-23: Trend Shield needs each token's whole daily history downloaded on this device; one more wait on a slow day
  if (!(await p.evaluate(() => Object.values(shield.res).some(r => r.ready)))) await p.waitForFunction(() => Object.values(shield.res).some(r => r.ready), null, { timeout: 120000 }).catch(() => {});
  ok('Trend Shield readings', await p.evaluate(() => Object.values(shield.res).filter(r => r.ready).length > 0), await p.evaluate(() => Object.entries(shield.res).filter(([, r]) => r.ready).map(([k, r]) => getTokenMeta(k).symbol + (r.on ? ' ▲' : ' ▼')).join(', ')));
  ok('Service worker (install as app)', await p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())));
  ok('No page errors (desktop)', errs.length === 0, errs.join(' | '));
  await b.close(); srv.kill();
  if (R.some(([status]) => status === 'FAIL')) process.exitCode = 1;
  for (const [s, n, e] of R) console.log(`${s === 'PASS' ? '✔' : '✘'} ${n}${e ? '  — ' + e : ''}`);
  console.log(`\n${R.filter(r => r[0] === 'PASS').length}/${R.length} passed`);
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
