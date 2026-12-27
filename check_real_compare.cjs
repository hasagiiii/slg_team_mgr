'use strict';
const assert=require('node:assert/strict');
const ctx=require('./check_drill_batch.cjs');
const before=JSON.stringify([ctx.poolState,ctx.test.state]);
const sides=[0,1].map(side=>({shape:15503,troop:1000,morale:100-side,heroes:[10101,10102,10103].map((id,j)=>({id,level:40,troops:8100+side*100+j}))}));
const original=JSON.stringify(sides);
const preview=ctx.window.reportDeckUI.render(sides[0],0,j=>`兵力 ${sides[0].heroes[j].troops}`);
assert.equal((preview.deck.match(/class="soldier"/g)||[]).length,3);
assert.match(preview.deck,/兵力 8102/);
assert.match(preview.deck,/data-report-points="10101"[^>]*>待加点 40/);
assert.match(preview.deck,/class="deckBonuses"/);
assert.doesNotMatch(preview.deck,/data-leave|data-scan-kit|data-train-points|data-join/);
assert.equal((preview.bonuses.fields.match(/data-research=/g)||[]).length,12);
assert.equal(JSON.stringify(sides),original);
const sim=ctx.window.simulateRealReport(sides,19);
assert.equal(sim.units.length,6);
assert.deepEqual([...sim.units].map(v=>v.max),[8100,8101,8102,8200,8201,8202]);
assert(sim.rounds>=1&&sim.rounds<=8);
assert.equal(JSON.stringify([ctx.poolState,ctx.test.state]),before);
console.log('PASS: independent battle replay, individual HP and no edits to saved teams');

// Drive the calibration form's actual selection, refresh, replay and save handlers.
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('real-reports.js','utf8');
const lab=source.slice(source.indexOf(' function kitSkills('),source.indexOf(' function observed('))+
 source.slice(source.indexOf(' function researchEditor('),source.indexOf(' function reviewSkills('));
const wings=['attack','defense'];
const inferred=Object.fromEntries(wings.map((key,i)=>[key,{...sides[i],research:{65093:10,1:5,totem魏:i?4:10},
 heroes:sides[i].heroes.map(h=>({...h,name:ctx.byHero.get(h.id).name,items:[],itemLevels:{},tactics:[],heroKit:{}}))}]));
delete inferred.defense.research[65093];
const originalInference=JSON.stringify(inferred);
async function run(){
 const controls=new Map(),$=id=>controls.get(id)??controls.set(id,node()).get(id);
 function node(){
  const children=new Map();
  return {dataset:{},classList:{toggle(){}},focus(){},replaceChildren(){},scrollIntoView(){},
   querySelector(s){return children.get(s)??children.set(s,node()).get(s)},querySelectorAll(){return []}};
 }
 const form=$('rrSim'),params={mine:0,shape0:15503,shape1:15503,troop0:1000,troop1:1000,morale0:100,morale1:99,seed:31};
 form.elements={namedItem:$};form.reportValidity=form.checkValidity=()=>true;
 const select=(i,key)=>$('rrSide'+i).querySelector('.foeBonuses').querySelector(`[data-research="${key}"]`);
 for(const i of [0,1]){
  const tech=$('rrSide'+i).querySelector('.foeBonuses');
  tech.querySelectorAll=()=>Array.from(tech.querySelector('.foeBonusFields').innerHTML.matchAll(/data-research="([^"]+)"/g),([,key])=>{
   const field=select(i,key);field.dataset.research=key;field.add=option=>field.unknown=option.text;return field;
  });
 }
 const change=(i,key,value)=>{
  const field=select(i,key);assert(!field.disabled);field.value=String(value);field.oninput({stopPropagation(){}});
 };
 let saved,replay,lineups;
 const r={inferred,calibration:{},id:'fixture'};
 const storage=new Map();
 const env={playerName:'fixture',localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  wings,$,num:String,esc:String,current:r,root:{hidden:false},armyRules:ctx.armyRules,heroesByName:new Map(ctx.heroes.map(h=>[h.name,h])),
  totemCamps:vm.runInNewContext('totemCamps',ctx),Option:class{constructor(text){this.text=text}},
  FormData:class{constructor(){return Object.entries(params)}},layoutPicker:()=>({read:()=>({}),save(){}}),
  handle:fn=>fn,openDrill(){},renderCompare(){},clearTimeout,setTimeout,structuredClone,heroGear:{items:{}},
  byHero:ctx.byHero,budget:ctx.budget,spent:ctx.spent,names:heroes=>heroes.map(h=>h.name).join('、'),
  api:async(action,{values})=>{assert.equal(action,'calibrate');saved=JSON.parse(JSON.stringify(values))},
  window:{realRuleDefs:[],reportDeckUI:{...ctx.window.reportDeckUI,bindReport(){}},
   simulateRealReport:(teams,seed)=>{lineups=teams;replay=ctx.window.simulateRealReport(teams,seed,{},[]);return replay}}};
 vm.runInNewContext(lab,env);env.bindLab(r);
 for(const i of [0,1])assert.equal($('rrSide'+i).querySelector('.foeBonuses').hidden,false,$('rrSide'+i).querySelector('.rrDeck').textContent);
 assert.equal(select(1,'totem魏').value,4);
 for(const i of [0,1]){
  assert.equal(select(i,'1').value,5);
  for(const key of ['2','3','4'])assert.equal(select(i,key).unknown,'本场不适用');
  for(const key of ['65092','totem群'])assert.equal(select(i,key).unknown,'未确认');
 }
 const troops=ctx.armyRules.troops,prior=troops[2000];
 const originalSpear=troops[1000],originalHalberd=troops[1001];
 try{
  troops[1000]={...originalSpear,name:'枪兵'};troops[1001]={...originalSpear,name:'枪戟兵'};
  const old={inferred,calibration:{troop0:1001},lines:[{event:{stat:'兵种',targetSide:'attack',value:'枪兵'}}]};
  assert.equal(env.initialTroop(old,'attack',0),1000);
  assert.equal(env.initialTroop({...old,lines:[]},'attack',0),1001);
  old.calibration.troopOverride0=1;
  assert.equal(env.initialTroop(old,'attack',0),1001);
  params.troop0=1001;form.oninput();
  await $('rrStore').onclick();assert.equal(saved.troopOverride0,1);
  const warning=$('rrSide0').querySelector('[data-troop-difference]');
  assert.equal(warning.hidden,false);assert.match(warning.querySelector('span').textContent,/采集为枪兵.*枪戟兵/);
  Object.defineProperty($('troop0'),'value',{set(v){params.troop0=+v},get(){return params.troop0}});
  warning.querySelector('button').onclick();assert.equal(warning.hidden,true);
  form.onsubmit({preventDefault(){}});
  assert.equal(replay.flow.find(e=>e.targetSide==='attack'&&e.stat==='兵种').value,'枪兵');
 }finally{
  troops[1000]=originalSpear;if(originalHalberd)troops[1001]=originalHalberd;else delete troops[1001];
 }
 try{
  troops[2000]={...troops[1000],arm:2,name:'骑兵'};
  params.troop0=2000;form.oninput();
  assert.equal(select(0,'2').unknown,'未确认');assert.equal(select(1,'2').unknown,'本场不适用');
  change(0,'2',7);params.troop0=1000;form.oninput();
  assert.equal(select(0,'2').value,7);assert.equal(select(0,'1').value,5);
  change(0,'2','');assert.equal(select(0,'2').unknown,'本场不适用');
 }finally{if(prior)troops[2000]=prior;else delete troops[2000]}
 assert.match(ctx.window.reportDeckUI.render({...sides[0],research:{}},0,()=>'' ).bonuses.summary,/枪锐 · 未确认/);
 assert.match(ctx.window.reportDeckUI.render({...sides[0],research:{1:0}},0,()=>'' ).bonuses.summary,/枪锐 · 未研究/);
 // A select may have a current value without a preceding input event (form restoration).
 params.mine=1;
 const points=()=>replay.flow.filter(e=>e.scope==='属性科技'&&['统率','智力'].includes(e.stat)).map(e=>[e.targetSide,e.skill,e.amount]);
 const checkTech=()=>{
  assert.deepEqual(Array.from(points()),[['attack','卓策',20],['defense','韬锋',20],['defense','卓策',20]]);
  for(const [stat,skill] of [['统率','韬锋'],['智力','卓策']]){
   const i=replay.flow.findIndex(e=>e.targetSide==='defense'&&e.scope==='属性科技'&&e.stat===stat);
   assert.equal(replay.flowViews[i].side,1);
   assert(replay.flowViews[i].html.replace(/<[^>]+>/g,'').includes(`【${skill}】效果生效，守方所有武将${stat}增加20。`));
  }
 };
 select(1,'65102').value='10';select(1,'65093').value='10';
 form.onsubmit({preventDefault(){}});checkTech();
 await $('rrStore').onclick();assert.equal(saved.tech1_65102,10);assert.equal(saved.tech1_65093,10);
 r.calibration=saved;env.bindLab(r);form.onsubmit({preventDefault(){}});checkTech();
 change(1,'65102',0);change(1,'65093',0);
 form.onsubmit({preventDefault(){}});assert.deepEqual(Array.from(points()),[['attack','卓策',20]]);
 change(1,'65102',10);change(1,'65093',10);
 form.onsubmit({preventDefault(){}});checkTech();
 change(1,'totem魏',0);change(1,'totem群',7);change(1,'65093',6);change(1,'1',8);change(1,'2',0);
 assert.equal(select(0,'totem魏').value,10);assert.equal(select(0,'65093').value,10);
 assert.match($('rrSide1').querySelector('.foeBonuses').querySelector('summary small').textContent,/智力 \+12.*群 7级/);
 form.onsubmit({preventDefault(){}});
 assert(replay.flow.some(e=>e.targetSide==='defense'&&e.stat==='群图腾'&&e.boost===8.4));
 assert(!replay.flow.some(e=>e.targetSide==='defense'&&e.stat==='魏图腾'));
 assert(replay.flow.some(e=>e.targetSide==='attack'&&e.stat==='魏图腾'&&e.boost===12));
 await $('rrStore').onclick();assert.equal(saved.tech1_2,0);assert.equal(saved.totem1_0,0);
 assert(Object.keys(saved).every(k=>/^[A-Za-z][A-Za-z0-9_]{0,55}$/.test(k)));
 r.calibration=saved;env.bindLab(r);
 assert.equal(select(1,'totem魏').value,0);assert.equal(select(1,'totem群').value,7);
 assert.equal(select(1,'65093').value,6);assert.equal(select(1,'1').value,8);
 change(1,'2','');change(1,'65093','');await $('rrStore').onclick();
 assert(!('tech1_2' in saved)&&!('tech1_65093' in saved));
 const deck=$('rrSide1').querySelector('.rrDeck');
 const star=$('u10stars');star.options=[];star.add=opt=>star.options.push(opt);
 params.u10stars=-1;form.oninput();
 env.openTraining=(hero,button,draft)=>{
  assert.equal(hero.id,10101);
  draft.team.config.training[hero.id].points=[30,0,10,0];draft.commit(draft.team);
 };
 deck.onclick({target:{closest:()=>({dataset:{reportPoints:'10101'}})}});
 assert.match(deck.innerHTML,/手动加点 · 武\+30 · 智\+0 · 统\+10 · 先\+0/);
 assert.match(deck.innerHTML,/调整加点/);
 await $('rrStore').onclick();assert.equal(saved.u10pt0,30);assert.equal(saved.u10pt2,10);
 r.calibration=saved;env.bindLab(r);form.onsubmit({preventDefault(){}});
 assert.deepEqual(Array.from(lineups[1].heroes[0].points),[30,0,10,0]);
 assert.equal(lineups[0].heroes[0].points,undefined);
 const snapshot=ctx.window.reportDeckUI.snapshot(lineups[1]);
 assert.deepEqual(Array.from(snapshot.enemy.config.training[10101].points),[30,0,10,0]);
 assert.equal(star.value,'-1');
 r.calibration={...saved,u10pt0:31};env.bindLab(r);form.onsubmit({preventDefault(){}});
 assert.match($('rrCompared').textContent,/超出 1 点/);
 assert.match(deck.innerHTML,/请收回 1/);
 console.log('PASS: manual point allocation, remaining budget, mirror isolation, calibration and team snapshot');
 r.calibration=saved;
 env.bindLab(r);
 const attackDeck=$('rrSide0').querySelector('.rrDeck');
 assert.match(attackDeck.innerHTML,/data-rr-hp="u00hp"[^>]*value="8100"/);
 assert.match(deck.innerHTML,/data-rr-hp="u10hp"[^>]*value="8200"/);
 function editHP(i,n){
  const card=i?deck:attackDeck,html=card.innerHTML;
  const target={dataset:{rrHp:`u${i}0hp`},valueAsNumber:n,validity:{valid:n>=1&&n<=50000&&Number.isInteger(n)},closest:()=>card};
  card.querySelectorAll=s=>s==='[data-rr-hp]'?[target,{valueAsNumber:5000,validity:{valid:true}}]:[];
  form.oninput({target});assert.equal(card.innerHTML,html);
  assert.equal(card.querySelector('.deckActions small').textContent,target.validity.valid?'开场兵力 '+(n+5000):'请核对开场兵力');
  card.querySelectorAll=()=>[];
  form.onsubmit({preventDefault(){}});
 }
 for(const n of [0,50001,1.5,NaN]){editHP(0,n);assert.match($('rrCompared').textContent,/开场兵力须为/)}
 editHP(0,1);editHP(1,50000);
 assert.deepEqual(Array.from(replay.units,u=>u.max),[1,8101,8102,50000,8201,8202]);
 editHP(0,7654);editHP(1,8765);form.oninput();
 assert.match(deck.innerHTML,/data-rr-hp="u10hp"[^>]*value="8765"/);
 await $('rrStore').onclick();assert.equal(saved.u00hp,7654);assert.equal(saved.u10hp,8765);
 r.calibration=saved;env.bindLab(r);form.onsubmit({preventDefault(){}});
 assert.deepEqual(Array.from(ctx.window.reportDeckUI.snapshot(lineups[1]).hp),[8765,8201,8202]);
 console.log('PASS: troop input, totals, range validation, replay, calibration and snapshot');
 const priorHit=ctx.document.elementFromPoint,priorLayout=env.layoutPicker;
 env.layoutPicker=()=>({read:()=>({positions:[0,1,2]}),save(){}});
 env.bindLab(r);
 function drag(id,to,owner=deck){
  const btn={dataset:{viewHero:String(id)},setPointerCapture(){},closest:()=>btn};
  const slot={dataset:{duelSlot:String(to)},contains:()=>false,classList:{add(){},remove(){}}};
  deck.contains=el=>el===btn||el===slot&&owner===deck;
  ctx.document.elementFromPoint=()=>({closest:()=>slot});
  const e={target:btn,isPrimary:true,pointerId:1,clientX:0,clientY:0};
  deck.onpointerdown(e);deck.onpointerup({...e,clientX:100});
  form.onsubmit({preventDefault(){}});
 }
 drag(10101,1,attackDeck);
 assert.equal(lineups[1].heroes[0].id,10101);
 drag(10101,2);
 assert.deepEqual(Array.from(lineups[1].positions),[2,1,0]);
 assert.deepEqual(Array.from(lineups[1].heroes,h=>h.troops),[8202,8201,8765]);
 assert.deepEqual(Array.from(lineups[1].heroes[2].points),[30,0,10,0]);
 assert.deepEqual(Array.from(lineups[0].heroes,h=>h.troops),[7654,8101,8102]);
 assert.match(deck.innerHTML,/data-rr-hp="u12hp".*?data-rr-hp="u10hp"/s);
 assert.match(deck.innerHTML,/data-rr-scan="10101"/);
 env.kitStats=['武力','智力','统率','先攻','攻城'];env.kitGrades={4:'橙'};
 env.heroGear.items={11:{kind:'weapon',name:'剑',quality:4,pools:[[31],[]]},12:{kind:'mount',name:'马',quality:4,pools:[[],[]]}};
 for(const key of ['u10weapon','u10mount']){
  const select=$(key);select.querySelector=()=>null;select.add=()=>{};
  Object.defineProperty(select,'value',{set(v){params[key]=+v}});
 }
 const scanSource=fs.readFileSync('kit-scan.js','utf8');
 const scan={box:{close(){scan.closed=true}},notice(){},message:assert.fail,byHero:ctx.byHero,heroGear:env.heroGear};
 vm.runInNewContext(scanSource.slice(scanSource.indexOf('async function equipTarget('),scanSource.indexOf("$('scanCommit').onclick=")),scan);
 env.window.scanHeroKit=(id,draft)=>{scan.target={id,draft}};
 deck.onclick({target:{closest:()=>({dataset:{rrScan:'10101'},closest:()=>({dataset:{slot:'2'}})})}});
 const weapon={id:11,skills:[31,null],stats:{武力:1234}},mount={id:12,skills:[null,null],stats:{先攻:345}};
 scan.rows=[{checked:true,piece:weapon},{checked:true,piece:mount}];
 await scan.equipTarget();assert(scan.closed);
 scan.rows=[{checked:false,piece:weapon},{checked:true,piece:{...mount,stats:{统率:765}}}];
 await scan.equipTarget();
 const priorSaved=saved;
 await $('rrStore').onclick();
 assert.match(env.equipmentFields(inferred.defense,1,saved),/value="-1" selected>图片识别 · 剑/);
 for(const cache of [env.loadDraft(r),null]){
  r.calibration=cache?{}:saved;env.bindLab(r,cache);form.onsubmit({preventDefault(){}});
  assert.deepEqual(Array.from(ctx.window.reportDeckUI.snapshot(lineups[1]).enemy.members),[10103,10102,10101]);
  const kit=ctx.window.reportDeckUI.snapshot(lineups[1]).enemy.config.heroKit[10101];
  assert.deepEqual(kit.weapon,weapon);assert.deepEqual(kit.mount.stats,{统率:765});
  assert.equal(lineups[0].heroes[0].heroKit.weapon,undefined);
 }
 delete params.u10weapon;delete params.u10mount;env.heroGear.items={};
 console.log('PASS: scanned gear after reorder, partial replacement, snapshot and calibration');
 ctx.document.elementFromPoint=priorHit;env.layoutPicker=priorLayout;
 r.calibration=saved=priorSaved;env.bindLab(r);form.oninput();
 console.log('PASS: same-side drag, formation, HP, training, draft and calibration restore');
 const pool=ctx.poolState,drill=ctx.test.state;
 pool.teams.push({...pool.teams[0],members:[null,10103,10101],positions:[2,0,1]}, {...pool.teams[0],members:[]});
 pool.training={10103:{tier:4,stars:2,points:[0,15,0,0]}};
 drill.individual['0:1:1']=7143;drill.individual['0:1:2']=7620;drill.morale[1]=88;
 const initial=JSON.stringify([pool,drill]);
 const html=env.compareForm(r);
 assert.match(html,/进攻方选择我的配队/);assert.match(html,/防守方选择我的配队/);
 assert.equal((html.match(/第 2 队 · hero10103、hero10101/g)||[]).length,2);
 assert.doesNotMatch(html,/第 3 队/);
 const copy=ctx.window.reportDeckUI.personalReportLineup(1);
 assert.deepEqual(Array.from(copy.positions),[0,1,2]);
 assert.deepEqual(Array.from(copy.heroes,h=>h.troops),[7143,7620]);assert.equal(copy.morale,88);
 assert.deepEqual(Array.from(copy.heroes[0].points),[0,15,0,0]);
 env.bindLab(r);
 function choose(i,value){
  const picker=$('rrSide'+i).querySelector('[data-rr-source]');
  picker.value=value;picker.onchange();assert.equal(picker.value,value,$('rrSaved').textContent);
  form.onsubmit({preventDefault(){}});
 }
 choose(0,'1');assert.equal(lineups[0].heroes.length,2);assert.equal(lineups[1].heroes.length,3);
 choose(1,'1');assert.equal(replay.units.length,4);
 assert.equal(lineups[1].heroes[0].troops,7143);editHP(0,4123);
 assert.deepEqual(Array.from(lineups[1].heroes[0].points),[0,15,0,0]);
 change(0,'1',9);assert.notEqual(select(1,'1').value,9);
 await $('rrStore').onclick();assert.equal(saved.u10pt0,30);assert.notEqual(saved.tech0_1,9);assert.equal(saved.u00hp,7654);
 choose(1,'');assert.equal(lineups[1].heroes.length,3);assert.equal(lineups[1].heroes[0].points[0],30);
 choose(0,'');assert.equal(replay.units.length,6);assert.equal(select(0,'1').value,5);
 assert.equal(lineups[0].heroes[0].troops,7654);assert.equal(lineups[1].heroes[0].troops,8765);
 choose(0,'1');assert.equal(select(0,'1').value,9);
 assert.equal(lineups[0].heroes[0].troops,4123);
 choose(1,'0');editHP(1,6001);
 const cache=env.loadDraft(r);
 assert(cache,$('rrDraftStatus').textContent);
 const reordered={...r,inferred:{attack:{sourceSlots:[2,0,1]},defense:{sourceSlots:[2,1,0]}}};
 const migrated=env.cardValues(reordered,{u00hp:8,u02hp:6,u10pt0:20,board0_cell0:44,board0_cell2:20});
 assert.deepEqual([migrated.u00hp,migrated.u01hp,migrated.u02hp,migrated.u12pt0,migrated.board0_cell0,migrated.board0_cell1],[6,8,undefined,20,20,44]);
 assert.deepEqual(env.cardValues(reordered,migrated),migrated);
 const changedOrder={...r,inferred:{attack:{sourceSlots:[2,0,1],previousSlots:[1,2,0]}}};
 const corrected=env.cardValues(changedOrder,{cardOrder0:1,u00hp:9,u01hp:7,u02hp:4,board0_cell1:32});
 assert.deepEqual([corrected.u00hp,corrected.u01hp,corrected.u02hp,corrected.board0_cell0],[7,4,9,32]);
 assert.deepEqual(env.cardValues(changedOrder,corrected),corrected);
 const oldCache=env.loadDraft(reordered);
 assert.equal(oldCache.values.u01hp,7654);
 assert.equal(oldCache.sources[0].drafts.find(([id])=>id==='1')[1].values.u00hp,4123);
 assert.equal(env.loadDraft({...r,id:'other'}),null);
 env.playerName='other';assert.equal(env.loadDraft(r),null);env.playerName='fixture';
 assert.match(env.compareForm(r,cache),/已恢复本机草稿/);
 const pickers=[0,1].map(i=>$('rrSide'+i).querySelector('[data-rr-source]'));
 for(const picker of pickers){picker.value='';picker.options=[{value:'0'},{value:'1'}]}
 env.bindLab(r,cache);form.onsubmit({preventDefault(){}});
 assert.deepEqual(pickers.map(p=>p.value),['1','0']);
 assert.equal(lineups[0].heroes[0].troops,4123);assert.equal(lineups[1].heroes[0].troops,6001);
 assert.equal(select(0,'1').value,9);
 choose(0,'');choose(1,'');
 assert.equal(lineups[0].heroes[0].troops,7654);assert.equal(lineups[1].heroes[0].troops,8765);
 assert.equal(lineups[1].heroes[0].points[0],30);
 storage.set(env.draftKey(r),'{bad');assert.equal(env.loadDraft(r),null);
 console.log('PASS: local drafts survive reload, isolate reports and accounts, restore original calibration');
 assert.equal(JSON.stringify([pool,drill]),initial);
 console.log('PASS: independent personal squads, empty slots, mirrored teams, calibration isolation and restore');
 assert.equal(JSON.stringify(inferred),originalInference);
 console.log('PASS: independent editable research, zero vs unknown, replay, calibration reload and original evidence');
}
run().catch(err=>{console.error(err);process.exitCode=1});
