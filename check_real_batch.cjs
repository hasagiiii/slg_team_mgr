'use strict';
// Exercise the report form's actual event handlers with controllable batch completion.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('real-reports.js','utf8');
const start=source.indexOf('const seedField=f.elements.namedItem('),end=source.indexOf('f.onclick=',start);
assert(start>0&&end>start);
function node(){
 const children={};
 return {value:'',hidden:false,querySelector(k){return children[k]??=node()},scrollIntoView(){},replaceChildren(){this.innerHTML=''}};
}
const nodes={},$=id=>nodes[id]??=node(),r={stats:[]},lineups=[{isMine:false},{isMine:true}];
const runs=[],reviews=[];
const ctx={$,r,current:r,epoch:1,revision:0,root:{hidden:false},timeout:null,clearTimeout,setTimeout,handle:fn=>fn,
 f:{elements:{namedItem:$},reportValidity:()=>true,checkValidity:()=>true},fields:()=>({seed:+$('seed').value,basicRate:37}),
 teams:()=>lineups,renderCompare:(report,result,seed,open)=>reviews.push({report,result,seed,open}),refreshDecks(){},
 window:{realRuleDefs:[{key:'basicRate'}],simulateRealReport:(teams,seed,rules,stats)=>({teams,seed,rules,stats}),reportDeckUI:{
  hideReportTip(){},rollFightSeed:previous=>previous+1,
  runRealBatch:(teams,first,rules,progress)=>new Promise(resolve=>runs.push({teams,first,rules,progress,resolve}))
 }}};
vm.runInNewContext(source.slice(start,end),ctx);
const button=$('rrBatch'),box=$('rrBatchResult'),result={html:'汇总',rows:[{seed:71,outcome:'我方胜利'},{seed:28,outcome:'我方战败'}]};
async function check(){
 $('seed').value='71';$('seedLocked').checked=true;
 let pending=button.onclick();
 assert(button.disabled);assert(!box.hidden);assert(runs[0].progress(20,100));assert.equal(box.querySelector('progress').value,20);
 runs[0].resolve(result);await pending;
 assert(!button.disabled);assert.match(box.innerHTML,/进攻胜/);assert.match(box.innerHTML,/防守胜/);
 box.querySelector('select').onchange({target:{value:'28'}});
 assert.equal(reviews[0].seed,28);assert.equal(reviews[0].result.rules.basicRate,37);assert(reviews[0].open);
 assert.equal($('seed').value,71);
 pending=button.onclick();assert.equal(runs[1].first,71);box.querySelector('button').onclick();
 assert(!runs[1].progress(50,100));runs[1].resolve(result);await pending;assert(box.hidden&&!button.disabled);
 $('seedLocked').checked=false;
 pending=button.onclick();assert.equal(runs[2].first,72);ctx.f.oninput();runs[2].resolve(result);await pending;assert(box.hidden);
 pending=button.onclick();ctx.epoch++;assert(!runs[3].progress(10,100));runs[3].resolve(null);await pending;
 assert(box.hidden&&!button.disabled);
 console.log('PASS: batch form, progress, locked and random seed, single replay, cancellation, edits and navigation');
}
check().catch(e=>{console.error(e);process.exitCode=1});
