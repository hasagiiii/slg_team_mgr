'use strict';
// Offline checks of the same alignment functions used by the report page.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('real-reports.js','utf8');
function section(from,to){
 const a=code.indexOf(' function '+from+'('),b=code.indexOf(' function '+to+'(',a);
 assert(a>0&&b>a);return code.slice(a,b);
}
const ctx={wings:['attack','defense'],armName:['','枪兵','骑兵','盾兵','弓兵']};
vm.runInNewContext(section('flowFact','showFlowDiff'),ctx);
const report={attack:[{name:'马超'},{name:'孙权'},{name:'曹操'}],defense:[{name:'司马懿'},{name:'曹操'}]};
const loss={round:1,phase:'普攻阶段',kind:'loss',actor:'马超',target:'司马懿',amount:84,critical:false,remaining:9348,text:'完全不同的文案'};
const damage={...loss,actorSide:'attack',targetSide:'defense',skill:'普通攻击',text:undefined};
const compare=(a,b)=>ctx.compareFlows(report,a,b);
{
 const drill=require('./check_drill_batch.cjs');
 const teams=[0,1].map(side=>({shape:15503,troop:1000,morale:100,heroes:[10101,10102,10103].map((id,j)=>
  ({id,level:40,troops:8000,tactics:side&&j===0?[14018]:[]}))}));
 const result=drill.window.simulateRealReport(teams,19,{},[]);
 const i=result.flow.findIndex(e=>e.kind==='trigger'&&e.skill==='釜底抽薪');
 assert(i>=0);
 const target=drill.byHero.get(10101).name,targetSide='defense';
 const trigger={kind:'trigger',target,targetSide,scope:'武将战法',skill:'釜底抽薪',value:'生效'};
 const bonus={kind:'bonus',target,targetSide,scope:'',stat:'主动技能概率',amount:2,total:2,unit:'%'};
 const simulated=result.flow.slice(i,i+2);
 const states=effect=>Array.from(compare([trigger,effect],simulated),p=>p.state);
 assert.deepEqual(states(bonus),['same','same']);
 assert.deepEqual(states({...bonus,amount:3}),['same','changed']);
 assert.deepEqual(states({...bonus,total:5}),['same','changed']);
 const text=n=>result.flowViews[i+n].html.replace(/<[^>]+>/g,'');
 assert.match(text(0),/釜底抽薪.*效果已施加/);
 assert.match(text(1),/主动技能概率增加2%（2%）/);
}
{
 const spear={kind:'setting',stat:'兵种',value:'枪兵',target:'全队',targetSide:'attack'};
 const bow={...spear,value:'弓兵',targetSide:'defense'};
 const capture=[{text:'【弓兵】弓兵系加成生效。',event:bow},{text:'【枪兵】枪兵系加成生效。',event:spear}];
 assert.deepEqual(Array.from(compare(capture,[spear,bow]),p=>p.state),['same','same']);
 const changed=compare(capture,[{...spear,value:'枪戟兵'},bow]);
 assert.deepEqual(Array.from(changed,p=>p.state),['same','changed']);
 assert.equal(changed[1].changes[0],'兵种');
}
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
{
 const targets=['甘宁','太史慈','周泰'];
 const sample={attack:targets.map(name=>({name})),defense:[{name:'郭嘉'}],lines:[
  {text:'【武将战法】'},{text:'【郭嘉】的【十胜十败】效果已施加。'},
  ...targets.map((name,i)=>({text:`【${name}】获得效果${i?'':'：'}处于控制状态时受到伤害提高4%。`,page:2,y:100+i*40})),
  {text:'【郭嘉】的【先发制人】效果已施加。'},{text:'【郭嘉】的先攻提高3.5%(343.8)。'}
 ]};
 ctx.current=sample;
 const rows=ctx.flowRows(sample,sample.lines);
 for(const row of rows.slice(2,5)){
  assert.equal(row.side,0);
  assert.match(ctx.actualLine(row),new RegExp(`data-line="${row.index}" class="combatLine foe.*combatEffect.*<b class="ally">【${targets[row.index-2]}】`));
  assert.match(ctx.actualLine(row,''),new RegExp(`data-proof="${row.index+1}" data-wing="defense".*combatEffect`));
 }
 for(const i of [1,5,6])assert.doesNotMatch(ctx.actualLine(rows[i]),/combatEffect/);
 const mirror=ctx.flowRows({...sample,attack:sample.defense,defense:sample.attack},sample.lines);
 assert.match(ctx.actualLine(mirror[2],''),/data-wing="attack".*combatEffect/);
 const detached=ctx.flowRows(sample,[sample.lines[1],sample.lines[0],sample.lines[2]]);
 assert.doesNotMatch(ctx.actualLine(detached[2]),/combatEffect/);
 ctx.current=report;
}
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
{
 const engine=require('./check_drill_batch.cjs'),sides=engine.test.regularSides(),flow=[];
 const formation=[['周泰',1,1,500],['甘宁',0,0,400],['太史慈',2,0,600],['司马懿',0,5,300],['郭嘉',2,6,700],['曹操',1,6,200]];
 sides.flat().forEach((u,i)=>{
  const [name,x,y,speed]=formation[i];
  Object.assign(u,{name,x,y,arm:i<3?4:3,stats:[120,150,170,speed],front:y===1||y===5,skills:[],tactics:[],traits:[]});
 });
 const quick=engine.test.battle(structuredClone(sides),31,'',false);
 const replay=engine.test.battle(sides,31,'',true,undefined,false,flow);
 assert.deepEqual(Array.from(replay.all,u=>u.hp),Array.from(quick.all,u=>u.hp));
 const stages=flow.flatMap((e,i)=>e.round===1&&e.kind==='stage'&&e.target==='普攻阶段'?[i]:[]);
 const second=flow.slice(stages[1],stages[2]);
 assert.deepEqual(second.filter(e=>e.kind==='attack').map(e=>e.actor),['周泰']);
 const start=second.findIndex(e=>e.actor==='周泰'&&e.kind==='move');
 assert(start>=0);
 const strike=second.slice(start,start+5);
 assert.deepEqual(strike.map(e=>e.kind),['move','attack','shield','loss','move']);
 assert.match(strike[0].detail,/2.24 → 1.41/);assert.match(strike[4].detail,/甘宁.*3 → 2/);
 assert(strike.every(e=>e.detail&&e.sourceIndex==null&&e.target==='司马懿'));
 assert(flow.slice(stages[2]).some(e=>e.round===1&&e.kind==='attack'&&e.actor==='甘宁'));
 const sample={attack:sides[0],defense:sides[1],lines:[
  {text:'【周泰】朝【司马懿】方向移动。',event:{kind:'move',actor:'周泰'}},
  {text:'【周泰】对【司马懿】发动普通攻击。',kind:'attack',actor:'周泰',attackType:'普通'},
  {text:'【司马懿】的盾甲抵挡了64兵力损失(329)。',event:{kind:'shield',stat:'抵挡',amount:64}},
  {text:'【司马懿】损失兵力12(8704)。',kind:'loss',actor:'周泰',amount:12},
  {text:'【甘宁】朝【司马懿】方向移动。',event:{kind:'move',actor:'甘宁'}}
 ].map(l=>({...l,round:1,target:'司马懿'}))};
 const sim=strike.map(e=>({...e}));sim[2].amount=68;sim[3].amount=13;
 const check=list=>Array.from(ctx.compareFlows(sample,sample.lines,list),p=>[p.state,p.delta]);
 assert.deepEqual(check(sim),[['same',null],['same',null],['changed',4],['changed',1],['same',null]]);
 assert.equal(check([...sim,{...sim[2],actor:'甘宁',amount:64}])[2][1],4);
 ctx.current=sample;vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 fields.rrDiffKind.value='diff';ctx.showFlowDiff(panel,sample,{flow:sim,flowViews:sim.map(e=>({html:e.kind,side:0}))});
 assert.match(rendered(),/盾甲 \+4.*data-proof="3".*兵损 \+1.*data-proof="4"/);
 assert.doesNotMatch(rendered(),/仅采集|仅演练/);
 fields.rrDiffKind.value='';ctx.current=report;
 console.log('PASS: 周泰移动接普攻、甘宁第二步只移动，盾甲及兵损分行核对');
}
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
 assert.deepEqual([...rendered().matchAll(/class="rrDiffSame">([^<]+)</g)].map(m=>m[1]),['相同']);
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
assert.equal((rendered().match(/rrDiffRow same/g)||[]).length,1);
assert.match(rendered(),/data-proof="9" data-wing="attack"/);
assert.match(rendered(),/data-proof="10" data-wing="defense"/);
assert.equal((rendered().match(/<\/div><b class="rrDiffSame">相同<\/b><label class="rrLineNo"/g)||[]).length,1);
assert.doesNotMatch(rendered(),/待核对|仅演练|仅采集/);
fields.rrDiffKind.value='diff';panel.oninput({stopPropagation(){}});
assert(!rendered().includes('战意高昂'));
ctx.showFlowDiff(panel,report,{flow:[moraleFacts[0],{...moraleFacts[1],amount:94}],flowViews:[moraleViews[0],{html:moraleText(94),side:1}]});
assert.match(rendered(),/战意 \+1/);assert(rendered().includes('data-proof="9"'));
assert.match(rendered(),/rrDiffRow mixed/);
fields.rrDiffKind.value=fields.rrDiffQuery.value='';
assert.deepEqual(Array.from(compare([{side:'defense',text:moraleText(93)},{side:'attack',text:moraleText(100)}],moraleFacts),p=>p.state),['same','same']);
console.log('PASS: 100/93 opening morale, opposite column order, delta and original capture line numbers');
{
 const captured={...report,lines:[...report.lines,{text:'【兵种克制】',x:48},{text:'队伍被弓兵克制。',x:61},{text:'【阵营加成】',x:48}]};
 const counter=(targetSide,value)=>({kind:'setting',stat:'兵种克制',target:'全队',targetSide,value});
 const flow=[...moraleFacts,{kind:'stage',target:'兵种克制'},counter('attack','受到弓兵队伍克制。'),counter('defense','对枪兵队伍形成克制。'),{kind:'stage',target:'阵营加成'}];
 const flowViews=[...moraleViews,...flow.slice(2).map(e=>e.kind==='stage'?{side:null,html:`【${e.target}】`}:{side:ctx.wings.indexOf(e.targetSide),html:e.value})];
 ctx.current=captured;vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 ctx.showFlowDiff(panel,captured,{flow,flowViews});
 checkOrder('战意高昂','【兵种克制】','受到弓兵队伍克制。','对枪兵队伍形成克制。','队伍被弓兵克制。','【阵营加成】');
 assert.match(rendered(),/rrDiffRow same[^]*?【兵种克制】[^]*?data-proof="11"/);
 assert.match(rendered(),/rrDiffRow same">[^\n]*?受到弓兵队伍克制。.*?对枪兵队伍形成克制。.*?rrDiffSame">相同.*?data-proof="12" data-wing="attack"/);
 assert.equal((rendered().match(/data-proof="12"/g)||[]).length,1);
 assert.deepEqual(Array.from(ctx.compareFlows(captured,captured.lines,flow,ctx.flowRows(captured,captured.lines)).filter(p=>p.b?.stat==='兵种克制'),p=>p.state),['same','same']);
 const states=(actual,sim)=>Array.from(compare(actual,sim),p=>p.state);
 const one={text:'队伍被弓兵克制。',side:'attack'},both=flow.slice(3,5);
 const relation={mode:'counter',by:'defense',attackArm:1,defenseArm:4};
 const typed=both.map(e=>({...e,counter:relation,value:'展示文案改变'}));
 assert.deepEqual(states([one],typed),['same','same']);
 assert.deepEqual(states([{event:counter('defense','队伍克制枪兵。')}],both),['same','same']);
 assert.deepEqual(states([one,{side:'defense',text:'队伍克制枪兵。'}],both),['same','same']);
 assert.deepEqual(states([{...one,inferred:true}],both),['uncertain','uncertain']);
 assert.deepEqual(states([],both),['sim','sim']);
 for(const wrong of [{...one,side:'defense'},{...one,text:'队伍被骑兵克制。'}])assert.deepEqual(states([wrong],both),['changed','changed']);
 for(const [strong,weak] of [['弓兵','枪兵'],['枪兵','骑兵'],['骑兵','盾兵'],['盾兵','弓兵']]){
  const two=[counter('attack',`对${weak}队伍形成克制。`),counter('defense',`受到${strong}队伍克制。`)];
  assert.deepEqual(states([{side:'defense',text:`队伍被${strong}克 制。`}],two),['same','same']);
 }
 const neutral='双方兵种互不克制。';
 const disabled='本场不计兵种克制。';
 for(const text of [neutral,disabled])assert.deepEqual(states([{text,side:'attack'}],ctx.wings.map(s=>counter(s,text))),['same','same']);
 assert.deepEqual(states([{text:neutral,side:'attack'}],[counter('attack',disabled)]),['changed']);
 assert.equal(compare([{text:neutral,side:'attack'}],[counter('attack',neutral)])[0].state,'same');
 assert.equal(compare([{text:'队伍被弓兵克制。',side:'attack'}],[counter('attack',neutral)])[0].state,'changed');
 assert.equal(compare([{text:'队伍被弓兵克制。'}],[])[0].state,'uncertain');
 fields.rrDiffQuery.value='克制';fields.rrDiffKind.value='diff';panel.oninput({stopPropagation(){}});
 assert.doesNotMatch(rendered(),/克制|仅演练/);
 const different=flow.map(e=>e.stat==='兵种克制'?{...e,value:neutral}:e);
 ctx.showFlowDiff(panel,captured,{flow:different,flowViews:flowViews.map((v,i)=>different[i].stat==='兵种克制'?{...v,html:neutral}:v)});
 assert.match(rendered(),/rrDiffRow changed.*双方兵种互不克制。.*data-proof="12"/);
 assert.doesNotMatch(rendered(),/仅演练|仅采集/);
 fields.rrDiffQuery.value=fields.rrDiffKind.value='';ctx.current=report;
 vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 console.log('PASS: counter perspectives share one relation, preserving source proof, true changes and filtering');
}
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
 const defenders=flow.map(e=>({...e,target:'曹操',targetSide:'defense'}));
 const roster=[{...member,name:'黄盖',troops:9118},{...member,name:'曹操',level:48,side:'defense',troops:9800}];
 const paired=[...roster,stageFlow[10],...flow,...defenders];
 const pairedViews=paired.map(e=>e.kind==='stage'?{side:null,html:'【阵营加成】'}:
  {side:ctx.wings.indexOf(e.side||e.targetSide),html:e.name?`${e.name}兵力${e.troops}`:`${e.target}${e.stat}`,rosterRow:e.name?1:undefined});
 camp.lines=[...roster.map((e,i)=>({...e,x:i?880:80,text:`【${e.name}】兵力${e.troops}`})),...camp.lines.slice(10)];
 camp.lines[1]={...camp.lines[1],troops:9700,text:'【曹操】兵力9700'};
 camp.lines.push(box(860,235,'【曹操】智力提高10%。'));
 vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 fields.rrDiffQuery.value='';ctx.showFlowDiff(panel,camp,{flow:paired,flowViews:pairedViews});
 const renderedRows=()=>rendered().split('<div class="rrDiffRow ').slice(1);
 const brief=renderedRows();
 assert.equal(brief.length,6);
 assert.match(brief[0],/^mixed.*黄盖兵力9118.*曹操兵力9800.*初始兵力 \+100.*data-proof="1".*data-proof="2"/);
 for(const [i,stat] of ['先攻','统率','武力','智力'].entries()){
  const row=brief[i+2];assert(row.includes('黄盖'+stat)&&row.includes('曹操'+stat));
  assert.equal((row.match(/data-proof=/g)||[]).length,i===2?1:2);
  assert(row.startsWith(i===2?'mixed':'same'));
 }
 fields.rrDiffKind.value='diff';panel.oninput({stopPropagation(){}});
 assert.deepEqual(renderedRows(),[brief[0],brief[4]]);
 fields.rrDiffKind.value='';fields.rrDiffQuery.value='曹操统率';panel.oninput({stopPropagation(){}});
 assert.deepEqual(renderedRows(),[brief[3]]);
 console.log('PASS: 黄盖 and 曹操 share one row, one changed troop count and one missing stat stay aligned');
 {
  const attack=['周泰','甘宁'],defense=['司马懿','郭嘉'],stats=['先攻','统率','武力','智力'];
  const sample={attack:attack.map(name=>({name})),defense:defense.map(name=>({name})),lines:[box(48,20,'【阵营加成】')]};
  const facts=[stageFlow[10]];
  for(const [side,names] of [attack,defense].entries())for(const target of names)for(const stat of stats){
   facts.push({kind:'bonus',scope:'阵营加成',target,targetSide:ctx.wings[side],stat,amount:10,unit:'%'});
  }
  // The screenshot has 郭嘉 before 司马懿 in OCR order, unlike the drill.
  for(const [i,name] of attack.entries())for(const [j,stat] of stats.entries()){
   const y=60+40*(i*4+j),prefix=j===1?'※ ':!i&&!j?'《 ':'';
   sample.lines.push(box(80,y,`${prefix}【${name}】${stat}提高10%。`),box(880,y,`【${defense[1-i]}】${stat}提高10%。`));
  }
  const run={flow:facts,flowViews:facts.map(e=>({side:e.targetSide?ctx.wings.indexOf(e.targetSide):null,html:e.target+(e.stat||'')}))};
  ctx.current=sample;fields.rrDiffQuery.value='';
  const draw=()=>{vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);ctx.showFlowDiff(panel,sample,run);return renderedRows()};
  const rows=draw();assert.equal(rows.length,9);
  for(const [i,row] of rows.slice(1).entries()){
   assert(row.startsWith('same'),row);
   const n=Math.floor(i/4),stat=stats[i%4];
   assert(row.includes(attack[n]+stat)&&row.includes(defense[n]+stat));
   assert.match(row,new RegExp(`data-proof="${2+i*2}".*data-proof="${3+(i%4+4*(1-n))*2}"`));
  }
  assert.doesNotMatch(rendered(),/仅演练|待核对|仅采集/);
  assert.equal(sample.lines[1].text,'《 【周泰】先攻提高10%。');
  sample.lines[3].text='※【周泰】统率提高9%。';
  fields.rrDiffKind.value='diff';const changes=draw();
  assert.equal(changes.length,1);assert.match(changes[0],/周泰统率/);
  fields.rrDiffKind.value='';
  console.log('PASS: 周泰/司马懿 and 甘宁/郭嘉 camp rows match across OCR icons and retain real differences');
 }
 const formation=roster.map(e=>({kind:'bonus',scope:'阵型效果',target:e.name,targetSide:e.side,stat:'增伤',amount:8,unit:'%'}));
 const archive={...camp,lines:formation.map(event=>({text:`【阵型】生效,【${event.target}】增伤提高8%。`,event})).reverse()};
 ctx.current=archive;fields.rrDiffQuery.value='';
 vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 ctx.showFlowDiff(panel,archive,{flow:formation,flowViews:formation.map((e,side)=>({side,html:e.target}))});
 assert.equal(renderedRows().length,1);
 assert.match(rendered(),/data-proof="2" data-wing="attack".*data-proof="1" data-wing="defense"/);
 for(const wrong of [box(190,144,'先攻提高10%。'),box(190,101,'先攻提高10%。',2),box(980,101,'先攻提高10%。'),box(190,101,'伤害提高10%。')]){
  const test=ctx.flowRows(camp,[camp.lines[2],box(65,100,'【黄盖】'),wrong]);
  assert(test.every(e=>e.mergedInto==null));
 }
 fields.rrDiffQuery.value='';ctx.current=report;
 vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 console.log('PASS: split camp bonuses, both OCR orders, interleaved armies, search, proof and diff');
}
{
 const box=(x,y,text,page=2)=>({x,y,text,page,raw:text});
 const troops={attack:[{name:'黄盖'},{name:'孙权'}],defense:[{name:'甘宁'},{name:'周泰'}]};
 const titles=[box(49,30,'【攻击阵容】',0),box(909,30,'【防守阵容】',0)];
 const stage=box(48,583,'【阵型效果】',1),prefix=box(85,229.5,'【锥形阵】'),hero=box(219,228,'生效,【孙权】'),stat=box(459,228.5,'免伤增加4%。');
 const capture={...troops,lines:[...titles,box(48,240,'【兵种克制】',0),box(61,304,'队伍被弓兵克制。',0),stage,
  hero,stat,prefix,box(945,229.5,'【锥形阵】生效,这【周泰】免伤增加4%。'),
  box(1079,268,'生效,※【甘宁】增伤增加4%。'),box(85,269,'【锥形阵】生效,【黄盖】增伤增加4%。'),box(945,269.5,'【锥形阵】'),
  box(85,309,'【残缺阵型】'),box(48,367,'【兵种特性】'),box(48,588,'【技术加成】'),box(85,314,'【枪锐】效果生效,',3),
  {...box(355,314,'【枪兵系】队伍武将统率提高7%。',3),event:{kind:'bonus',scope:'兵系科技',targetSide:'attack',target:'全队',stat:'统率',amount:7,unit:'%'}},
  box(49,365,'【将缘加成】',4),box(945,409,'【弯弓饮羽】将缘效果生效。',4)]};
 const before=JSON.stringify(capture);
 ctx.current=capture;
 const entries=vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 assert.equal(entries[5].text,'【锥形阵】生效,【孙权】免伤增加4%。');
 assert.equal(entries[9].text,'【锥形阵】生效,※【甘宁】增伤增加4%。');
 assert.equal(entries[15].text,'【枪锐】效果生效,【枪兵系】队伍武将统率提高7%。');
 assert.equal(JSON.stringify(capture),before);
 const flow=ctx.wings.flatMap(targetSide=>troops[targetSide].map(({name},i)=>({kind:'bonus',target:name,targetSide,scope:'阵型效果',formation:'锥形阵',stat:i?'免伤':'增伤',unit:'%',amount:4})));
 ctx.showFlowDiff(panel,capture,{flow,flowViews:flow.map(e=>({side:ctx.wings.indexOf(e.targetSide),html:e.target}))});
 checkOrder('兵种克制','队伍被弓兵克制','阵型效果','data-proof="11"','data-proof="10"','data-proof="6"','data-proof="9"','残缺阵型','兵种特性','技术加成','枪锐','将缘加成','弯弓饮羽');
 assert.equal((rendered().match(/rrDiffRow same/g)||[]).length,2);
 const changed=ctx.compareFlows(capture,capture.lines,flow.map(e=>e.target==='甘宁'?{...e,amount:5}:e),entries);
 const gan=changed.find(p=>p.b?.target==='甘宁');
 assert.deepEqual([gan.state,gan.delta,gan.a.index],['changed',1,9]);
 fields.rrDiffQuery.value='【锥形阵】生效,【孙权】';panel.oninput({stopPropagation(){}});
 assert.deepEqual([...rendered().matchAll(/data-proof="(\d+)"/g)].map(m=>+m[1]),[6,9]);
 const title={kind:'stage',target:'将缘加成'};
 const bond={kind:'setting',scope:'将缘加成',stat:'弯弓饮羽',target:'全队',targetSide:'defense',value:true};
 const legacy={...bond,scope:undefined,value:'将缘已激活'};
 const captured={text:'【弯弓饮羽】将缘效果生效。',side:'defense'};
 for(const event of [bond,legacy])assert.deepEqual(Array.from(compare([captured],[event]),p=>p.state),['same']);
 assert.equal(compare([{...captured,text:'【弯弓饮羽】将缘效果未生效。'}],[bond])[0].state,'changed');
 assert.equal(compare([captured],[{...legacy,value:'不同排，未生效'}])[0].state,'changed');
 assert.equal(compare([{text:captured.text}],[])[0].state,'uncertain');
 for(const changed of [{stat:'有凤来仪'},{targetSide:'attack'}]){
  assert.deepEqual(Array.from(compare([captured],[{...bond,...changed}]),p=>p.state).sort(),['real','sim']);
 }
 fields.rrDiffQuery.value='将缘';
 ctx.showFlowDiff(panel,capture,{flow:[title,bond],flowViews:[{side:null,html:'【将缘加成】'},{side:1,html:'【弯弓饮羽】将缘效果生效。'}]});
 assert.equal((rendered().match(/rrDiffRow same/g)||[]).length,2);
 checkOrder('【将缘加成】','data-proof="18"','【弯弓饮羽】','data-proof="19" data-wing="defense"');
 assert.doesNotMatch(rendered(),/仅演练|仅采集|待核对/);
 fields.rrDiffKind.value='diff';panel.oninput({stopPropagation(){}});assert.doesNotMatch(rendered(),/将缘|弯弓饮羽/);
 fields.rrDiffKind.value='';
 console.log('PASS: bond heading, active effect, legacy wording, side, name, blocked effect and diff filter');
 for(const bad of [{...stat,page:3},{...stat,y:268},{...stat,x:1200},{...stat,text:'免伤增加%。'}]){
  assert(ctx.flowRows(capture,[stage,hero,bad,prefix]).every(e=>e.mergedInto==null));
 }
 fields.rrDiffQuery.value='';ctx.current=report;
 vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 console.log('PASS: formation boxes in source order, original sections, search, proof and partial OCR');
}
{
 // Use the actual drill output against the two OCR rows in a max-level bow report.
 const engine=require('./check_drill_batch.cjs');
 const sides=[1000,4000].map((troop,i)=>({shape:15503,troop,morale:100,research:i?{4:10}:{1:7},
  heroes:[10101,10102,10103].map(id=>({id,level:40,troops:8000}))}));
 const oldArms=engine.heroes.map(h=>h.arms),oldTroop=engine.armyRules.troops[4000];
 let run;
 try{
  for(const h of engine.heroes)h.arms=[1,4];
  engine.armyRules.troops[4000]={...engine.armyRules.troops[1000],arm:4,name:'弓兵'};
  run=engine.window.simulateRealReport(sides,31,{},[]);
 }finally{
  engine.heroes.forEach((h,i)=>h.arms=oldArms[i]);
  if(oldTroop)engine.armyRules.troops[4000]=oldTroop;else delete engine.armyRules.troops[4000];
 }
 const ids=Array.from(run.flow.keys()).filter(i=>run.flow[i].scope==='兵系科技');
 const passiveIds=Array.from(run.flow.keys()).filter(i=>run.flow[i].skill==='弦惊'&&run.flow[i].target!=='全队');
 assert.equal(passiveIds.length,9);
 assert(passiveIds[0]>run.flow.findLastIndex(e=>e.kind==='prepare'&&!e.round));
 assert(passiveIds.at(-1)<run.flow.findIndex(e=>e.kind==='order'));
 const effects=passiveIds.map(i=>run.flow[i]);
 assert.deepEqual(effects.map(e=>[e.target,e.stat]),[0,1,2].flatMap(j=>['武力','智力','统率'].map(stat=>[engine.heroes[j].name,stat])));
 const observed=effects.map(({target,stat,total})=>({event:{kind:'bonus',target,targetSide:'defense',stat,amount:10,unit:'',total}}));
 assert(compare(observed,effects).every(p=>p.state==='same'));
 observed[0].event.total++;
 assert.equal(compare(observed,effects).filter(p=>p.state==='changed').length,1);
 for(const i of passiveIds)assert(run.reportHtml.includes(run.flowViews[i].html));
 const flow=ids.map(i=>run.flow[i]),flowViews=ids.map(i=>run.flowViews[i]);
 assert.deepEqual(flow.map(e=>e.stat),['统率','武力','智力','统率','武力','智力','武力/智力/统率']);
 assert.equal(flowViews[6].html.replace(/<[^>]+>/g,''),'【弦惊】满级效果生效，【弓兵系】队伍武将武力/智力/统率额外增加10点。');
 const box=(x,y,text)=>({x,y,page:3,text,raw:text});
 const title=box(48,15,'【技术加成】'),prefix=box(945,182,'【弦惊】满级效果生效,【弓兵系】队伍武将武力/智力/统'),suffix=box(945,222,'额外增加10点。');
 const rates=flow.slice(0,6).map((event,i)=>({...box(i<3?85:945,50+i%3*40,flowViews[i].html.replace(/<[^>]+>/g,'')),event}));
 const sample={...report,lines:[...report.lines.slice(0,2),title,...rates,prefix,suffix]};
 const original=JSON.stringify(sample);
 ctx.current=sample;
 const entries=vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 assert.equal(entries[10].mergedInto,9);assert.equal(entries[9].event.amount,10);
 const fullText=flowViews[6].html.replace(/<[^>]+>/g,'');
 assert.equal(entries[9].text,fullText);
 for(const tail of ['统之三','统之','统三','统率三','纟三','三','','统率']){
  const clipped=box(945,182,prefix.text.slice(0,-1)+tail);
  const [,bonus,continuation]=ctx.flowRows(sample,[title,clipped,suffix]);
  assert.equal(continuation.mergedInto,1,tail);
  assert.equal(bonus.text,fullText);
  assert.equal(bonus.raw,clipped.text+' '+suffix.text);
  assert.equal(bonus.event.targetSide,'defense');
 }
 const splitBadge=ctx.flowRows(sample,[title,prefix,box(1820,184,'三'),suffix,box(48,270,'【建筑加成】')]);
 assert.deepEqual(Array.from(splitBadge.filter(e=>e.mergedInto==null),e=>e.text),[title.text,fullText,'【建筑加成】']);
 const obscured=box(945,182,prefix.text+'之三');
 const nine=ctx.flowRows(sample,[title,obscured,box(945,222,'额外增加9点。')])[1];
 assert.equal(nine.text,fullText.replace('10点','9点'));
 assert.equal(nine.event.amount,9);
 for(const other of [prefix.text+'御',prefix.text.replace('弦惊','枪锐'),prefix.text.slice(0,-1)+'先攻']){
  assert(ctx.flowRows(sample,[title,box(945,182,other),suffix]).every(e=>e.mergedInto==null));
 }
 assert.equal(JSON.stringify(sample),original);
 const check=()=>ctx.compareFlows(sample,sample.lines,flow,ctx.flowRows(sample,sample.lines)).filter(p=>p.b);
 assert.deepEqual(Array.from(check(),p=>p.state),Array(7).fill('same'));
 fields.rrDiffQuery.value='弦惊';ctx.showFlowDiff(panel,sample,{flow,flowViews});
 assert.equal((rendered().match(/rrDiffRow same/g)||[]).length,4);
 assert.match(rendered(),/data-proof="10" data-wing="defense"/);
 assert.doesNotMatch(rendered(),/待核对|仅演练|仅采集|data-proof="11"/);
 fields.rrDiffKind.value='diff';panel.oninput({stopPropagation(){}});assert(!rendered().includes('弦惊'));
 sample.lines[10]={...suffix,text:'额外增加9点。'};
 assert.deepEqual(Array.from(check().filter(p=>p.state!=='same'),p=>[p.state,p.delta]),[['changed',1]]);
 sample.lines.splice(9,2,{...prefix,text:prefix.text+'率'+suffix.text});
 assert.deepEqual(Array.from(check(),p=>p.state),Array(7).fill('same'));
 for(const bad of [{...suffix,page:4},{...suffix,x:85},{...suffix,y:309},{...suffix,text:'额外增加点。'}]){
  const lines=[title,prefix,bad];assert(ctx.flowRows(sample,lines).every(e=>e.mergedInto==null));
 }
 fields.rrDiffQuery.value=fields.rrDiffKind.value='';ctx.current=report;
 vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 console.log('PASS: bow tech report, wrapped capture, one proof, amount difference and filters');
}
{
 const engine=require('./check_drill_batch.cjs');
 const names=['太史慈','甘宁'],ids=[10205,10206];
 const team=members=>({shape:15503,troop:1000,morale:100,heroes:members.map(id=>({id,level:40,troops:8000}))});
 const oldHeroes=engine.byHero,oldImg=engine.img;
 let run;
 try{
  engine.img=(id,name,cls)=>`<img class="${cls}" alt="${name}">`;
  engine.byHero=new Map(oldHeroes);
  ids.forEach((id,i)=>engine.byHero.set(id,{...engine.heroes[i],id,name:names[i]}));
  run=engine.window.simulateRealReport([team([10103]),team(ids)],31,{},[]);
 }finally{engine.byHero=oldHeroes;engine.img=oldImg}
 const start=run.flow.findIndex(e=>e.target==='被动阶段');
 const flow=run.flow.slice(start,start+3),flowViews=run.flowViews.slice(start,start+3);
 assert.deepEqual(Array.from(flow.slice(1),e=>e.target).sort(),names.slice().sort());
 const sample={attack:[],defense:names.map(name=>({name})),lines:[{text:'被动阶段'},...flow.slice(1).map(({target})=>({
  text:`【${target}】的兵力招降增加6.5%(6.5%)。`,event:{kind:'bonus',target,stat:'兵力招降',amount:6.5,total:6.5,unit:'%',scope:''}
 }))]};
 for(const view of flowViews.slice(1)){
  assert(run.reportHtml.includes(view.html));assert.match(view.html,/readyIcon.*data-report-actor=.*data-report-bond="33035".*弯弓饮羽.*将缘已激活/);
 }
 ctx.current=sample;vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 ctx.showFlowDiff(panel,sample,{flow,flowViews});
 assert.equal((rendered().match(/rrDiffRow same/g)||[]).length,3);
 assert.equal((rendered().match(/bondReady/g)||[]).length,2);
 assert.doesNotMatch(rendered(),/仅演练|仅采集|待核对/);
 const check=lines=>Array.from(ctx.compareFlows(sample,lines,flow),p=>p.state);
 const [stage,first,second]=sample.lines;
 const legacy=[{kind:'stage',target:'被动阶段'},first.event,second.event];
 assert(ctx.compareFlows(sample,sample.lines,legacy).every(p=>p.state==='same'));
 assert.deepEqual(check([stage,second,first]),['same','same','same']);
 for(const field of ['amount','total'])assert.deepEqual(check([stage,{...first,event:{...first.event,[field]:7}},second]),['same','changed','same']);
 assert(check([stage,second]).includes('sim'));
 assert(check([stage,first,{text:'【武将战具】'},second]).includes('real'));
 ctx.current=report;vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 console.log('PASS: per-hero bond views, passive recruit amount, total, missing hero and later equipment');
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
    const middle=document.querySelector('.rrDiffHead [aria-hidden]').getBoundingClientRect();
    const matches=[...document.querySelectorAll('.rrDiffSame')];
    if(matches.length!==3||getComputedStyle(document.querySelector('.rrDiffGrid')).backgroundImage!=='none')fail.push('match count or gradient');
    for(const match of matches){
     const b=match.getBoundingClientRect();
     if(Math.abs(b.left+b.right-grid.left-grid.right)>1||b.width!==middle.width)fail.push('match position');
     if(!match.parentElement.matches('.rrDiffRow.same'))fail.push('inline match');
    }
    if(matches[0].getBoundingClientRect().bottom>matches[1].getBoundingClientRect().top)fail.push('roster overlap');
    for(const match of matches.slice(0,2)){
     const cells=[...match.parentElement.querySelectorAll('[data-wing]')].map(c=>c.getBoundingClientRect());
     if(cells.length!==4||cells.some((c,i)=>c.top!==cells[0].top||i&&c.left<cells[i-1].right))fail.push('split row');
     for(const tag of ['small','label']){
      const [a,b]=match.parentElement.querySelectorAll(tag+'.rrLineNo');
      if(a.getBoundingClientRect().bottom>b.getBoundingClientRect().top)fail.push('overlapping line numbers');
     }
    }
    for(const cell of document.querySelectorAll('.rrDiffRow.same>[data-wing]')){
     const style=getComputedStyle(cell);
     if(style.backgroundColor!=='rgba(0, 0, 0, 0)'||style.backgroundImage!=='none')fail.push('highlighted match');
    }
    const numbers=[...document.querySelectorAll('.rrLineNo')];
    if(numbers.length!==22)fail.push('count '+numbers.length);
    for(const n of numbers){
     const b=n.getBoundingClientRect(),cell=n.nextElementSibling.getBoundingClientRect();
     const x=n.matches('label')?middle.right:grid.left;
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
function replaySample(sample){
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
 return {engine,lineups,run,joined};
}
if(process.argv.includes('--shield-sample')){
 const sample=JSON.parse(fs.readFileSync(0,'utf8'));
 const {engine,lineups,run,joined}=replaySample(sample);
 const moves=run.flow.filter(e=>e.kind==='move'&&e.actorSide==='defense');
 const shields=run.flow.filter(e=>e.skill==='盾坚'&&e.kind==='shield');
 assert(moves.length>0);assert.equal(shields.length,moves.length);
 for(const e of moves){
  const i=run.flow.indexOf(e),max=lineups[1].heroes.find(h=>h.name===e.actor).troops;
  assert.deepEqual(Array.from(run.flow.slice(i-2,i),s=>[s.target,s.skill,s.amount]),[[e.actor,'盾坚',Math.ceil(max/40)],[e.actor,'举盾',Math.ceil(max/50)]]);
 }
 const lower=structuredClone(lineups);lower[1].research[3]=9;
 const rerun=engine.window.simulateRealReport(lower,31,{},sample.stats);
 assert(!rerun.flow.some(e=>e.kind==='shield'&&e.skill==='盾坚'));
 assert(rerun.flow.some(e=>e.kind==='shield'&&e.skill==='举盾'));
 const opening=pairs=>pairs.filter(p=>p.a?.index>=203&&p.a.index<=211);
 const capture=ctx.flowRows(sample,sample.lines);
 assert.deepEqual(Array.from(opening(joined).filter(p=>p.state!=='same'),p=>[p.a.index+1,p.state]),[[206,'real']]);
 const first=opening(joined).find(p=>p.a.index===209);
 assert.deepEqual([first.b.skill,first.b.amount],['盾坚',218]);
 const next=opening(joined).find(p=>p.a.index===210);
 assert.deepEqual([next.b.skill,next.b.amount],['举盾',174]);
 let matched=false;
 for(let seed=1;seed<=32;seed++){
  const replay=engine.window.simulateRealReport(lineups,seed,{},sample.stats);
  const rows=opening(ctx.compareFlows(sample,sample.lines,replay.flow,capture));
  if(rows.length===9&&rows.every(p=>p.state==='same')){
   console.log('PASS: captured lines 204-212 all matched with two resistance layers, seed',seed);
   matched=true;break;
  }
 }
 assert(matched);
 console.log('PASS: shield tech per movement and level 9 exclusion');
}
if(process.argv.includes('--formation-sample')){
 const sample=JSON.parse(fs.readFileSync(0,'utf8'));
 ctx.current=sample;
 const entries=vm.runInNewContext('actualFlow=flowRows(current,current.lines)',ctx);
 const flow=ctx.wings.flatMap(targetSide=>sample[targetSide].map(({name},i)=>({kind:'bonus',scope:'阵型效果',formation:'锥形阵',targetSide,target:name,stat:i===2?'免伤':'增伤',amount:4,unit:'%'})));
 fields.rrDiffQuery.value='锥形阵';fields.rrDiffKind.value='bonus';fields.rrDiffRound.value='';
 ctx.showFlowDiff(panel,sample,{flow,flowViews:flow.map(e=>({side:ctx.wings.indexOf(e.targetSide),html:e.target+'锥形阵'}))});
 const rows=rendered().split('<div class="rrDiffRow ').slice(1);
 assert.equal(rows.length,3);
 for(const [i,row] of rows.entries()){
  assert(row.startsWith('same'));
  const proofs=[...row.matchAll(/data-proof="(\d+)"/g)].map(m=>Number(m[1]));
  assert.deepEqual(proofs.map(n=>entries[n-1].event.target),[sample.attack[i].name,sample.defense[i].name]);
  console.log('PASS:',sample.attack[i].name,sample.defense[i].name,proofs);
 }
}
if(process.argv.includes('--tech-sample')){
 const sample=JSON.parse(fs.readFileSync(0,'utf8'));
 const {run,joined}=replaySample(sample);
 for(const [stat,skill] of [['统率','韬锋'],['智力','卓策']]){
  const rows=joined.filter(p=>p.a?.scope==='属性科技'&&p.a.stat===stat&&p.a.amount===20);
  assert.deepEqual(Array.from(rows,p=>p.a.targetSide).sort(),['attack','defense']);
  for(const p of rows){
   assert.deepEqual([p.b?.skill,p.b?.amount,p.state],[skill,20,'same']);
   console.log('PASS: capture',p.a.index+1,p.a.targetSide,skill,stat,'+20',p.state);
  }
  assert.equal(run.reportHtml.split(`${skill} +20 点`).length-1,6);
 }
}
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
 // Brief rows follow drill layout. Every proof must still appear once, with combat in source order.
 function checkProofs(){
  const proofs=[...rendered().matchAll(/data-proof="(\d+)"/g)].map(m=>+m[1]);
  const combat=n=>sample.lines[n-1].round>0;
  assert.deepEqual(proofs.filter(combat),sourceLines.filter(combat));
  assert.deepEqual(proofs.sort((a,b)=>a-b),sourceLines);
 }
 checkProofs();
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
  const {engine,lineups,run,joined}=replaySample(sample);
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
  checkProofs();
  assert.equal((rendered().match(/<div data-wing=/g)||[]).length,new Set(run.flowViews).size);
  console.log('PASS: six-hero replay',run.flow.length,'events,',matched.length,'paired, all source lines rendered');
 }
}
