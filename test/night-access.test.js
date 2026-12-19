const assert = require('node:assert/strict'), fs=require('node:fs');
const styles=fs.readFileSync('css/app.css','utf8'), street=fs.readFileSync('css/look-street.css','utf8');
function light(hex){
  const rgb=hex.match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return 0.05+rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}
const ink=styles.match(/#dtabs .dtab.on \{ color: #([\da-f]+)/)[1];
const ends=street.match(/\.dtab\.on \{ background: linear-gradient\(90deg, #(\w+), #(\w+)/).slice(1);
for (const color of ends) assert.ok(light(color)/light(ink)>=4.5);
assert.ok(light('a1a1ae')/light('0c0c11')>=4.5);
assert.match(styles,/:focus-visible\s*\{\s*outline: 2px solid white/);
console.log('Night navigation contrast and focus rules passed');
