const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname,'..');
const stage = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'card-'));
const files = ['index.html','about.html','PulseSignal.html'];
try {
  fs.mkdirSync(path.join(stage,'js'));
  for (const enabled of [false,true]) {
    for(const file of files) fs.copyFileSync(path.join(root,file),path.join(stage,file));
    const source = fs.readFileSync(path.join(root,'js/02-helpers.js'),'utf8');
    fs.writeFileSync(path.join(stage,'js/02-helpers.js'),source.replace(/const PUBLIC_LAUNCH = (true|false);/,'const PUBLIC_LAUNCH = '+enabled+';'));
    require('node:child_process').execFileSync('python3',[path.join(root,'tools/stage-social.py'),stage]);
    const picture = path.join(stage,'garage369-x.png');
    assert.equal(fs.existsSync(picture),enabled);
    if(enabled){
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
          assert.ok(head.includes(kind+':image" content="https://garage369.win/garage369-x.png"'));
        }
      }
    }
  }
} finally { fs.rmSync(stage,{recursive:true,force:true}); }
console.log('Launch and pre-launch Pages metadata passed');
