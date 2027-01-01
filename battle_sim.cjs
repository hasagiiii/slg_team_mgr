'use strict';
// Offline, one JSON request per process. Only the checked-in engine source is compiled.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const json = file => JSON.parse(read(`apk-1.0.7.0/${file}.json`));
const MAX_BYTES = 65536;
const camps = ['魏','蜀','吴','群'];
const baseTech = {65092:['雄杰','武力'],65093:['卓策','智力'],65102:['韬锋','统率'],65103:['兵机','先攻']};

function catalog() {
  const armyRules = {...json('army-rules'), ...json('formation-boards'), teamBonus:json('team-bonus/rules')};
  for (const [id, icon] of Object.entries(json('formation-icons/icons'))) armyRules.shapes[id].defaultEyes = icon.order;
  armyRules.statTech = Object.fromEntries(Object.entries(baseTech).map(([id,[name,stat]]) => [id,{name,stat,perLevel:2,maxLv:10}]));
  armyRules.treasureRules = {...json('treasure-recommendations'),orangeLevels:json('treasure-orange'),
    purpleLevels:json('treasure-purple'),starBonuses:json('treasure-star-bonuses'),skillSteps:json('treasure-skill-steps')};
  const heroGear = json('hero-gear/data');
  // Match the additional local mount models and second-slot options in hero_kit.py.
  for (const [id,name] of [[931001,'凉州马'],[931009,'辽东马'],[931013,'淮北马']]) {
    const model = Object.values(heroGear.items).find(x => x.name===name && x.quality===3 && x.kind==='mount');
    heroGear.items[id] = {...model,quality:2};
  }
  heroGear.skills[9310521] = {name:'绝情',desc:'效果待核实。'};
  const map = rows => new Map(rows.map(x => [x.id,x]));
  const heroes = json('heroes').heroes.map(h => ({...h, arms:Object.values(h.rawCard.soldiers_type),
    exclusive:h.exclusiveTactics.map(t=>t.id), common:h.commonTactics.map(t=>t.id)}));
  return {armyRules,heroGear,heroes,byHero:map(heroes),byTactic:map(json('tactics').filter(t=>t.name)),
    byItem:map(json('treasures')),treasureLevels:json('treasure-levels')};
}

// Extract exactly the same lineup, bonus, skill and combat functions used by the web drill.
// Fail closed when a source boundary changes. Browser UI and network code are never initialized.
function engine(data) {
  const pool = read('pool.js'), drill = read('drill.js');
  function part(text, start, end) {
    const a = text.indexOf(start), b = text.indexOf(end,a+start.length);
    if (a<0 || b<0) throw Error('找不到演练接口 '+start);
    return text.slice(a,b);
  }
  const source = [
    "'use strict'; const state={}, skillUnlock=[15,25,35], armName=['','枪兵','骑兵','盾兵','弓兵'];",
    part(pool,'function gearPair(', 'function wornBy('),
    part(pool,'function personalTreasureLevel(', 'function qualityField('),
    part(pool,'function kitAmount(', 'function refreshKit('),
    part(pool,'function training(', 'function teamOf('),
    part(pool,'function positions(', 'function positionState('),
    part(pool,'function statBonuses(', 'function statTechPanel('),
    part(pool,'const totemCamps=', 'function totemFields('),
    part(pool,'function budget(', 'const collectionTabs='),
    part(pool,'function matchBonds(', 'function teamBonuses('),
    part(pool,'function stoneCells(', 'function placement('),
    part(drill,' function emptyConfig(', ' function copyMember('),
    part(drill,' function moraleRule(', ' function moraleField('),
    part(drill,' function openingBonuses(', ' function guardUnits('),
    part(drill,' const skill=(h,q,level)', ' function foeUnits('),
    part(drill,' const observationRules=', ' function observationKey('),
    part(drill,' function troopAdvantage(', ' window.realRuleDefs='),
    part(drill,' function normalizedRules(', ' try{activeRules='),
    part(drill,' const attributeBonus=', ' const regularSides='),
    part(drill,' function batchSeeds(', ' function batchLineups('),
    part(drill,' function batchFight(', ' async function runBatch('),
    part(drill,' function realSquad(', ' // Use the same isolated configuration'),
    'globalThis.api={realSquad,units,battle,stoneCells,budget,batchSeeds,batchFight};'
  ].join('\n');
  const ctx = vm.createContext({...data,structuredClone}, {codeGeneration:{strings:false,wasm:false}});
  new vm.Script(source, {filename:'drill-core.js'}).runInContext(ctx,{timeout:1500});
  return ctx;
}

class Invalid extends Error {}
function check(condition,message,details) {
  if (!condition) throw Object.assign(new Invalid(message),{details});
}
function object(x,keys,label) {
  check(x && typeof x==='object' && !Array.isArray(x),label+'应为对象');
  for (const k of Object.keys(x)) check(keys.includes(k),label+'含未知字段 '+k.slice(0,48));
  return x;
}
function int(x,min,max,label,details) {
  check(Number.isInteger(x)&&x>=min&&x<=max,`${label}须为 ${min}~${max} 的整数`,details);
  return x;
}
function array(x,min,max,label) {
  check(Array.isArray(x)&&x.length>=min&&x.length<=max,`${label}须为 ${min}~${max} 项的数组`);
  return x;
}
function idFor(map,x,label) {
  if(typeof x==='string')check(x.length<=48,label+'名称过长');
  if (typeof x==='string' && /^\d{1,8}$/.test(x)) x=Number(x);
  if (typeof x==='string') {
    const found=[...map.values()].filter(row=>row.name===x.trim());
    check(found.length===1,label+'无法唯一匹配，请使用图鉴 ID');
    return found[0].id;
  }
  check(Number.isInteger(x)&&map.has(x),label+'不存在，请核对名称或 ID');
  return x;
}
function levels(x,defs,label) {
  const keys=Object.keys(defs);
  if (x===undefined || Number.isInteger(x)) return Object.fromEntries(keys.map(k=>[k,int(x===undefined?10:x,0,10,label)]));
  object(x,Object.values(defs).flat().concat(keys),label);
  return Object.fromEntries(keys.map(k=>{
    const supplied=[k,...defs[k]].filter(a=>Object.hasOwn(x,a));
    check(supplied.length<=1,label+'重复设置 '+k);
    return [k,supplied.length?int(x[supplied[0]],0,10,label+k):10];
  }));
}
function validateKit(kit,gear) {
  object(kit,['weapon','mount'],'战具坐骑');
  for(const [kind,piece] of Object.entries(kit)) {
    if (piece===null) continue;
    object(piece,['id','stats','skills'],'装备');
    const model=gear.items[int(piece.id,1,9999999,'装备ID')];
    check(model?.kind===kind,'装备类型与槽位不符');
    const attrs=object(piece.stats,['武力','智力','统率','先攻','攻城'],'装备属性');
    check(Object.keys(attrs).length<=2,'装备最多两项属性');
    for(const n of Object.values(attrs)) int(n,1,999999,'装备属性百分之一单位');
    array(piece.skills,2,2,'装备词条').forEach((id,i)=>{
      if(id===null)return;
      const extra=kind==='mount'&&i===1&&[310513,9310521].includes(id);
      check(Number.isInteger(id)&&(model.pools[i].includes(id)||extra),'该装备不支持指定词条');
    });
    check(kind!=='weapon'||model.quality!==3||!piece.skills.every(Boolean),'紫色战具只能有一个词条');
  }
  return kit;
}
function hero(input,level,peak,ctx,usedItems,label) {
  const x=typeof input==='string'||typeof input==='number'?{id:input}:object(input,
    ['id','name','tier','stars','points','innateLevel','troops','items','itemLevels','itemStars','itemQuality','tactics','heroKit','level'],'武将');
  const id=idFor(ctx.byHero,x.id===undefined?x.name:x.id,'武将'), h=ctx.byHero.get(id);
  check(x.name===undefined||x.name===h.name,'武将姓名与 ID 不符');
  check(x.level===undefined||x.level===level,'武将等级须与队伍一致');
  const {tier=h.byQuality[0].quality, stars=0, points=[0,0,0,0], innateLevel=10, troops=5000,
    items=[], tactics=[],heroKit={}}=x;
  check(h.byQuality.some(q=>q.quality===tier),h.name+'品质无效');
  int(stars,0,tier+1,'武将星级');int(innateLevel,1,10,'自带宝物等级');int(troops,1,50000,'开场兵力');
  const limit=ctx.api.budget(h,{stars,tier},peak);
  const attrs=['武力','智力','统率','先攻'];
  const who=`${label}【${h.name}】`;
  // Only numeric inputs and catalog IDs may accompany a validation error across questions.
  const budget={side:label,hero:id,field:'points',maxTotal:limit,
    value:Array.isArray(points)&&points.length===4?points.map(n=>Number.isFinite(n)?n:null):null};
  check(Array.isArray(points)&&points.length===4,`${who} 加点 ${JSON.stringify(points).slice(0,80)}，请按武力、智力、统率、先攻填写四项整数，总上限 ${limit} 点。`,budget);
  const allocation=points.map((v,i)=>attrs[i]+JSON.stringify(v).slice(0,22)).join('、');
  const invalid=points.findIndex(v=>!Number.isInteger(v)||v<0);
  check(invalid<0,`${who} 加点 ${allocation}。${attrs[invalid]}须为 0~${limit} 的整数，总上限 ${limit} 点。`,budget);
  const total=points.reduce((a,b)=>a+b,0);
  check(total<=limit,`${who} 加点 ${allocation}，合计 ${total} 点，可用 ${limit} 点，超出 ${total-limit} 点。`,budget);
  const slots=array(items,0,2,'宝物').map(v=>v===null?null:idFor(ctx.byItem,v,'宝物'));
  // Model calls may key the per-item settings by either catalog name or ID.
  const equipped=slots.filter(Boolean);
  function itemConfig(values={}) {
    const out={};
    object(values,equipped.flatMap(i=>[String(i),ctx.byItem.get(i).name]),'宝物配置');
    for(const [key,value] of Object.entries(values)) {
      const i=idFor(ctx.byItem,key,'宝物');
      check(!Object.hasOwn(out,i),'同一宝物的配置不能同时使用名称和编号');
      out[i]=value;
    }
    return out;
  }
  const itemLevels=itemConfig(x.itemLevels),itemStars=itemConfig(x.itemStars),itemQuality=itemConfig(x.itemQuality);
  const rules=ctx.armyRules.treasureRules;
  for(const i of slots.filter(Boolean)) {
    check(!usedItems.has(i),'同队宝物不能重复');usedItems.add(i);
    if(Object.hasOwn(itemLevels,i))int(itemLevels[i],1,ctx.treasureLevels[i].length,'宝物等级');
    const base=Number(rules.items[i].quality),q=itemQuality[i]===undefined?base:itemQuality[i];
    check(q===base||q===4&&rules.orangeLevels[i]||q===3&&rules.purpleLevels[i],'宝物品质无效');
    if(Object.hasOwn(itemStars,i))int(itemStars[i],0,q+1,
      `${who}【${ctx.byItem.get(i).name}】itemStars[${i}]=${JSON.stringify(itemStars[i]).slice(0,22)}，宝物星级`,
      {side:label,hero:id,item:i,field:'itemStars',value:Number.isFinite(itemStars[i])?itemStars[i]:null,min:0,max:q+1});
  }
  const codes=array(tactics,0,3,'战法').map(v=>v===null?null:idFor(ctx.byTactic,v,'战法'));
  const chosen=codes.filter(Boolean);
  check(new Set(chosen).size===chosen.length&&chosen.every(t=>h.exclusive.includes(t)||h.common.includes(t)),h.name+'的战法重复或不适用');
  return {id,level,tier,stars,points,innateLevel,troops,items:slots,itemLevels,itemStars,itemQuality,tactics:codes,heroKit:validateKit(heroKit,ctx.heroGear)};
}

function side(x,ctx,label) {
  object(x,['heroes','level','peak','morale','troop','formation','tech','buildings','positions','cells','stones'],label);
  const {level=50,peak=level,morale=100,positions=[0,1,2],cells,stones}=x;
  int(level,1,50,'队伍等级');int(peak,level,50,'最高队伍等级');int(morale,0,100,'战意');
  const rules=ctx.armyRules;
  const catalogId=(rows,value,name)=>idFor(new Map(Object.entries(rows).map(([key,obj])=>[+key,{name:obj.name,id:+key}])),value,name);
  const troop=x.troop===undefined?undefined:x.troop===0?0:catalogId(rules.troops,x.troop,'兵种');
  const shape=x.formation===undefined?undefined:catalogId(rules.shapes,x.formation,'阵型');
  const tech=levels(x.tech,{...baseTech,...Object.fromEntries(Object.entries(rules.arms).map(([k,v])=>[k,[v.name,v.name.slice(0,2),v.name[0],v.tech]]))},'科技');
  const buildings=levels(x.buildings,Object.fromEntries(camps.map(c=>['totem'+c,[c,c+'图腾']])),'图腾');
  check(new Set(array(positions,3,3,'阵眼顺序').map(v=>int(v,0,2,'阵眼下标'))).size===3,'阵眼顺序不能重复');
  if (cells!==undefined || stones!==undefined) {
    check(shape!==undefined,'指定棋盘坐标或阵石时请同时指定阵型');
    const board=rules.boards[shape],busy=new Set(board.eyes);
    if(cells!==undefined) {
      check(new Set(array(cells,3,3,'阵台站位')).size===3,'站位不能重复');
      for(const p of cells) {
        int(p,0,board.matrix.length*9-1,'棋盘坐标');
        check(board.matrix[Math.floor(p/9)][p%9]!=='0','站位不在当前阵台内');busy.add(p);
      }
    }
    if(stones!==undefined)for(const [key,anchor] of Object.entries(object(stones,board.stones.map(String),'阵石'))) {
      const offsets=ctx.api.stoneCells(key,int(anchor,0,board.matrix.length*9-1,'阵石锚点'),board);
      check(offsets&&offsets.every(p=>!busy.has(p)),'阵石超出阵台或重叠');offsets.forEach(p=>busy.add(p));
    }
  }
  const used=new Set(),slots=array(x.heroes,1,3,'武将列表').map(v=>v===null?null:hero(v,level,peak,ctx,used,label));
  const heroes=slots.filter(Boolean),ids=heroes.map(h=>h.id);
  check(heroes.length&&new Set(ids).size===ids.length,label+'至少需要一名武将且不能重复');
  const {enemy}=ctx.api.realSquad({heroes,positions,cells,stones,research:{...tech,...buildings},shape,troop,morale});
  enemy.config.peak=peak;
  enemy.members=slots.map(h=>h?.id??null);
  const hp=slots.map(h=>h?.troops);
  return {enemy,hp,level,morale,peak,tech,buildings,shape,troop};
}

// Preserve the resolved opening lineup, including empty slots, before combat mutates units.
function teamSnapshot(team,picks={}) {
  const enemy=structuredClone(team.enemy);
  Object.assign(enemy,picks);
  enemy.members=Array.from({length:3},(_,i)=>enemy.members[i]??null);
  return {enemy,hp:enemy.members.map((_,i)=>team.hp[i]??5000),morale:team.morale};
}

function run(ctx,input,seeds=null) {
  object(input,['left','right','seed'],'演练');
  const {seed=12345}=input;int(seed,0,4294967295,'种子');
  const teams=[side(input.left,ctx,'左方'),side(input.right,ctx,'右方')];
  const {troops,shapes}=ctx.armyRules;
  const {units,battle}=ctx.api;
  const initial=teams.map(t=>{
    const affinity=arm=>t.enemy.members.filter(id=>ctx.byHero.get(id)?.arms.includes(arm)).length;
    const preferred=[1,2,3,4].sort((a,b)=>affinity(b)-affinity(a))[0];
    return {troop:t.troop??preferred*1000,shape:t.shape??15501};
  });
  const lineups=picks=>teams.map((t,i)=>units({...t.enemy,...picks[i]},i,null,-1,t.hp,t.morale));
  const simulate=(picks,n)=>battle(lineups(picks),n,'',false);
  // Simultaneous best responses against the same snapshot keep left and right symmetric.
  // Hold out the requested seed from the trial pair, so selection cannot peek at that outcome.
  const heldOut=new Set(seeds??[seed]);
  const probeSeeds=[0x16b31a69,0x935a00bd].map(n=>{while(heldOut.has(n))n++;return n});
  let picks=initial,trials=0;
  for(const [key,options] of [['troop',troops],['shape',shapes]]) {
    picks=picks.map((pick,i)=>{
      if(teams[i][key]!==undefined)return pick;
      let best,bestScore=-Infinity;
      for(const value of Object.keys(options).map(Number)) {
        const pair=[...picks];pair[i]={...pick,[key]:value};
        let score=0;
        for(const n of probeSeeds) {
          const result=simulate(pair,n);trials++;
          const diff=result.all.reduce((sum,u)=>sum+(u.side===i?1:-1)*u.hp,0);
          const outcome=result.outcome==='我方胜利'?1:result.outcome==='我方战败'?-1:0;
          score+=(i?-1:1)*outcome*1000000+diff;
        }
        if(score>bestScore){bestScore=score;best=pair[i]}
      }
      return best;
    });
  }
  if(seeds){
    const sides=lineups(picks);
    const describe=i=>({heroes:sides[i].map(u=>u.name),troop:troops[picks[i].troop]?.name??'未指定',formation:shapes[picks[i].shape].name,
      level:teams[i].level,autoTroop:teams[i].troop===undefined,autoFormation:teams[i].shape===undefined});
    return {left:describe(0),right:describe(1),...summarize(ctx,sides,seeds)};
  }
  const {outcome,all,events,uncertain}=simulate(picks,seed);
  const roundData=events.slice(1).map((e,i)=>({round:i+1,left:e.left[0],right:e.left[1]}));
  const results=teams.map(({tech,buildings,level,peak,morale,troop,shape},i)=>{
    const {troop:troopId,shape:formationId}=picks[i];
    const heroes=all.filter(u=>u.side===i).map(u=>({id:u.id,name:u.name,slot:u.j,position:u.positionLabel,
      start:u.max,remaining:u.hp,loss:u.max-u.hp,damage:u.damage,heal:u.heals,stats:u.statSteps.final,
      skills:u.skills.filter(Boolean).map(s=>s.name),tactics:u.tactics.map(id=>ctx.byTactic.get(id).name),
      traits:u.traits.filter(t=>!t.locked).map(t=>t.name)}));
    const start=heroes.reduce((s,h)=>s+h.start,0),remaining=heroes.reduce((s,h)=>s+h.remaining,0);
    return {snapshot:teamSnapshot(teams[i],picks[i]),troopId,troop:troops[troopId]?.name??'未指定',formationId,formation:shapes[formationId].name,
      autoTroop:troop===undefined,autoFormation:shape===undefined,tech,buildings,level,peak,morale,start,remaining,loss:start-remaining,heroes};
  });
  return {ok:true,seed,winner:outcome==='我方胜利'?'left':outcome==='我方战败'?'right':'draw',outcome,rounds:roundData.length,
    left:results[0],right:results[1],roundData,uncertain,trials,
    selection:trials?`指定项固定。自动项从兵系匹配人数最多的基础兵种和一字阵起步，${teams.some(t=>t.troop===undefined)?'比较 '+Object.keys(troops).length+' 个兵种，':''}${teams.some(t=>t.shape===undefined)?'比较 '+Object.keys(shapes).length+' 种阵型，':''}每项用种子 ${probeSeeds.join('、')} 对当前对手试算，优先净胜场，其次累计余兵差，再按较小 ID 决胜。结果为局部择优。`:'双方兵种和阵型均已指定。'};
}

function summarize(ctx,sides,seeds){
  let wins=0,draws=0,losses=0,ourLoss=0,theirLoss=0;
  for(const n of seeds){
    const {outcome,loss}=ctx.api.batchFight(sides,n,'');
    ourLoss+=loss[0];theirLoss+=loss[1];
    if(outcome==='我方胜利')wins++;else if(outcome==='我方战败')losses++;else draws++;
  }
  const count=seeds.length;
  return {wins,draws,losses,winRate:Math.round(10000*wins/count)/100,
    avgLoss:Math.round(ourLoss*100/count)/100,avgOpponentLoss:Math.round(theirLoss*100/count)/100};
}

function batchRun(ctx,input){
  object(input,['left','right','seed','count','plans'],'批量演练');
  const {seed=12345,count=100,plans=[{}]}=input;
  int(seed,0,4294967295,'种子');int(count,1,100,'每组场数');array(plans,1,12,'方案');
  // xorshift 的零状态不会前进。保留第一场的种子 0，后续从非零状态生成。
  const seeds=ctx.api.batchSeeds(seed||1).slice(0,count);seeds[0]=seed;
  const groups=plans.map((plan,i)=>{
    object(plan,['name','left','right'],`方案 ${i+1}`);
    const {name=`方案 ${i+1}`,left=input.left,right=input.right}=plan;
    check(typeof name==='string'&&name.trim()&&name.length<=48,`方案 ${i+1} 名称须为 1~48 个字符`);
    try{return {name,...run(ctx,{left,right,seed},seeds)}}
    catch(e){
      if(!(e instanceof Invalid))throw e;
      e.message=`第 ${i+1} 组（${name}）· ${e.message}`;
      if(e.details)e.details.group=i+1;
      throw e;
    }
  });
  return {ok:true,mode:'batch',seed,count,groups};
}

function compare(ctx,input) {
  object(input,['base','original','variants','count'],'本队对照');
  const count=int(input.count,1,100,'每组场数'), seed=12345;
  const base=side(input.base,ctx,'原队');
  check(base.shape!==undefined&&base.troop!==undefined,'原队需要固定阵型和兵种');
  const original=idFor(ctx.byItem,input.original,'原宝物');
  const owner=base.enemy.members.find(id=>id&&base.enemy.config.equipment[id].includes(original));
  check(owner,'原宝物未装备在本队');
  const slot=base.enemy.config.equipment[owner].indexOf(original);
  check(base.peak>=(slot?20:5),'原宝物所在槽位尚未解锁');
  const {units,batchSeeds}=ctx.api;
  const seeds=batchSeeds(seed).slice(0,count);
  const control=units(base.enemy,1,null,-1,base.hp,base.morale);
  const groups=array(input.variants,1,12,'候选宝物').map(v=>{
    object(v,['id','level','stars','quality','owned','custom'],'候选宝物');
    const id=idFor(ctx.byItem,v.id,'候选宝物'), item=ctx.byItem.get(id);
    check(!base.enemy.config.items[id],'候选宝物已装备在本队');
    const variant=structuredClone(input.base);
    const h=variant.heroes[base.enemy.members.indexOf(owner)];
    h.items[slot]=id;
    for(const [field,value] of [['itemLevels',v.level],['itemStars',v.stars],['itemQuality',v.quality]]){
      h[field]??={};delete h[field][original];
      if(value!=null)h[field][id]=value;
    }
    const changed=side(variant,ctx,'换装队');
    const sides=[units(changed.enemy,0,null,-1,changed.hp,changed.morale),control];
    return {snapshot:teamSnapshot(changed),name:item.name,level:v.level,stars:v.stars,grade:({3:'紫',4:'橙'})[v.quality]||item.grade,
      owned:v.owned,custom:!!v.custom,...summarize(ctx,sides,seeds)};
  });
  const config=base.enemy.config;
  return {ok:true,mode:'treasureComparison',snapshot:teamSnapshot(base),seed,count,hero:ctx.byHero.get(owner).name,slot:slot+1,
    original:ctx.byItem.get(original).name,originalLevel:config.items[original],originalStars:config.treasureStars['i'+original]||0,
    troop:ctx.armyRules.troops[base.troop]?.name||'未选兵种',formation:ctx.armyRules.shapes[base.shape].name,
    heroes:control.map(u=>u.name),groups};
}

function simulate(input) {
  const ctx=engine(catalog());
  const batch=input?.count!==undefined||input?.plans!==undefined||!!input?.variants;
  ctx.execute=()=>input?.variants?compare(ctx,input):batch?batchRun(ctx,input):run(ctx,input);
  return vm.runInContext('execute()',ctx,{timeout:batch?45000:6500});
}
function request(buffer) {
  if(buffer.length>MAX_BYTES)return {ok:false,error:'请求超过 64 KiB'};
  let input;
  try {input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer))}
  catch{return {ok:false,error:'请求须为 UTF-8 JSON'}}
  try{return simulate(input)}catch(e){
    if(e instanceof Invalid)return {ok:false,validation:true,error:e.message,details:e.details};
    console.error(e.message);
    return {ok:false,error:e.code==='ERR_SCRIPT_EXECUTION_TIMEOUT'?'演练超时，请指定兵种或阵型':'对战演练失败，请检查引擎版本'};
  }
}
module.exports={simulate,request,catalog};
if(require.main===module) {
  const send=(payload,code)=>{process.exitCode=code;process.stdout.write(JSON.stringify(payload)+'\n')};
  const timer=setTimeout(()=>{send({ok:false,error:'等待输入超时'},1);process.stdin.destroy()},3000);
  const chunks=[];let size=0;
  process.stdin.on('data',chunk=>{
    size+=chunk.length;
    if(size>MAX_BYTES){clearTimeout(timer);process.stdin.destroy();send({ok:false,error:'请求超过 64 KiB'},1)}
    else chunks.push(chunk);
  });
  process.stdin.on('end',()=>{
    clearTimeout(timer);if(size>MAX_BYTES)return;
    const result=request(Buffer.concat(chunks));send(result,result.ok?0:1);
  });
}
