// =========================================================================
// 1b. ICONS: Garage369's own icon set (line icons in the logo's cyan → orange → red), used instead of emoji.
// The set is added to the page once as an SVG "sprite"; anything can then show an icon with
//   <svg class="ico"><use href="#i-NAME"></use></svg>   (static HTML)   or   ico('NAME')   (from JavaScript).
// =========================================================================
const PS_ICONS = {
  // tools
  backtest: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 3.5v4h4"/><path d="M10 8.8l5 3.2-5 3.2z" class="f"/>',
  league: '<path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 5.5H4.5v1a3 3 0 0 0 3 3M16.5 5.5h3v1a3 3 0 0 1-3 3"/><path d="M12 13v3.5M8.5 20h7M9.5 16.5h5V20h-5z"/>',
  wallet: '<path d="M3.5 7.5h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.5 7.5 15 4.5v3"/><path d="M15.5 12h5v3.5h-5a1.75 1.75 0 0 1 0-3.5z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/><path d="M9 11.5h1.4l1-2 1.6 4 1-2H15"/>',
  bellOff: '<path d="M6 16.5V11a6 6 0 0 1 9.6-4.8M18 10.5v6l1.5 1.5h-15"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0M4 4l16 16"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M8 13.5l2.6-2.6 2 2 3.4-3.6"/><path d="M14 9.3h2v2"/>',
  record: '<path d="M6 3.5h8.5l3.5 3.5v13.5H6z"/><path d="M14.5 3.5V7H18"/><path d="M8.5 17l2.3-3 2 1.6 2.7-3.6"/>',
  check: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3l4.7 4.7"/><path d="M7.8 10.6l1.9 1.9 3.4-3.6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  hex: '<path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/><path d="M12 7.5l4 2.3v4.4l-4 2.3-4-2.3V9.8z" class="f"/>',
  trades: '<path d="M7 4v16M17 6v12"/><path d="M5 8h4v7H5zM15 9h4v5h-4z"/><path d="M11 20l2-2 2 2"/>',
  track: '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5 7 21l5-2.5 5 2.5-1.5-7.5"/><path d="M9.8 9.2l1.5 1.5 3-3"/>',
  radar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l5.5-5.5"/><circle cx="15.5" cy="9.5" r="1.2" class="f"/>',
  strength: '<path d="M5 20V13M10 20V9M15 20v-5M20 20V5"/><path d="M3.5 20.5h17"/>',
  report: '<path d="M8 4.5H6.5a1.5 1.5 0 0 0-1.5 1.5v14a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H16"/><path d="M8.5 3h7v3h-7z"/><path d="M8.5 13l2.2 2.2 4.6-4.7"/>',
  duel: '<path d="M4 4l9 9M4 4h4M4 4v4"/><path d="M20 4l-9 9M20 4h-4M20 4v4"/><path d="M7 17l-3 3M17 17l3 3M8.5 15.5l-2-2M15.5 15.5l2-2"/>',
  whale: '<path d="M3 13.5c.6 3.8 4.2 6 8.8 6 5.2 0 8.7-3.3 8.7-7.6 0-1.2-1.1-1.5-2-.9l-1.6 1.2c-.9-3.2-3.7-5-7-5-3.7 0-6.7 2.7-6.9 6.3z"/><path d="M20.5 12l1.5-2.5"/><path d="M8 6V3.5M6 4.5 8 6l2-1.5"/><circle cx="8.5" cy="12.5" r=".9" class="f"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><circle cx="12" cy="17" r="1.4" class="f"/>',
  flow: '<path d="M7 20V5M3.5 8.5 7 5l3.5 3.5"/><path d="M17 4v15M13.5 15.5 17 19l3.5-3.5"/>',
  position: '<path d="M6 21V4"/><path d="M6 4.5h11l-2.5 3.5 2.5 3.5H6"/>',
  tokens: '<ellipse cx="10" cy="6.5" rx="6" ry="2.5"/><path d="M4 6.5v4c0 1.4 2.7 2.5 6 2.5M16 6.5v2.3"/><ellipse cx="14" cy="14" rx="6" ry="2.5"/><path d="M8 14v3.5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V14"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  share: '<path d="M12 15V3.5M8 7.5l4-4 4 4"/><path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.1a4.3 4.3 0 0 1 7.5 2.7C19.5 15.4 12 20 12 20z"/><path d="M7.3 11.5h2.2l1-2 2 4 1-2h3.2"/>',
  bolt: '<path d="M13.5 2.5 5 13.5h6.5L10.5 21.5 19 10.5h-6.5z"/>',
  autopilot: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 14.2v6.3M10 11.2 4 9.5M14 11.2l6-1.7"/>',
  telegram: '<path d="M20.5 4 3 11.2l5.8 2.1L18 7l-7 7.6.2 5.4 3-3.6 4.5 3.3z"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/><circle cx="16.5" cy="5.5" r="2.2" class="f"/>',
  log: '<path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  book: '<path d="M4 5.5A2 2 0 0 1 6 3.5h5.5v15H6a2 2 0 0 0-2 2z"/><path d="M20 5.5a2 2 0 0 0-2-2h-5.5v15H18a2 2 0 0 1 2 2z"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7"/><circle cx="12" cy="17" r=".9" class="f"/>',
  install: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5"/><path d="M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  backup: '<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6"/><path d="M5 12v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6"/>',
  lab: '<path d="M9.5 3.5h5M10.5 3.5v6L5 19a1.5 1.5 0 0 0 1.3 2.2h11.4A1.5 1.5 0 0 0 19 19l-5.5-9.5v-6"/><path d="M7.5 15h9"/>',
  terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M7 8v8M12 7v6M17 10v7"/><path d="M5.8 10h2.4v4H5.8zM10.8 8.5h2.4v3h-2.4zM15.8 12h2.4v3h-2.4z" class="f"/>',
  key: '<circle cx="8" cy="15" r="4.5"/><path d="M11.3 11.7 20 3M16.5 6.5l2.5 2.5M14 9l2 2"/>',
  free: '<path d="M3.5 12.5V5a1.5 1.5 0 0 1 1.5-1.5h7.5l8 8a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8.5" cy="8.5" r="1.5" class="f"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4" class="f"/>',
  pulse: '<path d="M2.5 12.5h4l2-5 3.5 10 2.5-7 1.5 2h5.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3l4.7 4.7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  text: '<path d="M2.5 19 8.5 5l6 14M4.6 14.2h7.8"/><path d="m14.5 19 3.5-8.5 3.5 8.5M15.7 16.2h4.6"/>',
};
// The "Night Run" street look (css/look-street.css) swaps in racing versions of a few icons.
const PS_ICONS_STREET = {
  league: '<path d="M5 21V3.5"/><path d="M5 4h13.5l-2.6 4.5 2.6 4.5H5"/><path class="f" d="M8.2 4h3.2v3H8.2zM11.4 7h3.2v3h-3.2zM5 7h3.2v3H5zM8.2 10h3.2v3H8.2z"/>',
  backtest: '<circle cx="12" cy="13.5" r="7.5"/><path d="M10 2.5h4M12 2.5V6M18.4 6.6l1.6-1.6"/><path d="M12 13.5l3.2-3.2"/><circle cx="12" cy="13.5" r="1.2" class="f"/>',
  strength: '<path d="M2.5 20.5h19"/><path d="M9.2 20.5V7h5.6v13.5M3.8 20.5V11.5h5.4M14.8 20.5V14h5.4v6.5"/><path d="M12 9.6v2.6" />',
};
function psIconSprite() {
  if (document.getElementById('ps-icon-sprite')) return;
  const set = document.documentElement.classList.contains('look-street') ? { ...PS_ICONS, ...PS_ICONS_STREET } : PS_ICONS;
  const sym = Object.entries(set).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('');
  const wrap = document.createElement('div');
  wrap.innerHTML = `<svg id="ps-icon-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">
    <defs><linearGradient id="ps-ig" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#19e6ff"/><stop offset=".55" stop-color="#ff7a1a"/><stop offset="1" stop-color="#ff2a3d"/></linearGradient></defs>${sym}</svg>`;
  document.body.prepend(wrap.firstElementChild);
}
// An icon as HTML. cls: extra classes ("ico-w" = plain white, "ico-lg" = larger).
const ico = (name, cls = '') => `<svg class="ico ${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
if (typeof document !== 'undefined') { if (document.body) psIconSprite(); else document.addEventListener('DOMContentLoaded', psIconSprite); }
if (typeof module !== 'undefined') module.exports = { PS_ICONS, PS_ICONS_STREET };
