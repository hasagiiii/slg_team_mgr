'use strict';
// Serve the real screens with a public catalog and in-memory account, never a signed-in browser.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const assert=require('node:assert/strict');
const run=require('node:util').promisify(require('node:child_process').execFile);
const browser=process.env.CHROME_PATH||['ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA'].flatMap(k=>
 ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p=>path.join(process.env[k]||'',p))).find(p=>fs.existsSync(p));
async function exercise(){
 const find=s=>document.querySelector(s),click=s=>find(s).click();
 const ok=(test,msg)=>{if(!test)throw Error(msg)};
 const until=async fn=>{for(let i=0;i<400&&!fn();i++)await new Promise(r=>setTimeout(r,15));ok(fn(),'timeout '+fn+' '+find('#tempHint')?.textContent+' '+find('#drillMessage')?.textContent)};
 const done=x=>parent.postMessage(String(x),'*');
 window.onerror=(e,url,line)=>done(e+' '+url+' '+line);window.onunhandledrejection=e=>done(e.reason);
 window.confirm=()=>true;
 try{
  await until(()=>find('#mineTemporary')&&find('nav #temporaryTab'));
  const before=JSON.stringify(poolState);
  const menu=find('nav #temporaryTab');
  ok(menu?.textContent==='临时队伍库'&&menu.offsetWidth>0&&menu.getBoundingClientRect().right<=innerWidth,'temporary menu visible');
  const page=find('nav [aria-pressed=true]');
  menu.click();await until(()=>find('#tempLibrary[open]')&&find('#tempList p'));
  click('#tempClose');
  ok(page&&page.ariaPressed==='true'&&!find('#tempLibrary').open,'return to original page');
  click('#mineTab');click('#mineTemporary');await until(()=>find('#tempLibrary[open]')&&find('#tempList p'));
  click('#tempClose');click('#drillTab');await until(()=>find('#foePreview .soldier'));
  click('#tempFoeSave');await until(()=>find('#drillMessage').textContent.includes('已存入'));
  click('#tempOpen');await until(()=>find('[data-temp=copy]'));click('[data-temp=copy]');
  await until(()=>find('[data-temporary="1"]'));
  click('#tempList summary');await until(()=>find('#tempList [data-research="65092"]'));
  for(const [key,v] of [['65092',6],['1',4],['totem魏',7]])find('#tempList [data-research="'+key+'"]').value=v;
  find('[data-temp-name]').value='对照组';click('[data-temp=update]');
  await until(()=>find('#tempHint').textContent.includes('已保存'));
  ok(find('#tempList strong').textContent==='对照组'&&find('#tempList article').textContent.includes('魏图腾 7级'),'independent levels');
  ok(!find('[data-temporary="1"]').textContent.includes('魏图腾 7级'),'original unchanged');
  ok(find('#tempLibrary').scrollWidth<=find('#tempLibrary').clientWidth+1,'library overflow');
  click('[data-temp=ally]');await until(()=>find('#allyIndex').value==='-2');
  click('#tempOpen');await until(()=>find('[data-temporary="1"]'));click('[data-temporary="1"] [data-temp=foe]');
  await until(()=>!find('#tempLibrary').open);
  const state=()=>JSON.parse(localStorage.getItem('dianjiang.drill.1.'+playerName));
  const draft=state();
  ok(draft.tempAlly.enemy.config.research['65092']===6&&draft.tempAlly.enemy.config.research['1']===4&&!draft.enemy.config.research['65092'],'deployed sides independent');
  ok(JSON.stringify(draft.tempAlly.enemy.members)===JSON.stringify(draft.enemy.members),'duplicate roster');
  click('#fightNow');await until(()=>find('#drillReport .duelVerdict'));
  const hp=find('#allyPreview [data-hp]');hp.value=4321;hp.dispatchEvent(new Event('change',{bubbles:true}));
  click('#tempAllyUpdate');await until(()=>find('#drillMessage').textContent.includes('已更新'));
  ok(state().tempAlly.hp[0]===4321&&JSON.stringify(poolState)===before,'personal isolation');
  const captured=window.reportDeckUI.snapshot({heroes:[{id:10101,level:40,troops:7890,heroKit:{weapon:{id:32001,stats:{智力:250},skills:[320014,null]}}}],shape:15501,troop:1000,research:{totem蜀:9}});
  await window.temporarySquads.add([{...captured,name:'采集测试'}]);
  click('#tempOpen');await until(()=>find('#tempList strong')?.textContent==='采集测试');
  click('[data-temp=ally]');await until(()=>state().tempAlly.name==='采集测试');
  ok(state().tempAlly.enemy.config.heroKit['10101'].weapon.id===32001&&state().tempAlly.hp[0]===7890,'capture gear and HP');
  click('#tempOpen');await until(()=>find('[data-temp=delete]'));click('[data-temp=delete]');
  await until(()=>find('#tempHint').textContent.includes('已删除'));
  ok(!find('#allyIndex').textContent.includes('undefined'),'detached draft label');
  click('#tempPaste');await until(()=>find('#transferDialog textarea'));
  const field=find('#transferDialog textarea');
  field.value=JSON.stringify({result:{structuredContent:{ok:true,left:{snapshot:captured},right:{snapshot:captured}}}});
  field.dispatchEvent(new Event('input'));click('#transferDialog .primary');
  await until(()=>find('#tempHint').textContent.includes('MCP'));
  ok(find('#tempList').querySelectorAll('article').length===4,'both external MCP teams');done('PASS');
 }catch(err){done(err.stack||err)}
}
async function main(){
 const source='http://127.0.0.1:17891';
 const data=await (await fetch(source+'/api/catalog')).json();
 assert.equal(data.playerName,null);
 data.playerName='temporary-fixture';data.personalPool={heroes:{},items:{},training:{},equipment:{},research:{},tacticSlots:{},heroKit:{},tacit:{},kitLibrary:{},teamNotes:{},teams:Array.from({length:10},()=>({members:[],level:1}))};
 const html=(await (await fetch(source+'/')).text()).replace('<script src="/local-catalog.js">',`<script>(${exercise.toString()})()</script><script src="/local-catalog.js">`);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dianjiang-temporary-'));
 let rows=[];
 const server=http.createServer(async(req,res)=>{
  const json=value=>res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(value));
  if(req.url==='/wait')return;
  if(req.url==='/api/catalog')return json(data);
  if(req.url==='/api/foes'){
   let raw='';req.setEncoding('utf8');for await(const chunk of req)raw+=chunk;
   const d=JSON.parse(raw);if(d.library!=='temporary')return json({savedFoes:[]});
   if(d.action==='add')for(const team of d.teams){if(rows.some(r=>r.name===team.name))team.name+=' (2)';rows.unshift(team)}
   if(d.action==='update')rows[rows.findIndex(r=>r.name===d.name)]=d.team;
   if(d.action==='delete')rows=rows.filter(r=>r.name!==d.name);
   return json({temporaryTeams:rows});
  }
  if(req.url==='/app')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);
  if(/^\/\d+$/.test(req.url))return res.end(`<!doctype html><title>pending</title><img hidden id="hold" src="/wait"><script>onmessage=e=>{document.title=e.data;document.getElementById('hold').removeAttribute('src')}</script><iframe width="${req.url.slice(1)}" height="810" src="/app"></iframe>`);
  if(/^\/[a-z-]+\.(js|css)$/.test(req.url)&&fs.existsSync(req.url.slice(1)))return res.writeHead(200,{'Content-Type':req.url.endsWith('js')?'text/javascript':'text/css'}).end(fs.readFileSync(req.url.slice(1)));
  res.writeHead(404).end();
 });
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  for(const width of [390,1366]){
   rows=[];
   const {stdout}=await run(browser,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+path.join(dir,'profile'+width),'--window-size=1440,960','--dump-dom','http://127.0.0.1:'+server.address().port+'/'+width],{timeout:25000});
   assert.equal(stdout.match(/<title>([\s\S]*?)<\/title>/)?.[1],'PASS',stdout.slice(0,900));
   console.log('PASS temporary library',width);
  }
 }finally{server.close();server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
main().catch(err=>{console.error(err);process.exitCode=1});
