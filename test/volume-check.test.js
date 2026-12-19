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
