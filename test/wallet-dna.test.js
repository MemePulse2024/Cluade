const assert=require('node:assert/strict');
const {dnaProfile}=require('../js/15i-wallet-dna.js');
const day=86400,range={start:0,end:90*day};
function leg(id,t,a='a',b='b') {
  return {timestamp:String(t),transaction:{id:String(id)},pair:{token0:{id:a},token1:{id:b}}};
}
assert.equal(dnaProfile([leg(1,-1),leg(2,range.end)],range),null);
const small=dnaProfile([leg(1,0),leg(1,0,'b','c'),leg(2,300),leg(3,601)],{...range,partial:true});
assert.equal(small.n,3);
assert.equal(small.ranked.find(x=>x.i===0).score,.5);
assert.equal(small.title,'Rookie');
assert.equal(small.partial,true);
assert.equal(small.hours[0],3);
assert.throws(()=>dnaProfile([leg(1,0),leg(1,4)],range));
const sample=(time,types=2,n=12)=>Array.from({length:n},(_,j)=>leg('private-id-'+j,time(j),'secret',String(j%types)));
for(const [name,list] of [
  ['Street Racer',sample(j=>43200+j*60)],
  ['Circuit Ace',sample(j=>43200+j*day,1)],
  ['Night Owl',sample(j=>j*day)],
  ['Explorer',sample(j=>43200+j*day,12)],
  ['Endurance',sample(j=>43200+j*day,2,90)],
  ['Weekend GT',sample(j=>(2+j%2+7*Math.floor(j/2))*day+43200)]
]) {
  const d=dnaProfile(list,range);
  assert.equal(d.title,name);
  assert.deepEqual(dnaProfile(list.reverse(),range),d);
  assert.doesNotMatch(JSON.stringify(d),/private-id|secret/);
  assert.ok(d.ranked.every(x=>x.score>=0&&x.score<=1));
  if(name==='Endurance') assert.equal(d.streak,90);
}
console.log('Wallet DNA • six cars, boundaries, ordering, partial, privacy and multi-hop passed');
