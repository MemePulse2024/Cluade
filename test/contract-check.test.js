// node test/contract-check.test.js
const assert = require("node:assert");
const { contractPowers } = require("../js/11b-contract-check.js");
const p = contractPowers(["transfer", "approve", "owner", "renounceOwnership", "mint", "setBlacklist", "setSellFee", "pause", "setMaxWallet"]);
assert.deepEqual([p.mint, p.block, p.tax, p.pause, p.limits, p.owner], [true, true, true, true, true, true]);
const clean = contractPowers(["transfer", "transferFrom", "approve", "allowance", "balanceOf", "totalSupply", "name", "symbol", "decimals"]);
assert.ok(!clean.mint && !clean.block && !clean.tax && !clean.pause && !clean.owner, "a plain token has no special powers");
assert.ok(!contractPowers(["feeTo", "getFee"]).tax, "reading a fee isn't changing it");
assert.ok(contractPowers(["updateBuyTaxes"]).tax && contractPowers(["mintTo"]).mint && contractPowers(["addBots"]).block);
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
  console.log('Transfer simulation outcomes passed');
})();
