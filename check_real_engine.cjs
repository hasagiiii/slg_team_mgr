'use strict';
const assert=require('node:assert/strict');
const ctx=require('./check_drill_batch.cjs');
const {window:w,test}=ctx;
const lineups=[0,1].map(side=>({shape:15503,troop:1000,morale:100-side,isMine:side===1,
 research:{'65092':3,'1':5},heroes:[10101,10102,10103].map((id,j)=>({id,level:40,troops:8000+100*side+j,
 stars:side?[5,2,null][j]:[0,1,4][j],points:[5,0,0,0],innateLevel:1,items:[],tactics:[],heroKit:{}}))}));
const defaults=Object.fromEntries(w.realRuleDefs.map(d=>[d.key,d.value]));
const json=x=>JSON.parse(JSON.stringify(x));
const take=()=>json([ctx.poolState,test.state,lineups]);
async function check(){
 const before=take();
 assert.match(require('node:fs').readFileSync('pool.js','utf8'),/reportsTab\.textContent='战报采集'.*drillTab\.after\(reportsTab\)/);
 const regular=w.simulateRealReport(lineups,31);
 assert.deepEqual(regular,w.simulateRealReport(lineups,31,defaults));
 assert.equal(regular.roundData.length,regular.rounds);
 assert.equal(regular.roundData[0].order.length,6);
 const displayed=w.simulateRealReport(lineups,31,defaults,[{name:regular.units[0].name,side:'attack',remaining:1234,netLoss:6766,loss:6766,heal:0},
  {name:regular.units[3].name,side:'defense',remaining:regular.units[3].hp+15,netLoss:6675,loss:7000,heal:325}]);
 const {reportHtml,flow,flowViews,...sameRun}=displayed;
 assert.equal(flowViews.length,flow.length);
 const bondStage=flow.findIndex(e=>e.kind==='stage'&&e.target==='将缘加成');
 assert(bondStage>flow.findIndex(e=>e.target==='建筑加成')&&bondStage<flow.findIndex(e=>e.target==='被动阶段'));
 assert.equal(flowViews[bondStage].html,'【将缘加成】');
 const effects=flow.filter(e=>e.scope==='将缘加成');
 assert.deepEqual(Array.from(effects,e=>e.targetSide),['attack','defense']);
 for(const effect of effects){
  assert.equal(effect.value,true);
  assert.equal(flowViews[flow.indexOf(effect)].html.replace(/<[^>]+>/g,''),`【${effect.stat}】将缘效果生效。`);
 }
 function checkCounters(run,expected,relation){
  const i=run.flow.findIndex(e=>e.kind==='stage'&&e.target==='兵种克制');
  assert.equal(run.flow[i-1].stat,'战意');assert.equal(run.flow[i+3].target,'阵营加成');
  assert.equal(run.flowViews[i].html,'【兵种克制】');
  assert.deepEqual(Array.from(run.reportHtml.matchAll(/【兵种克制】<\/span>([^<]+)/g),m=>m[1]),expected);
  for(const [side,value] of expected.entries()){
   const event=run.flow[i+1+side],view=run.flowViews[i+1+side];
   assert.equal(event.targetSide,side?'defense':'attack');assert.equal(event.stat,'兵种克制');
   assert.deepEqual(json(event.counter),relation);
   assert.equal(event.value,value);assert.equal(view.html,value);assert.equal(view.side,side);
  }
 }
 checkCounters(displayed,['双方兵种互不克制。','双方兵种互不克制。'],{mode:'neutral'});
 const matchup=structuredClone(lineups);
 const troops=ctx.armyRules.troops;
 for(const [id,expected] of [[4000,['受到弓兵队伍克制。','对枪兵队伍形成克制。']],[4002,['本场不计兵种克制。','本场不计兵种克制。']]]){
  const saved=troops[id];
  troops[id]={...troops[1000],arm:4,name:'弓兵'};matchup[1].troop=id;
  try{checkCounters(w.simulateRealReport(matchup,31,defaults,[]),expected,
   id===4002?{mode:'disabled'}:{mode:'counter',by:'defense',attackArm:1,defenseArm:4})}
  finally{if(saved)troops[id]=saved;else delete troops[id]}
 }
 for(const [side,wing] of ['attack','defense'].entries()){
  const roster=flowViews.filter(v=>v.side===side&&v.rosterRow!=null).sort((a,b)=>a.rosterRow-b.rosterRow);
  assert.equal(roster[0].html,side?'【防守阵容】':'【攻击阵容】');
  const order=regular.roundData[0].order.filter(u=>u.side===wing);
  assert.equal(roster.length,order.length+1);
  order.forEach((u,i)=>assert(roster[i+1].html.includes(`【${u.name}】`)));
 }
 for(const [i,e] of flow.entries()){
  assert(flowViews[i]?.html,JSON.stringify(e));
  if(e.detail)assert(reportHtml.includes(flowViews[i].html));
 }
 assert(flowViews.some(v=>v.html.includes('剩余')&&v.html.includes('data-report-actor')));
 const attack=flow.findIndex(e=>e.kind==='attack'&&e.sourceIndex!=null);
 assert(attack>=0);assert.equal(flowViews[attack],flowViews[flow[attack].sourceIndex]);
 assert.equal(flow.filter(e=>e.kind==='member').length,6);
 assert.equal(flow.filter(e=>e.kind==='settlement').length,6);
 assert.equal(flow.at(-1).round,regular.rounds);
 assert(flow.some(e=>e.kind==='stage'&&e.target==='被动阶段'));
 assert(flow.some(e=>e.kind==='bonus'&&e.scope==='阵营加成'&&e.amount===10));
 assert(flow.some(e=>e.kind==='bonus'&&e.scope==='兵种特性'&&e.stat==='先攻'));
 assert(flow.some(e=>e.kind==='bonus'&&e.scope==='属性科技'&&e.amount===6));
 assert(flow.some(e=>e.kind==='prepare'&&e.skill==='反制'));
 assert(flow.some(e=>e.kind==='move'));
 const passive=structuredClone(lineups);
 passive[0].heroes[0].tactics=[14017];
 const {flow:observed,flowViews:passiveViews}=w.simulateRealReport(passive,31,defaults,[]);
 assert(passiveViews.some(v=>v?.depth&&v.html.includes('data-report-actor')));
 assert(observed.some(e=>e.kind==='trigger'&&e.skill==='绝山依谷'&&e.round===0));
 assert(observed.some(e=>e.kind==='bonus'&&e.stat==='普攻系数'&&e.unit==='%'));
 assert(flow.every(e=>!('text' in e)));
 assert(flow.some(e=>e.phase==='普攻阶段'&&e.kind==='attack'));
 const ledger=new Map();
 for(const e of flow){
  if(e.kind==='member')ledger.set(e.side+e.name,e.troops);
  if(!['loss','heal'].includes(e.kind))continue;
  const key=e.targetSide+e.target;
  ledger.set(key,ledger.get(key)+(e.kind==='heal'?1:-1)*e.amount);
  assert.equal(ledger.get(key),e.remaining);
 }
 for(const u of regular.roundData.at(-1).units)assert.equal(ledger.get(u.side+u.name),u.hp);
 assert.match(reportHtml,/流水对比/);
 assert.deepEqual(json(sameRun),json(regular));
 const panel=n=>reportHtml.split(`data-report-panel="${n}"`)[1].split('data-report-panel=')[0];
 const cards=n=>panel(n).split('<article class="resultCard ').slice(1).map(s=>s.split('</article>')[0]);
 const checks=cards(3),results=cards(0);
 assert.equal(results.length,6);assert.equal(checks.length,6);
 assert.match(panel(3),/武将兵力校验.*duelSides.*resultSide ally.*resultLine.*resultSide foe.*resultLine/s);
 const header=s=>s.split(/<div class="(?:rrTroopPair|resultHP)"/)[0].trim();
 assert.deepEqual(checks.map(header),results.map(header));
 assert.match(checks[0],/采集余兵<\/span><span>1,234.*采集净兵损<\/span><span>6,766.*采集受疗<\/span><span>0</s);
 assert.match(checks[3],/余兵差值<\/span><span>-15.*采集净兵损<\/span><span>6,675.*采集累计受损<\/span><span>7,000.*采集受疗<\/span><span>325</s);
 assert.equal((checks[1].match(/<span>—<\/span>/g)||[]).length,5);
 const stars=reportHtml.split('data-report-panel="3"')[0].split('<span class="portraitStars">').slice(1).map(s=>s.split('</span></span>')[0]);
 assert.deepEqual(stars.map(s=>(s.match(/class="heroStar lit"/g)||[]).length),[0,1,4,5,2,0]);
 assert.match(stars[0],/武将星级 0\/5 星/);assert.match(stars[5],/武将星级未确认.*\?/);
 assert.doesNotMatch(reportHtml,/★|☆|data-hero-star=/);
 for(const tier of [2,3,4]){
  const icons=ctx.heroStarField({name:'测试'},{tier,stars:1},true);
  assert.equal((icons.match(/class="heroStar(?: lit)?"/g)||[]).length,tier+1);
  assert.equal((icons.match(/class="heroStar lit"/g)||[]).length,1);
  assert.doesNotMatch(icons,/button|data-hero-star/);
 }
 assert.equal((reportHtml.match(/采集余兵 1234/g)||[]).length,1);
 assert.match(reportHtml,/防守方（我方）/);
 assert.match(reportHtml,/统计总览/);
 assert.match(reportHtml,/data-phase-jump="end"/);
 assert.match(reportHtml,/采集差异/);
 assert.doesNotMatch(reportHtml,/data-drill-ai|undefined|NaN/);
 const hp=regular.units.map(u=>u.max);
 for(const r of regular.roundData){
  assert.equal(r.units.length,6);
  r.units.forEach((u,j)=>{
   assert.equal(u.side,j<3?'attack':'defense');
   assert.equal(u.hp,hp[j]-u.loss+u.heal);
   hp[j]=u.hp;
  });
  for(let side=0;side<2;side++)assert.equal(r.left[side],hp.slice(side*3,side*3+3).reduce((a,b)=>a+b,0));
 }
 assert.deepEqual(hp,regular.units.map(u=>u.hp));
 assert.notDeepEqual(regular.roundData,w.simulateRealReport(lineups,31,{basicRate:10}).roundData);
 const rules={...defaults,basicRate:10},batch=()=>w.reportDeckUI.runRealBatch(lineups,31,rules,()=>true);
 const series=await batch();
 assert.equal(series.rows.length,100);
 assert.deepEqual(series.rows.map(row=>row.seed),test.batchSeeds(31));
 assert.deepEqual(await batch(),series);
 assert.match(series.html,/防守方（我方）胜率/);
 assert.match(series.html,/最低兵损/);
 for(const row of series.rows){
  const single=w.simulateRealReport(lineups,row.seed,rules);
  assert.equal(row.outcome,single.outcome);
  assert.deepEqual(json(row.loss),lineups.map((side,i)=>side.heroes.reduce((sum,h)=>sum+h.troops,0)-single.roundData.at(-1).left[i]));
 }
 for(const i of [0,1])assert(series.html.includes((series.rows.reduce((n,row)=>n+row.loss[i],0)/100).toFixed(2)));
 await assert.rejects(w.reportDeckUI.runRealBatch(lineups,0,rules,()=>true),/种子/);
 const clock=ctx.performance;let now=0;
 try{
  ctx.performance={now:()=>now+=7};
  assert.equal(await w.reportDeckUI.runRealBatch(lineups,31,rules,()=>false),null);
 }finally{ctx.performance=clock}
 assert.deepEqual(take(),before);
 console.log('PASS: 100 real-report seeds, repeatable calibrated outcomes, both loss ledgers, cancellation and isolation');
 const usual=()=>test.battle(test.regularSides(),31).events.at(-1).hp;
 const basic=usual();w.applyRealRules({base:250,healing:5000});
 assert.equal(w.getRealRules().healing,200);
 assert.notDeepEqual(usual(),basic);
 assert.deepEqual(w.simulateRealReport(lineups,31),regular);
 w.applyRealRules({});assert.deepEqual(usual(),basic);
 assert.deepEqual(take(),before);
 const sends=[];const real=ctx.fetch;
 ctx.fetch=(url,opts)=>{sends.push(JSON.parse(opts.body));return real(url,opts)};
 const copy=structuredClone(lineups);
 ctx.byItem.set(11001,{id:11001,name:'模拟宝物'});
 Object.assign(copy[0].heroes[0],{items:[11001],itemLevels:{11001:8},tactics:[14023],heroKit:{weapon:{id:1,stats:{},skills:[null,null]}}});
 const name='攻守对照'.repeat(12);
 const first=await w.saveRealTeams(copy,name),second=await w.saveRealTeams(copy,name);
 assert(first[0].endsWith('敌方攻')&&first[1].endsWith('我方守'));
 assert(second[0].endsWith('敌方攻 (2)')&&second[1].endsWith('我方守 (2)'));
 assert([...first,...second].every(n=>n.length<=40));
 const writes=sends.filter(r=>r.action==='merge');assert.equal(writes.length,2);
 for(const call of writes){
  assert.equal(call.savedFoes.length,2);assert.deepEqual(call.overwrite,[]);
  const [att,def]=call.savedFoes,c=att.enemy.config;
  assert.deepEqual(att.hp,[8000,8001,8002]);assert.equal(def.morale,99);
  assert.deepEqual(c.equipment[10101],[11001,null]);assert.equal(c.items[11001],8);
  assert.deepEqual(c.tacticSlots[10101],[14023,null,null]);
  assert.deepEqual(c.research,copy[0].research);assert.deepEqual(c.training[10101].points,[5,0,0,0]);
  assert.equal(c.customKits[c.kitKeys[10101].weapon].id,1);
 }
 assert.deepEqual(take(),before);
 console.log('PASS: independent calibration, mirrored round ledger, opt-in local defaults and atomic non-overwriting pair saves');
}
check().catch(err=>{console.error(err);process.exitCode=1});
