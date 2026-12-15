// Paper League Autopilot (pretend money only): follows the Trend Shield for the tokens a player picked.
// The rule is the one tested on history: hold a token only while it's in its daily uptrend (it closed above its
// average); otherwise sit in cash. Each token gets a fixed share of the account when it turns up, and is sold
// completely when it turns down. Nothing in between, so it doesn't churn fees.
// Runs hourly (pg_cron → shield-daily?autopilot=1). Trades are written like place_trade() writes them, marked 'autopilot'.

export const COST = 0.0059;          // PulseX fee 0.29% + slippage 0.3%, each way: same as place_trade() and the backtest
export const START_CASH = 10000;
const MIN_BUY = 10;                  // don't bother with buys under $10
const MAX_AGE_DAYS = 3;              // ignore a Trend Shield reading older than this (data late)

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
  const pairs = ((await r.json().catch(() => ({}))).pairs || []).filter((p) => p.chainId === "pulsechain" && Number(p.priceUsd) > 0 && String(p.baseToken?.address || "").toLowerCase() === t);
  pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
  return pairs[0] ? Number(pairs[0].priceUsd) : 0;
}

const usdFmt = (v) => "$" + Math.abs(v).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pxFmt = (v) => (v >= 1 ? v.toFixed(4) : v >= 0.01 ? v.toFixed(5) : v >= 0.0001 ? v.toFixed(6) : v >= 0.000001 ? v.toFixed(8) : v.toExponential(3));
// The message about one Autopilot run (pure: tested). moves: [{ side, sym, usd, price, why }]
export function autopilotMessage(moves, value, cash) {
  const pl = (value / START_CASH - 1) * 100;
  const title = moves.length === 1 ? `🤖 Autopilot ${moves[0].side === "buy" ? "bought" : "sold"} ${moves[0].sym}` : `🤖 Autopilot made ${moves.length} trades`;
  const lines = moves.map((m) => `${m.side === "buy" ? "▲ Bought" : "▼ Sold all"} ${m.sym}: ${usdFmt(m.usd)} at $${pxFmt(m.price)} (${m.why})`);
  return { title, body: `${lines.join("\n")}\nPretend account: ${usdFmt(value)} (${pl >= 0 ? "+" : "−"}${Math.abs(pl).toFixed(2)}% this month) · cash ${usdFmt(cash)}\nPaper League, pretend money. /autopilot for details.` };
}

export async function runAutopilot({ rest, log = console.log, now = new Date(), notify = null }) {
  const aps = await rest("league_autopilot?select=player,tokens,size_pct&is_on=is.true&limit=10000");
  if (!aps.length) { log("autopilot: nobody has it on"); return { players: 0, trades: 0 }; }
  const season = now.toISOString().slice(0, 7), today = now.toISOString().slice(0, 10);
  const toks = await rest("league_tokens?select=token,sym");
  const symOf = Object.fromEntries(toks.map((t) => [t.token, t.sym]));
  // latest Trend Shield reading per token
  const rows = await rest("shield_log?select=day,sym,on_trend&order=day.desc&limit=60");
  const trend = {};
  for (const r of rows) { const t = toks.find((x) => x.sym === r.sym)?.token; if (t && !trend[t]) trend[t] = { on: r.on_trend, day: r.day }; }
  const need = [...new Set(aps.flatMap((a) => a.tokens))];
  const px = {}; for (const t of need) px[t] = await usdPrice(t);
  let n = 0;
  for (const ap of aps) {
    const trades = await rest(`league_trades?select=token,side,qty,cash_delta&player=eq.${ap.player}&season=eq.${season}`);
    let cash = START_CASH; const held = {};
    for (const t of trades) { cash += Number(t.cash_delta); held[t.token] = (held[t.token] || 0) + (t.side === "buy" ? 1 : -1) * Number(t.qty); }
    const plan = autopilotPlan({ tokens: ap.tokens, size_pct: Number(ap.size_pct) }, held, cash, px, trend, today);
    const done = [], moves = [];
    for (const o of plan) {
      const f = fill(o, cash, held[o.token] || 0, px[o.token]);
      if (!f) continue;
      await rest("league_trades", { method: "POST", body: JSON.stringify({ player: ap.player, season, token: o.token, side: o.side, amount: f.amount, qty: f.qty, price: px[o.token], cash_delta: f.cash_delta, source: "autopilot" }), headers: { prefer: "return=minimal" } });
      cash += f.cash_delta; held[o.token] = (held[o.token] || 0) + (o.side === "buy" ? f.qty : -f.qty);
      done.push(`${o.side === "buy" ? "bought" : "sold"} ${symOf[o.token]}${o.side === "buy" ? ` $${f.amount.toFixed(0)}` : ""}`);
      moves.push({ side: o.side, sym: symOf[o.token], usd: Math.abs(f.cash_delta), price: px[o.token], why: o.why });
      n++;
    }
    const note = done.length ? done.join(", ") : "no change: holdings already match the Trend Shield";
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
