'use strict';
// Exercise the same stream reader and review click handler against delayed, split UTF-8.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function part(file,from,to){
 const text=fs.readFileSync(file,'utf8'),a=text.indexOf(from),b=text.indexOf(to,a);
 assert(a>=0&&b>a);return text.slice(a,b);
}
const nodes={},$=id=>nodes[id]??={textContent:'',classList:{add(){},toggle(){}},replaceChildren(){this.textContent=''},append(s){this.textContent+=s},get firstChild(){return this.textContent}};
const heroes=require('./apk-1.0.7.0/heroes.json').heroes.filter(h=>h.isUnlock);
const r={attack:[{name:'马超'}],defense:[{name:'孙权'}],inferred:{attack:{troop:2003},defense:{troop:4001}}};
const ctx={$,r,current:r,heroes,heroesByName:new Map(heroes.map(h=>[h.name,h])),armyRules:require('./apk-1.0.7.0/army-rules.json'),
 wings:['attack','defense'],items:[],id:'test',teamsReady:Promise.resolve(),playerName:'fixture',TextDecoderStream,
 window:{reportDeckUI:{async renderAnalysis(node,text){node.textContent=text;return true}}},linkReviewSkills(){ctx.linked=true},
 detail:{querySelector:()=>$('usage')},usageTable:()=>'',tokens:()=>''};
vm.runInNewContext(part('team-ai.js','async function consume('," $('teamRequest').onsubmit")+
 part('real-reports.js','function supplementMatchups(','let request=0;')+
 part('real-reports.js','async function api(','function handle(')+part('real-reports.js',"$('rrAI').onclick=async",'showPage(0);lines();'),ctx);
async function main(){
 let send,finish;
 ctx.fetch=async(url,options)=>{
  assert.equal(url,'/api/real-analysis');assert.equal(JSON.parse(options.body).stream,true);
  return new Response(new ReadableStream({start(c){
   send=(type,data)=>{for(const byte of Buffer.from(JSON.stringify({type,data})+'\n'))c.enqueue(Uint8Array.of(byte))};
   finish=()=>c.close();
  }}),{headers:{'Content-Type':'application/x-ndjson'}});
 };
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const run=()=>$('rrAI').onclick({currentTarget:$('rrAI')});
 const pending=run();await tick();assert.match($('rrSummary').textContent,/等待/);
 send('summary','对照');await tick();assert.equal($('rrSummary').textContent,'对照');
 send('summary','先攻');await tick();
 assert.equal($('rrSummary').textContent,'对照先攻');assert.equal($('rrThinking').hidden,false);
 send('output','进攻方');await tick();assert.equal($('rrAnswer').textContent,'进攻方');
 const answer='| 进攻方克制 | 曹仁、典韦、郭嘉 | 盾兵 |';
 send('result',{answer,tokens:{reported:12}});finish();await pending;
 const text=$('rrAnswer').textContent;
 assert(text.startsWith(answer));assert.equal(r.tokens.reported,12);assert(ctx.linked);
 assert.equal(text.match(/进攻方克制/g).length,1);
 assert.match(text,/进攻方被克制.*枪兵克骑兵/);
 assert.match(text,/防守方克制.*弓兵克枪兵/);
 assert.match(text,/防守方被克制.*盾兵克弓兵/);
 assert.equal(ctx.supplementMatchups(text,r),text);
 const neutral=ctx.supplementMatchups('',{...r,inferred:{attack:{troop:4002},defense:{}}});
 assert.match(neutral,/白马义从不计兵种克制/);assert.equal(neutral.match(/待核对/g).length,4);
 const interrupted=run();await tick();send('output','已接收');finish();await interrupted;
 assert.equal($('rrAnswer').textContent,'已接收');assert.match($('rrAIStatus').textContent,/提前结束/);
 assert.equal($('rrThinking').hidden,true);assert.equal($('rrAI').disabled,false);
 ctx.fetch=async()=>Response.json({answer:'普通响应',tokens:{reported:25}});await run();
 assert.match($('rrAnswer').textContent,/普通响应[\s\S]*本地补充/);assert.equal(r.tokens.reported,25);
 assert.match($('rrSummary').textContent,/非流式/);
 const noSummary=runStream();
 async function runStream(){
  const res=new Response(JSON.stringify({type:'result',data:{answer:text,tokens:{reported:27}}})+'\n',{headers:{'Content-Type':'application/x-ndjson'}});
  ctx.fetch=async()=>res;await run();
  assert.equal($('rrAnswer').textContent,text);assert.match($('rrSummary').textContent,/未提供公开思考摘要/);
 }
 await noSummary;
 console.log('PASS: incremental summary and text, UTF-8 boundaries, interrupted response and JSON fallback');
}
main().catch(e=>{console.error(e);process.exitCode=1});
