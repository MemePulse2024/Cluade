const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname,'..');
const stage = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'card-'));
const kinds = ['stake','weekly','backtest','token','whales','copy'];
const files = ['index.html','about.html','PulseSignal.html','duel/index.html',...kinds.map(k=>k+'/index.html')];
try {
  fs.mkdirSync(path.join(stage,'js')); for (const d of ['duel',...kinds]) fs.mkdirSync(path.join(stage,d));
  for (const enabled of [false,true]) {
    for(const file of files) fs.copyFileSync(path.join(root,file),path.join(stage,file));
    const source = fs.readFileSync(path.join(root,'js/02-helpers.js'),'utf8');
    fs.writeFileSync(path.join(stage,'js/02-helpers.js'),source.replace(/const PUBLIC_LAUNCH = (true|false);/,'const PUBLIC_LAUNCH = '+enabled+';'));
    require('node:child_process').execFileSync('python3',[path.join(root,'tools/stage-social.py'),stage]);
    const picture = path.join(stage,'garage369-x.png');
    assert.equal(fs.existsSync(picture),enabled);
    if(enabled){
      for (const k of ['duel',...kinds]) {
        const jpg = fs.readFileSync(path.join(stage,'garage369-'+k+'.jpg'));
        assert.ok(jpg[0]===0xff && jpg[1]===0xd8 && jpg.length<300000, k);   // small enough for WhatsApp to show
        let i = 2; while (!(jpg[i+1]>=0xc0 && jpg[i+1]<=0xc3)) i += 2+jpg.readUInt16BE(i+2);   // the size is in the first SOF part
        assert.deepEqual([jpg.readUInt16BE(i+7),jpg.readUInt16BE(i+5)],[1200,630],k);
      }
      const png = fs.readFileSync(picture);
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630]);
    }
    for(const file of files){
      const head = fs.readFileSync(path.join(stage,file),'utf8').split('</head>')[0];
      if(!enabled) assert.doesNotMatch(head,/property="og:|name="twitter:/);
      else {
        assert.match(head,/twitter:card" content="summary_large_image"/);
        for(const kind of ['og','twitter']){
          for(const key of ['title','description','image','image:alt'])
            assert.equal(head.split('"'+kind+':'+key+'"').length,2);
          assert.ok(head.includes(kind+':image" content="https://garage369.win/'+(file.includes('/')?'garage369-'+file.split('/')[0]+'.jpg':'garage369-x.png')+'"'));
        }
      }
    }
  }
  // the duel page only passes duel links through, and only to this site
  const js = fs.readFileSync(path.join(root,'duel/index.html'),'utf8').match(/<script>(.*?)<\/script>/s)[1];
  const go = hash => { let to; new Function('location',js)({hash,replace:u=>{to=u;}}); return to; };
  const id = '11111111-1111-4111-8111-111111111111';
  assert.equal(go('#vs-'+id+'-Calm_Fox1'),'../#vs-'+id+'-Calm_Fox1');
  assert.equal(go('#duel-'+id+'-'+id+'-1798245200'),'../#duel-'+id+'-'+id+'-1798245200');
  for(const bad of ['','#','#bt=x','#vs-<b>','#vs-a//evil.example','javascript:alert(1)']) assert.equal(go(bad),'../#challenge');
} finally { fs.rmSync(stage,{recursive:true,force:true}); }
console.log('Launch and pre-launch Pages metadata passed');
