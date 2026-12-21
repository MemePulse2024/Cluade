// The "Who can spend your tokens" card: reading approval records, what a spender can reach, and the wording rules.
const assert = require("assert");
global.cleanLabel = (v, max = 16) => String(v || "").replace(/[^\p{L}\p{N} ._$+\-]/gu, "").slice(0, max) || "?";
const A = require("../js/12f-approvals.js");
const pad = (a) => "0x" + a.slice(2).padStart(64, "0"), ME = "0x" + "11".repeat(20), S1 = "0x" + "aa".repeat(20), S2 = "0x" + "bb".repeat(20), TK = "0x" + "cc".repeat(20);
const log = (spender, block, idx = 0, extra = null) => ({ address: TK.toUpperCase().replace("0X", "0x"), blockNumber: "0x" + block.toString(16), logIndex: "0x" + idx.toString(16), timeStamp: "0x64000000", topics: [A.APPROVAL_TOPIC, pad(ME), pad(spender), extra] });

const l = A.apvLatest([log(S1, 100), log(S1, 200, 1), log(S1, 200, 5), log(S2, A.LAST_ETH_BLOCK + 1), log(S2, 50, 0, pad(S1))]);
assert.strictEqual(l.length, 2);                                               // NFT approvals (4 topics) are left out
assert.deepStrictEqual([l[0].spender, l[0].fork, l[1].idx, l[1].fork, l[1].token], [S2, false, 5, true, TK]);
assert.strictEqual(A.apvLatest([log(S1, A.LAST_ETH_BLOCK)])[0].fork, true);
assert.deepStrictEqual(A.apvLatest(null), []);

assert.ok(A.apvUnlimited((1n << 256n) - 1n) && A.apvUnlimited((1n << 256n) - 10n ** 24n) && A.apvUnlimited((1n << 96n) - 1n));
assert.ok(!A.apvUnlimited(50n * 10n ** 27n));                                  // 50 billion of an 18-decimal token is a real amount here
assert.strictEqual(A.apvReach(5n, 9n), 5n); assert.strictEqual(A.apvReach(9n, 5n), 5n);

assert.strictEqual(A.apvBig(null), null);                                      // no answer is unknown, never zero
assert.strictEqual(A.apvBig("0x"), 0n);
assert.strictEqual(A.apvBig("0x" + "f".repeat(64)), (1n << 256n) - 1n);

assert.strictEqual(A.apvSpender("0x165c3410fc91ef562c50559f7d2289febed552d9", null, null).lvl, "known");
assert.strictEqual(A.apvSpender(S1, "0x", null).lvl, "bad");
assert.strictEqual(A.apvSpender(S1, "0x60", { is_verified: false }).lvl, "warn");
assert.strictEqual(A.apvSpender(S1, null, null).lvl, "warn");                  // not looked up is never "fine"
const v = A.apvSpender(S1, "0x60", { is_verified: true, name: "<b>Router</b>" });
assert.ok(v.lvl === "ok" && !/[<>]/.test(v.name) && /doesn't prove/.test(v.why));
assert.strictEqual(A.apvSpender(S1, "0x60", { is_verified: true, name: "PulseX" }).lvl, "ok");   // a borrowed name isn't the real one

assert.strictEqual(A.apvTotal([{ token: "a", usd: 10 }, { token: "a", usd: 30 }, { token: "b", usd: 5 }]), 35);   // the same tokens count once
assert.deepStrictEqual(A.apvSort([{ who: { lvl: "known" }, usd: 900 }, { who: { lvl: "warn" }, usd: 1 }, { who: { lvl: "bad" }, usd: 2 }]).map((r) => r.who.lvl), ["bad", "warn", "known"]);

const hx = (s) => Buffer.from(s).toString("hex");
assert.strictEqual(A.apvText("0x" + "20".padStart(64, "0") + "3".padStart(64, "0") + hx("HEX").padEnd(64, "0")), "HEX");
assert.strictEqual(A.apvText("0x" + hx("MKR").padEnd(64, "0")), "MKR");
assert.strictEqual(A.apvText("0x"), "");

// paging: the explorer returns a few at a time (here 4), splitting a block across pages; everything is found once
(async () => {
  global.pad32 = (a) => a.slice(2).padStart(64, "0");
  const recs = [10, 20, 20, 20, 30, 40, 50].map((b, i) => ({ ...log(S1, b, i), transactionHash: "0x" + i }));
  let calls = 0, failAt = 99;
  global.fetchWithTimeout = async (u) => { if (++calls >= failAt) return { ok: false }; const f = +new URL(u).searchParams.get("fromBlock"); return { ok: true, json: async () => ({ message: "OK", result: recs.filter((r) => parseInt(r.blockNumber, 16) >= f).slice(0, 4) }) }; };
  let r = await A.apvLogs(ME); assert.deepStrictEqual([r.logs.length, r.partial], [7, false]);
  global.setTimeout = (f) => { f(); }; calls = 0; failAt = 2;
  r = await A.apvLogs(ME); assert.deepStrictEqual([r.logs.length, r.partial], [4, true]);     // a page that never came is said out loud
  console.log("approvals: all checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
