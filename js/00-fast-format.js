// =========================================================================
// 0. FAST NUMBER & DATE FORMATTING
//    n.toLocaleString(...) and date.toLocaleDateString(...) build a brand-new formatter on every call,
//    which is surprisingly slow; the app calls them hundreds of times per update (prices, dates, chart labels).
//    This keeps one formatter per style and reuses it. The text produced is exactly the same.
// =========================================================================
(function () {
  if (typeof Intl === 'undefined') return;
  const cache = new Map();
  const fmt = (kind, loc, opt, make) => {
    const k = kind + '|' + (Array.isArray(loc) ? loc.join(',') : String(loc == null ? '' : loc)) + '|' + (opt ? JSON.stringify(opt) : '');
    let f = cache.get(k);
    if (!f) { f = make(); if (cache.size < 300) cache.set(k, f); }
    return f;
  };
  const has = (o, keys) => !!o && keys.some(k => o[k] !== undefined);
  const DATE = ['weekday', 'era', 'year', 'month', 'day', 'dateStyle'], TIME = ['hour', 'minute', 'second', 'dayPeriod', 'fractionalSecondDigits', 'timeStyle'];

  const numTLS = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function (loc, opt) {
    try { return fmt('n', loc, opt, () => new Intl.NumberFormat(loc, opt)).format(this); } catch (e) { return numTLS.call(this, loc, opt); }
  };
  const dateTLDS = Date.prototype.toLocaleDateString;
  Date.prototype.toLocaleDateString = function (loc, opt) {
    // same defaults as the browser: no date fields asked for = numeric date; time fields asked for = let the browser do it
    if (has(opt, TIME) || (opt && !has(opt, DATE) && Object.keys(opt).some(k => k !== 'timeZone'))) return dateTLDS.call(this, loc, opt);
    try { return fmt('d', loc, opt, () => new Intl.DateTimeFormat(loc, opt)).format(this); } catch (e) { return dateTLDS.call(this, loc, opt); }
  };
  const dateTLTS = Date.prototype.toLocaleTimeString;
  Date.prototype.toLocaleTimeString = function (loc, opt) {
    if (!has(opt, TIME) || has(opt, DATE)) return dateTLTS.call(this, loc, opt);   // the browser's own defaults
    try { return fmt('t', loc, opt, () => new Intl.DateTimeFormat(loc, opt)).format(this); } catch (e) { return dateTLTS.call(this, loc, opt); }
  };
})();

// iPhones and iPads on iOS 15 and older have no AbortSignal.timeout: every request that sets a time limit would fail before it was sent.
if (typeof AbortSignal !== 'undefined' && typeof AbortController !== 'undefined' && !AbortSignal.timeout) {
  AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
}
if (!Array.prototype.at) Object.defineProperty(Array.prototype, 'at', { configurable: true, writable: true, value(i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; } });
