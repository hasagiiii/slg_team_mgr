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
 // Opening a local history item never submits another AI request. A slow
 // response for a previous selection must not replace the current selection.
 ctx.time=String;ctx.num=String;ctx.esc=String;
 ctx.window.reportDeckUI.bindReport=()=>{};
 const fakeNode=()=>({children:[],classList:{toggle(){}},append(...items){this.children.push(...items)},
  replaceChildren(){this.children=[]},set textContent(s){this.children=[s]},
  get textContent(){return this.children.map(c=>c.textContent??c).join('')}});
 ctx.document={createElement:fakeNode};nodes.rrHistoryContent=fakeNode();
 $('rrHistoryClose').focus=()=>{};$('rrHistory').scrollIntoView=()=>{};
 const call={model:'fixture',ok:true,at:'2026-12-27',input:10,output:12,total:22};
 r.tokens.calls=[{...call,callId:'legacy'},{...call,callId:'one',reviewId:'one'},{...call,callId:'two',reviewId:'two',ok:false}];
 vm.runInNewContext(part('real-reports.js','function tokens(r)','function title(r)'),ctx);
 const history=ctx.usageTable(r);
 assert.deepEqual([...history.matchAll(/data-review-index="(\d+)"/g)].map(m=>+m[1]),[2,1,0]);
 assert.equal(history.match(/>查看复盘<\/button>/g).length,1);
 assert.equal(history.match(/>查看详情<\/button>/g).length,2);
 assert.equal(history.match(/data-remove-review/g).length,3);
 let requests=0,resolveFirst;
 ctx.fetch=async(url,options)=>{
  assert.equal(url,'/api/real-reports');const body=JSON.parse(options.body);
  assert.equal(body.action,'review');assert.equal(body.id,'test');requests++;
  if(body.reviewId==='one'&&requests===1)return new Promise(resolve=>resolveFirst=resolve);
  return Response.json(body.reviewId==='two'?{error:'连接中断',answer:'部分结果'}:{answer:'历史正文',summary:'历史摘要'});
 };
 ctx.bindReviewHistory(r,'test');
 const click=i=>$('rrUsage').onclick({target:{closest:()=>({dataset:{reviewIndex:i},setAttribute(){},removeAttribute(){},querySelector:()=>({focus(){}})})}});
 const live=$('rrAnswer').textContent;
 await click(0);assert.equal(requests,0);assert.match($('rrHistoryContent').textContent,/只保存了用量/);
 const first=click(1);await click(2);resolveFirst(Response.json({answer:'过时响应'}));await first;
 assert.match($('rrHistoryContent').textContent,/连接中断.*部分结果/);assert.doesNotMatch($('rrHistoryContent').textContent,/过时响应|本地补充/);
 await click(1);assert.match($('rrHistoryContent').textContent,/历史摘要.*历史正文/);
 assert.equal($('rrAnswer').textContent,live);$('rrHistoryClose').onclick();assert($('rrHistory').hidden);
 const remove=i=>$('rrUsage').onclick({target:{closest:()=>({dataset:{reviewIndex:i}}),hasAttribute:name=>name==='data-remove-review'}});
 await click(1);const beforeDelete=requests;
 ctx.confirm=()=>false;await remove(1);
 assert.equal(requests,beforeDelete);assert.equal(r.tokens.calls.length,3);assert(!$('rrHistory').hidden);
 ctx.confirm=()=>true;
 const removed=[];
 ctx.fetch=async(url,options)=>{
  assert.equal(url,'/api/real-reports');const body=JSON.parse(options.body);
  assert.equal(body.action,'removeReview');assert.equal(body.confirm,true);assert.equal(body.id,'test');
  removed.push(body.callId);
  const calls=r.tokens.calls.filter(c=>c.callId!==body.callId);
  return Response.json({calls,reported:calls.length*22,unknown:0});
 };
 $('rrUsage').querySelector=()=>({setAttribute(){},removeAttribute(){},querySelector:()=>({focus(){}})});
 r.liveCallId='two';await remove(0);assert(!$('rrHistory').hidden);assert.equal(r.tokens.reported,44);
 await remove(0);assert($('rrHistory').hidden);assert.equal($('rrAnswer').textContent,live);
 await remove(0);assert.equal($('rrAnswer').textContent,'');assert($('rrThinking').hidden);
 assert.deepEqual(removed,['legacy','one','two']);assert.equal(r.tokens.calls.length,0);
 assert.doesNotMatch($('rrUsage').innerHTML,/data-review-index/);assert.equal($('rrAI').disabled,false);
 console.log('PASS: cancel, delete individual reviews, retain unrelated answers, empty history');
 console.log('PASS: legacy, interrupted and successful review details, independent live answer, stale responses');
 console.log('PASS: incremental summary and text, UTF-8 boundaries, interrupted response and JSON fallback');
}
main().catch(e=>{console.error(e);process.exitCode=1});
