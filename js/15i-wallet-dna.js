// Wallet DNA. Keep addresses and transaction identifiers out of the render model.
const CARS_ART = 'icons/dna-cars.webp';   // six cars, also used by the duel picture; the build packs it in once
const DNA_GRID = [
  ['Street Racer','#ff8536','Rapid bursts','Your swaps come in waves.','A burst can be a script or several separate decisions.'],
  ['Circuit Ace','#30eaff','Repeat routes','One route keeps pulling you back.','Repeat routes include both directions and say nothing about returns.'],
  ['Night Owl','#fa68ff','After midnight','Your clock runs on neon.','The clock uses UTC. Midnight here might be midday where you live.'],
  ['Explorer','#baff35','Route variety','Your map keeps getting bigger.','Pool routes include intermediate hops. More routes may simply mean more routing.'],
  ['Endurance','#ff5262','Active days','You keep coming back to the grid.','A regular rhythm can come from automation too.'],
  ['Weekend GT','#ffca51','Weekend share','Saturday and Sunday set the pace.','A single busy weekend can tilt this result.']
];

function dnaProfile(legs,range) {
  const day=86400, span=(range.end-range.start)/day;
  if (!Number.isInteger(span) || span<=0 || range.start%day) throw Error('Invalid period');
  const tx=new Map();
  for (const x of legs) {
    const t=+x.timestamp;
    if (!(t>=range.start && t<range.end)) continue;
    const id=x.transaction.id.toLowerCase();
    if (!tx.has(id)) tx.set(id,{t,pairs:new Set()});
    const row=tx.get(id);
    if (row.t!==t) throw Error('Inconsistent transaction time');
    row.pairs.add([x.pair.token0.id,x.pair.token1.id].map(v=>v.toLowerCase()).sort().join('/'));
  }
  const n=tx.size;
  if (!n) return null;
  const hours=Array(24).fill(0), days=Array(span).fill(0), routes=new Map();
  let bursts=0, prior=-Infinity, weekend=0;
  for (const {t,pairs} of [...tx.values()].sort((a,b)=>a.t-b.t)) {
    if (t-prior<=300) bursts++;
    prior=t;
    const date=new Date(t*1000);
    if ([0,6].includes(date.getUTCDay())) weekend++;
    hours[date.getUTCHours()]++;
    days[Math.floor((t-range.start)/day)]++;
    // Same combination of pairs in either direction counts as the same route.
    const key=[...pairs].sort().join('|');
    routes.set(key,(routes.get(key)||0)+1);
  }
  let run=0, streak=0;
  for (const v of days) { run=v?run+1:0; streak=Math.max(streak,run); }
  const active=days.filter(Boolean).length, top=Math.max(...routes.values());
  const night=hours.slice(0,6).reduce((a,b)=>a+b,0);
  // Compare excess night/weekend activity to uniform clock time. Diversity saturates
  // at sqrt(n) routes. These game weights are conventions, never population ranks.
  const clamp=x=>Math.min(1,Math.max(0,x));
  const weights=[bursts/Math.max(1,n-1),top/n,(night/n-.25)/.75,
    (routes.size-1)/Math.sqrt(n),active/span,(weekend/n-2/7)/(5/7)];
  const facts=[bursts+' within 5 min of the previous swap',top+' on the most used route',
    night+' from 00:00 to 05:59 UTC',routes.size+' different route'+(routes.size===1?'':'s'),
    active+' of '+span+' days with swaps',weekend+' on Saturday or Sunday'];
  const ranked=weights.map((w,i)=>({i,score:clamp(w),fact:facts[i]})).sort((a,b)=>b.score-a.score);
  const primary=ranked[0].i, secondary=ranked[1].i, early=n<10;
  return {n,span,active,streak,hours,peak:Math.max(...days),ranked,primary,secondary,early,
    title:early?'Rookie':DNA_GRID[primary][0],start:range.start,end:range.end,partial:!!range.partial};
}

function dnaCaption(d) {
  return 'My PulseChain Wallet DNA 🏁 '+d.title+'\n'+d.n+' PulseX swaps across '+d.active+' active days. '+
    (d.early?'Early read. ':d.ranked[0].fact+'. ')+(d.partial?'Partial history. ':'')+
    '\n'+yearRange(d)+' UTC\nWhich car did you get? https://garage369.win/#wallet-dna';
}

// Both sides are rendered locally at 4:5. The 24 bars are a real UTC histogram.
function dnaPaint(canvas,d,art,back) {
  const c=canvas.getContext('2d'), i=d.primary;
  const [,ink,,motto]=DNA_GRID[i], soft='#b9c4d0', white='#f7faff', dark='#090c12';
  function rect(x,y,w,h,color) { c.fillStyle=color;c.fillRect(x,y,w,h); }
  function text(str,x,y,size,color=white,max=1080,right=false,style='display') {
    c.save(); c.fillStyle=color;c.textAlign=right?'right':'left';
    c.font=style==='display'?'italic 400 '+size+'px "Russo One", Impact, sans-serif':
      style==='mono'?'bold '+size+'px monospace':'bold '+size+'px Inter, sans-serif';
    c.fillText(str,x,y,max);c.restore();
  }
  function stripe(x,y,w,h,color) {
    c.save(); c.translate(x,y); c.transform(1,0,-.36,1,0,0);rect(0,0,w,h,color);c.restore();
  }
  rect(0,0,1200,1500,dark);
  const aura=c.createRadialGradient(1080,0,0,1080,0,438);
  aura.addColorStop(0,ink+'44');aura.addColorStop(1,ink+'00');rect(0,0,1200,1000,aura);
  for(let j=0;j<3;j++) stripe(70+j*28,56,19,40,['#ff3448','#ff9036',ink][j]);
  text('GARAGE369',159,96,47);
  text('WALLET  /  DNA',1136,94,34,ink,435,true,'mono');
  rect(64,132,1072,2,'#ffffff44');
  text(d.early?'ROOKIE  //  EARLY READ':'CHASSIS  0'+(i+1)+'   /   06',66,194,31,ink,560,false,'mono');
  text((d.partial?'PARTIAL   /   ':'')+d.span+'D',1135,194,31,soft,460,true,'mono');
  text(d.title.toUpperCase(),51,341,151,white,1074);
  if (!back) {
    text(d.early?'Under 10 swaps. Still taking shape.':motto,66,406,40,soft,1060,false,'plain');
    const row=Math.floor(i/2);
    c.drawImage(art,768*(i%2)+3,342*row+4,762,332,0,438,1200,523);
    const fade=c.createLinearGradient(0,438,0,961);
    for(const [p,a] of [[0,'ff'],[.17,'00'],[.8,'00'],[1,'ff']]) fade.addColorStop(p,dark+a);
    rect(0,438,1200,523,fade);
    text('PULSEX  /  V1 + V2',66,985,30,ink,400,false,'mono');
    text(d.early?'EARLY READ':d.ranked[0].fact.toUpperCase(),1135,985,30,white,680,true,'mono');
    for (const [j,[v,k]] of [[d.n,'SWAP TXS'],[d.active,'ACTIVE DAYS'],[d.streak,'STREAK (DAYS)']].entries()) {
      const x=62+j*372;
      if(j) rect(x-28,1037,2,111,'#ffffff40');
      text(v.toLocaleString('en-US'),x,1102,87,white,322);
      text(k,x,1157,30,soft,335,false,'mono');
    }
    const peak=Math.max(...d.hours);
    d.hours.forEach((v,h)=>{
      const height=Math.round(v/peak*112), x=66+45*h;
      rect(x,1204,32,112,'#191f28');
      rect(x,1316-height,32,height,v===peak?white:ink);
    });
    text('00',65,1360,30,soft,90,false,'mono');
    text('SWAPS BY HOUR   /   UTC',390,1360,30,soft,440,false,'mono');
    text('23',1136,1360,30,soft,90,true,'mono');
  } else {
    text(d.early?'EARLY READ   /   UNDER 10 SWAPS':'TRAIT MIX   /   PLAYFUL SCORES',66,419,33,ink,800,false,'mono');
    text(d.n+' TXS',1135,419,33,white,255,true,'mono');
    d.ranked.forEach(({i:id,fact,score},j)=>{
      const [label,color]=DNA_GRID[id], y=504+144*j;
      text(label.toUpperCase(),65,y,44,color,497);
      text(fact,1135,y,34,white,546,true,'plain');
      rect(67,y+32,1066,27,'#232935');
      rect(67,y+32,1066*score,27,color);
      for(let k=1;k<40;k++) stripe(67+k*26.65,y+32,4,27,dark);
    });
    text('PulseX V1 + V2  /  Activity only. No skill or profit rating.',65,1350,34,soft,1060,false,'plain');
  }
  rect(65,1397,1070,2,'#ffffff44');
  text(yearRange(d)+' UTC',65,1458,30,soft,668,false,'mono');
  text('garage369.win',1135,1458,36,ink,361,true);
  rect(0,1490,1200,10,ink);
}

function dnaOpen(given) {
  if ($('dna-dialog')) return;
  const dlg=document.createElement('dialog');
  dlg.id='dna-dialog';dlg.setAttribute('aria-labelledby','dna-title');
  dlg.innerHTML=`<div class="dna-top"><h2 id="dna-title">Wallet DNA</h2><button aria-label="Close Wallet DNA">✕</button></div>
    <div class="dna-body">
      <div class="dna-stage" hidden>
        <button class="dna-card" aria-label="Flip card"><canvas width="1200" height="1500"></canvas></button>
        <button class="dna-flip"></button>
      </div>
      <div class="dna-info">
        <form><p>Six cars. Your PulseX swaps decide which one you drive. Turn the card over to see why.</p>
          <div class="dna-grid"></div>
          <label>Public PulseChain address<input placeholder="0x…" spellcheck="false" autocapitalize="none" autocomplete="off"></label>
          <label>Full days ending yesterday (UTC)<select><option value="30">30 days</option><option selected value="90">90 days</option><option value="365">365 days</option></select></label>
          <button class="dna-go">Reveal my car</button>
        </form>
        <div class="dna-helix" hidden aria-hidden="true"></div>
        <p role="status"></p><button class="dna-cancel" hidden>Cancel</button>
        <div class="dna-result" hidden>
          <div class="dna-tools"><button class="dna-go">Share card</button><button>Save PNG</button><button>Copy caption</button><button>New scan</button><button class="dna-year"></button></div>
          <h3></h3><p class="dna-why"></p>
          <details><summary>All six traits &amp; scoring</summary><ol></ol>
          <p>Each PulseX transaction counts once. A route groups the same token pairs in either direction, including intermediate hops. Bars show playful scores from 0 to 1, never skill, profit or rank.</p>
          <p>We use the fraction of gaps up to five minutes, the busiest route’s share and the fraction of active days. Variety is extra routes divided by the square root of swaps, capped at one. Night and weekend measure the share above an even clock (25% and 2/7), scaled to one. Ties use garage order from Street Racer to Weekend GT.</p></details>
        </div>
        <small>Public address only. Never enter a key or recovery phrase. Reads PulseX V1 and V2 on demand. No signing or saving your address here. Cards omit addresses and balances, but swap patterns can still identify you.</small>
      </div>
    </div>`;
  document.body.append(dlg);
  const q=s=>dlg.querySelector(s), form=q('form'), input=q('input'), stage=q('.dna-stage');
  const canvas=q('canvas'), result=q('.dna-result'), status=q('[role=status]'), cancel=q('.dna-cancel');
  const [share,save,copy,reset,year]=dlg.querySelectorAll('.dna-tools button');
  const art=new Image(), sheet=CARS_ART;
  DNA_GRID.forEach(([name,color,trait],i)=>{
    const tile=document.createElement('div'), title=document.createElement('b');
    tile.style.backgroundImage='linear-gradient(transparent 42%, #050810 98%), url("'+sheet+'")';
    tile.style.backgroundPosition='center,'+(i%2*100)+'% '+Math.floor(i/2)*50+'%';
    title.textContent=name;title.style.color=color;
    tile.append(title,trait);q('.dna-grid').append(tile);
  });
  let job,profile,back=false,file,serial=0;
  const helix=q('.dna-helix');
  for (let j=0;j<32;j++) {
    const rung=document.createElement('i');
    rung.style.setProperty('--delay',(-j*.1)+'s');
    helix.append(rung);
  }
  if (isAddr(given) || isAddr(wallet.address)) input.value=isAddr(given)?given:wallet.address;
  q('.dna-top button').onclick=()=>dlg.close();
  dlg.onclose=()=>{job?.abort();serial++;dlg.remove();};
  cancel.onclick=()=>job?.abort();
  function paint() {
    const gen=++serial;
    file=null;save.disabled=share.disabled=true;
    dnaPaint(canvas,profile,art,back);
    q('.dna-flip').textContent=back?'↻ Show my car':'↻ Flip for my traits';
    canvas.getAnimations?.().forEach(a=>a.cancel());
    if (canvas.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      canvas.animate([{transform:'perspective(800px) rotateY(-80deg) scale(.85)',filter:'brightness(2)'},{transform:'none',filter:'none'}],{duration:450,easing:'ease-out'});
    canvas.toBlob(blob=>{
      if (gen!==serial) return;
      if (!blob) {status.textContent='Image export unavailable. Try a screenshot.';return;}
      file=new File([blob],'Garage369-'+profile.title.replaceAll(' ','-')+(back?'-traits':'')+'.png',{type:'image/png'});
      save.disabled=false;
      share.disabled=false;
    });
  }
  q('.dna-flip').onclick=q('.dna-card').onclick=()=>{back=!back;paint();status.textContent='';};
  save.onclick=()=>{
    const url=URL.createObjectURL(file), a=document.createElement('a');
    a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
  share.onclick=async()=>{
    status.textContent=await shareWithWords(file,dnaCaption(profile));
  };
  copy.onclick=async()=>{
    const caption=dnaCaption(profile);
    try {await navigator.clipboard.writeText(caption);status.textContent='Caption copied.';}
    catch {status.textContent=caption;}
  };
  year.textContent=(yearChoice()==='rolling'?'My year':'My '+yearChoice())+' in a video ›';
  year.onclick=()=>{const a=input.value.trim();dlg.close();yearOpen(a);};
  reset.onclick=()=>{
    serial++;file=profile=null;stage.hidden=result.hidden=true;form.hidden=false;
    status.textContent='';dlg.scrollTop=0;input.focus();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const addr=input.value.trim();
    if (!isAddr(addr)) {input.value='';status.textContent='Enter a public 0x address with 40 hex characters.';input.focus();return;}
    const controller=job=new AbortController(), signal=controller.signal;
    let timedOut=false,pages=0;
    const timer=setTimeout(()=>{timedOut=true;controller.abort();},100000);
    const end=yearWindow('rolling').end,start=end-Number(q('select').value)*86400,legs=[];
    form.hidden=true;helix.hidden=cancel.hidden=false;status.textContent='Reading public swaps…';
    try {
      const from=await yearFetch(addr,{start,end},signal,()=>{status.textContent='Reading PulseX • '+(++pages)+' pages loaded…';},legs);
      profile=dnaProfile(legs,{start:from,end,partial:from>start});
      if (!profile) {status.textContent='No indexed PulseX swaps in '+yearRange({start:from,end})+' UTC. Try a wider period.';return;}
      status.textContent='Building your car…';
      if (!art.naturalWidth) art.src=sheet;
      await Promise.race([Promise.all([art.decode(),document.fonts.load('italic 48px "Russo One"').catch(()=>{})]),
        new Promise((_,reject)=>signal.addEventListener('abort',reject,{once:true}))]);
      if (signal.aborted || !dlg.open) throw Error();
      const d=profile;
      const best=Math.max(...d.hours);
      const peakHours=d.hours.flatMap((v,h)=>v===best?[String(h).padStart(2,'0')+':00']:[]);
      q('h3').textContent=d.title+(d.early?' · Early read':' × '+DNA_GRID[d.secondary][0]);
      q('.dna-why').textContent=(d.partial?'Partial history. Only complete days shown. ':'')+
        yearRange(d)+' UTC. '+d.n+' swap transactions on '+d.active+' days. Longest streak '+d.streak+' days. Busiest day '+d.peak+' swaps. Peak hour'+(peakHours.length>1?'s':'')+' (UTC) '+peakHours.join(', ')+' ('+best+' swaps per peak hour across the period). '+
        (d.early?'Under ten swaps. The car is a preview.':d.ranked[0].fact+'. '+DNA_GRID[d.primary][4]);
      q('details').open=false;
      q('ol').replaceChildren(...d.ranked.map(r=>{
        const li=document.createElement('li');li.textContent=DNA_GRID[r.i][0]+' • '+r.fact;return li;
      }));
      back=false;paint();stage.hidden=result.hidden=false;status.textContent='';dlg.scrollTop=0;
      q('.dna-card').focus({preventScroll:true});
    } catch {
      status.textContent=timedOut?'Timed out. Try a shorter scan.':signal.aborted?'Scan cancelled.':
        profile?'Card art unavailable. Please retry.':'Couldn’t verify both PulseX histories. Try again later or choose fewer days.';
      profile=null;
    } finally {
      clearTimeout(timer);controller.abort();helix.hidden=cancel.hidden=true;form.hidden=!result.hidden;
    }
  };
  dlg.showModal();
}
if (typeof document!=='undefined') {
  $('dna-open').addEventListener('click',()=>dnaOpen());
  bindGuideLink(()=>{
    if (location.hash!=='#wallet-dna') return;
    history.replaceState(null,'',location.pathname+location.search);
    setMobileTab('wallet');dnaOpen();
  });
}
if (typeof module!=='undefined') module.exports={dnaProfile,dnaCaption};
