const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('real-reports.js','utf8');
const slice=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const code=slice(' function showPage(',' // Build each entry')+slice(' const shotParts=',' function captureGallery(');
function setup(images,pages=2){
 const current={id:'fixture',height:1000,pages,panels:{images,cards:[{index:1,name:'黄盖',side:'attack',treasures:[{name:'宝物甲'}]}]}};
 const nodes={},$=id=>nodes[id]??={style:{}};
 const ctx={current,$,esc:s=>String(s)};
 vm.runInNewContext(code,ctx);
 const shots=ctx.panelShots(current),html=ctx.shotControls(current,shots);
 const controls=key=>Object.fromEntries([...html.matchAll(new RegExp(`data-${key}="(.*?)"`,'g'))].map(([,v])=>[v,{dataset:{[key]:v},setAttribute(k,x){this[k]=x}}]));
 const tabs=controls('shot'),parts=controls('part');
 $('rrShots').querySelectorAll=q=>Object.values(q==='[data-shot]'?tabs:parts);
 ctx.bindShots(current,shots);ctx.showPage(0);
 return {ctx,$,tabs,parts,html,shots};
}
const kinds=['hero','gear','item0','item1','item2'];
const all=['result',...Array.from({length:6},(_,i)=>kinds.map(k=>`${i}-${k}`)).flat()];
const {ctx,$,tabs,parts,shots}=setup(all);
assert.equal(shots.length,31);assert.equal($('rrShotImg').src,undefined);
tabs.result.onclick();
for(const [i,key] of all.entries()){
 if(i)$('rrShotNext').onclick();
 assert.equal($('rrShotImg').src,`/api/real-reports/fixture/panel-${key}.webp`);
 assert.equal($('rrShotFull').href,$('rrShotImg').src);
}
assert.equal($('rrShotNext').disabled,true);
parts.gear.onclick();$('rrShotHero').value='1';$('rrShotHero').onchange();
assert.match($('rrShotImg').alt,/进攻方 2 · 黄盖 · 战具与坐骑/);
parts.item0.onclick();assert.match($('rrShotImg').alt,/自带宝物 · 宝物甲/);
ctx.showPage(1,450);assert.equal($('rrPanelViewer').hidden,true);assert.equal($('rrMark').style.top,'45%');
tabs.hero.onclick();assert.match($('rrShotImg').src,/1-item0/);
const partial=setup(['3-gear','5-item2'],0);
assert.equal(partial.parts.hero.disabled,true);assert.match(partial.$('rrShotImg').alt,/右侧 1/);
partial.$('rrShotNext').onclick();assert.match(partial.$('rrShotImg').alt,/自由宝物 2/);
assert.match(setup([]).html,/没有存档/);assert.match(setup(['result'],0).$('rrShotImg').alt,/战果总图/);
console.log('PASS: all 31 panel images, hero switching, partial archives, flow location and full-size links');
