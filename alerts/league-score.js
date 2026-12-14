// Paper League scorer. Runs hourly on GitHub Actions (.github/workflows/league-score.yml).
//  1. Checks every new trade's price against what really traded on PulseX in that minute (GeckoTerminal
//     minute candles). A price inside that minute's range (±1.5%) stands; anything else is replaced by the
//     minute's WORST price for the player (the high for a buy, the low for a sell). Faking or using a stale
//     price can only hurt you.
//  2. Rebuilds every player's pretend portfolio from the checked prices, marks it hourly, and writes the
//     leaderboard: return after costs, the worst drop along the way, and score = return − ½ × worst drop.
//
// Settings (GitHub repo → Settings → Secrets and variables → Actions):
//   SUPABASE_URL          variable: https://<project>.supabase.co
//   SUPABASE_SERVICE_KEY  secret:   the project's secret key (sb_secret_…) or legacy service_role key. Never put it in the website.
// Locally: SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node alerts/league-score.js
const START = 10000, COST = 0.0059, TOL = 0.015, MIN_TRADES = 5, DD_WEIGHT = 0.5;
const BENCH_ID = "00000000-0000-0000-0000-00000000b0b0";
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
  if (claimed >= lo * (1 - TOL) && claimed <= hi * (1 + TOL)) return claimed;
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
  const first = Math.floor(trades[0].ts / 3600) * 3600;
  const lastHour = Math.floor(nowSec / 3600) * 3600 - 3600;   // last completed hour
  for (let h = first; h <= lastHour; h += 3600) {
    while (i < trades.length && trades[i].ts < h + 3600) {
      const t = trades[i++];
      lastPx[t.token] = t.price;
      if (t.side === "buy") { const usd = Math.min(t.amount, cash); if (usd <= 0) continue; cash -= usd; held[t.token] = (held[t.token] || 0) + usd * (1 - COST) / t.price; }
      else { const q = (held[t.token] || 0) * Math.min(1, t.amount); if (q <= 0) continue; held[t.token] -= q; cash += q * t.price * (1 - COST); }
    }
    const eq = value(h); peak = Math.max(peak, eq); maxDd = Math.max(maxDd, peak > 0 ? (peak - eq) / peak : 0);
  }
  while (i < trades.length) {                        // trades in the hour still running
    const t = trades[i++]; lastPx[t.token] = t.price;
    if (t.side === "buy") { const usd = Math.min(t.amount, cash); if (usd > 0) { cash -= usd; held[t.token] = (held[t.token] || 0) + usd * (1 - COST) / t.price; } }
    else { const q = (held[t.token] || 0) * Math.min(1, t.amount); if (q > 0) { held[t.token] -= q; cash += q * t.price * (1 - COST); } }
  }
  const equity = value(lastHour);
  peak = Math.max(peak, equity); maxDd = Math.max(maxDd, peak > 0 ? (peak - equity) / peak : 0);
  const ret = equity / START - 1;
  return { equity, returnPct: ret * 100, maxDdPct: maxDd * 100, trades: trades.length, score: (ret - DD_WEIGHT * maxDd) * 100 };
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

function rankRows(rows) {
  const ranked = rows.filter((r) => r.ranked && !r.is_bot).sort((a, b) => b.score - a.score || b.return_pct - a.return_pct);
  ranked.forEach((r, k) => { r.rank = k + 1; });
  rows.filter((r) => !r.ranked || r.is_bot).forEach((r) => { r.rank = null; });
  return rows;
}

// Badges (in standings.badges): gold/silver/bronze for the top 3, beat_yardstick, risk (best risk control:
// the smallest worst drop among ranked players who made money), steady (made money, never down 5% or more).
function awardBadges(rows) {
  const bench = rows.find((r) => r.is_bot), ranked = rows.filter((r) => r.ranked && !r.is_bot);
  for (const r of rows) r.badges = [];
  for (const r of ranked) {
    if (r.rank === 1) r.badges.push("gold"); else if (r.rank === 2) r.badges.push("silver"); else if (r.rank === 3) r.badges.push("bronze");
    if (bench && r.return_pct > bench.return_pct) r.badges.push("beat_yardstick");
    if (r.return_pct > 0 && r.max_dd_pct < 5) r.badges.push("steady");
  }
  const winners = ranked.filter((r) => r.return_pct > 0).sort((a, b) => a.max_dd_pct - b.max_dd_pct || b.return_pct - a.return_pct);
  if (winners[0]) winners[0].badges.push("risk");
  return rows;
}

// ---------- talking to Supabase and GeckoTerminal ----------
async function sb(path, { method = "GET", body, prefer } = {}) {
  const url = process.env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + path, key = process.env.SUPABASE_SERVICE_KEY;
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
    await sleep(r && r.status === 429 ? 20000 : 5000);
  }
}

async function checkNewTrades(pools, nowSec) {
  const todo = await sbAll(`league_trades?select=id,token,side,price,ts&checked_at=is.null&ts=lt.${new Date((nowSec - 180) * 1000).toISOString()}&order=ts.asc`);
  const cache = {}; let changed = 0, adjusted = 0;
  for (const t of todo) {
    const ts = Math.floor(Date.parse(t.ts) / 1000), pool = pools[t.token];
    const c = (cache[t.token] ||= []);
    let win = c.find((w) => w.from <= ts - 60 && ts + 120 <= w.to);
    if (!win) {
      const before = Math.min(nowSec, ts + 900);
      const ks = await gecko(pool, t.token, "minute", before);
      win = { from: ks.length ? Math.min(...ks.map((k) => k[0])) : before, to: before, ks };
      c.push(win);
    }
    const px = checkPrice(t.side, +t.price, ts, win.ks);
    if (px == null && nowSec - ts < 86400) continue;            // try again next hour
    const official = px ?? +t.price;
    await sb(`league_trades?id=eq.${t.id}`, { method: "PATCH", body: { checked_price: official, checked_at: new Date().toISOString() }, prefer: "return=minimal" });
    changed++; if (official !== +t.price) adjusted++;
  }
  return { checked: changed, adjusted, waiting: todo.length - changed };
}

async function scoreSeason(season, tokens, pools, nowSec) {
  const t0 = seasonStart(season), end = Math.min(nowSec, seasonEnd(season));
  const hourly = {};
  for (const tok of tokens) {
    const ks = await gecko(pools[tok], tok, "hour", end);
    hourly[tok] = new Map(ks.filter((k) => k[0] >= t0 - 86400 * 7).map((k) => [k[0], k[4]]));
  }
  const trades = await sbAll(`league_trades?select=player,token,side,amount,price,checked_price,ts&season=eq.${season}&order=ts.asc,id.asc`);
  const players = await sbAll("league_players?select=id,name");
  const names = new Map(players.map((p) => [p.id, p.name]));
  const by = new Map();
  for (const t of trades) {
    if (!by.has(t.player)) by.set(t.player, []);
    by.get(t.player).push({ ts: Date.parse(t.ts) / 1000, token: t.token, side: t.side, amount: +t.amount, price: +(t.checked_price ?? t.price) });
  }
  const rows = [], now = new Date().toISOString();
  for (const [player, ts] of by) {
    const s = scorePlayer(ts, hourly, end); if (!s || !names.has(player)) continue;
    rows.push({ season, player, name: names.get(player), equity: s.equity, return_pct: s.returnPct, max_dd_pct: s.maxDdPct, trades: s.trades, score: s.score, ranked: s.trades >= MIN_TRADES, is_bot: false, updated_at: now });
  }
  const b = benchmark(tokens, hourly, season, end);
  if (b) rows.push({ season, player: BENCH_ID, name: `Yardstick: hold all ${tokens.length}`, equity: b.equity, return_pct: b.returnPct, max_dd_pct: b.maxDdPct, trades: 0, score: b.score, ranked: false, is_bot: true, updated_at: now });
  rankRows(rows); awardBadges(rows);
  for (let k = 0; k < rows.length; k += 500) await sb("league_standings?on_conflict=season,player", { method: "POST", body: rows.slice(k, k + 500), prefer: "resolution=merge-duplicates,return=minimal" });
  return rows.length;
}

async function main() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) { console.log("League not set up (SUPABASE_URL / SUPABASE_SERVICE_KEY missing): nothing to do."); return; }
  const nowSec = Math.floor(Date.now() / 1000);
  const toks = await sb("league_tokens?select=token,pool");
  const pools = Object.fromEntries(toks.map((t) => [t.token, t.pool])), tokens = toks.map((t) => t.token);
  const c = await checkNewTrades(pools, nowSec);
  console.log(`Checked ${c.checked} trade prices (${c.adjusted} replaced by that minute's real worst price, ${c.waiting} waiting for data).`);
  const seasons = [seasonOf(nowSec)];
  if (nowSec - seasonStart(seasons[0]) < 2 * 86400) seasons.push(seasonOf(seasonStart(seasons[0]) - 1));   // finish last month's table
  for (const s of seasons) console.log(`Season ${s}: ${await scoreSeason(s, tokens, pools, nowSec)} rows on the leaderboard.`);
}

module.exports = { checkPrice, scorePlayer, benchmark, rankRows, awardBadges, seasonOf, seasonStart, seasonEnd, START, COST, main };
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
