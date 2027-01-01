// COPIED by tools/build.py from supabase/functions/shield-daily/autopilot.mjs: edit it there.
// Paper League Autopilot (pretend money only): follows the Trend Score (default) or the Trend Shield for the tokens
// a player picked.
//   Trend Score: hold `score` of each token's slice (the share of ~2,600 tested trend settings saying "hold").
//   Trend Shield: hold the whole slice while the token closed above its daily average, otherwise cash.
// Runs hourly (pg_cron → shield-daily?autopilot=1). Trades are written like place_trade() writes them, marked 'autopilot'.
import { poolPrice } from "./liq.mjs";

export const COST = 0.0059;          // PulseX fee 0.29% + slippage 0.3%, each way: same as place_trade() and the backtest
export const START_CASH = 10000;
const MIN_BUY = 10;                  // don't bother with buys under $10
const MAX_AGE_DAYS = 3;              // ignore a Trend Shield reading older than this (data late)

// A token it holds has no price right now: the account's size isn't known, so a "25% slice" can't be worked out. Then it only
// sells what its strategy says to leave completely, and leaves every other trade to the next hourly check.
const blindTo = (held, px) => Object.entries(held).some(([t, q]) => q > 1e-6 && !(px[t] > 0));

// What Autopilot should do now (pure: tested in test/autopilot.test.mjs).
//   ap: { tokens: [addr], size_pct }   held: { addr: qty }   cash: number
//   px: { addr: usd }   trend: { addr: { on: bool, day: 'YYYY-MM-DD' } }   today: 'YYYY-MM-DD'
// Returns [{ token, side, amount, why }]  (amount: dollars for a buy, share 0-1 for a sell). Sells come first.
export function autopilotPlan(ap, held, cash, px, trend, today) {
  const equity = cash + Object.entries(held).reduce((a, [t, q]) => a + (q > 0 && px[t] > 0 ? q * px[t] : 0), 0);
  const fresh = (r) => r && (Date.parse(today) - Date.parse(r.day)) / 86400e3 <= MAX_AGE_DAYS;
  const sells = [], buys = [];
  let free = cash;
  for (const t of ap.tokens) {
    const r = trend[t], q = held[t] || 0;
    if (!fresh(r) || !(px[t] > 0)) continue;
    if (!r.on && q > 0) { sells.push({ token: t, side: "sell", amount: 1, why: "turned down: back to cash" }); free += q * px[t] * (1 - COST); }
  }
  if (blindTo(held, px)) return sells;
  const slot = equity * Math.min(1, ap.size_pct / 100);
  for (const t of ap.tokens) {
    const r = trend[t], q = held[t] || 0;
    if (!fresh(r) || !(px[t] > 0) || !r.on || q > 0) continue;
    const amt = Math.min(slot, free);
    if (amt < MIN_BUY) continue;
    buys.push({ token: t, side: "buy", amount: Math.floor(amt * 100) / 100, why: "turned up: in its daily uptrend" });
    free -= amt;
  }
  return [...sells, ...buys];
}

// TREND SCORE strategy (research/TUNING.md): hold `score` of each token's slice (score 0.7 = 70% of the slice in the
// token, the rest in cash). It only trades when it's off by at least 5% of the slice (no churning fees on wobbles),
// and sells everything when the score is 0. Sells come first. scores: { addr: { score: 0-1, day } }
export const DEADBAND = 0.05;
export function autopilotPlanScore(ap, held, cash, px, scores, today) {
  const equity = cash + Object.entries(held).reduce((a, [t, q]) => a + (q > 0 && px[t] > 0 ? q * px[t] : 0), 0);
  const fresh = (r) => r && (Date.parse(today) - Date.parse(r.day)) / 86400e3 <= MAX_AGE_DAYS;
  const slot = equity * Math.min(1, ap.size_pct / 100), band = Math.max(MIN_BUY, DEADBAND * slot);
  const pct = (x) => `${Math.round(x * 100)}%`, sells = [], buys = [], blind = blindTo(held, px);
  let free = cash;
  for (const t of ap.tokens) {
    const r = scores[t], q = held[t] || 0;
    if (!fresh(r) || !(px[t] > 0) || !(q > 0)) continue;
    const cur = q * px[t], target = slot * r.score;
    if (r.score <= 0) { sells.push({ token: t, side: "sell", amount: 1, why: "Trend Score 0%: every setting says cash" }); free += cur * (1 - COST); }
    else if (!blind && cur - target >= band) { const share = Math.min(1, (cur - target) / cur); sells.push({ token: t, side: "sell", amount: share, why: `Trend Score ${pct(r.score)}: trimmed to ${pct(r.score)} of its slice` }); free += cur * share * (1 - COST); }
  }
  if (blind) return sells;
  for (const t of ap.tokens) {
    const r = scores[t], q = held[t] || 0;
    if (!fresh(r) || !(px[t] > 0) || !(r.score > 0)) continue;
    const gap = slot * r.score - q * px[t];
    if (gap < band) continue;
    const amt = Math.min(gap, free);
    if (amt < MIN_BUY) continue;
    buys.push({ token: t, side: "buy", amount: Math.floor(amt * 100) / 100, why: `Trend Score ${pct(r.score)}: up to ${pct(r.score)} of its slice` });
    free -= amt;
  }
  return [...sells, ...buys];
}

// The same arithmetic as place_trade(): returns { qty, cash_delta } or null if it can't be done.
export function fill(o, cash, held, price) {
  if (!(price > 0)) return null;
  if (o.side === "buy") { const a = Math.min(o.amount, cash); if (a < 1) return null; return { amount: a, qty: (a * (1 - COST)) / price, cash_delta: -a }; }
  if (!(held > 0)) return null;
  const qty = held * Math.min(1, o.amount);
  return { amount: Math.min(1, o.amount), qty, cash_delta: qty * price * (1 - COST) };
}

async function usdPrice(t) {
  const r = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${t}`).catch(() => null);
  if (!r || !r.ok) return 0;
  return poolPrice(t, (await r.json().catch(() => ({}))).pairs).usd;
}

const usdFmt = (v) => "$" + Math.abs(v).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pxFmt = (v) => (v >= 1 ? v.toFixed(4) : v >= 0.01 ? v.toFixed(5) : v >= 0.0001 ? v.toFixed(6) : v >= 0.000001 ? v.toFixed(8) : v.toExponential(3));
// The message about one Autopilot run (pure: tested). moves: [{ side, sym, usd, price, why }]
export function autopilotMessage(moves, value, cash) {
  const pl = (value / START_CASH - 1) * 100;
  const title = moves.length === 1 ? `🤖 Autopilot ${moves[0].side === "buy" ? "bought" : "sold"} ${moves[0].sym}` : `🤖 Autopilot made ${moves.length} trades`;
  const lines = moves.map((m) => `${m.side === "buy" ? "▲ Bought" : m.share != null && m.share < 0.999 ? `▼ Sold ${Math.round(m.share * 100)}% of` : "▼ Sold all"} ${m.sym}: ${usdFmt(m.usd)} at $${pxFmt(m.price)} (${m.why})`);
  return { title, body: `${lines.join("\n")}\nPretend account: ${usdFmt(value)} (${pl >= 0 ? "+" : "−"}${Math.abs(pl).toFixed(2)}% this month) · cash ${usdFmt(cash)}\nPaper League, pretend money. /autopilot for details.` };
}

export async function runAutopilot({ rest, log = console.log, now = new Date(), notify = null }) {
  const aps = await rest("league_autopilot?select=player,tokens,size_pct,strategy&is_on=is.true&limit=10000");
  if (!aps.length) { log("autopilot: nobody has it on"); return { players: 0, trades: 0 }; }
  const season = now.toISOString().slice(0, 7), today = now.toISOString().slice(0, 10);
  const toks = await rest("league_tokens?select=token,sym");
  const symOf = Object.fromEntries(toks.map((t) => [t.token, t.sym]));
  // latest Trend Shield reading per token
  const rows = await rest("shield_log?select=day,sym,on_trend&order=day.desc&limit=60");
  const trend = {};
  for (const r of rows) { const t = toks.find((x) => x.sym === r.sym)?.token; if (t && !trend[t]) trend[t] = { on: r.on_trend, day: r.day }; }
  // latest Trend Score per token
  const scoreRows = await rest("trend_score_log?select=day,sym,score&order=day.desc&limit=60");
  const scores = {};
  for (const r of scoreRows) { const t = toks.find((x) => x.sym === r.sym)?.token; if (t && !scores[t]) scores[t] = { score: Number(r.score), day: r.day }; }
  // every League token, not only the picked ones: a slice is a share of the whole account, and that includes what the player bought by hand
  const px = {}; for (const t of toks.map((x) => x.token)) px[t] = await usdPrice(t);
  let n = 0;
  for (const ap of aps) {
    const trades = await rest(`league_trades?select=token,side,qty,cash_delta&player=eq.${ap.player}&season=eq.${season}`);
    let cash = START_CASH; const held = {};
    for (const t of trades) { cash += Number(t.cash_delta); held[t.token] = (held[t.token] || 0) + (t.side === "buy" ? 1 : -1) * Number(t.qty); }
    const cfg = { tokens: ap.tokens, size_pct: Number(ap.size_pct) };
    const plan = ap.strategy === "score" ? autopilotPlanScore(cfg, held, cash, px, scores, today) : autopilotPlan(cfg, held, cash, px, trend, today);
    const done = [], moves = [];
    for (const o of plan) {
      const f = fill(o, cash, held[o.token] || 0, px[o.token]);
      if (!f) continue;
      await rest("league_trades", { method: "POST", body: JSON.stringify({ player: ap.player, season, token: o.token, side: o.side, amount: f.amount, qty: f.qty, price: px[o.token], cash_delta: f.cash_delta, source: "autopilot" }), headers: { prefer: "return=minimal" } });
      cash += f.cash_delta; held[o.token] = (held[o.token] || 0) + (o.side === "buy" ? f.qty : -f.qty);
      done.push(`${o.side === "buy" ? "bought" : "sold"} ${symOf[o.token]}${o.side === "buy" ? ` $${f.amount.toFixed(0)}` : f.amount < 0.999 ? ` (${Math.round(f.amount * 100)}%)` : ""}`);
      moves.push({ side: o.side, sym: symOf[o.token], usd: Math.abs(f.cash_delta), price: px[o.token], why: o.why, share: o.side === "sell" ? f.amount : null });
      n++;
    }
    const note = done.length ? done.join(", ") : `no change: holdings already match the ${ap.strategy === "score" ? "Trend Score" : "Trend Shield"}`;
    await rest(`league_autopilot?player=eq.${ap.player}`, { method: "PATCH", body: JSON.stringify({ last_run: now.toISOString(), ...(done.length ? { last_note: `${now.toISOString().slice(0, 16).replace("T", " ")} UTC: ${note}` } : {}) }), headers: { prefer: "return=minimal" } });
    if (done.length) log(`autopilot ${String(ap.player).slice(0, 8)}: ${note}`);
    if (moves.length && notify) {
      const value = cash + Object.entries(held).reduce((a, [t, q]) => a + (q > 0 && px[t] > 0 ? q * px[t] : 0), 0);
      try { await notify(ap.player, autopilotMessage(moves, value, cash)); } catch (e) { log(`autopilot alert failed: ${e.message || e}`); }
    }
  }
  log(`autopilot: ${aps.length} players, ${n} trades`);
  return { players: aps.length, trades: n };
}
