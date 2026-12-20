// Finished Backtest Machine replays. The PNG is created entirely on this device.
function rpSecondResult(s) {
  const t = rpStats(s);
  return '<div class="rp-second-result"><b>B · ' + rpEsc(s.S.name) + ' · ' + rpPct(t.ret) +
    '</b><br>Ended with ' + rpAmt(t.value) + ' · worst drop ' + rpPct(t.maxDd) +
    '<br>Fees ' + rpAmt(t.fees) + ' · slippage ' + rpAmt(t.slip) + '</div>';
}

function rpCardSettings(s) {
  const labels = {n:'Average', p:'Period', confirm:'Confirm', regime:'Filter', trail:'Trail'};
  const parts = Object.entries(s.params).map(([key, v]) => (labels[key] || key) + ' ' + v);
  if (s.S.pair) parts.push('HEX / eHEX · reselect every 91 days');
  else if (s.S.split) parts.push('Strategy controls trade size');
  else {
    const z = s.cfg.sizing || {mode:'all'}, mode = RP_SIZING[z.mode];
    parts.push(z.mode === 'fixed' ? z.pct + '% per trade' : mode.name + (mode.dyn && z.adjust ? ' (adjusting)' : ''));
    if (s.cfg.stopPct) parts.push('Stop ' + s.cfg.stopPct + '%');
    if (s.cfg.tpPct) parts.push('Target ' + s.cfg.tpPct + '%');
  }
  return parts.join('  ·  ');
}

function rpCardCanvas(s, second) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  const sims = second ? [s, second] : [s], a = rpStats(s);
  canvas.width = 1080;
  canvas.height = 570 + sims.length * 260;
  const cyan = '#19e6ff', white = '#f4f8ff', muted = '#adc1db';
  const rect = (x,y,w,h,color) => { g.fillStyle = color; g.fillRect(x,y,w,h); };
  function write(txt,y,size,color=white,x=60,width=960,right=false) {
    g.fillStyle = color;
    g.font = (size >= 34 ? 'bold ' : '') + size + 'px system-ui, sans-serif';
    g.textAlign = right ? 'right' : 'left';
    g.fillText(txt,x,y,width);
  }
  const date = i => new Date(s.b.t[i]*1000).toISOString().slice(0,16).replace('T',' ');
  rect(0,0,1080,canvas.height,'#080f20');
  rect(0,0,1080,9,cyan);
  write(PUBLIC_LAUNCH ? 'Garage369' : 'PulseChain',78,38,cyan);
  write('BACKTEST MACHINE',78,26,muted,1020,470,true);
  write(rp.sym + ' / ' + a.unit.toUpperCase() + '   ·   ' + rp.cfg.tf + ' candles',164,57);
  write(date(s.start) + '   →   ' + date(s.i) + ' UTC',219,32,muted);
  write('Starting balance    ' + rpAmt(a.startBal),278,34);
  let y = 314;
  sims.forEach((sim,i) => {
    const t = rpStats(sim), color = i ? '#ffba52' : cyan;
    rect(48,y,984,238,'#111f36');
    rect(48,y,6,238,color);
    write((i ? 'B' : 'A') + '    ' + sim.S.name, y+49,35,color,82,916);
    write(rpCardSettings(sim),y+94,27,muted,82,916);
    write(rpPct(t.ret),y+161,56,white,82,400);
    write(rpAmt(t.value),y+161,42,white,998,488,true);
    write('Worst drop ' + rpPct(t.maxDd) + '    ·    Fees + slippage paid ' + rpAmt(t.fees+t.slip),y+211,27,muted,82,916);
    y += 260;
  });
  write('Hold ' + rp.sym + '    ' + rpPct(a.bh),y+54,40,white,60,490);
  write(rpAmt(a.bhValue),y+54,40,white,1020,445,true);
  rect(60,y+99,960,2,'#263859');
  write('Pretend money, past prices',y+164,38,cyan);
  write('Simulated returns include estimated exit costs. Future results can differ.',y+214,27,muted);
  return canvas;
}

async function rpExportCard(action) {
  if (!rp.sim?.done) return;
  const status = $('rp-export-status'), name = 'replay-' + rp.sym + '-' + rp.cfg.tf + '.png';
  try {
    const blob = await new Promise(resolve => rpCardCanvas(rp.sim, rp.second).toBlob(resolve,'image/png'));
    if (!blob) throw Error('PNG unavailable');
    if (action === 'share' && navigator.share && window.File) {
      try {
        const data = {files:[new File([blob],name,{type:'image/png'})]};
        if (navigator.canShare?.(data)) {
          await navigator.share(data);
          status.textContent = 'Shared.';
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') { status.textContent = 'Sharing cancelled.'; return; }
      }
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),60000);
    status.textContent = action === 'share' ? 'Direct sharing unavailable. Share the PNG from Downloads.' : 'PNG download requested.';
  } catch {
    status.textContent = 'Could not save the image. Try taking a screenshot of your result.';
  }
}
