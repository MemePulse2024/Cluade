// Paper League scorer: the one copy of the scoring logic.
// Runs hourly inside Supabase (supabase/functions/league-score/index.ts, started by pg_cron at :41), and can also be
// run by hand with Node: SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node alerts/league-score.js
//  1. Checks every new trade's price against what really traded on PulseX in that minute (GeckoTerminal minute
//     candles). A price inside that minute's range stands. Up to 1.5% outside it (sources differ a little) it stands too,
//     but never better than the best price anyone really got that minute: otherwise 1.5% on every buy and every sale
//     beats the 0.59% cost, and trading back and forth would climb the table for nothing. Anything further out is replaced
//     by the minute's WORST price for the player (the high for a buy, the low for a sell).
//  2. Rebuilds every player's pretend portfolio from the checked prices, marks it hourly, and writes the leaderboard:
//     return after costs, the worst drop along the way, score = return − ½ × worst drop, and badges.
import { autopilotPlanScore, fill } from "./autopilot.mjs";   // the very same Autopilot code (copied by tools/build.py)

const START = 10000, COST = 0.0059, TOL = 0.015, MIN_TRADES = 5, DD_WEIGHT = 0.5;
const BENCH_ID = "00000000-0000-0000-0000-00000000b0b0";
// The robot: Autopilot with the settings everyone starts with (Trend Score; PLS, PLSX and HEX; 25% each), replayed
// over the month from the official daily Trend Score record and hourly prices. Shown next to the yardstick, not ranked.
const ROBOT_ID = "00000000-0000-0000-0000-0000000b0707";
const ROBOT = { tokens: ["0xa1077a294dde1b09bb078844df40758a5d0f9a27", "0x95b303987a60c71504d99aa1b13b4da07b0790ab", "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39"], size_pct: 25 };
const CURVE_STEP = 6 * 3600;   // the month chart: one point every 6 hours
const GT = "https://api.geckoterminal.com/api/v2/networks/pulsechain/pools";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- pure parts (tested in test/league-score.test.js) ----------
const seasonOf = (sec) => new Date(sec * 1000).toISOString().slice(0, 7);
function seasonStart(season) { const [y, m] = season.split("-").map(Number); return Date.UTC(y, m - 1, 1) / 1000; }
function seasonEnd(season) { const [y, m] = season.split("-").map(Number); return Date.UTC(y, m, 1) / 1000; }

// candles: [[t, o, h, l, c], ...] any order, minute candles around the trade. Returns the official price.
function checkPrice(side, claimed, tsSec, candles) {
  const asc = candles.slice().sort((a, b) => a[0] - b[0]);
  let lo, hi;
  const inMin = asc.find((k) => k[0] <= tsSec && tsSec < k[0] + 60);
  if (inMin) { lo = +inMin[3]; hi = +inMin[2]; }
  else {                                            // nobody traded that minute: the price sat between the last close and the next open
    const prev = [...asc].reverse().find((k) => k[0] + 60 <= tsSec), next = asc.find((k) => k[0] > tsSec);
    const xs = [prev && +prev[4], next && +next[1]].filter((x) => x > 0);
    if (!xs.length) return null;                    // no data around this time: can't check yet
    lo = Math.min(...xs); hi = Math.max(...xs);
  }
  if (claimed >= lo * (1 - TOL) && claimed <= hi * (1 + TOL)) return side === "buy" ? Math.max(claimed, lo) : Math.min(claimed, hi);
  return side === "buy" ? hi : lo;
}

// Replays one player's season. trades: [{ts (sec), token, side, amount, price}] in time order (price = official).
// hourly: { token: Map(hourStartSec -> closeUsd) }. Returns equity, return %, worst drop %, trades.
function scorePlayer(trades, hourly, nowSec) {
  if (!trades.length) return null;
  let cash = START; const held = {};
  const closeAt = (token, hourStart) => {           // latest hourly close at or before this hour
    const m = hourly[token]; if (!m) return 0;
    for (let h = hourStart; h > hourStart - 86400 * 7; h -= 3600) { const v = m.get(h); if (v > 0) return v; }
    return 0;
  };
  const lastPx = {};
  const value = (hourStart) => cash + Object.entries(held).reduce((s, [t, q]) => s + (q > 0 ? q * (closeAt(t, hourStart) || lastPx[t] || 0) : 0), 0);
  let i = 0, peak = START, maxDd = 0;
  const first = Math.floor(trades[0].ts / 3600) * 3600, curve = [[first, START]];
  const lastHour = Math.floor(nowSec / 3600) * 3600 - 3600;   // last completed hour
  for (let h = first; h <= lastHour; h += 3600) {
    while (i < trades.length && trades[i].ts < h + 3600) {
      const t = trades[i++];
      lastPx[t.token] = t.price;
      if (t.side === "buy") { const usd = Math.min(t.amount, cash); if (usd <= 0) continue; cash -= usd; held[t.token] = (held[t.token] || 0) + usd * (1 - COST) / t.price; }
      else { const q = (held[t.token] || 0) * Math.min(1, t.amount); if (q <= 0) continue; held[t.token] -= q; cash += q * t.price * (1 - COST); }
    }
    const eq = value(h); peak = Math.max(peak, eq); maxDd = Math.max(maxDd, peak > 0 ? (peak - eq) / peak : 0);
    if (h % CURVE_STEP === 0 && h > first) curve.push([h, Math.round(eq * 100) / 100]);
  }
  while (i < trades.length) {                        // trades in the hour still running
    const t = trades[i++]; lastPx[t.token] = t.price;
    if (t.side === "buy") { const usd = Math.min(t.amount, cash); if (usd > 0) { cash -= usd; held[t.token] = (held[t.token] || 0) + usd * (1 - COST) / t.price; } }
    else { const q = (held[t.token] || 0) * Math.min(1, t.amount); if (q > 0) { held[t.token] -= q; cash += q * t.price * (1 - COST); } }
  }
  const equity = value(lastHour);
  peak = Math.max(peak, equity); maxDd = Math.max(maxDd, peak > 0 ? (peak - equity) / peak : 0);
  const ret = equity / START - 1;
  if (lastHour > curve[curve.length - 1][0]) curve.push([lastHour, Math.round(equity * 100) / 100]);
  return { equity, returnPct: ret * 100, maxDdPct: maxDd * 100, trades: trades.length, score: (ret - DD_WEIGHT * maxDd) * 100, curve };
}

// The honest yardstick: split $10,000 equally across every league token at the start of the season and hold.
function benchmark(tokens, hourly, season, nowSec) {
  const t0 = seasonStart(season), trades = [];
  for (const tok of tokens) {
    const m = hourly[tok]; if (!m) continue;
    const firstHour = [...m.keys()].filter((h) => h >= t0).sort((a, b) => a - b)[0];
    if (firstHour != null) trades.push({ ts: t0, token: tok, side: "buy", amount: START / tokens.length, price: m.get(firstHour) });
  }
  return trades.length ? scorePlayer(trades, hourly, nowSec) : null;
}

// The robot's trades this season (pure: tested in test/league-score.test.js). Each completed hour it does what
// Autopilot would do with the hour's closing prices and the official Trend Scores known by then: day D's score counts
// from 00:00 UTC on day D+1 (it's saved about 35 minutes after that daily close). scoreRows: [{ token, day, score }].
function robotTrades(hourly, scoreRows, season, nowSec, cfg = ROBOT) {
  const t0 = seasonStart(season), lastHour = Math.min(Math.floor(nowSec / 3600) * 3600, seasonEnd(season)) - 3600;
  const rows = scoreRows.slice().sort((a, b) => (a.day < b.day ? -1 : 1)), out = [];
  let cash = START, k = 0; const held = {}, scores = {}, last = {};
  for (let h = t0; h <= lastHour; h += 3600) {
    while (k < rows.length && Date.parse(rows[k].day + "T00:00:00Z") / 1000 + 86400 <= h) { const r = rows[k++]; scores[r.token] = { score: Number(r.score), day: r.day }; }
    const px = {};
    for (const t of cfg.tokens) { const v = hourly[t] && hourly[t].get(h); if (v > 0) last[t] = v; px[t] = last[t] || 0; }
    const today = new Date(h * 1000).toISOString().slice(0, 10);
    for (const o of autopilotPlanScore(cfg, held, cash, px, scores, today)) {
      const f = fill(o, cash, held[o.token] || 0, px[o.token]);
      if (!f) continue;
      out.push({ ts: h + 3599, token: o.token, side: o.side, amount: f.amount, price: px[o.token] });
      cash += f.cash_delta; held[o.token] = (held[o.token] || 0) + (o.side === "buy" ? f.qty : -f.qty);
    }
  }
  return out;
}

function rankRows(rows) {
  const ranked = rows.filter((r) => r.ranked && !r.is_bot).sort((a, b) => b.score - a.score || b.return_pct - a.return_pct);
  // exactly level (two players on Autopilot's starting settings make the very same trades): they share the place, 1 2 2 4
  const level = (a, b) => Math.abs(a.score - b.score) < 1e-9 && Math.abs(a.return_pct - b.return_pct) < 1e-9;
  ranked.forEach((r, k) => { r.rank = k && level(r, ranked[k - 1]) ? ranked[k - 1].rank : k + 1; });
  rows.filter((r) => !r.ranked || r.is_bot).forEach((r) => { r.rank = null; });
  return rows;
}

// Badges (in standings.badges): gold/silver/bronze for the top 3, beat_yardstick, beat_robot (a better score than the
// robot), risk (best risk control:
// the smallest worst drop among ranked players who made money), steady (made money, never down 5% or more).
function awardBadges(rows) {
  const bench = rows.find((r) => r.player === BENCH_ID) || rows.find((r) => r.is_bot && r.player !== ROBOT_ID), robot = rows.find((r) => r.player === ROBOT_ID), ranked = rows.filter((r) => r.ranked && !r.is_bot);
  for (const r of rows) r.badges = [];
  for (const r of ranked) {
    if (r.rank === 1) r.badges.push("gold"); else if (r.rank === 2) r.badges.push("silver"); else if (r.rank === 3) r.badges.push("bronze");
    if (bench && r.return_pct > bench.return_pct) r.badges.push("beat_yardstick");
    if (robot && r.score > robot.score) r.badges.push("beat_robot");
    if (r.return_pct > 0 && r.max_dd_pct < 5) r.badges.push("steady");
  }
  const winners = ranked.filter((r) => r.return_pct > 0).sort((a, b) => a.max_dd_pct - b.max_dd_pct || b.return_pct - a.return_pct);
  if (winners[0]) winners[0].badges.push("risk");
  return rows;
}

// ---------- talking to Supabase and GeckoTerminal ----------
const cfg = { url: "", key: "", log: (...a) => console.log(...a) };
async function sb(path, { method = "GET", body, prefer } = {}) {
  const url = cfg.url.replace(/\/$/, "") + "/rest/v1/" + path, key = cfg.key;
  for (let a = 0; ; a++) {
    const r = await fetch(url, { method, headers: { apikey: key, ...(key.startsWith("eyJ") ? { authorization: "Bearer " + key } : {}), "content-type": "application/json", ...(prefer ? { prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (r.ok) { const t = await r.text(); return t ? JSON.parse(t) : null; }   // writes reply with an empty body
    if (a >= 3 || r.status < 500) throw new Error(`Supabase ${method} ${path}: ${r.status} ${await r.text()}`);
    await sleep(2000 * (a + 1));
  }
}
async function sbAll(path) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = await sb(`${path}${path.includes("?") ? "&" : "?"}limit=1000&offset=${from}`);
    out.push(...rows); if (rows.length < 1000) return out;
  }
}
let lastGecko = 0;
async function gecko(pool, token, tf, beforeSec, limit = 1000) {
  for (let a = 0; ; a++) {
    const wait = 2200 - (Date.now() - lastGecko); if (wait > 0) await sleep(wait);   // ~27 requests a minute (limit 30)
    lastGecko = Date.now();
    const r = await fetch(`${GT}/${pool}/ohlcv/${tf}?aggregate=1&limit=${limit}&currency=usd&token=${token}&before_timestamp=${beforeSec}`, { headers: { accept: "application/json" } }).catch(() => null);
    if (r && r.ok) return ((await r.json()).data?.attributes?.ohlcv_list || []).map((k) => k.map(Number));
    if (a >= 4) throw new Error(`GeckoTerminal ${tf} ${pool}: ${r ? r.status : "network"}`);
    cfg.log(`GeckoTerminal ${tf} ${r ? r.status : 'network error'}: retrying`);
    await sleep(r && r.status === 429 ? 8000 : 3000);
  }
}

// Hourly US-dollar closes from PulseX's own data (pool reserves at the end of each hour): the same source as the
// app's hourly chart, checked against the chain. No rate limit, unlike GeckoTerminal from shared server addresses.
const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";
// Only the stablecoins bridged from Ethereum count as $1. 0x6b17…1d0f is DAI's Ethereum address, which on PulseChain is
// the worthless fork copy (pDAI): valuing it at $1 would let a near-free pDAI transfer earn the 💎 badge.
const REAL_STABLES = new Set(["0xefd766ccb38eaf1dfd701853bfce31359239f305", "0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07", "0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f"]);
async function gql(url, query) {
  for (let a = 0; ; a++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) });
      const j = await r.json(); if (j.errors) throw new Error(j.errors[0].message); return j.data;
    } catch (e) { if (a >= 3) throw e; await sleep(1500 * (a + 1)); }
  }
}
// price of `token` in the pool's other token, per hour start (sec) from `fromSec`
async function hourlyInPool(token, pool, fromSec) {
  // PUL-88: a momentary "no such pair" answer (no error) is asked again for ~10 s before the job gives up
  let info = null;
  for (let round = 0; round < 3 && !info; round++) {
    for (const url of SG) { const d = await gql(url, `{ pair(id:"${pool}") { token0 { id } token1 { id } } }`).catch(() => null); if (d && d.pair) { info = { url, t0: d.pair.token0.id, t1: d.pair.token1.id }; break; } }
    if (!info && round < 2) await new Promise((r) => setTimeout(r, 3000 * (round + 1)));
  }
  if (!info) throw new Error("pool not found " + pool);
  if (info.t0 !== token && info.t1 !== token) throw new Error("token missing from price pool");
  const isT0 = info.t0 === token, rows = new Map();
  for (let from = fromSec - 1; ;) {
    const d = await gql(info.url, `{ h: pairHourDatas(first: 1000, orderBy: hourStartUnix, orderDirection: asc, where: { pair: "${pool}", hourStartUnix_gt: ${from} }) { hourStartUnix reserve0 reserve1 } }`);
    for (const x of d.h) if (+x.reserve0 > 0 && +x.reserve1 > 0) rows.set(+x.hourStartUnix, isT0 ? x.reserve1 / x.reserve0 : x.reserve0 / x.reserve1);
    if (d.h.length < 1000) break;
    from = +d.h[d.h.length - 1].hourStartUnix;
  }
  return { other: isT0 ? info.t1 : info.t0, rows };
}
export async function hourlyUsd(tokens, pools, fromSec, log = () => {}) {
  const out = {};
  const wpls = await hourlyInPool(WPLS, pools[WPLS] || "0xe56043671df55de5cdf8459710433c10324de0ae", fromSec);   // WPLS/DAI
  if (!REAL_STABLES.has(wpls.other)) throw new Error("PLS pool needs a bridged dollar quote");
  const hours = [...wpls.rows.keys()].sort((a, b) => a - b);
  const wplsAt = (h) => { let v = 0; for (const k of hours) { if (k > h) break; v = wpls.rows.get(k); } return v; };
  for (const tok of tokens) {
    try {
      const src = tok === WPLS ? wpls : await hourlyInPool(tok, pools[tok], fromSec);
      const m = new Map();
      for (const [h, p] of src.rows) {
        const usd = REAL_STABLES.has(src.other) ? p : src.other === WPLS ? p * wplsAt(h) : 0;
        if (usd > 0) m.set(h, usd);
      }
      out[tok] = m;
    } catch (e) { log(`hourly prices for ${tok.slice(0, 10)}… unavailable (${String(e.message || e).slice(0, 60)}): using last trade prices`); }
  }
  return out;
}

export async function checkNewTrades(pools, nowSec, { read = sbAll, write = sb, minutes = gecko, hours = hourlyUsd } = {}) {
  const todo = await read(`league_trades?select=id,token,side,price,ts&checked_at=is.null&ts=lt.${new Date((nowSec - 180) * 1000).toISOString()}&order=ts.asc`);
  const cache = {}, hourly = new Map(); let changed = 0, adjusted = 0;
  for (const t of todo) {
    const ts = Math.floor(Date.parse(t.ts) / 1000), pool = pools[t.token];
    const c = (cache[t.token] ||= []);
    let win = c.find((w) => w.from <= ts - 60 && ts + 120 <= w.to);
    if (!win) {
      const before = Math.min(nowSec, ts + 900);
      let ks;
      try { ks = await minutes(pool, t.token, "minute", before); }
      catch { ks = []; cfg.log("Minute prices unavailable. Checking fallback eligibility."); }
      win = { from: ks.length ? Math.min(...ks.map((k) => k[0])) : before, to: before, ks };
      c.push(win);
    }
    const px = checkPrice(t.side, +t.price, ts, win.ks);
    if (px == null && nowSec - ts < 86400) continue;            // try again next hour
    let official = px;
    if (px == null) {
      // Oldest first. One history request per token even during a prolonged minute outage.
      const hour = Math.floor(ts / 3600) * 3600;
      if (!hourly.has(t.token)) {
        try {
          const series = await hours([t.token], pools, hour - 86400, cfg.log);
          hourly.set(t.token, series[t.token]);
        } catch { hourly.set(t.token, null); cfg.log("Hourly prices unavailable. Leaving trades pending."); }
      }
      official = hourly.get(t.token)?.get(hour);
    }
    if (!Number.isFinite(official) || official <= 0) continue;
    await write(`league_trades?id=eq.${t.id}`, { method: "PATCH", body: { checked_price: official, checked_at: new Date().toISOString() }, prefer: "return=minimal" });
    changed++; if (official !== +t.price) adjusted++;
  }
  return { checked: changed, adjusted, waiting: todo.length - changed };
}

// A later sale depends on the earlier buy. Only replay each player’s verified prefix.
export function checkedPortfolios(trades) {
  const by = new Map();
  const pending = new Set();
  for (const t of trades) {
    if (!(+t.checked_price > 0) || !Number.isFinite(+t.checked_price)) pending.add(t.player);
    if (pending.has(t.player)) continue;
    if (!by.has(t.player)) by.set(t.player, []);
    by.get(t.player).push({ ts: Date.parse(t.ts) / 1000, token: t.token, side: t.side, amount: +t.amount, price: +t.checked_price });
  }
  return by;
}

async function scoreSeason(season, tokens, pools, nowSec) {
  const t0 = seasonStart(season), end = Math.min(nowSec, seasonEnd(season));
  const hourly = await hourlyUsd(tokens, pools, t0 - 86400 * 7, cfg.log);
  for (const tok of tokens) if (hourly[tok]) for (const h of [...hourly[tok].keys()]) if (h >= end) hourly[tok].delete(h);
  const trades = await sbAll(`league_trades?select=player,token,side,amount,checked_price,ts&season=eq.${season}&order=ts.asc,id.asc`);
  const players = await sbAll("league_players?select=id,name");
  const names = new Map(players.map((p) => [p.id, p.name]));
  const by = checkedPortfolios(trades);
  const rows = [], now = new Date().toISOString();
  for (const [player, ts] of by) {
    const s = scorePlayer(ts, hourly, end); if (!s || !names.has(player)) continue;
    rows.push({ season, player, name: names.get(player), equity: s.equity, return_pct: s.returnPct, max_dd_pct: s.maxDdPct, trades: s.trades, score: s.score, ranked: s.trades >= MIN_TRADES, is_bot: false, curve: s.curve, updated_at: now });
  }
  const b = benchmark(tokens, hourly, season, end);
  if (b) rows.push({ season, player: BENCH_ID, name: `Yardstick: hold all ${tokens.length}`, equity: b.equity, return_pct: b.returnPct, max_dd_pct: b.maxDdPct, trades: 0, score: b.score, ranked: false, is_bot: true, curve: b.curve, updated_at: now });
  // the robot: Autopilot's starting settings, from the official Trend Score record
  try {
    const syms = await sb("league_tokens?select=token,sym"), bySym = Object.fromEntries(syms.map((x) => [x.sym, x.token]));
    const sc = (await sbAll(`trend_score_log?select=day,sym,score&day=gte.${new Date((t0 - 7 * 86400) * 1000).toISOString().slice(0, 10)}&order=day.asc`)).map((r) => ({ token: bySym[r.sym], day: r.day, score: r.score })).filter((r) => r.token);
    const rt = robotTrades(hourly, sc, season, end);
    const r = rt.length ? scorePlayer(rt, hourly, end) : null;
    if (r && r.curve[0][0] > t0) r.curve.unshift([t0, START]);   // in cash from the 1st: the chart starts there
    const startH = Math.max(t0, Math.floor(end / 3600) * 3600 - 3600);
    rows.push({ season, player: ROBOT_ID, name: "Robot: Autopilot", equity: r ? r.equity : START, return_pct: r ? r.returnPct : 0, max_dd_pct: r ? r.maxDdPct : 0, trades: rt.length, score: r ? r.score : 0, ranked: false, is_bot: true, curve: r ? r.curve : [[t0, START], [startH, START]], updated_at: now });
  } catch (e) { cfg.log(`robot skipped: ${String(e.message || e).slice(0, 80)}`); }
  rankRows(rows); awardBadges(rows);
  for (let k = 0; k < rows.length; k += 500) await sb("league_standings?on_conflict=season,player", { method: "POST", body: rows.slice(k, k + 500), prefer: "resolution=merge-duplicates,return=minimal" });
  return rows.length;
}

// 💎 Supporters: League players (signed in with a wallet) whose wallet sent a tip worth $1 or more to the tip
// address (league_config.tip_address), in PLS or a league token / stablecoin. Read from the PulseChain explorer.
const SCAN = "https://api.scan.pulsechain.com/api/v2";
async function scanPages(path, maxPages = 5) {
  const out = []; let q = "";
  for (let i = 0; i < maxPages; i++) {
    const r = await fetch(`${SCAN}${path}${path.includes("?") ? "&" : "?"}${q}`); if (!r.ok) break;
    const j = await r.json(); out.push(...(j.items || []));
    if (!j.next_page_params) break;
    q = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return out;
}
export function tipsFrom(txs, transfers, wallets, usdOf) {
  const found = new Map();   // wallet -> earliest qualifying tip time
  const add = (from, usd, ts) => { const w = String(from || "").toLowerCase(); if (!wallets.has(w) || !(usd >= 1)) return; const t = Date.parse(ts) || Date.now(); if (!found.has(w) || t < found.get(w)) found.set(w, t); };
  for (const t of txs) if ((t.status === "ok" || t.result === "success") && t.value && t.value !== "0") add(t.from?.hash, (Number(BigInt(t.value) / 10n ** 12n) / 1e6) * usdOf(WPLS), t.timestamp);
  for (const x of transfers) {
    const tok = String(x.token?.address || x.token?.address_hash || "").toLowerCase(), dec = Number(x.total?.decimals ?? x.token?.decimals ?? 18);
    const amt = Number(x.total?.value || 0) / 10 ** dec;
    add(x.from?.hash, amt * (REAL_STABLES.has(tok) ? 1 : usdOf(tok)), x.timestamp);
  }
  return found;
}
async function markSupporters(tokens, pools, nowSec) {
  const tip = (await sb("league_config?select=value&key=eq.tip_address"))[0]?.value;
  if (!tip || !/^0x[0-9a-fA-F]{40}$/.test(tip)) return 0;
  const players = await sbAll("league_players?select=id,wallet&wallet=not.is.null&supporter_since=is.null");
  if (!players.length) return 0;
  const byWallet = new Map(players.map((p) => [p.wallet.toLowerCase(), p.id]));
  const hourly = await hourlyUsd(tokens, pools, nowSec - 2 * 86400);
  const usdOf = (t) => { const m = hourly[t]; if (!m || !m.size) return 0; return m.get(Math.max(...m.keys())); };
  const found = tipsFrom(await scanPages(`/addresses/${tip}/transactions?filter=to`), await scanPages(`/addresses/${tip}/token-transfers?type=ERC-20&filter=to`), byWallet, usdOf);
  for (const [w, t] of found) await sb(`league_players?id=eq.${byWallet.get(w)}`, { method: "PATCH", body: { supporter_since: new Date(t).toISOString() }, prefer: "return=minimal" });
  return found.size;
}

// opts: { url, key, log }. Runs one full scoring pass. Called hourly by Supabase (index.ts) or by Node (alerts/league-score.js).
async function main(opts = {}) {
  Object.assign(cfg, opts);
  if (!cfg.url || !cfg.key) { cfg.log("League not set up (Supabase address / key missing): nothing to do."); return; }
  const nowSec = Math.floor(Date.now() / 1000);
  const toks = await sb("league_tokens?select=token,pool");
  const pools = Object.fromEntries(toks.map((t) => [t.token, t.pool])), tokens = toks.map((t) => t.token);
  const c = await checkNewTrades(pools, nowSec);
  cfg.log(`Checked ${c.checked} trade prices (${c.adjusted} adjusted using market data, ${c.waiting} waiting for data).`);
  const seasons = [seasonOf(nowSec)];
  if (nowSec - seasonStart(seasons[0]) < 2 * 86400) seasons.push(seasonOf(seasonStart(seasons[0]) - 1));   // finish last month's table
  for (const s of seasons) cfg.log(`Season ${s}: ${await scoreSeason(s, tokens, pools, nowSec)} rows on the leaderboard.`);
  try { const n = await markSupporters(tokens, pools, nowSec); if (n) cfg.log(`💎 ${n} new supporter${n === 1 ? "" : "s"}`); }
  catch (e) { cfg.log(`supporter check skipped: ${String(e.message || e).slice(0, 80)}`); }
}

export { robotTrades, ROBOT, ROBOT_ID, BENCH_ID, checkPrice, scorePlayer, benchmark, rankRows, awardBadges, seasonOf, seasonStart, seasonEnd, START, COST, main, hourlyUsd as _hourlyUsd };
