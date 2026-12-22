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

// trust: the "Can you trust this result?" answer for each strategy, in the same order. Never left off the picture.
function rpCardCanvas(s, second, trust = []) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  const sims = second ? [s, second] : [s], a = rpStats(s);
  canvas.width = 1080;
  const rows = second ? 0 : (trust[0]?.lines.length || 0), extra = 104 + rows * 42;   // two strategies: the answer only, to keep it short
  canvas.height = 570 + sims.length * (260 + extra);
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
    rect(48,y,984,238+extra,'#111f36');
    rect(48,y,6,238+extra,color);
    write((i ? 'B' : 'A') + '    ' + sim.S.name, y+49,35,color,82,916);
    write(rpCardSettings(sim),y+94,27,muted,82,916);
    write(rpPct(t.ret),y+161,56,white,82,400);
    write(rpAmt(t.value),y+161,42,white,998,488,true);
    write('Worst drop ' + rpPct(t.maxDd) + '    ·    Fees + slippage paid ' + rpAmt(t.fees+t.slip),y+211,27,muted,82,916);
    const T = trust[i], tones = {win:'#00f59b', mixed:'#ffc35c', lose:'#ff6b93'};
    rect(82,y+232,916,2,'#263859');
    write('Can you trust it?',y+279,34,white,82,300);
    write(T ? T.title : 'Not checked',y+279,34,T ? tones[T.tone] : muted,998,590,true);
    write(T ? T.text : 'The checks could not run on this device.',y+319,27,muted,82,916);
    if (rows) T.lines.forEach((l,k) => {
      write({win:'✓', mixed:'~', lose:'✕'}[l.tone] || '–',y+363+k*42,30,tones[l.tone] || muted,82,30);
      write(RP_CHECKS[l.key][1],y+363+k*42,27,white,120,390);
      write(l.short,y+363+k*42,27,muted,998,470,true);
    });
    y += 260 + extra;
  });
  write('Hold ' + rp.sym + '    ' + rpPct(a.bh),y+54,40,white,60,490);
  write(rpAmt(a.bhValue),y+54,40,white,1020,445,true);
  rect(60,y+99,960,2,'#263859');
  write('Pretend money, past prices',y+164,38,cyan);
  write('Simulated returns include estimated exit costs. Future results can differ.',y+214,27,muted);
  return canvas;
}

async function rpExportCard(action) {
  if (!rp.sim?.done || rp.exporting) return;
  rp.exporting = true;
  const status = $('rp-export-status'), name = 'replay-' + rp.sym + '-' + rp.cfg.tf + '.png';
  try {
    const sims = rp.second ? [rp.sim, rp.second] : [rp.sim];
    const gone = () => rp.sim !== sims[0];
    status.textContent = 'Making the picture…';
    const trust = [];
    for (const sim of sims) trust.push(await rpTrustOf(sim, gone).catch(() => null));
    if (gone()) return;   // the test was changed meanwhile
    const blob = await new Promise(resolve => rpCardCanvas(...(sims[1] ? sims : [sims[0], null]), trust).toBlob(resolve,'image/png'));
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
  } finally {
    rp.exporting = false;
  }
}
