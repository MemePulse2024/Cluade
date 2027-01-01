// =========================================================================
// 7b+. SHARED BRAIN: one AI that learns from everyone.
//   • After each training run, a device shares its champion rule (and its unseen-data score) with Garage369's server.
//   • Every device starts its next round from the community's best rules for that pair and timeframe, so the whole
//     network improves together instead of every phone starting from zero.
//   • A shared rule never skips the test: it only joins the search for the final champion, and the unseen-data scores
//     are always this device's own. A fake or lucky upload just loses.
//   • Nothing personal: the device id is random (the server keeps only its fingerprint).
// =========================================================================
const SB_DEVICE_KEY = 'pulsesignal_brain_device';
const SB_ENGINE = 9;                       // only share/use rules from the current engine
const sbrain = { byPk: {}, at: 0, loading: null, summary: null, sumAt: 0, shared: 0, used: 0 };
function sbDevice() {
  let d = null; try { d = localStorage.getItem(SB_DEVICE_KEY); } catch (_) {}
  if (!d || d.length < 16) { d = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(SB_DEVICE_KEY, d); } catch (_) {} }
  return d;
}
const sbOn = () => typeof LEAGUE_URL !== 'undefined' && !!LEAGUE_URL;
async function sbFetch(path, opts = {}) {
  const r = await fetch(`${LEAGUE_URL}/rest/v1/${path}`, { signal: AbortSignal.timeout(20000), ...opts, headers: { apikey: LEAGUE_KEY, 'content-type': 'application/json', ...(opts.headers || {}) } });
  const t = await r.text(); const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error((j && j.message) || `shared brain ${r.status}`);
  return j;
}
// The community's best rules for the current quote currency (refreshed every 30 minutes).
function sbPull(force) {
  if (!sbOn()) return Promise.resolve();
  if (sbrain.loading) return sbrain.loading;
  if (!force && Date.now() - sbrain.at < 30 * 60e3) return Promise.resolve();
  const q = state.tradeCurrency.toLowerCase();
  sbrain.loading = (async () => {
    try {
      const rows = await sbFetch(`brain_models?select=pk,gkey,genome,rule,engine,exp_r,pf,n,confirms&pk=like.*${q}*&engine=eq.${SB_ENGINE}&order=exp_r.desc&limit=600`);
      const by = {};
      for (const r of rows || []) {
        if (parsePk(r.pk).qLow !== q || !r.genome || !btValidGenome(r.genome)) continue;
        (by[r.pk] = by[r.pk] || []).push(r);
      }
      sbrain.byPk = by; sbrain.at = Date.now();
    } catch (_) {} finally { sbrain.loading = null; }
  })();
  return sbrain.loading;
}
// Rules from the shared brain to try alongside this device's own, for one pair/timeframe.
function sbSeedsFor(pk) {
  return (sbrain.byPk[pk] || []).slice(0, 6).map(r => ({ ...r.genome }));
}
// Share this device's champion (only when it has enough unseen-data trades behind it).
// Test browsers and local copies never add to it: they were most of the "devices" it counted.
const sbTest = () => typeof navigator !== 'undefined' && navigator.webdriver === true || typeof location !== 'undefined' && (/^(localhost|127\.|0\.0\.0\.0)/.test(location.hostname) || location.protocol === 'file:');
function sbShare(pk, b) {
  if (!sbOn() || sbTest() || !b || !b.genome || !b.stats || b.stats.n < 6 || (b.engine || 0) !== SB_ENGINE) return;
  const last = (sbrain.sentAt ||= {})[pk] || 0;
  if (Date.now() - last < 3600e3) return;            // the server takes one per pair per hour from each device
  sbrain.sentAt[pk] = Date.now();
  sbFetch('rpc/brain_submit', { method: 'POST', body: JSON.stringify({ p_device: sbDevice(), p_pk: pk, p_gkey: btKey(b.genome), p_genome: b.genome,
    p_m: { expR: b.oos.expR, pf: b.oos.pf, n: b.stats.n, pEdge: b.stats.pEdge, engine: b.engine } }) })
    .then(j => { if (j && j.ok) { sbrain.shared++; sbrain.sumAt = 0; } }).catch(() => {});
}
async function sbSummary() {
  if (!sbOn() || Date.now() - sbrain.sumAt < 10 * 60e3) return sbrain.summary;
  sbrain.sumAt = Date.now();
  try { sbrain.summary = await sbFetch('rpc/brain_summary', { method: 'POST', body: '{}' }); } catch (_) {}
  return sbrain.summary;
}
// Did this pair's current champion come from the shared brain? (it won the final search against this device's own)
const sbIsShared = (pk, g) => !!g && (sbrain.byPk[pk] || []).some(r => r.gkey === btKey(g));
function bindSharedBrain() {
  if (!sbOn()) return;
  sbDevice();
  // Only the learner and its report use these, and the main view has neither: nothing is asked for there (setTimeout: the view isn't known yet)
  setTimeout(() => { if (!lightView()) sbWake(); }, 0);
  setInterval(() => { if (!document.hidden && !lightView()) { sbPull(); sbSummary(); } }, 10 * 60e3);
}
function sbWake() {
  if (!sbOn()) return;
  sbPull(); sbSummary().then(() => { try { renderProgress(); } catch (_) {} });
}
if (typeof module !== 'undefined') module.exports = { sbSeedsFor };
