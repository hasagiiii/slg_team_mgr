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
