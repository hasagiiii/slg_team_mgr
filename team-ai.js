'use strict';
(() => {
 const btn=document.createElement('button');btn.id='teamAI';btn.textContent='AI 配将';btn.className='primary';
 const plansBtn=document.createElement('button');plansBtn.id='myPlans';plansBtn.textContent='我的配将 · 历史';
 $('mineActions').append(plansBtn,btn);
 document.body.insertAdjacentHTML('beforeend',`<dialog id="teamWindow" aria-labelledby="teamTitle">
  <div class="top"><h3 id="teamTitle">AI 配将</h3><button id="teamClose">关闭</button></div>
  <form id="teamRequest"><div class="teamFilters">
   <label class="eliteBox"><input type="checkbox" id="teamElite" checked> 排除低阶武将（紫色、蓝色）</label>
   <label class="eliteBox"><input type="checkbox" id="teamExcludeDeployed"> 排除已配队资源（武将、宝物、战具、坐骑）</label>
  </div><p id="teamSummary"></p>
  <div class="line"><label>队数 <select id="teamCount"></select></label><label>单队御值上限 <select id="teamCap"></select></label></div>
  <label>配队偏好（选填）<textarea id="teamPref" rows="2" maxlength="300" placeholder="例如：优先同阵营，第一队以孙权为核心，兼顾续航"></textarea></label>
  <small>按满槽规划：每人自带 1 件宝物，另配 2 件个人宝物，跨队不重复。战法按学习顺序列出，需解锁对应槽位。生成时将候选武将、宝物、等级、战法和偏好发给配置的 AI 服务。</small>
  <div class="line"><button class="primary" id="teamGo">生成阵容</button><button id="previewPrompt" type="button">预览 Prompt</button><small id="runTime"></small><span id="teamMessage" role="status"></span></div>
  <details id="teamPrompt" hidden><summary>本次 Prompt · <span id="promptCount"></span></summary><pre id="promptBody"></pre></details>
  <details id="publicSummary" hidden open><summary>推理摘要</summary><pre id="summaryBody"></pre></details>
  <details id="liveResponse" hidden open><summary>实时输出 · 阵容数据</summary><pre id="outputBody"></pre></details>
  </form>
  <div id="teamResult"></div></dialog>
  <dialog id="planWindow" aria-labelledby="planTitle"><div class="top"><h3 id="planTitle">我的配将 · AI 历史</h3><button id="planClose">关闭</button></div><div id="planList"></div><p id="planStatus" role="status"></p><div id="savedTeam"></div></dialog>
  <dialog id="teamNoteBox" aria-labelledby="noteTitle"><div class="top"><h3 id="noteTitle">配队分析</h3><button id="noteClose">关闭</button></div><div id="teamNoteBody"></div></dialog>`);
 const box=$('teamWindow'),msg=$('teamMessage'),go=$('teamGo'),exclude=$('teamExcludeDeployed');
 const filters=['teamCount','teamCap','teamElite','teamExcludeDeployed'];
 $('teamCap').innerHTML=Array.from({length:18},(_,i)=>opt(18-i,18-i+' 御')).join('');
 let waiting=false;
 $('teamCount').innerHTML=poolState.teams.map((_,i)=>opt(i+1,(i+1)+' 队')).join('');
 function check(){
  const deployed=new Set(exclude.checked?poolState.teams.flatMap(t=>t.members.filter(Boolean)):[]);
  const reserved=new Set([...deployed].flatMap(id=>gearPair(id).filter(Boolean)));
  const owned=heroes.filter(h=>poolState.heroes[h.id]);
  const valid=owned.filter(h=>!deployed.has(h.id)).map(h=>trainedQuality(h)).filter(q=>!$('teamElite').checked||q.grade==='名将');
  const count=+$('teamCount').value,need=count*3,m=Object.keys(poolState.items).filter(id=>!reserved.has(+id)).length;
  $('teamSummary').textContent=`可用武将 ${valid.length} / ${owned.length} 名 · 可用宝物 ${m} 件 · 需要 ${need*2} 件`;
  let kitSummary=$('aiKitSummary');
  if(!kitSummary){kitSummary=document.createElement('p');kitSummary.id='aiKitSummary';$('teamSummary').after(kitSummary)}
  const counts=['weapon','mount'].map(kind=>kitEntries(kind).filter(([,x])=>!deployed.has(+x.owner)).length);
  const slots=poolState.teams.filter(t=>!t.members.some(Boolean)).length;
  const note=exclude.checked?`仅使用剩余资源，可保存到 ${slots} 个空队。${slots<count?'空队不足，部分方案只能预览。':''}`:'';
  kitSummary.textContent=`可用战具 ${counts[0]} 件 · 坐骑 ${counts[1]} 匹 · ${peakLevel()>=30?'按实物分配，跨队不重复':'未达 30 级，仅预配'}。${note}生成时会将可用装备的属性、技能和佩戴者编号发送给配置的 AI 服务。`;
  const errors=[];
  if(valid.length<need)errors.push(`还差 ${need-valid.length} 名武将`);
  if(m<need*2)errors.push(`还差 ${need*2-m} 件宝物`);
  if(valid.length>=need&&valid.map(h=>h.cost).sort((a,b)=>a-b).slice(0,need).reduce((a,b)=>a+b,0)>count*+$('teamCap').value)errors.push('御值上限过低');
  go.disabled=waiting||!!errors.length;
  $('previewPrompt').disabled=waiting||!!errors.length;
  if(!waiting)msg.textContent=errors.join('，');
  return !errors.length;
 }
 for(const id of filters)$(id).onchange=check;
 btn.onclick=()=>{check();box.showModal()};
 $('teamClose').onclick=()=>box.close();
 function kitRecommendation(row,kind){
  const title=kind==='weapon'?'战具':'坐骑',choice=row.kit?.[kind];
  if(!choice)return `<small>${row.kit?'本方案未分配'+title:'未记录具体'+title}</small>`;
  const piece=choice.piece,t=heroGear.items[piece.id];
  if(!t)return '<small>历史装备资料不可用</small>';
  const owner=choice.owner?byHero.get(+choice.owner)?.name:null;
  const source=+choice.owner===row.hero?'沿用':owner?`从${owner}调入`:'库中闲置';
  const attrs=Object.entries(piece.stats).map(([name,value])=>`${esc(name)} +${(value/100).toFixed(2)}`).join(' · ');
  const traits=piece.skills.map((sid,i)=>{
   const skill=heroGear.skills[sid];if(!skill)return '';
   return `<div class="aiTrait"><b>${(kind==='weapon'?['特技','特效']:['天赋','领悟'])[i]} · ${esc(skill.name)}</b> ${esc(skill.desc)}</div>`;
  }).join('');
  return `<div class="gear aiGear">${img(t.icon,t.name,'gearPic')}<span><b>${esc(t.name)}</b> · ${kitGrades[t.quality]}品<small>${row.kitActive?'':'预配 · '}${esc(source)}</small></span></div><div class="aiGearStats">${attrs||'未录入基础属性'}</div>${traits}`;
 }
 function member(row,plan){
  const h=byHero.get(row.hero);if(!h)return '<section class="buildHero">此武将当前不可用</section>';
  const points=row.points.map((p,i)=>p?`<span>${['武力','智力','统率','先攻'][i]} <b>${p}%</b></span>`:'').join('');
  const item=(icon,name,extra)=>`<div class="gear">${img(icon,name,'gearPic')}<span>${esc(name)}<small>${esc(extra)}</small></span></div>`;
  return `<section class="buildHero">
   <div class="buildIntro"><div class="buildTitle">${img(h.face,h.name,'heroPic')}<div><strong>${esc(h.name)}</strong><small>${row.level} 级 · ${row.cost??h.cost} 御 · ${armName[row.arm]}</small></div></div>
    ${row.slot?`<div class="buildPosition">队位 ${row.slot} · ${esc(row.eye||row.position)} · ${esc(row.formationBonus)}</div><small>先攻 ${row.speed.toFixed(2)} · ${row.matched?row.speedBonus?'天赋 +10%':'匹配但未解锁':'天赋未匹配'}</small>`:''}</div>
   <div class="buildGear"><h5>宝物${row.slot?'<small>装备顺序</small>':''}</h5>
    ${item(h.skill,h.mainSkill.name,'自带 · '+(h.mainSkill.type||'类型未知'))}${row.items.map((id,i)=>{const t=byItem.get(id);return item(t.icon,t.name,`${row.slot?'可换位 '+(i+1)+' · ':''}${t.type} · ${plan.levels[id]} 级`)}).join('')}
    <div class="gearReason">${esc(row.itemOrder)}</div></div>
   <div class="buildTactics"><h5>战法<small>学习顺序</small></h5>${row.tactics.map((id,i)=>{const t=byTactic.get(id);return `<details><summary>${i+1}. ${esc(t.name)}</summary><p>${esc(t.effect)}</p></details>`}).join('')}</div>
   <div class="buildSection"><h5>战具</h5>${kitRecommendation(row,'weapon')}</div>
   <div class="buildSection"><h5>坐骑属性</h5>${kitRecommendation(row,'mount')}<div>${esc(row.horse)}</div></div>
   <div class="buildSection"><h5>装备搭配理由</h5><div>${esc(row.gearReason||'本次方案没有实物分配记录。')}</div></div>
   <div class="buildSection"><h5>加点比例</h5><div class="buildPoints">${points}</div></div>
   <div class="buildSection"><h5>站位与作用</h5><div>${esc(row.role)}</div></div>
  </section>`;
 }
 function sequence(team){
  if(!team.pace)return '';
  const groups=new Map();
  for(const m of [...team.members].sort((a,b)=>b.speed-a.speed)){
   if(!groups.has(m.speed))groups.set(m.speed,[]);
   groups.get(m.speed).push(byHero.get(m.hero)?.name||'未知');
  }
  const speed=[...groups].map(([value,names])=>`${names.map(esc).join(' / ')} ${value.toFixed(2)}`).join(' → ');
  return `<p><b>${esc(team.shape)} · ${esc(team.troop)} · 天赋 ${team.matched}/3${team.preview?'（解锁试算）':''}</b></p><p>预计己方先攻：${speed}</p><small>同值并列。按当前加点、队伍等级、全体科技与兵系匹配试算。${team.members[0].kitActive?'已计入推荐战具和坐骑的固定先攻。':team.members[0].kit?'预配装备未计入。':''}不含临场效果。</small><p>${esc(team.pace)}</p>`;
 }
 function show(plan,selected=null){
  const matchup=(title,data)=>`<div class="matchup"><strong>${title} · ${data.enemy.map(esc).join(' / ')}</strong><div>${esc(data.why)}</div></div>`;
  return `<small>${plan.elite?'仅名将':'全部品质'}${plan.excludeDeployed?' · 已排除在队资源':''} · ${plan.cap} 御上限${plan.preference?' · '+esc(plan.preference):''}</small>`+plan.teams.map((team,i)=>selected!==null&&i!==selected?'':`<article class="personalCard"><h3>第 ${i+1} 队 · ${team.cost} / ${plan.cap} 御</h3>${sequence(team)}<div class="buildGrid">${team.members.map(m=>member(m,plan)).join('')}</div><h4>配将理由</h4><div class="reasonText">${esc(team.reason)}</div>${matchup('克制队伍',team.advantage)}${matchup('被克制队伍',team.risk)}</article>`).join('');
 }
 const exportButtons='<button type="button" data-export="png">导出图片</button><button type="button" data-export="pdf">导出 PDF</button>';
 // SVG images have their own viewport. Resolve responsive rules against the
 // current page so the snapshot keeps the visible grid, including subgrid.
 function planStyles(){
  function rules(list){
   return Array.from(list,rule=>{
    if(rule instanceof CSSMediaRule)return matchMedia(rule.conditionText).matches?rules(rule.cssRules):'';
    return rule.cssText;
   }).join('\n');
  }
  return Array.from(document.styleSheets).filter(sheet=>!sheet.disabled&&(!sheet.href||
   ['/catalog.css','/pool.css'].includes(new URL(sheet.href).pathname))).map(sheet=>rules(sheet.cssRules)).join('\n');
 }
 async function embedPlanIcons(root){
  // A foreignObject rendered as an image cannot load external resources.
  const icons=new Map();
  async function inline(src){
   const response=await fetch(src);
   if(!response.ok)throw Error('图片不可用');
   const blob=await response.blob();
   return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;
    reader.readAsDataURL(blob);
   });
  }
  await Promise.all(Array.from(root.querySelectorAll('img'),async image=>{
   const src=image.src;image.loading='eager';
   try{
    if(!icons.has(src))icons.set(src,inline(src));
    image.src=await icons.get(src);await image.decode();
   }catch{
    const fallback=document.createElement('span');fallback.className='symbol '+image.className;
    fallback.textContent=image.alt.slice(0,1);image.replaceWith(fallback);
   }
  }));
 }
 // Prefer team boundaries, then gaps between lines in all three columns.
 function planPages(root,pageHeight){
  const bounds=root.getBoundingClientRect(),height=Math.ceil(bounds.height),pages=[];
  const teams=Array.from(root.querySelectorAll('article'),el=>Math.floor(el.getBoundingClientRect().top-bounds.top)-6);
  const lines=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),range=document.createRange();
  for(let node;node=walker.nextNode();){
   if(!node.textContent.trim())continue;
   range.selectNodeContents(node);
   for(const rect of range.getClientRects())lines.push(rect);
  }
  for(const el of root.querySelectorAll('img,.gear,.buildTitle,.buildPoints,.matchup'))lines.push(el.getBoundingClientRect());
  const blocked=new Uint8Array(height+1);
  for(const rect of lines){
   if(rect.height<pageHeight)blocked.fill(1,Math.max(0,Math.floor(rect.top-bounds.top)+1),Math.ceil(rect.bottom-bounds.top));
  }
  for(let top=0;top<height;){
   let end=Math.min(top+pageHeight,height);
   if(end<height){
    const next=teams.find(y=>y>top+pageHeight*.65&&y<=end);
    if(next)end=next;
    const limit=end;
    while(end>top&&blocked[end])end--;
    if(end===top)end=limit;
   }
   pages.push({top,height:end-top});top=end;
  }
  return pages;
 }
 async function planSnapshot(plan,selected,title,container,pdf){
  if(!plan.teams.length||selected!==null&&!plan.teams[selected])throw Error('这份方案没有可导出的队伍。');
  const width=Math.ceil(container.getBoundingClientRect().width)+32;
  const root=document.createElement('div'),content=document.createElement('div');
  root.style.cssText=`width:${width}px;padding:16px;background:var(--paper);overflow-wrap:anywhere`;
  content.className=container.id==='teamResult'?'generatedPlan':'historyPlan';
  content.innerHTML=show(plan,selected);
  for(const detail of content.querySelectorAll('details'))detail.open=true;
  const header=document.createElement('div');header.className='planExport planExportAll';
  const label=document.createElement('strong');label.textContent=title||(selected===null?`整套方案 · ${plan.teams.length} 队`:`第 ${selected+1} 队`);
  header.append(label);content.prepend(header);root.append(content);
  await embedPlanIcons(root);
  return snapshotImage(root,width,pdf);
 }
 async function snapshotImage(root,width,pdf=false){
  const host=document.createElement('div');host.setAttribute('aria-hidden','true');
  host.style.cssText='position:fixed;right:100%;top:0;pointer-events:none';
  host.append(root);document.body.append(host);
  try{
   await document.fonts.ready;
   const style=getComputedStyle(root),background=style.backgroundColor;
   root.style.font=style.font;root.style.color=style.color;
   const height=Math.ceil(root.getBoundingClientRect().height);
   const pages=pdf?planPages(root,Math.floor(width*2036/1440)):[{top:0,height}];
   const css=document.createElement('style');css.textContent=planStyles();
   const xml=new XMLSerializer();
   const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${xml.serializeToString(css)}${xml.serializeToString(root)}</foreignObject></svg>`;
   const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
   await image.decode();
   return {image,width,height,background,pages};
  }finally{host.remove()}
 }
 async function renderPlanImage(snapshot,page,pdf){
  const {image,width,height,background}=snapshot;
  // Keep a single PNG even for ten teams on a narrow screen. Limit both
  // dimensions and the pixel budget before allocating the backing canvas.
  const scale=pdf?1440/width:Math.min(2,32760/Math.max(width,height),Math.sqrt(32000000/(width*height)));
  const canvas=document.createElement('canvas');
  canvas.width=pdf?1440:Math.ceil(width*scale);canvas.height=pdf?2036:Math.ceil(height*scale);
  try{
   const ctx=canvas.getContext('2d');
   ctx.fillStyle=background;ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(image,0,page.top,width,page.height,0,0,canvas.width,page.height*scale);
   const data=await new Promise(resolve=>canvas.toBlob(resolve,pdf?'image/jpeg':'image/png',.94));
   if(!data)throw Error('浏览器未能生成图片，请尝试单队导出。');
   return data;
  }finally{canvas.width=canvas.height=1}
 }
 const ascii=s=>new TextEncoder().encode(s);
 // Each PDF page embeds exactly one A4-sized JPEG. All offsets are byte counts.
 function planPdf(images){
  const parts=[],offsets=[0];let length=0;
  function add(data){if(typeof data==='string')data=ascii(data);parts.push(data);length+=data.size??data.length}
  function object(id,body,stream){
   offsets[id]=length;add(`${id} 0 obj\n${body}\n`);
   if(stream){add('stream\n');add(stream);add('\nendstream\n')}
   add('endobj\n');
  }
  add('%PDF-1.4\n%âãÏÓ\n');object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
  images.forEach((im,i)=>{
   const n=3+3*i,paint=ascii('q 595.28 0 0 841.89 0 0 cm /Sheet Do Q');
   object(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Sheet ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);
   object(n+1,`<< /Type /XObject /Subtype /Image /Width 1440 /Height 2036 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.size} >>`,im);
   object(n+2,`<< /Length ${paint.length} >>`,paint);
  });
  const start=length;add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for(const n of offsets.slice(1))add(String(n).padStart(10,'0')+' 00000 n \n');
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'});
 }
 async function exportPlan(button,getPlan,selected=null,title=''){
  const group=button.parentElement,status=group.querySelector('[data-export-status]');
  const format=button.dataset.export,pdf=format==='pdf';
  const buttons=group.querySelectorAll('[data-export]');buttons.forEach(b=>b.disabled=true);
  status.textContent='正在排版…';
  try{
   const container=group.closest('#teamResult,#savedTeam')||$('savedTeam');
   const plan=await getPlan(),snapshot=await planSnapshot(plan,selected,title,container,pdf),images=[];
   for(const [i,page] of snapshot.pages.entries()){
    status.textContent=pdf?`正在生成 ${i+1} / ${snapshot.pages.length}…`:'正在生成 PNG 长图…';
    images.push(await renderPlanImage(snapshot,page,pdf));
   }
   const file=pdf?planPdf(images):images[0];
   const a=document.createElement('a'),url=URL.createObjectURL(file);
   const label=title||plan.teams[selected??0].members.map(m=>byHero.get(m.hero)?.name).filter(Boolean).join('-');
   a.download=`点将台-${label.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,60)}-${selected===null?'共'+plan.teams.length+'队':'第'+(selected+1)+'队'}.${format}`;
   a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   status.textContent=`已生成${pdf?' '+images.length+' 页 PDF':' PNG 长图'}`;
  }catch(e){status.textContent=e.message||'导出失败，请重试。'}finally{buttons.forEach(b=>b.disabled=false)}
 }
 function exportBar(getPlan,source,title){
  const bar=document.createElement('div');bar.className='planExport';
  bar.innerHTML=exportButtons+'<small data-export-status role="status"></small>';
  bar.onclick=e=>{const b=e.target.closest('[data-export]');if(b)return exportPlan(b,getPlan,source,title)};
  return bar;
 }
 async function plans(action,id,title){
  const r=await fetch('/api/plans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,title,account:playerName})});
  const data=await r.json();if(!r.ok)throw Error(data.message||'读取方案失败');return data;
 }
 function list(data){
  $('planList').innerHTML=data.plans.map(p=>`<div class="savedLine"><button data-view="${p.id}">${esc(p.title)}<small>${p.count} 队 · ${new Date(p.date).toLocaleString('zh-CN')}</small></button><button data-drop="${p.id}">删除</button></div>`).join('');
  $('planList').querySelectorAll('[data-drop]').forEach((b,i)=>{
   const p=data.plans[i];b.before(exportBar(()=>plans('get',p.id),null,p.title));
  });
  $('planStatus').textContent=data.plans.length?'每次成功生成都会自动记录。打开后可将任意一队保存到配队列表。':'暂无历史。成功生成的 AI 配将会自动出现在这里。';
 }
 $('planClose').onclick=()=>$('planWindow').close();
 let listVersion=0;
 async function loadHistory(){
  const version=++listVersion;
  $('savedTeam').replaceChildren();delete $('savedTeam').dataset.planId;$('planList').replaceChildren();$('planStatus').textContent='读取中…';
  try{const data=await plans('list');if(version===listVersion)list(data)}catch(e){if(version===listVersion)$('planStatus').textContent=e.message}
 }
 plansBtn.onclick=async()=>{
  $('planWindow').showModal();await loadHistory();
 };
 $('planList').onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  try{
   if(b.dataset.view){const version=++listVersion,plan=await plans('get',+b.dataset.view);if(version!==listVersion)return;renderPlan($('savedTeam'),plan,+b.dataset.view,b.firstChild.textContent);$('savedTeam').dataset.planId=b.dataset.view;$('planStatus').textContent=b.firstChild.textContent;if($('planStatus').getClientRects().length)$('planStatus').scrollIntoView({block:'center'})}
   if(b.dataset.drop&&confirm('确定删除这套配将？')){list(await plans('delete',+b.dataset.drop));$('savedTeam').replaceChildren();delete $('savedTeam').dataset.planId}
  }catch(err){$('planStatus').textContent=err.message}
 };
 function renderPlan(container,plan,id,title=''){
  container.innerHTML=show(plan);
  const all=exportBar(()=>plan,null,title);all.classList.add('planExportAll');
  all.insertAdjacentHTML('afterbegin',`<strong>整套方案 · ${plan.teams.length} 队</strong>`);container.prepend(all);
  const empty=poolState.teams.map((t,j)=>t.members.some(Boolean)?-1:j).filter(j=>j>=0);
  let nextEmpty=0;
  container.querySelectorAll('article.personalCard').forEach((article,source)=>{
   const saved=Object.entries(poolState.teamNotes||{}).find(([,n])=>n.id===id&&n.source===source);
   const bar=document.createElement('div');bar.className='assignPlan';
   bar.innerHTML=`<label>保存到<select aria-label="推荐 ${source+1} 的目标队伍">${poolState.teams.map((t,j)=>opt(j,`第 ${j+1} 队 · ${t.level} 级`)).join('')}</select></label><button type="button" class="primary">保存此队</button><small role="status"></small>`;
   article.querySelector('h3').after(bar);
   if(plan.teams.length>1){const one=exportBar(()=>plan,source,title);one.insertAdjacentHTML('afterbegin','<small>仅此队</small>');bar.after(one)}
   const target=bar.querySelector('select'),button=bar.querySelector('button'),status=bar.querySelector('small');
    if(plan.excludeDeployed){
     for(const option of target.options)option.disabled=!empty.includes(+option.value);
     target.value=saved?saved[0]:String(empty[nextEmpty++]??empty[0]??'');
     if(saved||!empty.length){
      button.disabled=target.disabled=true;
      status.textContent=saved?`已存入第 ${+saved[0]+1} 队`:'没有空队，不能覆盖现有队伍。';
      return;
     }
    }else target.value=saved?saved[0]:String(source);
   if(saved)status.textContent=`已存入第 ${+saved[0]+1} 队`;
   target.onchange=()=>status.textContent='';
   button.onclick=async()=>{
    button.disabled=target.disabled=true;
    const dest=+target.value;
    async function apply(action){
     const r=await fetch('/api/plans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:playerName,action,id,source,target:dest})});
     const data=await r.json();if(!r.ok)throw Error(data.message||'无法保存配队');return data;
    }
    try{
     await writeQueue;status.textContent='正在检查队伍和宝物…';
     const preview=await apply('preview');
     const kitNote=plan.teams[source].members.some(m=>m.kit)?'同时穿戴推荐战具、坐骑，空位原物品卸下回库。':'保留原有战具和坐骑。';
     const lines=[`将 ${preview.heroes.join('、')} 保存到第 ${dest+1} 队（保留 ${preview.level} 级）？`,...preview.warnings,'同步阵型、兵种、站位和自由宝物。'+kitNote+'加点和战法保存为建议。'];
     if(!confirm(lines.join('\n'))){status.textContent='未更改队伍';return}
     poolState=await apply('apply');syncPool();
     if(plan.excludeDeployed){
      renderPlan(container,plan,id,title);
      if(box.open)check();
      return;
     }
     status.textContent=`已保存到配队列表 · 第 ${dest+1} 队`;
     for(const sibling of container.querySelectorAll('.assignPlan')){
      if(sibling!==bar&&+sibling.querySelector('select').value===dest)sibling.querySelector('small').textContent='';
     }
    }catch(err){status.textContent=err.message}finally{button.disabled=target.disabled=false}
   };
  });
 }
 $('noteClose').onclick=()=>$('teamNoteBox').close();
 $('peakTools').addEventListener('click',e=>{
  const btn=e.target.closest('[data-team-note]');if(!btn)return;
  const i=+btn.dataset.teamNote,n=poolState.teamNotes?.[i];if(!n)return;
  const live=poolState.teams[i],saved=n.formation;
  const changed=JSON.stringify(positions(live))!==JSON.stringify(positions(saved))||live.shape!==saved.shape||live.troop!==saved.troop||JSON.stringify(teamCells(live))!==JSON.stringify(teamCells(saved))||Object.entries(n.equipment).some(([hero,pair])=>JSON.stringify(gearPair(hero))!==JSON.stringify(pair));
  const kitChanged=n.team.members.some(m=>m.kit&&['mount','weapon'].some(kind=>{
   const ref=m.kit[kind],worn=poolState.heroKit[m.hero]?.[kind];
   if(!ref)return !!worn;
   return poolState.kitLibrary[ref.key]?.owner!==String(m.hero)||JSON.stringify(worn)!==JSON.stringify(ref.piece);
  }));
  $('noteTitle').textContent=`第 ${i+1} 队 · 配队分析`;
  $('teamNoteBody').innerHTML=`<p class="analysisInfo">${changed?'当前阵容或装备有变动，以下为保存时的推荐方案。':'以下为 AI 生成时的配队分析。'} 当前队伍 ${live.level} 级，推荐中的属性和等级沿用生成时的记录。</p>`+show({...n,teams:[n.team]});
  if(kitChanged)$('teamNoteBody').querySelector('.analysisInfo').prepend('战具或坐骑已变动，下方展示原推荐。');
  $('teamNoteBody').querySelector('h3').textContent=`第 ${i+1} 队 · ${n.team.cost} / ${n.cap} 御`;
  $('teamNoteBox').showModal();$('teamNoteBox').scrollTop=0;
 });
 function requestData(){return {account:playerName,cap:+$('teamCap').value,count:+$('teamCount').value,preference:$('teamPref').value.trim(),elite:$('teamElite').checked,excludeDeployed:exclude.checked}}
 function postTeam(body){return fetch('/api/team-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
 function paintPrompt(data){
  const instructions=Array.from(data.instructions).length, input=Array.from(data.input).length;
  const fmt=n=>n.toLocaleString('zh-CN');
  $('promptCount').textContent=`共 ${fmt(instructions+input)} 字符（指令 ${fmt(instructions)} · 输入数据 ${fmt(input)}）`;
  $('teamPrompt').hidden=false;
  $('promptBody').textContent=`instructions\n${data.instructions}\n\ninput\n${data.input}`;
 }
 $('previewPrompt').onclick=async()=>{
  if(waiting||!check())return;
  const button=$('previewPrompt');button.disabled=true;msg.textContent='正在准备 Prompt…';
  try{
   await writeQueue;const snapshot=requestData();const res=await postTeam({...snapshot,preview:true});const data=await res.json();
   if(waiting||JSON.stringify(snapshot)!==JSON.stringify(requestData()))return;
   if(!res.ok)throw Error(data.message||'无法生成预览');
   paintPrompt(data);$('teamPrompt').open=true;msg.textContent='本地预览，尚未调用模型。';
  }catch(err){if(!waiting)msg.textContent=err.message}finally{button.disabled=waiting||go.disabled}
 };
 $('teamRequest').addEventListener('input',()=>{if(!waiting)$('teamPrompt').hidden=true});
 function append(id,part){
  const pre=$(id),follow=pre.scrollHeight-pre.clientHeight-pre.scrollTop<36;
  pre.append(document.createTextNode(part));if(follow)pre.scrollTop=pre.scrollHeight;
 }
 function planEvent(type,data){
  if(type==='prompt'){paintPrompt(data);msg.textContent='Prompt 已就绪，正在等待模型响应…'}
  if(type==='status')msg.textContent=data;
  if(type==='summary'){$('publicSummary').hidden=false;append('summaryBody',data);msg.textContent='正在接收推理摘要…'}
  if(type==='output'){$('liveResponse').hidden=false;append('outputBody',data);msg.textContent='正在接收阵容…'}
  if(type==='finalText'){$('liveResponse').hidden=false;if($('outputBody').textContent!==data)$('outputBody').textContent=data}
 }
 async function consume(resp,onEvent=planEvent){
  if(!resp.ok&&!resp.headers.get('content-type')?.includes('json'))throw Error('服务请求失败，请检查本地服务是否已更新并重启。');
  if(!resp.ok||!resp.headers.get('content-type')?.includes('ndjson')){
   const json=await resp.json();if(!resp.ok)throw Error(json.message||'生成失败，请稍后再试。');return json;
  }
  const reader=resp.body.pipeThrough(new TextDecoderStream()).getReader();let buffer='',result=null;
  function event(line){
   if(!line.trim())return;
   const {type,data}=JSON.parse(line);
   if(type==='error')throw Error(data);
   if(type==='result')result=data;
   else onEvent(type,data);
  }
  try{
   while(true){const {value,done}=await reader.read();if(done)break;buffer+=value;const lines=buffer.split('\n');buffer=lines.pop();for(const line of lines)event(line)}
   event(buffer);
  }finally{reader.releaseLock()}
  if(!result)throw Error('响应提前结束，未收到完整结果。');return result;
 }
 window.consumeAIResponse=consume;
 $('teamRequest').onsubmit=async e=>{
  e.preventDefault();if(waiting||!check())return;
  waiting=true;go.disabled=true;msg.textContent='正在为你的武将池配队…';
  for(const id of [...filters,'teamPref'])$(id).disabled=true;
  const count=+$('teamCount').value,start=Date.now();
  $('previewPrompt').disabled=true;$('runTime').textContent='0 秒';
  const timer=setInterval(()=>$('runTime').textContent=Math.floor((Date.now()-start)/1000)+' 秒',1000);
  for(const id of ['teamPrompt','publicSummary','liveResponse']){$(id).hidden=true;$(id).open=id!=='teamPrompt'}
  for(const id of ['promptBody','summaryBody','outputBody'])$(id).textContent='';
  $('teamResult').replaceChildren();
  try{
   await writeQueue;
   const data=await consume(await postTeam({...requestData(),stream:true}));
   $('liveResponse').open=false;
   if(!$('summaryBody').textContent){$('publicSummary').hidden=false;$('publicSummary').open=false;$('summaryBody').textContent='本次模型未提供公开推理摘要。可查看下方配将理由。'}
   renderPlan($('teamResult'),data,data.draftId);
   if($('planWindow').open){
    const version=listVersion;plans('list').then(data=>{if(version===listVersion)list(data)}).catch(()=>{});
   }
   msg.textContent='已自动记录到「我的配将 · 历史」，可逐队保存到配队列表。';go.textContent='重新生成';
  }catch(err){msg.textContent=err.message}
  finally{clearInterval(timer);waiting=false;go.disabled=false;$('previewPrompt').disabled=false;for(const id of [...filters,'teamPref'])$(id).disabled=false}
 };
 setupConsult();
 function setupConsult(){
  const GENERAL=-1;
  const icons={
   plus:'M5 12h14 M12 5v14',
   chat:'M20 14a8 8 0 0 1-8 6H9l-5 2 1-5a9 9 0 0 1 7-15 M16 2l1.5 4.5L22 8l-4.5 1.5L16 14l-1.5-4.5L10 8l4.5-1.5z',
   min:'M4 17h16',expand:'M4 4h16v16H4z',restore:'M4 8h12v12H4z M8 8V4h12v12h-4',close:'M5 5l14 14M19 5L5 19',
   send:'M3 3l18 9-18 9 3-9z M6 12h15',share:'M12 15V3 M7 8l5-5 5 5 M5 11H3v10h18V11h-2',
   history:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l4 2',
   speed:'M3 18a10 10 0 1 1 18 0 M12 14l5-6 M12 14h.01',
   tokens:'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6 M3 12a9 3 0 0 0 18 0',
   auto:'M10 3l2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4z M19 2v6 M16 5h6',
   battle:'M3 3l4 1 12 12-3 3L4 7z M14 20l6-6 M18 18l3 3 M14 8l4-4 3-1-1 4-4 4 M4 14l6 6 M3 21l7-7',
   mine:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0z M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2z',
   game:'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
   clear:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
   image:'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15 8h2v2h-2z',back:'M20 12H4 M11 5l-7 7 7 7',
   edit:'M3 21l5-1 13-13-4-4L4 16z M14 6l4 4',check:'M4 12l5 5L20 6',
   copy:'M8 8h13v13H8z M4 16H3V3h13v1',download:'M12 3v12 M7 10l5 5 5-5 M3 16v5h18v-5'
  };
  const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
  const action=(id,name,label,attrs='')=>`<button type="${id==='consultSend'?'submit':'button'}" id="${id}" class="consultAction" aria-label="${label}" title="${label}" ${attrs}>${icon(name)}</button>`;
  const scopes={mine:'我的数据',game:'全游戏图鉴',battle:'实战演练'};
  const categories={heroes:'武将',teams:'队伍',treasures:'宝物',mounts:'坐骑',weapons:'战具',simulation:'模拟战报'};
  const toolNames=Object.keys(scopes);
  const toolGroup=key=>key==='battle'?'MCP':'Skills';
  const imagePrompt='请分析我发送的图片。';
  const uploadControls=prefix=>`<input id="${prefix}Files" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>${action(prefix+'Upload','image','添加图片（Ctrl+V 粘贴）')}`;
  const presets=[
   ['综合分析','这队的核心思路是什么？请结合站位、配速、宝物和战法分析每位武将的职责和联动，再给出优化空间、克制谁和被谁克制的具体建议。'],
   ['阵石最优摆法','这队的阵石最优摆法是什么？请结合每位武将的职责、技能和实际属性需求，给出当前阵型下的具体摆法、受益武将和取舍，别只看属性点总和。']
  ];
  document.body.insertAdjacentHTML('beforeend',`${action('consultLauncher','chat','AI 咨询（通用）','aria-controls="consultPanel" aria-haspopup="dialog"')}
  <section id="consultPanel" role="dialog" aria-labelledby="consultTitle" hidden>
   <div class="consultHead"><span class="consultMark" aria-hidden="true">策</span><div><h3 id="consultTitle"></h3><div id="consultMembers"></div></div>
    ${action('consultMin','min','收起咨询')}${action('consultNew','plus','新建会话')}${action('consultExpand','expand','全屏查看','aria-controls="consultPanel"')}${action('consultClose','close','关闭咨询')}</div>
   <label class="consultSwitcher">切换会话<select id="consultSwitch" aria-label="切换会话"></select></label>
   <div id="consultLog" role="log" aria-label="咨询对话" tabindex="0"></div>
   <form id="consultForm">
    <div id="consultRunning" hidden><span role="status"></span><button type="button" id="consultRecover">恢复会话</button><button type="button" id="consultStop">中止</button></div>
    <div id="consultPresets">${presets.map(([label,text],i)=>`<button type="button" data-preset="${i}" title="${text}">${label}</button>`).join('')}</div>
    <div id="consultImages" class="consultImages"></div>
    <div class="consultEntry">${uploadControls('consult')}
     <textarea id="consultInput" rows="2" maxlength="500" aria-label="咨询问题" aria-describedby="consultPrivacy" aria-controls="consultMenu" placeholder="问问这支队伍…" title="/ 选择 Skills 或 MCP，↑ ↓ 回溯近 7 天的最近 20 条提问，Enter 发送，Shift + Enter 换行"></textarea>${action('consultSend','send','发送')}</div>
    <div id="consultUsage" aria-label="当前对话用量">
     <span id="consultRate">${icon('speed')}<span></span></span>
     <span id="consultTokens">${icon('tokens')}<span></span></span>
     <span id="consultContext"><i aria-hidden="true"></i><span></span></span>
    </div>
    <div id="consultSkills">
     <button type="button" id="consultSkillsToggle" aria-controls="consultMenu" aria-expanded="false">Skills / MCP</button>
     <div id="consultMenu" role="group" aria-label="本次使用的工具" hidden>
      <button type="button" data-scope="auto">${icon('auto')}自动按需<small>查询资料或模拟对战</small></button>
      <div class="consultDivider">Skills</div>
      <button type="button" data-scope="mine">${icon('mine')}${scopes.mine}<small>本账号的配队和库存</small></button>
      <button type="button" data-scope="game">${icon('game')}${scopes.game}<small>含未拥有资源和公开阵容</small></button>
      <div class="consultDivider">MCP</div>
      <button type="button" data-scope="battle">${icon('battle')}${scopes.battle}<small>指定对手或本队换装对照</small></button>
     </div>
    </div>
    <small id="consultPrivacy">可拖入图片或按 Ctrl+V 粘贴。图片和查询结果会随问题发给已配置的 AI 服务。</small>
    <div class="consultFoot"><small id="consultState" role="status"></small>${action('consultHistory','history','咨询历史','aria-haspopup="dialog"')}${action('consultShare','share','分享对话','aria-haspopup="dialog"')}${action('consultClear','clear','清空当前对话')}</div>
   </form>
  </section><button type="button" id="consultResume" hidden></button>`);
  const panel=$('consultPanel'),log=$('consultLog'),input=$('consultInput'),resume=$('consultResume');
  const launcher=$('consultLauncher');
  launcher.onclick=()=>active?jumpToJob():open(GENERAL);
  const skillsCurrent=window.consultSkillsVersion>=4;
  if(!skillsCurrent)$('consultPrivacy').prepend('咨询服务版本较旧，请重启点将台本地服务并刷新页面，以启用最新的自动查询。');
  const expand=$('consultExpand');
  function fullscreen(on){
   const range=log.scrollHeight-log.clientHeight;
   const progress=range>0?log.scrollTop/range:1;
   panel.classList.toggle('consultFull',on);
   expand.innerHTML=icon(on?'restore':'expand');
   expand.title=on?'还原小窗（Esc）':'全屏查看';expand.setAttribute('aria-label',expand.title);
   log.scrollTop=progress*(log.scrollHeight-log.clientHeight);
  }
  expand.onclick=()=>fullscreen(!panel.classList.contains('consultFull'));
  let renderer;
  function loadMarkdown(){
   return renderer??=import('./vendor/markdown-it/markdown-it.esm.min.mjs').then(({default:MarkdownIt})=>{
    const md=new MarkdownIt({html:false,breaks:true,linkify:false}).disable(['image','link','autolink']);
    // CommonMark treats ** after punctuation in “**缺点：**正文” as opening only.
    // Allow closing here too, leaving code, escapes and pairing to markdown-it.
    md.inline.ruler2.before('balance_pairs','consult_cjk_strong',({tokens,delimiters})=>{
     for(let i=0;i+1<delimiters.length;i++){
      const d=delimiters[i];
      if(d.marker!==42||d.length!==2||d.close)continue;
      const before=tokens[d.token-1],after=tokens[d.token+2];
      if(before?.type==='text'&&/[：:，。！？；、）】”]$/.test(before.content)&&/^\p{Script=Han}/u.test(after?.content||'')){
       d.close=delimiters[i+1].close=true;
      }
     }
    });
    md.renderer.rules.table_open=()=>'<div class="consultTable" tabindex="0"><table>';
    md.renderer.rules.table_close=()=>'</table></div>';
    return md;
   }).catch(()=>null);
  }
  // Some models return plain Chinese section labels even when asked for Markdown.
  // Keep the original response for history, and leave examples inside code blocks alone.
  function consultMarkdown(text){
   const wrapped=text.trim().match(/^```(?:markdown|md)[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
   let fence='';
   return (wrapped?wrapped[1]:text).split(/\r?\n/).map(line=>{
    const marker=line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if(fence){if(marker?.startsWith(fence)&&line.trim()===marker)fence='';return line}
    if(marker){fence=marker;return line}
    if(/^(?: {4}|\t)/.test(line))return line;
    const s=line.trim();
    const label=s.match(/^(?:[一二三四五六七八九十]+[、.．]\s*)?(?:【([^】]{1,20})】|\*\*([^*]{1,20})\*\*|([^：:]{1,20}))\s*(?:[：:]\s*(.*)|$)/);
    if(label){
     const title=(label[1]||label[2]||label[3]).replace(/[：:]$/,'').trim();
     const body=label[4]||'';
     if(/^(?:结论|核心结论|一句话结论|先说结论|总结)$/.test(title)&&body)return `> **${title}** ${body}\n`;
     if(/^(?:核心思路|核心打法|阵容分析|队伍定位|武将分析|配速建议|站位建议|阵石最优摆法|阵石建议|优化空间|优化建议|克制谁|被谁克制|优势对局|劣势对局|注意事项|总结|结论)$/.test(title))return `## ${title}\n${body}`;
    }
    return line.replace(/^(#{1,6})(?=[\u3400-\u9fff【])/,'$1 ').replace(/^([•●])\s*/,'- ');
   }).join('\n');
  }
  // Basic offline layout if the local Markdown module cannot be loaded.
  function simpleReply(reply,source){
   const fragment=document.createDocumentFragment();
   for(const line of source.split('\n')){
    if(!line.trim())continue;
    const heading=line.match(/^(#{1,6})\s+/),quote=line.startsWith('> ');
    const block=document.createElement(heading?'h'+heading[1].length:quote?'blockquote':'p');
    const text=line.slice(heading?.[0].length||(quote?2:0)).replace(/^- /,'• ');
    for(const [i,part] of text.split(/\*\*([^*]+)\*\*/g).entries()){
     if(i%2){const bold=document.createElement('strong');bold.textContent=part;block.append(bold)}
     else block.append(part);
    }
    fragment.append(block);
   }
   reply.replaceChildren(fragment);
  }
  // Only use local catalog assets. Never use URLs or HTML supplied in a reply.
  const portraits=new Map();
  function register(name,key,kind){
   const src=key&&media[key];
   if(name?.length>1&&typeof src==='string'&&src.startsWith('/media/'))portraits.set(name,{src,kind});
  }
  for(const t of byItem.values())register(t.name,t.icon,'treasure');
  for(const h of byHero.values()){
   register(h.mainSkill?.name,h.skill,'treasure');register(h.name,h.face,'hero');
  }
  const alternatives=[...portraits.keys()].sort((a,b)=>b.length-a.length).map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const names=alternatives.length?new RegExp(alternatives.join('|'),'g'):null;
  function decorateNames(reply){
   if(!names)return;
   const walker=document.createTreeWalker(reply,NodeFilter.SHOW_TEXT),nodes=[];
   for(let node;node=walker.nextNode();)if(!node.parentElement.closest('pre,code'))nodes.push(node);
   for(const node of nodes){
    const text=node.data,parts=document.createDocumentFragment();let start=0;
    for(const match of text.matchAll(names)){
     const name=match[0];
     const {src,kind}=portraits.get(name),badge=document.createElement('span'),image=new Image();
     badge.className='consultName';image.className='consultIcon '+kind;image.alt='';image.onerror=()=>image.remove();image.src=src;
     badge.append(image,name);parts.append(text.slice(start,match.index),badge);start=match.index+name.length;
    }
    if(start){parts.append(text.slice(start));node.replaceWith(parts)}
   }
  }
  function renderReply(reply,text,md){
   const source=consultMarkdown(text);
   if(md)reply.innerHTML=md.render(source);
   else simpleReply(reply,source);
   for(const heading of reply.querySelectorAll('h1,h2,h3')){
    const title=heading.textContent.trim();
    if(/被谁克制|劣势对局|风险|注意事项/.test(title))heading.classList.add('consultRisk');
    else if(/克制谁|优势对局/.test(title))heading.classList.add('consultEdge');
   }
   decorateNames(reply);
  }
  function showSources(reply,skills){
   const note=document.createElement('div');note.className='consultSources';
   if(Array.isArray(skills)&&skills.length){
    let group='';
    for(const key of toolNames){
     const types=new Set(skills.filter(s=>s?.scope===key&&Object.hasOwn(categories,s.category)).map(s=>categories[s.category]));
     if(!types.size)continue;
     if(group!==toolGroup(key)){group=toolGroup(key);note.append('已使用 '+group)}
     const badge=document.createElement('span');
     if(key==='battle')badge.className='consultMcp';
     badge.textContent=`${scopes[key]} · ${[...types].join('、')}`;note.append(badge);
    }
   }
   if(!note.childElementCount)note.textContent=Array.isArray(skills)&&!skills.length?'本次未使用工具':'本条回答未记录工具使用情况';
   reply.prepend(note);
  }
  const sessions=new Map(),lastChat=new Map();let current=null;
  const newThread=()=>globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let editing=null;
  function imageDraft(images=[]){return {images:[...images],loading:false,error:''}}
  async function prepareImage(file){
   if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选择 PNG、JPEG 或 WebP 图片。');
   if(file.size>20*1024*1024)throw Error('单张原图请控制在 20 MB 以内。');
   const img=new Image(),url=URL.createObjectURL(file);
   try{
    img.src=url;await img.decode();
    const canvas=document.createElement('canvas');
    let scale=Math.min(1,2560/Math.max(img.naturalWidth,img.naturalHeight));
    for(let pass=0;pass<4;pass++,scale*=.75){
     canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
     canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
     const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(img,0,0,canvas.width,canvas.height);
     const data=canvas.toDataURL('image/jpeg',.92);
     if(data.startsWith('data:image/jpeg;')&&data.length<2796200)return data;
    }
    throw Error('图片过大，请裁剪后重试。');
   }finally{URL.revokeObjectURL(url)}
  }
  function showImages(container,images,remove){
   container.replaceChildren();
   images.forEach((src,i)=>{
    const slot=document.createElement('span'),img=new Image();
    img.alt=`图片 ${i+1}`;img.src=src;slot.append(img);
    if(remove){
     const del=document.createElement('button');del.type='button';messageIcon(del,'close',`移除图片 ${i+1}`);
     del.onclick=()=>remove(i);slot.append(del);
    }
    container.append(slot);
   });
  }
  function bindImages(prefix,field,getDraft,onChange){
   const picker=$(prefix+'Files'),button=$(prefix+'Upload'),tray=$(prefix+'Images');
   const update=()=>{
    const draft=getDraft();if(!draft)return;
    button.disabled=draft.loading||draft.images.length>=4;
    showImages(tray,draft.images,i=>{draft.images.splice(i,1);draft.error='';update();field.focus()});
    if(draft.loading||draft.error){
     const hint=document.createElement('small');hint.setAttribute('role','status');hint.textContent=draft.loading?'正在处理图片…':draft.error;tray.append(hint);
    }
    onChange();
   };
   async function add(files){
    const draft=getDraft();if(!draft||draft.loading||!files.length)return;
    if(files.length+draft.images.length>4){draft.error='每次最多添加 4 张图片。';update();return}
    draft.loading=true;draft.error='';update();
    try{for(const file of files)draft.images.push(await prepareImage(file))}
    catch(err){draft.error=err.name==='EncodingError'?'无法读取图片，请重新选择。':err.message}
    finally{draft.loading=false;if(getDraft()===draft&&field.isConnected)update()}
   }
   button.onclick=()=>picker.click();
   picker.onchange=()=>{const files=[...picker.files];picker.value='';add(files);field.focus()};
   field.onpaste=e=>{
    const files=[...(e.clipboardData?.files||[])].filter(file=>file.type.startsWith('image/'));
    if(files.length){e.preventDefault();e.stopPropagation();add(files)}
   };
   // File contents are only available on drop. Leave ordinary text drags to the textarea.
   field.ondragenter=field.ondragover=e=>{
    if(!e.dataTransfer?.types.includes('Files'))return;
    e.preventDefault();e.stopPropagation();
    const loading=getDraft()?.loading;
    e.dataTransfer.dropEffect=loading?'none':'copy';
    field.classList.toggle('consultDrop',!loading);
   };
   field.ondragleave=()=>field.classList.remove('consultDrop');
   field.ondrop=e=>{
    field.classList.remove('consultDrop');
    if(!e.dataTransfer?.files.length)return;
    e.preventDefault();e.stopPropagation();
    const files=[...e.dataTransfer.files],images=files.filter(file=>file.type.startsWith('image/'));
    add(images.length?images:files);field.focus({preventScroll:true});
   };
   return update;
  }
  const refreshImages=bindImages('consult',input,()=>current?.attachments,controls);
  function messageIcon(button,name,label){
   button.classList.add('consultAction');
   button.title=label;button.setAttribute('aria-label',label);button.innerHTML=icon(name);
  }
  function copyButton(label,text){
   const b=document.createElement('button');b.type='button';
   let timer;
   function show(name='copy',title='复制'+label){
    if(label==='问题')messageIcon(b,name,title);
    else b.textContent=title;
   }
   show();
   b.onclick=async()=>{
    try{await navigator.clipboard.writeText(text);show('check','已复制')}
    catch{show('close','复制失败，请手动复制')}
    clearTimeout(timer);timer=setTimeout(show,2000);
   };
   return b;
  }
  function messageActions(node,label,text){
   const actions=document.createElement('span');actions.className='consultMessageActions';
   actions.append(copyButton(label,text));node.append(actions);return actions;
  }
  function endEdit(){
   if(!editing)return;
   const {turn,original}=editing;editing=null;
   turn.user.replaceChildren(...original);
   turn.user.classList.remove('consultEditing');
  }
  function editQuestion(chat,turn){
   if(editing||chat!==current||chat.busy||turn!==chat.turns.at(-1))return;
   const form=document.createElement('form');form.id='consultEditForm';
   form.innerHTML=`<textarea id="consultEditText" maxlength="500" rows="3" aria-label="修改问题"></textarea>
    <div id="consultEditImages" class="consultImages"></div>
    <div>${uploadControls('consultEdit')}<button type="button" id="consultEditCancel">取消</button><button class="primary" id="consultRedo">重新回答</button></div>`;
   const attachments=imageDraft(turn.images);
   if(turn.imageCount&&!turn.images.length)attachments.error='历史仅保留文字，如需原图请重新添加。';
   editing={turn,original:[...turn.user.childNodes]};
   turn.user.classList.add('consultEditing');turn.user.replaceChildren(form);
   const text=$('consultEditText'),redo=$('consultRedo');
   text.value=turn.question;
   text.oninput=()=>{redo.disabled=attachments.loading||(!text.value.trim()&&!attachments.images.length)};
   bindImages('consultEdit',text,()=>attachments,text.oninput)();
   $('consultEditCancel').onclick=()=>{endEdit();controls();turn.edit.focus({preventScroll:true})};
   text.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!e.repeat&&!redo.disabled)form.requestSubmit()}
   };
   form.onsubmit=e=>{
    e.preventDefault();const question=text.value.trim();
    if(attachments.loading||(!question&&!attachments.images.length)||current!==chat||chat.busy||turn!==chat.turns.at(-1))return;
    endEdit();send(question,false,turn,attachments.images);
   };
   controls();text.focus({preventScroll:true});text.setSelectionRange(text.value.length,text.value.length);
   form.scrollIntoView({block:'nearest'});
  }
  function battleCard(reply,report){
   if(!report?.ok)return;
   const card=document.createElement('section');card.className='consultBattle';
   function add(parent,tag,text){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
   function saveSide(parent,snapshot,label){
    if(!snapshot?.enemy)return;
    const tools=add(parent,'div','');tools.className='consultMessageActions';
    const status=add(tools,'small','');status.setAttribute('role','status');
    const save=add(tools,'button','存入临时库');save.type='button';save.setAttribute('aria-label',`将${label}存入临时配队库`);
    save.onclick=async()=>{
     save.disabled=true;status.textContent='正在保存…';
     try{
      const library=await temporaryLibrary();
      const roster=snapshot.enemy.members.filter(Boolean).map(id=>byHero.get(id)?.name).filter(Boolean).join('、');
      const [name]=await library.add([{...snapshot,name:`演练 · ${label} · ${roster}`}]);
      status.textContent=`已存入「${name}」`;
     }catch(err){status.textContent=err.message}finally{save.disabled=false}
    };
   }
   if(report.mode==='batch'&&Array.isArray(report.groups)){
    const head=add(card,'div','实战演练 · 批量模拟');
    add(head,'b',`${report.groups.length} 组 · 每组 ${report.count} 场`);
    for(const group of report.groups){
     const row=add(card,'div','');
     add(row,'b',`${group.name}　胜率 ${group.winRate}%`);
     add(row,'span',`${group.wins} 胜 · ${group.draws} 平 · ${group.losses} 负`);
     for(const [side,label] of [[group.left,'我方'],[group.right,'对方']]){
      add(row,'small',`${label}　${side.heroes.join('、')} · ${side.level} 级 · ${side.troop} · ${side.formation}${side.autoTroop||side.autoFormation?'（含自动选择）':''}`);
     }
     add(row,'span',`平均兵损　我方 ${group.avgLoss} / 对方 ${group.avgOpponentLoss}`);
    }
    add(card,'small',`本地试算 · 胜率 = 我方胜场 ÷ 全部场次（含平局） · 各组共用起始种子 ${report.seed}`);
    decorateNames(card);reply.append(card);return;
   }
   if(report.mode==='treasureComparison'&&Array.isArray(report.groups)){
    const head=add(card,'div',`本队换装对照 · 每组 ${report.count} 场`);
    add(head,'b',`${report.hero} · 换下${report.original}（${report.originalStars} 星 ${report.originalLevel} 级）`);
    add(head,'span',`对手固定为原队 · ${report.formation} · ${report.troop}`);
    saveSide(card,report.snapshot,'原队');
    for(const group of report.groups.filter(Boolean)){
     const row=add(card,'div','');
     add(row,'b',`${group.name}　胜率 ${group.winRate}%`);
     add(row,'small',`${group.owned?(group.custom?'指定配置':'库存'):'图鉴试用'} · ${group.grade}色 ${group.stars} 星 ${group.level} 级`);
     add(row,'span',`${group.wins} 胜 · ${group.draws} 平 · ${group.losses} 负`);
     add(row,'small',`平均兵损　我方 ${group.avgLoss} / 原队 ${group.avgOpponentLoss}`);
     saveSide(row,group.snapshot,`${group.name} ${group.stars}星${group.level}级`);
    }
    add(card,'small',`本地试算 · 胜率按总场数计算，含平局 · 各组共用起始种子 ${report.seed}`);
    decorateNames(card);reply.append(card);return;
   }
   if(!Array.isArray(report.left?.heroes)||!Array.isArray(report.right?.heroes))return;
   const head=add(card,'div','实战演练 · 单场模拟');
   add(head,'b',`${report.outcome}　${report.rounds} 回合`);
   for(const [side,label] of [[report.left,'我方'],[report.right,'对方']]){
    const row=add(card,'div','');
    add(row,'b',`${label} · ${side.troop} · ${side.formation} · ${side.level} 级`);
    add(row,'small',`剩余 ${side.remaining} / ${side.start}　战损 ${side.loss}`);
    const bar=add(row,'div','');bar.className='consultStrength';
    add(bar,'i','').style.width=Math.max(0,Math.min(100,100*side.remaining/(side.start||1)))+'%';
    const grid=add(row,'div','');grid.className='consultBattleStats';
    for(const name of ['武将','剩余','伤害','治疗'])add(grid,'small',name);
    for(const h of side.heroes.filter(Boolean))for(const val of [h.name,h.remaining,h.damage,h.heal])add(grid,'span',val);
    saveSide(row,side.snapshot,label);
   }
   add(card,'small',`${report.selection} · 种子 ${report.seed}`);
   reply.append(card);
  }
  const validCount=n=>Number.isSafeInteger(n)&&n>=0;
  const compactTokens=n=>n>=1e6?+(n/1e6).toFixed(1)+'M':n>=1000?+(n/1000).toFixed(1)+'k':String(n);
  function replyUsage(actions,usage){
   if(!validCount(usage?.elapsedMs))return;
   const meta=document.createElement('small'),ms=usage.elapsedMs;
   meta.className='consultReplyUsage';
   const time=ms<100?'不足 0.1 秒':ms<60000?`${+(ms/1000).toFixed(1)} 秒`:`${Math.floor(ms/60000)} 分 ${Math.floor(ms/1000)%60} 秒`;
   const amount=validCount(usage.total)?usage.total.toLocaleString('en-US')+' tok':'用量未返回';
   meta.textContent=`本次 ${amount} · ${time}`;
   if(validCount(usage.input)&&validCount(usage.output))meta.title=`输入 ${usage.input} tok · 输出 ${usage.output} tok`;
   actions.prepend(meta);
  }
  function showUsage(turns){
   const answered=turns.filter(t=>t.answer),last=answered.at(-1)?.usage;
   const reported=answered.map(t=>t.usage).filter(u=>validCount(u?.total));
   const sum=key=>reported.reduce((n,u)=>n+u[key],0);
   const rate=$('consultRate'),tokens=$('consultTokens'),context=$('consultContext');
   const speed=validCount(last?.output)&&validCount(last.elapsedMs)&&last.elapsedMs>0?Math.round(last.output*1000/last.elapsedMs):null;
   const steps=validCount(last?.calls)?` ${last.calls} 步`:'';
   rate.lastElementChild.textContent=`${answered.length} 轮${steps}`+(speed===null?'':` · ${speed} tok/s`);
   rate.title='当前对话轮数 · 最近一轮的模型调用次数和平均输出速度（含等待和工具耗时）';
   const total=sum('total'),partial=reported.length<answered.length;
   let amount=(partial&&!reported.length?'—':(partial?'≥':'')+compactTokens(total))+' tok';
   if(!partial&&reported.every(u=>validCount(u.input)&&validCount(u.cached)&&u.cached<=u.input)&&sum('input')){
    amount+=` · 缓存命中 ${Math.round(sum('cached')*100/sum('input'))}%`;
   }
   tokens.lastElementChild.textContent=amount;
   tokens.title=`当前对话累计 ${total} tok`+(partial?'（仅统计已返回用量的回答）':'');
   const used=last?.context,limit=last?.window,known=validCount(used);
   const percent=known&&validCount(limit)&&limit>=used&&limit>0?used*100/limit:null;
   context.style.setProperty('--used',`${percent??0}%`);
   context.lastElementChild.textContent=`上下文 ${known?compactTokens(used):'—'} tok`+
    (percent===null?'':` · ${percent>0&&percent<1?'<1':Math.round(percent)}%`);
   context.title=known?`最近一次模型调用的输入和输出共 ${used} tok`+(percent===null?'（窗口上限未知）':`，窗口上限 ${limit} tok`):'等待模型返回上下文用量';
  }
  function finishReply(turn,md,sources){
   renderReply(turn.reply,turn.answer,md);showSources(turn.reply,sources);
   battleCard(turn.reply,turn.battle);
   replyUsage(messageActions(turn.reply,'回答',turn.answer),turn.usage);
  }
  const storageKey='dianjiang.consult.1.'+playerName;
  const resumable=window.consultSkillsVersion>=6,pendingKey='dianjiang.consult.pending.1.'+playerName;
  let active=null;
  const draftKey='dianjiang.consult.drafts.1.'+playerName,picker=$('consultSwitch');
  const identity=r=>JSON.stringify([r.index,r.key,r.thread??'',r.reportId]);
  let drafts=new Map(),draftWarning='',choices=[];
  function readDrafts(){
   try{
    const saved=JSON.parse(localStorage.getItem(draftKey)??'[]');
    if(!Array.isArray(saved))throw Error();
    drafts=new Map(saved.filter(r=>r&&Number.isInteger(r.index)&&typeof r.key==='string'&&typeof r.thread==='string'&&
     typeof r.members==='string'&&typeof r.draft==='string'&&Number.isFinite(r.at)&&
     (r.reportId===undefined||r.index===GENERAL&&typeof r.reportId==='string'&&r.reportId)).map(r=>[identity(r),r]));
   }catch{draftWarning='无法读取会话草稿'}
  }
  readDrafts();
  function saveDrafts(){
   try{
    if(drafts.size)localStorage.setItem(draftKey,JSON.stringify([...drafts.values()]));
    else localStorage.removeItem(draftKey);
    draftWarning='';
   }catch{draftWarning='草稿未保存，请检查浏览器存储空间'}
  }
  // 校验反馈只存服务端任务引用，不写进问答、分享或草稿正文。
  function cacheDraft(chat,created=false){
   const {index,key,thread,reportId,members,draft,retryFrom}=chat,id=identity(chat);
   if(draft||retryFrom||created||(!chat.turns.length&&thread)){
    drafts.set(id,{index,key,thread,reportId,members,draft,retryFrom,at:Date.now()});
   }else if(!drafts.delete(id))return;
   saveDrafts();
  }
  function showSessions(){
   if(!current)return;
   const entries=new Map(),teams=new Map();
   function add(r){
    const id=identity(r),prev=entries.get(id);
    const row=prev??{id,first:r.question,at:0};
    row.chat=r;row.at=Math.max(row.at,r.at||0);entries.set(id,row);
   }
   for(const r of records.concat(unsaved))add(r);
   for(const r of drafts.values())add(r);
   for(const chat of sessions.values())if(chat===current||chat.busy||chat.attachments.images.length||chat.draft)add(chat);
   choices=[...entries.values()].sort((a,b)=>b.at-a.at);
   const options=choices.map(({chat:r,id,first,at},i)=>{
    const source=r.reportId?'战报复盘':r.index===GENERAL?'通用咨询':`第 ${r.index+1} 队`;
    const preview=(r.draft||first||'新会话').replace(/\s+/g,' ').slice(0,28);
    const time=at?new Date(at).toLocaleString('zh-CN',{hour12:false}):'';
    const label=[source,r.busy?'回答中':r.draft?'草稿':'',r.reportId?r.members:'',preview,time].filter(Boolean).join(' · ');
    const option=new Option(label,String(i));
    if(r.index!==GENERAL){
     if(!teams.has(r.index))teams.set(r.index,poolState.teams[r.index]?.members.some(Boolean)?snapshot(r.index):null);
     option.disabled=teams.get(r.index)!==r.key;
     if(option.disabled)option.textContent+='（阵容已变，可在历史查看）';
    }
    option.selected=id===identity(current);return option;
   });
   picker.replaceChildren(...options);
   picker.selectedIndex=choices.findIndex(row=>row.id===identity(current));
   picker.title=picker.selectedOptions[0]?.textContent||'';
  }
  picker.onchange=()=>{
   const choice=choices[picker.selectedIndex]?.chat;
   if(!choice||picker.selectedOptions[0].disabled)return showSessions();
   open(choice.index,false,choice);
  };
  let records=[],unsaved=[],storageWarning='';
  let recalledId=null;
  function recentQuestions(){
   const now=Date.now(),cutoff=now-7*24*60*60*1000;
   return records.concat(unsaved).filter(r=>(r.index===GENERAL)===(current?.index===GENERAL)&&r.reportId===current?.reportId&&r.at>cutoff&&r.at<=now&&r.question.trim())
    .sort((a,b)=>a.at-b.at).slice(-20);
  }
  // Keep the draft untouched while browsing. Editing a recalled question makes it the new draft.
  function recallQuestion(e){
   if(e.shiftKey||e.ctrlKey||e.metaKey||e.altKey||input.selectionStart!==input.selectionEnd)return;
   const older=e.key==='ArrowUp';
   if(!recalledId&&(!older||input.value.slice(0,input.selectionStart).includes('\n')))return;
   const recent=recentQuestions(),pos=recalledId?recent.findIndex(r=>r.id===recalledId):recent.length;
   if(!recent.length&&!recalledId)return;
   e.preventDefault();
   const next=pos<0?null:recent[older?Math.max(0,pos-1):pos+1];
   recalledId=next?.id??null;
   input.value=next?.question??current.draft;
   input.setSelectionRange(input.value.length,input.value.length);controls();
  }
  function readHistory(){
   try{
    const rows=JSON.parse(localStorage.getItem(storageKey)??'[]');
    if(!Array.isArray(rows))throw Error();
    records=rows.filter(r=>r&&typeof r.id==='string'&&Number.isInteger(r.index)&&typeof r.key==='string'&&
     typeof r.members==='string'&&Number.isFinite(r.at)&&typeof r.question==='string'&&typeof r.answer==='string'&&r.answer);
    storageWarning=unsaved.length?'部分问答未保存，请检查本地空间':'';
    return true;
   }catch{storageWarning='无法读取本地历史，新问答仅本页保留';return false}
  }
  function saveHistory(rows,pending=[]){
   try{
    if(rows.length)localStorage.setItem(storageKey,JSON.stringify(rows));
    else localStorage.removeItem(storageKey);
    records=rows;unsaved=pending;
    storageWarning=pending.length?'部分问答未保存，请检查本地空间':'';return true;
   }catch{return false}
  }
  function remember(chat,turn,sources,previous){
   const at=turn.askedAt,id=turn.requestId||at+'-'+Math.random().toString(36).slice(2);
   turn.id=id;
   if(turn.requestId&&readHistory()&&records.some(r=>r.id===id)){syncChats();return}
   // Store raw text and source labels, never rendered HTML or extra query results.
   const skills=Array.isArray(sources)?sources.filter(s=>s&&toolNames.includes(s.scope)&&Object.hasOwn(categories,s.category))
    .map(({scope,category})=>({scope,category})):undefined;
   const row={id,at,index:chat.index,key:chat.key,thread:chat.thread,reportId:chat.reportId,members:chat.members,question:turn.question,answer:turn.answer,skills,battle:turn.battle,imageCount:turn.imageCount,usage:turn.usage};
   if(previous){
    const readable=readHistory(),rows=records.concat(unsaved);
    if(previous.id&&!rows.some(r=>r.id===previous.id))throw Error('原记录已删除，本次修改未保存。');
    if(records.some(r=>r.id===previous.id)){
     if(!readable||!saveHistory([...rows.filter(r=>r.id!==previous.id),row]))throw Error('无法保存修改，请检查本地空间后重试。');
    }else{
     unsaved=unsaved.filter(r=>r.id!==previous.id);unsaved.push(row);
     if(readable)saveHistory(records.concat(unsaved));
    }
    previous.user.remove();previous.reply.remove();chat.turns.splice(chat.turns.indexOf(previous),1);
   }else{
    unsaved.push(row);
    if(readHistory())saveHistory(records.concat(unsaved));
   }
   syncChats();
  }
  function appendTurn(chat,question,images=[],imageCount=images.length){
   const user=document.createElement('div'),reply=document.createElement('div'),turn={question,user,reply,images,imageCount};
   user.className='consultUser';user.textContent=question;reply.className='consultAI';
   if(imageCount){
    const tray=document.createElement('div');tray.className='consultImages';user.append(tray);
    if(images.length)showImages(tray,images);else tray.textContent=`附图 ${imageCount} 张（历史仅保留文字）`;
   }
   const edit=document.createElement('button');edit.type='button';edit.className='consultEdit';
   messageIcon(edit,'edit','修改问题');
   edit.onclick=()=>editQuestion(chat,turn);turn.edit=edit;
   messageActions(user,'问题',question).append(edit);
   chat.turns.push(turn);chat.body.append(user,reply);return turn;
  }
  function restore(chat,rows){
   const known=new Set(chat.turns.map(t=>t.id)),added=[];
   for(const row of rows){
    if(row.index!==chat.index||row.key!==chat.key||(row.thread??'')!==chat.thread||row.reportId!==chat.reportId||known.has(row.id))continue;
    const turn=appendTurn(chat,row.question,[],row.imageCount);
    turn.id=row.id;turn.answer=row.answer;turn.battle=row.battle;turn.usage=row.usage;turn.reply.textContent=row.answer;
    added.push([turn,row.skills]);
   }
   if(added.length)loadMarkdown().then(md=>{
    const follow=current===chat&&log.scrollHeight-log.clientHeight-log.scrollTop<48;
    for(const [turn,sources] of added)finishReply(turn,md,sources);
    if(follow)log.scrollTop=log.scrollHeight;
   });
  }
  function syncChats(){
   const rows=records.concat(unsaved),ids=new Set(rows.map(r=>r.id));
   if(recalledId&&!recentQuestions().some(r=>r.id===recalledId)){
    recalledId=null;input.value=current.draft;
   }
   for(const chat of sessions.values()){
    for(let i=chat.turns.length-1;i>=0;i--){
     const t=chat.turns[i];if(!t.id||ids.has(t.id))continue;
     t.user.remove();t.reply.remove();chat.turns.splice(i,1);
    }
    if(!chat.busy)restore(chat,rows);
   }
   if(current){showUsage(current.turns);showSessions();controls()}
   if(historyBox.open)renderHistory();
  }
  function removeHistory(ids){
   const readable=readHistory(),remaining=records.filter(r=>!ids.has(r.id));
   const pending=unsaved.filter(r=>!ids.has(r.id));
   // A quota failure on a new answer must not prevent deletion of saved rounds.
   if(remaining.length!==records.length&&(!readable||!saveHistory(remaining,pending))){
    alert('本地记录删除失败，请检查浏览器存储权限和可用空间。');return false;
   }
   unsaved=pending;
   if(readable&&pending.length)saveHistory(remaining.concat(pending));
   if(readable&&!unsaved.length)storageWarning='';
   syncChats();return true;
  }
  window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){readHistory();syncChats()}});
  window.addEventListener('storage',e=>{if(e.key===draftKey||e.key===null){readDrafts();showSessions()}});
  $('mineActions').insertAdjacentHTML('beforeend','<button type="button" id="myConsultHistory" aria-haspopup="dialog">咨询历史</button>');
  document.body.insertAdjacentHTML('beforeend',`<dialog id="consultHistoryBox" aria-labelledby="consultHistoryTitle">
   <div class="top"><h3 id="consultHistoryTitle">AI 咨询历史</h3>${action('consultHistoryClose','close','关闭历史')}</div>
   <div id="consultRecords"></div>
   <div class="consultHistoryFoot"><small id="consultHistoryStatus" role="status"></small>
    <div><label><input type="checkbox" id="consultSelectAll">全选</label>
     <button type="button" id="consultDelete">删除所选</button><button type="button" id="consultClearAll">一键清空</button></div>
   </div></dialog>`);
  const historyBox=$('consultHistoryBox'),list=$('consultRecords'),all=$('consultSelectAll');
  function selection(){return new Set([...list.querySelectorAll('input:checked')].map(c=>c.value))}
  function updateSelection(){
   const total=records.length+unsaved.length,count=selection().size;
   all.disabled=!total;$('consultClearAll').disabled=!total&&!drafts.size;all.checked=!!total&&count===total;all.indeterminate=count>0&&count<total;
   $('consultDelete').disabled=!count;
   $('consultHistoryStatus').textContent=`已选 ${count} / ${total} 轮 · ${storageWarning||'仅保存在本浏览器，展开问题查看回答'}`;
  }
  function renderHistory(){
   const selected=selection(),fragment=document.createDocumentFragment();
   for(const row of records.concat(unsaved).reverse()){
    const item=document.createElement('article'),label=document.createElement('label'),check=document.createElement('input');
    check.type='checkbox';check.value=row.id;check.checked=selected.has(row.id);
    const source=row.reportId?`战报复盘 · ${row.members}`:row.index===GENERAL?'通用咨询':`第 ${row.index+1} 队 · ${row.members}`;
    label.append(check,`${source} · ${new Date(row.at).toLocaleString('zh-CN')}`);
    const details=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent=row.question+(row.imageCount?` · 附图 ${row.imageCount} 张（未保存）`:'');details.append(summary);
    details.ontoggle=async()=>{
     if(!details.open||details.childElementCount>1)return;
     const reply=document.createElement('div');reply.className='consultAI';details.append(reply);
     renderReply(reply,row.answer,await loadMarkdown());showSources(reply,row.skills);
     battleCard(reply,row.battle);
     const actions=messageActions(reply,'问题',row.question);
     replyUsage(actions,row.usage);actions.append(copyButton('回答',row.answer));
    };
    const resumeChat=document.createElement('button');resumeChat.type='button';resumeChat.textContent='继续会话';
    const available=()=>row.index===GENERAL||poolState.teams[row.index]?.members.some(Boolean)&&snapshot(row.index)===row.key;
    resumeChat.disabled=!available();if(resumeChat.disabled)resumeChat.title='本队配置已变化，可展开查看原问答';
    resumeChat.onclick=()=>{if(available()){historyBox.close();open(row.index,true,row)}};
    item.append(label,details,resumeChat);fragment.append(item);
   }
   list.replaceChildren(fragment.childElementCount?fragment:'暂无咨询历史');updateSelection();
  }
  $('myConsultHistory').onclick=$('consultHistory').onclick=()=>{
   readHistory();syncChats();renderHistory();historyBox.showModal();list.scrollTop=0;
  };
  $('consultHistoryClose').onclick=()=>historyBox.close();
  historyBox.onclose=()=>list.replaceChildren();
  list.onchange=updateSelection;
  all.onchange=()=>{for(const c of list.querySelectorAll('input'))c.checked=all.checked;updateSelection()};
  $('consultDelete').onclick=()=>{
   const ids=selection();if(ids.size&&confirm(`删除选中的 ${ids.size} 轮问答？删除后无法恢复。`))removeHistory(ids);
  };
  $('consultClearAll').onclick=()=>{
   if(active)return alert('请先中止咨询或等待回答完成。');
   const ids=new Set(records.concat(unsaved).map(r=>r.id));
   if(!confirm(`清空当前账号在本浏览器中的 ${ids.size} 轮咨询记录和所有会话草稿？清空后无法恢复。`)||!removeHistory(ids))return;
   drafts.clear();saveDrafts();sessions.clear();lastChat.clear();
   if(current){
    const i=current.index,hidden=panel.hidden;
    open(i,false);if(hidden)close();
   }
   updateSelection();
  };
  setupShare();
  function setupShare(){
   document.body.insertAdjacentHTML('beforeend',`<dialog id="consultShareBox" aria-labelledby="consultShareTitle">
    <div class="top"><h3 id="consultShareTitle">分享对话</h3>${action('consultShareClose','close','关闭分享')}</div>
    <div id="consultChoices"></div>
    <div id="consultPreview" hidden><img alt="选中的咨询对话 PNG 预览"></div>
    <div class="consultShareFoot">
     <small role="status" id="consultShareStatus"></small>
     <div id="consultPickActions"><label><input type="checkbox" id="consultPickAll"> 全选</label>${action('consultGenerate','image','生成 PNG')}</div>
     <div id="consultImageActions" hidden>${action('consultBack','back','重新选择')}${action('consultCopy','copy','复制图片')}<a id="consultDownload" class="consultAction" aria-label="下载 PNG" title="下载 PNG" download="AI咨询.png">${icon('download')}</a></div>
    </div></dialog>`);
   const box=$('consultShareBox'),choices=$('consultChoices'),all=$('consultPickAll'),generate=$('consultGenerate');
   const preview=$('consultPreview'),image=preview.querySelector('img'),download=$('consultDownload'),copy=$('consultCopy'),status=$('consultShareStatus');
   let png=null,version=0,scroll=0;
   function update(){
    const count=choices.querySelectorAll('input:checked').length,total=choices.childElementCount;
    all.checked=count===total;all.indeterminate=count>0&&count<total;
    generate.disabled=!count;
    status.textContent=count?`已选 ${count} / ${total} 条，按对话顺序合成一张长图。`:'请勾选要分享的问题或回答，可多选。';
   }
   function reset(){
    version++;png=null;
    if(image.src)URL.revokeObjectURL(image.src);
    image.removeAttribute('src');download.removeAttribute('href');
    preview.hidden=$('consultImageActions').hidden=true;
    choices.hidden=$('consultPickActions').hidden=false;
    all.disabled=copy.disabled=false;choices.inert=false;
   }
   $('consultShare').onclick=()=>{
    const list=document.createDocumentFragment();
    for(const [i,turn] of current.turns.entries()){
     for(const source of [turn.user,turn.answer&&turn.reply]){
      if(!source)continue;
      const item=document.createElement('article'),label=document.createElement('label'),check=document.createElement('input');
      check.type='checkbox';label.append(check,`第 ${i+1} 轮 · ${source===turn.user?'提问':'AI 回答'}`);
      const message=source.cloneNode(true);message.querySelectorAll('.consultMessageActions').forEach(el=>el.remove());
      if(turn.imageCount&&source===turn.user)message.querySelector('.consultImages')?.replaceChildren(`附图 ${turn.imageCount} 张（分享不含原图）`);
      item.append(label,message);list.append(item);
     }
    }
    choices.replaceChildren(list);update();box.showModal();choices.scrollTop=0;
   };
   choices.onchange=update;
   all.onchange=()=>{for(const c of choices.querySelectorAll('input'))c.checked=all.checked;update()};
   $('consultShareClose').onclick=()=>box.close();
   box.onclose=()=>{reset();choices.replaceChildren()};
   $('consultBack').onclick=()=>{reset();update();choices.scrollTop=scroll;generate.focus()};
   generate.onclick=async()=>{
    const id=++version,root=document.createElement('div');
    root.className='consultSheet';root.innerHTML='<div class="consultSheetTitle">点将台 · AI 咨询</div>';
    for(const check of choices.querySelectorAll('input:checked')){
     const entry=document.createElement('article'),message=check.closest('article').lastElementChild.cloneNode(true);
     const role=document.createElement('strong');role.textContent=message.classList.contains('consultUser')?'提问':'AI 回答';
     entry.append(role,message);root.append(entry);
    }
    scroll=choices.scrollTop;choices.inert=true;all.disabled=generate.disabled=true;status.textContent='正在生成 PNG…';
    try{
     await embedPlanIcons(root);
     if(id!==version||!box.open)return;
     const snapshot=await snapshotImage(root,760);
     if(id!==version||!box.open)return;
     const file=await renderPlanImage(snapshot,snapshot.pages[0],false);
     if(id!==version||!box.open)return;
     png=file;download.href=image.src=URL.createObjectURL(file);
     download.download=`AI咨询-${Date.now()}.png`;
     choices.hidden=$('consultPickActions').hidden=true;
     preview.hidden=$('consultImageActions').hidden=false;preview.scrollTop=0;
     status.textContent=`已生成 PNG，共 ${root.childElementCount-1} 条消息。`;
     copy.focus();
    }catch{
     if(id!==version||!box.open)return;
     reset();update();status.textContent='图片生成失败，请减少选择或更换浏览器后重试。';
    }
   };
   copy.onclick=async()=>{
    const id=version;copy.disabled=true;
    try{
     await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
     if(id===version)status.textContent='图片已复制，可以直接粘贴。';
    }catch{
     if(id===version)status.textContent='浏览器无法复制图片，请允许剪贴板权限或下载 PNG。';
    }finally{if(id===version)copy.disabled=false}
   };
  }
  function snapshot(i){
   if(i===GENERAL)return 'general';
   const p=poolState,t=p.teams[i];
   // A server round trip can reorder object fields without changing the lineup.
   const stable=(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v;
   return JSON.stringify([t,peakLevel(),p.research,p.tacit[i],t.members.map(id=>id&&[
    p.training[id],p.tacticSlots[id],p.heroKit[id],gearPair(id).map(k=>k&&[k,p.items[k],p.treasureStars['i'+k],p.treasureQuality[k]])
   ])],stable);
  }
  const menu=$('consultMenu'),skills=$('consultSkills'),toggle=$('consultSkillsToggle');
  const scopeButtons=[...menu.querySelectorAll('button[data-scope]')];
  let slashAt=-1,highlighted=0;
  function highlight(index){
   highlighted=(index+scopeButtons.length)%scopeButtons.length;
   const active=scopeButtons[highlighted];
   for(const b of scopeButtons)b.classList.toggle('consultHighlighted',b===active);
   active.id='consultOption-'+active.dataset.scope;
   input.setAttribute('aria-activedescendant',active.id);
   active.scrollIntoView({block:'nearest'});
  }
  function setMenu(open,trigger=-1,keepSlash=false){
   if(slashAt>=0){
    if(!keepSlash&&input.value[slashAt]==='/'){
     input.setRangeText('',slashAt,slashAt+1,'end');current.draft=input.value;cacheDraft(current);
    }
    input.removeAttribute('aria-activedescendant');
    for(const b of scopeButtons)b.classList.remove('consultHighlighted');
   }
   slashAt=trigger;
   menu.hidden=!open;toggle.setAttribute('aria-expanded',open);
   menu.classList.toggle('consultSlash',slashAt>=0);
   if(slashAt>=0){
    menu.style.setProperty('--entry-height',(skills.getBoundingClientRect().top-input.getBoundingClientRect().top)+'px');
    highlight(scopeButtons.findIndex(b=>b.dataset.scope===current.skill));
   }else if(open)menu.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  toggle.onclick=()=>{setMenu(menu.hidden);controls()};
  menu.onclick=e=>{
   const option=e.target.closest('[data-scope]');if(!option||current.busy)return;
   current.skill=option.dataset.scope;setMenu(false);controls();input.focus({preventScroll:true});
  };
  skills.onkeydown=e=>{
   if(menu.hidden)return;
   if(e.key==='Escape'){
    e.preventDefault();e.stopPropagation();setMenu(false);toggle.focus({preventScroll:true});
   }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    const next=scopeButtons.indexOf(e.target)+(e.key==='ArrowDown'?1:-1);
    scopeButtons[(next+scopeButtons.length)%scopeButtons.length].focus();
   }
  };
  function closeOutside(e){
   if(!menu.hidden&&!skills.contains(e.target)){
    setMenu(false);if(current)controls();
   }
  }
  document.addEventListener('pointerdown',closeOutside);
  document.addEventListener('focusin',closeOutside);
  function controls(){
   const {busy,turns,index}=current;
   showRunning();
   const general=index===GENERAL;
   if(editing&&editing.turn!==turns.at(-1))endEdit();
   const locked=busy||!!editing;
   picker.disabled=!!editing||current.attachments.loading;
   $('consultNew').disabled=locked||current.attachments.loading;
   for(const t of turns)t.edit.hidden=busy||t!==turns.at(-1);
   toggle.disabled=busy;
   for(const b of scopeButtons){
    b.disabled=busy;b.setAttribute('aria-pressed',b.dataset.scope===current.skill);
   }
   toggle.textContent=current.skill==='auto'?'Skills / MCP':`${toolGroup(current.skill)} · ${scopes[current.skill]}`;
   toggle.classList.toggle('consultMcp',current.skill==='battle');
   input.placeholder=current.skill==='battle'?(general?'例如：第 1 队对战第 2 队':'例如：本队对战第 2 队，敌方用枪兵'):
    (general?'直接提问，输入 / 选择 Skills 或 MCP':'问问这支队伍… 输入 / 选择 Skills 或 MCP');
   $('consultSend').disabled=!!active||locked||slashAt>=0||current.attachments.loading||(!input.value.trim()&&!current.attachments.images.length);
   $('consultClear').disabled=locked||(!turns.length&&!drafts.has(identity(current)));
   $('consultShare').disabled=locked||!turns.length;
   for(const b of $('consultPresets').children)b.disabled=!!active||locked||current.attachments.loading;
   $('consultHistory').disabled=busy;
   $('consultState').textContent=busy?(general?'正在回答…':'正在分析本队…'):editing?'新回答生成成功后替换原问答。':current.redoError||storageWarning||draftWarning||'历史仅存本机 · AI 建议仅供参考';
   if(current.reportId)resume.textContent=busy?'战报复盘中…':'继续战报复盘';
   else if(!general)resume.textContent=`第 ${index+1} 队 · ${busy?'分析中…':'AI 咨询'}`;
  }
  function open(i,focus=true,selection=null,background=false){
   const recovering=background||selection===active?.chat&&!!selection;
   if(!background){setMenu(false);recalledId=null}
   const general=i===GENERAL,t=general?null:poolState.teams[i];
   if(!recovering&&!general&&!t?.members.some(Boolean))return close();
   loadMarkdown();
   const key=recovering?selection.key:snapshot(i),prev=lastChat.get(i);
   readHistory();
   const latest=records.concat(unsaved,[...drafts.values()]).filter(r=>r.index===i&&r.key===key&&!r.reportId).sort((a,b)=>b.at-a.at)[0];
   const selected=selection??(prev?.key===key?prev:latest);
   const thread=selected?.thread??'',reportId=selected?.reportId;
   const sessionId=identity({index:i,key,thread,reportId});
   const members=reportId||recovering?selected.members:general?'通用咨询':[t.level+' 级',...t.members.filter(Boolean).map(id=>byHero.get(id).name)].join(' · ');
   if(!background&&current!==sessions.get(sessionId))endEdit();
   if(!sessions.has(sessionId)){
    const body=document.createElement('div');
    const intro=document.createElement('p');intro.className='consultIntro';
    intro.textContent=reportId?`已关联采集战报 · ${members}。每轮发送时附上本场实战流水、统计和图鉴资料。原始截图和演练结果不会自动发送。`:
     general?'可以直接问武将、宝物和搭配。需要分析个人队伍时，请在问题中指定队号。':
     (prev&&prev.key!==key?'阵容已更新，其他阵容的问答可在咨询历史中查看。':'')+'点击「综合分析」或「阵石最优摆法」，也可以直接提问。首轮会一并分析优化空间、克制谁和被谁克制。提问会将本队配置、问题与本会话最近三轮对话发送给已配置的 AI 服务。';
    body.append(intro);sessions.set(sessionId,{index:i,key,thread,reportId,members,body,turns:[],retryFrom:drafts.get(sessionId)?.retryFrom,draft:drafts.get(sessionId)?.draft??selected?.draft??'',attachments:imageDraft(),busy:false,skill:'auto'});
    restore(sessions.get(sessionId),records.concat(unsaved));
    if(selection?.thread&&!selection.key)cacheDraft(sessions.get(sessionId),true);
   }
   if(background)return sessions.get(sessionId);
   current=sessions.get(sessionId);if(!reportId)lastChat.set(i,current);
   panel.hidden=false;resume.hidden=launcher.hidden=true;
   showUsage(current.turns);showSessions();
   $('consultTitle').textContent=reportId?'AI 战报复盘':general?'AI 咨询':`第 ${i+1} 队 · AI 咨询`;
   $('consultMembers').textContent=general&&!reportId?'通用咨询 · 未绑定队伍':members;
   $('consultMembers').title=$('consultMembers').textContent;
   $('consultPresets').hidden=general;
   menu.querySelector('[data-scope=battle] small').textContent=general?'指定双方阵容或队号':'指定对手或本队换装对照';
   log.replaceChildren(current.body);log.scrollTop=log.scrollHeight;input.value=current.draft;refreshImages();
   if(editing)$('consultEditText').focus();
   else if(focus&&matchMedia('(pointer:fine)').matches)input.focus({preventScroll:true});
  }
  function close(minimize=false){
   setMenu(false);recalledId=null;
   if(!minimize&&panel.classList.contains('consultFull'))fullscreen(false);
   const general=current?.index===GENERAL&&!current.reportId;
   panel.hidden=true;launcher.hidden=false;resume.hidden=!minimize||general;
   if(minimize)(general?launcher:resume).focus({preventScroll:true});
   else{
    endEdit();
    (current?.reportId?$('rrAI')||launcher:general?launcher:document.querySelector(`[data-consult-team="${current?.index}"]`))?.focus({preventScroll:true});
    current=null;
   }
  }
  $('peakTools').addEventListener('click',e=>{
   const b=e.target.closest('[data-consult-team]');if(b&&!b.disabled)open(+b.dataset.consultTeam);
  });
  $('peakTools').addEventListener('teamsupdated',()=>{
   showSessions();
   if(!current||current.index===GENERAL)return;
   if(!poolState.teams[current.index].members.some(Boolean))close();
   else if(!panel.hidden&&current.key!==snapshot(current.index))open(current.index,false);
  });
  $('consultClose').onclick=()=>close();$('consultMin').onclick=()=>close(true);
  resume.onclick=()=>open(current.index,true,current.key===snapshot(current.index)?current:null);
  $('consultNew').onclick=()=>open(current.index,true,{thread:newThread()});
  window.openReportConsult=({id,title})=>open(GENERAL,true,{thread:newThread(),reportId:id,members:title,
   draft:'请根据这场采集战报复盘胜负关键，引用流水行号说明逐回合转折，并给出双方的阵容、战法、宝物和加点调整建议。'});
  panel.onkeydown=e=>{
   const full=panel.classList.contains('consultFull');
   if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229){
    e.preventDefault();if(editing)return $('consultEditCancel').click();
    full?fullscreen(false):close(true);
   }
   if(full&&e.key==='Tab'){
    const first=$('consultMin'),last=[...panel.querySelectorAll('button:enabled,textarea')].at(-1);
    if(e.shiftKey&&e.target===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&e.target===last){e.preventDefault();first.focus()}
   }
  };
  $('consultClear').onclick=()=>{
   if(!confirm('清空当前会话？其他会话和战报存档会保留。'))return;
   if(!removeHistory(new Set(current.turns.map(t=>t.id))))return;
   const {index}=current,id=identity(current);
   drafts.delete(id);saveDrafts();sessions.delete(id);lastChat.delete(index);
   open(index,true,{thread:newThread()});
  };
  input.oninput=e=>{
   if(slashAt>=0)setMenu(false,-1,true);
   recalledId=null;current.draft=input.value;cacheDraft(current);
   const pos=input.selectionStart;
   if(!current.busy&&!e.isComposing&&e.inputType==='insertText'&&e.data==='/'&&pos===input.selectionEnd&&
      /(?:^|[\s\u3400-\u9fff，。！？：])\/$/.test(input.value.slice(0,pos))&&(!input.value[pos]||/\s/.test(input.value[pos]))){
    setMenu(true,pos-1);
   }
   controls();
  };
  input.onkeydown=e=>{
   if(e.isComposing||e.keyCode===229)return;
   if(slashAt>=0){
    if(['ArrowUp','ArrowDown','Enter','Escape'].includes(e.key)){
     e.preventDefault();e.stopPropagation();
     if(e.key==='Escape'){setMenu(false);controls()}
     else if(e.key==='Enter'){if(!e.repeat)scopeButtons[highlighted].click()}
     else highlight(highlighted+(e.key==='ArrowDown'?1:-1));
     return;
    }
    if(['ArrowLeft','ArrowRight','Home','End','Tab'].includes(e.key)){setMenu(false,-1,true);controls()}
   }
   if(e.key==='ArrowUp'||e.key==='ArrowDown')return recallQuestion(e);
   if(e.key==='Enter'&&!e.shiftKey&&!e.repeat){e.preventDefault();send(input.value.trim(),true)}
  };
  $('consultForm').onsubmit=e=>{e.preventDefault();send(input.value.trim(),true)};
  $('consultPresets').onclick=e=>{const b=e.target.closest('[data-preset]');if(b)send(presets[b.dataset.preset][1])};
  function showRunning(){
   const bar=$('consultRunning');bar.hidden=!active;
   if(!active)return;
   const {chat,stopping,notice}=active;
   bar.firstElementChild.textContent=notice||(stopping?'正在中止…':chat===current?'正在回答…':`回答中 · ${chat.members}`);
   $('consultRecover').hidden=chat===current&&!notice;
   $('consultStop').disabled=!!stopping;
  }
  function jumpToJob(){
   if(!active)return;
   const {chat}=active;open(chat.index,true,chat);active.wake?.();
  }
  $('consultRecover').onclick=jumpToJob;
  async function jobRequest(body,signal=AbortSignal.timeout(15000)){
   const resp=await fetch('/api/team-consult',{method:'POST',headers:{'Content-Type':'application/json'},signal,
    body:JSON.stringify({account:playerName,...body})});
   const data=await resp.json();
   if(!resp.ok)throw Object.assign(Error(data.message||'无法查询咨询进度。'),{status:resp.status});
   return data;
  }
  $('consultStop').onclick=async()=>{
   const job=active;if(!job||job.stopping)return;
   job.stopping=true;job.notice='';showRunning();
   try{
    job.terminal=job.sent?await jobRequest({action:'cancel',requestId:job.requestId}):{state:'cancelled',message:'咨询已中止。'};
    job.controller?.abort();job.wake?.();
   }catch{job.stopping=false;job.notice='中止未确认，请重试';showRunning()}
  };
  function savedJob(){
   try{return JSON.parse(localStorage.getItem(pendingKey))}catch{return null}
  }
  function forgetJob(id){
   try{if(savedJob()?.requestId===id)localStorage.removeItem(pendingKey)}catch{}
  }
  async function followJob(job,start,onText){
   const {requestId,session}=job;
   let offset,misses=0;
   while(true){
    let data=job.terminal;
    if(!data){
     const body=start?{...start,session,requestId,action:'start'}:{action:'resume',requestId,offset};
     start=null; // A lost response must never cause a second generation.
     job.sent=true;job.controller=new AbortController();
     const timer=setTimeout(()=>job.controller.abort(),20000);
     try{
      data=await jobRequest(body,job.controller.signal);
      if(job.terminal)data=job.terminal;
     }catch(err){
      if(job.terminal)continue;
      if(err.status&&err.status<500)throw err;
      job.notice='连接中断，正在恢复…';showRunning();
      await new Promise(resolve=>{job.wake=resolve;setTimeout(resolve,2000)});
      job.wake=null;continue;
     }finally{clearTimeout(timer)}
    }
    if(data.state==='busy'){
     job.other=data.active;
     throw Error('已有咨询在回答，本次问题未发送。请恢复会话或中止。');
    }
    if(data.state==='missing'){
     if(++misses<4){await new Promise(r=>setTimeout(r,500));continue}
     throw Error('原请求已过期或服务已重启，未自动重发。');
    }
    if(data.partial)onText(data.partial);
    if(data.state==='done'){
     if(data.result?.battle)delete job.chat.retryFrom;
     return data.result;
    }
    if(data.state==='error'&&data.hasBattleFeedback)job.chat.retryFrom=requestId;
    if(data.state!=='running')throw Error(data.message||'咨询中断，未自动重发。');
    offset=data.offset;job.notice='';showRunning();
    await new Promise(r=>setTimeout(r,180));
   }
  }
  function recover(data){
   const s=data?.session,id=data?.requestId;
   if(active||!s||typeof id!=='string'||!Number.isInteger(s.index)||typeof s.key!=='string'||
      typeof s.question!=='string'||typeof s.members!=='string'||!Number.isFinite(s.at))return;
   if(readHistory()&&records.some(row=>row.id===id)){forgetJob(id);return}
   const chat=open(s.index,false,s,true),previous=chat.turns.find(t=>s.previous&&t.id===s.previous);
   send(s.question,s.typed,previous,[],{requestId:id,session:s,chat,sent:true});
  }
  async function discoverJob(){
   if(!resumable||active)return;
   const saved=savedJob();
   if(saved)recover(saved);
   if(!active)try{recover(await jobRequest({action:'active'}))}catch{}
  }
  discoverJob();
  window.addEventListener('online',()=>active?active.wake?.():discoverJob());
  window.addEventListener('storage',e=>{if(e.key===pendingKey&&e.newValue&&!active)discoverJob()});
  async function send(question,typed=false,previous=null,images=current.attachments.images,recovery=null){
   const chat=recovery?.chat||current;if(active||chat.busy||!recovery&&(editing||!previous&&chat.attachments.loading))return;
   if(!question&&images.length)question=imagePrompt;
   if(!question)return;
   if(!recovery)setMenu(false);chat.redoError='';
   const {index,turns,skill}=chat;chat.skill='auto';
   const recent=turns.filter(t=>t!==previous&&t.answer).slice(-3);
   const history=recent.map((t,i)=>{
    const target=t.battle?.mode==='treasureComparison'?`上次对照换下的宝物：${t.battle.original}。\n`:'';
    return {question:t.question,answer:Array.from(target+t.answer).slice(0,
     i===recent.length-1&&/宝物|演练|胜率|换装|批量|方案|模拟/.test(question)?5400:1800).join('')};
   });
   if(previous)previous.user.hidden=previous.reply.hidden=true;
   const turn=appendTurn(chat,question,images,recovery?.session.imageCount),{reply}=turn;
   turn.askedAt=recovery?.session.at??Date.now();
   const job=resumable?(recovery||{requestId:newThread(),chat,session:{index,key:chat.key,thread:chat.thread,
    reportId:chat.reportId,members:chat.members,at:turn.askedAt,question,typed,imageCount:images.length,previous:previous?.id}}):null;
   if(job){
    active=job;turn.requestId=job.requestId;
    try{localStorage.setItem(pendingKey,JSON.stringify({requestId:job.requestId,session:job.session}))}catch{draftWarning='无法缓存发送状态'}
   }
   reply.textContent='正在分析…';chat.busy=true;
   if(typed&&(!recovery||chat.draft===question)){chat.draft='';if(current===chat){recalledId=null;input.value=''}}
   if(!previous&&!recovery)chat.attachments=imageDraft();
   if(current===chat){refreshImages();log.scrollTop=log.scrollHeight}else if(current)controls();
   showSessions();
   let md,frame,partial='';
   function show(text){
    frame=null;
    const follow=current===chat&&log.scrollHeight-log.clientHeight-log.scrollTop<48;
    if(reply.classList.contains('consultError'))reply.textContent=text;
    else renderReply(reply,text,md);
    if(follow)log.scrollTop=log.scrollHeight;
   }
   try{
    if(!recovery){
     let pending;do{pending=writeQueue;await pending}while(pending!==writeQueue);
     if(chat.key!==snapshot(index))throw Error('队伍已变化，请重新提问。');
    }
    const context=index===GENERAL?{general:true}:{team:index,members:poolState.teams[index]?.members};
    if(chat.reportId){
     if(!(window.consultSkillsVersion>=5))throw Error('请重启点将台本地服务并刷新页面，启用战报咨询。');
     context.reportId=chat.reportId;
    }
    const body={account:playerName,...context,question,history,skill,...(images.length?{images}:{})};
    if(chat.retryFrom)body.retryFrom=chat.retryFrom;
    md=await loadMarkdown();
    const result=job?await followJob(job,recovery?null:body,text=>{
     if(text!==partial){partial=text;show(text)}
    }):await consume(await fetch('/api/team-consult',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),(kind,text)=>{
     if(kind!=='output')return;
     partial+=text;
     frame??=requestAnimationFrame(()=>show(partial));
    });
    if(!result.answer)throw Error('未收到回答，请重试。');
    cancelAnimationFrame(frame);
    // The consultation API omits skills when no lookup ran. Older saved turns may lack metadata.
    const used=result.skills??(skillsCurrent?[]:null);
    const follow=current===chat&&log.scrollHeight-log.clientHeight-log.scrollTop<48;
    turn.answer=result.answer;turn.battle=result.battle;turn.usage=result.usage;finishReply(turn,md,used);
    remember(chat,turn,used,previous);
    if(follow)log.scrollTop=log.scrollHeight;
   }catch(err){
    cancelAnimationFrame(frame);
    if(previous){
     previous.user.hidden=previous.reply.hidden=false;
     turn.user.remove();reply.remove();turns.splice(turns.indexOf(turn),1);
     chat.redoError='重新回答失败，已保留原问答。'+err.message;return;
    }
    md=null;reply.classList.add('consultError');show((partial?partial+'\n\n':'')+err.message);
    if(typed&&!chat.draft){chat.draft=question;if(current===chat)input.value=question}
    if(images.length&&!chat.attachments.images.length&&!chat.attachments.loading){
     chat.attachments=imageDraft(images);if(current===chat)refreshImages();
    }
   }finally{
    if(job){forgetJob(job.requestId);active=null}
    chat.busy=false;cacheDraft(chat);showSessions();if(current)controls();
    if(job?.other)recover(job.other);
    if(chat.reportId)window.dispatchEvent(new CustomEvent('reportconsulted',{detail:chat.reportId}));
   }
  }
 }
})();
