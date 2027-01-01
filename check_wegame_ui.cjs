'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const nodes = {}, calls = [];
const $ = id => nodes[id] ??= {
 value: id==='rrMode'?'mumu':'', hidden:true,
 insertAdjacentHTML(_,html){this.innerHTML=html},
 replaceChildren(){this.innerHTML=''}, classList:{toggle(){}}
};
const side={remaining:100,total:900,members:[{name:'赵云',remaining:100,total:900}]};
const entry={id:'1234',created:'2026-12-01',title:'WeGame 战果',attack:[],defense:[],winner:'unknown',
 overview:{outcome:'平局',sides:[side,side]}};
const ctx={$,document:{createElement:()=>({}),head:{append(){}}},window:{addEventListener(){}},heroes:[],openDrill(){},
 playerName:'test',clearTimeout,esc:String,sessionStorage:{getItem(k){return k.endsWith('.captureMode')?'wegame-detail':null},removeItem(){},setItem(){}},
 async fetch(url,options){
  assert.equal(url,'/api/real-reports');
  const body=JSON.parse(options.body);
  calls.push(body);
  return {ok:true,json:async()=>body.action==='list'?{items:[entry],local:true,job:{}}:body.action==='detail'?entry:{ready:true}};
 }};
vm.runInNewContext(fs.readFileSync('real-reports.js','utf8'),ctx);
(async()=>{
 await ctx.window.showRealReports();
 assert.equal($('rrMode').hidden,false);
 assert.equal($('rrMode').value,'wegame');
 assert.equal(($('mine').innerHTML.match(/<option value="wegame[^"]*"/g)||[]).length,1);
 assert.match($('mine').innerHTML,/<option value="wegame">WeGame<\/option>/);
 assert.match($('rrRows').innerHTML,/平局/);
 assert.match($('rrRows').innerHTML,/赵云/);
 for(const mode of ['mumu','wegame','wegame-result','wegame-detail']){
  $('rrMode').value=mode;
  $('rrMode').onchange();
  if(mode!=='mumu')assert.match($('rrCaptureRequirement').textContent,/自动滚动.*战果.*坐骑/);
  await $('rrProbe').onclick();
  assert.equal(calls.at(-1).action,mode==='mumu'?'probe':'wegameProbe');
  await $('rrStart').onclick();
  assert.equal(calls.at(-1).action,mode==='mumu'?'start':'wegame');
  if(mode!=='mumu')assert.equal(calls.at(-1).mode,'wegame');
 }
 await $('rrRows').onclick({target:{closest:()=>({dataset:{open:entry.id}})}});
 assert.match($('rrDetail').innerHTML,/panel-result.webp/);
 assert.doesNotMatch($('rrDetail').innerHTML,/rrAI|rrRetry/);
 console.log('PASS: MuMu and WeGame modes, local request routing, result list and detail');
})().catch(e=>{console.error(e);process.exitCode=1});
