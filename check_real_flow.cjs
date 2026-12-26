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
assert.deepEqual(Array.from(rows,p=>p.state),['same','changed','sim']);
assert.equal(rows[0].a.index,1);assert.equal(rows[1].delta,-55);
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
assert.equal(compare([loss],[{...damage,amount:1},damage])[0].state,'same');
assert.equal(compare([],[]).length,0);
assert.equal(compare(Array(1500).fill(loss),Array(1500).fill(damage)).length,1500);
console.log('PASS: structured facts, independent text, missing rows, mirrors, critical hits, controls, deltas and long reports');
if(process.argv.includes('--sample')){
 const sample=JSON.parse(fs.readFileSync(0,'utf8'));
 const facts=sample.lines.filter(row=>row.kind).map(({text,raw,...row})=>({...row,text:'展示内容已替换'}));
 const diff=()=>ctx.compareFlows(sample,sample.lines,facts).filter(p=>!['same','uncertain'].includes(p.state));
 assert.equal(diff().length,0);
 const hit=facts.find(e=>e.kind==='loss'&&e.actor&&!e.inferred&&e.amount>0);
 hit.amount+=10;
 assert.deepEqual(Array.from(diff(),p=>p.delta),[10]);
 console.log(`PASS: ${sample.lines.length} lines, display rewrite produced 0 differences, one +10 change found`);
}
