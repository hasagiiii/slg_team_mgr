'use strict';
// Real dialogs and transfer handlers with an isolated clipboard and no server writes.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const browser=process.env.CHROME_PATH||['ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA'].flatMap(k=>
 ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p=>path.join(process.env[k]||'',p))).find(p=>fs.existsSync(p));
assert(browser,'Set CHROME_PATH to run the clipboard UI test');
const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n'),pool=read('pool.js'),drill=read('drill.js');
function part(source,from,to){
 const start=source.indexOf(from),end=source.indexOf(to,start);
 assert(start>=0&&end>start,from);return source.slice(start,end);
}
const html=`<!doctype html><meta charset="utf-8"><title>pending</title>
<style>${['catalog.css','pool.css','drill.css'].map(read).join('\n')}</style>
<button id="temporaryTab"></button><div id="mine"><div class="title"></div></div>
<dialog id="foeLibrary">${part(drill,'<p id="foeSaveHint"','</dialog>')}</dialog>
<script>
const $=id=>document.getElementById(id),mineTitle=document.querySelector('.title');
const permitted=()=>true,setupTacticSearch=()=>{},writeQueue=Promise.resolve(),esc=String,playerName='fixture',version='test';
const armyRules={arms:{},statTech:{},shapes:{},troops:{}},totemCamps=[],byHero=new Map();
const savedFoes=[{name:'甲队',morale:85},{name:'乙队',morale:100}];
const personalPool={teams:[{level:35,members:[123]}],tacit:{},heroes:{},items:{},kitLibrary:{},research:{}};
let text='',warning='',sent,merge,approve=false,denied=false;
const notice=msg=>warning=msg,listFoes=()=>{},confirm=()=>approve;
const requestFoes=async(action,body)=>{merge=body;return true};
const fetch=async(url,req)=>{
 if(url==='/api/export')return Response.json({personalPool,savedFoes,plans:[],savedRoster:[]});
 sent=JSON.parse(req.body);return Response.json({message:'test stop'},{status:400});
};
Object.defineProperty(navigator,'clipboard',{value:{
 async writeText(s){if(denied)throw Error();text=s},async readText(){if(denied)throw Error();return text}
}});
${part(pool,"mineTitle.insertAdjacentHTML('beforeend',`<div id=\"mineActions\"",'try{\n const savedNotice=')}
${part(drill,' async function exportFoes(',' function moraleRule(')}
const check=(ok,msg)=>{if(!ok)throw Error(msg)},tick=()=>new Promise(r=>setTimeout(r,35));
const transfer=()=>document.querySelector('#transferDialog[open]');
async function paste(id,manual){
 $(id).click();await tick();const dialog=transfer(),field=dialog.querySelector('textarea');
 if(manual){check(field.value===(denied?'':text),'initial clipboard state');field.value=manual;field.dispatchEvent(new Event('input'))}
 else check(field.value===text,'prefill');
 const action=dialog.querySelector('.primary');check(!action.disabled,'paste not ready');
 await action.onclick();await tick();
}
(async()=>{
 await $('copyMine').onclick();const backup=text;
 check(JSON.parse(text).personalPool.teams[0].level===35,'copy backup');
 await paste('pasteMine');check($('importDialog').open&&!sent,'preview');
 $('importCancel').click();await tick();check(!sent,'cancel');
 await paste('pasteMine');check($('importDialog').open&&pendingImport,'second preview '+warning);
 await $('importConfirm').onclick();
 check(sent?.replace&&sent.account===playerName&&JSON.stringify(sent.backup)===backup,'backup request '+$('importMsg').textContent);
 $('importCancel').click();await tick();$('foeLibrary').showModal();
 await paste('pasteFoes');check(!merge&&$('foeSaveHint').textContent.includes('个人备份'),'wrong backup');
 await $('copyFoes').onclick();check(JSON.parse(text).savedFoes.length===2,'all foes');
 await paste('pasteFoes');check(!merge,'cancel merge');
 await $('foeList').onclick({target:{closest:()=>({dataset:{copyFoe:'1'}})}});
 check(JSON.stringify(JSON.parse(text).savedFoes)===JSON.stringify([savedFoes[1]]),'single foe');
 approve=true;denied=true;await paste('pasteFoes',text);
 check(merge.savedFoes[0].morale===100&&merge.overwrite.join()==='乙队','merge request');
 await $('copyFoes').onclick();const field=transfer().querySelector('textarea');
 check(field.readOnly&&field.selectionEnd===field.value.length&&JSON.parse(field.value).savedFoes.length===2,'manual copy');
 transfer().close();$('foeLibrary').close();await tick();denied=false;
 await paste('pasteMine');check(warning.includes('敌队')&&!$('importDialog').open,'wrong foes');
 await paste('pasteMine','{bad');check(warning.includes('JSON')&&!$('importDialog').open,'invalid JSON');
 document.title='PASS';
})().catch(e=>document.title=String(e));
</script>`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'transfer-ui-'));
try{
 const file=path.join(dir,'test.html');fs.writeFileSync(file,html);
 const out=require('node:child_process').execFileSync(browser,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+path.join(dir,'profile'),'--virtual-time-budget=5000','--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
 assert.equal(out.match(/<title>(.*?)<\/title>/)?.[1],'PASS');
 console.log('PASS: personal backup, single and all foes, confirmation, cancellation, clipboard fallback and wrong formats');
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
