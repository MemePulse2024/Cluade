// node test/contract-check.test.js
const assert = require("node:assert");
const { contractPowers, powerLine, poolPull, poolPullLine, tokWarnText } = require("../js/11b-contract-check.js");
const p = contractPowers(["transfer", "approve", "owner", "renounceOwnership", "mint", "setBlacklist", "setSellFee", "pause", "setMaxWallet"]);
assert.deepEqual([p.mint, p.block, p.tax, p.pause, p.limits, p.owner], [true, true, true, true, true, true]);
const clean = contractPowers(["transfer", "transferFrom", "approve", "allowance", "balanceOf", "totalSupply", "name", "symbol", "decimals"]);
assert.ok(!clean.mint && !clean.block && !clean.tax && !clean.pause && !clean.owner, "a plain token has no special powers");
assert.ok(!contractPowers(["feeTo", "getFee"]).tax, "reading a fee isn't changing it");
assert.ok(contractPowers(["updateBuyTaxes"]).tax && contractPowers(["mintTo"]).mint && contractPowers(["addBots"]).block);
// "nobody controls it" only when ownership was read as given up and there's no other way in
const k = (o) => powerLine("Can mint", { verified: true, active: false, code: "", renounced: false, roles: false, other: false, proxy: false, ...o });
assert.equal(k({ active: true }).lvl, "danger");
assert.equal(k({ roles: true, renounced: true }).lvl, "danger");
assert.equal(k({ active: true, code: "Farm" }).lvl, "caution");
assert.ok(k({ renounced: true }).lvl === "info" && /given up/.test(k({ renounced: true }).text));
for (const o of [{}, { renounced: true, other: true }, { renounced: true, proxy: true }]) assert.ok(k(o).lvl === "caution" && /couldn't confirm who/.test(k(o).text), JSON.stringify(o));
assert.ok(contractPowers(["mint", "wards", "rely"]).other && contractPowers(["getOwner"]).other && contractPowers(["implementation"]).proxy);
assert.ok(!clean.other && !clean.proxy);
// money pulled out of the pool: sudden, from both sides, and never put back
const row = (t, r0, r1) => ({ t, r0, r1 }), T = 1797994800;
const rug = poolPull([row(T, 776591, 91488), row(T + 3600, 844305, 84170), row(T + 7200, 827, 82), row(T + 9e3, 870, 78)]);   // ZKX, 23 Dec 2026
assert.ok(rug && rug.t === T + 7200 && rug.cut > 0.99 && poolPullLine(rug).lvl === "danger" && /over 99% went at once around 23 Dec(ember)? 2026/.test(poolPullLine(rug).text), JSON.stringify(rug));
assert.equal(poolPull([row(1, 1000, 1000), row(2, 4000, 250), row(3, 100000, 10)]), null, "a crash by selling is not a pull");
assert.equal(poolPull([row(1, 1000, 1000), row(2, 100, 100), row(3, 900, 900)]), null, "taken out and put back");
assert.equal(poolPull([row(1, 1000, 1000), row(2, 700, 700), row(3, 500, 500), row(4, 350, 350)]), null, "leaving bit by bit is not sudden");
assert.equal(poolPull([row(1, 1000, 1000), row(2, 100, 1000)]), null, "one side burned: nobody took the money");
assert.equal(poolPullLine(poolPull([row(1, 1000, 1000), row(2, 360, 360)])).lvl, "caution");
assert.equal(poolPull([]), null);
global.formatCompactUsd = (n) => "$" + n;
assert.equal(poolPullLine({ ...rug, old: true }, 50000).lvl, "info", "moved to a healthy pool: a note, not an alarm");
assert.ok(poolPullLine({ ...rug, old: true }, 0).lvl === "danger" && /busiest PulseX pool/.test(poolPullLine({ ...rug, old: true }, 0).text), "relisted after a drain");
// the strip under the price: serious warnings only, the pulled money first
const D = (...x) => ({ verdict: { lvl: "danger" }, items: x.map((text) => ({ lvl: "danger", text })) });
assert.equal(tokWarnText(null), ""); assert.equal(tokWarnText({ verdict: { lvl: "caution" }, items: [{ lvl: "caution", text: "x" }] }), "");
assert.equal(tokWarnText(D("Liquidity $1.63: selling a large amount would move the price a lot")), "Liquidity $1.63");
assert.match(tokWarnText(D("Liquidity $1.63: selling a large", poolPullLine(rug).text)), /^Money was pulled out of its main pool: over 99% went at once around \d+ \w+ 2026 \(\+1 more\)$/);
// how much money is in its pools, said so a newcomer knows what it means: "$562.28, $481.66 of it in the biggest pool" told nobody anything
{ const src = require('node:fs').readFileSync('js/11b-contract-check.js', 'utf8'); global.pdaiLiqLine = () => ''; const { liqItem, ccLpSay } = require('../js/11b-contract-check.js');
  const thin = liqItem(482, { totalLiq: 562, top: { dex: 'PulseX' } }), low = liqItem(9800, { totalLiq: 9800, top: { dex: 'PulseX' } }), mid = liqItem(30000, { totalLiq: 30000, top: { dex: 'PulseX' } });
  assert.equal(thin.lvl, 'danger'); assert.equal(thin.text, 'Only $562 in its pools, $482 of it in the biggest (PulseX): even a small sale moves the price a lot'); assert.equal(tokWarnText(D(thin.text)), 'Only $562 in its pools');
  assert.equal(low.text, 'Only $9800 in its pools: selling even a few hundred dollars moves the price'); assert.equal(tokWarnText(D(low.text)), 'Only $9800 in its pools'); assert.equal(mid.lvl, 'caution');
  assert.equal(tokWarnText(D('Selling may be blocked: in a simulated sale, none of the 3 holders we tried could send the token to its pool')), 'Selling may be blocked');
  // burned pool shares, in plain words: nothing locked is never dressed up, and never called a scam either
  assert.match(ccLpSay({ pct: '0%', dex: 'PulseX v1', block: '28457582' }), /^Yes: next to none of it is locked away for good that we can see\./); assert.match(ccLpSay({ pct: '40.00%', dex: 'x', block: '1' }), /^Partly: 40\.00% of it is locked away for good, the other 60% isn’t/); assert.match(ccLpSay({ pct: '99.90%', dex: 'x', block: '1' }), /^Hardly: 99\.90%/);
  // most of it was checked: "couldn't be checked right now" under the price was wrong
  const el = { classList: { toggle() {}, remove() {} }, dataset: { b: '1' } }; let html = ''; const strip = new Function('$', 'setHTML', 'tokWarnText', `${src.slice(src.indexOf('function renderTokWarn'), src.indexOf('// On demand only.'))}; return renderTokWarn;`)(() => el, (e, h) => { html = h; }, tokWarnText);
  strip({ verdict: { lvl: 'info', text: "Nothing bad found so far, but 1 check couldn't finish" }, items: [{ lvl: 'ok', text: 'x' }] }); assert.match(html, /nothing bad so far, not all checked/);
  strip({ verdict: { lvl: 'info', text: 'x' }, items: [] }); assert.match(html, /couldn't be checked right now/); }
{ const src = require('node:fs').readFileSync('js/11b-contract-check.js', 'utf8'), one = { dataset: { ccb: '1' } }; let html = '';   // a check that read nothing has no "Details" to open
  const card = new Function('$', 'setHTML', 'state', 'getTokenMeta', 'contractChecks', 'renderTokWarn', 'ccOpen', 'ico', 'ccLpHtml', `${src.slice(src.indexOf('function renderContractCard'), src.indexOf('const ccBeside'))}; return renderContractCard;`);
  const show = (r) => { card(() => one, (e, h) => { html = h; }, { selectedAddress: 't' }, () => ({ symbol: 'X' }), { t: r }, () => {}, false, () => '', () => 'LP')(); return html; };
  const none = show({ verdict: { lvl: 'info', text: 'Could not reach it' }, items: [] }); assert.doesNotMatch(none, /Details|LP/); assert.match(none, /Could not reach it/); assert.equal(none.split('<div').length, none.split('</div>').length);
  const some = show({ verdict: { lvl: 'ok', text: 'fine' }, items: [{ lvl: 'ok', text: 'a' }] }); assert.match(some, /Details/); assert.match(some, /LP/); assert.equal(some.split('<div').length, some.split('</div>').length); }
console.log("contract-check: all checks passed");

const vm = require('node:vm');
const ctx = vm.createContext({ PULSECHAIN_RPCS:['primary','backup'] });
vm.runInContext(require('node:fs').readFileSync('js/11b-contract-check.js','utf8'),ctx);
(async () => {
  const call = async (...answers) => {
    ctx.fetchWithTimeout = async () => ({ok:true,json:async()=>answers.shift()});
    return (await ctx.rpcSimulate('from','to','data'))?.ok;
  };
  const yes = {result:'0x'+'0'.repeat(63)+'1'};
  assert.strictEqual(await call({error:{code:-32005}},yes),true);
  assert.strictEqual(await call({error:{message:'execution reverted'}}),false);
  assert.strictEqual(await call({result:'0x'+'0'.repeat(64)}),false);
  assert.strictEqual(await call({result:null},{result:'0x'}),true);   // tokens whose transfer returns nothing (pUSDT)
  assert.strictEqual(await call({result:'0x1234'},{result:null}),undefined);
  assert.strictEqual(await call({error:{message:'rate limit'}},{error:{code:-32603}}),undefined);
  const read = async (...answers) => { ctx.fetchWithTimeout = async () => ({ok:true,json:async()=>answers.shift()}); return ctx.rpcCall('to','data'); };
  assert.strictEqual(await read({error:{code:-32005,message:'rate limit'}},{result:'0xabc'}),'0xabc','a busy node: ask the next one');
  assert.strictEqual(await read({error:{code:3,message:'execution reverted'}}),'0x');
  assert.strictEqual(await read({error:{code:-32005}},{error:{code:-32005}}),null);
  console.log('Transfer simulation outcomes passed');
})();

// A holder page containing mainly contracts, or a missing pool-history result,
// must not leave the headline saying that all checks completed.
{
  const { ccHolderLine, checkVerdict } = require('../js/11b-contract-check.js');
  const share = {pct:0.2,burnt:0};
  const few = ccHolderLine(share, 3, true, 450);
  assert.match(few.text,/Top 3 ordinary wallets hold 20.0%/);
  assert.equal(checkVerdict([few]).lvl,'info');
  assert.equal(ccHolderLine(share, 3, false).lvl,'ok');
  assert.equal(ccHolderLine(share, 0, true).lvl,'unread');
  assert.equal(ccHolderLine(null, 8, true).lvl,'unread');
  assert.equal(ccHolderLine({...share, pct:0.6}, 2, true).lvl,'danger');
  assert.match(ccHolderLine(share, 22, true).text,/Top 10 ordinary/);
  assert.equal(checkVerdict([poolPullLine({unread:'PulseX'})]).lvl,'info');
}
// A contract's own name comes from the explorer, where whoever published the code typed it: it reaches the page as letters, never as HTML (2 Jan 2027: a made-up one ran a script).
{ const code = require("fs").readFileSync(require.resolve("../js/11b-contract-check.js"), "utf8"), raw = code.match(/\b(?:sc|oa|impl)\.name\b(?! \?)/g) || [], clean = code.match(/cleanLabel\((?:sc|oa|impl)\.name\b/g) || [];
  require("assert").ok(clean.length >= 2 && raw.length === clean.length, "an outside name is put on the page as it came"); }
