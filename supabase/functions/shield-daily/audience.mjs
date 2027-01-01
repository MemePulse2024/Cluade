// Alert delivery only. Reuse the common push, Telegram and quiet-hour path.
import { inBatches, SEND_AT_ONCE, loadVapid, notifyDevice } from "./notify.mjs";

// Page by the unique device id rather than offsets. Changing subscriptions on
// earlier pages must not move the next device back or send to the same id twice.
export async function shieldAudience(rest, kind, player) {
  if (!["daily", "headsup", "autopilot"].includes(kind) || (kind === "autopilot" && !player)) {
    throw Error("Missing notification audience");
  }
  const filter = kind === "autopilot" ? "league_player=eq." + encodeURIComponent(player) : "shield_alerts=is.true";
  const path = "alert_devices?select=*&" + filter + "&or=(push_endpoint.not.is.null,tg_chat_id.not.is.null)&order=id.asc&limit=1000";
  const devices = [];
  let cursor = "";
  for (;;) {
    const rows = await rest(path + (cursor ? "&id=gt." + encodeURIComponent(cursor) : ""));
    if (!Array.isArray(rows)) throw Error("Incomplete notification audience");
    for (const d of rows) {
      if (typeof d.id !== "string" || d.id <= cursor) throw Error("Unordered notification audience");
      cursor = d.id;
      if (!(d.tg_chat_id || d.push_endpoint)) continue;
      if (kind === "autopilot" ? d.league_player !== player : !d.shield_alerts) continue;
      if (kind === "daily" || d.prefs?.[kind] !== false) devices.push(d);
    }
    if (rows.length < 1000) return devices;
  }
}

export async function notifyShieldAudience(rest, kind, msg, tg, log, player = null, send = notifyDevice) {
  // Complete every read before starting any sends. A failed page must not
  // partially deliver an alert and then repeat those deliveries on retry.
  const devices = await shieldAudience(rest, kind, player);
  const vapid = devices.some(d => d.push_endpoint) ? await loadVapid(rest) : null;
  let accepted = 0, held = 0;
  const told = new Map();   // one Telegram chat linked from two devices gets it once
  await inBatches(devices, SEND_AT_ONCE, async dev => {
    const how = await send(rest, dev, msg, vapid, tg, log, told);
    if (how.includes("held")) held++;
    else if (how.length) accepted++;
  });
  return { accepted, held, eligible: devices.length };
}
