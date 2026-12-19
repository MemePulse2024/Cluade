const assert = require('node:assert/strict');
const { volumeMix } = require('../js/15c-volume-check.js');
const swap = (id,from,tx,n) => ({id,from,transaction:{id:tx},amount1In:Math.max(0,n),amount1Out:Math.max(0,-n)});
const sample = [swap(1,'A','x',20),swap(2,'a','x',-10),swap(3,'A','y',5),swap(4,'A','z',-5),
  swap(5,'b','f',30),swap(6,'c','g',20),swap(7,'d','h',10)];
const m = volumeMix([...sample,sample[1],{id:8}],1);
assert.deepEqual(m,{count:7,wallets:4,top:.9,round:.3,both:.1});
assert.equal(volumeMix(sample,0),null);
assert.equal(volumeMix([],1),null);
assert.equal(volumeMix([swap(1,'a','x',1),swap(2,'b','x',-1)],1),null);
console.log('Volume checks passed');
const {volumeWindow} = require('../js/15c-volume-check.js');
const page = (n,t) => ({...swap(1,'a','route',n),timestamp:t});
const result = volumeWindow([[page(3,10),page(5,9),page(2,9)],[page(-3,10),page(7,8)]],0,3);
assert.equal(result.start,10);
assert.equal(result.list.length,2);
assert.equal(volumeMix(result.list,1).round,1);

// review 19 Dec: the plain-English verdict stays mild and explains arbitrage
const {volumeVerdict} = require('../js/15c-volume-check.js');
assert.match(volumeVerdict({round:.6,top:.2,wallets:40,span:86400}), /arbitrage\). That is normal/);
assert.match(volumeVerdict({round:.1,top:.7,wallets:9,span:86400}), /just 3 addresses/);
assert.match(volumeVerdict({round:.1,top:.1,wallets:50,span:86400}), /broad trading/);
assert.match(volumeVerdict({round:.1,top:.4,wallets:10,span:600}), /Nothing stands out.*under an hour/);
assert.doesNotMatch(volumeVerdict({round:.9,top:.9,wallets:2,span:86400}), /fake|scam|manipulat/i);
console.log('Volume verdict checks passed');
