// Exercise real catalog entries through the same battle() used by the drill UI.
const fs=require('node:fs'),assert=require('node:assert/strict');
const load=name=>JSON.parse(fs.readFileSync(`apk-1.0.7.0/${name}.json`,'utf8'));
module.exports=function checkTreasures(ctx){
 const heroes=load('heroes').heroes.filter(h=>h.isUnlock),items=load('treasures'),levels=load('treasure-levels');
 const baseline=ctx.test.regularSides(),original=ctx.byHero;
 const heroMap=new Map(heroes.map(h=>[h.id,h]));
 const innate=(id,lv=10)=>{const h=heroMap.get(id),l=h.byQuality[0].skillLevels[lv-1];return {name:h.mainSkill.name,type:h.mainSkill.type,level:lv,desc:l?.description||'',params:l?.parameters||[],chance:l?.chancePct||0}};
 const free=(id,lv=10,table=levels)=>{const t=items.find(x=>x.id===id),l=table[id][lv-1];return {id,name:t.name,type:t.type,desc:l.effect,chance:l.chance,level:lv}};
 function fixture(){
  const sides=structuredClone(baseline);
  for(const [i,u] of sides.flat().entries())Object.assign(u,{id:8000+i,name:'将'+i,camp:'魏',hp:32000-i*500,max:50000,stats:[240-i*5,180+i*10,200,400-50*i],front:i%3!==2,arm:2,x:i%3,y:i<3?1:4,skills:[null,null,null],traits:[],tactics:[],out:0,guard:0});
  return sides;
 }
 const equip=(u,id,lv=10)=>{u.id=id;u.name=heroMap.get(id).name;u.skills[0]=innate(id,lv)};
 function play(sides,seed=42){
  const result=ctx.test.battle(sides,seed);
  for(const u of result.all){
   const tag=u.name+' '+u.skills.map(s=>s?.name).join(' ');
   assert(u.hp>=0&&u.hp<=u.max&&u.stats.every(Number.isFinite),tag);
   for(const k of ['damage','heals'])assert.equal(u[k],u.actions.reduce((sum,a)=>sum+a[k],0),tag+' '+k);
  }
  assert(!result.events.some(e=>e.lines.some(s=>/NaN|undefined|Infinity/.test(s))),result.events.flatMap(e=>e.lines).find(s=>/NaN|undefined|Infinity/.test(s)));
  return result;
 }
 const tested=new Set(),seen=new Set(),missing=[];
 ctx.byHero=heroMap;
 try{
  {
   const run=(seed,enabled=true,disarmed=false,details=true)=>{
    const sides=fixture(),u=sides[0][0],flow=details?[]:null;
    for(const v of sides.flat())Object.assign(v,{arm:4,x:0,y:v.side,hp:50000,disarm:8});
    Object.assign(u,{name:'太史慈',id:10206,tactics:enabled?[13206]:[],disarm:disarmed?8:0});
    equip(sides[1][0],10003);
    const result=ctx.test.battle(sides,seed,'',details,undefined,false,flow);
    return {flow,result};
   };
   const procs=flow=>flow.filter(e=>e.round&&e.kind==='trigger'&&e.skill==='神射破谋');
   const {flow,result}=run(42),triggers=procs(flow);
   assert(triggers.length>0&&triggers.length<24);
   assert.equal(result.all[0].tacticCount,triggers.length);
   assert.equal(flow.filter(e=>!e.round&&e.skill==='神射破谋'&&e.value==='生效').length,1);
   const i=flow.indexOf(triggers[0]);
   assert.equal(flow[i-1].kind,'loss');
   const debuffs=flow.slice(i+1,i+5).filter(e=>e.kind==='bonus'&&e.stat==='智力');
   assert.equal(new Set(debuffs.map(e=>e.target)).size,2);
   for(const e of debuffs){
    assert.equal(e.amount,-20);assert.equal(e.unit,'%');assert.equal(e.targetSide,'defense');
    const v=result.all.find(x=>x.name===e.target);
    assert(e.detail.includes(`（${v.openingStats[1]*.8}）`));
   }
   assert(flow.slice(i+1,i+5).some(e=>e.skill==='麈尾扇'));
   assert(flow.some(e=>e.kind==='expire'&&e.effect==='智力降低'));
   assert.equal(procs(run(42,false).flow).length,0);
   assert.equal(procs(run(42,true,true).flow).length,0);
   const totals=r=>Array.from(r.all,u=>[u.hp,u.tacticCount,u.stats[1]]);
   assert.deepEqual(totals(result),totals(run(42,true,false,false).result));
   console.log('PASS: 神射破谋普攻后概率触发、两目标降智、麈尾扇、到期与怯战');
  }
  // 司马懿先移动，曹操发动七星灯时还没拿到自己的移动盾。
  for(const side of [0,1]){
   const lamp=(arm,hp=8909)=>{
    const sides=fixture(),[sima,cao]=sides[side],flow=[];
    for(const unit of sides.flat())unit.y=unit.side?50:0;
    Object.assign(sima,{name:'司马懿',arm,hp:8800,max:8800});
    Object.assign(cao,{name:'曹操',arm:3,hp,max:8909});
    cao.skills[1]=free(11114);
    ctx.test.battle(sides,42,'',true,undefined,false,flow);
    const first=flow.filter(e=>e.round===1),start=first.findIndex(e=>e.kind==='trigger'&&e.skill==='七星灯');
    assert(start>=0);
    const events=first.slice(start+1,start+4);
    assert.deepEqual(events.map(e=>e.effect||e.kind),['治疗','heal','续命']);
    assert(events.every(e=>e.actor==='曹操'&&e.target===events[0].target));
    return events[1];
   };
   const full=lamp(3);
   assert.deepEqual([full.target,full.amount,full.remaining],['曹操',0,8909]);
   assert.equal(lamp(2).target,'司马懿');
   const hurt=lamp(3,8850);
   assert.equal(hurt.target,'曹操');assert(hurt.amount>0&&hurt.amount<=59);
  }
  console.log('PASS: 七星灯按当时兵力和盾甲选人，满兵零治疗和续命同目标');
  for(const side of [0,1]){
   const lineup=fixture(),guo=lineup[side][0];
   for(const [i,u] of lineup.flat().entries()){
    u.stats[3]=500-i*60;u.hp=u.max=50000;u.y=u.side?50:0;
   }
   for(const team of lineup)equip(team[1],10003);
   equip(guo,10002);guo.stats[3]=650;guo.tactics=[12002];
   guo.skills[1]=free(11003);guo.skills[2]=free(11409);
   const run=(chance,seed=42,edit=()=>{},details=true)=>{
    const sides=structuredClone(lineup),actor=sides[side][0];
    for(const s of actor.skills)s.chance=chance;
    edit(sides,actor);
    return ctx.test.battle(sides,seed,'',details);
   };
   // 种子 6 首轮抽到伤损；其他种子也可抽到灼烧、中毒或溃逃。
   const failed=run(0,6),lines=failed.events[1].lines.join('|').split('主动阶段|')[1];
   assert.match(lines,/郭嘉 触发战法【十胜十败】.*施加【伤损】.*司马懿 触发【麈尾扇】效果.*司马懿 触发【麈尾扇】效果.*自带宝物【游龙珏】因概率影响未发动。.*宝物【孔雀羽扇】因概率影响未发动。.*宝物【碧血佩】因概率影响未发动。/);
   const caster=failed.all.find(u=>u.id===10002),action=caster.actions.find(a=>a.name==='十胜十败');
   assert.equal(action.count,8);assert(action.damage>0);assert.equal(action.damage,caster.damage);
   assert(caster.actions.slice(0,3).every(a=>!a.count));
   assert.equal(lines.split('触发【麈尾扇】效果').length-1,2);
   const full=run(100),first=full.events[1].lines.join('|');
   assert.match(first,/十胜十败.*触发【游龙珏】.*触发【孔雀羽扇】.*智力免伤减少.*触发【碧血佩】/);
   assert(first.includes('概率 65%')&&first.includes('概率 40%'));
   assert.equal(first.split('触发【麈尾扇】效果').length-1,2);
   assert(full.events.some(e=>e.lines.some(l=>l.includes('获得【受伤】'))));
   assert(full.events.some(e=>e.lines.some(l=>l.includes('已满 3 层'))));
   const silent=run(100,42,(_,a)=>a.silence=1).events[1].lines.join('');
   assert.match(silent,/十胜十败.*施加【灼烧】.*失策，游龙珏未能发动/);
   const mirrored=run(0,6,sides=>{
    const other=sides[1-side][0];
    equip(other,10002);other.tactics=[12002];other.skills[0].chance=0;
   });
   const mirrorLines=mirrored.events[1].lines;
   assert.equal(mirrorLines.filter(l=>l.includes('触发战法【十胜十败】')).length,2);
   for(const prefix of ['我','敌'])assert.equal(mirrorLines.filter(l=>l.startsWith(prefix+'·司马懿 触发【麈尾扇】效果')).length,2);
   const priority=run(0,6,sides=>{
    const first=sides[side][2];first.stats[3]=800;
    first.skills=[null,free(11301)];
   }).events[1].lines;
   const poisoned=priority.filter(l=>l.includes('施加【中毒】')).map(l=>l.split(' 为')[1].split('施加')[0]);
   const chosen=priority[priority.findIndex(l=>l.includes('触发战法【十胜十败】'))+1].split(' 为')[1].split('施加')[0];
   if(poisoned.length===2)assert(!poisoned.includes(chosen));
   const noTactic=run(0,42,(_,a)=>a.tactics=[]);
   assert(!noTactic.events[1].lines.some(l=>l.includes('触发【麈尾扇】效果')));
   const summary=r=>Array.from(r.all,u=>[u.hp,u.damage,u.heals,u.tacticCount]);
   assert.deepEqual(summary(full),summary(run(100,42,undefined,false)));
  }
  console.log('PASS: 十胜十败先于三槽判定、双方麈尾扇、持续伤害归属与控制联动');
  // 典韦：玉具剑先取损兵快照，兕虎甲兵再按队内兵力占比决定治疗或援护。
  for(const side of [0,1]){
   const duel=(hp,max,allyHP,level=10)=>{
    const sides=fixture(),u=sides[side][1];
    for(const v of sides.flat()){v.hp=v.max=12000;v.arm=4;v.opening.morale=100}
    Object.assign(u,{id:10007,name:'典韦',hp,max,stats:[200,50,180,600],tactics:[13007]});
    sides[side][0].hp=allyHP;
    u.skills[2]=free(11019,level);
    return sides;
   };
   const full=duel(9576,9576,12000),round=play(full).events[1].lines.join(' ');
   assert.match(round,/触发【玉具剑】.*兵力招降增加10\.8%.*武力增伤增加10\.8%.*触发战法【兕虎甲兵】.*自身判断成功.*施加【治疗】.*恢复兵力0（9576）/);
   assert.match(round,/兵力招降临时效果结束（0%）/);
   assert.match(round,/武力增伤临时效果结束（0%）/);
   const hurt=duel(10000,20000,9000),batch=structuredClone(hurt),u=hurt[side][1];
   const result=play(hurt),first=result.events[1].lines.join(' ');
   assert.match(first,/兵力招降增加23\.4%.*武力增伤增加23\.4%.*自身判断成功.*恢复兵力405（10405）/);
   assert.match(first,/兵力招降恢复兵力/);
   const action=u.actions.find(a=>a.name==='兕虎甲兵');
   assert(action.heals>=405);assert.equal(action.count,u.tacticCount);
   assert.equal(u.actions[2].count,result.events.filter(e=>e.lines.some(l=>l.includes('触发【玉具剑】'))).length);
   const quick=ctx.test.battle(batch,42,ctx.test.state.terrain,false);
   assert.deepEqual(quick.all.map(v=>[v.hp,v.heals,v.damage]),result.all.map(v=>[v.hp,v.heals,v.damage]));
   const aid=play(duel(8000,8000,9000,1)).events[1].lines.join(' ');
   assert.match(aid,/武力增伤增加5\.4%.*自身判断失败.*援护增加30%.*援护临时效果结束（0%）/);
   const miss=play(duel(9576,9576,12000),1000).events[1].lines.join(' ');
   assert.match(miss,/玉具剑】触发失败.*兕虎甲兵】/);assert.doesNotMatch(miss,/武力增伤增加/);
  }
  console.log('PASS: 玉具剑损兵衰减、招降、兕虎甲兵自疗与援护、双方和批量一致');
  for(const t of [...heroes,...items]){
   const own=!!t.mainSkill,id=t.id,index=own?0:1;
   if(own&&!t.byQuality[0].skillLevels.length){missing.push(id);continue}
   for(const side of [0,1])for(const lv of [1,10]){
    const sides=fixture(),u=sides[side][0],foes=sides[1-side];
    if(own)equip(u,id,lv);else u.skills[1]=free(id,lv);
    u.skills[2]=free(11102);foes[0].skills[1]=free(11510);foes[1].skills[1]=free(11504);
    if(id===11017)u.skills[2]=free(11565);
    if(id===11008)u.guard=.15;
    if(id===11213)u.skills[2]=free(11509);
    if(id===11566)u.skills[2]=free(11012); // 镇泣戟先降统率，再造成武力伤害
    if(id===11208||id===10108||id===10201)u.skills[2]=free(11503);
    for(const v of sides.flat())for(const s of v.skills)if(s&&['主动','追击'].includes(s.type))s.chance=100;
    const r=play(sides,lv*131+side);tested.add(id);
    if(u.actions[index].count)seen.add(id);
    assert(r.events.length>1);
   }
  }
  assert.deepEqual(missing,[10013,10022]);assert.equal(tested.size,192);
  console.log('Catalog sweep:',tested.size,'entries with data, activation observed',seen.size,'remaining conditional:',[...tested].filter(id=>!seen.has(id)).join(','));
  assert.deepEqual([...tested].filter(id=>!seen.has(id)),[]);
  for(const side of [0,1]){
   const sides=fixture(),u=sides[side][0],foes=sides[1-side];
   foes[2].stats[0]=390;u.skills[1]={...free(11501),chance:100};play(sides);
   assert(foes[2].suffered.disarm>0);assert.equal(foes[0].suffered.disarm+foes[1].suffered.disarm,0);
   const both=fixture(),a=both[side][0];a.skills[1]={...free(11110),chance:100};
   const result=play(both);assert.equal(result.events[1].lines.filter(l=>l.includes('宝物2·双刃狂剑 →')).length,6);
   const sail=fixture(),b=sail[side][0];b.skills[1]=free(11208);b.skills[2]={...free(11503),chance:100};
   const prep=play(sail);assert.equal(b.actions[2].count,4);assert(prep.events[1].lines.some(x=>x.includes('檀木弓 开始准备')));
   assert(prep.events[2].lines.some(x=>x.includes('锦帆铃溅射')));
   const rescue=fixture(),c=rescue[side][0];equip(c,10101);play(rescue);assert(c.actions[0].heals>0);
   const none=fixture(),d=none[side][0];d.id=10101;play(none);assert.equal(d.actions[0].heals,0);
  }
  for(const table of [load('treasure-orange'),load('treasure-purple')])for(const key of Object.keys(table)){
   const sides=fixture(),u=sides[0][0];u.skills[2]=free(+key,10,table);u.skills[2].chance=100;play(sides);
  }
  // Keep sample compositions repeatable, including mixed sources of damage, control and recovery.
  const available=heroes.filter(h=>h.byQuality[0].skillLevels.length);
  for(let i=0;i<160;i++){
   const sides=fixture();
   for(const [j,v] of sides.flat().entries()){
    equip(v,available[(i*7+j*13)%available.length].id);v.hp=v.max=5000+(i%5)*1000;
    for(const slot of [1,2])v.skills[slot]=free(items[(i*5+j*17+slot*31)%items.length].id);
   }
   play(sides,503+i*997);
  }
 }finally{ctx.byHero=original}
};
