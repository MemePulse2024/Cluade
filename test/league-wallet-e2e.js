// End-to-end test of League wallet sign-in against the LIVE Supabase project, on two simulated phones.
// It creates a SelfTest_ player and a throwaway test wallet: delete them afterwards (auth users whose player name starts with SelfTest_).
// Needs Playwright and ethers. Run: node test/league-wallet-e2e.js
const { chromium, devices } = require('playwright');
const { Wallet } = (() => { try { return require('ethers'); } catch (_) { return require('/home/user/passit/core/node_modules/ethers'); } })();
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), SITE = 'https://memepulse2024.github.io/Cluade/';
const w = Wallet.createRandom(), NAME = 'SelfTest_' + (Date.now() % 100000);
async function device(b, label) {
  const c = await b.newContext(devices['iPhone 13']);
  await c.route('https://memepulse2024.github.io/**', (r) => {
    const rel = new URL(r.request().url()).pathname.replace(/^\/Cluade\//, '') || 'PulseSignal.html';
    const f = path.join(ROOT, rel === '' ? 'PulseSignal.html' : rel);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    const ct = f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'application/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream';
    r.fulfill({ status: 200, contentType: ct, body: fs.readFileSync(f) });
  });
  await c.addInitScript(() => localStorage.setItem('pulsesignal_welcome', '9'));
  await c.exposeFunction('nodeSign', async (hex) => w.signMessage(Buffer.from(hex.slice(2), 'hex')));
  await c.addInitScript((addr) => {
    window.__calls = [];
    const provider = { request: async ({ method, params }) => { window.__calls.push(method); if (method === 'eth_accounts') return []; if (method === 'eth_requestAccounts') return [addr]; if (method === 'eth_chainId') return '0x171'; if (method === 'personal_sign') return window.nodeSign(params[0]); throw new Error('refused ' + method); }, on() {} };
    addEventListener('eip6963:requestProvider', () => dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info: { name: 'TestWallet', uuid: 't1' }, provider }) })));
  }, w.address);
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(SITE + 'PulseSignal.html');
  await p.waitForFunction(() => getLivePriceUsd(PLSX_ADDR) > 0, null, { timeout: 60000 });
  await p.evaluate(() => openLeague()); await p.waitForFunction(() => league.loaded, null, { timeout: 20000 });
  console.log(`[${label}] page address: ${await p.evaluate(() => location.host)}`);
  return p;
}
const msg = async (p, re) => { await p.waitForFunction((r) => new RegExp(r).test(document.querySelector('.lg-msg')?.textContent || ''), re.source, { timeout: 30000 }); return (await p.textContent('.lg-msg')).trim(); };
(async () => {
  const b = await chromium.launch();
  // device 1: join anonymously, trade, then sign in with the wallet
  const p1 = await device(b, 'phone 1');
  await p1.fill('#lg-name', NAME); await p1.click('[data-lg-join]'); console.log('1.', await msg(p1, /Welcome|taken|switched/));
  await p1.fill('#lg-amt', '1000'); await p1.click('[data-lg-buy]'); console.log('2.', await msg(p1, /Bought|price/));
  await p1.click('[data-lg-wallet]'); console.log('3.', await msg(p1, /Signed in|Couldn|switched|recognise|Cancelled/));
  const s1 = await p1.evaluate(() => ({ uid: league.session.uid, wallet: league.session.wallet, me: league.me?.name, trades: league.trades.length }));
  console.log('   now:', JSON.stringify(s1), '| asked of wallet:', await p1.evaluate(() => window.__calls.join(', ')));
  await p1.click('[data-lg-tab="board"]'); await p1.waitForTimeout(2500);
  // device 2: a fresh phone with no account: sign in with the same wallet
  const p2 = await device(b, 'phone 2');
  console.log('4. fresh phone shows join screen:', await p2.isVisible('#lg-name'));
  await p2.click('[data-lg-wallet]'); console.log('5.', await msg(p2, /Welcome back|Signed in|Couldn|switched|recognise/));
  const s2 = await p2.evaluate(() => ({ uid: league.session.uid, me: league.me?.name, trades: league.trades.length }));
  console.log('   now:', JSON.stringify(s2));
  console.log('SAME ACCOUNT ON BOTH PHONES:', s1.uid === s2.uid && s2.me === NAME && s2.trades === s1.trades);
  await p2.screenshot({ path: 'wallet-phone2.png' });
  console.log('errors:', [...p1.errs, ...p2.errs]);
  fs.writeFileSync('wallet-e2e.json', JSON.stringify({ uid: s1.uid, name: NAME, wallet: w.address.toLowerCase() }));
  await b.close();
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
