'use strict';
// node check_drill_report.cjs — 用已脱敏的战报逐击回放；不连接数据库，也不修改存档。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ctx=require('./check_drill_batch.cjs');
const {battle,regularSides}=ctx.test;
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const parts=[1,2,3,4,5].map(i=>read(`战报数据/正常战斗01/00${i}.json`));
const hp=Object.fromEntries(['攻方','守方'].flatMap(k=>parts[0].开场[k].武将.map(v=>[v.名,v.开场兵力])));
const [home,away]=regularSides();
const lu='吕布',diao='貂蝉',gao='高顺',liu='刘备',guan='关羽',zhuge='诸葛亮';
// 对照只取战报面板和状态，不优化随机数。未显示过量的致死攻击不用于误差统计。
const panel={
 [lu]:[386.8,111.8,243.5,230], [gao]:[317.4,202.1,263.1,214], [diao]:[179.6,323.5,177.3,271.3],
 [zhuge]:[171.8,359.1,411,194.1], [liu]:[262,319.2,278.2,196.1], [guan]:[366.3,186.8,269.7,215.8]
};
function unit(name,j=0){
 const side=Number([liu,guan,zhuge].includes(name));
 const u=structuredClone((side?away:home)[j]);
 const opening={...u.opening,morale:side?96:100,totems:side?{群:1}:{蜀:10}};
 return Object.assign(u,{id:8000+j,opening,name,side,j,x:0,y:side?2:1,arm:side?1:2,troop:side?1000:2001,
  camp:side?'蜀':'群',stats:[...panel[name]],skills:[null,null,null],tactics:[],traits:[],hp:hp[name],max:hp[name],out:0,guard:0});
}
const start=structuredClone(hp);
const checks=[],skillChecks=[];
const recorded=new Map(parts.flatMap(p=>p.兵力变动.行).map(row=>[row[0],row]));
function single(i,round,a,t,crit,observed){
 const u=unit(a),v=unit(t);u.stats[3]=500;v.stats[3]=1;v.disarm=8;
 // 同一攻击条件下复算：显式输入当次已知增伤/暴击与免伤，不让另一次随机判定污染估计。
 if(a===lu){
  u.stats[0]=[0,386.8,422.3,365.5][round];u.out=[0,.155,.455,.12][round];
  // 这两击处在决斗中；以等效出伤倍率输入挑衅的-10个百分点，不改真实图腾。
  if(round===2&&t===liu)u.opening.totems.蜀=(.12-.1)/.012;
 }else if(a===gao){u.stats[0]=round===1?317.4:347.3;u.out=round===1?.105:.405}
 else if(a===guan)u.out=round===2?-.015:.31;
 else if(a===liu)u.out=round===1?.065:-.015;
 else if(a===zhuge)u.out=.02;
 if(crit)u.out+=a===guan?.545:.5;
 if(t===lu){v.stats[2]=round===3?229.7:243.5;v.guard=round===3?.062:round===2&&a===liu&&i>=86?.462:0}
 if(t===zhuge)v.guard=i<=10?.06:round<3?-.034:0;
 if(t===gao)v.guard=.02;
 if(t===diao)v.guard=round===2?.04:i<144?-.20:.262;
 const r=battle(u.side?[[v],[u]]:[[u],[v]],23,'',true);
 const line=r.events[1].lines.find(x=>x.includes(' · 普攻 → '));
 const predicted=Number(line.match(/−(\d+)/)[1]);
 checks.push({i,a,t,observed,predicted,error:Math.abs(predicted-observed)});
}
for(const part of parts){
 assert(!part.待补片段?.length);
 for(const [key,rd,,,a,,kind,t,before,delta,remaining,crit] of part.兵力变动.行){
  assert.equal(hp[t],before,key);assert.equal(hp[t]+delta,remaining,key);
  if(kind==='普通攻击'&&remaining>0)single(Number(key.slice(1)),rd,a,t,crit,-delta);
  hp[t]=remaining;
 }
 assert.deepEqual(hp,part.续接.按已录事件推算余兵);
}
const mae=checks.reduce((s,c)=>s+c.error,0)/checks.length;
const mape=100*checks.reduce((s,c)=>s+c.error/c.observed,0)/checks.length;
console.log('非致死普攻（样本内，同条件回算）',checks.length,'MAE',mae.toFixed(2),'MAPE',mape.toFixed(2)+'%');
if(process.argv.includes('--details'))console.table(checks);
assert.equal(checks.length,49);assert(mae<9&&mape<4);
Object.assign(hp,start);
const cards=read('apk-1.0.7.0/heroes.json').heroes;
const items=read('apk-1.0.7.0/treasures.json');
const hero=name=>cards.find(h=>h.name===name);
const free=name=>{const i=items.find(t=>t.name===name);return {...i,desc:i.effect}};
function heroUnit(name,j){
 const h=hero(name),lv=h.byQuality[0].skillLevels.at(-1);
 const u=unit(name,j);ctx.byHero.set(h.id,h);
 u.id=h.id;u.skills[0]={...h.mainSkill,desc:lv.description,params:lv.parameters,chance:lv.chancePct,level:10};return u;
}
// 已知的攻击前兵力与状态，直接走模拟器验算非致死技能；这不是把一场的伤害灌回模拟器。
for(const [key,actorHp,rate,stat,bonus,defense,mental] of [
 ['B002',9224,127.2,386.8,.155,0,false],['B003',9224,33,386.8,.155,0,false],
 ['B007',8191,120,359.1,.02,.02,true],['B028',7658,120,359.1,.02,0,true],
 ['B032',7252,120,359.1,.02,.02,true],['B048',6962,120,359.1,.02,0,true],
 ['B063',5542,120,359.1,.02,0,true],['B095',3651,120,359.1,.02,.462,true],
 ['B040',7639,120,359.1,.02,.02,true],['B077',4524,120,359.1,.02,.02,true],
 ['B089',4360,120,359.1,.02,.462,true],['B103',2335,120,359.1,.02,.462,true],
 ['B111',379,120,359.1,.02,.462,true]
]){
 const [,,,,a,s,kind,t,,delta,remaining]=recorded.get(key);
 assert.equal(kind,mental?'智力攻击':'武力攻击',key);assert(remaining>0);
 const u=unit(a),v=unit(t);u.stats[mental?1:0]=stat;u.hp=actorHp;u.out=bonus;v.guard=defense;
 u.disarm=v.disarm=8;u.skills[1]={name:s,type:'主动',chance:100,desc:`1次${kind}（伤害率${rate}%）`};
 const first=battle(u.side?[[v],[u]]:[[u],[v]],17).events[1];
 const predicted=+first.lines.find(x=>x.includes(s+' → ')).match(/−(\d+)/)[1];
 skillChecks.push({key,s,predicted,observed:-delta,error:Math.abs(predicted+delta)});
}
console.table(skillChecks);
assert(skillChecks.every(c=>c.error/c.observed<.12));
// 截图中的技能链：由触发概率控制分支，不能在正式逻辑中固定人物或战斗种子。
{
 const l=heroUnit(lu,0),z=heroUnit(zhuge,0);l.skills[0].params=['100%','44%','20%','200%'];
 l.hp=l.max=z.hp=z.max=50000;z.disarm=8;z.skills[1]={...free('睚眦枪'),chance:100};z.skills[2]=free('天子冕');
 z.observed={capacity:50000,crown:.216};
 const r=battle([[l],[z]],25);
 assert.match(r.events[1].lines.join('|'),/下次技能伤害降低21\.6%.*本次技能伤害降低21\.6%/);
 assert(l.robe.checks>0);assert.equal(l.robe.checks,l.actions[3].count);
 assert.equal(z.bellStats.checks,l.actions[0].count);
 assert.equal(l.robe.bonus,2);assert(r.events.some(e=>e.lines.some(s=>s.includes('已满层'))));
 const second=r.events[2].lines.join('|').split('行动 2')[0];
 assert.match(second,/普攻 → .*红锦百花袍 → .*卧龙铛.*天子冕.*反刃.*反刃/);
 for(const u of r.all)assert.equal(u.damage,u.actions.reduce((n,a)=>n+a.damage,0));
}
{
 const y=heroUnit(guan,0),d=heroUnit(diao,0);d.hp=d.max=y.hp=y.max=50000;
 y.skills[0].chance=100;y.skills[1]=free('鹦鹉战袍');d.skills=[null,{...free('燧象带钩'),chance:100},null];
 const r=battle([[d],[y]],87);const [open,first,second]=r.events;
 assert.equal(open.title,'战前');assert.match(first.lines.join('|'),/鹦鹉战袍.*获得 2 层抵御.*开始准备/);
 assert.equal(second.lines.filter(s=>s.includes('抵御了')&&s.includes('燧象带钩')).length,2);
 assert.match(second.lines.join('|'),/武圣.*武力免伤减少.*智力免伤减少.*忠义帻 →/);
}
{
 const y=heroUnit(guan,0),d=heroUnit(diao,0);y.hp=y.max=d.hp=d.max=50000;
 y.skills=[null,{...free('青龙偃月刀'),chance:100},null];d.skills=[];
 const r=battle([[d],[y]],87);
 assert(!r.events[2].lines.some(s=>s.includes('【溃逃】持续伤害')));
 assert.match(r.events[3].lines.join('|'),/【普攻阶段】.*【溃逃】持续伤害.*貂蝉 · 普攻 →/);
}
console.log('PASS: 战报兵力、普攻回算、追加与反击、准备与抵御、武圣、溃逃时序');
