// Year Run. Public PulseX sender history only. No local storage, saved trades or wallet provider.
const YEAR_DAY = 86400;
function yearWindow(choice, ms = Date.now()) {
  const end = Math.floor(ms / 86400000) * YEAR_DAY;
  if (choice === 'rolling') return {start:end - 365*YEAR_DAY, end};
  const y = Number(choice);
  return {start:Date.UTC(y,0,1)/1000, end:Math.min(end,Date.UTC(y+1,0,1)/1000)};
}
// In December people look back on this year, in January on the one just finished; otherwise the last 365 days.
function yearChoice(ms = Date.now()) {
  const d=new Date(ms), m=d.getUTCMonth(), y=d.getUTCFullYear();
  return m===11 && d.getUTCDate()>1 ? String(y) : m===0 ? String(y-1) : 'rolling';
}
// The calendar year a recap covers, or 0 when it is any other period (a partial history too)
function yearOf(d) {
  const y=new Date(d.start*1000).getUTCFullYear();
  return d.start===Date.UTC(y,0,1)/1000 && d.end<=Date.UTC(y+1,0,1)/1000 ? y : 0;
}
// Words to go with a shared recap: activity only. Never the address, balances, gains or losses.
function yearPost(d, site) {
  const n=(x,one,many)=>x.toLocaleString('en-GB')+' '+(x===1?one:many), y=yearOf(d);
  return 'My '+(y||'year')+' on PulseChain:\n\n'+n(d.count,'PulseX transaction','PulseX transactions')+'\n'+n(d.active,'active day','active days')+
    (d.streak>1?'\nLongest streak: '+d.streak+' days':'')+(d.route?'\nMost used: '+d.route[0]+' / PLS':'')+(d.partial?'\n(since '+yearDate(d.start)+')':'')+
    '\n\nMake yours free, no sign-up: https://'+site+'/#year-run';
}
function yearDate(t) {
  return new Date(t*1000).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
}
function yearRange({start,end}) { return yearDate(start)+' – '+yearDate(end-1); }

// A page can end in the middle of a transaction. Re-read that whole second on the next
// request. At the cap, only keep complete UTC days covered by BOTH versions.
async function yearPages(range, read, limit=1000, pages=4) {
  let until=range.end;
  const rows=[];
  for (let page=0;page<pages;page++) {
    const list=await read(until,limit,page);
    if (!Array.isArray(list) || list.length>limit || list.some((x,i) =>
      !Number.isInteger(+x.timestamp) || +x.timestamp<range.start || +x.timestamp>=until ||
      (i && +list[i-1].timestamp<+x.timestamp) || !x.transaction?.id || !x.pair?.id ||
      !x.pair.token0?.id || !x.pair.token1?.id || !x.id)) throw Error('Incomplete history');
    if (list.length<limit) return {rows:rows.concat(list),start:range.start};
    const boundary=Number(list[list.length-1].timestamp);
    rows.push(...list.filter(x=>+x.timestamp>boundary));
    if (boundary===until-1 && +list[0].timestamp===boundary) break;
    until=boundary+1;
  }
  return {rows,start:Math.ceil(until/YEAR_DAY)*YEAR_DAY};
}

async function yearFetch(addr,range,signal,progress,history=[]) {
  if (!isAddr(addr)) throw Error('Address needed');
  const versions=await Promise.all(SG_DEFAULT_URLS.map(url=>yearPages(range,async (until,limit)=>{
    const query=`{_meta{hasIndexingErrors} swaps(first:${limit},orderBy:timestamp,orderDirection:desc,
      where:{from:"${addr.toLowerCase()}",timestamp_gte:${range.start},timestamp_lt:${until}}){
      id timestamp transaction{id} pair{id token0{id} token1{id}} amount0In amount0Out amount1In amount1Out}}`;
    let json;
    for (let attempt=0;attempt<2;attempt++) {
      let res;
      try {
        res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal});
        if (!res.ok) throw Error('Data source busy');
        json=await res.json();
        if (json.errors?.length || json.data?._meta?.hasIndexingErrors !== false) throw Error('Incomplete data');
        break;
      } catch (err) {
        if (signal.aborted || attempt || res?.status===429) throw err;
        await new Promise(resolve=>setTimeout(resolve,1600));
        if (signal.aborted) throw err;
      }
    }
    progress();
    return json.data.swaps;
  })));
  const start=Math.max(...versions.map(v=>v.start));
  if (signal.aborted) throw Error('Cancelled');
  if (start>=range.end) throw Error('No complete days');
  const legs=uniqueWalletLegs(versions.flatMap(v=>v.rows).filter(x=>+x.timestamp>=start));
  history.push(...legs);
  return start;
}

// Count signed transactions once. Only direct single-pool swaps with known contracts
// qualify for matches. Compare pool amounts in PLS so no guessed historic USD price is needed.
function yearStats(legs,range,tokens,pls) {
  const names=new Map(tokens.map(t=>[t.address.toLowerCase(),t.symbol]));
  const contracts=new Set(),base=pls.toLowerCase(), txs=new Map(), seconds=new Map();
  for (const x of legs) {
    const time=+x.timestamp;
    if (!(time>=range.start && time<range.end)) continue;
    contracts.add(x.pair.token0.id.toLowerCase()); contracts.add(x.pair.token1.id.toLowerCase());
    const id=x.transaction.id;
    if (txs.has(id)) { txs.get(id).multi=true; continue; }
    txs.set(id,{x,time,multi:false});
    seconds.set(time,(seconds.get(time)||0)+1);
  }
  const days=new Map(), monthly=new Map(), hours=Array(24).fill(0);
  const routes=new Map(), inventory=new Map(), matches=[];
  let weekends=0, direct=0, unmatched=0, cost=0, proceeds=0, wins=0, losses=0;
  for (const {x,time,multi} of [...txs.values()].sort((a,b)=>a.time-b.time)) {
    const day=Math.floor(time/YEAR_DAY), date=new Date(time*1000), month=date.toISOString().slice(0,7);
    days.set(day,(days.get(day)||0)+1);
    monthly.set(month,(monthly.get(month)||0)+1);
    hours[date.getUTCHours()]++;
    if ([0,6].includes(date.getUTCDay())) weekends++;
    if (multi) continue;
    const a=x.pair.token0.id.toLowerCase(), b=x.pair.token1.id.toLowerCase();
    const amounts=[x.amount0In,x.amount1In,x.amount0Out,x.amount1Out].map(Number);
    if (!amounts.every(v=>v>=0 && Number.isFinite(v))) continue;
    const [ai,bi,ao,bo]=amounts;
    if (!(ai>0 && bo>0 && !bi && !ao || bi>0 && ao>0 && !ai && !bo)) continue;
    direct++;
    if (!names.has(a) || !names.has(b) || (a!==base && b!==base)) continue;
    const token=a===base?b:a, sym=names.get(token);
    routes.set(sym,(routes.get(sym)||0)+1);
    // No ordering assumptions within a block.
    if (seconds.get(time)>1) continue;
    const paid=a===base?ai:bi, amount=a===base?bi+bo:ai+ao, received=a===base?ao:bo;
    const lot=inventory.get(token)||{qty:0,spent:0};
    if (paid>0) { lot.qty+=amount; lot.spent+=paid; inventory.set(token,lot); continue; }
    if (!lot.qty) { unmatched++; continue; }
    const qty=Math.min(amount,lot.qty), basis=lot.spent*(qty/lot.qty), out=received*(qty/amount);
    if (amount>qty*(1+1e-10)) unmatched++;
    lot.qty-=qty; lot.spent-=basis;
    if (lot.qty<=qty*1e-10) inventory.delete(token);
    const pct=(out/basis-1)*100;
    if (!Number.isFinite(pct) || !(basis>0)) continue;
    cost+=basis; proceeds+=out;
    if (pct>1e-8) wins++; else if (pct< -1e-8) losses++;
    matches.push({sym,pct});
  }
  let streak=0,run=0,prev=-2;
  for (const d of days.keys()) { run=d===prev+1?run+1:1; streak=Math.max(streak,run); prev=d; }
  const top=map=>[...map].sort((a,b)=>b[1]-a[1])[0];
  matches.sort((a,b)=>a.pct-b.pct);
  return {...range,count:txs.size,active:days.size,contracts:contracts.size,streak,weekends,direct,
    daily:Array.from({length:(range.end-range.start)/YEAR_DAY},(_,i)=>days.get(i+range.start/YEAR_DAY)||0),
    busy:top(days),months:[...monthly],month:top(monthly),hour:hours.indexOf(Math.max(...hours)),route:top(routes),
    matched:matches.length,unmatched,wins,losses,high:matches.at(-1),low:matches[0],
    change:cost>0?(proceeds/cost-1)*100:null};
}
if (typeof module !== 'undefined') module.exports={yearChoice,yearOf,yearPost,yearStats,yearWindow,yearPages,yearScenes};

function yearPct(n) {
  if (Math.abs(n)<1e-8) return '0%';
  const mag=Math.abs(n);
  return (n<0?'−':'+')+(mag<0.01?'<0.01':mag.toLocaleString('en-GB',{maximumFractionDigits:2}))+'%';
}
function yearMonth(s) {
  return new Date(s+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
}
function yearScenes(d,results=true) {
  const fmt=n=>n.toLocaleString('en-GB');
  const list=[
    [yearOf(d)?'MY PULSECHAIN '+yearOf(d):'MY PULSECHAIN RUN',fmt(d.count),d.count===1?'PulseX transaction':'PulseX transactions',fmt(d.active)+(d.active===1?' active day, ':' active days, ')+fmt(d.contracts)+' tokens','dial'],
    ['IN TOP GEAR',yearMonth(d.month[0]),fmt(d.month[1])+' transactions','My busiest month in this period','bars'],
    ['ON THE CLOCK',String(d.hour).padStart(2,'0')+':00','Busiest hour in UTC',fmt(d.weekends)+' weekend transactions','clock'],
    ['MY PIT BOARD',fmt(d.streak),d.streak===1?'day • longest streak':'days • longest streak',fmt(d.busy[1])+' transactions on '+yearDate(d.busy[0]*YEAR_DAY),'streak']
  ];
  if (d.route) list.push(['MOST REPLAYED',d.route[0]+' / PLS',fmt(d.route[1])+' direct swaps','Most used of the core PLS pairs','route']);
  if (results && d.matched) {
    list.push(['THE HIGHS & LOWS',fmt(d.matched),'Matched sales vs PLS',d.wins+' up, '+d.losses+' down, '+(d.matched-d.wins-d.losses)+' flat','split']);
    list.push(['MY FINISH LINE',yearPct(d.change),'Estimated change in PLS','Matched sales only • excludes gas','return']);
  }
  // the last scene is also the picture people share, so it says what it is by itself. No driver type here: Wallet DNA gives
  // one by other rules, and the two could disagree about the same person.
  list.push([yearOf(d)?'MY '+yearOf(d)+' ON PULSECHAIN':'MY PULSECHAIN RUN',fmt(d.count),d.count===1?'PulseX transaction':'PulseX transactions',fmt(d.contracts)+' tokens','finish']);
  return list;
}

// Fixed 9:16 canvas. Only aggregate numbers and names from the app's token registry
// reach the renderer. Never draw the wallet address, balances or transaction IDs.
function yearFrame(c,d,scenes,t,still) {
  const index=Math.min(scenes.length-1,Math.floor(t/4)), u=t-4*index;
  const [title,value,unit,sub,kind]=scenes[index], w=720, mid=w/2;
  const {red,orange,cyan,text,muted,green}=RV_C;
  const k=1-(1-Math.min(1,u/0.95))**3;
  const label=(s,y,size,color=text,x=mid,bold=false,limit=626,align='center')=>
    rvText(c,s,x,y,bold?`italic ${size}px ${RV_RACE}`:`700 ${size}px ${RV_BODY}`,color,align,limit);
  const line=(x,y,x2,y2,color,width)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.lineWidth=width;c.strokeStyle=color;c.stroke();
  };
  const stripe='#e51d31';
  c.save();
  rvBackground(c,t);
  cardLogo(c,43,108,31);
  label(still?'Year Run':(yearOf(d)?'MY '+yearOf(d):'YEAR RUN')+', '+(index+1)+' of '+scenes.length,108,23,muted,674,false,310,'right');
  if (still) {c.fillStyle='#2d2f37';c.fillRect(45,137,625,2);}
  else scenes.forEach((_,i)=>{
    const x=45+i*632/scenes.length, width=632/scenes.length-7;
    c.fillStyle='#2d2f37';c.fillRect(x,137,width,6);
    c.fillStyle=stripe;c.fillRect(x,137,width*(i<index?1:i>index?0:u/4),6);
  });
  c.save();
  c.translate(65*(1-k),0);
  label(title,265,52,text,mid,true);
  c.fillStyle=stripe;c.fillRect(300,295,120,6);
  if (kind==='dial' || kind==='clock' || kind==='return') {
    c.save();c.translate(mid,625);
    const clock=kind==='clock';
    for (let i=0;i<(clock?96:81);i++) {
      const angle=clock?i/96*2*Math.PI:(i/80-0.5)*4.5;
      const active=clock?i>=d.hour*4 && i<d.hour*4+4:i/80<=k;
      c.save();c.rotate(angle);
      line(0,-281,0,-(i%4?268:244),active?(clock?cyan:i>62?red:orange):'#3a3d47',clock&&active?9:5);
      c.restore();
    }
    c.restore();
  }
  const tint=kind==='return'?(d.change<0?red:d.change>0?green:text):cyan;
  const center=kind==='bars'||kind==='split'||kind==='streak'||kind==='finish'?494:642;
  label(value,center,value.length>5?101:160,tint,mid,true,kind==='clock'?408:545);
  label(unit,center+69,34,text,mid,false,kind==='clock'?430:530);
  if (kind==='bars') {
    const map=new Map(d.months),months=[];
    const first=new Date(d.start*1000);
    first.setUTCDate(1);
    while(+first<d.end*1000) {
      months.push(first.toISOString().slice(0,7));first.setUTCMonth(first.getUTCMonth()+1);
    }
    const step=594/months.length;
    months.forEach((m,i)=>{
      const x=63+(i+.5)*step, n=map.get(m)||0, h=k*260*n/d.month[1];
      c.fillStyle=n===d.month[1]?orange:cyan;
      c.fillRect(x-Math.min(26,step*.35),855-h,Math.min(52,step*.7),Math.max(2,h));
      label(yearMonth(m).slice(0,1),896,22,muted,x);
    });
  }
  if (kind==='split' || kind==='finish') {
    const rows=kind==='split'?
      (d.matched===1?[['ONLY MATCH',d.high.sym+'  '+yearPct(d.high.pct),d.high.pct]]:
        [['HIGHEST',d.high.sym+'  '+yearPct(d.high.pct),d.high.pct],['LOWEST',d.low.sym+'  '+yearPct(d.low.pct),d.low.pct]]):
      [['ACTIVE DAYS',d.active.toLocaleString('en-GB')],['BEST STREAK',d.streak+(d.streak===1?' day':' days')],['BUSIEST MONTH',yearMonth(d.month[0])],...(d.route?[['MOST USED',d.route[0]+' / PLS']]:[])];
    rows.forEach(([key,v,n],i)=>{
      const y=(kind==='finish'?650:683)+i*(kind==='finish'?82:95);
      line(58,y+25,662,y+25,'#2d2f37',2);
      label(key,y,25,muted,62,false,212,'left');
      label(String(v),y,39,n<0?red:n>0?green:text,656,true,355,'right');
    });
  }
  if (kind==='streak') {
    const cols=27;
    d.daily.forEach((n,i)=>{
      const x=65+22*(i%cols), y=602+20*Math.floor(i/cols);
      c.fillStyle=i>=d.daily.length*k || !n?'#24262d':n===d.busy[1]?orange:n>=5?cyan:'#237688';
      c.fillRect(x,y,17,15);
    });
    label('One square per day, busiest in amber',923,23,muted);
  }
  if (kind==='route') {
    for(let i=0;i<15;i++) {
      const x=80+i*39;
      line(x,838,x+17,798,i/15<k?(i%3?orange:red):'#33353d',19);
    }
  }
  label(sub,981,29,text);
  if (kind==='split'||kind==='return') label('Estimates • average cost • excludes gas',1027,25,muted);
  else label('Swaps on PulseX V1 and V2'+(d.partial?', partial history':''),1027,25,d.partial?orange:muted);
  c.restore();
  label((d.partial?'Partial, ':'')+yearRange(d)+' UTC',1105,25,d.partial?orange:text);
  label('garage369.win',1162,36,RV_C.text,mid,true);label('Past activity only',1200,23,muted);
  if (index && u<0.35) {
    c.save();c.transform(1,0,-.25,1,0,0);c.fillStyle=stripe;
    c.fillRect(-440+u*4600,0,430,1280);c.restore();
  }
  c.restore();
}

// Saves a picture or a video. Two quick taps on the same button save it once.
function saveFile(blob,name) {
  if (saveFile.last===name && Date.now()-saveFile.at<1500) return;
  saveFile.last=name;saveFile.at=Date.now();
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// Pictures and videos go out with words and a way back to Garage369. A device that can't share files gets a download
// and the words copied. Returns what to tell the person ('' when their share menu dealt with it).
async function shareWithWords(file,text) {
  const pack=navigator.share && [{files:[file],text},{files:[file]}].find(x=>navigator.canShare?.(x));
  if (pack) try { await navigator.share(pack); return ''; } catch (e) {
    if (e?.name==='AbortError') return '';
    if (e?.name==='InvalidStateError') return 'Your share menu is already open.';   // a double tap must not save a second copy behind it
  }
  let copied=false; try { await navigator.clipboard.writeText(text); copied=true; } catch (_) {}
  saveFile(file,file.name);
  return copied?'Saved, and the words are copied: paste them into your post.':'Saved to your device.';
}

function yearOpen(given) {
  if ($('year-dialog')) return;
  const revision=wallet.revision;
  let addr=isAddr(given)?given:wallet.address;
  const dlg=document.createElement('dialog');
  dlg.id='year-dialog';
  dlg.setAttribute('aria-labelledby','year-title');
  dlg.innerHTML=`<header><h2 id="year-title">Year Run</h2><button class="yr-close" aria-label="Close Year Run">✕</button></header>
    <div class="yr-body">
      <canvas width="720" height="1280" hidden aria-label="Year Run video preview. All figures are available in the breakdown."></canvas>
      <div class="yr-info">
        <p class="yr-desc">Your busiest month, longest streak and the highs and lows of your PulseX swaps. Make a vertical highlight reel on this device.</p>
        <div class="yr-address">
          <label for="yr-public">Public PulseChain address</label>
          <input id="yr-public" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Paste 0x… address">
          <p>For this recap only. Never paste a recovery phrase or private key.</p>
        </div>
        <select aria-label="Choose recap period"></select>
        <div role="status" class="yr-status"></div>
        <div class="yr-options" hidden>
          <label><input type="checkbox" class="yr-results" checked>Show matched gains and losses</label>
          <label><input type="checkbox" class="yr-sound" checked>Race soundtrack</label>
        </div>
        <div class="yr-controls"></div>
        <details hidden><summary>My breakdown &amp; how it works</summary><p class="yr-read"></p></details>
        <p class="yr-note">Reads public swaps from PulseX V1 and V2. No signing. The video leaves out your address and balances. Activity patterns can still identify a wallet.</p>
      </div></div>`;
  document.body.append(dlg);
  const find=s=>dlg.querySelector(s), select=find('select'), canvas=find('canvas'), ctx=canvas.getContext('2d');
  const status=find('.yr-status'), results=find('.yr-results'), sound=find('.yr-sound'), options=find('.yr-options');
  const entry=find('#yr-public'), field=find('.yr-address');
  field.hidden=isAddr(addr);
  const history=[], year=new Date().getUTCFullYear();
  select.add(new Option('Last 365 full days','rolling'));
  for (let y=year;y>=2023;y--) {
    if (yearWindow(y).end>yearWindow(y).start) select.add(new Option(y===year?y+' so far':String(y),String(y)));
  }
  select.value=yearChoice();
  let request, range, data, scenes, frame, audio, stream, recorder, run=0, wake, playing=false;
  const current=()=>dlg.open && revision===wallet.revision;
  const buttons=(...actions)=>{
    const box=find('.yr-controls');box.replaceChildren();
    for (const [title,fn] of actions.filter(Boolean)) {
      const button=document.createElement('button');
      if (!box.children.length) button.className='yr-main';
      button.textContent=title;button.onclick=fn;box.append(button);
    }
  };
  function clearMedia() {
    playing=false;run++;
    cancelAnimationFrame(frame);
    if (recorder && recorder.state!=='inactive') { try { recorder.stop(); } catch (_) {} }
    recorder=null;
    stream?.getTracks().forEach(t=>t.stop());stream=null;
    audio?.close().catch(()=>{});audio=null;
    wake?.release().catch(()=>{});wake=null;
  }
  function reset() {
    request?.abort(); clearMedia();
    history.length=0; data=null; range=yearWindow(select.value);
    canvas.hidden=options.hidden=find('details').hidden=true;
    find('.yr-desc').hidden=false;
    status.textContent=yearRange(range)+' UTC';
    buttons(['Build my recap',load]);
  }
  dlg.addEventListener('close',()=>{
    request?.abort();clearMedia();history.length=0;dlg.remove();
  });
  find('.yr-close').onclick=()=>dlg.close();
  select.onchange=reset;
  dlg.showModal();
  entry.onkeydown=e=>{ if (e.key==='Enter' && !entry.disabled) load(); };
  reset();

  async function load() {
    if (!isAddr(addr)) {
      const candidate=entry.value.trim();
      if (!isAddr(candidate)) {
        entry.value='';
        status.textContent='Use a public address starting with 0x followed by 40 hex characters.';
        entry.focus();
        return;
      }
      addr=candidate.toLowerCase();
      entry.value='';
      field.hidden=true;
    }
    clearMedia();
    const controller=request=new AbortController();
    let timedOut=false;
    const timeout=setTimeout(()=>{timedOut=true;controller.abort();},100000);
    let pages=0;
    select.disabled=true;options.hidden=true;
    buttons(['Cancel',()=>controller.abort()]);
    status.textContent='Reading both PulseX versions…';
    try {
      const start=await yearFetch(addr,{start:range.start,end:data?.start??range.end},controller.signal,()=>{
        if (current()) status.textContent='Reading PulseX history • '+(++pages)+' of up to 8 pages';
      },history);
      if (!current() || controller.signal.aborted) return;
      data=yearStats(history,{...range,start,partial:start>range.start},DEFAULT_TOKENS,PLS_NATIVE);
      if (!data.count && !data.partial) {
        status.textContent='No indexed PulseX swaps sent by this address in this period. Try another year.';
        buttons(['Check again',load]);data=null;return;
      }
      if (!data.count) {
        status.textContent='No swaps in the days loaded so far. Earlier dates are available.';
        buttons(['Load earlier months',load]);
        return;
      }
      find('.yr-desc').hidden=true;
      const reads=[
        yearRange(data)+' UTC'+(data.partial?' • partial history':''),
        ...yearScenes(data).map(([title,value,unit,sub])=>title+'\n'+value+' • '+unit+'\n'+sub),
        'Busiest day • '+yearDate(data.busy[0]*YEAR_DAY)+' ('+data.busy[1]+')',
        'One transaction counts once, even across pools. Tokens include intermediate routes. UTC days and hours. Indexing may lag. No other exchanges, transfers or staking.',
        'Only direct pool swaps of PLS/WPLS against the app’s other core tokens qualify for comparisons. Each sale is matched up to the amount previously bought in this period at its average cost. Same-second transactions are skipped for matching. '+data.unmatched+' sales had some or all of their amount unmatched.',
        'Returns compare PLS received with matched PLS spent. Pool fees and price impact are in the amounts. Gas, transfers, routing fees, open holdings and prior balances are excluded. This is an estimate for those matches only.'
      ];
      if (data.matched) reads.push('Highest • '+data.high.sym+' '+yearPct(data.high.pct)+(data.matched>1?'\nLowest • '+data.low.sym+' '+yearPct(data.low.pct):''));
      else reads.push('No comparable sales. This recap shows activity only.');
      find('.yr-read').textContent=reads.join('\n\n');
      find('details').hidden=false;
      results.parentElement.hidden=!data.matched;
      ready();
      dlg.scrollTop=0;
    } catch (_) {
      const cancelled=controller.signal.aborted && !timedOut;
      controller.abort();
      if (!current()) return;
      if (data?.count) ready();
      status.textContent=cancelled?'Stopped. No extra data loaded.':(data?'Earlier dates unavailable. Your partial recap is still here. ':'Couldn’t verify both PulseX histories. ')+
        'Try again or choose another period.';
      if (!data?.count) buttons(['Try again',load]);
    } finally {
      if (!data && !isAddr(wallet.address)) {entry.value=addr;addr='';field.hidden=false;}
      clearTimeout(timeout); select.disabled=false;
    }
  }
  function ready(message) {
    clearMedia();
    scenes=yearScenes(data,results.checked);
    select.disabled=false;canvas.hidden=options.hidden=false;
    yearFrame(ctx,data,scenes,1.5);
    status.textContent=message || (data.partial?'Partial • ':'')+yearRange(data)+' UTC • '+scenes.length*4+'s'+
      (!data.matched?' • No comparable sales':results.checked?' • '+data.matched+' matched sales vs PLS':' • Activity only');
    buttons(['Preview',()=>play(false)],rvMime() && canvas.captureStream && ['Record video',()=>play(true)],
      data.partial && ['Load earlier months',load],['Share picture',sharePic],['Which car am I? ›',()=>{const a=addr;dlg.close();dnaOpen(a);}]);
  }
  results.onchange=()=>ready();
  sound.onchange=()=>ready();
  async function shareFile(file) {
    const said=await shareWithWords(file,yearPost(data,psSite()));
    if (said && current()) status.textContent=said;
  }
  async function sharePic() {
    yearFrame(ctx,data,scenes,scenes.length*4-.05,true);   // show the very picture that goes out
    const blob=await new Promise(r=>poster().toBlob(r,'image/png'));
    if (!current() || !data) return;
    if (blob) return shareFile(new File([blob],'garage369-year-run.png',{type:'image/png'}));
    status.textContent='The picture could not be made. A screenshot works too.';
  }
  function poster() {
    const pic=document.createElement('canvas');pic.width=720;pic.height=1280;
    yearFrame(pic.getContext('2d'),data,scenes,scenes.length*4-.05,true);
    return pic;
  }
  const settings=()=>ready();
  async function play(save) {
    clearMedia();
    playing=true;
    const id=run,valid=()=>current() && id===run;
    const length=scenes.length*4;
    options.hidden=true;select.disabled=true;
    find('details').open=false;
    dlg.scrollTop=0;
    buttons(['Cancel',settings]);
    let music;
    try {
      if (sound.checked) {
        status.textContent='Starting the soundtrack…';
        audio=new (window.AudioContext||window.webkitAudioContext)();
        await audio.resume();
        if (!valid()) return;
        const events=raceTrackEvents({scenes:scenes.map((_,i)=>({start:i*4}))}).filter(x=>x.t<length);
        music=await raceTrackRender(events,length);
        if (!valid()) return;
        if (!music || audio.state!=='running') throw Error();
      }
    } catch (_) {
      if (valid()) { sound.checked=false;ready('Sound unavailable. Tap again to continue without music.'); }
      return;
    }
    try {
      const lock=await navigator.wakeLock?.request('screen').catch(()=>null);
      if (!valid()) {lock?.release();return;}
      wake=lock;
      if (document.hidden) {ready('Keep this window visible during playback.');return;}
      yearFrame(ctx,data,scenes,0);
      if (save) stream=canvas.captureStream(30);
      let src;
      if (music) {
        src=audio.createBufferSource();src.buffer=music;
        src.connect(audio.destination);
        if (save) {
          const dest=audio.createMediaStreamDestination();src.connect(dest);
          stream.addTrack(dest.stream.getAudioTracks()[0]);
        }
      }
      if (save) {
        const chunks=[],mime=rvMime();
        const rec=recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});
        rec.ondataavailable=e=>{if (valid() && e.data.size) chunks.push(e.data);};
        rec.onerror=()=>{if(valid()) ready('Recording failed. Try without sound or save a picture.');};
        rec.onstop=()=>{
          if (!valid()) return;
          const type=(rec.mimeType||mime).split(';')[0], ext=type==='video/mp4'?'mp4':'webm';
          clearMedia();
          if (!chunks.length) return ready('Recording was empty. Try again.');
          const file=new File(chunks,'garage369-year-run.'+ext,{type});
          status.textContent=ext==='webm'?'Your video is ready, but this browser only makes WebM files and X wants MP4. Make it in Chrome or Safari on a phone to post it there.':/opus/i.test(rec.mimeType||mime)?
            'Your video is ready. This browser’s sound format may not play everywhere: watch it in your post before you send it.':'Your video is ready. Watch it once before you share it.';
          select.disabled=false;
          buttons(['Save video',()=>saveFile(file,file.name)],
            navigator.canShare?.({files:[file]}) && ['Share video',()=>shareFile(file)],['Back',settings]);
        };
        rec.start(1000);
      }
      src?.start();
      const start=performance.now();
      let last=-1;
      function draw() {
        if (!valid()) return;
        const t=Math.min(length,(performance.now()-start)/1000);
        yearFrame(ctx,data,scenes,t);
        if (Math.floor(t)!==last) {
          last=Math.floor(t);status.textContent=(save?'Recording • keep open':'Preview')+' • '+(length-last)+'s';
        }
        if (t<length) frame=requestAnimationFrame(draw);
        else if (save) recorder.stop();
        else ready('Preview complete. You can change the options or record your run.');
      }
      draw();
    } catch (_) { if (valid()) ready('This browser couldn’t start. Try without music, save an image or use screen recording.'); }
  }
  const visibility=()=>{
    if (document.hidden && current() && playing) ready('Playback interrupted. Please keep the app open throughout.');
  };
  document.addEventListener('visibilitychange',visibility);
  dlg.addEventListener('close',()=>document.removeEventListener('visibilitychange',visibility),{once:true});
}
if (typeof document!=='undefined') {
  if (yearChoice()!=='rolling') $('year-open').querySelector('span').lastChild.textContent='My '+yearChoice()+' on PulseChain in a video';
  $('year-open').addEventListener('click',()=>yearOpen());
  bindGuideLink(()=>{
    if (location.hash!=='#year-run') return;
    history.replaceState(null,'',location.pathname+location.search);
    setMobileTab('wallet');
    yearOpen();
  });
}
