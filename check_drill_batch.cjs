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
ctx.armyRules.statTech=['雄杰','卓策','韬锋','兵机'].map((name,i)=>({name,stat:['武力','智力','统率','先攻'][i]}));
ctx.document.addEventListener=ctx.window.addEventListener=()=>{};
ctx.byTactic=new Map(JSON.parse(fs.readFileSync('apk-1.0.7.0/tactics.json','utf8')).map(t=>[t.id,t]));
const poolCode=fs.readFileSync('pool.js','utf8');new vm.Script(poolCode);
ctx.armyRules.teamBonus=JSON.parse(fs.readFileSync('apk-1.0.7.0/team-bonus/rules.json','utf8'));
const bondStart=poolCode.indexOf('function matchBonds('),bondEnd=poolCode.indexOf('function teamBonuses(',bondStart);
assert(bondStart>=0&&bondEnd>bondStart);vm.runInNewContext(poolCode.slice(bondStart,bondEnd),ctx);
const totStart=poolCode.indexOf('const totemCamps='),totEnd=poolCode.indexOf('function researchPanel()',totStart);
assert.ok(totStart>=0&&totEnd>totStart);vm.runInNewContext(poolCode.slice(totStart,totEnd),ctx);
const code=fs.readFileSync('drill.js','utf8');
new vm.Script(code);
const end=code.lastIndexOf('})();');assert.ok(end>0);
vm.runInNewContext(code.slice(0,end)+`globalThis.test={state,battle,report,batchSeeds,regularSides,comparisonMatches,relayMatch,runRelay,set(c){comparison=c},getRows:()=>captured};const captured=[];const renderBatch=batchSummary;batchSummary=(m,rows)=>{captured.push(structuredClone(rows));return renderBatch(m,rows)};`+code.slice(end),ctx);
const {state,batchSeeds,getRows}=ctx.test;
async function main(){
 ctx.window.showDrill();
 assert.equal($('drill').hidden,false);assert.equal($('compareBoard').hidden,true);
 assert.ok($('allyPreview').innerHTML.includes('hero10101'));assert.ok($('foePreview').innerHTML.includes('data-duel-slot'));
 for(const id of ['drillReport','compareResult'])assert.equal(typeof $(id).onclick,'function');
 console.log('PASS: initialization, opening drill, both previews and report handlers');
 {
  const sides=ctx.test.regularSides();
  const ids=[[12001,14020,12202],[14510],[],[14020,14511],[12002],[12210]];
  sides.flat().forEach((u,i)=>{u.tactics=ids[i];u.stats[3]=[240,140,40,290,190,90][i]});
  sides[0][0].id=10001;
  const r=ctx.test.battle(sides,77),event=r.events[0];
  const expected=[3,0,4,1,5,2].flatMap(i=>ids[i].map(id=>[i>=3?'敌':'我',ctx.byTactic.get(id).name]));
  const lines=Array.from(event.lines).filter(x=>x.includes('战法'));
  assert.deepEqual(lines.map(x=>[x[0],x.match(/战法【(.*?)】/)[1]]),expected);
  assert.equal(lines.filter(x=>x.includes('触发战法')).length,2);
  assert(event.lines.indexOf(lines.at(-1))<event.lines.findIndex(x=>x.includes('触发【hit】')));
  assert.equal(r.all[4].tacticCount,0);assert.equal(r.all[0].tacticCount,1+r.events.slice(1).filter(x=>x.lines.some(l=>l.includes('触发战法【投鞭断流】'))).length);
  const passive=ctx.test.report(r,77).split('<section data-phase="0">')[1].split('</section>')[0];
  assert.deepEqual([...passive.matchAll(/data-report-tactic="\d+">【(.*?)】/g)].map(m=>m[1]),expected.map(x=>x[1]));
  assert(passive.lastIndexOf('troopReady')<passive.indexOf('data-report-tactic='));
  console.log('PASS: interleaved initiative, slot order, no fake triggers, tactics before treasures');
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
  const orange=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-orange.json','utf8'));
  ctx.treasureLevels=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-levels.json','utf8'));
  ctx.byItem=new Map([[11554,{id:11554,name:'战国策',grade:'紫',type:'主动'}]]);
  ctx.armyRules.treasureRules={orangeLevels:orange};
  ctx.poolState.items={11554:10};ctx.poolState.treasureQuality={11554:4};
  const start=poolCode.indexOf('function personalTreasureLevel('),stop=poolCode.indexOf('function qualityField(',start);
  assert(start>0&&stop>start);vm.runInNewContext(poolCode.slice(start,stop),ctx);
  const oldPair=ctx.gearPair;ctx.gearPair=()=>[11554,0];state.enemy.builds[0].items[0]=11554;
  const duel=ctx.test.regularSides().map(side=>side.slice(0,1)),book=duel[0][0].skills[1],enemyBook=duel[1][0].skills[1];
  assert.equal(book.chance,50);assert.match(book.desc,/335%/);assert.equal(enemyBook.chance,43);assert.match(enemyBook.desc,/250%/);
  for(const [u] of duel){u.id=8000;u.hp=u.max=50000;u.skills=[null,u.side?null:book,null]}
  book.chance=100;
  const play=controlled=>{const sides=structuredClone(duel);sides[1][0].disarm=controlled?8:0;return ctx.test.battle(sides,12345)};
  const unblocked=play(false);assert.equal(unblocked.all[0].actions[1].damage,0);assert.ok(play(true).all[0].actions[1].damage>0);
  assert.equal(unblocked.events[3].initiative.find(x=>!x.side).speed,Number((duel[0][0].stats[3]+13.4).toFixed(2)));
  ctx.armyRules.treasureRules.purpleLevels=JSON.parse(fs.readFileSync('apk-1.0.7.0/treasure-purple.json','utf8'));
  ctx.byItem.set(11511,{id:11511,name:'重型长槊',grade:'蓝',type:'被动'});
  ctx.poolState.items[11511]=10;ctx.gearPair=()=>[11511,0];state.enemy.builds[0].items[0]=11511;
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
  ctx.gearPair=oldPair;state.enemy.builds[0].items[0]=0;
  console.log('PASS: orange skill +13.4 initiative, controlled-only hit, enemy uses base quality');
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
 ctx.poolState.research={};console.log('PASS: targeted totem attack and defense, no unrelated bonus');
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
 const defenders=ctx.test.battle(ctx.test.regularSides(),12345);
 for(const row of defenders.events[0].attributes.filter(a=>a.side===1)){
  assert.equal(row.campRate,10,`${row.name} NPC three Wu`);
  assert.deepEqual(Array.from(row.after),[132,154,165,110]);
 }
 const npcHtml=ctx.test.report(defenders,12345);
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
 assert.ok(lines.lastIndexOf('触发战法')<lines.indexOf('触发【镇军印】'));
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
  ctx.statBonuses=()=>({'武力':20,'智力':10,'统率':10,'先攻':10});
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
   assert(!lines.includes('先攻提高3%'));assert(lines.includes('自定义敌队未套用玩家科技'));
   fixtureHeroes[0].arms=[];assert(tech().includes(`【${name}】仅 2/3`));
   fixtureHeroes[0].arms=[arm];ctx.poolState.research={};assert(tech().includes(`【${name}】尚未研究`));
  }
  ctx.armyRules.troops[1000].arm=1;for(const h of fixtureHeroes)h.arms=[1];
  console.log('PASS: named global and family tech, inactive and unresearched');
  assert.ok(!orderedHtml.includes('NaN'));
  ctx.statBonuses=()=>({'先攻':20});ctx.poolState.research={};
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
  const change=(dataset,value,id='',j=0)=>$('drill').onchange({target:{dataset,value:String(value),id,closest:()=>({dataset:{duelSlot:String(j)}})}});
  const tab=(id,dataset)=>$(id).onclick({target:{closest:()=>({dataset})}});
  change({hp:'1'},3123);change({morale:'foe'},48);change({},37,'foeLevel');
  $('relayAddAlly').onclick();change({hp:'0'},2391);change({morale:'1'},27);
  $('relayAdd').onclick();assert.match($('foePreview').innerHTML,/id="foeLevel"[^>]*value="40"/);
  change({hp:'1'},4011);change({morale:'foe'},91);change({},47,'foeLevel');
  change({field:'hero'},10217);change({point:'0'},19);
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
 const replay=ctx.test.runRelay(match,12345);assert.equal(replay.outcome,'超时平局');assert.equal(replay.count,2);
 for(let i=0;i<2;i++){
  const a=replay.logs[0].losses[i];assert.ok(a.wounded>0&&a.dead>0);
  assert.equal(replay.logs[1].restored[i],a.wounded);assert.equal(replay.logs[1].result.events[0].left[i],150000-a.dead);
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
    assert.equal(log.restored[other],0);
    assert.equal(log.result.events[0].left[other],duel.teams[other][k].reduce((n,u)=>n+u.hp,0));
    const loss=log.losses[winningSide];assert.ok(loss.hp<loss.start);
    assert.equal(loss.start,loss.hp+loss.wounded+loss.dead);
    assert.equal(loss.ready,loss.start-loss.dead);
    if(k){
     const prev=run.logs[k-1].losses[winningSide];
     assert.equal(log.result.events[0].left[winningSide],prev.start-prev.dead);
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
   assert.equal(b.result.events[0].left[0],100100-a.losses[0].dead);
  }
  console.log('PASS: home and away winners carry entry minus deaths, fresh reserves, defeated units, 0/30/100% mortality');
  const exercise=ctx.test.runRelay({...match,mode:'exercise',death:0},12345);assert.equal(exercise.logs[3].reason.includes('溃败'),true);
  assert.equal(exercise.logs[3].loser,0);assert.equal(exercise.logs[3].number,4);
  assert.equal(exercise.logs[3].result.outcome,'八回合平局');assert.equal(exercise.logs[4].result.all.filter(u=>!u.side).length,1);
  state.relay.mode='exercise';state.relay.death=0;$('fightNow').onclick();
  const history=$('drillReport').innerHTML;
  assert.ok(history.includes('八回合平局（判定前）')&&history.includes('军演判我方溃败'));
  assert.ok(!history.includes('出战顺序')&&history.includes('relayOutcome loss')&&history.includes('relayOutcome draw'));
  assert.ok(history.indexOf('第 4 场')<history.indexOf('第 1 场'));
  assert.ok(history.includes('下场入场 150000 − 0 = 150000'));
  state.relay.mode='timeout';state.relay.death=30;$('drillSeed').oninput();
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
 console.log('PASS: 2 vs 3, wounded/dead carry, timeouts, reserve advance and relay batch');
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
