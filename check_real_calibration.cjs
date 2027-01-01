'use strict';
// Offline, full catalog. Optional arguments are local report detail JSON files.
// Only the inferred opening lineups enter the battle. No account or game access.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=require('./check_drill_batch.cjs');
Object.assign(ctx,require('./battle_sim.cjs').catalog());
const pool=fs.readFileSync('pool.js','utf8');
for(const [start,end] of [
 ['function personalTreasureLevel(', 'function qualityField('],
 ['function kitAmount(', 'function refreshKit('],
 ['function training(', 'function teamOf(']
]){
 const a=pool.indexOf(start),b=pool.indexOf(end,a);
 assert(a>=0&&b>a);vm.runInContext(pool.slice(a,b),ctx);
}
const {simulateRealReport:simulate,reportDeckUI:ui}=ctx.window;
const sum=ns=>ns.reduce((a,b)=>a+b,0),seed=12345;
const heroes=ids=>ids.map(id=>({id,level:48,troops:9118,tactics:[],items:[],heroKit:{}}));
const teams=[{shape:15502,troop:1000,heroes:heroes([10202,10210,10104])},
 {shape:15502,troop:4000,heroes:heroes([10208,10206,10205])}];
const [a,b]=teams.map(t=>t.heroes);
a[0].tactics=[14056];a[1].tactics=[12210,14061];a[2].tactics=[13104,14017];
b[0].tactics=[12208,14039];b[2].tactics=[14007,12205];
const run=simulate(teams,seed,{},[]);
const flow=run.flow;
assert.equal(flow.find(e=>e.kind==='loss'&&e.skill==='陆拔山岳').amount,548);
assert(flow.some(e=>e.kind==='bonus'&&e.stat==='普攻系数'&&e.amount===4.5));
assert(flow.some(e=>e.kind==='bonus'&&e.stat==='兵力招降'&&e.amount===6.5));
assert(flow.some(e=>e.kind==='heal'&&e.skill==='兵力招降'));
assert(flow.some(e=>e.kind==='heal'&&e.skill==='血战八方'));
assert(flow.some(e=>e.kind==='heal'&&e.skill==='不惜躯命'));
assert(flow.some(e=>e.kind==='trigger'&&e.skill==='侵掠如火'&&e.value==='生效'));
assert.deepEqual(run.units,simulate(teams,seed).units);
const early=structuredClone(teams);
early[0].heroes[1].items=[11301,11017];
const events=simulate(early,seed,{},[]).flow;
const poison=events.findIndex(e=>e.round===1&&e.kind==='loss'&&e.cause==='中毒');
assert(poison>0);
const book=events.findIndex(e=>e.round===1&&e.kind==='status'&&e.effect==='中毒');
const cost=events.findIndex(e=>e.round===1&&e.kind==='loss'&&e.skill==='陆拔山岳');
assert(book>=0&&book<cost&&cost<poison);
assert.equal(events.filter(e=>e.round===1&&e.kind==='loss'&&e.skill==='陆拔山岳').length,1);
assert(events.slice(cost,poison).some(e=>e.kind==='bonus'&&e.stat==='智力免伤'&&e.amount<0));
const victim=events[poison].target;
assert(events.findIndex(e=>e.round===1&&e.actor===victim&&['move','attack'].includes(e.kind))>poison);
// Deterministic mechanics checks independent of the private reports.
function duel(){
 const teams=ctx.test.regularSides();
 for(const u of teams.flat()){
  u.id=8000;u.tactics=[];u.skills=[];u.traits=[];u.arm=4;u.x=1;u.y=u.side?2:1;
  u.hp=u.max=50000;u.combo=0;u.dodge=0;
 }
 return teams;
}
{
 const teams=duel(),u=teams[0][0];
 u.id=10206;u.combo=1;u.tactics=[12206];
 u.skills=[{name:'七尺具剑',type:'追击',desc:'普攻后额外造成3次普攻',chance:100},
  {id:11209,name:'狂歌戟',type:'追击',desc:ctx.byItem.get(11209).effect,chance:100}];
 const result=ctx.test.battle(teams,seed);
 assert.equal(u.actions[0].count,result.events.length-1);
 assert.equal(u.actions[1].count,u.actions[3].count+u.actions[4].count+3*u.actions[0].count);
 assert(result.events.some(e=>e.lines.some(line=>line.includes('猎挽天狼'))));
}
{
 const teams=duel(),u=teams[0][0];
 u.skills=[null,{id:11554,name:'战国策',type:'主动',chance:100,desc:ctx.byItem.get(11554).effect}];
 for(const v of teams[1])v.disarm=8;
 const result=ctx.test.battle(teams,seed);
 const hits=result.events[2].lines.filter(s=>s.includes('战国策 →'));
 assert.equal(hits.length,3);
}
{
 const teams=duel(),u=teams[0][0];
 u.id=10213;u.tactics=[12213];
 u.skills=[{name:'枭姬铃',type:'追击',chance:100,params:['8%','100%'],desc:'夺取武力和统率'}];
 for(const v of teams[1])v.id=10208;
 const result=ctx.test.battle(teams,seed);
 const first=result.events[1].lines.join(' ');
 assert.match(first,/明珠步障.*武力暴击率增加10%/);
}
{
 const teams=duel(),keeper=teams[0][0],trace=[];
 keeper.id=10105;
 keeper.skills=[{name:'卧龙铛',type:'指挥',params:['16%','120%'],desc:'智力技能伤害降低16%，反击伤害率120%'}];
 for(const enemy of teams[1])enemy.tactics=[12002];
 ctx.test.battle(teams,seed,'平原',true,undefined,false,trace);
 const dots=trace.filter(e=>e.kind==='loss'&&e.skill==='十胜十败'&&e.cause);
 const mental=dots.filter(e=>['灼烧','中毒'].includes(e.cause)).length;
 assert(mental>0&&dots.length>mental);
 assert.equal(keeper.bellStats.checks,dots.length-mental);
 assert.equal(keeper.bellStats.reductions,mental);
}
for(const [arm,match,research,expected] of [[1,3,10,.05],[1,2,10,0],[1,3,9,0],[4,3,10,0]]){
 const teams=duel();
 for(const u of teams[0]){u.arm=arm;u.opening={...u.opening,match,research}}
 ctx.test.battle(teams,seed);
 for(const u of teams[0]){
  assert.equal(u.armorPierce,expected);
  assert.equal(u.insight,expected);
 }
}
{
 const teams=duel(),trace=[];
 teams[0][0].tactics=[13202];
 ctx.test.battle(teams,seed,'平原',true,undefined,false,trace);
 const layers=trace.filter(e=>e.kind==='status'&&e.effect==='抵御');
 assert([1,2].includes(layers.length)&&layers.every(e=>e.round===1&&e.targetSide==='attack'));
}
{
 const reductions=events.filter(e=>e.kind==='bonus'&&e.stat==='承疗'&&e.amount<0);
 assert(reductions.some(e=>e.round===1&&e.amount<=-40));
 // Reversing the skill description used to silently drop all heal reduction.
 const teams=duel(),trace=[];
 teams[0][0].tactics=[12102];
 for(const u of teams.flat())u.stats=[220,220,220,200];
 const result=ctx.test.battle(teams,seed,'平原',true,undefined,false,trace);
 assert(trace.some(e=>e.kind==='bonus'&&e.stat==='武力增伤'&&e.amount===12));
 assert.equal(trace.filter(e=>e.kind==='status'&&e.effect==='溺水'&&e.round===2).length,3);
 for(const n of [2,3,4,5]){
  for(const unit of result.events[n].initiative.filter(e=>e.side===1))
   assert.equal(unit.speed,n===3||n===4?170:200);
 }
}
{
 const teams=duel(),trace=[],attacker=teams[0][0];
 teams[0]=[attacker];
 attacker.skills=[null,{id:11007,name:'游侠双戟',type:'被动',desc:ctx.byItem.get(11007).effect}];
 for(const u of teams.flat()){u.arm=u.side?3:1;u.y=u.side?5:1;u.stats=[220,220,220,u.side?120:350]}
 ctx.test.battle(teams,seed,'平原',true,undefined,false,trace);
 const hits=trace.filter(e=>e.round===1&&e.kind==='loss'&&e.actorSide==="attack");
 const first=hits.find(e=>e.skill==='普通攻击'),splash=hits.find(e=>e.skill==='游侠双戟');
 const shield=trace.find(e=>e.round===1&&e.kind==='shield'&&e.stat==='抵挡');
 assert(first&&shield&&splash);
 assert.equal(splash.amount,Math.round((first.amount+shield.amount)*.35));
}
async function batch(sides,firstSeed=seed){
 const before=JSON.stringify(sides);
 const {rows}=await ui.runRealBatch(sides,firstSeed,{},()=>true);
 assert.equal(rows.length,100);
 const max=sides.map(t=>sum(t.heroes.map(h=>h.troops)));
 const remaining=rows.map(row=>row.loss.map((v,i)=>max[i]-v));
 const outcomes={};let rounds=0;
 for(const [i,row] of rows.entries()){
  const result=simulate(sides,row.seed);
  assert.equal(result.outcome,row.outcome);
  const [attack,defense]=remaining[i];
  assert.equal(row.outcome,!defense?'我方胜利':!attack?'我方战败':'八回合平局');
  if(attack&&defense)assert.equal(result.rounds,8);
  for(const [j,team] of ['我方','敌方'].entries()){
   const units=result.units.filter(u=>u.side===team);
   assert.equal(sum(units.map(u=>u.hp)),remaining[i][j]);
   for(const u of units)assert.equal(u.max-u.received+u.recovered,u.hp);
  }
  rounds+=result.rounds;outcomes[row.outcome]=(outcomes[row.outcome]||0)+1;
 }
 assert.equal(JSON.stringify(sides),before);
 return {seed:firstSeed,outcomes,rounds:rounds/rows.length,remaining:max.map((_,i)=>{
  const sorted=remaining.map(pair=>pair[i]).sort((a,b)=>a-b);
  return {mean:sum(sorted)/sorted.length,p10:sorted[9],p90:sorted[89]};
 })};
}
(async()=>{
 await batch(teams);
 for(const file of process.argv.slice(2)){
  const {inferred}=JSON.parse(fs.readFileSync(file,'utf8'));
  for(const firstSeed of [seed,7654321])
   console.log(file,JSON.stringify(await batch([inferred.attack,inferred.defense],firstSeed)));
 }
 console.log('PASS: full catalog, passive effects, damage conversion, troop ledger and two 100-seed batches per supplied lineup');
})().catch(e=>{console.error(e);process.exitCode=1});
