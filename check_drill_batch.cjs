'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const nodes=new Map();
function node(){return {children:[],hidden:false,insertAdjacentHTML:mount,append(){},querySelector(){return node()},querySelectorAll(){return []},setAttribute(){},closest(){return null},scrollIntoView(){},replaceChildren(el){if(this.current)this.current.parentNode=null;this.current=el;if(el)el.parentNode=this;this.html=''},set innerHTML(v){this.replaceChildren();mount(null,v);this.html=v},get innerHTML(){return this.html}}}
const mounted=new Set(['mine','drillTab']);
function mount(where,html){for(const m of html.matchAll(/\bid="([^"$]+)"/g))mounted.add(m[1])}
function $(id){if(!mounted.has(id))return null;if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)}
const heroes=[10101,10102,10103,10217].map((id,i)=>({id,name:'hero'+id,camp:'same',arms:[1],mainSkill:{name:'hit',type:'主动'},byQuality:[{stats:[['武',120+i*2,1],['智',120,1],['统',130,1],['先',100+i,1]],skillLevels:[{description:'1次武力攻击（伤害率150%）',chancePct:45}]}]}));
const team={members:[10101,10102,10103],shape:15503,troop:1000,level:40};
const ctx={$,window:{},document:{head:node(),body:node(),createElement:node},heroes,byHero:new Map(heroes.map(h=>[h.id,h])),treasures:[],playerName:'fixture',poolState:{teams:[team],research:{}},opt:()=>'',esc:String,gearPair:()=>[0,0],peakLevel:()=>40,training:()=>({points:[0,0,0,0]}),trainedQuality:h=>h.byQuality[0],kitAmount:()=>0,statBonuses:()=>({}),armyRules:{troops:{1000:{arm:1}},shapes:{15503:{defaultEyes:[1,2,3],rows:[['front',''],['front',''],['front','']]}}},structuredClone,performance,setTimeout,console};
Object.assign(ctx,{img:()=>'',eyeNames:['左','中','右'],armName:['','枪兵','骑兵','盾兵','弓兵'],optionsFor:()=>''});
ctx.armyRules.arms=JSON.parse(fs.readFileSync('apk-1.0.7.0/army-rules.json','utf8')).arms;
ctx.armyRules.boards=JSON.parse(fs.readFileSync('apk-1.0.7.0/formation-boards.json','utf8')).boards;
ctx.armyRules.statTech=Object.fromEntries(['雄杰','卓策','韬锋','兵机'].map((name,i)=>[[65092,65093,65102,65103][i],{name,stat:['武力','智力','统率','先攻'][i],perLevel:2,maxLv:10}]));
ctx.document.addEventListener=ctx.window.addEventListener=()=>{};
ctx.byTactic=new Map(JSON.parse(fs.readFileSync('apk-1.0.7.0/tactics.json','utf8')).map(t=>[t.id,t]));
const poolCode=fs.readFileSync('pool.js','utf8');new vm.Script(poolCode);
Object.assign(ctx,{setupTacticSearch(){},setupDeckArt(){},setupDeckTreasureTip(){},kitEntries:()=>[],skillUnlock:[15,25,35],
 kitKinds:{weapon:'战具',mount:'坐骑'},kitGrades:['','','蓝','紫','橙'],heroGear:{items:{}},arms:[],byItem:new Map(),
 notice:(msg)=>assert.fail(msg),localStorage:{getItem:()=>null,setItem(){}},spent:b=>b.points.reduce((n,x)=>n+x,0)});
for(const h of heroes){Object.assign(h,{exclusive:[],common:[]});Object.assign(h.byQuality[0],{quality:4,cost:6})}
Object.assign(ctx.armyRules.troops[1000],{talents:[],name:'枪兵'});
for(const [start,stop] of [
 ['function levelField(', 'const batchSlot='],['function training(', 'const spent='],['function positions(', 'document.body.insertAdjacentHTML'],
 ['function changePersonalDeckField(',"$('peakTools').onchange="],['function commitTeams(', 'function budget('],
 ['function recommendFor(', 'function tacticFields('],['function wearPool(', 'function rankedTreasures('],
 ['function draftKitEntries(', 'function drawKitPicker('],
 ['function gearPair(', 'function wornBy('],['function gearSlots(', 'document.body.insertAdjacentHTML'],['function innateLevelField(', 'function changeInnateLevel('],
 ['function tacticFields(', 'function deckTreasureInfo('],['function kitRow(', 'function refreshKit('],['function budget(', 'const collectionTabs='],
 ['function buffLine(', 'function statBonuses('],['function heroStarField(', 'function updatePeak('],['const bonusLabels=', 'document.body.insertAdjacentHTML'],
 ['const meritSteps=', 'function tacitTable(']
]){
 const a=poolCode.indexOf(start),b=poolCode.indexOf(stop,a);assert(a>=0&&b>a,start);vm.runInNewContext(poolCode.slice(a,b),ctx);
}
ctx.peakLevel=(p=ctx.poolState)=>p.peak??Math.max(...p.teams.map(t=>t.level));
ctx.armyRules.teamBonus=JSON.parse(fs.readFileSync('apk-1.0.7.0/team-bonus/rules.json','utf8'));
const totStart=poolCode.indexOf('function statBonuses('),totEnd=poolCode.indexOf('function researchPanel()',totStart);
assert.ok(totStart>=0&&totEnd>totStart);vm.runInNewContext(poolCode.slice(totStart,totEnd),ctx);
let database=[],failWrite=false;
ctx.writeQueue=Promise.resolve();
ctx.fetch=async(url,options)=>{
 assert.equal(url,'/api/foes');const body=JSON.parse(options.body);assert.equal(body.account,'fixture');
 if(failWrite)return {ok:false,json:async()=>({message:'数据库写入失败'})};
 const {action,savedFoes:rows,overwrite}=body;
 if(action==='merge'||action==='migrate'){
  const names=rows.map(r=>r.name);
  if(action==='merge')assert.deepEqual(overwrite,names.filter(n=>database.some(r=>r.name===n)));
  database=[...rows,...database.filter(r=>!names.includes(r.name))];
 }else if(action==='delete')database=database.filter(r=>r.name!==body.name);
 else assert.equal(action,'list');
 return {ok:true,json:async()=>({savedFoes:structuredClone(database)})};
};
const code=fs.readFileSync('drill.js','utf8');
new vm.Script(code);
const end=code.lastIndexOf('})();');assert.ok(end>0);
vm.runInNewContext(code.slice(0,end)+`globalThis.test={state,battle,report,batchSeeds,regularSides,comparisonMatches,relayMatch,runRelay,relayWing,decks,switchMember,restoreEnemy,setBattle(fn){battle=fn},set(c){comparison=c},getRows:()=>captured};const captured=[];const renderBatch=batchSummary;batchSummary=(m,rows)=>{captured.push(structuredClone(rows));return renderBatch(m,rows)};`+code.slice(end),ctx);
const {state,batchSeeds,getRows}=ctx.test;
async function main(){
 await ctx.window.showDrill();
 assert.equal($('drill').hidden,false);assert.equal($('compareBoard').hidden,true);
 assert.ok($('allyPreview').innerHTML.includes('hero10101'));assert.ok($('foePreview').innerHTML.includes('data-duel-slot'));
 for(const id of ['drillReport','compareResult'])assert.equal(typeof $(id).onclick,'function');
 console.log('PASS: initialization, opening drill, both previews and report handlers');
 const setTech=(research,value)=>$('foeBonusFields').onchange({stopPropagation(){},target:{dataset:{research},value:String(value)}});
 {
  const active=()=>ctx.test.regularSides()[1][0],before=active().statSteps;
  assert.equal(($('foeBonusFields').innerHTML.match(/data-research=/g)||[]).length,12);
  setTech('65092',5);setTech('65103',3);setTech('1',7);setTech('totem魏',10);
  const foe=active();assert.equal(foe.statSteps.fixed[0],before.fixed[0]+10);assert.equal(foe.statSteps.fixed[3],before.fixed[3]+6);
  assert.equal(foe.statSteps.rates[1],before.rates[1]+7);assert.equal(foe.opening.totems.魏,10);
  assert.equal(ctx.test.regularSides()[0][0].opening.tech.武力,0);
  const html=ctx.test.report(ctx.test.battle(ctx.test.regularSides(),45),45);
  assert.match(html,/敌方所有武将武力增加<mark>10<\/mark>/);assert.match(html,/【魏图腾】10 级/);
  heroes[2].arms=[];assert.equal(active().opening.research,0);heroes[2].arms=[1];
  $('relayAdd').onclick();assert.equal(ctx.test.relayMatch().teams[1][1][0].opening.tech.武力,0);
  ctx.poolState.research={65093:8,totem吴:4};$('copyFoeTech').onclick();setTech('65093',3);
  assert.equal(ctx.poolState.research[65093],8);assert.equal(ctx.test.relayMatch().teams[1][1][0].opening.tech.智力,6);
  assert.equal(active().opening.tech.武力,10);$('foeTabs').onclick({target:{closest:()=>({dataset:{remove:'1'}})}});
  $('clearFoeTech').onclick();ctx.poolState.research={};assert.equal(active().opening.tech.武力,0);
  console.log('PASS: independent enemy technology, family activation, report, copy, clear and reserves');
 }
 {
  const original=state.enemy,personal=JSON.stringify(ctx.poolState),oldGear=ctx.heroGear;
  ctx.heroGear={items:{11:{kind:'weapon',name:'战具'},22:{kind:'mount',name:'坐骑'}},skills:{1:{name:'词条'}}};
  let seq=0;ctx.crypto={randomUUID:()=>String(++seq)};
  state.enemy=structuredClone(original);ctx.window.showDrill();
  const draft=ctx.test.decks[1],pool=draft.team.config,[a,b]=draft.team.members;
  const equip=(id,kind,piece,key,edit)=>ctx.equipDraftKit(draft,id,kind,piece,key,edit);
  const weapon={id:11,stats:{武:325},skills:[1,null]},mount={id:22,stats:{先:475},skills:[null,null]};
  const base=ctx.test.regularSides()[1][0].statSteps.base;
  equip(a,'weapon',weapon);equip(a,'mount',mount);
  const stats=ctx.test.regularSides()[1][0].statSteps.base;
  assert.equal(stats[0],base[0]+3.25);assert.equal(stats[3],base[3]+4.75);
  const key=pool.kitKeys[a].weapon;
  const entries=ctx.kitEntries;
  ctx.kitEntries=kind=>[['mine',{piece:kind==='weapon'?weapon:mount,owner:null}]];
  assert.equal(ctx.draftKitEntries(draft,'weapon').length,1);assert.equal(ctx.draftKitEntries(draft,'mount').length,1);
  assert.equal(ctx.draftKitEntries({...draft,away:false},'weapon').length,2);
  ctx.kitEntries=entries;
  equip(a,'weapon',{...weapon,stats:{武:600}},null,true);assert.equal(pool.kitKeys[a].weapon,key);
  assert.equal(pool.customKits[key].stats.武,600);assert.equal(weapon.stats.武,325);
  equip(a,'weapon',null);assert.equal(pool.heroKit[a].weapon,null);
  equip(b,'weapon',pool.customKits[key],key);equip(a,'weapon',pool.customKits[key],key);
  assert.equal(pool.heroKit[b].weapon,null);assert.equal(pool.heroKit[a].weapon.skills[0],1);
  equip(b,'weapon',weapon,'personal');equip(b,'weapon',{...weapon,stats:{武:700}},null,true);
  assert.notEqual(pool.kitKeys[b].weapon,'personal');assert.equal(ctx.draftKitEntries(draft,'weapon').length,2);
  const second={away:true,team:ctx.test.restoreEnemy(structuredClone(state.enemy)),commit(){}};
  for(const [kind,piece] of Object.entries({weapon,mount})){
   ctx.equipDraftKit(second,a,kind,{...piece,level:7,stars:2},null,true);
   ctx.equipDraftKit(second,a,kind,null);
   const saved=second.team.config.customKits[pool.kitKeys[a][kind]];
   assert.equal(saved.level,7);assert.equal(saved.stars,2);assert.equal(pool.heroKit[a][kind].level,undefined);
  }
  pool.peak=29;assert.deepEqual(ctx.test.regularSides()[1][0].statSteps.base,base);
  const restored=JSON.parse(JSON.stringify(state.enemy));assert.equal(restored.config.heroKit[a].mount.stats.先,475);
  assert.equal(JSON.stringify(ctx.poolState),personal);ctx.heroGear=oldGear;delete ctx.crypto;state.enemy=original;ctx.window.showDrill();
  console.log('PASS: enemy-only gear creation, edit, unequip, swap, separate copies, persistence and level gate');
 }
 {
  const id=team.members[0],saved=state.enemy,original=ctx.poolState,oldNotice=ctx.notice;
  const build={tier:4,stars:1,points:[0,0,0,0],innateLevel:3};
  ctx.poolState={...original,training:{[id]:structuredClone(build)}};
  const star=n=>({dataset:{heroStar:String(id),rank:String(n)},closest:()=>null});
  const click=(side,n)=>$(side+'Preview').onclick({target:{closest:()=>star(n)}});
  const mine=[];ctx.saveChanges=(kind,changes)=>{assert.equal(kind,'training');mine.push(changes[id]);return true};
  ctx.changeHeroStar(star(4));assert.equal(mine[0].stars,4);assert.equal(mine[0].innateLevel,3);
  ctx.changeHeroStar(star(1));assert.equal(mine[1].stars,0);ctx.changeHeroStar(star(6));assert.equal(mine.length,2);
  for(const tier of [2,3,4])assert.equal((ctx.heroStarField(heroes[0],{tier,stars:0}).match(/data-hero-star=/g)||[]).length,tier+1);
  state.enemy=structuredClone(saved);ctx.window.showDrill();
  ctx.saveChanges=(kind,changes)=>{assert.equal(kind,'training');mine.push(changes[id]);Object.assign(ctx.poolState.training,changes);ctx.window.syncDrillAlly();return true};
  click('ally',4);click('foe',3);
  assert.equal(ctx.poolState.training[id].stars,4);assert.equal(state.enemy.config.training[id].stars,3);
  assert.equal(($('allyPreview').innerHTML.match(/class="heroStar lit"/g)||[]).length,4);
  assert.equal(($('foePreview').innerHTML.match(/class="heroStar lit"/g)||[]).length,3);
  click('foe',3);assert.equal(state.enemy.config.training[id].stars,0);
  const trained=ctx.poolState.training[id];trained.points[0]=60;
  let warning='';ctx.notice=text=>warning=text;click('ally',1);
  assert.match(warning,/超出 10 点/);assert.equal(ctx.poolState.training[id].stars,4);
  assert.equal(ctx.poolState.training[id].innateLevel,3);assert.equal(mine.length,3);
  state.enemy=saved;ctx.poolState=original;ctx.notice=oldNotice;delete ctx.saveChanges;ctx.window.showDrill();
  console.log('PASS: personal star updates in drill, point budget and independent enemy training');
 }
 {
  const id=10101,originalRules=ctx.armyRules.treasureRules;
  ctx.armyRules.treasureRules={heroes:{[id]:{list:[1],tags:[]}},tactics:{12001:[2],14020:[3]}};
  const config=structuredClone(state.enemy.config),draft={away:true,team:{config}};
  const before=JSON.stringify(ctx.poolState);
  const edit=(dataset,value)=>ctx.editDraftField(draft,{dataset,value:String(value)});
  const rec=()=>ctx.recommendFor(id,ctx.wearPool(draft)).list[0];
  assert.equal(rec(),1);edit({tacticHero:id,wearSkill:'1'},14020);assert.equal(rec(),3);
  config.peak=24;assert.equal(rec(),1);edit({tacticHero:id,wearSkill:'0'},12001);assert.equal(rec(),2);
  config.peak=40;assert.equal(rec(),2);edit({tacticHero:id,wearSkill:'0'},0);assert.equal(rec(),3);
  const original=ctx.poolState;
  ctx.poolState={...original,items:{11511:3},treasureStars:{i11511:4},treasureQuality:{11511:4}};
  ctx.treasures=[{id:11511},{id:11512}];
  const personal=JSON.stringify(ctx.poolState),second={away:true,team:structuredClone(draft.team)};
  assert.equal(ctx.wearPool({...draft,away:false}).items[11511],3);
  assert.equal(ctx.wearPool(draft).items[11511],10);assert.equal(ctx.wearPool(draft).treasureStars.i11511,undefined);
  edit({level:'11511'},7);edit({treasureStars:'i11511'},2);assert.equal(config.treasureQuality[11511],undefined);
  ctx.editDraftField(second,{dataset:{treasureStars:'i11511'},value:'1'});
  assert.equal(second.team.config.items[11511],10);assert.equal(second.team.config.treasureStars.i11511,1);
  assert.equal(config.items[11511],7);assert.equal(config.treasureStars.i11511,2);
  edit({treasureQuality:'11511'},3);assert.equal(config.treasureStars.i11511,undefined);
  assert.equal(JSON.stringify(ctx.poolState),personal);ctx.poolState=original;ctx.treasures=[];
  ctx.armyRules.treasureRules=originalRules;assert.equal(JSON.stringify(ctx.poolState),before);
  console.log('PASS: draft recommendation source, unlocks, tactic priority and treasure isolation');
 }
 {
  const originalNotice=ctx.notice,originalSave=ctx.localStorage.setItem;
  ctx.notice=()=>{};$('foeLibrary').close=()=>{$('foeLibrary').open=false};$('foeSearch').value='';
  const overwriteBox=$('foeOverwrite');
  overwriteBox.showModal=()=>{overwriteBox.open=true};
  const answer=value=>{
   assert.equal(overwriteBox.open,true);assert.equal($('foeOverwriteName').textContent,'甲队');
   if(value!==undefined)overwriteBox.returnValue=value;
   overwriteBox.open=false;overwriteBox.onclose();
  };
  let stored;
  ctx.localStorage.setItem=(key,json)=>{assert.equal(key,'dianjiang.drill.1.fixture');stored=JSON.parse(json)};
  const submit=name=>{$('foeName').value=name;return $('foeSaveForm').onsubmit({preventDefault(){}})};
  setTech('65093',6);setTech('1',7);setTech('totem蜀',5);
  $('foeLibrary').showModal=()=>{};$('foeName').select=()=>{};
  await $('saveFoe').onclick();assert.match($('foeSaveHint').textContent,/卓策 6级.*蜀图腾 5级/);
  state.morale.foe=0;state.individual['1:0:1']=3210;$('foeLibrary').open=true;await submit(' 甲队 ');
  assert.equal($('foeLibrary').open,false);
  assert.equal(database[0].name,'甲队');assert.equal(database[0].morale,0);
  assert.deepEqual(database[0].hp,[5000,3210,5000]);
  state.enemy.level=41;const cancelled=submit(' 甲队 ');answer('cancel');await cancelled;
  assert.equal(database[0].enemy.level,40);assert.equal($('foeName').value,' 甲队 ');
  $('relayAdd').onclick();$('drill').onchange({target:{id:'foePreset',value:'saved0',dataset:{},closest:()=>null}});
  assert.equal(stored.savedFoes,undefined);
  const reserve=state.relay.enemies[0];assert.equal(reserve.morale,0);assert.equal(reserve.hp[1],3210);
  assert.equal(reserve.enemy.config.research[65093],6);assert.equal(reserve.enemy.config.research.totem蜀,5);
  setTech('65093',4);setTech('1',3);setTech('totem蜀',1);assert.equal(database[0].enemy.config.research.totem蜀,5);
  reserve.enemy.level=44;assert.equal(database[0].enemy.level,40);assert.equal(state.enemy.level,41);
  const confirmed=submit('甲队');answer('overwrite');await confirmed;
  assert.equal(database[0].enemy.level,44);assert.equal(database.length,1);
  $('clearFoeTech').onclick();$('foeSearch').oninput();
  assert.match($('foeList').innerHTML,/卓策 4级.*蜀图腾 1级/);
  $('drill').onchange({target:{id:'foePreset',value:'saved0',dataset:{},closest:()=>null}});
  const opening=ctx.test.relayMatch().teams[1][1][0].opening;
  assert.equal(opening.tech.智力,8);assert.equal(opening.research,3);assert.equal(opening.totems.蜀,1);
  // Escape closes the dialog without setting a new return value.
  reserve.enemy.level=45;const escaped=submit('甲队');answer();await escaped;
  assert.equal(database[0].enemy.level,44);reserve.enemy.level=44;
  failWrite=true;$('foeLibrary').open=true;await submit('乙队');assert.equal(database.length,1);
  assert.match($('foeSaveHint').textContent,/保存失败：数据库写入失败/);failWrite=false;
  assert.equal($('foeLibrary').open,true);
  let blob;const create=ctx.document.createElement,timeout=ctx.setTimeout;
  ctx.Blob=Blob;ctx.URL={createObjectURL:v=>{blob=v;return 'blob:test'},revokeObjectURL(){}};
  ctx.document.createElement=()=>({click(){},remove(){}});ctx.setTimeout=f=>f();
  $('exportFoes').onclick();const file=JSON.parse(await blob.text());assert.deepEqual(file.savedFoes,database);
  ctx.document.createElement=create;ctx.setTimeout=timeout;
  const remove=()=>$('foeList').onclick({target:{closest:()=>({dataset:{deleteFoe:'0'}})}});
  ctx.confirm=()=>true;await remove();assert.equal(database.length,0);assert.equal(reserve.enemy.level,44);
  const upload=data=>$('foeFile').onchange({target:{files:[new Blob([JSON.stringify(data)])]}});
  await upload({...file,schemaVersion:2});assert.equal(database.length,0);
  ctx.confirm=()=>false;await upload(file);assert.equal(database.length,0);
  ctx.confirm=()=>true;await upload(file);assert.deepEqual(database,file.savedFoes);await remove();
  state.savedFoes=file.savedFoes;failWrite=true;$('drill').hidden=true;await ctx.window.showDrill();
  assert.equal(state.savedFoes.length,1);failWrite=false;$('drill').hidden=true;await ctx.window.showDrill();
  assert.deepEqual(database,file.savedFoes);assert.equal(stored.savedFoes,undefined);await remove();
  ctx.localStorage.setItem=originalSave;$('foeLibrary').open=false;
  $('foeTabs').onclick({target:{closest:()=>({dataset:{remove:'1'}})}});
  state.enemy.level=40;state.enemy.config.research={};state.morale={};state.individual={};ctx.notice=originalNotice;delete ctx.confirm;ctx.window.showDrill();
  console.log('PASS: account enemy snapshots, relay reuse, overwrite, server failure, JSON transfer, migration and deletion');
 }
 {
  const {decks,regularSides,restoreEnemy}=ctx.test;
  const original=ctx.poolState,enemy=state.enemy;
  const id=team.members[0],piece={stats:{武:350},skills:[]};
  ctx.poolState={...original,teams:[{...team,positions:[1,2,0],stones:{7:2}}],research:{1:6},
   training:{[id]:{tier:4,stars:2,points:[12,0,0,0],innateLevel:1}},heroKit:{[id]:{weapon:piece}},
   tacticSlots:{[id]:[12001,null,14020]},tacit:{0:{[id]:85}}};
  const before=JSON.stringify(ctx.poolState);
  const selectCopy=()=>$('drill').onchange({target:{id:'foePreset',value:'copy0',dataset:{},closest:()=>null}});
  selectCopy();
  const [a,b]=regularSides();
  for(const key of ['stats','slot','tactics','skills','statSteps'])assert.deepEqual(structuredClone(b[0][key]),structuredClone(a[0][key]),key);
  assert.equal(b[0].statSteps.base[0],174.5);assert.equal(b[0].opening.research,6);
  assert.deepEqual(Array.from(b[0].tactics),[12001,14020]);
  const draft=decks[1],c=draft.team.config;
  assert.equal(c.familiarity[id],85);c.training[id].points[0]=0;c.heroKit[id].weapon.stats.武=0;c.tacticSlots[id][0]=null;
  draft.team.positions.reverse();draft.team.stones[7]=1;c.research[1]=0;draft.commit();
  assert.equal(regularSides()[1][0].statSteps.base[0],159);
  assert.deepEqual(Array.from(regularSides()[1][0].tactics),[14020]);
  assert.equal(JSON.stringify(ctx.poolState),before);
  assert.equal(decks[0].team,ctx.poolState.teams[0]);
  ctx.poolState.teams[0].members=[id,null,team.members[2]];ctx.window.syncDrillAlly();
  assert.equal(regularSides()[0].length,2);assert.equal(regularSides()[1].length,3);
  assert.doesNotMatch($('allyPreview').innerHTML,/hero10102|恢复原队/);
  ctx.poolState.teams[0].members=[null,id];selectCopy();assert.equal(regularSides()[1][0].j,1);
  const old=restoreEnemy({...team,builds:team.members.map(()=>({tier:0,points:[3,2,1,0],items:[11511,0],levels:[6,10]}))});
  assert.equal(old.config.items[11511],6);assert.equal(old.config.training[id].points[0],3);
  assert.equal(old.config.equipment[id][1],null);
  ctx.poolState=original;state.enemy=enemy;ctx.window.showDrill();
  console.log('PASS: live team edits, isolated enemy snapshot, equipment, tactics and sparse slots');
 }
 {
  const original=ctx.poolState,extra=heroes[3].id;
  ctx.poolState={...original,heroes:Object.fromEntries(heroes.map(h=>[h.id,40])),teams:[structuredClone(team),{...team,members:[]},{...team,members:[extra]}]};
  ctx.teamOf=id=>ctx.poolState.teams.findIndex(t=>t.members.includes(id));ctx.selected=new Set();
  ctx.saveChanges=(kind,changes)=>{assert.equal(kind,'teams');Object.assign(ctx.poolState.teams,changes);ctx.window.syncDrillAlly();return true};
  state.drafts={2:{...team,level:5}};
  $('relayAddAlly').onclick();assert.equal(ctx.test.decks[0].teamIndex,2);
  const editLevel=n=>$('allyPreview').onchange({target:{id:'allyLevel',dataset:{},matches:()=>false,value:String(n),validity:{valid:true}},stopPropagation(){}});
  editLevel(42);assert.equal(ctx.poolState.teams[2].level,42);assert.equal(ctx.poolState.teams[0].level,40);
  assert.equal(ctx.test.relayMatch().teams[0][1][0].opening.level,42);
  ctx.test.switchMember(ctx.test.decks[0],2,extra);assert.deepEqual(Array.from(ctx.poolState.teams[2].members),[null,null,extra]);
  const click=dataset=>$('allyPreview').onclick({target:{closest:()=>({dataset,closest:()=>({dataset:{duelSlot:'2'}})})}});
  ctx.window.scanHeroKit=(id,draft)=>{assert.equal(id,extra);assert.equal(draft,null)};click({scanKit:String(extra)});
  click({leave:String(extra)});assert.equal(ctx.poolState.teams[2].members.length,0);
  $('allyTabs').onclick({target:{closest:()=>({dataset:{remove:'1'}})}});
  delete state.drafts;delete ctx.window.scanHeroKit;delete ctx.teamOf;delete ctx.selected;delete ctx.saveChanges;
  ctx.poolState=original;ctx.window.showDrill();
  console.log('PASS: second ally edits the selected personal team, including level, lineup and image import');
 }
 {
  const roster=team.members.slice();
  const cells=ctx.teamCells(team);
  assert.deepEqual(Array.from(cells),[29,33,49]);
  ctx.moveCell(cells,0,48);ctx.setTeamCells(team,cells);
  const [u]=ctx.test.regularSides()[0];
  assert.equal(u.front,false);assert.equal(u.guard,0);assert.equal(u.out,0);
  assert.equal(u.bonus,'无阵眼加成');assert.match(u.positionLabel,/阵台 49/);
  ctx.moveCell(cells,1,48);ctx.setTeamCells(team,cells);
  assert.deepEqual(Array.from(team.cells),[33,48,49]);
  ctx.moveCell(cells,1,29);ctx.setTeamCells(team,cells);
  assert.deepEqual(Array.from(team.positions),[1,0,2]);assert.equal(team.cells,undefined);
  assert.deepEqual(team.members,roster);delete team.positions;
  console.log('PASS: free placement, pad swap, return to eye, unchanged roster and drill bonuses');
 }
 {
  const sides=ctx.test.regularSides();
  // 单刀赴会只有后续回合条款，战前不能记为已触发。
  const ids=[[12001,14020,12202],[14510],[],[14020,14511],[13102],[12210]];
  sides.flat().forEach((u,i)=>{u.tactics=ids[i];u.stats[3]=[240,140,40,290,190,90][i]});
  sides[0][0].id=10001;
  const r=ctx.test.battle(sides,77),event=r.events[0];
  const expected=[3,0,4,1,5,2].flatMap(i=>ids[i].map(id=>[i>=3?'敌':'我',ctx.byTactic.get(id).name]));
  const lines=Array.from(event.lines).filter(x=>x.includes('战法'));
  assert.deepEqual(lines.map(x=>[x[0],x.match(/战法【(.*?)】/)[1]]),expected);
  assert.equal(lines.filter(x=>x.includes('触发战法')).length,3);
  assert(event.lines.indexOf(lines.at(-1))<event.lines.findIndex(x=>x.includes('使用自带宝物【hit】')));
  assert.equal(r.all[4].tacticCount,0);assert.equal(r.all[0].tacticCount,3+r.events.slice(1).filter(x=>x.lines.some(l=>l.includes('触发战法【投鞭断流】'))).length);
  assert.equal(r.events.slice(1).flatMap(x=>x.lines).filter(l=>l.includes('触发战法【横槊赋诗】')).length,1);
  const passive=ctx.test.report(r,77).split('<section data-phase="0">')[1].split('</section>')[0];
  assert.deepEqual([...passive.matchAll(/data-report-tactic="\d+">【(.*?)】/g)].map(m=>m[1]),expected.map(x=>x[1]));
  assert(passive.lastIndexOf('troopReady')<passive.indexOf('data-report-tactic='));
  console.log('PASS: interleaved initiative, slot order, no fake triggers, tactics before treasures');
 }
 {
  for(const side of [0,1]){
   const sides=ctx.test.regularSides(),team=sides[side],opposite=sides[1-side];
   for(const [j,u] of team.entries())Object.assign(u,{name:['郭嘉','甲','乙'][j],arm:2,skills:[],stats:[120,220,150,[330,30,110][j]]});
   for(const [j,u] of opposite.entries())Object.assign(u,{name:['刘备','关羽','诸葛亮'][j],arm:1,skills:[],stats:[130,235.6,180,[80,180,270][j]]});
   team[0].tactics=[12002,14006,14502];opposite[1].tactics=[14014];opposite[2].tactics=[13105];
   const result=ctx.test.battle(sides,77),e=result.events[0],lines=Array.from(e.lines);
   const targets=Array.from(e.initiative).filter(r=>r.side!==side).map(r=>(side?'我·':'敌·')+r.name);
   const prefix=side?'敌·':'我·',start=lines.indexOf(prefix+'郭嘉 触发战法【十胜十败】。');
   assert.ok(start>=0);assert.deepEqual(lines.slice(start+1,start+4),targets.map(n=>n+' 获得效果：处于控制状态时受到伤害提高4%。'));
   assert.ok(lines.includes(prefix+'郭嘉 获得效果：对智力低于自身的敌方部队造成的伤害提高3.5%。'));
   assert.ok(lines.includes(prefix+'郭嘉 的智力增伤增加2%（2%）。'));
   assert.ok(lines.includes(targets[1]+' 获得效果：自带宝物造成的伤害提高6.5%。'));
   assert.ok(lines.includes(targets[0]+' 的统率增加77.75（257.75）。'));
   assert.ok(lines.some(l=>l.includes('235.6 × 33%')&&l.includes('续命未试算')));
   const passive=ctx.test.report(result,77).split('<section data-phase="0">')[1].split('</section>')[0];
   const preparations=Array.from(passive.matchAll(/class="combatLine troopReady (ally|foe)"[^>]*><span>.*?<b>【(.*?)】<\/b><span>【(.*?)】/g),m=>[m[1],m[2],m[3]]);
   assert.deepEqual(preparations,Array.from(e.initiative,u=>[u.side?'foe':'ally',u.name,u.arm===1?'反制':'冲锋']));
   const rows=passive.match(/<div class="combatLine (?:ally|foe)"><span>.*?<\/span><\/div>/gs);
   for(const id of [12002,14006,14502,14014,13105]){
    const row=rows.find(s=>s.includes(`data-report-tactic="${id}"`));assert.ok(row?.includes('combatEffect'),id);
    if(id===12002)assert.equal(row.split(`class="${side?'ally':'foe'}"`).length-1,3);
   }
  }
  console.log('PASS: five opening tactic details, mirrored effects and interleaved counter/charge preparations');
 }
 {
  function firstDamage(tactics,{mental=false,controlled=false,lower=false,slot=0}={}){
   const sides=ctx.test.regularSides().map(t=>t.slice(0,1)),[[a],[b]]=sides;
   for(const u of [a,b])Object.assign(u,{id:8000,skills:[],hp:50000,max:50000,out:0,guard:0,arm:4,stats:[130,180,145,u.side?50:180],y:u.side?2:1});
   a.tactics=tactics;if(lower)b.stats[1]--;if(controlled)b.silence=1;
   if(mental){a.disarm=b.disarm=1;a.skills[slot]={type:'主动',chance:100,name:'试算',desc:'1次智力攻击（伤害率100%）'}}
   const r=ctx.test.battle(sides,767);
   return Number(r.events[1].lines.find(l=>l.startsWith('我·')&&l.includes('−')).match(/−(\d+)/)[1]);
  }
  for(const [id,options,rate] of [[12002,{controlled:true},1.04],[12002,{},1],[14006,{lower:true},1.035],[14006,{},1],[14502,{mental:true},1.02],[14502,{},1],[14014,{mental:true},1.065],[14014,{mental:true,slot:1},1],[14014,{},1]]){
   assert.ok(Math.abs(firstDamage([id],options)-firstDamage([],options)*rate)<=1,`${id} ${JSON.stringify(options)}`);
  }
  console.log('PASS: damage conditions for control, intelligence comparison, mental attack and innate source');
 }
 {
  const cao=JSON.parse(fs.readFileSync('apk-1.0.7.0/heroes.json','utf8')).heroes.find(h=>h.id===10001);
  function cloak(side,stats,tactics,level=10,frontCount=1,observed){
   const sides=ctx.test.regularSides(),team=sides[side];
   for(const [i,u] of sides.flat().entries()){
    u.id=8000+i;u.hp=u.max=50000;u.skills=[];u.guard=u.out=0;u.tactics=[];
   }
   team.forEach((u,i)=>{u.front=i<frontCount;u.stats[3]=[100,162.6,220][i];u.name=['张辽','曹操','夏侯渊'][i]});
   team[0].guard=.04;team[0].out=.02;team[1].out=.04;team[2].out=.075;
   const lv=cao.byQuality[0].skillLevels[level-1];
   const innate={name:cao.mainSkill.name,level,desc:lv.description,params:lv.parameters,type:'指挥',chance:100};
   Object.assign(team[1],{id:cao.id,stats:[...stats],skills:[innate],tactics,observed});
   const r=ctx.test.battle(sides,12345),e=r.events[0],start=e.lines.findIndex(s=>s.includes('使用自带宝物【青衿氅】'));
   assert.ok(start>=e.treasureStart);assert.equal(team[1].actions[0].count,1);
   const lines=Array.from(e.lines.slice(start+1)),order=Array.from(e.initiative.filter(x=>x.side===side),x=>(side?'敌·':'我·')+x.name);
   assert.deepEqual(lines.map(s=>s.split(' ')[0]),[...Array.from({length:frontCount},()=>order.flatMap(n=>[n,n])).flat(),...Array.from({length:3-frontCount},()=>order).flat()]);
   assert.ok(sides[1-side].every(v=>!v.out&&!v.physGuard&&!v.magicGuard));
   const html=ctx.test.report(r,12345);assert.ok(html.includes('data-report-treasure="青衿氅"'));
   assert.equal(innate.desc,lv.description);
   return {lines,team,tip:e.treasures[start].desc};
  }
  const stats=[211.7,312.8,277.5,162.6];
  const player=cloak(0,stats,[12001]);
  const lower=cloak(0,[211.7,309,277.5,162.6],[12001],10,1,{cloakGuard:.099,cloakOut:.148});
  assert.ok(lower.tip.includes('智力 309，横槊赋诗 +20%'));
  assert.ok(!lower.tip.includes('战报校准'));
  assert.equal(lower.lines.filter(s=>s.includes('增伤增加14.7%')).length,6);
  assert.deepEqual(lower.lines,cloak(0,[211.7,309,277.5,162.6],[12001]).lines);
  assert.ok(player.tip.includes('智力 312.8，横槊赋诗 +20%'));
  assert.equal(player.lines.filter(s=>s.includes('免伤增加9.9%')).length,6);
  assert.equal(player.lines.filter(s=>s.includes('增伤增加14.8%')).length,6);
  assert.ok(player.lines.includes('我·张辽 的武力免伤增加9.9%（13.9%）。'));
  assert.ok(player.lines.includes('我·张辽 的智力免伤增加9.9%（13.9%）。'));
  assert.ok(player.lines.includes('我·曹操 的增伤增加14.8%（33.6%）。'));
  const npc=cloak(1,[281.6,324.5,336.6,141.6],[]);
  assert.ok(npc.tip.includes('统率 336.6'));assert.equal(npc.lines.filter(s=>s.includes('免伤增加8.6%')).length,6);
  assert.ok(npc.lines.includes('敌·夏侯渊 的增伤增加12.9%（20.4%）。'));
  assert.ok(npc.lines.includes('敌·夏侯渊 的增伤增加12.9%（33.3%）。'));
  assert.ok(npc.lines.includes('敌·曹操 的增伤增加12.9%（29.8%）。'));
  assert.ok(npc.lines.includes('敌·张辽 的增伤增加12.9%（27.8%）。'));
  const plain=cloak(0,stats,[],10,2);
  assert.equal(plain.lines.filter(s=>s.includes('免伤增加8.2%')).length,12);
  assert.equal(plain.lines.filter(s=>s.includes('增伤增加12.4%')).length,3);
  assert.ok(Math.abs(plain.team[0].physGuard-.164)<1e-9&&Math.abs(plain.team[0].magicGuard-.164)<1e-9);
  const low=cloak(0,[150,130,110,120],[],1,3);
  assert.ok(low.tip.includes('外推'));assert.ok(low.lines.every(s=>s.includes('免伤增加3%')));
  assert.ok(cloak(0,[324.7,290,110,100],[]).tip.includes('线性估算：武力 324.7'));
  console.log('PASS: 青衿氅 312.8 + 横槊赋诗 = 9.9/14.8, 336.6 = 8.6/12.9, layered initiative order and split defenses');
 }
 {
  const catalog=JSON.parse(fs.readFileSync('apk-1.0.7.0/heroes.json','utf8')).heroes;
  const seal=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-levels.json','utf8'))[11014][9];
  function innate(id,level=10){
   const h=catalog.find(x=>x.id===id),lv=h.byQuality[0].skillLevels[level-1];
   return {name:h.mainSkill.name,level,type:h.mainSkill.type,params:lv.parameters,desc:lv.description,chance:100};
  }
  function chain(side,{measured=true,enabled=true,leader=277.5,seed=1,attacks=false,fanLevel=10}={}){
   const sides=ctx.test.regularSides(),[sima,cao,guo]=sides[side];
   for(const [i,u] of sides.flat().entries())Object.assign(u,{id:8000+i,hp:48000,max:50000,skills:[],tactics:[],guard:0,out:0,disarm:8,stats:[150,180,170,400+i*50]});
   Object.assign(sima,{id:10003,name:'司马懿',guard:.04,front:true,tactics:[13003,14027],skills:[innate(10003,fanLevel)]});
   Object.assign(cao,{id:10001,name:'曹操',front:false,stats:[211.7,312.8,leader,162.6],out:.04,tactics:[12001],skills:[innate(10001),{id:11014,name:'镇军印',type:'指挥',level:10,desc:seal.effect}]});
   Object.assign(guo,{name:'郭嘉',front:false,out:.04,guard:-.065,skills:enabled?[null,{id:11404,name:'凤凰步摇',desc:'测试'}]:[]});
   if(measured)cao.observed={seal:.254};
   if(attacks)for(const u of sides[1-side])Object.assign(u,{id:10214,skills:[{name:'施加失策',type:'主动',chance:100,desc:'敌方全体1次智力攻击（伤害率1%）'}]});
   return ctx.test.battle(sides,seed);
  }
  for(const side of [0,1]){
   const result=chain(side),[sima,cao]=result.all.filter(u=>u.side===side),e=result.events[1],lines=e.lines.join('\n');
   assert.match(lines,/司马懿 的武力免伤增加17\.4%（56\.3%），原值 38\.9%/);
   assert.match(lines,/司马懿 的智力免伤增加25\.4%（39\.3%）/);
   assert.match(lines,/司马懿 的增伤减少20%（9\.6%），原增伤 29\.6%/);
   assert.match(lines,/曹操 的武力免伤增加25\.4%（35\.3%）/);
   assert.match(lines,/郭嘉 的智力免伤增加25\.4%（28\.8%）/);
   assert.match(lines,/曹操 的增伤减少20%（13\.6%）/);
   assert.match(lines,/司马懿 的兵力策反增加10%（15%）（1 层，每层 10%）/);
   assert.equal(e.lines.filter(s=>s.includes('触发【麈尾扇】效果')).length,1);
   const order=['触发【镇军印】','司马懿 的增伤减少','触发【麈尾扇】效果','曹操 的武力免伤','郭嘉 的增伤减少','触发战法【横槊赋诗】','施加【避祸】'];
   order.forEach((s,i)=>assert.ok(lines.indexOf(s)>(i?lines.indexOf(order[i-1]):-1),s));
   assert.equal(cao.avoidUntil,0);assert.ok(Math.abs(sima.physGuard-.349)<1e-8);assert.ok(Math.abs(sima.out-.296)<1e-8);
   assert.equal(sima.convert,.05+.1);assert.ok(sima.convertAction.heals>0);
   assert.ok(result.events[2].lines.some(s=>s.includes('镇军印】回合结束治疗生效')));
   assert.ok(result.events[3].lines.some(s=>s.includes('【避祸】和禁止援护效果结束')));
   const html=ctx.test.report(result,1);assert.match(html,/data-report-treasure="麈尾扇"/);assert.match(html,/战报校准/);
   const noGear=chain(side,{enabled:false});assert.ok(noGear.events[1].lines.some(s=>s.includes('司马懿 的武力免伤增加25.4%（39.3%）')));
   const transfer=chain(side,{attacks:true,fanLevel:1});
   assert.ok(transfer.events[1].lines.some(s=>s.includes('转移给')));assert.ok(!transfer.events.slice(4).some(e=>e.lines.some(s=>s.includes('转移给'))));
   const stack=transfer.all.find(u=>u.fan).fan;assert.ok(stack.convert<=6&&stack.magicCrit<=6);
   assert.ok(transfer.events[1].lines.some(s=>s.includes('每层 5%')));
   const bonus=leader=>chain(side,{measured:false,leader}).events[1].lines.find(s=>s.includes('曹操 的智力免伤增加'));
   assert.notEqual(bonus(180),bonus(295));
  }
  console.log('PASS: calibrated seal deltas, conditional 25% guard, linked fan, conversion, avoidance and expiry on both sides');
 }
 {
  // 守军的战法必须实际修改我方，而不是只列在敌方携带清单中。
  const npc=(name,j,ids)=>({name,id:9000+j,npcId:8000+j,slot:j+1,stats:[120,120,120,350-j*50],hp:9500,level:45,innate:0,items:[],tactics:ids.map(id=>({id}))});
  state.npc={name:'守军',shape:15503,troop:1000,units:[npc('夏侯渊',0,[14536]),npc('张辽',1,[14503,14020,14512]),npc('曹操',2,[14535,14049,14536])]};
  const sides=ctx.test.regularSides();delete state.npc;
  sides[0].forEach((u,i)=>{
   u.name=['张梁','张宝','张角'][i];u.id=8000+i;u.skills=[];
   u.stats=[i===0?250:100,i===2?260:120,i===1?270:110,100+i];u.out=i===2?.04:0;
  });
  const result=ctx.test.battle(structuredClone(sides),12345),e=result.events[0];
  const [liang,bao,jiao,xiahou,liao,cao]=result.all;
  assert.ok(Math.abs(jiao.out-.01)<1e-9);assert.equal(bao.out,0);assert.equal(liang.out,-.015);
  assert.ok(e.lines.includes('我·张角 的增伤减少1.5%（2.5%）。'));
  assert.ok(e.lines.includes('我·张角 的增伤减少1.5%（1%）。'));
  assert.ok(e.lines.includes('我·张梁 的增伤减少1.5%（-1.5%）。'));
  assert.ok(e.lines.includes('敌·张辽 的暴击伤害增加4.5%（4.5%）。'));
  assert.deepEqual([xiahou.out,liao.out,cao.out],[0,.02,0]);
  const hit=result.all.filter(u=>u.physGuard===-.065);assert.equal(hit.length,1);
  assert.equal(hit[0].side,0);assert.equal(hit[0].magicGuard,-.065);
  assert.deepEqual(ctx.test.battle(structuredClone(sides),12345).events[0].lines,e.lines);
  const html=ctx.test.report(result,12345).split('<section data-phase="0">')[1].split('</section>')[0];
  const rows=html.match(/<div class="combatLine foe"><span>.*?<\/span><\/div>/gs);
  assert.equal(rows.filter(s=>s.includes('形圆不败')&&s.includes('<span class="combatEffect"><b class="ally">我·张角</b>')).length,2);
  const guardRow=rows.find(s=>s.includes('以战养战'));
  for(const stat of ['武力','智力'])assert.ok(guardRow.includes(`我·${hit[0].name}</b> 的${stat}免伤减少<mark>6.5%</mark>（<mark>-6.5%</mark>）`));
  sides[1].forEach(u=>u.tactics=[]);sides[0][0].tactics=[14537,14058,14052];
  sides[1][1].stats[2]=350;
  const mirrored=ctx.test.battle(structuredClone(sides),12345).all.slice(3);
  assert.equal(mirrored[1].physGuard,-.03);assert.equal(mirrored[2].magicGuard,-.08);
  assert.equal(mirrored.filter(u=>u.out===-.02).length,2);
  console.log('PASS: NPC debuffs, 4% -> 2.5% -> 1%, both damage types, side colors, mirrored targets');
 }
 {
  // 同种子对照第一击，区分免伤的两种伤害通道，防止只改显示或双重扣减。
  function firstHit(tactics,mental,defender=[]){
   const duel=ctx.test.regularSides().map(team=>team.slice(0,1));
   const [[a],[b]]=duel;
   for(const u of [a,b]){u.id=8000;u.skills=[];u.hp=u.max=50000;u.guard=u.out=0;u.stats[3]=u.side?100:200;u.y=u.side?2:1;u.arm=4}
   a.tactics=tactics;b.tactics=defender;
   if(mental){a.disarm=b.disarm=1;a.skills=[{type:'主动',chance:100,name:'试算',desc:'1次智力攻击（伤害率100%）'}]}
   const r=ctx.test.battle(duel,767);
   return Number(r.events[1].lines.find(l=>l.startsWith('我·')&&l.includes('−')).match(/−(\d+)/)[1]);
  }
  for(const mental of [false,true]){
   const baseline=firstHit([],mental);
   assert.ok(Math.abs(firstHit([],mental,[14536])-baseline*.985)<=1);
   assert.ok(Math.abs(firstHit([14537],mental)-baseline*1.03)<=1);
   // 两个随机战法在单目标时消耗相同的随机数，奇正之变只影响对手输出。
   assert.ok(Math.abs(firstHit([14049],mental)-firstHit([14052],mental)*1.065)<=1);
   assert.ok(Math.abs(firstHit([],mental,[14525])-baseline*(mental?1:.96))<=1);
  }
  const sides=ctx.test.regularSides();sides[1][0].tactics=[12012,13304];
  sides.flat().forEach(u=>{u.id=8000;u.hp=u.max=50000;u.skills=[];u.out=0});
  const r=ctx.test.battle(sides,91);
  assert.equal(r.events[1].lines.filter(l=>l.includes('增伤减少18%')).length,3);
  assert.equal(r.events[2].lines.filter(l=>l.includes('增伤临时效果结束（0%）')).length,3);
  assert.equal(r.events[1].lines.filter(l=>l.includes('统率减少5（')).length,3);
  assert.equal(r.events[1].lines.filter(l=>l.includes('统率增加15（')).length,1);
  console.log('PASS: measured physical and mental damage, expiring debuff and transfer of command');
 }
 {
  const sides=ctx.test.regularSides(),speeds=[250,150,50,300,200,100];
  const book=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-levels.json','utf8'))[11301][9];
  sides.flat().forEach((u,i)=>{
   u.id=8000;u.stats=[100,226.6,184.8,speeds[i]];u.tactics=[12305];
   u.skills=[{name:'太平幡',type:'被动',desc:'自身无法造成伤害（持续伤害除外）。'}];
  });
  const [home,foe]=sides.map(team=>team[0]);
  home.tactics.push(14532);foe.tactics.push(14046);
  home.skills.push({id:11301,name:'太平要术',type:'指挥',level:10,desc:book.effect,chance:book.chance});
  foe.skills.push({id:11301,name:'太平要术',type:'指挥',desc:'我方全体部队智力和统率增加7.4点，首回合开始时使目标中毒。'});
  const r=ctx.test.battle(sides,77),e=r.events[0];
  const expected=Array.from(e.initiative,v=>(v.side?'敌·':'我·')+v.name);
  assert.deepEqual(Array.from(e.lines.filter(s=>s.includes('触发战法【驱雷役电】')),s=>s.split(' ')[0]),expected);
  assert.deepEqual(Array.from(e.lines.filter(s=>s.includes('携带宝物【太平幡】')),s=>s.split(' ')[0]),expected);
  assert.ok(e.lines.slice(0,e.treasureStart).every(s=>!s.includes('太平')));
  assert.ok(e.lines.slice(e.treasureStart).every(s=>!s.includes('战法')));
  const delta=Number(book.effect.match(/增加([\d.]+)点/)[1]);
  for(const u of sides[0])assert.deepEqual(Array.from(u.stats.slice(1,3)),[239.6+delta,197.8+delta]);
  for(const u of sides[1])assert.deepEqual(Array.from(u.stats.slice(1,3)),[247,205.2]);
  assert.equal(e.attributes[0].after[3],250);assert.equal(home.stats[3],255);
  assert.equal(r.events[1].initiative.find(v=>!v.side&&v.name===home.name).speed,255);
  const html=ctx.test.report(r,77).split('<section data-phase="0">')[1].split('</section>')[0];
  assert.ok(html.indexOf('【武将战法】')<html.indexOf('data-report-tactic='));
  assert.ok(html.lastIndexOf('data-report-tactic=')<html.indexOf('【武将宝物】'));
  assert.ok(html.indexOf('【武将宝物】')<html.indexOf('data-report-treasure='));
  const rows=html.match(/<div class="combatLine (?:ally|foe)"><span>.*?<\/span><\/div>/gs);
  for(const side of ['ally','foe']){
   const line=rows.find(s=>s.includes('combatLine '+side)&&s.includes('data-report-tactic="12305"'));
   assert.equal(line.match(/class="combatEffect"/g).length,2);
   assert.match(line,/智力增加<mark>13<\/mark>（<mark>239.6<\/mark>）/);
   assert.match(line,/统率增加<mark>13<\/mark>（<mark>197.8<\/mark>）/);
   const gear=rows.find(s=>s.includes('combatLine '+side)&&s.includes('data-report-treasure="太平要术"'));
   assert.equal(gear.match(/class="combatEffect"/g).length,6);
   if(side==='foe')assert.match(gear,/智力增加<mark>7.4<\/mark>（<mark>247<\/mark>）/);
  }
  assert.ok(rows.some(s=>s.includes('兔起鹘落')&&s.includes('降低<mark>6.5%</mark>')));
  console.log('PASS: both opening phases, stacked stats, six nested team effects, later initiative and hover links');
 }
 {
  const sides=ctx.test.regularSides().map(team=>team.slice(0,1));
  const [[a],[b]]=sides;
  a.id=10210;a.skills=[{name:'测试宝物',type:'主动',chance:100,desc:'降低增伤',params:['7.6%']}];
  b.tactics=[13002];b.stats[2]=180;
  const result=ctx.test.battle(sides,77),html=ctx.test.report(result,77);
  assert.equal(b.stats[2],160);assert.equal(b.activeBoost,.33);
  const rows=html.match(/<div class="combatLine (?:ally|foe)"><span>.*?<\/span><\/div>/gs);
  assert.ok(rows.some(s=>s.includes('遗计定辽')&&s.includes('统率减少<mark>20</mark>（<mark>160</mark>）')));
  assert.ok(rows.some(s=>s.includes('combatLine ally')&&s.includes('测试宝物')&&s.includes('<span class="combatEffect"><b class="foe">')&&s.includes('增伤减少<mark>7.6%</mark>')));
  console.log('PASS: negative stats and opposing targets stay under their source');
 }
 const activeBonds=(ids,rows=[])=>ctx.matchBonds(ids.map((id,i)=>({id,row:rows[i]})),u=>u.row).filter(b=>b.active).map(b=>b.name);
 assert(activeBonds([10301,10314,10313]).includes('黄天当立'));
 assert(!activeBonds([10301,10314,10314]).includes('黄天当立'));
 assert(activeBonds([10319,10320],['前排','前排']).includes('有凤来仪'));
 assert(!activeBonds([10319,10320],['前排','后排']).includes('有凤来仪'));
 const mixed=ctx.test.regularSides();mixed[0]=mixed[0].slice(0,1);
 const opening=ctx.test.report(ctx.test.battle(mixed,17),17);
 assert(opening.indexOf('【建筑加成】')<opening.indexOf('【将缘加成】'));
 assert.equal((opening.match(/未激活将缘。/g)||[]).length,1);
 assert.equal((opening.match(/data-report-bond="33002"/g)||[]).length,1);
 console.log('PASS: active bonds, same row, duplicate IDs and independent sides');
 for(const [arm,other] of [[1,2],[2,3],[3,4],[4,1],[1,1],[1,3],[2,4],[0,2],[4,2]]){
  const sides=ctx.test.regularSides();
  for(const u of sides.flat()){u.arm=u.side?other:arm;u.troop=u.arm*1000}
  if(arm===4&&other===2)for(const u of sides[0])u.troop=4002;
  const html=ctx.test.report(ctx.test.battle(sides,12345),12345);
  const passive=html.split('<section data-phase="0">')[1].split('</section>')[0];
  const preparations=passive.split('<div class="combatOrder">')[0];
  for(const [key,name] of [[1,'反制'],[2,'冲锋']]){
   assert.equal(preparations.split(`【${name}】(预备)。`).length-1,[arm,other].filter(v=>v===key).length*3);
  }
  assert(!passive.includes('最终先攻'));assert(passive.includes('战前技能生效顺序'));
  const lines=Array.from(html.matchAll(/【兵种克制】<\/span>([^<]+)/g),m=>m[1]);
  const neutral=arm===0||sides[0][0].troop===4002?'本场不计兵种克制。':'双方兵种互不克制。';
  assert.deepEqual(lines,arm&&arm%4+1===other?[`对${ctx.armName[other]}队伍形成克制。`,`受到${ctx.armName[arm]}队伍克制。`]:[neutral,neutral]);
 }
 console.log('PASS: four troop matchups, same family, neutral, unset, exempt troop');
 {
  const levels=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-levels.json','utf8'));
  const catalog=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasures.json','utf8'));
  const item=(id,level=10)=>{
   const {name,type}=catalog.find(t=>t.id===id),{chance,effect:desc}=levels[id][level-1];
   return {name,type,id,level,chance,desc};
  };
  function fixture(){
   const sides=ctx.test.regularSides();
   for(const [i,u] of sides.flat().entries())Object.assign(u,{id:8000+i,name:'将'+i,hp:50000,max:50000,stats:[150,200,140,100+50*i],guard:0,out:0,arm:4,y:u.side?2:1,skills:[null,null,null],disarm:8});
   return sides;
  }
  for(const side of [0,1]){
   for(const [lv,boost,rate] of [[1,5,80],[5,7.2,116],[10,10,160]]){
    const sides=fixture(),[owner,most,low]=sides[side];
    most.hp=45000;low.hp=1000;low.max=2000;
    owner.skills=[null,item(11310,lv),{...item(11102),chance:98,desc:'准备1回合。'}];
    const result=ctx.test.battle(sides,123),opening=result.events[0],start=opening.lines.join('\n');
    assert.ok(start.includes(`准备宝物发动概率增加${boost}%`));assert.ok(start.includes(`恢复率${rate}%`));
    assert.match(start,/青龙偃月刀】发动概率 98% → 100%/);
    assert.ok(result.events[1].lines.some(x=>x.includes('开始准备')));
    assert.ok(!result.events[1].lines.some(x=>x.includes('实际恢复')));
    const n=Math.round(rate/100*(110+200*1.7));
    assert.ok(result.events[2].lines.some(x=>x.includes(most.name+` 伤兵最多（5000），实际恢复 ${n} 兵力`)));
    assert.equal(owner.actions[1].heals,n*4);assert.equal(most.recovered,n*4);assert.equal(low.recovered,0);
    const html=ctx.test.report(result,123);assert.ok(html.includes(`data-report-treasure="太清丹经" data-effect="${lv} 级`));
    assert.ok(html.includes('成功释放<button type="button" data-report-treasure="青龙偃月刀"'));
   }
   const sides=fixture(),owner=sides[side][0];owner.skills=[null,item(11310),{type:'主动',name:'非准备',chance:100,desc:'立即释放'}];
   const r=ctx.test.battle(sides,97);assert.match(r.events[0].lines.join(''),/未携带可生效的准备宝物/);
   assert.equal(owner.actions[1].heals,0);assert.ok(!r.events.some(e=>e.lines.some(x=>x.includes('成功释放【非准备】'))));
   const empty=fixture();empty[side][0].skills=[{...item(11102),chance:100,desc:'准备1回合。'},item(11310)];
   const full=ctx.test.battle(empty,86);assert.match(full.events[2].lines.join(''),/均无伤兵，本次恢复 0/);
  }
  console.log('PASS: 太清丹经 level rates, chance cap, completed preparation, absolute wounds, full HP and both sides');
  for(const side of [0,1]){
   for(const [lv,count,rate] of [[1,1,.162],[5,2,.13],[10,1,.324],[10,3,.18]]){
    const sides=fixture(),team=sides[side],owner=team[0];owner.skills[1]=item(11109,lv);
    team.forEach((v,j)=>{v.front=j<count;v.hp=45000});
    owner.skills[2]={type:'主动',name:'治疗',chance:100,desc:'我方全体恢复率50%'};
    const r=ctx.test.battle(sides,45),e=r.events[0];
    const targets=Array.from(e.lines).filter(x=>x.includes('的反刃增加')).map(x=>x.split(' ')[0]);
    assert.deepEqual(targets,Array.from(team).slice(0,count).reverse().map(v=>(side?'敌·':'我·')+v.name));
    assert.equal(e.lines.filter(x=>x.includes('的承疗增加')).length,count);
    if(count===1)assert.match(e.lines.join(''),/效果提高80%/);
    team.forEach((v,j)=>{
     const expected=j<count?rate:0;assert.ok(Math.abs(v.bladeReturn-expected)<1e-8);assert.ok(Math.abs(v.healingTaken-expected)<1e-8);
     assert.equal(v.recovered,8*Math.round(225*(1+expected)));
    });
    assert.ok(ctx.test.report(r,45).includes(`data-report-treasure="白毦兵符" data-effect="${lv} 级`));
   }
   const rear=fixture(),holder=rear[side][0];holder.front=false;holder.skills[1]=item(11109);
   const fail=ctx.test.battle(rear,11);assert.match(fail.events[0].lines.join(''),/位于后排，未满足前排条件/);
   assert.equal(holder.actions[1].count,0);assert.ok(rear[side].every(v=>!v.bladeReturn&&!v.healingTaken));
   for(const mental of [false,true]){
    const duel=fixture().map(t=>t.slice(0,1)),attacker=duel[1-side][0],defender=duel[side][0];
    for(const [u] of duel){u.front=true;u.skills[1]=item(11109)}
    attacker.skills[0]={type:'主动',name:'试算',chance:100,desc:`1次${mental?'智力':'武力'}攻击（伤害率100%）`};
    const r=ctx.test.battle(duel,9),lines=r.events[1].lines;
    assert.equal(lines.filter(x=>x.includes('触发【白毦兵符】反刃')).length,mental?0:1);
    if(!mental){
     const hit=+lines.find(x=>x.includes('−')).match(/−(\d+)/)[1];
     assert.ok(lines.some(x=>x.includes(`损失 ${Math.round(hit*.324)} 兵力`)));
    }
    assert.equal(defender.damage,attacker.received);assert.equal(defender.damage,defender.actions.reduce((n,x)=>n+x.damage,0));
   }
  }
  console.log('PASS: 白毦兵符 solo/multiple/rear, initiative, incoming heals, physical-only return and no reflection loop');
 }
 {
  const orange=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-orange.json','utf8'));
  ctx.treasureLevels=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-levels.json','utf8'));
  ctx.byItem=new Map([[11554,{id:11554,name:'战国策',grade:'紫',type:'主动'}]]);
  ctx.armyRules.treasureRules={orangeLevels:orange};
  ctx.poolState.items={11554:10};ctx.poolState.treasureQuality={11554:4};
  const start=poolCode.indexOf('function personalTreasureLevel('),stop=poolCode.indexOf('function qualityField(',start);
  assert(start>0&&stop>start);vm.runInNewContext(poolCode.slice(start,stop),ctx);
  const equipBoth=id=>{for(const p of [ctx.poolState,state.enemy.config]){p.equipment={[team.members[0]]:[id,0]};p.items[id]=10}};
  equipBoth(11554);
  const duel=ctx.test.regularSides().map(side=>side.slice(0,1)),book=duel[0][0].skills[1],enemyBook=duel[1][0].skills[1];
  assert.equal(book.chance,50);assert.match(book.desc,/335%/);assert.equal(enemyBook.chance,43);assert.match(enemyBook.desc,/250%/);
  for(const [u] of duel){u.id=8000;u.hp=u.max=50000;u.skills=[null,u.side?null:book,null]}
  book.chance=100;
  const play=controlled=>{const sides=structuredClone(duel);sides[1][0].disarm=controlled?8:0;return ctx.test.battle(sides,12345)};
  const unblocked=play(false);assert.equal(unblocked.all[0].actions[1].damage,0);assert.ok(play(true).all[0].actions[1].damage>0);
  assert.equal(unblocked.events[3].initiative.find(x=>!x.side).speed,Number((duel[0][0].stats[3]+13.4).toFixed(2)));
  ctx.armyRules.treasureRules.purpleLevels=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-purple.json','utf8'));
  ctx.byItem.set(11511,{id:11511,name:'重型长槊',grade:'蓝',type:'被动'});
  equipBoth(11511);
  for(const [quality,suffix,rate] of [[2,'',.1],[3,'·紫',.134],[4,'·橙',.186]]){
   ctx.poolState.treasureQuality[11511]=quality;
   const sides=ctx.test.regularSides().map(s=>s.slice(0,1));
   assert.equal(sides[0][0].skills[1].name,'重型长槊'+suffix);
   const html=ctx.test.report(ctx.test.battle(sides,12345),12345);
   for(const [u] of sides){
    const s=u.skills[1];
    assert.ok(html.includes(`触发<button type="button" data-report-treasure="${s.name}" data-effect="10 级 · 被动 · 发动概率 ${s.chance}%\n${s.desc}">【${s.name}】</button>`));
   }
   assert.ok(Math.abs(sides[0][0].basicBoost-rate)<1e-8);assert.equal(sides[1][0].basicBoost,.1);
  }
  console.log('PASS: heavy lance base rates, blue, purple and orange, no leak to enemy');
  ctx.armyRules.treasureRules.starBonuses=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-star-bonuses.json','utf8'));
  for(const [stars,guard] of [20,20.48,20.96,21.4,22,22.4].entries()){
   const seal=ctx.personalTreasureLevel(11014,10,{treasureStars:{i11014:stars}});
   assert.equal(seal.stars,stars);
   assert.deepEqual(Array.from(seal.effect.matchAll(/([\d.]+)%/g),m=>+m[1]),[guard,20,[110,112.6,115.2,118,120.6,123.2][stars]]);
  }
  assert.ok(ctx.treasureLevels[11014][9].effect.includes('获得20%免伤'));
  console.log('PASS: all seal star tiers change guard and healing without changing the fixed penalty');
  ctx.byItem.set(11301,{id:11301,name:'太平要术',grade:'橙',type:'指挥'});
  equipBoth(11301);
  const base=ctx.treasureLevels[11301];
  for(const [stars,bonus] of [0,1.2,2.4,3.6,4.8,6].entries()){
   ctx.poolState.treasureStars={i11301:stars};
   for(const [index,points] of [2.6,2.8,3.2,3.4,3.6,4,4.2,4.4,4.8,5].entries()){
    const lv=ctx.personalTreasureLevel(11301,index+1);
    assert.ok(lv.effect.includes(`智力和统率增加${Math.round((points+bonus)*10)/10}点`));
    assert.equal(lv.chance,100);assert.equal(lv.effect.split('点，')[1],base[index].effect.split('点，')[1]);
   }
  }
  ctx.poolState.treasureStars.i11301=2;
  const armies=ctx.test.regularSides(),before=armies.flat().map(u=>u.stats.slice());
  const result=ctx.test.battle(armies,12345),opening=result.events[0];
  result.all.forEach((u,i)=>{
   for(const k of [1,2])assert.ok(Math.abs(u.stats[k]-before[i][k]-(u.side?5:7.4))<1e-8);
  });
  assert.equal(opening.lines.filter(s=>s.startsWith('我·')&&s.includes('增加7.4（')).length,6);
  assert.match(ctx.test.report(result,12345),/data-report-treasure="太平要术" data-effect="10 级 · 2 星 · 指挥 · 发动概率 100%\n我方全体部队智力和统率增加7.4点/);
  assert.match(base[9].effect,/增加5点/);delete ctx.poolState.treasureStars.i11301;
  assert.equal(ctx.personalTreasureLevel(11301,10).effect,base[9].effect);
  console.log('PASS: 太平要术 60 level/star combinations, 2-star +7.4 team stats, report tooltip and unstarred enemy +5');
  ctx.byItem.set(11017,{id:11017,name:'奇策集',grade:'橙',type:'被动'});
  for(const [stars,chance] of [75,78.8,82.6,86.2,90,93.8].entries()){
   ctx.poolState.treasureStars.i11017=stars;
   const s=ctx.personalTreasureLevel(11017,10);
   assert.ok(s.effect.includes(`${chance}%几率`));assert.ok(s.effect.includes('40%承疗减少'));
  }
  delete ctx.poolState.treasureStars.i11017;
  ctx.poolState.equipment={};state.enemy.config.equipment={};
  console.log('PASS: orange skill +13.4 initiative, controlled-only hit, enemy uses base quality');
 }
 {
  const heroes=JSON.parse(fs.readFileSync('apk-1.0.7.0/heroes.json','utf8')).heroes;
  const trio=[10305,10312,10301];
  for(const id of trio)ctx.byHero.set(id,heroes.find(h=>h.id===id));
  const book=(id,name)=>({id,name,level:10,type:ctx.byItem.get(id).type,desc:ctx.personalTreasureLevel(id,10).effect,chance:100});
  function chain(seed,{count=1,full=true,success=true,reverse=false,side=0}={}){
   const sides=ctx.test.regularSides();sides[1-side]=sides[1-side].slice(0,count);
   const home=sides[side],foes=sides[1-side];
   for(const u of sides.flat()){u.skills=[];u.hp=u.max=50000;u.id=8000;u.tactics=[];u.arm=4;u.y=u.side?2:1}
   home.forEach((u,i)=>{u.id=trio[i];u.name=ctx.byHero.get(u.id).name;u.stats=[160,239.6,197.8,400-i*50]});
   if(!full)home[2].id=8001;
   const bao=home[0],banner=ctx.byHero.get(10305),qice=book(11017,'奇策集');
   if(!success)qice.desc=qice.desc.replace('75%几率','0%几率');
   bao.skills=[{name:banner.mainSkill.name,type:'被动',level:10,desc:banner.byQuality[0].skillLevels[9].description},qice,book(11301,'太平要术')];
   home[1].tactics=[12312];
   foes.forEach((u,i)=>{u.name=['张辽','夏侯渊','曹操'][i];u.stats=[314.6,282.7,332.2,155.1-i*10];u.dodge=1;u.shield=99999});
   foes[0].tactics=[14512];if(reverse)foes[0].stats[3]=500;
   const r=ctx.test.battle(sides,seed),e=r.events[1];
   return {r,e,bao,foes,lines:Array.from(e.lines.slice(0,e.lines.findIndex(s=>s.startsWith('行动 1'))))};
  }
  const run=chain(17),{lines,r,bao,foes}=run;
  assert.equal(lines[0],'我·张宝 触发【太平要术】。');
  assert.deepEqual(lines.slice(1,5),['敌·张辽 的先攻减少25（130.1）。','敌·张辽 的统率减少25（307.2）。','敌·张辽 的武力减少25（289.6）。','敌·张辽 的智力减少25（257.7）。']);
  assert.ok(lines.includes('敌·张辽 的统率减少60（247.2）。'));
  assert.ok(lines.includes('敌·张辽 的先攻增加60（190.1）。'));
  assert.equal(lines.filter(s=>s.includes('【奇策集】触发成功')).length,1);
  assert.equal(lines.filter(s=>s.includes('挂载失败（已满层）')).length,4);
  assert.ok(lines.includes('敌·张辽 的先攻减少25（140.1）。'));
  assert.ok(lines.some(s=>s.includes('【中毒】效果失效（被替换）')));
  assert.ok(lines.findIndex(s=>s.includes('祈禳之术'))>lines.findIndex(s=>s.includes('已满层')));
  assert.ok(lines.findIndex(s=>s.includes('九地之变'))>lines.findIndex(s=>s.includes('祈禳之术')));
  assert.equal(r.events[1].initiative.at(-1).speed,155.1);assert.equal(r.events[2].initiative.at(-1).speed,140.1);
  assert.deepEqual(foes[0].stats,[314.6,282.7,332.2,155.1]);assert.equal(foes[0].healingTaken,0);
  assert.equal(bao.normal,0);assert.ok(bao.damage>0);assert.equal(bao.damage,bao.actions[2].damage);
  assert.equal(bao.actions[1].count,1);assert.equal(bao.actions[2].count,1);
  assert.deepEqual(Array.from(r.events.slice(1,5),e=>e.lines.filter(s=>s.includes('【中毒】持续伤害')).length),[1,1,1,0]);
  assert.ok(ctx.test.report(r,17).includes('data-report-treasure="奇策集"'));
  assert.deepEqual(chain(17).lines,lines);
  const mixed=chain(19,{full:false});
  assert.equal(mixed.lines.filter(s=>s.includes('触发失败')).length,1);
  assert.equal(mixed.lines.filter(s=>s.includes('先攻减少50（')).length,1);
  assert.ok(chain(19,{reverse:true}).lines[0].includes('九地之变'));
  const mirrored=chain(19,{count:3,side:1,success:false});
  assert.equal(mirrored.lines.filter(s=>s.includes('触发失败')).length,2);
  assert.equal(mirrored.lines.filter(s=>s.includes('施加【妖术】')).length,2);
  assert.ok(mirrored.lines[0].includes('敌·张宝'));
  for(const id of trio)ctx.byHero.delete(id);
  console.log('PASS: per-actor start, Taiping chain, yellow turban stacks, replacement, expiry, shield bypass and mirrored targets');
 }
 function totemHit(camp,level){
  ctx.poolState.research={'totem吴':level};
  const sides=ctx.test.regularSides().map(t=>t.slice(0,1));
  for(const [u] of sides){u.id=8099;u.skills=[];u.arm=4;u.y=u.side?2:1;u.camp=u.side?camp:'魏';u.hp=u.max=50000}
  const fight=ctx.test.battle(sides,9876);
  const attacks=['我·','敌·'].map(prefix=>Number(fight.events[1].lines.find(s=>s.startsWith(prefix)&&s.includes('−')).match(/−(\d+)/)[1]));
  return {attacks,html:ctx.test.report(fight,9876)};
 }
 const baseline=totemHit('吴',0),boosted=totemHit('吴',10),other=totemHit('蜀',10);
 assert.deepEqual(other.attacks,baseline.attacks);
 assert.ok(Math.abs(boosted.attacks[0]-baseline.attacks[0]*1.12)<2);
 assert.ok(Math.abs(boosted.attacks[1]-baseline.attacks[1]*.92)<2);
 assert.match(boosted.html,/【吴图腾】10 级/);assert.match(other.html,/对方无吴阵营武将/);
 setTech('totem魏',10);const enemyBoost=totemHit('吴',0);
 assert.ok(Math.abs(enemyBoost.attacks[0]-baseline.attacks[0]*.92)<2);
 assert.ok(Math.abs(enemyBoost.attacks[1]-baseline.attacks[1]*1.12)<2);
 $('clearFoeTech').onclick();
 ctx.poolState.research={};console.log('PASS: targeted totem attack and defense, no unrelated bonus');
 {
  const guards=JSON.parse(fs.readFileSync('apk-1.0.7.0/npc-guards.json','utf8'));
  const npc=guards.units[502102],seal=npc.items.find(t=>t.id===11410);
  ctx.byItem.set(seal.id,{id:seal.id,name:seal.name,type:'指挥'});
  state.npc={name:'守军',shape:15503,troop:1000,units:[{...npc,slot:1,items:[seal]}]};
  const sides=ctx.test.regularSides();delete state.npc;
  sides[0].pop();const [[front,back],[cao]]=sides;
  cao.stats[2]=336.6;cao.tactics=[];cao.hp=cao.max=50000;cao.y=2;cao.x=0;
  for(const u of [front,back]){u.id=8000;u.skills=[];u.hp=u.max=50000;u.x=0;u.y=1;u.arm=4}
  front.name='孙权';front.front=true;front.stats[2]=324.8;
  back.name='黄盖';back.front=false;back.stats[0]=221.5;back.stats[1]=100;
  back.skills=[{name:'测试治疗',type:'主动',desc:'恢复率50%',chance:100}];
  const r=ctx.test.battle(structuredClone(sides),12345),opening=r.events[0];
  const offset=opening.lines.indexOf('敌·曹操 使用宝物【郎将印】。');assert.ok(offset>=opening.treasureStart);
  assert.deepEqual(Array.from(opening.lines.slice(offset+1,offset+5)),[
   '我·孙权 的统率减少25（299.8）。','我·孙权 的承疗减少35.9%（-35.9%）。',
   '我·黄盖 的武力减少25（196.5）。','我·黄盖 的施疗减少35.9%（-35.9%）。']);
  assert.equal(r.all[0].stats[2],299.8);assert.equal(r.all[1].stats[0],196.5);
  assert.equal(r.all[2].actions[1].count,1);
  assert.ok(r.events[1].lines.includes(`我·黄盖 · 宝物1·测试治疗 → 我·孙权 恢复 ${Math.round(140*.641*.641)}`));
  const row=ctx.test.report(r,12345).match(/<div class="combatLine foe"><span>.*?<\/span><\/div>/gs).find(s=>s.includes('data-report-treasure="郎将印"'));
  assert.equal(row.match(/class="combatEffect"/g).length,4);assert.ok(row.includes('十一地曹操战报实测'));
  const lower=structuredClone(sides);lower[0].pop();const skill=lower[1][0].skills[1];
  skill.level=1;skill.desc=ctx.treasureLevels[11410][0].effect;
  const low=ctx.test.battle(lower,12345);
  assert.equal(low.all[0].stats[2],312.2);assert.equal(low.all[0].healingTaken,-.126);assert.equal(low.all[0].healingGiven,0);
  const mirror=structuredClone(sides);mirror[0][1].skills.push(mirror[1][0].skills.pop());mirror[1][0].front=false;
  const enemy=ctx.test.battle(mirror,12345).all[2];assert.equal(enemy.healingGiven,-.25);assert.equal(enemy.healingTaken,0);
  console.log('PASS: officer seal front/back stats, 35.9% observed healing modifiers, tooltip, levels and missing rows');
 }
 {
  const hero=JSON.parse(fs.readFileSync('apk-1.0.7.0/heroes.json','utf8')).heroes.find(h=>h.id===10217);
  const guard=JSON.parse(fs.readFileSync('apk-1.0.7.0/npc-guards.json','utf8')).units[500013];
  const original=ctx.byHero.get(hero.id);
  ctx.byHero.set(hero.id,{...hero,arms:hero.soldierTypes});
  state.npc={name:'守军',units:[{...guard,slot:3}],shape:15503,troop:1000,level:1};
  const sides=ctx.test.regularSides();
  const ally=sides[0][0],max=hero.byQuality[0].skillLevels.at(-1);
  ally.id=hero.id;ally.name=hero.name;
  ally.skills=[{name:guard.innateName,level:max.level,type:hero.mainSkill.type,chance:max.chancePct,desc:max.description}];
  const html=ctx.test.report(ctx.test.battle(sides,77),77);
  const tips=[...html.matchAll(/<b class="(foe|ally)">[我敌]·丁奉<\/b> 触发<button type="button" data-report-treasure="截江刀" data-effect="([^"]+)">/g)];
  const first=hero.byQuality[0].skillLevels[0];
  assert.ok(tips.find(m=>m[1]==='ally')[2].includes(max.description));
  const effect=tips.find(m=>m[1]==='foe')[2];
  assert.equal(effect,`1 级 · ${hero.mainSkill.type} · 发动概率 ${first.chancePct}%\n${first.description}`);
  let tip;
  const document=ctx.document;
  ctx.document={body:{append(el){tip=el}},createTextNode:text=>text,createElement:()=>({...node(),style:{},append(title,text){this.content=title.textContent+'\n'+text},remove(){tip=null}})};
  ctx.innerWidth=1000;ctx.innerHeight=800;
  const target={dataset:{reportTreasure:'截江刀',effect},matches:s=>s.includes('[data-report-treasure]'),getBoundingClientRect:()=>({top:100,bottom:120,left:50,width:80}),setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}};
  const e={target,pointerType:'mouse'};
  $('drill').onpointerover(e);assert.equal(tip.content,'截江刀\n'+effect);assert.equal(target['aria-describedby'],tip.id);
  $('drill').onpointerout(e);assert.equal(tip,null);assert.equal(target['aria-describedby'],undefined);
  $('drill').onfocusin(e);assert.equal(tip.content,'截江刀\n'+effect);
  $('drill').onkeydown({key:'Escape'});assert.equal(tip,null);
  ctx.document=document;ctx.byHero.set(hero.id,original);delete state.npc;
  console.log('PASS: mirrored innate treasure, NPC level, mouse hover and keyboard tooltip dismissal');
 }
 const guardNames=['孙坚','吕蒙','周瑜'];
 const lineup=guardNames.map((name,j)=>({id:[10203,10207,10201][j],name,npcId:5000+j,slot:j+1,stats:[120,140,150,100],hp:9500,items:[],tactics:[],level:45}));
 for(const u of lineup)ctx.byHero.set(u.id,{name:u.name,id:u.id,camp:'吴',arms:[1],mainSkill:{id:-1}});
 state.npc={id:5,name:'守军',land:[],units:lineup,shape:15503,troop:1000,level:45};state.npcSpeed=false;
 setTech('65092',5);setTech('1',7);setTech('totem群',6);
 const extra=ctx.test.regularSides()[1][0];assert.equal(extra.opening.tech.武力,10);assert.equal(extra.opening.research,7);assert.equal(extra.opening.totems.群,6);
 state.npc.land=[5];ctx.window.showDrill();assert.equal($('foeBonuses').hidden,true);
 const land=ctx.test.regularSides()[1][0];assert.equal(land.opening.totems,undefined);assert.equal(land.opening.tech,undefined);
 const defenders=ctx.test.battle(ctx.test.regularSides(),12345);
 for(const row of defenders.events[0].attributes.filter(a=>a.side===1)){
  assert.equal(row.campRate,10,`${row.name} NPC three Wu`);
  assert.deepEqual(Array.from(row.after),[132,154,165,110]);
 }
 const npcHtml=ctx.test.report(defenders,12345);
 assert.match(npcHtml,/资源地守军不计技术加成/);assert.match(npcHtml,/资源地守军不计建筑加成/);
 assert.ok(npcHtml.includes('吴阵营 3 人 · 四维 +10%'));
 assert.ok(npcHtml.includes('【孙坚】</b>先攻提高<mark>10%</mark>'));
 assert.equal(defenders.events[1].initiative.find(r=>r.side===1&&r.name==='孙坚').speed,110);
 ctx.byHero.get(10201).camp='蜀';state.npcSpeed=true;
 const mixedGuards=ctx.test.battle(ctx.test.regularSides(),12345);
 assert.deepEqual(Array.from(mixedGuards.events[0].attributes.filter(a=>a.side===1),a=>a.after[3]),[113,113,110]);
 assert.equal(state.npc.units[0].stats[3],100);
 ctx.byHero.get(10207).camp='魏';
 const distinct=ctx.test.battle(ctx.test.regularSides(),12345);
 assert.deepEqual(Array.from(distinct.events[0].attributes.filter(a=>a.side===1),a=>a.campRate),[0,0,0]);
 for(const u of lineup)ctx.byHero.delete(u.id);
 delete state.npc;delete state.npcSpeed;
 console.log('PASS: guard camp bonus, mixed camps, raw NPC stats preserved');
 const moraleCase=n=>{
  const squads=ctx.test.regularSides().map(s=>s.slice(0,1));
  for(const [u] of squads){u.hp=u.max=50000;u.skills=[null,null,null];u.id=u.side?8888:10101;u.opening.morale=u.side?100:n;u.arm=4;u.y=u.side?2:1}
  const r=ctx.test.battle(squads,88),a=r.all[0];return {damage:Number(r.events[1].lines.find(s=>s.startsWith('我·')&&s.includes('−')).match(/−(\d+)/)[1]),heal:a.heals,html:ctx.test.report(r,88)};
 };
 const full=moraleCase(100);assert.ok(full.heal>0&&full.damage>0);
 for(const [n,factor,word] of [[0,.5,'溃散'],[39,.5,'溃散'],[40,.75,'衰弱'],[79,.75,'衰弱'],[80,1,'高昂'],[88,1,'高昂'],[100,1,'高昂']]){
  const r=moraleCase(n);assert.ok(Math.abs(r.damage-full.damage*factor)<=1);assert.ok(Math.abs(r.heal-full.heal*factor)<=8);
  assert.ok(r.html.includes(`战意${word}(战意值${n})`));assert.ok(r.html.includes('【攻击阵容】')&&r.html.includes('【防守阵容】'));
 }
 console.log('PASS: 0/39/40/79/80/88/100 morale, damage, healing, lineup text');
 const fx=ctx.test.regularSides();
 for(const team of fx)for(const u of team){u.skills=[null,null,null];u.max=u.hp=u.side?50000:9200;u.id=9999}
 fx[0][0].tactics=[12202];fx[0][1].tactics=[14510];fx[0][2].tactics=[12210];
 fx[1][0].skills[1]={id:11014,name:'镇军印',type:'指挥',desc:'20%免伤，20%增伤减少，110%恢复'};
 fx[1][1].id=10203;fx[1][1].skills[0]={name:'烈虎披风',params:['100%','15%','80%'],type:'指挥'};
 const fight=ctx.test.battle(fx,12345),lines=fight.events[1].lines.join('\n');
 assert.match(lines,/损失兵力552（8648）/);assert.match(lines,/暴击率增加20%/);assert.match(lines,/武力暴击率增加7.5%/);
 assert.match(lines,/触发【镇军印】/);assert.doesNotMatch(fight.events[2].lines.join(''),/一呼百应/);
 assert.ok(fx[1].some(u=>u.crits>0));assert.equal(fx[1][0].actions[1].count,1);assert.ok(fx[1][0].actions[1].heals>0);
 const fxHtml=ctx.test.report(fight,12345);assert.match(fxHtml,/data-phase-jump="1"/);assert.match(fxHtml,/combatLine ally/);assert.match(fxHtml,/combatLine foe/);
 assert.equal(fxHtml.match(/data-report-treasure="镇军印"/g).length,3);
 const expectedStarts=fight.events[1].initiative.flatMap(p=>{
  const unit=fight.all.find(u=>u.name===p.name&&u.side===p.side);
  return [...unit.tactics.map(id=>ctx.byTactic.get(id).name),...unit.skills.filter(s=>s?.id===11014).map(s=>s.name)];
 });
 assert.deepEqual([...lines.split('行动 1')[0].matchAll(/触发(?:战法)?【(.*?)】/g)].map(m=>m[1]),Array.from(expectedStarts));
 assert.match(fxHtml,/触发<button [^>]*>【镇军印】<\/button>。<span class="combatEffect">[^]*?免伤增加<mark>20%<\/mark>（<mark>20%<\/mark>）/);
 assert.ok(fxHtml.includes('触发【烈虎披风】'));
 console.log('PASS: round triggers, crit hits, seal healing, casualty cost and timeline');
 assert.ok(fxHtml.includes('data-report-tactic="12202">【投鞭断流】'));
 const shieldTeams=ctx.test.regularSides(),guard=shieldTeams[1][0];
 guard.hp=guard.max=9500;guard.arm=3;
 const shieldFight=ctx.test.battle(shieldTeams,12345);
 const shieldLines=shieldFight.events[1].lines;
 const shieldIdx=shieldLines.indexOf(`敌·${guard.name} 触发【举盾】，获得190兵力的盾甲。`);
 assert.ok(shieldIdx>=0&&shieldLines[shieldIdx+1].includes('方向移动'));
 assert.ok(ctx.test.report(shieldFight,12345).includes('获得<mark>190</mark>兵力的盾甲'));
 assert.ok(!ctx.test.report(shieldFight,12345).includes('data-report-treasure="举盾"'));
 console.log('PASS: linked tactic and shield gain before movement');
 const fixtureHeroes=heroes.slice(0,3),savedCamps=fixtureHeroes.map(h=>h.camp),savedBonus=ctx.statBonuses;
 try{
  for(const h of fixtureHeroes)h.camp='吴';
  ctx.statBonuses=pool=>pool===ctx.poolState?{'武力':20,'智力':10,'统率':10,'先攻':10}:savedBonus(pool);
  ctx.poolState.research={1:10};
  const ordered=ctx.test.regularSides(),pairFight=ctx.test.battle(ordered,12345);
  const expected=[[214.8,202.8,214.8,178.8],[217.2,202.8,214.8,180],[219.6,202.8,214.8,181.2]];
  for(const [i,u] of ordered[0].entries()){
   assert.equal(u.campRate,10);assert.equal(u.speedBonus,true);
   const s=u.statSteps;
   assert.deepEqual(Array.from(s.fixed),[179+2*i,169,179,149+i]);
   assert.deepEqual(Array.from(s.rates),[20,20,20,20]);
   for(let k=0;k<4;k++)assert.ok(Math.abs(u.stats[k]-expected[i][k])<.00001,`order of bonuses ${i}/${k}: ${u.stats[k]} != ${expected[i][k]}`);
   const attr=pairFight.events[0].attributes.find(r=>r.side===0&&r.name==='我·'+u.name);
   assert.deepEqual(Array.from(attr.base),s.base);assert.deepEqual(Array.from(attr.after),s.final);
   for(const evt of pairFight.events.slice(0,2))assert.equal(evt.initiative.find(r=>!r.side&&r.name===u.name).speed,u.stats[3]);
  }
  const orderedHtml=ctx.test.report(pairFight,12345);
  assert.ok(orderedHtml.includes('159 → 179 → <b>214.8</b>'));
  assert.ok(orderedHtml.includes('雄杰 +20 点<br>阵营 +10%、枪锐 +10%（合计 +20%）'));
  assert.ok(orderedHtml.includes('兵机 +10 点<br>阵营 +10%、兵种匹配 +10%（合计 +20%）'));
  const techText=html=>html.split('【技术加成】')[1].split('【建筑加成】')[0].replace(/<[^>]*>/g,'');
  for(const [name,stat,n] of [['雄杰','武力',20],['兵机','先攻',10],['韬锋','统率',10],['卓策','智力',10]])assert(techText(orderedHtml).includes(`【${name}】效果生效，我方所有武将${stat}增加${n}。`));
  for(const [arm,name] of [[1,'枪锐'],[2,'骁腾'],[3,'盾坚'],[4,'弦惊']]){
   ctx.armyRules.troops[1000].arm=arm;ctx.poolState.research={[arm]:3};
   const tech=()=>techText(ctx.test.report(ctx.test.battle(ctx.test.regularSides(),56),56));
   for(const h of fixtureHeroes)h.arms=[arm];
   const lines=tech();for(const stat of ['武力','统率','智力'])assert(lines.includes(`【${name}】效果生效，【${ctx.armName[arm]}系】队伍武将${stat}提高3%。`));
   assert(!lines.includes('先攻提高3%'));assert(lines.includes('未研究全体属性技术'));
   fixtureHeroes[0].arms=[];assert(tech().includes(`【${name}】仅 2/3`));
   fixtureHeroes[0].arms=[arm];ctx.poolState.research={};assert(tech().includes(`【${name}】尚未研究`));
  }
  ctx.armyRules.troops[1000].arm=1;for(const h of fixtureHeroes)h.arms=[1];
  console.log('PASS: named global and family tech, inactive and unresearched');
  assert.ok(!orderedHtml.includes('NaN'));
  ctx.statBonuses=pool=>pool===ctx.poolState?{'先攻':20}:savedBonus(pool);ctx.poolState.research={};
  const speed=fixtureHeroes[0].byQuality[0].stats[3],original=speed.slice();
  try{
   speed[2]=0;
   for(const [base,expectedSpeed] of [[138.18,189.82],[158.18,213.82],[178.18,237.82],[203.4,268.08],[243.4,316.08],[115.5,162.6],[155.5,210.6]]){
    speed[1]=base;
    const sides=ctx.test.regularSides();assert.equal(sides[0][0].stats[3],expectedSpeed);
    const result=ctx.test.battle(sides,42);
    assert.equal(result.events[1].initiative.find(u=>u.side===0&&u.name===fixtureHeroes[0].name).speed,expectedSpeed);
    assert.equal(result.events[0].attributes[0].after[3],expectedSpeed);
   }
  }finally{speed.splice(0,speed.length,...original)}
  ctx.armyRules.troops[4000]={arm:4};team.troop=4000;ctx.poolState.research={4:10};
  for(const h of fixtureHeroes)h.arms=[4];
  try{
   const sides=ctx.test.regularSides();assert.deepEqual(Array.from(sides[0][0].stats),[202.8,202.8,214.8,190.8]);
   const text=techText(ctx.test.report(ctx.test.battle(sides,1),1));
   assert.equal((text.match(/额外增加10。/g)||[]).length,3);assert.equal((text.match(/提高10%。/g)||[]).length,3);
  }
  finally{team.troop=1000;delete ctx.armyRules.troops[4000]}
  assert.ok(!orderedHtml.includes('起始值已包含适用的等级、加点、装备和科技'));
 }finally{
  ctx.statBonuses=savedBonus;ctx.poolState.research={};
  fixtureHeroes.forEach((h,i)=>{h.camp=savedCamps[i];h.arms=[1]});
 }
 console.log('PASS: fixed first, additive rates, seven initiative samples, bow bonus and reporting');
 ctx.poolState.teams.push({...team,members:[10217]});
 {
  const change=(dataset,value,id='',j=0)=>$(id==='foeLevel'?'foePreview':'drill').onchange({stopPropagation(){},target:{dataset,value:String(value),id,checkValidity:()=>true,closest:()=>({dataset:{duelSlot:String(j)}})}});
  const tab=(id,dataset)=>$(id).onclick({target:{closest:()=>({dataset})}});
  change({hp:'1'},3123);change({morale:'foe'},48);change({},37,'foeLevel');
  $('relayAddAlly').onclick();change({hp:'0'},2391);change({morale:'1'},27);
  $('relayAdd').onclick();assert.match($('foePreview').innerHTML,/id="foeLevel"[^>]*value="40"/);
  change({hp:'1'},4011);change({morale:'foe'},91);change({},47,'foeLevel');
  ctx.test.switchMember(ctx.test.decks[1],0,10217);
  const draft=ctx.test.decks[1];draft.team.config.training[10217]={tier:4,stars:0,points:[19,0,0,0]};draft.commit();
  $('relayAdd').onclick();change({hp:'1'},127);change({morale:'foe'},55);
  assert.equal($('relayAdd').disabled,true);assert.equal($('relayAddAlly').disabled,true);
  const lineup=ctx.test.relayMatch().teams;
  assert.deepEqual(Array.from(lineup[0],t=>[t[0].hp,t[0].opening.morale??100]),[[5000,100],[2391,27]]);
  assert.deepEqual(Array.from(lineup[1],t=>[t[0].hp,t[0].opening.morale,t[0].opening.level,t[0].id,t[1].hp]),[[3123,48,37,10101,5000],[4011,91,47,10217,5000],[127,55,40,10101,5000]]);
  assert.equal(lineup[1][1][0].statSteps.base[0],126+46+19);
  tab('foeTabs',{team:'1'});assert.match($('foePreview').innerHTML,/id="foeLevel"[^>]*value="47"/);assert.match($('foePreview').innerHTML,/value="4011"/);
  tab('foeTabs',{remove:'1'});assert.equal(ctx.test.relayMatch().teams[1][1][0].hp,127);
  tab('foeTabs',{remove:'1'});tab('allyTabs',{remove:'1'});
  assert.equal($('relayOn'),null);assert.equal($('relayRule').value,'timeout');assert.equal($('relayDeath').value,30);
  $('fightNow').onclick();assert.ok($('drillReport').innerHTML.includes('多队接战 · 1 队对 1 队'));
  assert.match($('foePreview').innerHTML,/id="foeLevel"[^>]*value="37"/);assert.equal(ctx.test.regularSides()[1][0].hp,3123);
  state.individual={};state.morale={};state.enemy.level=40;
  console.log('PASS: always-on relay, independent editing, tab switching and reserve removal');
 }
 Object.assign(state.relay,{ally:1,limit:2,death:30});state.hp=50000;
 $('relayAdd').onclick();$('relayAdd').onclick();$('relayAdd').onclick();
 const match=ctx.test.relayMatch();assert.equal(match.teams[0].length,2);assert.equal(match.teams[1].length,3);
 {
  // 固定截图中第一场的结果，第二场走真实战斗，检查实际进战兵力而非仅检查显示。
  const fixture=structuredClone(match),survivors=[5781,6771,6955];
  for(const u of fixture.teams[1][0])u.hp=u.max=9500;
  const {battle,setBattle,runRelay,relayWing}=ctx.test;
  setBattle((sides,seed)=>{
   if(seed!==12345)return battle(sides,seed);
   sides[0].forEach(u=>u.hp=0);
   sides[1].forEach((u,i)=>{u.hp=survivors[i];u.morale={name:'战意高昂',n:100}});
   return {all:sides.flat(),outcome:'我方战败'};
  });
  try{
   const [a,b]=runRelay(fixture,12345).logs;
   const x=a.losses[1];assert.deepEqual([x.start,x.hp,x.wounded,x.dead],[28500,19507,6294,2699]);
   assert.equal(b.result.events[0].left[1],25801);assert.equal(b.restored[1],6294);
   assert.deepEqual(Array.from(b.result.all.filter(u=>u.side),u=>u.max),[8384,8681,8736]);
   assert.ok(relayWing(a,1).includes('19507/28500'));
   assert.ok(relayWing(a,1).includes('死兵 2699'));assert.ok(relayWing(b,1).includes('/25801</b>'));
   console.log('PASS: 28500 - 2699 dead = 19507 survivors + 6294 wounded = 25801 next battle');
  }finally{setBattle(battle)}
 }
 const replay=ctx.test.runRelay(match,12345);assert.equal(replay.outcome,'超时平局');assert.equal(replay.count,2);
 for(let i=0;i<2;i++){
  const a=replay.logs[0].losses[i];assert.ok(a.wounded>0&&a.dead>0);
  assert.equal(replay.logs[1].result.events[0].left[i],a.start-a.dead);
  assert.equal(replay.logs[1].restored[i],a.wounded);
  assert.equal(replay.loss[i],150000-replay.logs[1].losses[i].hp);
 }
  for(const winningSide of [0,1])for(const death of [0,30,100]){
   const duel=structuredClone(match),other=1-winningSide;duel.death=death;
   const champions=duel.teams[winningSide][0];
   champions.forEach((u,i)=>{u.hp=u.max=40000+i*1000;u.stats[3]=80});
   duel.teams[other].forEach((squad,k)=>squad.forEach(u=>{u.hp=u.max=1300+k*100;u.stats[3]=160}));
   const run=ctx.test.runRelay(duel,98);
   assert.equal(run.count,duel.teams[other].length);
   const ready=champions.map(u=>u.hp);
   for(const [k,log] of run.logs.entries()){
    assert.equal(log.loser,other);assert.equal(log.index[winningSide],0);
    assert.equal(log.result.events[0].left[other],duel.teams[other][k].reduce((n,u)=>n+u.hp,0));
    const loss=log.losses[winningSide];assert.ok(loss.hp<loss.start);
    assert.equal(loss.start,loss.hp+loss.wounded+loss.dead);
    if(k){
     const prev=run.logs[k-1].losses[winningSide];
     assert.equal(log.result.events[0].left[winningSide],prev.hp+prev.wounded);
     assert.equal(log.restored[winningSide],prev.wounded);
    }
    log.result.all.filter(u=>u.side===winningSide).forEach((u,i)=>{
     assert.equal(u.max,ready[i]);ready[i]-=Math.round((u.max-u.hp)*death/100);
    });
   }
   const last=run.logs.at(-1).losses[winningSide];
   assert.equal(run.loss[winningSide],123000-last.hp);
   assert.deepEqual(ctx.test.runRelay(duel,98,false).loss,run.loss);
  }
  for(const death of [30,100]){
   const duel=structuredClone(match);duel.death=death;
   const first=duel.teams[0][0][0];first.hp=first.max=100;
   for(const u of duel.teams[0][0]){u.stats[3]=80;u.front=u===first}
   for(const squad of duel.teams[1])for(const u of squad){u.stats[3]=160;u.hp=u.max=1300}
   const [a,b]=ctx.test.runRelay(duel,98).logs;
   assert.equal(a.loser,1);assert.equal(a.result.all[0].hp,0);
   const returned=b.result.all.find(u=>!u.side&&u.j===first.j);
   assert.equal(returned?.max??0,100-death);
   assert.equal(b.result.events[0].left[0],a.losses[0].start-a.losses[0].dead);
  }
  console.log('PASS: both winners recover wounded, fresh reserves, defeated units, 0/30/100% mortality');
  const savedMorale=state.morale;state.morale={[state.ally]:0,foe:0};
  state.relay.mode='exercise';state.relay.death=0;state.seed=12345;$('drillSeed').oninput();
  const exercise=ctx.test.runRelay(ctx.test.relayMatch(),state.seed);assert.equal(exercise.logs[3].reason.includes('溃败'),true);
  assert.equal(exercise.logs[3].loser,0);assert.equal(exercise.logs[3].number,4);
  assert.equal(exercise.logs[3].result.outcome,'八回合平局');assert.equal(exercise.logs[4].result.all.filter(u=>!u.side).length,1);
  $('fightNow').onclick();
  const history=$('drillReport').innerHTML;
  assert.ok(history.includes('八回合平局（判定前）')&&history.includes('军演判我方溃败'));
  assert.ok(!history.includes('出战顺序')&&history.includes('relayOutcome loss')&&history.includes('relayOutcome draw'));
  assert.ok(history.indexOf('第 4 场')<history.indexOf('第 1 场'));
  assert.ok(!history.includes('下场入场')&&history.includes('含恢复伤兵'));
  assert.ok(history.includes(`${exercise.logs[0].losses[0].hp}/150000</b>`));
  state.morale=savedMorale;state.relay.mode='timeout';state.relay.death=30;$('drillSeed').oninput();
 const weak=structuredClone(match);for(const squad of weak.teams[1])for(const u of squad)u.hp=u.max=1;
  const win=ctx.test.runRelay(weak,12345);assert.equal(win.count,3);assert.equal(win.outcome,'我方胜利');assert.equal(win.loss[1],9);
  weak.teams[1][1][0].id=10217;
  const rounds=ctx.test.runRelay(weak,12345).logs;
  assert.deepEqual(Array.from(rounds,l=>(ctx.test.report(l.result,l.seed).match(/data-report-bond="33002"/g)||[]).length),[2,1,2]);
 $('fightNow').onclick();assert.ok($('drillReport').innerHTML.includes('超时平局'));
 const firstRelaySeed=state.seed,firstRelayReport=$('drillReport').innerHTML;
 $('fightNow').onclick();assert.notEqual(state.seed,firstRelaySeed);assert.equal(+$('drillSeed').value,state.seed);
 const repeated=$('drillReport').innerHTML;
 assert.ok(repeated.includes('第 1 场 · 我方 1 队 对 敌方 1 队'));
 assert.ok(repeated.includes('战前 <small><span class="ally">我 150000</span> · <span class="foe">敌 150000</span></small>'));
 assert.ok(repeated.includes(`种子 ${state.seed}`));
 state.seed=firstRelaySeed;$('drillSeed').oninput();$('fightNow').onclick();assert.equal($('drillReport').innerHTML,firstRelayReport);
 await $('fightBatch').onclick();assert.equal(getRows().pop().length,100);
 ctx.poolState.teams.pop();Object.assign(state.relay,{ally:-1,enemies:[]});state.hp=5000;
 console.log('PASS: 2 vs 3, wounded recovery, timeouts, reserve advance and relay batch');
 $('drillSeed').oninput();$('fightNow').onclick();const firstNormalSeed=state.seed;
 $('fightNow').onclick();assert.notEqual(state.seed,firstNormalSeed);assert.ok($('drillReport').innerHTML.includes(`种子 ${state.seed}`));
 $('drillSeed').oninput();state.seed=firstNormalSeed;
 const trio=ctx.test.regularSides();
  const initialStats=trio.map(group=>group.map(u=>u.stats.slice()));
  const combat=ctx.test.battle(trio,12345);
  for(const [i,group] of trio.entries())for(const [j,u] of group.entries()){
   assert.deepEqual(u.stats,initialStats[i][j]);assert.deepEqual(u.stats,u.statSteps.final);assert.equal(u.campRate,10);
  }
 for(const event of combat.events){
  assert.equal(event.initiative.length,new Set(event.initiative.map(r=>r.side+':'+r.name)).size);
  for(const side of [0,1]){const seq=Array.from(event.initiative).filter(r=>r.side===side).map(r=>r.speed);assert.deepEqual(seq,[...seq].sort((a,b)=>b-a))}
 }
 const details=ctx.test.report(combat,12345);assert.match(details,/四维 \+10%/);assert.match(details,/阵营 \+10%/);assert.match(details,/出手顺序<strong>【判断结果】/);assert.match(details,/先手概率/);
 for(const gap of [0,20,40,41]){
  const duel=ctx.test.regularSides().map(team=>team.slice(0,1));duel[0][0].stats[3]=100;duel[1][0].stats[3]=100+gap;
  const firstPick=ctx.test.battle(duel,12345).events[0].initiative[0];
  if(gap===41){assert.equal(firstPick.side,1);assert.match(firstPick.reason,/必先手/)}else assert.match(firstPick.reason,/先手概率/);
 }
 console.log('PASS: four attributes, stable friendly ties, action order details');
 const pair=ctx.test.regularSides();
 for(const u of pair.flat()){u.id=11111;u.hp=u.max=50000;u.skills=[null,null,null]}
 const attacker=pair[0][0];attacker.id=10214;
 attacker.skills[0]={name:'群攻',type:'主动',chance:100,desc:'敌方全体1次智力攻击（伤害率20%）'};
 attacker.skills[1]={name:'准备治疗',type:'主动',chance:100,desc:'准备1回合，我方全体恢复率20%'};
 const simulated=ctx.test.battle(pair,8);
 assert.equal(attacker.actions[0].count,8);assert.equal(attacker.actions[1].count,4);
 assert.equal(attacker.inflicted.silence,24);assert.ok(attacker.actions[1].heals>0);
 for(const u of simulated.all){
  assert.equal(u.max-u.hp,u.received-u.recovered);
  for(const k of ['damage','heals'])assert.equal(u[k],u.actions.reduce((n,a)=>n+a[k],0));
 }
 const rendered=ctx.test.report(simulated,8);assert.equal((rendered.match(/class="statGroup"/g)||[]).length,7);assert.ok(rendered.includes('准备治疗</b><span>4 次'));
 console.log('PASS: seven groups, multi-target activation, preparation, healing, control and accounting');
 for(const s of [1,12345,999999999]){const seeds=batchSeeds(s);assert.equal(seeds[0],s);assert.equal(new Set(seeds).size,100);assert.ok(seeds.every(x=>x>=1&&x<=999999999));assert.deepEqual(seeds,batchSeeds(s))}
 state.individual={'0:0:0':4600,'1:0:2':4900};state.seed=12345;$('drillSeed').oninput();
 const first=state.seed,original=JSON.stringify(state);
 await $('fightBatch').onclick();const html=$('drillReport').innerHTML;assert.equal(JSON.stringify(state),original);
 const rows=getRows()[0];assert.equal(rows.length,100);
 const counts={'我方胜利':0,'我方战败':0,'超时平局':0};
 for(const r of rows){state.seed=r.seed;$('fightNow').onclick();const one=$('drillReport').innerHTML;assert.ok(one.includes('<h2>'+r.outcome+'</h2>'));counts[r.outcome]++;const remain=one.match(/剩余兵力\s+我 (\d+)\s+\/\s+敌 (\d+)/);assert.deepEqual(r.loss,[14600-Number(remain[1]),14900-Number(remain[2])])}
 for(const n of Object.values(counts))assert.ok(html.includes(n+'%（'+n+' 场）'));
 for(const side of [0,1]){const ns=rows.map(r=>r.loss[side]).sort((a,b)=>a-b);assert.ok(html.includes('<td>'+ns[0]+'<br>'));assert.ok(html.includes('<td>'+ns.at(-1)+'<br>'));assert.ok(html.includes('<td>'+(ns.reduce((x,y)=>x+y)/100).toFixed(2)+'</td>'))}
 state.seed=first;await $('fightBatch').onclick();assert.equal($('drillReport').innerHTML,html);
 const variant={...team,slots:team.members.map(()=>({items:[0,0]}))};ctx.poolState.kitLibrary={};const c={mode:'duel',seed:first,hp:50000,sides:[variant,structuredClone(variant)]};ctx.test.set(c);
 await $('compareBatch').onclick();assert.ok($('compareResult').innerHTML.includes('平局率 100%'));$('compareRun').onclick();assert.ok($('compareResult').innerHTML.includes('逐回合战报'));
 c.mode='enemy';c.hp=4500;await $('compareBatch').onclick();assert.deepEqual(getRows().at(-1),getRows().at(-2));assert.equal(ctx.test.comparisonMatches()[0].sides[1][2].hp,4500);
 state.npc={name:'NPC',land:[],id:123,shape:15503,troop:1000,units:[{id:10102,npcId:22,slot:1,name:'test',stats:[50,70,50,100],items:[],hp:123}]};
 assert.equal(ctx.test.comparisonMatches()[1].sides[1][0].hp,123);await $('compareBatch').onclick();assert.deepEqual(getRows().at(-1),getRows().at(-2));assert.ok($('compareResult').innerHTML.includes('方案 B胜率 100%'));await $('fightBatch').onclick();assert.ok($('drillReport').innerHTML.includes('我方胜率 100%'));
 let t=0;ctx.performance={now:()=>t+=20};const pending=$('fightBatch').onclick();$('fightNow').onclick();const single=$('drillReport').innerHTML;await pending;assert.equal($('drillReport').innerHTML,single);assert.ok(single.includes('逐回合战报'));
 console.log('PASS: 100 single reports vs batch, aggregate stats, reproducibility, A/B duel, shared enemy, NPC HP, interruption',counts);
}
main().catch(e=>{console.error(e);process.exitCode=1});
