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
 function show(plan){
  const matchup=(title,data)=>`<div class="matchup"><strong>${title} · ${data.enemy.map(esc).join(' / ')}</strong><div>${esc(data.why)}</div></div>`;
  return `<small>${plan.elite?'仅名将':'全部品质'}${plan.excludeDeployed?' · 已排除在队资源':''} · ${plan.cap} 御上限${plan.preference?' · '+esc(plan.preference):''}</small>`+plan.teams.map((team,i)=>`<article class="personalCard"><h3>第 ${i+1} 队 · ${team.cost} / ${plan.cap} 御</h3>${sequence(team)}<div class="buildGrid">${team.members.map(m=>member(m,plan)).join('')}</div><h4>配将理由</h4><div class="reasonText">${esc(team.reason)}</div>${matchup('克制队伍',team.advantage)}${matchup('被克制队伍',team.risk)}</article>`).join('');
 }
 async function plans(action,id,title){
  const r=await fetch('/api/plans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,title,account:playerName})});
  const data=await r.json();if(!r.ok)throw Error(data.message||'读取方案失败');return data;
 }
 function list(data){
  $('planList').innerHTML=data.plans.map(p=>`<div class="savedLine"><button data-view="${p.id}">${esc(p.title)}<small>${p.count} 队 · ${new Date(p.date).toLocaleString('zh-CN')}</small></button><button data-drop="${p.id}">删除</button></div>`).join('');
  $('planStatus').textContent=data.plans.length?'每次成功生成都会自动记录。打开后可将任意一队保存到配队列表。':'暂无历史。成功生成的 AI 配将会自动出现在这里。';
 }
 $('planClose').onclick=()=>$('planWindow').close();
 plansBtn.onclick=async()=>{
  $('planWindow').showModal();$('savedTeam').replaceChildren();delete $('savedTeam').dataset.planId;$('planList').replaceChildren();$('planStatus').textContent='读取中…';
  try{list(await plans('list'))}catch(e){$('planStatus').textContent=e.message}
 };
 $('planList').onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  try{
   if(b.dataset.view){const plan=await plans('get',+b.dataset.view);renderPlan($('savedTeam'),plan,+b.dataset.view);$('savedTeam').dataset.planId=b.dataset.view;$('planStatus').textContent=b.firstChild.textContent;$('planStatus').scrollIntoView({block:'center'})}
   if(b.dataset.drop&&confirm('确定删除这套配将？')){list(await plans('delete',+b.dataset.drop));$('savedTeam').replaceChildren();delete $('savedTeam').dataset.planId}
  }catch(err){$('planStatus').textContent=err.message}
 };
 function renderPlan(container,plan,id){
  container.innerHTML=show(plan);
  const empty=poolState.teams.map((t,j)=>t.members.some(Boolean)?-1:j).filter(j=>j>=0);
  let nextEmpty=0;
  container.querySelectorAll('article.personalCard').forEach((article,source)=>{
   const saved=Object.entries(poolState.teamNotes||{}).find(([,n])=>n.id===id&&n.source===source);
   const bar=document.createElement('div');bar.className='assignPlan';
   bar.innerHTML=`<label>保存到<select aria-label="推荐 ${source+1} 的目标队伍">${poolState.teams.map((t,j)=>opt(j,`第 ${j+1} 队 · ${t.level} 级`)).join('')}</select></label><button type="button" class="primary">保存此队</button><small role="status"></small>`;
   article.querySelector('h3').after(bar);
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
      renderPlan(container,plan,id);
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
   msg.textContent='已自动记录到「我的配将 · 历史」，可逐队保存到配队列表。';go.textContent='重新生成';
  }catch(err){msg.textContent=err.message}
  finally{clearInterval(timer);waiting=false;go.disabled=false;$('previewPrompt').disabled=false;for(const id of [...filters,'teamPref'])$(id).disabled=false}
 };
 setupConsult();
 function setupConsult(){
  const presets=[
   ['配队思路','这队的核心思路是什么？请结合站位、配速、宝物和战法，解释每位武将的职责和联动。'],
   ['优化空间','这队有哪些短板？按优先级给出三条优化建议，优先考虑不换将的调整，并说明取舍。'],
   ['克制谁','这队适合打哪些对手？请举例说明克制机制、取胜条件和打法。'],
   ['被谁克制','哪些对手最克制这队？请说明关键威胁、应避开的对局和应对办法。']
  ];
  $('mine').insertAdjacentHTML('beforeend',`<section id="consultPanel" role="dialog" aria-labelledby="consultTitle" hidden>
   <div class="consultHead"><span class="consultMark" aria-hidden="true">策</span><div><h3 id="consultTitle"></h3><div id="consultMembers"></div></div>
    <button id="consultMin" aria-label="收起咨询" title="收起">−</button><button id="consultClose" aria-label="关闭咨询" title="关闭">×</button></div>
   <div id="consultLog" role="log" aria-label="咨询对话" tabindex="0"></div>
   <form id="consultForm">
    <div id="consultPresets">${presets.map(([label,text],i)=>`<button type="button" data-preset="${i}" title="${text}">${label}</button>`).join('')}</div>
    <div class="consultEntry"><textarea id="consultInput" rows="2" maxlength="500" aria-label="咨询问题" placeholder="问问这支队伍…" title="Enter 发送，Shift + Enter 换行"></textarea><button class="primary" id="consultSend">发送</button></div>
    <div class="consultFoot"><small id="consultState" role="status"></small><button id="consultClear" type="button">清空对话</button></div>
   </form>
  </section><button type="button" id="consultResume" hidden></button>`);
  const panel=$('consultPanel'),log=$('consultLog'),input=$('consultInput'),resume=$('consultResume');
  const sessions=new Map();let current=null;
  function snapshot(i){
   const p=poolState,t=p.teams[i];
   return JSON.stringify([t,peakLevel(),p.research,p.tacit[i],t.members.map(id=>id&&[
    p.training[id],p.tacticSlots[id],p.heroKit[id],gearPair(id).map(k=>k&&[k,p.items[k],p.treasureStars['i'+k],p.treasureQuality[k]])
   ])]);
  }
  function controls(){
   const {busy,turns,index}=current;
   $('consultSend').disabled=busy||!input.value.trim();
   $('consultClear').disabled=busy||!turns.length;
   for(const b of $('consultPresets').children)b.disabled=busy;
   $('consultState').textContent=busy?'正在分析本队…':'仅本页保留 · AI 建议仅供参考';
   resume.textContent=`第 ${index+1} 队 · ${busy?'分析中…':'AI 咨询'}`;
  }
  function open(i,focus=true){
   const t=poolState.teams[i];if(!t.members.some(Boolean))return close();
   const key=snapshot(i),prev=sessions.get(i);
   if(prev?.key!==key){
    const body=document.createElement('div');
    const intro=document.createElement('p');intro.className='consultIntro';
    intro.textContent=(prev?'阵容已更新，已开启新对话。':'可以问我这队怎么打，也可以直接点下方问题。')+' 提问会将本队配置、问题与最近三轮对话发送给已配置的 AI 服务。';
    body.append(intro);sessions.set(i,{index:i,key,body,turns:[],draft:'',busy:false});
   }
   current=sessions.get(i);panel.hidden=false;resume.hidden=true;
   $('consultTitle').textContent=`第 ${i+1} 队 · AI 咨询`;
   $('consultMembers').textContent=[t.level+' 级',...t.members.filter(Boolean).map(id=>byHero.get(id).name)].join(' · ');
   log.replaceChildren(current.body);log.scrollTop=log.scrollHeight;input.value=current.draft;controls();
   if(focus&&matchMedia('(pointer:fine)').matches)input.focus({preventScroll:true});
  }
  function close(minimize=false){
   panel.hidden=true;resume.hidden=!minimize;
   if(minimize)resume.focus({preventScroll:true});
   else{document.querySelector(`[data-consult-team="${current?.index}"]`)?.focus({preventScroll:true});current=null}
  }
  $('peakTools').addEventListener('click',e=>{
   const b=e.target.closest('[data-consult-team]');if(b&&!b.disabled)open(+b.dataset.consultTeam);
  });
  $('peakTools').addEventListener('teamsupdated',()=>{
   if(!current)return;
   if(!poolState.teams[current.index].members.some(Boolean))close();
   else if(!panel.hidden&&current.key!==snapshot(current.index))open(current.index,false);
  });
  $('consultClose').onclick=()=>close();$('consultMin').onclick=()=>close(true);
  resume.onclick=()=>open(current.index);
  panel.onkeydown=e=>{if(e.key==='Escape')close(true)};
  $('consultClear').onclick=()=>{const i=current.index;sessions.delete(i);open(i)};
  input.oninput=()=>{current.draft=input.value;controls()};
  input.onkeydown=e=>{
   if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(input.value.trim(),true)}
  };
  $('consultForm').onsubmit=e=>{e.preventDefault();send(input.value.trim(),true)};
  $('consultPresets').onclick=e=>{const b=e.target.closest('[data-preset]');if(b)send(presets[b.dataset.preset][1])};
  async function send(question,typed=false){
   const chat=current;if(!question||chat.busy)return;
   const {index,turns,body}=chat;
   const history=turns.filter(t=>t.answer).slice(-3).map(t=>({question:t.question,answer:Array.from(t.answer).slice(0,1800).join('')}));
   const turn={question},user=document.createElement('p'),reply=document.createElement('p');
   user.className='consultUser';user.textContent=question;reply.className='consultAI';reply.textContent='正在分析…';
   turns.push(turn);body.append(user,reply);chat.busy=true;
   if(typed)input.value=chat.draft='';
   controls();log.scrollTop=log.scrollHeight;
   function show(text){
    const follow=current===chat&&log.scrollHeight-log.clientHeight-log.scrollTop<48;
    reply.textContent=text;if(follow)log.scrollTop=log.scrollHeight;
   }
   let partial='';
   try{
    let pending;do{pending=writeQueue;await pending}while(pending!==writeQueue);
    if(chat.key!==snapshot(index))throw Error('队伍已变化，请重新提问。');
    const resp=await fetch('/api/team-consult',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({account:playerName,team:index,members:poolState.teams[index].members,question,history})});
    const result=await consume(resp,(kind,text)=>{if(kind==='output')show(partial+=text)});
    if(!result.answer)throw Error('未收到回答，请重试。');
    show(turn.answer=result.answer);
   }catch(err){
    reply.classList.add('consultError');show((partial?partial+'\n\n':'')+err.message);
    if(typed&&!chat.draft){chat.draft=question;if(current===chat)input.value=question}
   }finally{chat.busy=false;if(current===chat)controls()}
  }
 }
})();
