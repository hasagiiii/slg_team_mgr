'use strict';
(()=>{
 const css=document.createElement('link');css.rel='stylesheet';css.href='/kit-scan.css';document.head.append(css);
 $('poolAdd').insertAdjacentHTML('beforebegin','<button type="button" id="kitImport">图片导入</button>');
 $('kitImport').hidden=!kitKinds[poolKind];
 document.body.insertAdjacentHTML('beforeend',`<dialog id="scanBox" aria-labelledby="scanTitle">
 <div class="top"><h3 id="scanTitle">图片导入 · 坐骑与战具</h3><button id="scanClose">关闭</button></div>
 <div class="scanInner"><div class="scanDrop" id="scanDrop"><div><b>粘贴截图 Ctrl + V</b><small>或将 PNG、JPEG、WebP 拖到这里，支持长截图和多张图片。</small></div>
 <input hidden type="file" id="scanFiles" accept="image/png,image/jpeg,image/webp" multiple><button id="scanPick">本地上传</button></div>
 <div id="scanThumbs"></div><div class="scanActions"><button class="primary" id="scanGo" disabled>开始识别</button><small>截图将发送至系统配置的 AI 服务，需使用支持图片的模型。核对后再入库。</small></div>
 <p id="scanStatus" role="status"></p><div id="scanTools" hidden><button id="scanSafe">选择无疑问项</button><button id="scanNone">全部取消</button><button id="scanAdd">补录一行</button></div>
 <div id="scanRows"></div></div><div class="scanFooter"><b id="scanCount">尚未选择图片</b><button id="scanCommit" class="primary" disabled>确认入库</button></div></dialog>`);
 const box=$('scanBox'),msg=$('scanStatus'),catalog=Object.entries(heroGear.items);
 let shots=[],rows=[],busy=false,batch=null,seq=0,target=null;
 const ownerList=()=>heroes.filter(h=>poolState.heroes[h.id]);
 const matchKey=p=>{const t=heroGear.items[p.id];return JSON.stringify([t?.kind,t?.name,t?.quality,Object.entries(p.stats).sort(),p.skills])};
 function message(text){msg.textContent=text}
 function open(){
  $('scanTitle').textContent=target?`${target.draft?.title||'我的队伍'} · ${byHero.get(target.id).name} · 图片导入`:'图片导入 · 坐骑与战具';
  $('scanCommit').textContent=target?.draft?.applyReportKit?'应用到本场战报':target?'确认穿戴':'确认入库';
  if(!box.open)box.showModal();
  if(!['辽东马','凉州马','淮北马'].every(name=>catalog.some(([,t])=>t.kind==='mount'&&t.name===name&&t.quality===2&&t.pools[1].includes(310513)))){
   message('当前服务仍在使用旧坐骑目录，缺少蓝品坐骑或「绝尘」。请用新版启动程序打开点将台，再导入图片。');
  }
 }
 $('kitImport').onclick=open;
 window.scanHeroKit=(id,draft=null)=>{
  if(busy||box.open)return;
  target={id,draft};open();render();
 };
 function reset(){for(const s of shots)URL.revokeObjectURL(s.url);shots=[];rows=[];batch=null;seq=0;message('');render()}
 $('scanClose').onclick=()=>{if(!busy)box.close()};box.oncancel=e=>{if(busy)e.preventDefault()};box.onclose=()=>{target=null;reset()};
 function receive(files){
  if(busy)return;
  const pics=Array.from(files).filter(f=>/^image\/(png|jpeg|webp)$/.test(f.type));
  if(!pics.length){message('请使用 PNG、JPEG 或 WebP 图片。');return}
  open();let skipped=0;
  for(const file of pics){
   if(shots.length>=8||file.size>25*1024*1024){skipped++;continue}
   shots.push({id:++seq,file,url:URL.createObjectURL(file),state:'待识别'});
  }
  message(skipped?'部分图片未加入：每批最多 8 张，每张不超过 25 MB。':'');render();
 }
 document.addEventListener('paste',e=>{
  if(!box.open&&($('mine').hidden||!kitKinds[poolKind]||document.querySelector('dialog[open]')))return;
  const files=Array.from(e.clipboardData?.files||[]);if(!files.some(f=>f.type.startsWith('image/')))return;
  e.preventDefault();receive(files);
 });
 $('scanPick').onclick=()=>$('scanFiles').click();
 $('scanFiles').onchange=e=>{receive(e.target.files);e.target.value=''};
 $('scanDrop').ondragover=e=>e.preventDefault();$('scanDrop').ondrop=e=>{e.preventDefault();receive(e.dataTransfer.files)};
 $('scanThumbs').onclick=e=>{
  if(busy)return;const b=e.target.closest('[data-shot]');if(!b)return;
  const s=shots.find(v=>v.id===+b.dataset.shot);if(!s)return;
  if(b.dataset.action==='view'){window.open(s.url,'_blank','noopener');return}
  if(s.done&&!confirm('移除这张图片及其识别结果？'))return;
  URL.revokeObjectURL(s.url);shots=shots.filter(x=>x!==s);rows=rows.filter(x=>x.shot!==s.id);render();
 };
 async function slices(file){
  const bitmap=await createImageBitmap(file);
  try{
   const {width:w,height:h}=bitmap;
   if(w*h>60000000||w<50||h<30)throw Error('图片尺寸不适合识别，请裁剪后重试。');
   const ratio=Math.min(1,1500/w),height=Math.floor(1560/ratio),overlap=Math.round(height*.13);
   const canvas=document.createElement('canvas');canvas.width=Math.round(w*ratio);const images=[];
   for(let top=0;top<h;top+=height-overlap){
    if(images.length>=12)throw Error('长图过长，请分成两张上传。');
    const n=Math.min(height,h-top);canvas.height=Math.round(n*ratio);
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,top,w,n,0,0,canvas.width,canvas.height);images.push(canvas.toDataURL('image/jpeg',.92));
    if(top+n>=h)break;
   }
   if(images.join('').length>11.8*1024*1024)throw Error('图片过大，请分段上传。');return images;
  }finally{bitmap.close()}
 }
 async function api(route,payload){
  const r=await fetch('/api/kit-'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:playerName,...payload})});
  const result=await r.json();if(!r.ok)throw Error(result.message||'导入失败，请刷新后重试。');return result;
 }
 function matchSkills(entry,names){
  const skills=[null,null],notes=[];
  for(const name of names){
   const type=entry?.pools.findIndex(p=>p.some(n=>heroGear.skills[n].name===name))??-1;
   if(type<0||skills[type])notes.push('核对技能：'+name);
   else skills[type]=entry.pools[type].find(n=>heroGear.skills[n].name===name);
  }
  return {skills,notes};
 }
 function makeRow(raw,shot){
   const grade=String(raw.quality||'').trim().replace(/[色品]/g,'').replace('金','橙');
   const matches=raw.id?[]:catalog.filter(([,t])=>t.name===raw.name&&(!raw.kind||raw.kind===t.kind)&&(kitGrades[t.quality]===grade||String(t.quality)===grade));
   const id=+raw.id||(matches.length===1?+matches[0][0]:0),entry=heroGear.items[id],names=raw.skills||[];
   const {skills,notes}=matchSkills(entry,names);
   if(raw.note)notes.push(raw.note);
  const owner=target?.id??ownerList().find(h=>h.name===raw.owner)?.id;
  if(raw.owner&&!owner)notes.push('未找到佩戴者：'+raw.owner+'，默认闲置');
  const attrs=raw.stats||[];
   return {id,shot,source:[raw.quality,raw.name].filter(Boolean).join(' · '),names,skills,attrs:[attrs[0]||['',''],attrs[1]||['','']],owner:owner?String(owner):'',notes,checked:false};
 }
 function check(row){
  const t=heroGear.items[row.id];if(!t)return '请选择匹配的物品';
   const stats={};for(const [k,v] of row.attrs){
   if(!k&&!v)continue;
   if(!kitStats.includes(k)||!/^\d{1,4}(?:\.\d{1,2})?$/.test(v)||+v<=0||k in stats)return '请核对属性和数值（不可重复）';
   stats[k]=Math.round(Number(v)*100);
  }
  if(!Object.keys(stats).length)return '请填写至少一条属性';
  if(t.kind==='weapon'&&t.quality===3&&row.skills.every(Boolean))return '紫色战具只可保留一条词条';
  row.piece={id:row.id,skills:row.skills,stats};return '';
 }
 function assess(auto=false){
  const inventory=target?.draft?.away||target?.draft?.applyReportKit?[]:Object.entries(poolState.kitLibrary||{});
  const seen=new Set(inventory.map(([,x])=>matchKey(x.piece)));
  const owners=new Set(target?[]:inventory.filter(([,x])=>x.owner).map(([,x])=>x.owner+':'+heroGear.items[x.piece.id].kind));
  const totals={mount:0,weapon:0};let invalid=0;
  rows.forEach((row,i)=>{
   const t=heroGear.items[row.id],key=row.owner+':'+t?.kind;
   let error=check(row);const sig=error?null:matchKey(row.piece),dup=!target&&sig&&seen.has(sig);
   const conflict=row.owner&&owners.has(key);
   if(conflict)error=target?'同类装备只能勾选一件':'佩戴者已有同类物品，请改为闲置或选择其他武将';
   let plan='';row.transfer=null;
   if(target&&!error){
    const match=inventory.map(([,x])=>x).filter(x=>matchKey(x.piece)===sig);
    const hit=match.find(x=>x.owner===row.owner)||match.find(x=>!x.owner)||match[0];
    if(target.draft?.applyReportKit)plan='仅更新战报队伍';
    else if(target.draft?.away)plan='本敌队新增';
    else if(!hit)plan='个人库新增';
    else if(target.draft||!hit.owner||hit.owner===row.owner)plan='复用已有装备';
    else{row.transfer=hit.owner;plan=`从${kitOwnerName(hit)}调入`}
   }
   if(auto===true||auto===row)row.checked=!error&&!dup&&!row.notes.length;
   if(row.checked){if(error)invalid++;else{totals[t.kind]++;seen.add(sig);if(row.owner)owners.add(key)}}
   const card=$('scanRows').children[i];if(!card)return;
   card.querySelector('.scanPlan').textContent=plan;
   card.querySelector('[data-f="checked"]').checked=row.checked;
   card.classList.toggle('isPicked',row.checked);card.classList.toggle('invalid',!!error);
   card.querySelector('.scanWarn').textContent=[error,dup?'疑似重复，确认是另一件后可勾选':'',...row.notes].filter(Boolean).join('；');
  });
  $('scanCommit').disabled=busy||!!invalid||totals.mount+totals.weapon===0;
  $('scanCount').textContent=rows.length?`已选坐骑 ${totals.mount} · 战具 ${totals.weapon} / 共 ${rows.length} 行${invalid?' · '+invalid+' 行有误':''}`:`已选 ${shots.length} 张图片`;
 }
 function render(auto=false){
  $('scanThumbs').innerHTML=shots.map(s=>`<div><button data-action="view" data-shot="${s.id}" title="查看原图"><img src="${s.url}" alt="截图 ${s.id}"><span>图 ${s.id} · ${esc(s.state)}</span></button><button data-shot="${s.id}" aria-label="移除图片" ${busy?'disabled':''}>×</button></div>`).join('');
  $('scanGo').disabled=busy||!shots.some(s=>!s.done);$('scanPick').disabled=$('scanClose').disabled=busy;
  $('scanTools').hidden=!rows.length;$('scanTools').inert=busy;$('scanRows').inert=busy;
  $('scanRows').innerHTML=rows.map((row,i)=>{
   const t=heroGear.items[row.id];
   function field(label,f,options,value){return `<label>${label}<select data-f="${f}">${options.map(([k,title])=>`<option value="${esc(k)}" ${String(value??'')===String(k)?'selected':''}>${esc(title)}</option>`).join('')}</select></label>`}
   const names=[['','选择物品'],...catalog.map(([k,x])=>[k,kitKinds[x.kind]+' · '+itemLabel(k,x)])];
   return `<article data-index="${i}"><div class="scanRowTitle"><label><input type="checkbox" data-f="checked"> ${row.shot?'图 '+row.shot:'补录'} · ${i+1}</label>${t?img(t.icon,t.name,'kitIcon'):''}<span>${esc(row.source)}</span><span class="scanPlan"></span></div>
    <div class="scanFields">${field('物品与品质','id',names,row.id)}${target?'':field('佩戴者','owner',[['','闲置'],...ownerList().map(h=>[h.id,h.name])],row.owner)}
    ${row.attrs.map(([k,v],j)=>`<div class="scanAttr">${field(j?'副属性':'主属性','attr'+j,[['','无'],...kitStats.map(a=>[a,a])],k)}<label>数值<input type="number" step="0.01" min="0.01" data-f="value${j}" value="${esc(v)}"></label></div>`).join('')}
    ${t?t.pools.map((pool,j)=>field((t.kind==='mount'?['天赋','领悟']:['特技','特效'])[j],'skill'+j,[['','无'],...pool.map(s=>[s,kitSkillLabel(s)])],row.skills[j])).join(''):''}</div><p class="scanWarn"></p></article>`;
  }).join('');assess(auto);
 }
 $('scanRows').onchange=e=>{
  const f=e.target.dataset.f;if(!f)return;const row=rows[+e.target.closest('article').dataset.index],v=e.target.value,j=+f.slice(-1);
  if(f==='checked')row.checked=e.target.checked;
  else if(f==='id'){
   row.id=+v;const matched=matchSkills(heroGear.items[row.id],row.names);
   row.skills=matched.skills;row.notes=row.notes.filter(s=>!s.startsWith('核对技能：')).concat(matched.notes);
   render();return;
  }
  else if(f==='owner')row.owner=v;
  else if(f.startsWith('skill'))row.skills[j]=+v||null;
  else row.attrs[j][f.startsWith('attr')?0:1]=v;
  assess();
 };
 $('scanSafe').onclick=()=>assess(true);$('scanNone').onclick=()=>{for(const row of rows)row.checked=false;assess()};
 $('scanAdd').onclick=()=>{rows.push(makeRow({},0));render();$('scanRows').lastElementChild.scrollIntoView({block:'nearest'})};
 $('scanGo').onclick=async()=>{
  if(busy)return;busy=true;render();const failed=[];
  try{
   await writeQueue;
   for(const shot of shots.filter(s=>!s.done)){
    message(`正在识别图 ${shot.id}，请稍候…`);
    try{
     const result=await api('scan',{images:await slices(shot.file),panel:!!target});
     const added=result.rows.map(v=>makeRow(v,shot.id));
     if(!added.length)throw Error('没有识别到物品，请检查截图。');
     shot.done=true;shot.state=added.length+' 行';for(const item of added){rows.push(item);assess(item)}
    }catch(e){shot.state='识别失败';failed.push(`图 ${shot.id}：${e.message}`)}
    render();
   }
   message(failed.join('；')||(target?'请核对属性和词条，未勾选的槽位保持不变。':'请核对物品、属性、技能和佩戴者。疑似重复或不确定的行默认不勾选。'));
  }finally{busy=false;render()}
 };
 async function equipTarget(){
  const {id,draft}=target,selected=rows.filter(r=>r.checked),pieces=selected.map(r=>r.piece);
  if(draft?.applyReportKit){
   try{draft.applyReportKit(pieces);box.close();notice(`已更新本场战报中${byHero.get(id).name}的${pieces.map(p=>heroGear.items[p.id].name).join('、')}`)}
   catch(e){message(e.message)}
   return;
  }
  const transfers={},moves=[];
  for(const row of selected)if(row.transfer){
   const item=heroGear.items[row.id];transfers[item.kind]=row.transfer;
   moves.push(`从${kitOwnerName({owner:row.transfer})}调入「${item.name}」`);
  }
  if(moves.length&&!confirm(`确认${moves.join('、')}给${byHero.get(id).name}？`))return;
  busy=true;render();message('正在穿戴…');
  try{
   let keys={};
   if(!draft?.away){
    const request=writeQueue.then(()=>api('import',{hero:String(id),draft:!!draft,pieces,transfers}));
    writeQueue=request.catch(()=>{});
    const result=await request;
    poolState=result.pool;keys=result.keys;syncPool();
   }
   if(draft){
    for(const piece of pieces){
     const kind=heroGear.items[piece.id].kind,key=keys[kind];
     equipDraftKit(draft,id,kind,key?poolState.kitLibrary[key].piece:piece,key,false,false);
    }
    draft.commit();
   }
   busy=false;box.close();notice(`${byHero.get(id).name}已穿戴${pieces.map(p=>heroGear.items[p.id].name).join('、')}`);
  }catch(e){busy=false;render();message(e.message)}
 }
 $('scanCommit').onclick=async()=>{
  if(busy)return;assess();if($('scanCommit').disabled)return;
  if(target)return equipTarget();
  const chosen=rows.filter(x=>x.checked).map(x=>({piece:x.piece,owner:x.owner||null}));
  if(chosen.length>300){message('单次最多导入 300 件，请减少勾选数量。');return}
  busy=true;render();message('正在入库…');batch??=crypto.randomUUID();
  try{
   await writeQueue;const state=await api('import',{batch,rows:chosen});poolState=state;
   const kinds=new Set(chosen.map(x=>heroGear.items[x.piece.id].kind));
   if(!kinds.has(poolKind))poolKind=[...kinds][0];
   $('poolQuery').value='';openMine(poolKind);syncPool();busy=false;box.close();notice(`已导入 ${chosen.length} 件物品`);
  }catch(e){message(e.message);busy=false;render()}
 };
})();
