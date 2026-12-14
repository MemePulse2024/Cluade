// Daily Trend Shield check -> Telegram. Runs on GitHub Actions (free) shortly after each UTC day closes:
// .github/workflows/trend-shield-telegram.yml. Uses the app's own Trend Shield maths (js/13b-trend-shield.js).
//
// Settings (GitHub repo -> Settings -> Secrets and variables -> Actions):
//   TELEGRAM_BOT_TOKEN  secret: from @BotFather
//   TELEGRAM_CHAT_ID    secret: where to send (run the workflow once without it: the log lists the chat ids)
//   SHIELD_DAILY        variable, optional: "1" = also send a summary every day, not only when something flips
//   SHIELD_LOG          set by the workflow: path of the public live record (track/shield-log.json on the website),
//                       which gets one entry per day: each token's reading and closing price
// Locally:  node alerts/shield-telegram.js   (prints the message; sends only if the two secrets are set)
const { shieldCompute } = require("../js/13b-trend-shield.js");

const SG = ["https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsex", "https://graph.pulsechain.com/subgraphs/name/pulsechain/pulsexv2"];
const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";
const STABLES = new Set(["0xefd766ccb38eaf1dfd701853bfce31359239f305", "0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07", "0x6b175474e89094c44da98b954eedeac495271d0f", "0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f"]);
// The app's core tokens and the PulseX pool used for each (same as js/01-state.js)
const TOKENS = [
  { sym: "PLS", token: WPLS, pool: "0xe56043671df55de5cdf8459710433c10324de0ae" },
  { sym: "PLSX", token: "0x95b303987a60c71504d99aa1b13b4da07b0790ab", pool: "0x1b45b9148791d3a104184cd5dfe5ce57193a3ee9" },
  { sym: "HEX", token: "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39", pool: "0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65" },
  { sym: "INC", token: "0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d", pool: "0xf808bb6265e9ca27002c0a04562bf50d4fe37eaa" },
  { sym: "eHEX", token: "0x57fde0a71132198bbec939b98976993d8d89d225", pool: "0xf0ea3efe42c11c8819948ec2d3179f4084863d3f" },
  { sym: "PRVX", token: "0xf6f8db0aba00007681f8faf16a0fda1c9b030b11", pool: "0x7f681a5ad615238357ba148c281e2eaefd2de55a" },
];
const SITE = "https://memepulse2024.github.io/Cluade/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gql(url, query) {
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) });
      const j = await r.json();
      if (j.errors) throw new Error(j.errors[0].message);
      return j.data;
    } catch (e) { if (i === 4) throw e; await sleep(2000 * (i + 1)); }
  }
}
// daily closing price of `token` in the pool's other token, from PulseX day snapshots
async function dailyPrices({ token, pool }) {
  let info = null;
  for (const url of SG) {
    const d = await gql(url, `{ pair(id:"${pool}") { token0 { id } token1 { id } } }`).catch(() => null);
    if (d && d.pair) { info = { url, t0: d.pair.token0.id, t1: d.pair.token1.id }; break; }
  }
  if (!info) throw new Error("pool not found " + pool);
  const isT0 = info.t0 === token, rows = [];
  let from = 0;
  for (;;) {
    const d = await gql(info.url, `{ p: pairDayDatas(first: 1000, orderBy: date, orderDirection: asc, where: { pairAddress: "${pool}", date_gt: ${from} }) { date reserve0 reserve1 } }`);
    for (const x of d.p) if (+x.reserve0 > 0 && +x.reserve1 > 0) rows.push({ day: Math.floor(+x.date / 86400), p: isT0 ? x.reserve1 / x.reserve0 : x.reserve0 / x.reserve1 });
    if (d.p.length < 1000) break;
    from = +d.p[d.p.length - 1].date;
  }
  return { other: isT0 ? info.t1 : info.t0, rows };
}

async function telegram(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}

(async () => {
  const today = Math.floor(Date.now() / 86400000);              // only completed days count
  const plsDays = await dailyPrices(TOKENS[0]);
  const plsUsd = new Map(plsDays.rows.map((x) => [x.day, x.p]));
  const lines = [], flips = [], record = {};
  for (const t of TOKENS) {
    try {
      const src = t.sym === "PLS" ? plsDays : await dailyPrices(t);
      let lastPls = null;
      const days = [];
      for (const x of src.rows) {
        if (x.day >= today) continue;
        if (plsUsd.has(x.day)) lastPls = plsUsd.get(x.day);
        const usd = t.sym === "PLS" || STABLES.has(src.other) ? x.p : src.other === WPLS && lastPls ? x.p * lastPls : null;
        if (usd > 0) days.push({ time: x.day * 86400, close: usd });
      }
      const now = shieldCompute(days), before = shieldCompute(days.slice(0, -1));
      if (!now.ready) { lines.push(`${t.sym}: too new (needs 160 days, has ${now.n})`); continue; }
      record[t.sym] = { on: now.on, N: now.N, close: now.close, line: now.line };
      const word = now.on ? "▲ Uptrend" : "▼ Downtrend";
      const away = ((now.close / now.line - 1) * 100).toFixed(0);
      lines.push(`${t.sym}: ${word} (${now.N}-day avg, ${away > 0 ? "+" : ""}${away}% from the line)`);
      if (before.ready && before.on !== now.on)
        flips.push(now.on ? `▲ <b>${t.sym}</b> turned UP: closed above its ${now.N}-day average. Holding is fine again.` : `▼ <b>${t.sym}</b> turned DOWN: closed below its ${now.N}-day average. The tested rule says sit in stablecoins.`);
    } catch (e) {
      lines.push(`${t.sym}: no data today (${e.message.slice(0, 60)})`);
    }
  }
  const date = new Date((today - 1) * 86400000).toUTCString().slice(5, 16);
  if (process.env.SHIELD_LOG) {
    // the public live record: one entry per completed day, written once and never rewritten
    const fs = require("node:fs"), path = require("node:path");
    const f = process.env.SHIELD_LOG;
    let log = { about: "Trend Shield live record: each day's reading (on = uptrend, hold the token; off = downtrend, stablecoins) and USD close, saved after the daily close. Written by .github/workflows/trend-shield-telegram.yml.", days: {} };
    try { log = JSON.parse(fs.readFileSync(f, "utf8")); } catch (_) {}
    const key = new Date((today - 1) * 86400000).toISOString().slice(0, 10);
    if (!log.days[key] && Object.keys(record).length) {
      log.days[key] = record;
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, JSON.stringify(log, null, 1) + "\n");
      console.log(`Live record: saved ${key} (${Object.keys(log.days).length} days so far).`);
    } else console.log(`Live record: ${key} already saved.`);
  }
  const daily = process.env.SHIELD_DAILY === "1";
  const text = [
    `🛡️ <b>Trend Shield</b> · daily close ${date}`,
    ...(flips.length ? ["", ...flips] : daily ? ["", "No changes today."] : []),
    "", ...lines,
    "", `<i>Information, not financial advice.</i> ${SITE}`,
  ].join("\n");
  console.log(text.replace(/<\/?[bi]>/g, ""));

  if (!flips.length && !daily) { console.log("\nNo flips today: nothing sent."); return; }
  if (!process.env.TELEGRAM_BOT_TOKEN) { console.log("\nTELEGRAM_BOT_TOKEN not set: not sending."); return; }
  if (!process.env.TELEGRAM_CHAT_ID) {
    // help with setup: list the chats that have messaged the bot
    const ups = await telegram("getUpdates", {});
    const chats = [...new Map(ups.map((u) => (u.message || u.channel_post || u.my_chat_member || {}).chat).filter(Boolean).map((c) => [c.id, c])).values()];
    console.log("\nTELEGRAM_CHAT_ID not set. Chats that have messaged your bot:", chats.length ? chats.map((c) => `${c.id} (${c.title || c.username || c.first_name || c.type})`).join(", ") : "none yet: send your bot a message first, then run this again.");
    return;
  }
  await telegram("sendMessage", { chat_id: process.env.TELEGRAM_CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true });
  console.log("\nSent to Telegram.");
})().catch((e) => { console.error(e); process.exit(1); });
