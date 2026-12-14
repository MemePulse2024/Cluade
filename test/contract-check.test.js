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
