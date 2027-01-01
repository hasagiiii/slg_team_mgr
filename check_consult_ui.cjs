'use strict';
// Exercise the real consultation panel with a local Markdown module and mocked AI stream.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),http=require('node:http');
const run=require('node:util').promisify(require('node:child_process').execFile);
const browser=process.env.CHROME_PATH||['ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA'].flatMap(k=>
 ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p=>path.join(process.env[k]||'',p))).find(p=>fs.existsSync(p));
assert(browser,'Set CHROME_PATH to run the consultation layout test');
const read=p=>fs.readFileSync(p,'utf8');
const src=read('team-ai.js'),panel=src.slice(src.indexOf(' setupConsult();'),src.lastIndexOf('})();'));
const snapshot=src.slice(src.indexOf(' function planStyles('),src.indexOf(' function planPages('))+
 src.slice(src.indexOf(' async function snapshotImage('),src.indexOf(' const ascii='));
const modulePath='./vendor/markdown-it/markdown-it.esm.min.mjs';
const answer=['## 配速建议','> **先手**','','1. 调整站位，装备**青龙刀**和苦肉计','2. 提高 `先攻`，青龙刀不可重复','','|武将|兵种|推荐战法|宝物|顺序|','|---|---|---|---|---|','|黄盖|枪|测试|测试|1|','','<img src=x> [链接](https://example.com)','```','马超'+'x'.repeat(250),'```'].join('\n');
const caveat='**最大缺点：**额外武力攻击并非普攻，不能直接触发马超的普攻溅射和连击。';
const plain=['结论：优先调整**先攻**。','一、优化空间','• 提高先攻','【克制谁】','骑兵','被谁克制：弓兵','**注意：**保留宝物','<img src=x>'].join('\n');
const html=`<!doctype html><meta charset="utf-8"><title>pending</title>
<style>${read('catalog.css')}\n${read('pool.css')}</style>
<div id="mine"><div id="mineActions"></div><div id="peakTools"><button data-consult-team="0">一队</button><button data-consult-team="1">二队</button></div></div>
<script>
window.onerror=message=>parent.postMessage(String(message),'*');
if(!location.search)window.consultSkillsVersion=5;
if(location.search==='?jobs')window.consultSkillsVersion=7;
const $=id=>document.getElementById(id),q=s=>document.querySelector(s),click=id=>$(id).click();
const poolState={teams:[{members:[1,2,3],level:47},{members:[1],level:30}],tacit:{},training:{},tacticSlots:{},heroKit:{}};
const gearPair=()=>[],peakLevel=()=>47,byHero=new Map([[1,{name:'黄盖',face:'face',skill:'skill',mainSkill:{name:'苦肉计'}}],[2,{name:'马超',face:'face'}],[3,{name:'孙权'}]]);
const byItem=new Map([[11,{name:'青龙刀',icon:'item'}],[12,{name:'青龙',icon:'item'}]]),media={face:'/media/face.png',item:'/media/item.png',skill:'/media/skill.png'};
const playerName='test'+innerWidth,writeQueue=Promise.resolve(),answer=${JSON.stringify(answer+'\n\n'+caveat+'\n\n`**示例：**原文`')};
let finish,request,fail;
const army={level:50,troop:'枪兵',formation:'鱼鳞阵',start:5000,remaining:2450,loss:2550,heroes:[{name:'<img src=x>',remaining:2450,damage:2700,heal:150}]};
const report={ok:true,left:army,right:army,seed:5,selection:'择优',rounds:8,outcome:'平局'};
let storedTeam;
const temporaryLibrary=async()=>({add:async rows=>{storedTeam=rows[0];return [storedTeam.name]}});
army.snapshot={enemy:{members:[1,null,null],config:{research:{'65092':8}}},hp:[5000,5000,5000],morale:80};
const fetch=async(url,options)=>{
 if(url!=='/api/team-consult')return window.fetch(url,options);
 const body=JSON.parse(options.body);
 if(location.search!=='?jobs'){request=body;return {}}
 const respond=data=>({ok:true,json:async()=>data});
 if(body.action==='active')return respond({state:'missing'});
 if(body.action==='start'){
  sessionStorage.count=Number(sessionStorage.count||0)+1;sessionStorage.rid=body.requestId;
  sessionStorage.lastRetry=body.retryFrom||'';
  if(sessionStorage.count==='3')sessionStorage.failed=body.requestId;
 }
 if(sessionStorage.count==='3')return respond({state:'error',message:'统率50，可用40',hasBattleFeedback:true});
 if(+sessionStorage.count>=4)return respond({state:'done',result:{answer:'修正完成',battle:report}});
 if(body.requestId!==sessionStorage.rid||body.action==='resume'&&body.question)throw Error('wrong resume');
 if(body.action==='cancel'){sessionStorage.cancelled='1';return respond({state:'cancelled',message:'咨询已中止。'})}
 if(sessionStorage.count==='2'&&!sessionStorage.disconnected){sessionStorage.disconnected='1';throw TypeError('offline')}
 if(sessionStorage.count==='2')return respond({state:'done',result:{answer:'重连完成'}});
 return respond({state:'running',partial:'回答片段',offset:4});
};
async function consume(resp,emit){
 emit('output','##配速建议 黄盖 青龙刀');
 const usage=location.search?undefined:request.skill==='battle'?{elapsedMs:65000,total:6000,input:5000,output:1000,cached:2000,calls:3,context:4000,window:10000}:
  {elapsedMs:2500,total:1250,input:1000,output:250,cached:900,calls:2,context:900,window:10000};
 return new Promise((resolve,reject)=>{fail=()=>reject(Error('测试中断'));finish=()=>resolve({usage,answer:request.history.length||location.search?${JSON.stringify(plain)}:answer,battle:request.skill==='battle'?report:undefined,skills:request.skill==='battle'?[{scope:'battle',category:'simulation'}]:request.history.length?undefined:[{scope:'mine',category:'heroes'},{scope:'game',category:'treasures'},{scope:'mine',category:'teams'},{scope:'mine',category:'heroes'}]})})
}
${snapshot}
${panel}
;(async()=>{
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const checkCaveat=root=>check([...root.querySelectorAll('strong')].some(el=>el.textContent==='最大缺点：'&&el.parentElement.textContent===${JSON.stringify(caveat.replaceAll('**',''))}),'Chinese bold label');
 const until=async fn=>{for(let i=0;i<400&&!fn();i++)await new Promise(r=>setTimeout(r,10));check(fn(),'timeout '+fn+' '+$('consultShareStatus').textContent)};
 const panel=$('consultPanel'),input=$('consultInput'),log=$('consultLog');
 const fits=()=>{for(const el of [panel,log,q('.consultHead'),$('consultForm')])check(el.scrollWidth<=el.clientWidth+1,'overflow '+el.id+' '+sessionStorage.phase+' '+el.scrollWidth+'/'+el.clientWidth+' '+[...panel.children].map(n=>[n.id||n.className,n.scrollWidth,n.clientWidth]).join('|'))};
 q('[data-consult-team="0"]').click();check(!request,'unexpected automatic request');
 const reload=phase=>{sessionStorage.phase=phase;location.reload()};
 const key='dianjiang.consult.1.'+playerName,rows=()=>JSON.parse(localStorage.getItem(key)||'[]');
 const historyPicks=()=>[...document.querySelectorAll('#consultRecords input')];
 const arrow=(key,options={})=>!input.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options}));
 const up=()=>arrow('ArrowUp'),down=()=>arrow('ArrowDown');
 const draft=text=>{input.value=text;input.dispatchEvent(new Event('input'))};
 window.confirm=()=>true;
 const switcher=$('consultSwitch');
 if(location.search==='?jobs'){
  if(sessionStorage.phase==='retry'){
   check(input.value==='各方案实战演练'&&sessionStorage.count==='3','failed draft restored without replay');
   click('consultSend');await until(()=>rows().length===2);
   check(sessionStorage.lastRetry===sessionStorage.failed&&!JSON.stringify(rows()).includes('统率50'),'recovered validation reference only');
   draft('各方案实战演练');click('consultSend');await until(()=>rows().length===3);
   check(!sessionStorage.lastRetry,'successful battle clears retry');
   parent.postMessage('PASS','*');return;
  }
  if(!sessionStorage.phase){
   window.openReportConsult({id:'d'.repeat(32),title:'恢复用战报'});draft('验证中止');click('consultSend');
   await until(()=>log.textContent.includes('回答片段'));reload('pending');return;
  }
  await until(()=>!$('consultRunning').hidden);fits();
  draft('另一条草稿');check($('consultSend').disabled,'parallel send');click('consultRecover');
  await until(()=>log.textContent.includes('回答片段'));fits();
  check(log.textContent.includes('恢复用战报')&&sessionStorage.count==='1','restore report once');
  click('consultStop');await until(()=>!$('consultSend').disabled);
  check(sessionStorage.cancelled&&input.value==='验证中止'&&!rows().length&&log.textContent.includes('已中止'),'cancel and restore');
  draft('重新提问');click('consultSend');await until(()=>rows().length===1);
  check(sessionStorage.count==='2'&&rows()[0].answer==='重连完成'&&rows()[0].reportId==='d'.repeat(32),'resume without duplicate');
  q('[data-consult-team="0"]').click();draft('各方案实战演练');click('consultSend');
  await until(()=>log.textContent.includes('统率50')&&!$('consultSend').disabled);
  check(!JSON.stringify(localStorage).includes('统率50'),'no raw error in storage');
  reload('retry');return;
 }
 const switchTo=label=>{
  const option=[...switcher.options].find(o=>o.textContent.includes(label));
  check(option&&!option.disabled,'missing session '+label+' '+switcher.textContent);
  switcher.value=option.value;switcher.dispatchEvent(new Event('change'));fits();
 };
 if(!sessionStorage.phase&&!location.search){
  draft('一队未发送');
  window.openReportConsult({id:'b'.repeat(32),title:'甲场战报'});draft('未发的复盘草稿');
  window.openReportConsult({id:'c'.repeat(32),title:'乙场战报'});draft('第二场初次提问');
  click('consultSend');await until(()=>finish);finish();await until(()=>rows().length===1);finish=null;
  draft('第二场追问草稿');switchTo('甲场战报');
  check(input.value==='未发的复盘草稿'&&!q('#consultLog .consultUser'),'switch to unsent report');
  reload('drafts');return;
 }
 if(sessionStorage.phase==='drafts'){
  check(input.value==='一队未发送'&&!request,'team draft restored');
  switchTo('甲场战报');check(!request&&input.value==='未发的复盘草稿'&&log.textContent.includes('甲场战报'),'unsent report restored');
  switchTo('乙场战报');check(!request&&input.value==='第二场追问草稿'&&q('#consultLog .consultUser').textContent.includes('第二场初次提问')&&$('consultTokens').title.includes('1250 tok'),'reply and draft restored');
  click('consultSend');await until(()=>finish);check(request.reportId==='c'.repeat(32)&&request.history.length===1,'restored association');
  switchTo('甲场战报');finish();await until(()=>rows().length===2);finish=request=null;
  check(input.value==='未发的复盘草稿'&&!q('#consultLog .consultUser')&&$('consultTokens').textContent==='0 tok','background response isolated');
  click('consultClear');check(!switcher.textContent.includes('甲场战报')&&switcher.textContent.includes('乙场战报'),'remove only one draft');
  click('consultHistory');click('consultClearAll');click('consultHistoryClose');
  check(!localStorage.getItem('dianjiang.consult.drafts.1.'+playerName)&&!switcher.textContent.includes('乙场战报'),'clear drafts');
  click('consultClose');q('[data-consult-team="0"]').click();sessionStorage.removeItem('phase');
 }
 if(!sessionStorage.phase){
  const launcher=$('consultLauncher');
  if(!location.search){
   const capture={id:'a'.repeat(32),title:'太史慈、周泰、甘宁 对 司马懿、曹操、郭嘉'};
   window.openReportConsult(capture);fits();
   check(!request&&input.value.includes('复盘')&&log.textContent.includes('太史慈'),'report draft without sending');
   click('consultSend');await until(()=>finish);check(request.reportId===capture.id&&!request.history.length,'first report context');
   finish();await until(()=>rows().length===1);finish=null;
   const first=rows()[0].thread;
   window.openReportConsult(capture);check(!q('#consultLog .consultUser')&&$('consultTokens').textContent==='0 tok','fresh report');
   draft('新的问题');click('consultSend');await until(()=>finish);check(!request.history.length,'same report independent');
   finish();await until(()=>rows().length===2);finish=null;check(rows()[1].thread!==first,'separate thread ids');
   click('consultNew');check(!input.value&&!q('#consultLog .consultUser')&&!log.textContent.includes('太史慈'),'empty general thread');
   draft('普通问题');click('consultSend');await until(()=>finish);check(!request.reportId&&!request.history.length,'no report leak');
   finish();await until(()=>rows().length===3);finish=null;
   click('consultHistory');q('#consultRecords article:last-child>button').click();
   draft('继续追问');click('consultSend');await until(()=>finish);
   check(request.reportId===capture.id&&request.history.length===1&&request.history[0].question.includes('复盘'),'resume first thread');
   finish();await until(()=>rows().length===4);finish=request=null;
   click('consultClear');check(rows().length===2,'clear one thread only');
   click('consultHistory');click('consultClearAll');click('consultHistoryClose');click('consultClose');q('[data-consult-team="0"]').click();
  }
  draft('队伍草稿');click('consultMin');$('mine').hidden=true;
  const rect=launcher.getBoundingClientRect();
  check(launcher.querySelector('svg')&&getComputedStyle(launcher).position==='fixed'&&rect.width>=44&&innerWidth-rect.right<=24&&innerHeight-rect.bottom<=24,'floating general entry');
  check($('consultResume').getBoundingClientRect().right<=rect.left,'resume and launcher do not overlap');
  launcher.click();fits();
  check(panel.offsetWidth&&$('consultMembers').textContent.includes('未绑定队伍')&&!$('consultPresets').offsetWidth&&!input.value,'independent general panel');
  const canvasPic=document.createElement('canvas');canvasPic.width=320;canvasPic.height=160;
  canvasPic.getContext('2d').fillText('test image',10,20);
  const picFile=new File([await new Promise(resolve=>canvasPic.toBlob(resolve))],'test.png',{type:'image/png'});
  const transfer=()=>{const data=new DataTransfer();data.items.add(picFile);return data};
  const drag=(field,type,dataTransfer)=>field.dispatchEvent(new DragEvent(type,{dataTransfer,bubbles:true,cancelable:true}));
  const pasteImage=field=>field.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer(),bubbles:true,cancelable:true}));
  const plainPaste=new DataTransfer();plainPaste.setData('text/plain','hello');
  check(input.dispatchEvent(new ClipboardEvent('paste',{clipboardData:plainPaste,cancelable:true})),'keep normal paste');
  check(drag(input,'dragover',plainPaste)&&drag(input,'drop',plainPaste),'preserve text drag');
  draft('拖放前的文字');
  const pair=transfer();pair.items.add(new File([picFile],'second.png',{type:'image/png'}));
  check(!drag(input,'dragover',pair)&&input.classList.contains('consultDrop'),'highlight file target');
  drag(input,'dragleave',pair);check(!input.classList.contains('consultDrop'),'clear highlight on leave');
  drag(input,'dragenter',pair);check(!drag(input,'drop',pair),'accept file drop');
  await until(()=>$('consultImages').querySelectorAll('img').length===2);
  check(!request&&!input.classList.contains('consultDrop')&&input.value==='拖放前的文字','two previews without sending or replacing text');fits();
  q('#consultImages button').click();q('#consultImages button').click();draft('');
  check(!pasteImage(input),'handle clipboard image');await until(()=>q('#consultImages img'));
  check(!$('consultSend').disabled&&!request,'image alone can send');fits();
  const picker=$('consultFiles');picker.files=transfer().files;picker.dispatchEvent(new Event('change'));
  await until(()=>$('consultImages').querySelectorAll('img').length===2);
  q('#consultImages button').click();check($('consultImages').querySelectorAll('img').length===1,'remove one image');
  click('consultSend');await until(()=>finish);
  check(request.images.length===1&&request.images[0].startsWith('data:image/jpeg;base64,')&&!q('#consultImages img')&&q('.consultUser .consultImages img'),'image-only payload');
  fail();await until(()=>q('#consultImages img')&&!$('consultSend').disabled);finish=null;
  click('consultClose');$('mine').hidden=false;q('[data-consult-team="0"]').click();check(!q('#consultImages img'),'no cross-chat images');
  click('consultClose');$('mine').hidden=true;launcher.click();check(q('#consultImages img'),'restore attachment');
  draft('通用问题');click('consultSend');await until(()=>finish);
  check(request.general===true&&!('team' in request)&&!('members' in request)&&request.history.length===0&&request.images.length===1&&request.question==='通用问题','no team context');
  finish();await until(()=>!$('consultShare').disabled);
  check(rows()[0].imageCount===1&&!localStorage.getItem(key).includes('base64'),'text-only history');
  q('.consultEdit:not([hidden])').click();check(q('#consultEditImages img'),'edit retains current images');
  check(!pasteImage($('consultEditText')),'edit accepts clipboard image');await until(()=>$('consultEditImages').querySelectorAll('img').length===2);
  check(!drag($('consultEditText'),'drop',transfer()),'inline edit accepts file drop');await until(()=>$('consultEditImages').querySelectorAll('img').length===3);
  drag($('consultEditText'),'drop',pair);check($('consultEditImages').textContent.includes('最多添加 4 张'),'drop respects limit');click('consultEditCancel');
  draft('通用草稿');click('consultMin');check(!$('consultLauncher').hidden&&$('consultResume').hidden,'general minimized');
  launcher.click();$('peakTools').dispatchEvent(new Event('teamsupdated'));
  check(input.value==='通用草稿'&&q('.consultUser')&&!panel.hidden,'general persists across team changes');
  click('consultClose');$('mine').hidden=false;q('[data-consult-team="0"]').click();
  check(input.value==='队伍草稿'&&!q('.consultUser')&&!up()&&$('consultPresets').offsetWidth,'team draft and recall isolation');
  drag(input,'drop',transfer());await until(()=>q('#consultImages img'));check(input.value==='队伍草稿','team image drop');q('#consultImages button').click();
  click('consultClose');launcher.click();click('consultHistory');
  check(q('#consultRecords label').textContent.includes('通用咨询'),'general history label');click('consultHistoryClose');
  click('consultClear');check(rows().length===0,'clear general');click('consultClose');
  q('[data-consult-team="0"]').click();draft('');request=finish=null;
 }
 if(sessionStorage.phase==='restore'){
  await until(()=>q('#consultLog table'));
  check($('consultTokens').textContent==='8.5k tok · 缓存命中 54%'&&$('consultContext').textContent==='上下文 4k tok · 40%','restore cumulative and latest usage');
  check(q('#consultLog .consultAI:last-child .consultReplyUsage').textContent==='本次 6,000 tok · 1 分 5 秒','restore duration');fits();
  check(q('#consultLog .consultBattle')&&!q('.consultBattle img')&&q('.consultBattle').textContent.includes('鱼鳞阵'),'safe persisted report');
  checkCaveat(log);
  check(log.querySelector('.consultAI').querySelectorAll('.consultIcon.treasure').length===3,'repeated icons after reload');
  check(log.querySelectorAll('.consultAI').length===3&&q('#consultLog .consultSources').textContent.includes('武将'),'reload answers and sources');
  check(log.querySelectorAll('.consultSources')[1].textContent==='本次未使用工具'&&q('#consultLog .consultAI:last-child .consultSources').textContent.startsWith('已使用 MCP'),'reload both ordinary and battle sources');
  check(!q('#consultLog img:not(.consultIcon)')&&!request,'safe restore without AI request');
  draft('我的草稿');check(!down()&&!arrow('ArrowUp',{isComposing:true})&&!arrow('ArrowUp',{shiftKey:true}),'ignore composition and selection');
  check(up()&&input.value===rows()[2].question&&up()&&input.value==='保留草稿','recall across reload');
  check(down()&&down()&&input.value==='我的草稿'&&!request,'restore draft without sending');
  draft('第一行'+String.fromCharCode(10)+'第二行');check(!up(),'multiline movement');
  draft('');up();draft('编辑后的提问');up();down();check(input.value==='编辑后的提问','edited recall becomes draft');
  poolState.teams[0].level++;$('peakTools').dispatchEvent(new Event('teamsupdated'));
  check(!q('#consultLog .consultAI'),'new lineup isolation');
  check($('consultTokens').textContent==='0 tok'&&$('consultContext').textContent==='上下文 — tok','new lineup usage isolation');
  draft('新阵容草稿');check(up()&&input.value===rows()[2].question,'account recall across lineups');
  click('consultHistory');check(historyPicks().length===3&&$('consultDelete').disabled,'archived lineup');
  q('#consultRecords summary').click();await until(()=>q('#consultRecords .consultSources'));
  check(q('#consultRecords .consultBattle')&&q('#consultRecords .consultMessageActions button'),'history report and copy');
  check(q('#consultRecords .consultReplyUsage').textContent.includes('6,000 tok'),'archived usage');
  q('#consultRecords article:last-child summary').click();await until(()=>q('#consultRecords article:last-child .consultSources span'));
  check(q('#consultRecords article:last-child .consultSources').textContent.includes('我的数据 · 武将、队伍'),'archived skill details');
  check($('consultHistoryBox').scrollWidth<=$('consultHistoryBox').clientWidth+1,'history overflow');
  click('consultSelectAll');check(historyPicks().every(c=>c.checked),'select all history');
  historyPicks()[2].click();check($('consultSelectAll').indeterminate,'select two');
  window.confirm=()=>false;click('consultDelete');check(rows().length===3,'cancel delete');
  window.confirm=()=>true;click('consultDelete');check(historyPicks().length===1&&rows()[0].answer===answer,'delete chosen rounds');
  check(input.value==='新阵容草稿'&&up()&&input.value===rows()[0].question,'deleted questions leave recall');
  reload('remaining');return;
 }
 if(sessionStorage.phase==='remaining'){
  check(log.querySelectorAll('.consultUser').length===1,'deletion survived reload');
  check($('consultTokens').title.includes('1250 tok'),'deleted usage removed');
  q('[data-preset]').click();await until(()=>finish);
  check(request.history.length===1&&request.history[0].answer===answer,'only retained context');
  finish();await until(()=>rows().length===2);
  q('[data-consult-team="1"]').click();finish=null;q('[data-preset]').click();await until(()=>finish);
  check(!request.history.length,'isolated teams');finish();await until(()=>rows().length===3);
  click('consultClear');check(rows().length===2&&!q('#consultLog .consultUser'),'clear current team');
  localStorage.setItem(key+'-other',localStorage.getItem(key));
  click('myConsultHistory');click('consultClearAll');
  check(!historyPicks().length&&$('consultClearAll').disabled&&!localStorage.getItem(key)&&localStorage.getItem(key+'-other'),'clear account only');
  click('consultHistoryClose');q('[data-consult-team="0"]').click();check(!q('#consultLog .consultUser'),'clear inactive team cache');
  check(!up()&&!input.value,'clear recall');
  const sample=JSON.parse(localStorage.getItem(key+'-other'))[0],now=Date.now(),week=7*86400000;
  const seed=items=>{localStorage.setItem(key,JSON.stringify(items));window.dispatchEvent(new StorageEvent('storage',{key}))};
  const items=Array.from({length:23},(_,i)=>({...sample,id:'r'+i,question:'问题'+i,at:now-23000+i*1000,key:'archived'}));
  seed(items);draft('回溯前');for(let i=22;i>=3;i--)check(up()&&input.value==='问题'+i,'recent '+i);
  check(up()&&input.value==='问题3'&&rows().length===23,'limit 20 preserves archive');
  for(let i=0;i<20;i++)down();check(input.value==='回溯前','back to draft');
  const clock=Date.now;Date.now=()=>now;
  seed([{...items[0],at:now-week},{...items[1],at:now-week+1}]);
  check(up()&&up()&&input.value==='问题1','expire exactly at seven days');
  Date.now=()=>now+1;up();check(input.value==='回溯前'&&!up()&&rows().length===2,'expiry during recall');Date.now=clock;
  seed([]);
  reload('empty');return;
 }
 if(sessionStorage.phase==='empty'){
  check(!q('.consultUser')&&!request,'clear survived reload');
  q('[data-preset]').click();await until(()=>finish);finish();await until(()=>rows().length===1);finish=null;
  Storage.prototype.setItem=()=>{throw Error('quota')};
  q('[data-preset]').click();await until(()=>finish);finish();await until(()=>!$('consultShare').disabled);
  check($('consultState').textContent.includes('未保存')&&rows().length===1,'quota warning');
  click('consultHistory');historyPicks()[1].click();click('consultDelete');
  check(!rows().length&&historyPicks().length===1&&q('#consultLog .consultEdge'),'delete saved round despite quota and keep pending answer');
  parent.postMessage('PASS','*');return;
 }
 for(const b of document.querySelectorAll('#consultPanel .consultAction,#consultShareBox button,#consultDownload')){
  check(b.querySelector('svg[aria-hidden=true]')&&b.title&&b.getAttribute('aria-label')&&!b.textContent.trim(),'icon '+b.id);
 }
 if(innerWidth>=600)check(panel.offsetWidth===560&&panel.offsetHeight===700,'default size');
 const expand=$('consultExpand'),shape=()=>expand.querySelector('path').getAttribute('d'),square=shape();
 check(expand.title.includes('全屏')&&square==='M4 4h16v16H4z','maximize square');fits();
 const menu=$('consultMenu'),scope=key=>q('#consultSkills [data-scope='+key+']'),selected=key=>scope(key).getAttribute('aria-pressed')==='true';
 const toggle=$('consultSkillsToggle'),choose=key=>{toggle.click();scope(key).click()};
 const keydown=key=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
 check([...document.querySelectorAll('[data-preset]')].map(b=>b.innerText).join('|')==='综合分析|阵石最优摆法'&&!q('#consultPresets svg'),'text presets');
 check($('consultSkills').innerText.trim()==='Skills / MCP'&&menu.hidden&&selected('auto')&&$('consultPrivacy').textContent.includes('AI'),'collapsed tools');
 const slash=(prefix='',inputType='insertText')=>{input.focus();input.value=prefix+'/';input.dispatchEvent(new InputEvent('input',{data:'/',inputType}))};
 slash();check(!menu.hidden&&document.activeElement===input&&menu.innerText.includes('MCP')&&menu.innerText.includes('Skills')&&$('consultSend').disabled,'slash opens grouped picker');
 check(menu.getBoundingClientRect().top>=0&&menu.getBoundingClientRect().bottom<=input.getBoundingClientRect().top,'picker above input');
 keydown('ArrowUp');keydown('Enter');check(menu.hidden&&selected('battle')&&!input.value&&!request,'slash selects MCP without sending');
 slash('帮我查');keydown('ArrowDown');keydown('ArrowDown');keydown('Enter');check(selected('mine')&&input.value==='帮我查'&&!request,'slash selects skill with draft');
 slash('草稿 ');scope('game').click();check(selected('game')&&input.value==='草稿 '&&document.activeElement===input,'slash mouse choice');
 slash('草稿 ');keydown('Escape');check(menu.hidden&&!panel.hidden&&input.value==='草稿 '&&selected('game'),'cancel slash');
 slash();scope('auto').click();check(selected('auto')&&!input.value,'slash automatic');
 slash('https:');check(menu.hidden,'URL');slash('1');check(menu.hidden,'fraction');slash('帮我查','insertFromPaste');check(menu.hidden,'pasted slash');
 toggle.click();check(!menu.hidden&&menu.innerText.includes('我的数据')&&menu.innerText.includes('全游戏图鉴')&&toggle.getAttribute('aria-expanded')==='true','open skills');fits();
 const divider=menu.querySelector('.consultDivider');
 const mcp=scope('battle').previousElementSibling;
 check(divider.textContent==='Skills'&&mcp.textContent==='MCP'&&mcp.previousElementSibling===scope('game'),'separate MCP group');
 check(divider.previousElementSibling===scope('auto')&&divider.nextElementSibling===scope('mine')&&getComputedStyle(divider,'::after').borderTopWidth==='1px','separate auto from skills');
 check(menu.querySelectorAll('button svg').length===4&&scope('battle')&&menu.scrollWidth<=menu.clientWidth+1,'skill icons fit');
 check(getComputedStyle(scope('auto')).color!==getComputedStyle(scope('mine')).color,'distinct automatic mode');
 keydown('ArrowDown');check(document.activeElement===scope('mine'),'keyboard navigation');
 keydown('Escape');check(menu.hidden&&!panel.hidden&&input.value==='帮我查/'&&document.activeElement===toggle,'escape keeps draft');
 toggle.click();input.focus();check(menu.hidden,'close outside');
 choose('game');check(menu.hidden&&selected('game')&&toggle.innerText.includes('全游戏图鉴')&&!request,'choose skill');
 choose('battle');check(toggle.innerText==='MCP · 实战演练'&&selected('battle'),'MCP selection');
 choose('auto');check(selected('auto')&&toggle.innerText==='Skills / MCP','restore automatic selection');
 input.value='';input.dispatchEvent(new Event('input'));
 q('[data-preset]').click();
 await until(()=>q('.consultAI h2'));
 check(request.skill==='auto'&&q('.consultAI h2 .hero')&&q('.consultAI h2 .treasure'),'automatic scope and streaming icons');
 check(!q('.consultSources'),'no premature skill attribution');
 const checkPlain=()=>{
  const reply=q('.consultAI:last-child'),style=s=>getComputedStyle(reply.querySelector(s));
  check(reply.querySelector('blockquote strong')&&reply.querySelectorAll('h2').length===3&&reply.textContent.includes('弓兵'),'plain headings');
  check([...reply.querySelectorAll('strong')].some(el=>el.textContent==='注意：'),'inline Chinese label');
  check(style('.consultEdge').color!==style('.consultRisk').color&&parseFloat(style('h2').fontSize)>parseFloat(getComputedStyle(reply).fontSize),'heading styles');
  check(!reply.querySelector('img')&&reply.textContent.includes('<img src=x>'),'plain escaped HTML');fits();
 };
 if(location.search){
  check($('consultPrivacy').textContent.includes('重启'),'outdated service notice');finish();await until(()=>!$('consultShare').disabled);
  check(!q('.consultReplyUsage')&&$('consultTokens').textContent==='— tok','legacy service without usage');
  checkPlain();parent.postMessage('PASS','*');return
 }
 check(['优化空间','克制谁','被谁克制'].every(label=>request.question.includes(label)),'first analysis');
 input.value='保留草稿';input.dispatchEvent(new Event('input'));
 click('consultExpand');check(panel.offsetWidth===innerWidth&&panel.offsetHeight===innerHeight,'fullscreen');
 check(shape()!==square&&expand.getAttribute('aria-label').includes('还原'),'restore icon');
 $('consultMin').focus();$('consultMin').dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true}));
 check(document.activeElement===input,'reverse focus loop');
 finish();await until(()=>q('.consultAI table'));
 check(q('.consultAI .consultReplyUsage').textContent==='本次 1,250 tok · 2.5 秒','answer metrics');
 check($('consultRate').textContent==='1 轮 2 步 · 100 tok/s'&&$('consultContext').textContent==='上下文 900 tok · 9%','speed and window');
 check($('consultUsage').getBoundingClientRect().top>=input.getBoundingClientRect().bottom,'metrics beneath input');
 checkCaveat(log);
 check(q('.consultAI p code:last-child')?.textContent==='**示例：**原文','literal inline code');
 for(const tag of ['strong','blockquote','li','pre','code'])check(q('.consultAI '+tag),tag);
 check(!q('.consultAI img:not(.consultIcon),.consultAI a,.consultAI code img')&&log.textContent.includes('<img src=x>'),'escaped HTML');fits();
 check(log.querySelectorAll('.consultIcon').length===5&&q('.consultAI td .hero')&&q('.consultAI strong .treasure').parentElement.textContent==='青龙刀','catalog names');
 check(q('.consultAI li:nth-child(2) .treasure')?.parentElement.textContent==='青龙刀','repeated treasure icon');
 const sources=q('.consultAI>.consultSources:first-child');
 check(sources.textContent.startsWith('已使用 Skills')&&sources.children.length===2&&sources.firstElementChild.textContent==='我的数据 · 武将、队伍'&&sources.lastElementChild.textContent==='全游戏图鉴 · 宝物','grouped skill badges');
 input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 check(!panel.hidden&&panel.offsetHeight<innerHeight&&input.value==='保留草稿'&&shape()===square,'restore');fits();
 click('consultExpand');click('consultMin');click('consultResume');check(panel.offsetHeight===innerHeight,'resume');
 click('consultExpand');q('[data-consult-team="1"]').click();check(!q('.consultAI'),'other team');
 q('[data-consult-team="0"]').click();check(q('.consultAI table')&&input.value==='保留草稿','history');
 choose('mine');click('consultSend');await until(()=>request.history.length===1);check(request.history[0].answer===answer,'raw history');
 check(request.skill==='mine'&&request.question==='保留草稿'&&!selected('mine'),'one shot');
 check($('consultShare').disabled,'sharing partial output');finish();await until(()=>!$('consultShare').disabled);
 checkPlain();check(q('.consultAI:last-child ul li')&&q('.consultAI:last-child .consultSources').textContent==='本次未使用工具','no lookup despite selected scope');
 click('consultShare');const picks=[...document.querySelectorAll('#consultChoices input')];
 check(picks.length===4&&$('consultGenerate').disabled,'empty selection');
 click('consultPickAll');check(picks.every(c=>c.checked),'select all');click('consultPickAll');
 picks[2].click();picks[1].click();check($('consultPickAll').indeterminate,'partial selection');
 let sheet,file,copied;
 const serialize=XMLSerializer.prototype.serializeToString,create=URL.createObjectURL.bind(URL);
 XMLSerializer.prototype.serializeToString=function(node){if(node.matches('.consultSheet'))sheet=node.cloneNode(true);return serialize.call(this,node)};
 URL.createObjectURL=blob=>{file=blob;return create(blob)};
 click('consultGenerate');await until(()=>$('consultDownload').hasAttribute('href'));
 const pic=q('#consultPreview img');await pic.decode();
 check(sheet.querySelectorAll('article').length===2&&sheet.querySelector('article .consultAI table')&&sheet.querySelector('article:last-child .consultUser').textContent==='保留草稿','selection order');
 check(!sheet.textContent.includes('弓兵')&&!sheet.textContent.includes('核心思路')&&!sheet.querySelector('input,button'),'private content');
 check(sheet.querySelector('.consultAI h2')&&sheet.querySelector('.consultAI blockquote strong'),'shared Markdown');
 check(sheet.querySelectorAll('.consultSources span').length===2,'shared skill labels');
 checkCaveat(sheet);
 check(sheet.querySelectorAll('.consultAI img[src^="data:image/"]').length===5,'include repeated icons in PNG');
 check(file.type==='image/png'&&pic.naturalWidth===1520&&pic.naturalHeight>900&&pic.src===$('consultDownload').href&&$('consultDownload').download.endsWith('.png'),'PNG');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');
 ctx.drawImage(pic,100,100,1,1,0,0,1,1);check(ctx.getImageData(0,0,1,1).data[0]<100,'empty PNG');
 check($('consultShareBox').scrollWidth<=$('consultShareBox').clientWidth+1,'share overflow');
 Object.defineProperty(navigator,'clipboard',{value:{write:async items=>{copied=await items[0].getType('image/png')}}});
 await $('consultCopy').onclick();check(copied===file,'copy PNG');
 navigator.clipboard.write=async()=>{throw Error('permission')};await $('consultCopy').onclick();
 check($('consultShareStatus').textContent.includes('下载')&&$('consultDownload').href===pic.src,'clipboard fallback');
 click('consultBack');check(picks[1].checked&&picks[2].checked&&!pic.hasAttribute('src'),'reselect');
 click('consultShareClose');await until(()=>!$('consultChoices').childElementCount);
 choose('game');q('[data-preset="1"]').click();await until(()=>request.history.length===2);
 check(request.skill==='game'&&!selected('game')&&request.question.includes('阵石最优摆法')&&request.question.includes('属性需求'),'stone question');
 check(rows().length===2,'partial output not stored');finish();await until(()=>rows().length===3);
 let copiedText; navigator.clipboard.writeText=async text=>{copiedText=text};
 const copyQuestion=q('.consultUser .consultMessageActions button'),editQuestion=q('.consultUser .consultEdit:not([hidden])');
 for(const [button,title] of [[copyQuestion,'复制问题'],[editQuestion,'修改问题']]){
  check(button.title===title&&button.getAttribute('aria-label')===title&&!button.textContent&&button.querySelector('svg[aria-hidden=true] path').getAttribute('d').startsWith('M'),'question icon '+title);
 }
 check(!q('.consultUser .consultEdit[hidden]').offsetWidth,'hidden edit stays hidden');
 await copyQuestion.onclick();check(copiedText===rows()[0].question&&copyQuestion.title==='已复制'&&copyQuestion.querySelector('svg'),'question copy');
 await q('.consultAI .consultMessageActions button').onclick();check(copiedText===answer,'answer copy');
 const edit=()=>q('#consultLog .consultEdit:not([hidden])').click();
 check(log.querySelectorAll('.consultEdit:not([hidden])').length===1,'latest only');
 const bubble=editQuestion.closest('.consultUser');
 draft('单独的草稿');edit();
 check(!$('consultEditBox')&&bubble.contains($('consultEditText'))&&document.activeElement===$('consultEditText')&&$('consultEditText').value===rows()[2].question,'inline edit at original question');fits();
 check($('consultShare').disabled&&$('consultSend').disabled,'prevent sharing or sending pending edits');
 $('consultEditText').value='  ';$('consultEditText').dispatchEvent(new Event('input'));check($('consultRedo').disabled,'blank edit');
 $('consultEditText').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 check(!panel.hidden&&!$('consultEditText')&&bubble.textContent===rows()[2].question&&document.activeElement===editQuestion,'escape restores question');
 edit();$('consultEditText').value='取消修改';click('consultEditCancel');
 check(!bubble.querySelector('textarea')&&bubble.textContent===rows()[2].question&&input.value==='单独的草稿','cancel inline edit');
 const prior=localStorage.getItem(key);finish=null;edit();$('consultEditText').value='改错';click('consultRedo');await until(()=>finish);
 check(request.history.length===2&&request.question==='改错','exclude replaced context');fail();await until(()=>!$('consultShare').disabled);
 check(prior===localStorage.getItem(key)&&log.querySelectorAll('.consultAI').length===3&&input.value==='单独的草稿','redo rollback');
 choose('battle');finish=null;edit();$('consultEditText').value='本队对战第二队';
 const enterEdit=opts=>$('consultEditText').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,...opts}));
 check(enterEdit({shiftKey:true})&&enterEdit({isComposing:true})&&!finish,'newline and composition');
 enterEdit();await until(()=>finish);
 check(request.skill==='battle'&&request.history.length===2,'battle redo');finish();await until(()=>q('.consultBattle'));
 const battleSource=q('.consultAI:last-child .consultSources');
 check($('consultTokens').title.includes('8500 tok')&&request.history.every(t=>!('usage' in t)),'redo replaces usage and keeps metadata local');
 check(document.querySelectorAll('.consultBattle button').length===2,'both MCP teams saveable');
 await q('.consultBattle button').onclick();check(storedTeam.enemy.config.research['65092']===8&&storedTeam.hp[0]===5000,'MCP opening snapshot');
 check(rows().length===3&&rows()[2].question==='本队对战第二队'&&battleSource.textContent.startsWith('已使用 MCP')&&battleSource.querySelector('.consultMcp').textContent.includes('实战演练')&&input.value==='单独的草稿','atomic redo and MCP');fits();
 click('consultShare');click('consultPickAll');click('consultGenerate');await until(()=>$('consultDownload').hasAttribute('href'));
 check(sheet.querySelector('.consultSources .consultMcp')?.parentElement.textContent.startsWith('已使用 MCP'),'MCP label on shared image');click('consultShareClose');
 const saved=localStorage.getItem(key);
 Object.assign(report,{mode:'treasureComparison',count:100,hero:'黄盖',original:'青龙刀',originalStars:0,originalLevel:10,formation:'雁行阵',troop:'枪兵',
  groups:[{name:'伏波长鞭',owned:true,grade:'橙',level:10,stars:1,wins:32,draws:50,losses:18,winRate:32,avgLoss:1000,avgOpponentLoss:1480},
  {name:'传国玉玺',owned:false,grade:'橙',level:10,stars:0,wins:20,draws:55,losses:25,winRate:20,avgLoss:1600,avgOpponentLoss:1500}]});
 choose('battle');finish=null;draft('用这个队伍，只换推荐的宝物各演练100次');click('consultSend');await until(()=>finish);finish();
 await until(()=>rows().length===4);
 const batch=q('.consultAI:last-child .consultBattle');
 check(['每组 100 场','伏波长鞭','32 胜 · 50 平 · 18 负','胜率 32%','图鉴试用','胜率 20%','平均兵损'].every(t=>batch.textContent.includes(t)),'batch report');fits();
 const side={heroes:['黄盖','马超','孙权'],troop:'枪兵',formation:'雁行阵',level:40};
 Object.assign(report,{mode:'batch',count:100,groups:[{name:'先攻方案',wins:42,losses:30,draws:28,winRate:42,left:side,right:side,avgLoss:123,avgOpponentLoss:321}]});
 choose('battle');finish=null;draft('各演练100场');click('consultSend');await until(()=>finish);finish();await until(()=>rows().length===5);
 const card=q('.consultAI:last-child .consultBattle');
 check(['每组 100 场','先攻方案','胜率 42%','42 胜 · 28 平 · 30 负','平均兵损','含平局'].every(t=>card.textContent.includes(t)),'batch groups');fits();
 localStorage.setItem(key,saved);click('consultClose');reload('restore');
})().catch(err=>parent.postMessage(String(err),'*'));
</script>`;
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'consult-ui-'));
 // Keep the parent load pending until the browser has encoded and decoded the real PNG.
 const server=http.createServer((req,res)=>{
  if(req.url==='/wait')return;
  if(req.url.startsWith('/media/'))return res.writeHead(200,{'Content-Type':'image/png'}).end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
  if(req.url===modulePath.slice(1))return res.writeHead(200,{'Content-Type':'text/javascript'}).end(read(modulePath));
  if(req.url==='/panel'||req.url==='/panel?jobs')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);
  if(req.url==='/panel?offline')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html.replace(modulePath,'./missing.mjs'));
  if(!/^\/\d+$/.test(req.url))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(`<!doctype html><title>pending</title>
   <img id="hold" hidden src="/wait"><script>onmessage=e=>{document.title=e.data;document.getElementById('hold').removeAttribute('src')}</script>
   <iframe width="${req.url.slice(1)}" height="780" src="panel${req.url==='/375'?'?offline':req.url==='/321'?'?jobs':''}"></iframe>`);
 });
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  for(const width of [321,320,390,1366,375]){
   const url='http://127.0.0.1:'+server.address().port+'/'+width;
   const {stdout}=await run(browser,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+path.join(dir,'profile'),'--window-size=1440,900','--dump-dom',url],{timeout:15000});
   assert.equal(stdout.match(/<title>(.*?)<\/title>/)?.[1],'PASS',width+' '+stdout.slice(0,300));
   console.log(width===321?'PASS: reload, cancel, reconnect, no duplicate at':width===375?'PASS: local renderer unavailable, safe formatted reply at':'PASS: consultation, Markdown, fullscreen, PNG, local history, reload, selection, deletion and quota at',width);
  }
 }finally{server.close();server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
main().catch(error=>{console.error(error);process.exitCode=1});
