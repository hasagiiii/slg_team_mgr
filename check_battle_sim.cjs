'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {simulate,request}=require('./battle_sim.cjs');
function protocol(input,success=true) {
  const payload=request(Buffer.from(typeof input==='string'?input:JSON.stringify(input)));
  const out=JSON.parse(JSON.stringify(payload));
  assert.equal(out.ok,success);
  if(!success)assert.equal(typeof out.error,'string');
  return out;
}
const base={left:{heroes:['刘备','关羽','张飞']},right:{heroes:['曹操','郭嘉','荀彧']},seed:0};
const fixed={left:{...base.left,troop:'枪兵',formation:'一字阵',tech:0,buildings:0,morale:0},
  right:{...base.right,formation:15502,troop:2000,tech:{65092:0},buildings:{totem蜀:0}},seed:0};
const simple=simulate(fixed);
const one=simulate({...fixed,count:1}).groups[0];
assert.deepEqual([one.avgLoss,one.avgOpponentLoss,one.wins,one.draws,one.losses],
 [simple.left.loss,simple.right.loss,+(simple.winner==='left'),+(simple.winner==='draw'),+(simple.winner==='right')]);
const many=protocol({...fixed,count:7,plans:[{name:'甲'},{name:'乙'}]});
const [first,second]=many.groups;
assert.deepEqual({...first,name:'乙'},second);
assert.equal(first.wins+first.draws+first.losses,7);
assert.equal(first.winRate,Math.round(first.wins*10000/7)/100);
for(const count of [0,101,1.2,null])assert.throws(()=>simulate({...fixed,count}),/每组场数/);
for(const points of [[0,111,0,0],[35,35,35,35],[0,-1,0,0],[0,1.5,0,0]]){
 const error=protocol({...fixed,right:{heroes:[{id:10001,points}]}},false).error;
 assert.match(error,/右方【曹操】.*武力.*智力.*统率.*先攻/);
}
const sword=key=>({...fixed,left:{...fixed.left,heroes:[{name:'孙权',items:['八面汉剑'],itemStars:{[key]:1},itemLevels:{[key]:10},itemQuality:{[key]:4}},'马超','黄盖']}});
assert.deepEqual(protocol(sword('八面汉剑')),protocol(sword(11411)));
const invalidSword=sword('八面汉剑');
invalidSword.left.heroes[0].itemStars[11411]=0;
assert.throws(()=>simulate(invalidSword),/名称和编号/);
assert.throws(()=>simulate(sword('玉杯')),/宝物配置/);
assert.equal(simple.seed,0);assert.equal(simple.trials,0);
assert.equal(simple.left.formationId,15501);assert.equal(simple.right.formationId,15502);
assert.equal(simple.left.troopId,1000);assert.equal(simple.right.troopId,2000);
assert.equal(simple.left.morale,0);assert.ok(Object.values(simple.left.tech).every(v=>v===0));
assert.equal(simple.right.tech['65092'],0);assert.equal(simple.right.tech['65093'],10);
assert.equal(simple.right.buildings.totem蜀,0);assert.equal(simple.right.buildings.totem群,10);
const auto=protocol(base);
assert.equal(auto.trials,120);assert.equal(auto.left.autoFormation,true);
assert.equal(auto.right.autoTroop,true);
assert.deepEqual(auto,protocol(base));
assert.ok(auto.rounds>=1&&auto.rounds<=8);
for(const key of ['left','right']) {
  const side=auto[key];
  assert.equal(side.start,15000);
  assert.equal(auto.roundData.at(-1)[key],side.remaining);
  assert.equal(side.remaining+side.loss,side.start);
  assert.equal(side.heroes.reduce((s,h)=>s+h.remaining,0),side.remaining);
  assert.ok([...Object.values(side.tech),...Object.values(side.buildings)].every(v=>v===10));
}
const custom={left:{heroes:[null,{id:10001,points:[8,0,0,0],innateLevel:3,tactics:[12001,null,null],
  items:[null,'玉杯'],itemLevels:{11002:2},itemStars:{11002:0},troops:8500,
  heroKit:{weapon:{id:32001,stats:{智力:250},skills:[320014,null]}}}],troop:0,formation:'雁行阵'},
  right:{heroes:[10101,null,10102],formation:15503,troop:1000}};
const result=simulate(custom);
assert.deepEqual(result.left.snapshot.enemy.members,[null,10001,null]);
assert.deepEqual(result.left.snapshot.hp,[5000,8500,5000]);
assert.equal(result.left.snapshot.enemy.config.heroKit[10001].weapon.stats.智力,250);
assert.equal(result.left.snapshot.enemy.config.items[11002],2);
assert.equal(auto.left.snapshot.enemy.shape,auto.left.formationId);
assert.equal(auto.left.snapshot.enemy.troop,auto.left.troopId);
const mirror={base:custom.left,original:11002,count:1,variants:[{id:11408,level:10,stars:1,owned:true},{id:11306,level:5,stars:0,owned:false}]};
const snapshot=structuredClone(mirror), batch=simulate(mirror);
assert.deepEqual(mirror,snapshot);
assert.equal(batch.slot,2);
for(const [i,v] of mirror.variants.entries()){
  const changed=structuredClone(mirror.base);
  Object.assign(changed.heroes[1],{items:[null,v.id],itemLevels:{[v.id]:v.level},itemStars:{[v.id]:v.stars}});
  const fight=simulate({left:changed,right:mirror.base,seed:batch.seed});
  const row=batch.groups[i];
  assert.equal(row.snapshot.enemy.config.equipment[10001][1],v.id);
  assert.equal(batch.snapshot.enemy.config.equipment[10001][1],11002);
  assert.deepEqual([row.avgLoss,row.avgOpponentLoss,row.wins,row.draws,row.losses],
    [fight.left.loss,fight.right.loss,+(fight.winner==='left'),+(fight.winner==='draw'),+(fight.winner==='right')]);
}
assert.throws(()=>simulate({...mirror,base:{...custom.left,level:10}}),/解锁/);
assert.equal(result.left.start,8500);assert.equal(result.left.troopId,0);
assert.equal(result.right.heroes[1].slot,2);assert.equal(result.left.heroes[0].slot,1);
assert.ok(result.left.heroes[0].skills.includes('玉杯'));
assert.ok(result.left.heroes[0].tactics.includes('横槊赋诗'));
assert.equal(result.left.heroes[0].traits.length,1);
assert.throws(()=>simulate({...fixed,left:{heroes:[null]}}),/至少/);
for(const invalid of [{heroes:['刘备',10101]},{heroes:['孙权'],tech:11},{heroes:[{id:10001,stars:6}]},
  {heroes:[{id:10001,items:[11002,11002]}]},{heroes:[{id:10001,points:[100,0,0,0]}]},
  {heroes:['张飞'],formation:'壹字'},{heroes:['刘备'],troop:-1},{heroes:['刘备'],buildings:{魏:false}},
  {heroes:['曹操'],tech:{other:1}},{heroes:['吕布'],positions:[0,1,1]},{heroes:[{name:'吕布',foo:1}]}]) {
  assert.throws(()=>simulate({...fixed,left:invalid}),e=>e.constructor.name==='Invalid');
}
protocol('hello',false);protocol('x'.repeat(65537),false);protocol({...fixed,seed:-1},false);
const list=JSON.parse(fs.readFileSync(path.join(__dirname,'apk-1.0.7.0/heroes.json'),'utf8')).heroes;
// Compare every round and final unit totals to the full browser drill's real report entry point.
const browser=require('./check_drill_batch.cjs');
browser.byHero=new Map(list.map(h=>[h.id,{...h,arms:Object.values(h.rawCard.soldiers_type)}]));
const army=require('./apk-1.0.7.0/army-rules.json');
const icons=require('./apk-1.0.7.0/formation-icons/icons.json');
browser.armyRules.troops=army.troops;
browser.armyRules.shapes=Object.fromEntries(Object.entries(army.shapes).map(([key,s])=>[key,{...s,defaultEyes:icons[key].order}]));
const replay=[auto.left,auto.right].map(s=>({shape:s.formationId,troop:s.troopId,morale:s.morale,
  research:{...s.tech,...s.buildings},heroes:s.heroes.map(h=>({id:h.id,level:s.level,troops:h.start,stars:0}))}));
const original=browser.window.simulateRealReport(replay,base.seed);
assert.equal(original.outcome,auto.outcome);
assert.deepEqual(Array.from(original.roundData,e=>({round:e.round,left:e.left[0],right:e.left[1]})),auto.roundData);
assert.deepEqual(Array.from(original.units,h=>[h.hp,h.damage,h.heals]),
  [...auto.left.heroes,...auto.right.heroes].map(h=>[h.remaining,h.damage,h.heal]));
const stone=simulate({...fixed,left:{heroes:[10101],formation:15501,positions:[1,2,0],troop:1000,cells:[31,33,29]}});
assert.equal(stone.left.heroes[0].position,'中前');
assert.throws(()=>simulate({...fixed,left:{heroes:[10101],formation:15501,stones:{15801:29}}}),/重叠/);
const locked=simulate({...custom,left:{...custom.left,level:10}});
assert.equal(locked.left.heroes[0].traits.length,0);
assert.equal(locked.left.heroes[0].tactics.length,0);
assert.equal(locked.left.heroes[0].skills.length,1);
const raisedPeak=simulate({...custom,left:{...custom.left,level:10,peak:35}});
assert.equal(raisedPeak.left.heroes[0].traits.length,1);
assert.equal(raisedPeak.left.heroes[0].skills.length,2);
const items=require('./apk-1.0.7.0/treasures.json');
for(let i=0;i<items.length;i+=6){
  const heroes=[10001,10002,10003].map((id,j)=>({id,items:items.slice(i+j*2,i+j*2+2).map(t=>t.id)}));
  const r=simulate({...fixed,left:{heroes,troop:3000,formation:15503},seed:i+31});
  assert.ok(Number.isFinite(r.left.remaining)&&Number.isFinite(r.right.remaining));
}
for(let i=0;i<list.length;i+=3) {
  const heroes=list.slice(i,i+3).map(h=>h.id);
  const r=simulate({...fixed,left:{heroes,troop:4000,formation:15503},seed:i});
  assert.ok(r.ok&&Number.isFinite(r.left.remaining)&&Number.isFinite(r.right.remaining));
}
console.log('PASS',list.length,'heroes,',items.length,'items, browser parity, slots, gear, levels, validation and deterministic trial selection',auto.left.troop,auto.left.formation,auto.right.troop,auto.right.formation,auto.outcome,auto.rounds);
