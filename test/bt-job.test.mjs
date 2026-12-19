// The Backtest Machine's hourly data job (supabase/functions/bt-data/job.mjs): reserves and day checks.
// (Its swap -> row maths is js/08c-bt-data.js, tested in test/bt-data.test.js.) Run: node test/bt-job.test.mjs
import assert from "node:assert/strict";
import { hourlyReserves, matches, vol0, pairInfo } from "../supabase/functions/bt-data/job.mjs";
let n = 0; const ok = (m) => { n++; console.log("  ✔ " + m); };
{
  const r = hourlyReserves([{ t: 7200, tok: 5, quo: 50 }, { t: 14400, tok: 6, quo: 66 }], 3600, 18000, [4, 40]);
  assert.deepEqual(r, { t0: 3600, n: 4, tok: [4, 5, 5, 6], quo: [40, 50, 50, 66] });
  ok("reserves: one value per hour from the cut-off, quiet hours keep the last reserves, starting from the hour before");
}
{
  const sw = [{ amount0In: "1.5", amount0Out: "0" }, { amount0In: "0", amount0Out: "2" }];
  assert.equal(vol0(sw), 3.5);
  assert.ok(matches(3.5, 3.5)); assert.ok(matches(1e9 + 0.5, 1e9)); assert.ok(!matches(3.4, 3.5)); assert.ok(!matches(0.001, 0));
  ok("a day only counts as complete when its swaps add up to the subgraph's own total (to 1 part in a billion)");
}
{
  // PUL-88: the data service answers "no such pair" (no error) twice, then finds it: the job carries on
  let calls = 0; const waits = [];
  globalThis.fetch = async () => ({ json: async () => (++calls <= 4 ? { data: { pair: null } } : { data: { pair: { token0: { id: "0xabc" } } } }) });
  const info = await pairInfo("0xe560", (ms) => { waits.push(ms); return Promise.resolve(); });
  assert.equal(info.t0, "0xabc"); assert.deepEqual(waits, [3000, 6000]);
  calls = -100; await assert.rejects(pairInfo("0xe560", () => Promise.resolve()), /pool not found/);
  ok("a momentary 'no such pool' answer is asked again before the job fails (PUL-88)");
}
console.log(`bt-job: all ${n} checks passed`);
