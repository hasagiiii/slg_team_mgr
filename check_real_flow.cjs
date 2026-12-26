'use strict';
// Offline checks of the same alignment functions used by the report page.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('real-reports.js','utf8');
function section(from,to){
 const a=code.indexOf(' function '+from+'('),b=code.indexOf(' function '+to+'(',a);
 assert(a>0&&b>a);return code.slice(a,b);
}
const ctx={wings:['attack','defense']};
vm.runInNewContext(section('flowFact','showFlowDiff'),ctx);
const report={attack:[{name:'马超'},{name:'孙权'},{name:'曹操'}],defense:[{name:'司马懿'},{name:'曹操'}]};
const loss={round:1,phase:'普攻阶段',kind:'loss',actor:'马超',target:'司马懿',amount:84,critical:false,remaining:9348,text:'完全不同的文案'};
const damage={...loss,actorSide:'attack',targetSide:'defense',skill:'普通攻击',text:undefined};
const compare=(a,b)=>ctx.compareFlows(report,a,b);
const noise={round:1,text:'【司马懿】损失兵力999(0)。'};
const rows=compare([noise,loss,noise,loss],[damage,{...damage,amount:29},{...damage,round:2}]);
assert.deepEqual(Array.from(rows,p=>p.state),['uncertain','same','uncertain','changed','sim']);
assert.equal(rows[1].a.index,1);assert.equal(rows[3].delta,-55);
assert.equal(rows[0].a.detail,noise.text);
const bonus={kind:'bonus',scope:'阵营加成',target:'马超',stat:'先攻',amount:10,unit:'%'};
assert.equal(compare([{event:bonus,text:'旧版'}],[{...bonus,detail:'新版'}])[0].state,'same');
assert.equal(compare([{event:bonus}],[{...bonus,amount:9.5}])[0].delta,-0.5);
for(const change of [{unit:''},{scope:'兵种特性'},{stat:'统率'}])assert.equal(compare([bonus],[{...bonus,...change}]).length,2);
const passive={kind:'trigger',target:'马超',skill:'玉狮银盔',value:'生效'};
assert.equal(compare([{event:passive}],[{...passive,value:'未生效'}])[0].state,'changed');
assert.equal(compare([passive],[{...passive,skill:'游侠双戟'}]).length,2);
assert.equal(compare([passive],[passive])[0].state,'same');
assert.equal(compare([{...loss,amount:0}],[damage])[0].delta,84);
assert.equal(compare([loss],[{...damage,remaining:9000}])[0].state,'same');
assert.equal(compare([loss],[{...damage,critical:true}])[0].state,'changed');
assert.equal(compare([{...loss,inferred:true}],[damage])[0].state,'uncertain');
assert.equal(compare([{...loss,actor:null}],[damage])[0].estimated,true);
for(const row of [{actor:'孙权'},{round:2},{phase:'主动阶段'},{cause:'中毒'},{target:'马超'}]){
 assert.equal(compare([{...loss,...row}],[damage]).length,2);
}
const mirror={...damage,target:'曹操'};
assert.equal(compare([{...mirror,targetSide:'attack'}],[mirror]).length,2);
assert.equal(compare([{...mirror,targetSide:null}],[])[0].state,'uncertain');
const heal={round:1,target:'马超',kind:'heal',amount:120};
assert.equal(compare([heal],[{...heal,amount:157}])[0].delta,37);
assert(compare([heal,loss],[damage,heal]).every(p=>p.state==='same'));
const control={kind:'control',actor:'马超',target:'司马懿',effect:'失策',round:1};
assert.equal(compare([control],[{...control,effect:'怯战'}])[0].state,'changed');
const hit={...control,kind:'attack',effect:null,attackType:'兵刃'};
assert.equal(compare([hit],[{...hit,attackType:'武力'}])[0].state,'same');
const member={kind:'member',side:'attack',name:'马超',level:47,troops:10000};
assert.equal(compare([member],[{...member,level:48}])[0].state,'changed');
assert.deepEqual(Array.from(compare([loss],[{...damage,amount:1},damage]),p=>p.state),['sim','same']);
assert.equal(compare([],[]).length,0);
assert.equal(compare(Array(1500).fill(loss),Array(1500).fill(damage)).length,1500);
// Compare typed amounts while retaining both independent source renderers.
const fields={},panel={};
Object.assign(ctx,{current:report,$:id=>fields[id]??={value:''},num:String,esc:s=>String(s??'').replaceAll('<','&lt;')});
vm.runInNewContext(section('eventSide','lines')+section('showFlowDiff','renderCompare'),ctx);
report.lines=[{...loss,text:'【司马懿】损失兵力84（剩余9348）。',raw:'截图原文'}];
vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
const view={html:'<b data-report-actor="我·马超">攻·马超</b> · 普攻 → 守·司马懿 −94（剩余 9338）',side:0,depth:1};
ctx.showFlowDiff(panel,report,{flow:[{...damage,amount:94},{...hit,sourceIndex:0}],flowViews:[view,view]});
const rendered=()=>fields.rrDiffRows.innerHTML;
assert.equal(rendered().split(view.html).length,2);
assert.match(rendered(),/combatEffect/);assert.match(rendered(),/兵损 \+10/);
assert.match(rendered(),/data-proof="1" data-wing="defense".*截图原文.*损失兵力<mark>84<\/mark>（剩余<mark>9348/);
for(const q of ['9338','9348','截图原文']){
 fields.rrDiffQuery.value=q;panel.oninput({stopPropagation(){}});
 assert(rendered().includes(view.html)&&rendered().includes('损失兵力'));
}
fields.rrDiffQuery.value='';fields.rrDiffKind.value='sim';panel.oninput({stopPropagation(){}});
assert(rendered().includes(view.html)&&!rendered().includes('损失兵力'));
assert.equal(report.lines[0].text,'【司马懿】损失兵力84（剩余9348）。');
// Missing lineup headers, reversed hits, a capture-only round and a shared result line.
const opening=[{kind:'stage',target:'阵容',targetSide:'attack'},member,{...member,name:'孙权'},
 {kind:'stage',target:'阵容',targetSide:'defense'},{...member,side:'defense',name:'司马懿'}];
const simulated=[...opening,bonus,damage,heal,{round:3,kind:'note',detail:'第三回合'}];
const captions=['【攻击阵容】','攻将乙','攻将甲','【防守阵容】','守将甲','演练加成','演练兵损','演练治疗','演练第三回合'];
const views=captions.map((html,i)=>({html,side:[3,4].includes(i)?1:0,rosterRow:[0,2,1,0,1][i]}));
report.lines=[{...member,text:'采集马超'},{...heal,text:'采集治疗'},loss,{round:2,text:'仅采集第二回合'}];
fields.rrDiffKind.value='';vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
ctx.showFlowDiff(panel,report,{flow:simulated,flowViews:views});
function checkOrder(...items){
 let last=-1;
 for(const item of items){const pos=rendered().indexOf(item);assert(pos>last,item);last=pos}
}
assert(rendered().startsWith('<div class="rrDiffLineup">'));
checkOrder('【攻击阵容】','【防守阵容】','攻将甲','守将甲','攻将乙','战前','演练加成','演练兵损','演练治疗','仅采集第二回合','演练第三回合');
assert.deepEqual([...rendered().matchAll(/data-proof="(\d+)"/g)].map(m=>+m[1]),[1,2,3,4]);
for(const caption of captions)assert.equal(rendered().split(caption).length,2,caption);
fields.rrDiffRound.value='1';panel.oninput({stopPropagation(){}});
checkOrder('演练兵损','演练治疗');assert(!rendered().includes('阵容'));
fields.rrDiffRound.value='';panel.oninput({stopPropagation(){}});
checkOrder('【攻击阵容】','【防守阵容】','演练加成','演练兵损','演练治疗');
console.log('PASS: original roster, both source orders, missing rounds and re-filtering');
// Saved reports may have no event on a heading even when other rows are annotated.
const headers=[opening[0],opening[3]],headerViews=[views[0],views[3]];
for(const lines of [
 [{text:'【攻击阵容】'},{text:'【防守阵容】'}],
 [{text:'【攻击阵容】',event:headers[0]},{text:'【防守阵容】',kind:'note'}],
 [{text:'【 进攻阵容 】：'},{text:'【防御阵容】',event:{kind:'stage',target:'阵容'}}]
]){
 const before=JSON.stringify(lines);
 assert.deepEqual(Array.from(compare(lines,headers),p=>[p.state,p.a?.targetSide,p.b?.targetSide]),
  [['same','attack','attack'],['same','defense','defense']]);
 report.lines=lines;vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 fields.rrDiffKind.value='';ctx.showFlowDiff(panel,report,{flow:headers,flowViews:headerViews});
 assert.equal((rendered().match(/class="rrDelta">相同</g)||[]).length,4);
 assert.doesNotMatch(rendered(),/待核对|仅演练|仅采集/);
 for(const mode of ['diff','uncertain']){
  fields.rrDiffKind.value=mode;panel.oninput({stopPropagation(){}});
  assert(!rendered().includes('阵容'));
 }
 assert.equal(JSON.stringify(lines),before);
}
assert.deepEqual(Array.from(compare([{text:'【防守阵容】'}],[headers[0]]),p=>p.state).sort(),['real','sim']);
assert.equal(compare([{text:'【攻击阵容】兵力未知'}],[])[0].state,'uncertain');
assert.equal(compare([{text:'【攻击阵容】',round:1}],[])[0].state,'uncertain');
console.log('PASS: opening headers match by side across old, mixed and annotated reports');
const moraleText=n=>`战意高昂(战意值${n}),队伍伤害和治疗效果不受影响。`;
const moraleFacts=[100,93].map((amount,i)=>({kind:'bonus',stat:'战意',target:'全队',targetSide:ctx.wings[i],scope:'队伍信息',unit:'',amount}));
const moraleViews=moraleFacts.map((e,side)=>({side,html:moraleText(e.amount).replace(',','，')}));
report.lines=[{text:'【攻击阵容】',x:50,event:headers[0]},{text:'【防守阵容】',x:850},
 ...Array.from({length:6},(_,i)=>({kind:'member',text:'武将',side:ctx.wings[i%2],x:i%2?880:80})),
 {text:moraleText(100),x:0},{text:moraleText(93),x:810}];
vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
fields.rrDiffQuery.value='战意';fields.rrDiffKind.value='';
ctx.showFlowDiff(panel,report,{flow:moraleFacts,flowViews:moraleViews});
assert.equal((rendered().match(/rrDiffRow same/g)||[]).length,2);
assert.match(rendered(),/data-proof="9" data-wing="attack"/);
assert.match(rendered(),/data-proof="10" data-wing="defense"/);
assert.doesNotMatch(rendered(),/待核对|仅演练|仅采集/);
fields.rrDiffKind.value='diff';panel.oninput({stopPropagation(){}});
assert(!rendered().includes('战意高昂'));
ctx.showFlowDiff(panel,report,{flow:[moraleFacts[0],{...moraleFacts[1],amount:94}],flowViews:[moraleViews[0],{html:moraleText(94),side:1}]});
assert.match(rendered(),/战意 \+1/);assert(!rendered().includes('data-proof="9"'));
fields.rrDiffKind.value=fields.rrDiffQuery.value='';
assert.deepEqual(Array.from(compare([{side:'defense',text:moraleText(93)},{side:'attack',text:moraleText(100)}],moraleFacts),p=>p.state),['same','same']);
console.log('PASS: 100/93 opening morale, opposite column order, delta and original capture line numbers');
// Global headings must not acquire an army from the OCR column or the preceding row.
const stages=['阵营加成','阵型效果','兵种特性','技术加成','建筑加成','将缘加成','被动阶段','指挥阶段','武将战法','武将战具','武将坐骑','阵型阵石','武将宝物','普攻阶段','主动阶段','战斗结束'];
for(const target of stages){
 const stage={kind:'stage',target};
 for(const source of [{text:`【${target}】`},{text:`[ ${target} ]`,kind:'note',side:'defense'},{event:stage,side:'attack'}]){
  assert.deepEqual(Array.from(compare([source],[stage]),p=>p.state),['same'],target);
 }
}
assert.equal(compare([{text:'【阵营加成】先攻提高10%。'}],[])[0].state,'uncertain');
assert.equal(compare([{text:'【普攻阶段】',round:1}],[{kind:'stage',target:'普攻阶段',round:2}]).length,2);
report.lines.push({text:'【阵营加成】',x:880});
vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
const stageFlow=[...Array(10).fill({kind:'note',detail:'说明'}),{kind:'stage',target:'阵营加成'}];
fields.rrDiffQuery.value='阵营加成';
ctx.showFlowDiff(panel,report,{flow:stageFlow,flowViews:stageFlow.map(e=>({side:null,html:e.detail||'【阵营加成】'}))});
assert.match(rendered(),/rrDiffRow same"><small class="rrLineNo">11<\/small><div data-wing="unknown"/);
assert.match(rendered(),/<label class="rrLineNo" for="rrProof11">11<\/label><button type="button" id="rrProof11" data-proof="11" data-wing="unknown"/);
assert.doesNotMatch(rendered(),/待核对|仅演练|仅采集|<span><small>11/);
fields.rrDiffKind.value='diff';panel.oninput({stopPropagation(){}});
assert(!rendered().includes('阵营加成'));
fields.rrDiffKind.value=fields.rrDiffQuery.value='';
console.log('PASS: section headings, separate source gutters and original line 11 after filtering');
{
 const box=(x,y,text,page=1)=>({x,y,text,raw:text,page,round:0});
 const camp={attack:[{name:'黄盖'}],defense:[{name:'曹操'}],lines:[...report.lines.slice(0,11),
  box(190,100,'先攻提高10%。'),box(65,102,'【黄盖】'),box(860,103,'【曹操】先攻提高10%。'),
  box(190,144,'统率提高10%。'),box(860,145,'【曹操】'),box(65,146,'【黄盖】'),box(980,147,'统率提高10%。'),
  box(65,190,'【黄盖】'),box(190,191,'武力提高10%。'),box(65,234,'【黄盖】智力提高10%。')]};
 const before=JSON.stringify(camp);
 ctx.current=camp;
 const entries=vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 const bonuses=entries.slice(11).filter(e=>e.mergedInto==null);
 assert.deepEqual(Array.from(bonuses,e=>e.text),['【黄盖】先攻提高10%。','【曹操】先攻提高10%。','【黄盖】统率提高10%。','【曹操】统率提高10%。','【黄盖】武力提高10%。','【黄盖】智力提高10%。']);
 assert.equal(entries[12].mergedInto,11); // 黄盖，先攻
 assert.equal(entries[16].mergedInto,14); // 黄盖，统率
 assert.equal(entries[17].mergedInto,15); // 曹操，统率
 assert.equal(JSON.stringify(camp),before);
 vm.runInNewContext(section('lines','download'),ctx);
 ctx.window={reportDeckUI:{combatTimeline:(_,html)=>html}};
 fields.rrLog={querySelector:()=>({click(){}})};fields.rrText={value:'【黄盖】先攻'};
 ctx.lines();assert.equal(fields.rrMatched.textContent,'1 行');
 assert.match(fields.rrLog.innerHTML,/data-line="11".*【黄盖】<\/b>先攻提高<mark>10%<\/mark>。/);
 const flow=['先攻','统率','武力','智力'].map(stat=>({kind:'bonus',scope:'阵营加成',target:'黄盖',targetSide:'attack',stat,amount:10,unit:'%'}));
 fields.rrDiffQuery.value='黄盖';
 ctx.showFlowDiff(panel,camp,{flow,flowViews:flow.map(e=>({side:0,html:e.stat}))});
 assert.equal((rendered().match(/rrDiffRow same/g)||[]).length,4);
 assert.deepEqual([...rendered().matchAll(/data-proof="(\d+)"/g)].map(m=>+m[1]),[12,15,19,21]);
 assert.doesNotMatch(rendered(),/待核对|仅演练|仅采集/);
 for(const wrong of [box(190,144,'先攻提高10%。'),box(190,101,'先攻提高10%。',2),box(980,101,'先攻提高10%。'),box(190,101,'伤害提高10%。')]){
  const test=ctx.flowRows(camp,[camp.lines[10],box(65,100,'【黄盖】'),wrong]);
  assert(test.every(e=>e.mergedInto==null));
 }
 fields.rrDiffQuery.value='';ctx.current=report;
 vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 console.log('PASS: split camp bonuses, both OCR orders, interleaved armies, search, proof and diff');
}
if(process.argv.includes('--layout')){
 const os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
 const browser=process.env.CHROME_PATH||['ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA'].flatMap(k=>
  ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p=>path.join(process.env[k]||'',p))).find(p=>fs.existsSync(p));
 assert(browser,'Set CHROME_PATH to run the optional browser layout test');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rr-layout-'));
 try{
  const file=path.join(dir,'test.html');
  const css=['pool.css','drill.css','real-reports.css'].map(p=>fs.readFileSync(p,'utf8')).join('\n');
  const flow=[...opening,...moraleFacts,...Array(3).fill({kind:'note',detail:'说明'}),stageFlow[10]];
  const flowViews=[...views.slice(0,5),...moraleViews,...Array.from({length:3},()=>({side:0,html:'说明'})),{side:null,html:'【阵营加成】'}];
  ctx.showFlowDiff(panel,report,{flow,flowViews});
  const html=panel.innerHTML.replace('<div id="rrDiffRows"></div>',`<div id="rrDiffRows">${rendered()}</div>`);
  fs.writeFileSync(file,`<!doctype html><meta charset="utf-8"><style>${css}</style>
   <div id="realReports"><form id="rrSim"><div id="rrCompared"><div class="battleReport">${html}</div></div></form></div>
   <script>
    const grid=document.querySelector('.rrDiffGrid').getBoundingClientRect(), fail=[];
    const numbers=[...document.querySelectorAll('.rrLineNo')];
    if(numbers.length!==22)fail.push('count '+numbers.length);
    for(const n of numbers){
     const b=n.getBoundingClientRect(),cell=n.nextElementSibling.getBoundingClientRect();
     const x=grid.left+(n.matches('label')?grid.width/2:0);
     if(Math.abs(b.left-x)>1||b.right>cell.left+1||b.top<cell.top-1||b.bottom>cell.bottom+1)fail.push([n.outerHTML,b.x,x,b.y,b.bottom,cell.left,cell.top,cell.bottom]);
    }
    let proof;document.addEventListener('click',e=>{if(e.target.dataset.proof)proof=e.target.dataset.proof});
    document.querySelector('[for=rrProof11]').click();if(proof!=='11')fail.push('proof');
    document.body.textContent=JSON.stringify(fail);
   </script>`);
  for(const width of [1440,600]){
   const out=require('node:child_process').execFileSync(browser,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+path.join(dir,'profile'),'--window-size='+width+',900','--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe']});
   assert.equal(out.match(/<body>([^]*?)<\/body>/)?.[1].trim().slice(0,800),'[]');
   console.log('PASS: browser layout and proof click at',width);
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
console.log('PASS: structured facts, independent text, missing rows, mirrors, critical hits, controls, deltas and long reports');
if(process.argv.includes('--sample')){
 const sample=JSON.parse(fs.readFileSync(0,'utf8'));
 const facts=sample.lines.flatMap(({text,raw,event,...row})=>{
  // The browser can recover headings even when the archive has no stage annotation.
  const stage=ctx.flowStage(ctx.flowLabel(text.normalize('NFKC').replace(/\s/g,'')));
  if(!event&&!row.kind&&!stage)return [];
  return [{...row,...event,...(stage?{kind:'stage',target:stage}:{}),detail:'展示内容已替换'}];
 });
 const all=()=>ctx.compareFlows(sample,sample.lines,facts);
 const pairs=all();
 ctx.current=sample;fields.rrDiffKind.value='';fields.rrDiffQuery.value='';
 vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 ctx.showFlowDiff(panel,sample,{flow:facts,flowViews:facts.map(()=>({html:'模拟事件',side:0}))});
 const sourceLines=Array.from(ctx.flowRows(sample,sample.lines).filter(e=>e.mergedInto==null),e=>e.index+1);
 assert.deepEqual([...rendered().matchAll(/data-proof="(\d+)"/g)].map(m=>+m[1]),sourceLines);
 for(const [mode,word] of [['bonus','先攻'],['skill','十胜十败'],['status','盾甲']]){
  fields.rrDiffKind.value=mode;panel.oninput({stopPropagation(){}});assert(rendered().includes(word),mode);
 }
 assert.deepEqual(Array.from(pairs.filter(p=>p.a),p=>p.a.index),sample.lines.map((_,i)=>i));
 assert.equal(new Set(pairs.filter(p=>p.b).map(p=>p.b.index)).size,facts.length);
 for(const p of pairs)if(p.a)assert.equal(p.a.text??p.a.detail,sample.lines[p.a.index].text);
 const diff=()=>all().filter(p=>!['same','uncertain'].includes(p.state));
 assert.deepEqual(Array.from(diff(),p=>[p.a?.index,p.a?.text,p.b?.index,p.state,p.changes]),[]);
 const camp=facts.find(e=>e.kind==='bonus'&&e.scope==='阵营加成');
 camp.amount+=2;
 assert.deepEqual(Array.from(diff(),p=>p.delta),[2]);camp.amount-=2;
 assert(facts.some(e=>e.kind==='trigger'&&e.skill==='十胜十败'));
 console.log('Structured events:',facts.length,'unclassified:',sample.lines.length-facts.length,'bonuses:',facts.filter(e=>e.kind==='bonus').length,'triggers:',facts.filter(e=>e.kind==='trigger').length);
 const hit=facts.find(e=>e.kind==='loss'&&e.actor&&!e.inferred&&e.amount>0);
 hit.amount+=10;
 assert.deepEqual(Array.from(diff(),p=>p.delta),[10]);
 console.log(`PASS: ${sample.lines.length} lines, display rewrite produced 0 differences, one +10 change found`);
 if(sample.inferred){
  const engine=require('./check_drill_batch.cjs');
  const load=name=>JSON.parse(fs.readFileSync(`apk-1.0.7.0/${name}.json`,'utf8'));
  Object.assign(engine.armyRules,load('army-rules'),{treasureRules:load('treasure-recommendations')});
  for(const [id,layout] of Object.entries(load('formation-icons/icons')))engine.armyRules.shapes[id].defaultEyes=layout.order;
  engine.heroGear=load('hero-gear/data');
  engine.byHero=new Map(load('heroes').heroes.map(h=>[h.id,{...h,arms:Object.values(h.rawCard.soldiers_type)}]));
  engine.byItem=new Map(load('treasures').map(t=>[t.id,t]));
  engine.treasureLevels=load('treasure-levels');
  const pool=fs.readFileSync('pool.js','utf8');
  vm.runInNewContext(pool.slice(pool.indexOf('function personalTreasureLevel('),pool.indexOf('function qualityField(')),engine);
  const lineups=ctx.wings.map(key=>sample.inferred[key]);
  const run=engine.window.simulateRealReport(lineups,31,{},sample.stats);
  const joined=ctx.compareFlows(sample,sample.lines,run.flow,ctx.flowRows(sample,sample.lines));
  if(lineups[0].heroes.some(h=>h.id===10202&&h.tactics.includes(13202))&&lineups[0].heroes.some(h=>h.id===10104)&&lineups[0].heroes.some(h=>h.id===10210)){
   const campRows=joined.filter(p=>(p.b||p.a).scope==='阵营加成'&&(p.b||p.a).targetSide==='attack');
   assert.equal(campRows.length,12);
   for(const name of ['黄盖','马超','孙权']){
    const rows=campRows.filter(p=>p.b?.target===name);
    assert.deepEqual(Array.from(rows,p=>p.b.stat).sort(),['先攻','统率','武力','智力'].sort());
    for(const p of rows)assert.deepEqual([p.a?.amount,p.b.amount,p.state],[10,10,'same']);
   }
   assert.match(run.reportHtml,/孙刘之好 · 按吴阵营 3 人结算/);
   const plain=structuredClone(lineups);
   const sun=plain[0].heroes.find(h=>h.id===10202);
   sun.tactics=sun.tactics.filter(id=>id!==13202);
   const without=engine.window.simulateRealReport(plain,31,{},sample.stats);
   const base=without.flow.filter(e=>e.scope==='阵营加成'&&e.targetSide==='attack');
   assert.equal(base.length,8);assert(base.every(e=>e.amount===3&&['黄盖','孙权'].includes(e.target)));
   console.log('PASS: captured Wu alliance, all 12 camp modifiers match');
  }
  const matched=joined.filter(p=>p.a&&p.b);
  for(const scope of ['阵营加成','阵型效果','兵种特性','属性科技','兵系科技'])assert(matched.some(p=>p.a.scope===scope),scope);
  for(const kind of ['trigger','totem','move','attack','loss','heal'])assert(matched.some(p=>p.a.kind===kind),kind);
  assert(run.flowViews.every(v=>v?.html));
  fields.rrDiffKind.value='';ctx.showFlowDiff(panel,sample,run);
  assert.deepEqual([...rendered().matchAll(/data-proof="(\d+)"/g)].map(m=>+m[1]),sourceLines);
  assert.equal((rendered().match(/<div data-wing=/g)||[]).length,new Set(run.flowViews).size);
  console.log('PASS: six-hero replay',run.flow.length,'events,',matched.length,'paired, all source lines rendered');
 }
}
