assert.equal(new Set(heroes.map(h=>h.name)).size,30);
assert.equal(crops.length,heroes.length);
for(const h of heroes){
 assert.ok(crops[h.id].face.startsWith('/9j/'));
 assert.ok(crops[h.id].first.startsWith('iVBOR'));
 if(h.arms.length>1)assert.ok(crops[h.id].second.startsWith('iVBOR'));
 assert.ok(h.arms.every(a=>types[a]));
}
let tested=0;
for(const mode of ['balanced','camp','arms'])for(let count=1;count<=10;count++)for(let cap=15;cap<=18;cap++){
 const params={mode,count,cap};
 const required=count*(18-cap);
 if(required>heroes.filter(h=>h.cost===5).length)assert.throws(()=>plan(params),/5 御/);
 else{
  const result=plan(params);
  assert.equal(result.length,count);assert.equal(new Set(result.flat()).size,3*count);
  assert.ok(result.every(t=>t.length===3&&sum(t)<=cap));
 }
 tested++;
}
const custom=plan({count:6,mode:'camp',cap:17,excluded:[0,1],locked:[[12,13,14]]});
assert.equal(custom[0].join(), '12,13,14');assert.ok(custom.flat().every(id=>id>=2));
assert.throws(()=>plan({count:2,cap:16,locked:[[9,10,11]]}),/超出/);
assert.throws(()=>plan({count:10,cap:18,excluded:[2]}),/还缺/);
assert.throws(()=>replaceMember(custom,1,0,12,[0],18),/解锁/);
assert.throws(()=>replaceMember([[0,1,2],[6,7,8]],0,0,6,[],15),/超出/);
const swapped=replaceMember(custom,1,0,custom[2][1],[0],18);
assert.equal(swapped[2][1],custom[1][0]);assert.equal(new Set(swapped.flat()).size,18);
assert.equal(clash('p','c'),1);assert.equal(clash('s','c'),-1);assert.equal(clash('c','b'),0);
console.log(tested,'configurations, images, exclusions, locks, exchanges and counters passed');
