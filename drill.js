'use strict';
(()=>{
 const css=document.createElement('link');css.rel='stylesheet';css.href='/drill.css';document.head.append(css);
 $('mine').insertAdjacentHTML('afterend',`<section id="drill" class="wrap" hidden>
 <div class="title"><h2>对战演练 <small>本地模拟</small></h2><button id="drillBack">前往我的队伍</button></div>
 <div class="duelSides drillDecks"><section class="duelSide"><div class="duelHeader"><h3>我方</h3><button type="button" id="relayAddAlly" aria-label="我方增加接战队伍">＋ 增加接战队伍</button></div>
 <div class="relayTabs" id="allyTabs" role="group" aria-label="我方出战顺序"></div>
 <div class="duelHeader"><select id="allyIndex" aria-label="我方队伍"></select></div><div id="allyMorale"></div><div id="allyPreview"></div></section>
 <section class="duelSide away"><div class="duelHeader"><h3>敌方</h3><button type="button" id="relayAdd" aria-label="敌方增加接战队伍">＋ 增加接战队伍</button></div>
 <div class="relayTabs" id="foeTabs" role="group" aria-label="敌方出战顺序"></div>
 <div class="duelHeader foeTools"><select id="foePreset" aria-label="敌方模板和已保存队伍"></select><button class="primary" id="pickNpc">NPC 库</button><button id="saveFoe" type="button">保存敌队</button><button id="savedFoes" type="button">已保存敌队</button></div><div id="foeMorale"></div>
 <details id="foeBonuses"><summary>敌方技术与建筑加成 <small id="foeBonusSummary"></small></summary>
 <div class="foeBonusTools"><span id="foeBonusScope"></span><button type="button" id="copyFoeTech">套用我的加成</button><button type="button" id="clearFoeTech">清空加成</button></div>
 <div id="foeBonusFields"></div></details><div id="foePreview"></div></section></div>
  <div class="duelRun"><label>全队每将兵力（NPC 除外） <input type="number" id="drillHP" min="100" max="50000" required></label><label>演练种子 <input id="drillSeed" type="number" min="1" max="999999999" required></label><button id="newSeed">换种子</button><button class="primary" id="fightNow">开始演练</button><button id="fightBatch">批量演练 100 次</button></div>
 <section class="duelRules relayBox"><b>多队接战</b> · 我方最多 2 队，敌方最多 3 队。点击队号分别配置，按编号依次出战。
 <div class="relaySettings"><label>连续平局处理 <select id="relayRule"><option value="timeout">超时平局（试算）</option><option value="exercise">军演 · 连平 4 场我方溃败</option><option value="balance">连平 5 场比剩余兵力（参考天锋赛）</option></select></label>
 <label id="relayLimitLabel">超时场数 <input id="relayLimit" type="number" min="1" max="10" value="5"></label><label>死兵率（试算） <input type="number" id="relayDeath" min="0" max="100" value="30"> %</label></div>
 <p>每场最多 8 回合。平局原队再战，败方退场，胜方迎战下一队。续战前伤兵全部恢复，下场入场兵力 = 本场入场兵力 − 本场死兵。死兵按每将当场兵损和死兵率估算。</p></section>
 <p id="drillMessage" role="status"></p><details class="duelRules"><summary>模拟范围与计算说明</summary>
 <p>镇军印的统率倍率暂借青衿氅的属性样本曲线估算，不是官方公式。可在镇军印携带者卡片「战报校准」填入实测的未衰减免伤。免伤分武力、智力两路，按战报样本在 39.3% 至 64.3% 间线性估算衰减，超出区间为外推。麈尾扇按每个施加者每回合首次施加负面状态判定，两种效果暂按等概率试算。</p>
 <p>依据安装包内的战斗说明：先攻排序，普通攻击优先就近前排；每轮前三次移动或普攻，第四次按宝物槽序判定主动技能。八回合仍有双方存活即平局。</p>
 <p>每回合先锁定出手顺序，再逐将处理回合开始的战法、宝物和连带状态。太平要术随机选 2～3 名目标，人数按等概率试算。奇策集按每个目标每回合首次受负面效果判定，承疗减少按宝物基础值试算。持续伤害按回合末结算。</p>
 <p>战意按出战时的数值计算，连战期间保持不变。80～100 点不影响伤害和治疗，40～79 点降低 25%，0～39 点降低 50%。战意只影响本队造成的伤害和施加的治疗。</p>
 <p>模拟参数：双方同起始兵力，可分别修改；近战射程 1 格，弓系 3 格。伤害按兵力、攻防属性比、伤害率与阵位增免伤估算，兵种克制系数为试算值。先攻差超过 40 时高者必先手，差值在 40 以内的概率为本地估算。治疗最多回复本次演练中已损兵力。</p>
  <p>我方队伍与「我的」双向同步，兵力和战意只用于演练。敌方套用个人队伍时会复制培养、宝物、装备、战法和科技，之后独立编辑。除资源地守军外，每支敌队可独立设置属性科技、兵系科技与阵营图腾。未设置等级的专属宝物按满级预览。仅部分战法、宝物及兵种特性参与结算。暴击基础增伤 50%；青衿氅按两份战报估算最高属性修正，横槊赋诗另加 20%。其余属性修正默认按说明基础值试算，未计阵石、战具坐骑技能、地形和复杂联动。</p></details>
 <div id="drillReport"></div></section>`);
 const dbKey='dianjiang.drill.1.'+playerName;
 const presets=[['桃园结义',[10101,10102,10103],1000,15503],['魏国谋略',[10001,10002,10003],3000,15502],['江东弓兵',[10202,10201,10205],4000,15503],['群雄骑兵',[10311,10319,10320],2000,15502]];
 function emptyConfig(level){
  return {peak:level,training:{},equipment:{},items:{},treasureQuality:{},treasureStars:{},tacticSlots:{},heroKit:{},kitKeys:{},customKits:{},research:{},familiarity:{}};
 }
 function copyMember(config,id){
   config.training[id]=structuredClone(training(byHero.get(id)));
   config.tacticSlots[id]=[...(poolState.tacticSlots?.[id]||[null,null,null])];
   config.equipment[id]=gearPair(id).map(n=>n&&!Object.values(config.equipment).some(pair=>pair.includes(n))?n:null);
   for(const item of config.equipment[id].filter(Boolean)){
    if(config.items[item])continue;
    config.items[item]=poolState.items[item];config.treasureQuality[item]=poolState.treasureQuality?.[item];
    config.treasureStars['i'+item]=poolState.treasureStars?.['i'+item]||0;
   }
   config.heroKit[id]=structuredClone(poolState.heroKit?.[id]||{});
   config.kitKeys[id]={};
   for(const kind of ['weapon','mount']){
    const key=kitEntries(kind).find(([,x])=>String(x.owner)===String(id))?.[0];
    if(key&&Object.values(config.kitKeys).some(keys=>keys[kind]===key))delete config.heroKit[id][kind];
    else config.kitKeys[id][kind]=key||'';
   }
 }
 function copySquad(index){
  const t=poolState.teams[index],config=emptyConfig(peakLevel());
  config.otherPeak=Math.max(1,...poolState.teams.map((team,i)=>i===index?1:team.level));
  config.research=structuredClone(poolState.research);config.copied=true;
  config.familiarity={...poolState.tacit?.[index]};
  for(const id of t.members.filter(Boolean))copyMember(config,id);
  return {...structuredClone(t),members:positions(t),config};
 }
 const buildEnemy=i=>({members:[...presets[i][1]],troop:presets[i][2],shape:presets[i][3],level:40,config:emptyConfig(40)});
 // Upgrade old, slot-indexed enemies without borrowing the player's upgrades.
 function restoreEnemy(t){
  if(!t||t.members?.length!==3||!t.members.every(id=>id==null||byHero.has(id)))return buildEnemy(0);
  const c=t.config={...emptyConfig(t.level),...t.config};
  if(t.builds)t.members.forEach((id,j)=>{
   const b=t.builds[j];if(!id||!b)return;
   const h=byHero.get(id),q=h.byQuality[b.tier]||h.byQuality[0];
   c.training[id]={tier:q.quality,stars:0,points:b.points};c.equipment[id]=b.items;
   b.items.forEach((item,k)=>{if(item)c.items[item]=b.levels?.[k]??10});
  });
  for(const pair of Object.values(c.equipment))pair.forEach((item,i)=>{
   if(item===0)pair[i]=null;
   else if(item)c.items[item]??=10;
  });
  for(const [owner,kit] of Object.entries(c.heroKit))for(const [kind,piece] of Object.entries(kit)){
   if(!piece)continue;
   const keys=c.kitKeys[owner]??={};
   const key=keys[kind]||=`foe-${owner}-${kind}`;
   c.customKits[key]??=structuredClone(piece);
  }
  delete t.builds;return t;
 }
 const fresh=()=>({ally:0,enemy:buildEnemy(0),hp:5000,seed:12345,individual:{}});
 let state=fresh();try{const saved=JSON.parse(localStorage.getItem(dbKey));if(saved?.enemy){saved.enemy=restoreEnemy(saved.enemy);state=saved}}catch{}
 // Never apply an old browser draft over a saved personal team.
 const allyTeam=index=>poolState.teams[index];
 // Only legacy, not-yet-migrated snapshots belong to the browser draft.
 let savedFoes=[],foesBusy=false,foesReady=false;
 function save(){
  try{localStorage.setItem(dbKey,JSON.stringify(state));return true}
  catch{notice('浏览器未能保存演练设置，请检查存储空间和权限。',true);return false}
 }
 const names=team=>team.members.filter(Boolean).map(i=>byHero.get(i)?.name).join('、')||'空队';
  const relay=state.relay??={ally:-1,enemies:[],mode:'timeout',limit:5,death:30};
  delete relay.on; // 旧版开关不再影响已配置的接战队伍。
  for(const entry of relay.enemies){
   // Older NPC reserves only stored the guard and its speed switch.
   entry.enemy=restoreEnemy(entry.enemy);entry.hp??=[];entry.npcSpeed??=entry.speed??true;
  }
  let allyTab=0,foeTab=0;
  const editingAlly=()=>allyTab?relay.ally:state.ally;
  const editingFoe=()=>foeTab?relay.enemies[foeTab-1]:state;
  const foeMorale=entry=>entry===state?state.morale.foe:entry.morale??100;
  const teamChoices=()=>poolState.teams.map((t,i)=>{
   if(i===(allyTab?state.ally:relay.ally))return '';
   return opt(i,`第 ${i+1} 队 · ${names(t)}`);
  }).join('');
 const own=()=>allyTeam(state.ally);
 // APK GameHelpTips_Supply and BattleRecordSupplyType_1–3.
 state.morale??={};
 document.body.insertAdjacentHTML('beforeend',`<dialog id="foeLibrary" aria-labelledby="foeLibraryTitle">
  <div class="top"><h3 id="foeLibraryTitle">已保存敌队</h3><button id="closeFoeLibrary" type="button">关闭</button></div>
  <form id="foeSaveForm"><label for="foeName">队伍名称</label><input id="foeName" maxlength="40" required autocomplete="off"><button type="submit" class="primary">保存</button></form>
  <p id="foeSaveHint" role="status"></p><div id="foeTransfers"><input type="search" id="foeSearch" placeholder="搜索队伍名称或武将" aria-label="搜索已保存敌队"><button id="importFoes" type="button">导入敌队</button><button id="exportFoes" type="button">导出全部</button><input type="file" id="foeFile" accept=".json,application/json" hidden></div><div id="foeList"></div>
 </dialog>
 <dialog id="foeOverwrite" aria-labelledby="foeOverwriteTitle" aria-describedby="foeOverwriteMessage">
  <div class="top"><h3 id="foeOverwriteTitle">覆盖已保存的敌队？</h3></div>
  <p id="foeOverwriteMessage">已存在同名敌队「<strong id="foeOverwriteName"></strong>」。覆盖后，原有的队伍配置、兵力、战意、科技和建筑等级将被替换。</p>
  <form method="dialog"><button value="cancel" autofocus>取消</button><button class="primary" value="overwrite">确认覆盖</button></form>
 </dialog>`);
 document.body.insertAdjacentHTML('beforeend',`<dialog id="drillAIBox" aria-labelledby="drillAITitle"><div class="top"><h3 id="drillAITitle">AI 战报分析</h3><button type="button" id="drillAIClose">关闭</button></div><p id="drillAIStatus" role="status"></p><div id="drillAIAnswer" class="drillAIAnswer"></div></dialog>`);
 const drillAI=$('drillAIBox'),drillAIStatus=$('drillAIStatus'),drillAIAnswer=$('drillAIAnswer');
 $('drillAIClose').onclick=()=>drillAI.close();
 const analysisPayloads=new Map();let analysisBusy=false;
 function analysisId(payload){let hash=2166136261;for(const c of JSON.stringify(payload))hash=Math.imul(hash^c.charCodeAt(0),16777619);return `ai-${(hash>>>0).toString(36)}`}
 const analysisButton=payload=>{const id=analysisId(payload);analysisPayloads.set(id,payload);return `<button type="button" class="primary drillAIButton" data-drill-ai="${id}">AI 解析本场战报</button>`};
 function analysisUnit(u){
  const morale=u.opening?.morale;
  return {side:u.side?'敌方':'我方',name:u.name,camp:u.camp,兵种:armyRules.troops[u.troop]?.name||'未选兵种',兵系:u.arm,等级:u.opening?.level,阵型:u.opening?.formation,战意:morale?.n??morale,位置:u.positionLabel||eyeNames[u.cell-1]||u.row,站位加成:u.bonus,兵种匹配:u.same,先攻:u.statSteps?.final?.[3]??u.stats?.[3],四维:u.statSteps?.final||u.stats,tactics:(u.tactics||[]).map(id=>byTactic.get(id)?.name||String(id)),treasures:(u.skills||[]).map(s=>s&&{name:s.name,level:s.level,stars:s.stars}),actions:(u.actions||[]).map(a=>({name:a.name,count:a.count,damage:a.damage,heals:a.heals})),max:u.max,hp:u.hp,damage:u.damage,heals:u.heals,received:u.received,blocked:u.blocked,recovered:u.recovered,crits:u.crits,evaded:u.evaded,resisted:u.resisted,tacticCount:u.tacticCount,inflicted:u.inflicted,suffered:u.suffered};
 }
 function analysisBattle(result){return {outcome:result.outcome,uncertain:result.uncertain,rounds:Math.max(0,(result.events?.length||1)-1),left:result.events?.map(e=>e.left),initiative:result.events?.map(e=>(e.initiative||[]).map(x=>({name:x.name,side:x.side?'敌方':'我方',speed:x.speed,reason:x.reason}))),units:(result.all||[]).map(analysisUnit)} }
 function analysisRelay(r){return {outcome:r.outcome,count:r.count,loss:r.loss,stages:r.logs.map(log=>({number:log.number,teams:log.index.map(x=>x+1),reason:log.reason,loser:log.loser<0?'平局':log.loser?'我方':'敌方',losses:log.losses,battle:analysisBattle(log.result)}))};}
 function analysisReportButton(payload){return `<div class="drillAITools">${analysisButton(payload)}<small>分析胜负原因、兵种克制和可执行优化方案</small></div>`}
 async function runDrillAnalysis(id){
  if(analysisBusy)return;const payload=analysisPayloads.get(id);if(!payload)return;
  analysisBusy=true;drillAI.showModal();drillAIStatus.textContent='正在分析战报，请稍候…';drillAIAnswer.textContent='';
  try{const res=await fetch('/api/drill-analysis',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:playerName,report:payload})});const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.message||'AI 战报分析失败，请稍后重试。');drillAIStatus.textContent='分析完成';drillAIAnswer.textContent=data.answer||'AI 没有返回分析内容。'}catch(e){drillAIStatus.textContent=`分析失败：${e.message||'本地服务未响应。'}`}finally{analysisBusy=false}
 }
 function snapshotFoe(entry){
  const morale=foeMorale(entry)??100;
  if(entry.npc)return {npc:structuredClone(entry.npc),npcSpeed:entry.npcSpeed??true,morale};
  const hp=[0,1,2].map(j=>(entry===state?state.individual[`1:0:${j}`]:entry.hp[j])??state.hp);
  return {enemy:structuredClone(entry.enemy),hp,morale};
 }
 function loadFoe(i){
  const saved=savedFoes[i];if(!saved)return;
  const entry=editingFoe(),copy=structuredClone(saved);
  if(copy.npc){entry.npc=copy.npc;entry.npcSpeed=copy.npcSpeed}
  else{
   delete entry.npc;entry.enemy=restoreEnemy(copy.enemy);
   if(foeTab)entry.hp=copy.hp;
   else copy.hp.forEach((hp,j)=>state.individual[`1:0:${j}`]=hp);
  }
  if(foeTab)entry.morale=copy.morale;else state.morale.foe=copy.morale;
  if($('foeLibrary').open)$('foeLibrary').close();
  const persisted=save();render();
  if(persisted)notice(`已将「${saved.name}」载入敌方第 ${foeTab+1} 队`);
 }
 function foeControls(){
  const entry=editingFoe();
  $('saveFoe').disabled=foesBusy||(!entry.npc&&!entry.enemy.members.some(Boolean));
  $('savedFoes').disabled=foesBusy;
  $('savedFoes').textContent='已保存敌队 · '+(foesReady?savedFoes.length:foesBusy?'…':'重试');
  $('exportFoes').disabled=!savedFoes.length;
 }
 async function requestFoes(action,fields={}){
  if(foesBusy)return false;
  foesBusy=true;foeControls();$('foeLibrary').inert=true;
  const request=async()=>{
   try{
    const res=await fetch('/api/foes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:playerName,action,...fields})});
    const result=await res.json().catch(()=>({}));
    if(!res.ok&&(window.foeArchiveVersion===1||res.status===403&&!window.foeArchiveVersion))throw Error('当前仍在运行旧版点将台。请关闭旧服务窗口，再运行 start-catalog.cmd，回到原地址刷新。');
    if(!res.ok||!Array.isArray(result.savedFoes))throw Error(result.message||'请重启本地服务并刷新页面后重试。');
    savedFoes=result.savedFoes;foesReady=true;
    if(action==='migrate'){
     delete state.savedFoes;
     if(save())notice('原浏览器中的敌队已迁移到当前账号。');
    }
    renderFoeOptions();return true;
   }catch(err){
    const msg=(action==='migrate'?'敌队迁移失败，本机存档已保留。':'敌队操作失败。')+(err instanceof TypeError?'请检查本地服务。':err.message);
    if($('foeLibrary').open)$('foeSaveHint').textContent=msg;else notice(msg,true);
    return false;
   }finally{foesBusy=false;$('foeLibrary').inert=false;foeControls()}
  };
  // Personal backup/import and logout wait for the same queue.
   const pending=writeQueue.catch(()=>{}).then(request);
   writeQueue=pending.catch(()=>false);
   return pending;
 }
 async function refreshFoes(){
  if(Array.isArray(state.savedFoes)&&state.savedFoes.length){
   if(await requestFoes('migrate',{savedFoes:state.savedFoes}))return true;
   // One incompatible legacy snapshot must not block access to the database.
  }
  return requestFoes('list');
 }
 const foeNames=e=>e.npc?e.npc.units.map(u=>u.name).join('、'):names(e.enemy);
 function foeBonusSummary(entry){
  if(isLandGuard(entry.npc))return '资源地守军使用固定属性，不计科技和建筑加成。';
  const levels=foeBonusPool(entry).research||{};
  const tech=[];
  for(const [key,rule] of Object.entries(armyRules.statTech))if(levels[key])tech.push(`${rule.name} ${levels[key]}级`);
  for(const [key,rule] of Object.entries(armyRules.arms))if(levels[key])tech.push(`${rule.tech} ${levels[key]}级`);
  const buildings=Object.entries(totemLevels({research:levels})).filter(([,n])=>n).map(([camp,n])=>`${camp}图腾 ${n}级`);
  return `科技：${tech.join('、')||'未研究'}　建筑：${buildings.join('、')||'未建造'}`;
 }
 function listFoes(){
  const q=$('foeSearch').value.trim().toLowerCase();
  $('foeList').innerHTML=savedFoes.map((e,i)=>{
   const roster=foeNames(e);
   if(!(e.name+' '+roster).toLowerCase().includes(q))return '';
   const meta=e.npc?'NPC · '+guardLabel(e.npc):`${e.enemy.level} 级 · ${armyRules.troops[e.enemy.troop]?.name||'未选兵种'} · ${armyRules.shapes[e.enemy.shape||15501].name}`;
   return `<article><div><strong>${esc(e.name)}</strong><span>${esc(roster)}</span><small>${esc(meta)} · 战意 ${Number(e.morale)}</small><small>${esc(foeBonusSummary(e))}</small></div><button type="button" class="primary" data-load-foe="${i}">选用</button><button type="button" data-export-foe="${i}">导出</button><button type="button" data-delete-foe="${i}">删除</button></article>`;
  }).join('')||`<p>${q?'没有匹配的队伍。':'还没有存档。配置敌方队伍后，点击「保存敌队」。'}</p>`;
 }
 async function openFoes(saving){
  if(foesBusy||(!foesReady&&!await refreshFoes()))return;
  const entry=editingFoe();
  $('foeLibraryTitle').textContent=saving?`保存敌方第 ${foeTab+1} 队`:'已保存敌队';
  $('foeSaveForm').hidden=!saving;$('foeList').hidden=$('foeTransfers').hidden=saving;
  $('foeSaveHint').textContent=saving?`队伍配置、兵力和战意将随以下设置保存到当前账号。${foeBonusSummary(entry)}`:`选用后会替换敌方第 ${foeTab+1} 队及其科技和建筑等级。编辑副本不会改变存档。`;
  $('foeSearch').value='';
  if(saving)$('foeName').value=(entry.npc?guardLabel(entry.npc):names(entry.enemy)).slice(0,40);
  else listFoes();
  $('foeLibrary').showModal();
  if(saving)$('foeName').select();else $('foeSearch').focus();
 }
 $('saveFoe').onclick=()=>openFoes(true);$('savedFoes').onclick=()=>openFoes(false);
 $('closeFoeLibrary').onclick=()=>$('foeLibrary').close();$('foeSearch').oninput=listFoes;
 $('foeLibrary').oncancel=e=>{if(foesBusy)e.preventDefault()};
 function confirmFoeOverwrite(name){
  const box=$('foeOverwrite');
  $('foeOverwriteName').textContent=name;
  box.returnValue='';
  return new Promise(resolve=>{
   box.onclose=()=>resolve(box.returnValue==='overwrite');
   box.showModal();
  });
 }
  $('foeSaveForm').onsubmit=async e=>{
   e.preventDefault();const name=$('foeName').value.trim(),entry=editingFoe();
   const form=$('foeSaveForm'),button=form.querySelector('[type="submit"]');
   if(!name){$('foeSaveHint').textContent='保存失败：请输入队伍名称。';$('foeName').focus();return}
   if(!entry.npc&&!entry.enemy.members.some(Boolean)){$('foeSaveHint').textContent='保存失败：敌队至少需要一名武将。';return}
   const overwrite=savedFoes.some(s=>s.name===name)?[name]:[];
   const snapshot={name,...snapshotFoe(entry)};
   if(overwrite.length&&!await confirmFoeOverwrite(name))return;
   if(foesBusy)return;
   button.disabled=true;button.textContent='保存中…';$('foeSaveHint').textContent='正在保存敌队…';
   try{
    if(await requestFoes('merge',{savedFoes:[snapshot],overwrite})){
     $('foeLibrary').close();notice(`已保存敌队「${name}」`);
    }else if($('foeLibrary').open&&!/^保存失败：/.test($('foeSaveHint').textContent)){
     const detail=$('foeSaveHint').textContent.replace(/^敌队操作失败。/, '').trim();
     $('foeSaveHint').textContent=detail?`保存失败：${detail}`:'保存失败：请检查后重试。';
    }
   }catch(err){$('foeSaveHint').textContent=`保存失败：${err?.message||'本地服务未响应，请稍后重试。'}`}
   finally{button.disabled=false;button.textContent='保存'}
  };
 function exportFoes(rows){
  const exportedAt=new Date().toISOString();
  const data={format:'dianjiang.foes',schemaVersion:1,exportedAt,savedFoes:rows};
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json;charset=utf-8'}));
  a.download=`点将台-敌队-${rows.length}队-${exportedAt.replace(/[:.]/g,'-')}.json`;
  try{$('foeLibrary').append(a);a.click()}
  finally{a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
 }
 $('exportFoes').onclick=()=>exportFoes(savedFoes);
 $('importFoes').onclick=()=>$('foeFile').click();
 $('foeFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  const hint=$('foeSaveHint');
  if(file.size>8*1024*1024){hint.textContent='敌队文件不能超过 8 MB。';return}
  let data;
  try{data=JSON.parse(await file.text())}catch{hint.textContent='无法读取 JSON，请选择导出的敌队文件。';return}
  const rows=data?.savedFoes;
  if(data?.format!=='dianjiang.foes'||data.schemaVersion!==1||!Array.isArray(rows)||!rows.length||rows.length>500||rows.some(r=>typeof r?.name!=='string'||!r.name.trim())){
   hint.textContent='请选择「导出」或「导出全部」生成的敌队 JSON 文件。';return;
  }
  const names=new Set(savedFoes.map(r=>r.name)),overwrite=rows.map(r=>r.name.trim()).filter(n=>names.has(n));
  if(!$('foeLibrary').open||!confirm(`导入 ${rows.length} 支敌队？${overwrite.length?`将覆盖 ${overwrite.length} 支同名队伍：${overwrite.slice(0,3).join('、')}${overwrite.length>3?'…':''}。`:''}其他存档不变。`))return;
  if(await requestFoes('merge',{savedFoes:rows,overwrite})){
   $('foeSearch').value='';listFoes();hint.textContent=`已导入 ${rows.length} 支敌队，覆盖 ${overwrite.length} 支同名队伍。`;
  }
 };
 $('foeList').onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.loadFoe!==undefined)return loadFoe(+b.dataset.loadFoe);
  if(b.dataset.exportFoe!==undefined)return exportFoes([savedFoes[+b.dataset.exportFoe]]);
  const saved=savedFoes[+b.dataset.deleteFoe];
  if(saved&&confirm(`删除敌队「${saved.name}」？当前演练队伍不会改变。`)&&await requestFoes('delete',{name:saved.name})){
   listFoes();$('foeSaveHint').textContent=`已删除「${saved.name}」。`;
  }
 };
 function moraleRule(value){
  const n=Number.isInteger(value)&&value>=0&&value<=100?value:100;
  const penalty=n>=80?0:n>=40?25:50;
  const name=penalty===0?'战意高昂':penalty===25?'战意衰弱':'战意溃散';
  const effect=penalty?`队伍伤害降低${penalty}%，治疗效果降低${penalty}%。`:'队伍伤害和治疗效果不受影响。';
  return {n,name,penalty,scale:1-penalty/100,text:`${name}(战意值${n})，${effect}`};
 }
 function moraleField(key,value,label){
  const m=moraleRule(value);
  return `<label class="moraleField">战意 <input type="number" data-morale="${key}" aria-label="${label}战意" min="0" max="100" step="1" required value="${m.n}"><small data-penalty="${m.penalty}">${m.name} · 伤害和治疗${m.penalty?' −'+m.penalty+'%':'不变'}</small></label>`;
 }
 // Keep the editable enemy intact when selecting a read-only NPC template.
 let guards=null,loadingGuards=null,guardLimit=40,guardTarget=state;
 document.body.insertAdjacentHTML('beforeend',`<dialog id="guardDialog" aria-labelledby="guardTitle">
 <div class="top"><h3 id="guardTitle">NPC 库 · 选择敌队</h3><button id="closeGuard">关闭</button></div>
 <div class="guardFilters"><input id="guardQuery" type="search" aria-label="查找守军" placeholder="武将、宝物、战法或编号"><select id="guardType" aria-label="守军类型"></select><select id="landLevel" aria-label="资源地等级"></select><button id="clearGuards">重置</button></div>
 <p id="guardStatus" role="status"></p><div id="guardList"></div></dialog>`);
 function guardLabel(t){return `${t.land.length?t.land.join('/')+' 级地 · ':''}${t.name} #${t.id}`}
 function npcTitle(n){return `${guardLabel(n)} · ${n.units.map(u=>u.name).join('、')}`}
 function guardSquad(t){return {...t,units:t.members.map(m=>({...guards.units[m.npcId],slot:m.slot}))}}
 function population(t){return t.units.reduce((n,u)=>n+u.hp,0)}
 function filterGuards(reset=true){
  if(!guards)return;
  const kind=$('guardType').value,level=+$('landLevel').value,terms=normalize($('guardQuery').value.trim()).split(/[\s，、,]+/).filter(Boolean);
  const list=Object.values(guards.teams).filter(t=>(!level||t.land.includes(level))&&(!kind||(kind==='land'?t.land.length:kind===t.name))&&terms.every(w=>t.search.includes(w)));
  if(reset){guardLimit=40;$('guardList').scrollTop=0}
  $('guardStatus').textContent=`匹配 ${list.length} / ${Object.keys(guards.teams).length} 支队伍 · ${Object.keys(guards.units).length.toLocaleString('zh-CN')} 条 NPC 属性`;
  $('guardList').innerHTML=list.slice(0,guardLimit).map(t=>{
   const n=guardSquad(t);
   return `<button class="guardChoice" data-npc="${t.id}" aria-pressed="${guardTarget.npc?.id===t.id}"><span><b>${esc(guardLabel(t))}</b><small>${t.level} 级 · ${esc(armyRules.troops[t.troop]?.name||'特殊兵种')} · ${esc(armyRules.shapes[t.shape].name)} · ${population(n)} 兵</small></span><span>${n.units.map(u=>`<span>${img(byHero.get(u.id)?.face,u.name||'守军','npcFace')}${esc(u.name)}</span>`).join('')}</span></button>`;
  }).join('')+(list.length>guardLimit?'<button id="moreGuards">显示更多</button>':list.length?'':'<p>未找到队伍，请更换关键词或重置筛选。</p>');
 }
 async function openGuards(target){
  guardTarget=target;
  $('guardDialog').showModal();$('guardStatus').textContent='正在读取 NPC 库…';
  try{
   if(!guards){
    loadingGuards??=fetch('/api/npc-guards').then(r=>{if(!r.ok)throw Error();return r.json()});
    guards=await loadingGuards;
    const all=Object.values(guards.teams);
    for(const t of all){
     const n=guardSquad(t);
     t.search=[t.id,t.name,armyRules.troops[t.troop]?.name,armyRules.shapes[t.shape].name,...n.units.flatMap(u=>[u.name,u.npcId,u.innateName,...u.items.map(x=>x.name),...u.tactics.map(x=>x.name)])].join(' ');
    }
    $('guardType').innerHTML=opt('','全部类型')+opt('land','资源地守军')+[...new Set(all.filter(t=>!t.land.length).map(t=>t.name))].map(n=>opt(n,n)).join('');
    $('landLevel').innerHTML=opt(0,'全部地块等级')+[...new Set(all.flatMap(t=>t.land))].sort((a,b)=>a-b).map(l=>opt(l,l+' 级地')).join('');
   }
   filterGuards();
  }catch{guards=loadingGuards=null;$('guardStatus').textContent='NPC 库加载失败，请关闭后重试。'}
 }
 $('pickNpc').onclick=()=>openGuards(editingFoe());$('closeGuard').onclick=()=>$('guardDialog').close();
 $('guardType').onchange=()=>{if($('guardType').value!=='land')$('landLevel').value='0';filterGuards()};
 $('landLevel').onchange=()=>{if(+$('landLevel').value)$('guardType').value='land';filterGuards()};
 $('guardQuery').oninput=()=>filterGuards();
 $('clearGuards').onclick=()=>{$('guardQuery').value=$('guardType').value='';$('landLevel').value='0';filterGuards()};
 $('guardList').onclick=e=>{
  if(e.target.id==='moreGuards'){guardLimit+=40;filterGuards(false);return}
  const b=e.target.closest('[data-npc]');if(!b)return;
  const {search,...selected}=guardSquad(guards.teams[b.dataset.npc]);guardTarget.npc=selected;
  $('guardDialog').close();save();render();if(comparison&&!board.hidden)drawComparison();
 };
 // A resource-land guard always uses its catalog stats, even with stale draft data.
 const isLandGuard=n=>!!n?.land?.length;
 function openingBonuses(pool,ids,family){
  const match=ids.filter(id=>id&&byHero.get(id)?.arms.includes(family)).length;
  const level=match===3?pool.research?.[family]||0:0;
  return {tech:statBonuses(pool),totems:totemLevels(pool),match,research:armyRules.arms[family]?.rates[level]||0};
 }
 function guardUnits(n=state.npc,speed=state.npcSpeed,morale=state.morale.foe){
  const shape=armyRules.shapes[n.shape],arm=armyRules.troops[n.troop]?.arm||0;
  const camps=n.units.map(u=>byHero.get(u.id)?.camp||'NPC'+u.npcId);
  const bonuses=isLandGuard(n)?{landGuard:true}:openingBonuses(n,n.units.map(u=>u.id),arm);
  return n.units.map(u=>{
   const j=u.slot-1,h=byHero.get(u.id),cell=shape.defaultEyes[j],front=cell<=3,[row,bonus]=shape.rows[j];
   const same=!!h?.arms.includes(arm),camp=h?.camp||'NPC'+u.npcId,sameCamp=camps.filter(c=>c===camp).length;
   const campRate=sameCamp===3?10:sameCamp===2?3:0,speedBonus=same&&speed!==false;
   const statSteps=statStages(u.stats,{campRate,troopMatch:speedBonus,family:arm,...bonuses});
   const stats=statSteps.final;
   const lv=h?.mainSkill.id===u.innate?h.byQuality[0].skillLevels[u.innateLevel-1]:null;
   const first={name:u.innateName,level:u.innateLevel,type:lv?h.mainSkill.type:null,desc:lv?.description||'',chance:lv?.chancePct||0,params:lv?.parameters||[]};
   return {side:1,j,id:u.id,npcId:u.npcId,name:u.name,camp,face:h?.face,arm,troop:n.troop,row,bonus,slot:j,cell,front,same,stats,campRate,sameCamp,statSteps,baseSpeed:u.stats[3],speedBonus,
    opening:{level:u.level??n.level,formation:shape.name,npc:true,guardName:n.name,morale,...bonuses},cost:h?.cost,
    tactics:(u.tactics||[]).map(t=>t.id),skills:[first,...u.items.map(t=>free(t.id,t.level))],x:(cell-1)%3,y:front?5:6,hp:u.hp,max:u.hp,shield:0,out:pct(bonus.replaceAll('+',''),'增伤'),guard:pct(bonus.replaceAll('+',''),'免伤'),
    normal:0,damage:0,heals:0,received:0,blocked:0,dodge:0,combo:0,resist:0,charge:false,disarm:0,silence:0,ready:{}};
  });
 }
 function guardPreview(entry){
  const n=entry.npc,squad=foeUnits(entry);
  return `<div class="guardMeta"><strong>${esc(guardLabel(n))}</strong><small>${n.level} 级 · ${esc(armyRules.troops[n.troop]?.name||'特殊兵种 '+n.troop)} · ${armyRules.shapes[n.shape].name} · 总兵力 ${population(n)}</small><button id="customFoe">返回自定义敌队</button></div>`+
   `<label class="guardSpeed"><input type="checkbox" id="npcSpeed" ${entry.npcSpeed!==false?'checked':''}> 匹配兵系的先攻 +10% 试算</label>`+
   n.units.map((u,k)=>{const a=squad[k];return `<article class="guardPerson"><div class="duelPerson">${img(a.face,u.name||'守军','duelFace')}<div><h4>${esc(u.name)} · ${u.level} 级 · ${u.star} 星</h4><small>${eyeNames[a.cell-1]} · ${a.bonus} · NPC ${u.npcId}</small></div><b>${u.hp} 兵</b></div>
   <p>${statNames.map((name,i)=>`${name} ${u.stats[i]}${a.stats[i]!==u.stats[i]?` → <b>${a.stats[i]}</b>`:''}`).join('　')}</p>
   <small>宝物：${[esc(u.innateName)+' '+u.innateLevel+' 级',...u.items.map(x=>esc(x.name)+' '+x.level+' 级')].join(' / ')}</small><small>战法：${u.tactics.map(x=>esc(x.name)).join(' / ')||'无'}</small></article>`}).join('')+
   `<p class="duelLimit">箭头后为开战属性，含阵营和匹配先攻加成。${isLandGuard(n)?'资源地守军不计技术和建筑加成。':'本队技术与建筑可在上方单独设置。'}</p>`;
 }
 const skill=(h,q,level)=>{const lv=q.skillLevels[level-1]??q.skillLevels.at(-1);return {name:h.mainSkill.name,level:lv?.level,type:h.mainSkill.type,desc:lv?.description||'',chance:lv?.chancePct||0,params:lv?.parameters||[]}};
 function personalItemName(t,pool=poolState){
  const q=pool.treasureQuality?.[t.id];
  return t.name+(q===4?'·橙':q===3&&t.grade==='蓝'?'·紫':'');
 }
 function free(id,level,pool=null){
  const t=byItem.get(id),lv=pool?personalTreasureLevel(id,level,pool):treasureLevels[id]?.[level-1];
  if(!t||!lv)return null;
  return {id,level,stars:lv.stars,name:pool?personalItemName(t,pool):t.name,type:t.type,desc:lv.effect,chance:lv.chance,params:[]};
 }
 const pct=(s,k)=>Number(s.match(new RegExp(k+'(?:增加|提高|减少|降低)?([0-9.]+)%'))?.[1]||0)/100;
 const statNames=['武力','智力','统率','先攻'];
 const statTechNames=Object.fromEntries(Object.values(armyRules.statTech||{}).map(r=>[r.stat,r.name]));
 const roundStat=v=>Math.round(v*100)/100;
 function statStages(base,{campRate=0,troopMatch=false,tech={},research=0,family=0}={}){
  // All flat bonuses share one base; percentages on the same stat add together.
  const bowBonus=research===10&&family===4?10:0;
  const fixed=base.map((value,i)=>value+(tech[statNames[i]]||0)+(i<3?bowBonus:0));
  const rates=base.map((_,i)=>campRate+(i===3?(troopMatch?10:0):research));
  const final=fixed.map((value,i)=>roundStat(value*(100+rates[i])/100));
  return {base,fixed,rates,final,bowBonus};
 }
 function units(team,side,variant=null,armyIndex=state.ally,customHP=null,morale=variant?variant.morale:state.morale[side?'foe':armyIndex]){
  const shape=armyRules.shapes[team.shape||15501],family=armyRules.troops[team.troop]?.arm||0;
  const pool=team.config||poolState,peak=peakLevel(pool);
  const bonuses=openingBonuses(pool,team.members,family);
  const camps=team.members.filter(Boolean).map(id=>byHero.get(id)?.camp);
  const opening={level:team.level,formation:shape.name,morale,...bonuses};
  const entries=[];
  team.members.forEach((id,j)=>{
   if(!id)return;
   const h=byHero.get(id),b=training(h,pool),q=trainedQuality(h,b);
   const loadout=variant?.slots[j];
   const {slot,cell,row,bonus,label}=formationSpot(team,j),front=cell<=3,same=h.arms.includes(family);
   const sameCamp=camps.filter(c=>c===h.camp).length;
   const campRate=sameCamp===3?10:sameCamp===2?3:0;
   const baseStats=q.stats.map(([k,v,g],i)=>{
    const gear=peak<30?0:loadout?['weapon','mount'].reduce((sum,kind)=>sum+(poolState.kitLibrary[loadout[kind]]?.piece.stats[k]||0),0)/100:(kitAmount(id,'weapon',k,pool)+kitAmount(id,'mount',k,pool))/100;
    return v+g*(team.level-1)+b.points[i]+gear;
   });
   const steps=statStages(baseStats,{campRate,troopMatch:same,family,...bonuses});
   const stats=steps.final;
   const hp=variant?comparison.hp:(customHP?customHP[j]:state.individual[`${side}:${armyIndex}:${j}`])??state.hp;
   const skills=[skill(h,q,b.innateLevel),...(loadout?loadout.items:gearPair(id,pool)).map((n,k)=>n&&peak>=(k?20:5)?free(n,pool.items[n],pool):null)];
   const tactics=(pool.tacticSlots?.[id]||[]).filter((n,k)=>n&&peak>=skillUnlock[k]);
   entries.push({side,j,id,name:h.name,camp:h.camp,face:h.face,cost:q.cost,arm:family,troop:team.troop,row,bonus,slot,cell,front,same,skills,tactics,stats,opening,campRate,sameCamp,statSteps:steps,baseSpeed:baseStats[3],speedBonus:same,
    positionLabel:label,x:(cell-1)%3,y:side?(front?5:6):(front?1:0),hp,max:hp,shield:0,out:pct(bonus.replaceAll('+',''),'增伤'),guard:pct(bonus.replaceAll('+',''),'免伤'),
    normal:0,damage:0,heals:0,received:0,blocked:0,dodge:0,combo:0,resist:0,charge:false,disarm:0,silence:0,ready:{}});
  });
  if(!variant)for(const u of entries){
   if(!u.skills.some(s=>s?.id===11014))continue;
   const value=state.observed?.[sealRateKey(u,(side?'foe':'ally')+armyIndex)];
   if(Number.isFinite(value)&&value>0&&value<=100)u.observed={seal:value/100};
  }
  return entries;
 }
 function foeUnits(entry){
  const morale=foeMorale(entry);
  return entry.npc?guardUnits(entry.npc,entry.npcSpeed??true,morale):units(entry.enemy,1,null,entry===state?0:relay.enemies.indexOf(entry)+1,entry===state?null:entry.hp,morale);
 }
 // Keep observed rates local to this browser, lineup, skill and opening stats.
 function sealRateKey(u,teamKey){
  const s=u.skills.find(x=>x?.id===11014);
  return [teamKey,u.id,'seal',s.level,s.stars||0,...u.stats,...u.tactics].join(':');
 }
 function rateFields(u){
  if(!u.skills.some(s=>s?.id===11014))return '';
  const rate=u.observed?.seal;
  return `<details class="sealRates"><summary>战报校准${rate?' · 已使用实测值':''}</summary><label>镇军印 · 未衰减免伤<input data-rate="seal" type="number" step="0.01" min="0.01" max="100" placeholder="估算" value="${rate?roundStat(rate*100):''}">%</label><small>填战报实际加成，已含统率、星级和战法修正。留空恢复估算，仅本机使用。</small></details>`;
 }
 // An ally uses the same personal editors as the team list. Only enemies own a draft.
 const decks=[];
 function showDeck(away){
  const index=editingAlly(),entry=editingFoe(),tab=away?foeTab:allyTab;
  const team=away?entry.enemy:allyTeam(index),teamIndex=away?tab:index;
  const box=$(away?'foePreview':'allyPreview'),pool=team.config||poolState;
  if(away)pool.prefix='foe';
  const members=away?foeUnits(entry):units(team,0,null,index);
  const draft={team,away,teamIndex,title:`${away?'敌':'我'}方第 ${tab+1} 队`,levelId:away?'foeLevel':'allyLevel',
   actions:away?'<small>演练副本</small>':`<small>同步「我的」第 ${index+1} 队</small>`,
   footer(j){
    const u=members.find(x=>x.j===j);
    return `<div class="draftStats">${u.stats.map((v,k)=>statNames[k][0]+' '+Math.floor(v)).join(' · ')}</div>${rateFields(u)}<div class="draftFoot"><button type="button" data-replace>换将</button><label>兵力 <input data-hp="${+away}" type="number" min="1" max="50000" value="${u.max}"></label></div>`;
   }
  };
  if(away){
   draft.recruit=(j,id)=>switchMember(draft,j,id);
   draft.commit=(next=team)=>{entry.enemy=next;save();render();return true};
  }
  const editor=away?draft:null;
  decks[+away]=draft;
  const expanded=box.querySelector('.formationInfo')?.open;
  box.innerHTML=teamDeck(team,teamIndex,draft);
  box.querySelector('.armySummary').insertAdjacentHTML('beforeend',tacitBadge(team,teamIndex));
  box.querySelector('.formationInfo').open=!!expanded;
  for(const el of box.querySelectorAll('[data-deck-innate] select'))el.removeAttribute('title');
  box.onchange=e=>{
   const x=e.target,d=x.dataset,v=+x.value;
   if(d.hp!==undefined)return;
   e.stopPropagation();
   if(d.rate==='seal'){
    if(!x.reportValidity())return;
    const j=+x.closest('[data-duel-slot]').dataset.duelSlot,u=members.find(v=>v.j===j);
    const key=sealRateKey(u,away?'foe'+tab:'ally'+index);
    state.observed??={};if(x.value==='')delete state.observed[key];else state.observed[key]=v;
    save();render();box.querySelector(`[data-duel-slot="${j}"] .sealRates`).open=true;return;
   }
   if(!away)return changePersonalDeckField(x,index);
   if(x.id===draft.levelId){
    if(!x.checkValidity()||!Number.isInteger(v)||!v){notice('队伍等级请输入 1～50 的整数',true);render();return}
    const peak=Math.max(v,pool.otherPeak||1);
    for(const id of team.members.filter(Boolean)){
     const h=byHero.get(id),b=training(h,pool);
     if(spent(b)>budget(h,b,peak)){notice(`${h.name} 加点超出上限，请先收回部分加点`,true);render();return}
    }
    team.level=v;pool.peak=peak;
   }else if(!editDraftField(draft,x))return;
   draft.commit();
  };
  box.onclick=e=>{
   const button=e.target.closest('button');if(!button)return;
   const d=button.dataset,j=+button.closest('[data-duel-slot]')?.dataset.duelSlot;
   if(d.pickTroop!==undefined)openTroops(teamIndex,null,editor);
   else if(d.layout!==undefined)editLayout(teamIndex,editor);
   else if(d.bonus)showBonuses(teamIndex,d.bonus,editor);
   else if(d.tacitTeam!==undefined)openTacit(teamIndex,editor);
   else if(d.heroStar)changeHeroStar(button,editor);
   else if(d.viewHero||d.trainPoints)openTraining(byHero.get(+(d.viewHero||d.trainPoints)),button,editor);
   else if(d.leave){if(!away)return assignHeroes([+d.leave],-1);team.members[j]=null;draft.commit()}
   else if(d.join!==undefined||d.replace!==undefined)openJoin(teamIndex,j,editor);
   else if(d.wear)openWear(+d.wear,+d.index,editor);
   else if(d.scanKit)window.scanHeroKit(+d.scanKit,editor);
   else if(d.kit)chooseKit(+d.owner,d.kit,editor);
   else if(d.treasureStars){if(!away)return changeTreasureStars(button);editDraftField(draft,button);draft.commit()}
  };
 }
 function switchMember(draft,j,id){
  if(!draft.away)return placeHero(id,draft.teamIndex,j);
  const t=draft.team,prev=t.members.indexOf(id);
  if(prev>=0)t.members[prev]=t.members[j];
  t.members[j]=id;draft.commit();
 }
 for(const [i,box] of [$('allyPreview'),$('foePreview')].entries()){
  setupTacticSearch(box);setupDeckArt(box);setupDeckTreasureTip(box,()=>i?decks[i].team.config:poolState);
  let drag;
  box.ondragstart=e=>{if(e.target.closest('[data-view-hero]'))e.preventDefault()};
  box.onpointerdown=e=>{
   const btn=e.target.closest('[data-view-hero]');if(!btn||e.button||!e.isPrimary)return;
   drag={btn,x:e.clientX,y:e.clientY,id:e.pointerId};btn.setPointerCapture(e.pointerId);
  };
  box.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   if(!drag.moving&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
   drag.moving=true;
   drag.target?.classList.remove('dropHere');
   const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-duel-slot]');
   drag.target=slot&&box.contains(slot)?slot:null;drag.target?.classList.add('dropHere');
  };
  box.onpointercancel=()=>{drag?.target?.classList.remove('dropHere');drag=null};
  box.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   box.onpointermove(e);
   const {target,btn}=drag;box.onpointercancel();
   if(target&&!target.contains(btn))switchMember(decks[i],+target.dataset.duelSlot,+btn.dataset.viewHero);
  };
 }
 function foeBonusPool(entry){return entry.npc||entry.enemy.config}
 function renderFoeBonuses(entry){
  $('foeBonuses').hidden=isLandGuard(entry.npc);
  if($('foeBonuses').hidden){$('foeBonusFields').replaceChildren();return}
  const pool=foeBonusPool(entry),team=entry.npc||entry.enemy;
  const family=armyRules.troops[team.troop]?.arm,rule=armyRules.arms[family];
  const {tech,match,research,totems}=openingBonuses(pool,entry.npc?team.units.map(u=>u.id):team.members,family);
  const familyText=!rule?'未选兵种':research?`${rule.tech} +${research}%`:`${rule.tech} · ${match<3?`匹配 ${match}/3`:'未研究'}`;
  const flat=Object.entries(tech).filter(([,n])=>n).map(([name,n])=>`${name} +${n}`);
  const buildings=Object.entries(totems).filter(([,n])=>n).map(([camp,n])=>`${camp} ${n}级`);
  $('foeBonusSummary').textContent=[flat.join('、')||'未研究属性科技',familyText,buildings.length?'图腾 '+buildings.join('、'):'未建造图腾'].join('　');
  $('foeBonusScope').textContent=`仅作用于敌方第 ${foeTab+1} 队，随敌队保存。`;
  $('clearFoeTech').disabled=!Object.values(pool.research||{}).some(Boolean);
  $('foeBonusFields').innerHTML=statTechPanel(pool)+`<b>兵系科技</b><small>三名武将均匹配当前兵系时生效。${esc(familyText)}</small>${familyTechFields(pool)}
   <b>建筑加成 · 阵营图腾</b><small>按交手的我方武将阵营，分别计算敌队的增伤和减伤。</small>${totemFields(totems)}`;
 }
 function setFoeResearch(levels){
  const entry=editingFoe();if(isLandGuard(entry.npc))return;
  foeBonusPool(entry).research={...levels};save();render();
  if(comparison)drawComparison();
 }
 $('copyFoeTech').onclick=()=>setFoeResearch(poolState.research);
 $('clearFoeTech').onclick=()=>setFoeResearch({});
 $('foeBonusFields').onchange=e=>{
  e.stopPropagation();const field=e.target,key=field.dataset.research,value=+field.value;
  const limit=armyRules.statTech?.[key]?.maxLv??armyRules.arms[key]?.maxLv??(totemCamps.some(c=>'totem'+c===key)?10:-1);
  if(!Number.isInteger(value)||value<0||value>limit)return;
  setFoeResearch({...foeBonusPool(editingFoe()).research,[key]:value});
  $('foeBonusFields').querySelector(`[data-research="${key}"]`)?.focus?.({preventScroll:true});
 };
 function renderFoeOptions(){
  const savedOptions=savedFoes.map((s,i)=>opt('saved'+i,s.name)).join('');
  $('foePreset').innerHTML=opt('','套用敌方模板')+(savedOptions?`<optgroup label="已保存敌队">${savedOptions}</optgroup>`:'')+presets.map(([name],i)=>opt(i,name)).join('')+poolState.teams.map((t,i)=>t.members.some(Boolean)?opt('copy'+i,`复制我的第 ${i+1} 队 · ${names(t)}`):'').join('');
 }
 function render(keepReport=false){
  if(relay.ally===state.ally||!poolState.teams[relay.ally])relay.ally=-1;
  if(relay.ally<0)allyTab=0;
  foeTab=Math.min(foeTab,relay.enemies.length);
  const index=editingAlly(),entry=editingFoe();
  $('allyIndex').innerHTML=teamChoices();$('allyIndex').value=index;
  renderFoeOptions();foeControls();
  $('drillHP').value=state.hp;$('drillSeed').value=state.seed;
  $('allyMorale').innerHTML=moraleField(index,state.morale[index],`我方第 ${allyTab+1} 队`);
  $('foeMorale').innerHTML=moraleField('foe',foeMorale(entry),`敌方第 ${foeTab+1} 队`);
  renderFoeBonuses(entry);
  showDeck(false);
  if(entry.npc){
   $('foePreview').onchange=$('foePreview').onclick=null;
   $('foePreview').innerHTML=guardPreview(entry);
   $('customFoe').onclick=()=>{delete entry.npc;save();render()};
  }else{
   showDeck(true);
  }
  renderRelay();
  if(keepReport)return;
  const empty=!own().members.some(Boolean)?1:relay.ally>=0&&!allyTeam(relay.ally).members.some(Boolean)?2:0;
  const missing=[state,...relay.enemies].findIndex(e=>!e.npc&&!e.enemy.members.some(Boolean));
  $('fightBatch').disabled=$('fightNow').disabled=!!empty||missing>=0;$('drillReport').replaceChildren();
  $('drillMessage').textContent=empty?`我方第 ${empty} 队为空，请选择或上阵武将。`:missing>=0?`敌方第 ${missing+1} 队为空，请选择或上阵武将。`:'我方配置与「我的」同步。演练兵力、战意和敌方配置独立保存。';
 }
 function teamTabs(labels,active){
  if(labels.length<2)return '';
  return labels.map((name,i)=>`<button type="button" data-team="${i}" aria-pressed="${i===active}">第 ${i+1} 队<small>${esc(name)}</small></button>`).join('')+
   (active?`<button type="button" class="relayRemove" data-remove="${active}">移除第 ${active+1} 队</button>`:'');
 }
 function renderRelay(){
  const allies=[names(own())];
  if(relay.ally>=0)allies.push(names(allyTeam(relay.ally)));
  $('allyTabs').innerHTML=teamTabs(allies,allyTab);
  $('foeTabs').innerHTML=teamTabs([state,...relay.enemies].map(e=>e.npc?guardLabel(e.npc):names(e.enemy)),foeTab);
  $('relayAddAlly').disabled=relay.ally>=0;
  $('relayAdd').disabled=relay.enemies.length>=2;
  $('relayAddAlly').textContent=$('relayAddAlly').disabled?'已满 2 队':'＋ 增加接战队伍';
  $('relayAdd').textContent=$('relayAdd').disabled?'已满 3 队':'＋ 增加接战队伍';
  $('relayRule').value=relay.mode;$('relayLimitLabel').hidden=relay.mode!=='timeout';
  $('relayLimit').value=relay.limit;$('relayDeath').value=relay.death;
 }
 function relayChanged(){save();render()}
 $('relayAddAlly').onclick=()=>{
  if(relay.ally<0){
   let next=poolState.teams.findIndex((t,i)=>i!==state.ally&&allyTeam(i).members.some(Boolean));
   if(next<0)next=poolState.teams.findIndex((_,i)=>i!==state.ally);
   if(next<0){notice('请先在「我的」中编排另一支队伍',true);return}
   relay.ally=next;
  }
  allyTab=1;relayChanged();
 };
 $('relayAdd').onclick=()=>{
  if(relay.enemies.length>=2)return;
  relay.enemies.push({enemy:buildEnemy(0),hp:[],morale:100});
  foeTab=relay.enemies.length;relayChanged();
 };
 function selectTeam(e,away){
  const button=e.target.closest('button');if(!button)return;
  if(button.dataset.team!==undefined){
   if(away)foeTab=+button.dataset.team;else allyTab=+button.dataset.team;
   render(true);return;
  }
  if(away)relay.enemies.splice(+button.dataset.remove-1,1);else relay.ally=-1;
  relayChanged();
 }
 $('allyTabs').onclick=e=>selectTeam(e,false);
 $('foeTabs').onclick=e=>selectTeam(e,true);
 function change(e){
  const x=e.target,v=+x.value,entry=editingFoe(),j=+x.closest('[data-duel-slot]')?.dataset.duelSlot;
  if(x.type==='number'&&(!x.value||!x.checkValidity()||!Number.isInteger(v))){notice('请填写范围内的整数',true);render();return}
  if(x.dataset.morale!==undefined){
   const key=x.dataset.morale;
   if(key==='foe'&&foeTab)entry.morale=v;
   else state.morale[key]=v;
  }else if(x.id==='relayRule')relay.mode=x.value;
  else if(x.id==='relayLimit'||x.id==='relayDeath')relay[x.id==='relayLimit'?'limit':'death']=v;
  else if(x.id==='npcSpeed')entry.npcSpeed=x.checked;
  else if(x.id==='allyIndex'){if(allyTab)relay.ally=v;else state.ally=v}
  else if(x.id==='foePreset'){
   if(!x.value)return;
   if(x.value.startsWith('saved'))return loadFoe(+x.value.slice(5));
   delete entry.npc;
   if(x.value.startsWith('copy')){
    entry.enemy=restoreEnemy(copySquad(+x.value.slice(4)));
   }else entry.enemy=buildEnemy(v);
   if(foeTab)entry.hp=[];else for(let k=0;k<3;k++)delete state.individual[`1:0:${k}`];
  }
  else if(x.id==='drillHP'){state.hp=v;state.individual={};for(const other of relay.enemies)other.hp=[]}
  else if(x.id==='drillSeed')state.seed=v;
  else if(x.dataset.hp!==undefined){
   if(+x.dataset.hp&&foeTab)entry.hp[j]=v;
   else state.individual[+x.dataset.hp?`1:0:${j}`:`0:${editingAlly()}:${j}`]=v;
  }
  else return;
  save();render();
 }
 $('drill').onchange=change;
 let lastFightSeed=null;
 function nextFightSeed(){
  state.seed=1+(state.seed+Math.floor(Math.random()*999999998))%999999999;
  $('drillSeed').value=state.seed;
  save();
 }
 $('drillSeed').oninput=()=>{lastFightSeed=null};
 // A successful save may arrive after a new battle has already finished.
 window.syncDrillAlly=(keepReport=false)=>{if(!$('drill').hidden&&$('compareBoard').hidden)render(keepReport)};
 $('drillBack').onclick=()=>openMine('heroes');
 $('newSeed').onclick=()=>{nextFightSeed();lastFightSeed=null;render()};
 window.showDrill=()=>{
  setComparison(false);
  if(!own()?.members.some(Boolean))state.ally=Math.max(0,poolState.teams.findIndex((_,i)=>allyTeam(i).members.some(Boolean)));
  const refresh=$('drill').hidden||!foesReady;
  $('drill').hidden=false;render();if(refresh)return refreshFoes();
 };
 // APK combat rules 10060101012–16; numeric assumptions are shown in the UI.
 function troopAdvantage(u,v){
  if(u.troop===4002||v.troop===4002||!u.arm||!v.arm)return null;
  return u.arm%4+1===v.arm?1:v.arm%4+1===u.arm?-1:0;
 }
 function counterText(u,v){
  const advantage=troopAdvantage(u,v);
  if(advantage===null)return '本场不计兵种克制。';
  if(!advantage)return '双方兵种互不克制。';
  return advantage>0?`对${armName[v.arm]}队伍形成克制。`:`受到${armName[v.arm]}队伍克制。`;
 }
 // 两份满级青衿氅战报。合并两种显示值以减小一位小数的舍入误差，先剔除横槊赋诗。
 const cloakSamples=[
  {stat:312.8,boost:true,scale:(9.9+14.8)/((6+9)*1.2)},
  {stat:336.6,boost:false,scale:(8.6+12.9)/(6+9)}
 ];
 function cloakEstimate(highest,boost,level){
  const [low,high]=cloakSamples;
  const fraction=(highest-low.stat)/(high.stat-low.stat);
  // 未知官方公式；区间外延用相同斜率，倍率最低取基础值，明确标注外推。
  const scale=Math.max(1,low.scale+fraction*(high.scale-low.scale));
  const matched=level===10&&cloakSamples.some(s=>s.stat===highest&&s.boost===boost);
  const basis=matched?'战报样本':fraction<0||fraction>1?'超出样本区间，线性外推':'按两份战报线性估算';
  return {scale:scale*(boost?1.2:1),basis};
 }
 function battle(sides,seed){
  const all=sides.flat(),events=[],uncertain=new Set();let round=0,randomState=seed;
  for(const u of all){
   // 战前基础属性留在 statSteps，战法和宝物只改变本场的数值。
   u.stats=u.stats.slice();
   const source=(name,title=name)=>({name,title,count:0,damage:0,heals:0});
   u.actions=[...Array.from({length:3},(_,i)=>{
    const name=u.skills[i]?.name;
    return source(name||'空槽',`宝物${i+1}·${name||'空槽'}`);
   }),source('普通攻击','普攻'),source('连击'),source('骑兵冲锋'),source('反制冲锋')];
   u.recovered=u.evaded=u.resisted=0;
   u.morale=moraleRule(u.opening?.morale);
   u.crit=u.physCrit=u.magicCrit=u.critBonus=u.crits=u.tacticCount=0;
   u.physGuard=u.magicGuard=u.healingGiven=u.healingTaken=0;
   u.insight=u.convert=u.recruit=u.avoidUntil=0;u.convertAction=u.recruitAction=null;
   u.fan=u.id===10003&&u.skills[0]?.name==='麈尾扇'?{convert:0,magicCrit:0}:null;
   u.controlVulnerability=u.lowerIntBoost=u.magicBoost=u.innateBoost=0;
   u.preparationBoost=u.bladeReturn=0;u.elixirs=[];u.bladeSources=[];u.reflection=null;
   u.tactics??=[];u.temporary=[];
   u.banner=u.id===10305&&u.skills[0]?.name==='太平幡';
   u.stratagem=u.skills.findIndex(s=>s?.id===11017);
   u.inflicted={silence:0,disarm:0};u.suffered={silence:0,disarm:0};
  }
  // One activation can cause several hits or heals. Keep the same source for all of them.
  function activate(u,index,verb='触发',treasure=u.skills[index]){
   const action=u.actions[index];action.count++;
   if(index<3)log(`${label(u)} ${verb}【${action.name}】。`,treasure);
   return action;
  }
  function control(u,v,key){
   const name=key==='silence'?'失策':'怯战';
   v=negativeTarget(v,name);u.inflicted[key]++;v.suffered[key]++;v[key]=round+1;
   log(`${label(v)} 陷入${name}`);onNegative(u,v);
  }
  const rand=()=>((randomState=(Math.imul(randomState,1664525)+1013904223)>>>0)/4294967296);
  const alive=i=>sides[i].filter(x=>x.hp>0),label=x=>(x.side?'敌·':'我·')+x.name;
  const log=(text,treasure)=>{
   const event=events.at(-1);
   // 同名宝物的等级和品质可能不同，按日志行保留触发者的实际配置。
   if(treasure)(event.treasures??={})[event.lines.length]=treasure;
   event.lines.push(text);
  };
  // 子行与来源连续写入；即使目标在对面，也归到施加者的同一组。
  function logEffect(text,treasure){
   const event=events.at(-1);
   (event.effectLines??={})[event.lines.length]=true;
   log(text,treasure);
  }
  const record=()=>{events.at(-1).left=sides.map(a=>a.reduce((s,u)=>s+u.hp,0));events.at(-1).hp=all.map(u=>u.hp)};
  const fmt=n=>Number(n.toFixed(2));
  const percent=n=>fmt(n*100)+'%';
  const effectNames={crit:'暴击率',physCrit:'武力暴击率',magicCrit:'智力暴击率',critBonus:'暴击伤害',guard:'免伤',physGuard:'武力免伤',magicGuard:'智力免伤',out:'增伤',magicBoost:'智力增伤',combo:'连击率',dodge:'闪避率',basicBoost:'普攻系数',activeBoost:'主动宝物增伤',healingGiven:'施疗',healingTaken:'承疗',preparationBoost:'准备宝物发动概率',bladeReturn:'反刃'};
  Object.assign(effectNames,{convert:'兵力策反',recruit:'兵力招降',insight:'看破'});
  // APK 100201/100203: diminishing returns are separate. These are observed
  // endpoints, not a known breakpoint or an official function. Keep raw layers
  // so dispels and expiry can recompute the effective rate without drift.
  function guardValue(u,mental){
   const raw=u.guard+(mental?u.magicGuard:u.physGuard);
   const low=.393,high=.643,observed=.563;
   return raw<=low?raw:Math.min(.82,low+(raw-low)*(observed-low)/(high-low));
  }
  function effectValue(u,key){
   if(key==='physGuard'||key==='magicGuard')return guardValue(u,key==='magicGuard');
   return u[key]+(key==='basicBoost'?1:0);
  }
  function gain(u,key,amount,until=0){
   if(!amount)return;
   if(key==='guard'){
    gain(u,'physGuard',amount,until);gain(u,'magicGuard',amount,until);return;
   }
   const defense=key==='physGuard'||key==='magicGuard',before=effectValue(u,key)||0;
   u[key]=(u[key]||0)+amount;
   if(until)u.temporary.push({key,amount,until});
   const total=effectValue(u,key);
   const applied=defense?total-before:amount,attenuated=Math.abs(applied-amount)>1e-8;
   const trace=attenuated?'，原值 '+percent(before)+'，叠加衰减前变化 '+percent(Math.abs(amount))+'（试算）':key==='out'&&amount<0&&until?'，原增伤 '+percent(before):'';
   logEffect(`${label(u)} 的${effectNames[key]}${amount>0?'增加':'减少'}${percent(Math.abs(applied))}（${percent(total)}）${trace}${until?'，持续至第 '+until+' 回合结束':''}。`);
  }
  function changeStat(u,index,amount){
   const delta=fmt(amount);
   if(!delta)return;
   u.stats[index]=fmt(u.stats[index]+delta);
   logEffect(`${label(u)} 的${statNames[index]}${delta>0?'增加':'减少'}${Math.abs(delta)}（${u.stats[index]}）。`);
  }
  const rateKeys={增伤:'out',免伤:'guard',武力免伤:'physGuard',智力免伤:'magicGuard',暴击:'crit',暴击伤害:'critBonus',连击:'combo',闪避:'dodge',普攻系数:'basicBoost',施疗:'healingGiven',承疗:'healingTaken'};
  Object.assign(rateKeys,{兵力策反:'convert',兵力招降:'recruit',看破:'insight'});
  // 只匹配直接施加的战前条款。选人使用该战法生效时的属性，同值取队位靠前者。
  function openingDebuff(u,t){
   const m=t.effect?.match(/^(?:(武力|智力|统率|先攻)最(高|低)的|随机(两个)?)敌方部队(增伤|免伤)减少(\d+(?:\.\d+)?)%。$/);
   if(!m)return false;
   const [,stat,rank,two,kind,value]=m,foes=opponents(u);
   if(!foes.length)return false;
   let targets;
   if(stat){
    const index=statNames.indexOf(stat),direction=rank==='高'?-1:1;
    targets=foes.sort((a,b)=>direction*(a.stats[index]-b.stats[index])||a.j-b.j).slice(0,1);
   }else targets=sample(foes,two?2:1);
   tactic(u,t.name);
   for(const v of openingOrder)if(targets.includes(v))gain(v,rateKeys[kind],-Number(value)/100);
   return true;
  }
  // 只读取开头明确的常驻属性条款，不把后续回合、命中或概率条件当成战前加成。
  function openingBonus(u,text,trigger){
   if(!text)return false;
   const row=text.match(/^(?:处于|自身为)(前|后)排时，/);
   if(row){if(u.front!==(row[1]==='前'))return false;text=text.slice(row[0].length)}
   const convert=text.match(/^(智力|武力)增加，增加值为(武力|智力)的([\d.]+)%/);
   if(convert){
    trigger();changeStat(u,statNames.indexOf(convert[1]),u.stats[statNames.indexOf(convert[2])]*Number(convert[3])/100);
    return true;
   }
   let applied=false;
   for(const clause of text.split(/[，；。]/)){
    const m=clause.match(/^(我方全体部队|我方部队|友方部队|两个队友|自身)?的?(.+?)(增加|提高|减少|降低)(\d+(?:\.\d+)?)(点|%)(?:（受[^）]+影响）)?$/);
    if(!m)break;
    const [,scope,names,verb,value,unit]=m,amount=Number(value)*(/减少|降低/.test(verb)?-1:1);
    const targets=!scope||scope==='自身'?[u]:openingOrder.filter(v=>v.side===u.side&&(scope.startsWith('我方')||v!==u));
    const indices=names.split(/[、和]/).map(name=>statNames.indexOf(name));
    const key=rateKeys[names];
    if(!targets.length||(key?unit!=='%':indices.includes(-1)))break;
    if(!applied){trigger();applied=true}
    for(const v of targets){
     if(key)gain(v,key,amount/100);
     else for(const i of indices)changeStat(v,i,unit==='%'?v.stats[i]*amount/100:amount);
    }
   }
   return applied;
  }
  const param=(s,i,base)=>s?.params?.[i]!=null?parseFloat(s.params[i])/100:base;
  const roundCrit={14507:[0,'physCrit',.09,'二虎竞食'],14508:[0,'magicCrit',.09,'六韬三略'],14509:[0,'crit',.075,'十面埋伏'],14510:[1,'physCrit',.075,'一呼百应'],14511:[1,'magicCrit',.075,'七擒七纵'],14512:[1,'crit',.06,'九地之变']};
  function tactic(u,name){u.tacticCount++;log(`${label(u)} 触发战法【${name}】。`)}
  // APK 100008、100080–83、100100、101039。每场独立，避免把来源引用带入接战副本。
  const statuses=new Map(all.map(v=>[v,{dots:new Map(),erosion:[],sorcery:null}]));
  const yellow=sides.map(team=>team.length===3&&team.every(v=>byHero.get(v.id)?.tags?.includes('黄巾')));
  const dotTypes=['灼烧','中毒','溃逃','伤损'];
  const erosionOrder=[3,2,0,1];
  const checked=new Map(); // 奇策集：每个施加者对每名目标每回合只判定一次，失败也消耗机会。
  // 100023 避祸：仅转移负面状态，不转移伤害或同一技能的正向部分。
  function negativeTarget(v,kind){
   if(!round||v.avoidUntil<round)return v;
   const candidates=all.filter(x=>x!==v&&x.hp>0);
   if(!candidates.length)return v;
   const [target]=sample(candidates,1);
   logEffect(`${label(v)} 触发【避祸】，将【${kind}】转移给${label(target)}。`);
   return target;
  }
  const appliedThisRound=new Set();
  let roundOrder=[];
  function onNegative(source,target){
   if(!appliedThisRound.has(source)){
    appliedThisRound.add(source);
    for(const u of roundOrder){
     if(!u.hp||!u.fan)continue;
     const fan=u.skills[0],key=rand()<.5?'convert':'magicCrit';
     const amount=param(fan,key==='convert'?0:1,.1);
     logEffect(`${label(u)} 触发【${fan.name}】效果（${label(source)} 本回合首次施加负面状态）。`,fan);
     u.actions[0].count++;
     if(u.fan[key]>=6){logEffect(`${label(u)} 的${effectNames[key]}已满 6 层。`);continue}
     u.fan[key]++;u[key]+=amount;
     logEffect(`${label(u)} 的${effectNames[key]}增加${percent(amount)}（${percent(u[key])}）（${u.fan[key]} 层，每层 ${percent(amount)}）。`);
    }
   }
   if(source.side!==target.side)tryStratagem(source,target);
  }
  function erode(u,v,until){
   const layers=statuses.get(v).erosion,full=yellow[u.side],cap=full?3:1;
   const amount=5*(u.skills[0].level||10)*(full?0.5:1);
   if(layers.length<cap){
    layers.push({until,amount});
    for(const i of erosionOrder)changeStat(v,i,-amount);
   }else for(const i of erosionOrder)logEffect(`${label(v)} 的${statNames[i]}减少挂载失败（已满层）。`);
   logEffect(`${label(u)} 触发妖蚀效果（${layers.length}/${cap} 层）。`);
  }
  function tryStratagem(u,v){
   const i=u.stratagem;if(i<0)return;
   if(!checked.has(u))checked.set(u,new Set());
   const seen=checked.get(u);if(seen.has(v))return;
   seen.add(v);
   const s=u.skills[i],chance=Number(s.desc.match(/([\d.]+)%几率/)?.[1]??75);
   const tip={...s,desc:s.desc+'\n承疗减少按基础值试算，未计智力修正。'};
   if(rand()*100>=chance){logEffect(`${label(u)} 的【${s.name}】对${label(v)}触发失败。`,tip);return}
   const src=u.actions[i];src.count++;
   logEffect(`${label(u)} 的【${s.name}】触发成功。`,tip);
   applyNegative(u,v,'承疗减少',1,src,pct(s.desc,'承疗'));
   applyNegative(u,v,dotTypes[Math.floor(rand()*dotTypes.length)],1,src);
  }
  function applyNegative(u,v,kind,duration,source,amount=0){
   if(!v?.hp||!u.hp)return;
   v=negativeTarget(v,kind);
   const state=statuses.get(v),until=round+duration-1+Number(u.banner);
   if(u.banner)erode(u,v,until);
   if(kind==='承疗减少')gain(v,'healingTaken',-amount,until);
   else if(kind==='增伤减少')gain(v,'out',-amount,until);
   else if(kind==='免伤减少')gain(v,'guard',-amount,until);
   else if(kind==='妖术'){
    logEffect(`${label(u)} 为${label(v)}施加【妖术】效果，持续至第 ${until} 回合结束。`);
    if(state.sorcery){
     state.sorcery.until=Math.max(state.sorcery.until,until);
     logEffect(`${label(v)} 的【妖术】已存在，不重复转移属性。`);
    }else{
     const high=v.stats.indexOf(Math.max(...v.stats)),low=v.stats.lastIndexOf(Math.min(...v.stats));
     state.sorcery={high,low,until};
     changeStat(v,high,-60);changeStat(v,low,60);
    }
   }else{
    logEffect(`${label(u)} 为${label(v)}施加【${kind}】效果，持续至第 ${until} 回合结束。`);
    const old=state.dots.get(kind);
    if(old){
     logEffect(`${label(v)} 来自${label(old.u)}的【${kind}】效果失效（被替换）。`);
     state.dots.delete(kind);
    }
    state.dots.set(kind,{u,source,until});
   }
   onNegative(u,v);
  }
  function tickDamage(v){
   const state=statuses.get(v);
   for(const [kind,{u,source,until}] of state.dots){
    if(v.hp&&u.hp){
     const mental=kind==='灼烧'||kind==='中毒';
     const rate=.65*(u.tactics.includes(13305)?2.2:1);
     hit(u,v,rate,mental,source,false,kind);
    }
    if(until===round){state.dots.delete(kind);if(v.hp)log(`${label(v)} 的【${kind}】效果结束。`)}
   }
  }
  function expireStatuses(v){
   const state=statuses.get(v);
   if(state.sorcery?.until===round){
    const {high,low}=state.sorcery;state.sorcery=null;
    log(`${label(v)} 的【妖术】效果结束。`);changeStat(v,high,60);changeStat(v,low,-60);
   }
   const expired=state.erosion.filter(layer=>layer.until===round);
   if(expired.length){
    state.erosion=state.erosion.filter(layer=>layer.until>round);
    log(`${label(v)} 的【妖蚀】到期，剩余 ${state.erosion.length} 层。`);
    const restored=expired.reduce((n,layer)=>n+layer.amount,0);
    for(const i of erosionOrder)changeStat(v,i,restored);
   }
  }
  const seals=[];
  function startTactics(u){
   if(!u.hp)return;
   const team=alive(u.side),foes=alive(1-u.side),total=group=>group.reduce((n,x)=>n+x.hp,0);
   for(const id of u.tactics){
    const bonus=roundCrit[id];
    if(bonus&&round%2===bonus[0]){tactic(u,bonus[3]);gain(u,bonus[1],bonus[2],round)}
    if(id===12305&&round%2===0){
     const [v]=sample(foes.filter(x=>!statuses.get(x).sorcery),1);
     if(v){tactic(u,'驱雷役电');applyNegative(u,v,'妖术',1,null)}
    }
    if(id===12312){
     const count=all.filter(x=>x.hp&&statuses.get(x).sorcery).length;
     if(count){tactic(u,'祈禳之术');gain(u,'guard',count*.08,round)}
    }
    if(round===1&&id===12012){
     tactic(u,'积谷强兵');for(const v of foes)applyNegative(u,v,'增伤减少',2,null,.18);
    }
    if(round===1&&id===13304){
     const [target]=sample(team.filter(v=>v.front),1);
     if(target){
      tactic(u,'郿坞献计');
      for(const v of foes)changeStat(v,2,-5);
      changeStat(target,2,5*foes.length);
     }
    }
    if(id===12202){
     tactic(u,'投鞭断流');const a=total(team),b=total(foes);
     logEffect(`${label(u)} 本方总兵力低于对方判断${a<b?'成功，效果翻倍':'失败'}（${a} 对 ${b}）。`);
     for(const v of team)if(v!==u)gain(v,'crit',a<b?.20:.10,round);
    }
    if(id===12210){
     tactic(u,'陆拔山岳');
     for(const v of foes)if(statuses.get(v).dots.size)applyNegative(u,v,'免伤减少',1,null,.26);
     const cost=Math.round(u.hp*.06);u.hp-=cost;u.received+=cost;
     logEffect(`${label(u)} 损失兵力${cost}（${u.hp}）。`);
    }
   }
  }
  function startTreasures(u,list){
   if(!u.hp||round!==1)return;
   u.skills.forEach((s,i)=>{
    if(s?.id===11301){
     // 战前的常驻加成已计发动，首回合只触发第二段，不再加一次四维。
     log(`${label(u)} 触发【${s.name}】。`,s);
     const selected=sample(opponents(u),rand()<.5?2:3);
     for(const v of list)if(selected.includes(v)){
      applyNegative(u,v,'妖术',2,u.actions[i]);
      applyNegative(u,v,'中毒',2,u.actions[i]);
     }
     return;
    }
    if(s?.id!==11014)return;
    const [base,penalty,rate]=Array.from(s.desc.matchAll(/([\d.]+)%/g),m=>+m[1]/100);
    // 11014101 is affected by the wearer's leadership. Its curve is not
    // provided in skill_parameter_cfg. Never treat 25.4% as a universal value.
    const measured=u.observed?.seal;
    const scale=s.desc.includes('受统率影响')?cloakEstimate(u.stats[2],false,s.level).scale:1;
    const guard=measured??Math.round(base*scale*1000)/1000;
    const note=`统率 ${fmt(u.stats[2])}，基础免伤 ${percent(base)} → ${percent(guard)}（${measured?'战报校准':'借用青衿氅曲线试算'}）。武力和智力免伤分别计算叠加衰减；增伤固定减少 ${percent(penalty)}。`;
    const src=activate(u,i,'触发',{...s,desc:s.desc+'\n'+note});
    for(const v of alive(u.side)){
     gain(v,'guard',guard,2);
     applyNegative(u,v,'增伤减少',2,src,penalty);
    }
    seals.push({u,src,rate,treasure:s});
   });
  }
  function endEffects(list){
   if(round===2)for(const {u,src,rate,treasure} of seals)if(u.hp){
    log(`${label(u)}【${treasure.name}】回合结束治疗生效。`,treasure);
    for(const v of alive(u.side))heal(u,v,rate,src,2);
   }
   for(const v of list)tickDamage(v);
   for(const v of list){
    expireStatuses(v);
    if(v.avoidUntil===round){v.avoidUntil=0;log(`${label(v)} 的【避祸】和禁止援护效果结束。`)}
    for(const {key,amount,until} of v.temporary)if(until===round){
     v[key]-=amount;
     if(v.hp)log(`${label(v)} 的${effectNames[key]}临时效果结束（${percent(effectValue(v,key))}）。`);
    }
    v.temporary=v.temporary.filter(x=>x.until>round);
   }
  }
  const speed=u=>u.stats[3]+(u.bookSpeedUntil>=round?u.bookSpeed:0);
  const order=()=>{
   const queues=[0,1].map(i=>alive(i).sort((a,b)=>speed(b)-speed(a)||a.j-b.j));
   const arr=[],initiative=[];
   while(queues[0].length||queues[1].length){
    const a=queues[0][0],b=queues[1][0];
    let side=a?0:1,reason='对方已无待排序武将，按队内先攻顺序出手';
    if(a&&b){
     const delta=fmt(speed(a)-speed(b)),gap=Math.abs(delta);
     const duel=`${label(a)} ${fmt(speed(a))} 对 ${label(b)} ${fmt(speed(b))}，先攻差 ${gap}`;
     if(gap>40){side=delta>0?0:1;reason=duel+'，超过 40，高者必先手'}
     else{
      // Only the guaranteed cutoff is known. Keep a nonzero upset chance at exactly 40.
      const chance=.5+delta/82,roll=rand();side=roll<chance?0:1;
      reason=duel+`，我方先手概率 ${fmt(chance*100)}%（试算），抽值 ${fmt(roll*100)}%`;
     }
    }
    const u=queues[side].shift();arr.push(u);
    initiative.push({name:u.name,side,arm:u.arm,speed:fmt(speed(u)),reason});
   }
   events.at(-1).initiative=initiative;
   return arr;
  };
  const sample=(list,n)=>{const copy=[...list],out=[];while(n-->0&&copy.length)out.push(...copy.splice(Math.floor(rand()*copy.length),1));return out};
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const nearest=u=>alive(1-u.side).sort((a,b)=>Number(b.front)-Number(a.front)||distance(u,a)-distance(u,b))[0];
  const opponents=u=>alive(1-u.side);
  const controlled=v=>v.silence>=round||v.disarm>=round;
  function applyLoss(u,v,damage,source,dot=false){
   const shield=dot?0:Math.min(v.shield,damage);v.shield-=shield;
   const loss=Math.min(v.hp,Math.max(0,damage-shield));v.hp-=loss;u.damage+=loss;v.received+=loss;
   source.damage+=loss;v.blocked+=shield;
   return {loss,shield};
  }
  function remove(u,v,n,source,dot=''){
   if(!v?.hp||!u.hp||(u.banner&&!dot))return 0;
   const attackLevel=u.opening?.totems?.[v.camp]||0,defenseLevel=v.opening?.totems?.[u.camp]||0;
   const vulnerable=controlled(v)?v.controlVulnerability:0;
   const damage=Math.round(n*u.morale.scale*(1+attackLevel*.012)*(1-defenseLevel*.008)*(1+vulnerable));
   const {loss,shield}=applyLoss(u,v,damage,source,dot);
   log(`${label(u)} · ${source.title}${dot?'【'+dot+'】持续伤害':''} → ${label(v)} −${loss}${shield?'（盾甲吸收 '+shield+'）':''}${v.hp?'':'，击溃'}`);return loss;
  }
  function hit(u,v,rate,mental,source,basic=false,dot=''){
   if(!v?.hp||!u.hp||(u.banner&&!dot))return;
   if(!dot&&!basic&&v.resist){v.resist--;v.resisted++;log(`${label(v)} 抵御了${source.title}`);return}
   if(!dot&&rand()<v.dodge){v.evaded++;log(`${label(v)} 闪避了${source.title}`);return}
   const attack=u.stats[mental?1:0],def=mental?(v.stats[1]*.8+v.stats[2]*.2)*Math.max(0,1-u.insight):v.stats[2];
   const advantage=troopAdvantage(u,v);
   const counter=advantage===1?1.12:advantage===-1?0.88:1;
   const ratio=Math.min(2,Math.max(.3,(Math.max(0,attack)+60)/(Math.max(0,def)+60)));
   const critChance=u.crit+(mental?u.magicCrit:u.physCrit),critical=critChance>0&&rand()<critChance;
   const extra=critical?.5+u.critBonus:0;
   if(critical){u.crits++;log(`${label(u)} 触发${mental?'智力':'武力'}暴击，增伤增加${percent(extra)}。`)}
   const slowGuard=v.slowGuard&&speed(u)<speed(v)?v.slowGuard:0;
   const activeBoost=!dot&&u.activeBoost&&u.skills[u.actions.indexOf(source)]?.type==='主动'?u.activeBoost:0;
   // 条件增伤按命中时的智力、伤害类型和实际来源判断，不改变面板增伤。
   const tacticBoost=(u.stats[1]>v.stats[1]?u.lowerIntBoost:0)+(mental?u.magicBoost:0)+(source===u.actions[0]?u.innateBoost:0);
   const n=(85+Math.sqrt(u.hp)*3.1+attack*.62)*rate*ratio*counter*Math.max(0,1+u.out+extra+activeBoost+tacticBoost)*Math.max(.18,1-guardValue(v,mental))*(1-slowGuard)*(.95+rand()*.1);
   const dealt=remove(u,v,n,source,dot);if(basic)u.normal+=dealt;
   const recovery=mental?u.convert:u.recruit;
   if(dealt&&recovery>0&&u.hp<u.max){
    const restored=Math.min(u.max-u.hp,Math.round(dealt*recovery));
    if(restored){
     const key=mental?'convertAction':'recruitAction',name=mental?'兵力策反':'兵力招降';
     if(!u[key]){u[key]={name,count:0,heals:0,damage:0};u.actions.push(u[key])}
     u[key].count++;u[key].heals+=restored;u.heals+=restored;u.recovered+=restored;u.hp+=restored;
     logEffect(`${label(u)} 的${name}恢复兵力 ${restored}（${u.hp}）。`);
    }
   }
   if(dealt&&!mental&&!v.banner)for(const {rate,treasure} of v.bladeSources){
    if(!u.hp)break;
    // 反刃按实际武力兵损试算，不再次调用 hit，避免双方反刃循环。
    if(!v.reflection){v.reflection={name:'反刃',title:'反刃',count:0,damage:0,heals:0};v.actions.push(v.reflection)}
    v.reflection.count++;
    const {loss,shield}=applyLoss(v,u,Math.round(dealt*rate),v.reflection);
    log(`${label(v)} 触发【${treasure.name}】反刃。`,treasure);
    logEffect(`受到武力伤害 ${dealt} × ${percent(rate)}，${label(u)} 损失 ${loss} 兵力（剩余 ${u.hp}）${shield?'，盾甲吸收 '+shield:''}${u.hp?'':'，击溃'}。`);
   }
   if(critical&&dealt)for(const x of alive(u.side))if(x.id===10203&&rand()<.45)heal(x,x,param(x.skills[0],2,.8),x.actions[0],2);
  }
  function heal(u,v,rate,source,stat=1,detail=false){
   if(!v.hp||!u.hp)return 0;
   const scale=u.morale.scale*Math.max(0,1+u.healingGiven)*Math.max(0,1+v.healingTaken);
   const n=Math.min(v.max-v.hp,Math.round(rate*(110+Math.max(0,u.stats[stat])*1.7)*scale));
   if(n){u.heals+=n;source.heals+=n;v.recovered+=n;v.hp+=n;if(!detail)log(`${label(u)} · ${source.title} → ${label(v)} 恢复 ${n}`)}
   return n;
  }
  const weakest=i=>alive(i).sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];
  const needsPreparation=s=>s?.type==='主动'&&/准备\s*1\s*回合/.test(s.desc);
  const prepareChance=(u,s)=>Math.min(100,fmt(s.chance+u.preparationBoost*100));
  function elixir(u,s,i){
   const boost=pct(s.desc,'准备宝物概率'),rate=pct(s.desc,'恢复率');
   activate(u,i,'使用宝物');gain(u,'preparationBoost',boost);
   u.elixirs.push({index:i,rate});
   const prepared=u.skills.filter(needsPreparation);
   for(const skill of prepared)logEffect(`${label(u)} 的【${skill.name}】发动概率 ${skill.chance}% → ${prepareChance(u,skill)}%（上限 100%）。`,skill);
   logEffect(`准备宝物成功释放后，额外治疗己方伤兵最多的存活部队，恢复率${percent(rate)}，受自身智力影响。开始准备时不治疗。`);
   if(!prepared.length)logEffect(`${label(u)} 未携带可生效的准备宝物，本场无法触发额外治疗。`);
  }
  function healAfterPreparation(u,skill){
   for(const {index,rate} of u.elixirs){
    if(!u.hp)return;
    const target=alive(u.side).sort((a,b)=>(b.max-b.hp)-(a.max-a.hp)||a.j-b.j)[0];
    const missing=target.max-target.hp;
    const source=activate(u,index);
    logEffect(`${label(u)} 成功释放【${skill.name}】，恢复率${percent(rate)}，当前智力 ${fmt(u.stats[1])}。`,skill);
    if(!missing){logEffect('己方存活部队均无伤兵，本次恢复 0。');continue}
    const healed=heal(u,target,rate,source,1,true);
    logEffect(`${label(target)} 伤兵最多（${missing}），实际恢复 ${healed} 兵力（现有 ${target.hp}/${target.max}）。`);
   }
  }
  function whitePlume(u,s,i){
   const base=pct(s.desc,'承疗'),boost=pct(s.desc,'效果');
   if(!u.front){
    log(`${label(u)} 携带宝物【${s.name}】。`,s);
    logEffect(`${label(u)} 位于后排，未满足前排条件，反刃和承疗加成均未生效。`);return;
   }
   const front=openingOrder.filter(v=>v.side===u.side&&v.front),solo=front.length===1;
   const rate=base*(solo?1+boost:1);
   activate(u,i,'使用宝物');
   logEffect(solo?`前排仅有${label(u)}，效果提高${percent(boost)}：${percent(base)} × ${fmt(1+boost)} = ${percent(rate)}。`:`己方前排共 ${front.length} 支部队，按基础值${percent(base)}生效，不触发单前排强化。`);
   for(const v of front){
    gain(v,'bladeReturn',rate);gain(v,'healingTaken',rate);
    v.bladeSources.push({rate,treasure:s});
   }
   logEffect('本场持续生效：反刃按受到的武力伤害返还伤害；承疗提高受到的治疗量。');
  }
  function cast(u,s,index){
   if(!u.hp||!opponents(u).length)return;
   const active=s.type==='主动',detail=s.desc;
   if(active&&u.silence>=round){log(`${label(u)} 失策，${s.name}未能发动`);return}
   if(u.ready[index]){if(round<u.ready[index])return;delete u.ready[index]}
   else{
    const preparing=needsPreparation(s);
    if(rand()*100>=(preparing?prepareChance(u,s):s.chance))return;
    if(preparing){u.ready[index]=round+1;log(`${label(u)} · ${u.actions[index].title} 开始准备`);return}
   }
   if(u.id===10206&&!index&&u.extra===round)return;
    const source=activate(u,index);
    if(s.id===11554){
     const boost=detail.match(/获得([\d.]+)点先攻增加状态，持续(\d+)回合/);
     if(boost){
      const before=speed(u);
      u.bookSpeed=+boost[1];u.bookSpeedUntil=round+Number(boost[2])-1;
      logEffect(`${label(u)} 的先攻增加${fmt(speed(u)-before)}（${fmt(speed(u))}），持续至第 ${u.bookSpeedUntil} 回合结束。`);
     }
    }
   if(u.id===10210&&!index){
    for(const v of opponents(u)){
     applyNegative(u,v,'增伤减少',2,source,param(s,0,.076));
     applyNegative(u,v,'灼烧',2,source);
    }
   }
   if(u.id===10202&&!index){for(const x of alive(u.side)){x.resist=2;x.resistUntil=round+1}logEffect(`${label(u)} · 全队各获 2 层抵御`);return}
   if(u.id===10206&&!index){u.extra=round;for(let i=0;i<3;i++)hit(u,nearest(u),1,false,source,true);return}
   const strike=detail.match(/(\d+)次(武力|智力|自适应)攻击[（(]伤害率([\d.]+)%/);
   const restore=detail.match(/恢复率([\d.]+)%/);
   if(strike){
    const n=+strike[1],mental=strike[2]==='智力'||(strike[2]==='自适应'&&u.stats[1]>u.stats[0]);
    const count=/敌方全体|全体敌方/.test(detail)?3:+(detail.match(/(\d+)支/)?.[1]||1);
     let targets=opponents(u);if(/优先前排/.test(detail)&&targets.some(v=>v.front))targets=targets.filter(v=>v.front);
     if(s.id===11554){
      targets=targets.filter(controlled);
      if(!targets.length)log(`${label(u)} · ${s.name} 未找到处于控制状态的目标。`);
     }
    if(/优先后排/.test(detail)&&targets.some(v=>!v.front))targets=targets.filter(v=>!v.front);
    const chosen=sample(targets,count);
    for(let j=0;j<n;j++)for(const v of (detail.includes('独立判断')?sample(opponents(u),count):chosen)){
     hit(u,v,+strike[3]/100,mental,source);
     if(!v.hp||!u.hp)continue;
      if(u.id===10002&&!index&&rand()<.4){control(u,v,'silence');control(u,v,'disarm')}
      if(u.id===10214&&!index)control(u,v,'silence');
      if(u.id===10016&&!index&&rand()<.65)control(u,v,'disarm');
    }
   }
   if(!u.hp)return;
   if(restore){const group=detail.includes('自身伤兵')?[u]:/我方全体|全体友方/.test(detail)?alive(u.side):[weakest(u.side)];for(const v of group)heal(u,v,+restore[1]/100,source)}
   if(u.elixirs.length&&needsPreparation(s))healAfterPreparation(u,s);
   if(active&&index&&u.id===10201&&opponents(u).length){const flute=activate(u,0);for(const v of sample(opponents(u),2))hit(u,v,1.46,true,flute)}
  }
  function applyCloak(u,innate){
   const team=openingOrder.filter(v=>v.side===u.side);
   const highest=Math.max(...u.stats),boost=u.tactics.includes(12001);
   const {scale,basis}=cloakEstimate(highest,boost,innate.level);
   const scaled=base=>Math.round(base*scale*1000)/1000;
   const guard=scaled(param(innate,0,.06)),out=scaled(param(innate,1,.09));
   const front=team.filter(v=>v.front).length,back=team.length-front;
   const note=`${basis}：${statNames[u.stats.indexOf(highest)]} ${highest}${boost?'，横槊赋诗 +20%':''}。\n前排 ${front} 支，每支双免伤 +${percent(guard)}；后排 ${back} 支，每支增伤 +${percent(out)}。`;
   activate(u,0,'使用自带宝物',{...innate,desc:innate.desc+'\n'+note});
   // 每个阵位独立施加一层，层内沿用战前出手顺序，不再抽先攻。
   for(let i=0;i<front;i++)for(const v of team)gain(v,'guard',guard);
   for(let i=0;i<back;i++)for(const v of team)gain(v,'out',out);
  }
  function officerSeal(u,s,index){
   const text=s.desc.replace(/[（(][^）)]*[）)]/g,'');
   const frontLoss=Number(text.match(/统率减少([\d.]+)点/)?.[1]);
   const backLoss=Number(text.match(/武力减少([\d.]+)点/)?.[1]);
   const taken=pct(text,'承疗'),given=pct(text,'施疗');
   if(!frontLoss||!backLoss||!taken||!given){log(`${label(u)} 携带宝物【${s.name}】。`,s);return}
   // 仅采用已知战报的观测点，不将一次观测外推到其他统率或等级。
   const observed=(u.npcId===502102&&u.stats[2]===336.6&&s.level===10) ? 0.359 : null;
   const note=observed?`本场：承疗、施疗各减少 ${percent(observed)}（十一地曹操战报实测）。`:'本场按基础比例试算，未计统率修正。';
   activate(u,index,'使用宝物',{...s,desc:s.desc+'\n'+note});
   const foes=opponents(u);
   const [front]=sample(foes.filter(v=>v.front),1),[back]=sample(foes.filter(v=>!v.front),1);
   if(front){changeStat(front,2,-frontLoss);gain(front,'healingTaken',-(observed??taken))}
   if(back){changeStat(back,0,-backLoss);gain(back,'healingGiven',-(observed??given))}
  }
  events.push({title:'战前',lines:[]});
  events[0].attributes=[];
  for(const u of all){
   const stages=u.statSteps;
   events[0].attributes.push({name:label(u),side:u.side,arm:u.arm,base:stages.base.map(fmt),fixed:stages.fixed.map(fmt),rates:stages.rates,bowBonus:stages.bowBonus,after:u.stats.map(fmt),campRate:u.campRate||0,sameCamp:u.sameCamp||1,speedBonus:u.speedBonus,campName:u.camp,tech:u.opening?.tech||{},research:u.opening?.research||0});
  }
  // 预备提示、战法目标及宝物共用这一次先攻判定。
  const openingOrder=order();
  for(const u of openingOrder){
   for(const id of new Set(u.tactics)){
    const t=byTactic.get(id);if(!t?.name)continue;
    const trigger=()=>tactic(u,t.name);
    if(id===12001&&u.id===10001&&u.skills[0]){
     trigger();logEffect(`${label(u)} 的自带宝物属性加成提高20%。`);
    }else if(id===13003){
     const match=openingOrder.find(v=>v.side===u.side&&v.skills.some(s=>[11004,11214,11404,11405].includes(s?.id)));
     if(match){
      const item=match.skills.find(s=>[11004,11214,11404,11405].includes(s?.id));
      trigger();logEffect(`${label(match)} 携带【${item.name}】，满足战法条件。`,item);
      gain(u,'physGuard',pct(t.effect,'武力免伤'));gain(u,'insight',pct(t.effect,'看破'));
     }else log(`${label(u)} 携带战法【${t.name}】，己方未携带指定宝物，未生效。`);
    }else if(id===12002){ // 十胜十败
     const rate=pct(t.effect,'伤害');trigger();
     for(const v of openingOrder)if(v.side!==u.side){
      v.controlVulnerability+=rate;
      logEffect(`${label(v)} 获得效果：处于控制状态时受到伤害提高${percent(rate)}。`);
     }
     logEffect('后续规则（未试算）：主动阶段行动前，随机使一支敌军陷入一种持续伤害状态，优先选择未被施加的目标，持续 1 回合。');
    }else if(id===14006){ // 奇正相生
     trigger();u.lowerIntBoost=pct(t.effect,'伤害');
     logEffect(`${label(u)} 获得效果：对智力低于自身的敌方部队造成的伤害提高${percent(u.lowerIntBoost)}。`);
    }else if(id===14502){ // 先敌而谋
     trigger();gain(u,'magicBoost',pct(t.effect,'智力增伤'));
    }else if(id===14014){ // 破釜沉舟
     trigger();u.innateBoost=pct(t.effect,'伤害');
     logEffect(`${label(u)} 获得效果：自带宝物造成的伤害提高${percent(u.innateBoost)}。`);
    }else if(id===13105){ // 观星知命
     const rate=pct(t.effect,'自身'),intelligence=u.stats[1];trigger();
     changeStat(u,2,intelligence*rate);
     logEffect(`依据：自身智力 ${fmt(intelligence)} × ${percent(rate)}。第 3 回合开始时获得满级续命，持续 2 回合（续命未试算）。`);
    }else if(id===13002){
     trigger();gain(u,'activeBoost',pct(t.effect,'伤害'));changeStat(u,2,-20);changeStat(u,3,-20);
    }else if(id===14046){
     trigger();u.slowGuard=pct(t.effect,'伤害');
     logEffect(`${label(u)} 获得效果：受到先攻低于自身武将的伤害降低${percent(u.slowGuard)}。`);
    }else if(!openingDebuff(u,t)&&!openingBonus(u,t.effect,trigger))log(`${label(u)} 携带战法【${t.name}】。`);
   }
  }
  events[0].treasureStart=events[0].lines.length;
  for(const u of openingOrder){
   const innate=u.skills[0];
   if(u.banner){
    activate(u,0,'使用自带宝物');
    logEffect(`${label(u)} 无法造成非持续伤害。`);
    logEffect(`${label(u)} 我方 3 支部队为黄巾判断${yellow[u.side]?'成功，妖蚀效果减半，最多 3 层':'失败，妖蚀最多 1 层'}。`);
   }
   const handled=innate&&[10001,10008,10203,10207,10104,10217,10314].includes(u.id);
   if(handled){
    if(u.id===10001)applyCloak(u,innate);
    else activate(u,0);
    if(u.id===10008)gain(u,'dodge',param(innate,0,.35));
    if(u.id===10203)for(const v of openingOrder)if(v.side===u.side){gain(v,'crit',param(innate,0,.15));gain(v,'critBonus',param(innate,1,.15))}
    if(u.id===10207)for(const v of openingOrder)if(v.side===u.side)gain(v,'dodge',param(innate,0,.15));
    if(u.id===10104)gain(u,'basicBoost',param(innate,0,.2));
    if(u.id===10217){gain(u,'combo',param(innate,0,.2));gain(u,'basicBoost',param(innate,1,.15))}
    if(u.id===10314)gain(u,'combo',param(innate,0,.25));
   }
   u.skills.forEach((s,i)=>{
    if(!s||(!i&&(handled||u.banner)))return;
    if(s.id===11014)log(`${label(u)} 使用宝物【${s.name}】。`,s);
    else if(s.id===11310)elixir(u,s,i);
    else if(s.id===11109)whitePlume(u,s,i);
    else if(s.id===11410)officerSeal(u,s,i);
    else if(s.id===11511){
     activate(u,i);gain(u,'basicBoost',pct(s.desc,'普攻系数'));
     logEffect('按基础系数试算，未计队伍最高统率修正。');
    }else if(s.type==='被动'||s.type==='指挥'){
     if(!openingBonus(u,s.desc,()=>activate(u,i)))log(`${label(u)} 携带宝物【${s.name}】。`,s);
    }
   });
   for(const s of u.skills)if(s&&![11310,11109].includes(s.id)&&!['青衿氅','七尺具剑'].includes(s.name))uncertain.add(s.name);
  }
  record();
  for(round=1;round<=8&&alive(0).length&&alive(1).length;round++){
   events.push({title:'第 '+round+' 回合',lines:[]});const list=order();
   // 先锁定当回合顺序；逐将完成战法、宝物及其引发的连锁，再交给下一名武将。
   checked.clear();appliedThisRound.clear();roundOrder=list;
   for(const u of list){
    if(!u.hp||!opponents(u).length)continue;
    startTactics(u);startTreasures(u,list);
    if(round===1&&u.id===10001&&u.tactics.includes(12001)){
     tactic(u,'横槊赋诗');u.avoidUntil=3;
     logEffect(`${label(u)} 为${label(u)}施加【避祸】效果，受到负面状态时转移给其他随机部队，无法援护，持续至第 3 回合结束。`);
    }
   }
   for(const u of list){if(u.resistUntil<round)u.resist=0;u.target=nearest(u)}
   for(let turn=1;turn<=4;turn++){
    if(!alive(0).length||!alive(1).length)break;
    log(turn===4?'主动阶段':'行动 '+turn+' · 移动 / 普攻');
    for(const u of list){
     if(!u.hp||!opponents(u).length)continue;
     if(turn===4){
      if(u.id===10101){const src=activate(u,0);for(const a of alive(u.side))heal(u,a,.6,src)}
      if(u.fan&&round%2===0){const src=activate(u,0);for(const a of sample(opponents(u),2))hit(u,a,param(u.skills[0],2,1.36),true,src)}
      if(u.id===10204)hit(u,nearest(u),1.64,false,activate(u,0));
      if(u.id===10208&&rand()<.5){activate(u,0);u.resist=1;u.resistUntil=round+1;logEffect(`${label(u)} 获得 1 层抵御`)}
      u.skills.forEach((s,k)=>{if(s?.type==='主动')cast(u,s,k)});continue;
     }
     if(!u.target?.hp)u.target=nearest(u);const v=u.target,range=u.arm===4?3:1;
     if(distance(u,v)>range){
      if(Math.abs(v.y-u.y)>=Math.abs(v.x-u.x))u.y+=Math.sign(v.y-u.y);else u.x+=Math.sign(v.x-u.x);
      if(u.arm===3){
       const gained=Math.round(u.hp*.02);
       u.shield+=gained;
       log(`${label(u)} 触发【举盾】，获得${gained}兵力的盾甲。`);
      }
      log(`${label(u)} 朝${label(v)}方向移动。`);
      if(u.arm===2&&!u.charge&&distance(u,v)<=1){u.charge=true;if(v.arm===1)remove(v,u,v.hp*.065,activate(v,6));else remove(u,v,u.hp*.03,activate(u,5))}
      continue;
     }
     if(u.disarm>=round){log(`${label(u)} 怯战，本次普攻失败`);continue}
     hit(u,v,1+(u.basicBoost||0),false,activate(u,3),true);
     if(!u.hp)continue;
     if(rand()<u.combo)hit(u,v,1,false,activate(u,4),true);
     u.skills.forEach((s,k)=>{if(s?.type==='追击')cast(u,s,k)});
    }
   }
   endEffects(list);record();
  }
  return {events,all,uncertain:[...uncertain],outcome:!alive(1).length?'我方胜利':!alive(0).length?'我方战败':'八回合平局'};
 }
 const regularSides=()=>[units(own(),0),foeUnits(state)];
 function relayMatch(){
  const [home,away]=regularSides(),teams=[[home],[away]];
  if(relay.ally>=0)teams[0].push(units(allyTeam(relay.ally),0,null,relay.ally));
  for(const entry of relay.enemies)teams[1].push(foeUnits(entry));
  const labels=['我方','敌方'];
  return {title:`多队接战 · ${teams[0].length} 队对 ${teams[1].length} 队`,labels,teams,sides:teams.map(a=>a.flat()),mode:relay.mode,limit:relay.limit,death:relay.death};
 }
 function runRelay(match,seed,details=true){
  const groups=match.teams.map(list=>list.map(team=>({team,ready:team.map(u=>u.hp),wounded:0,dead:0,out:false})));
  const total=a=>a.reduce((s,n)=>s+n,0),index=[0,0],logs=[];
  const limit=match.mode==='exercise'?4:match.mode==='balance'?5:match.limit;
  let draws=0,outcome='',reason='',count=0;
  while(!outcome){
   const active=groups.map((group,i)=>group[index[i]]);
   const restored=active.map(g=>g.wounded);
   // 保留原队位以便逐将结算；没有可用兵力的武将不进入战斗。
   const lineups=active.map(g=>g.team.map((u,j)=>({...u,hp:g.ready[j],max:g.ready[j],ready:{}})));
   const sides=lineups.map(team=>team.filter(u=>u.hp>0));
   const gameSeed=1+(seed-1+count*104729)%999999999;
   const result=battle(sides,gameSeed);count++;
   const losses=active.map((g,i)=>{
    const start=total(g.ready);
    let hp=0;
    lineups[i].forEach((u,j)=>{
     hp+=u.hp;
     // 续战恢复该武将的全部伤兵，即使其战后余兵为零。
     const killed=Math.round((u.max-u.hp)*match.death/100);
     g.ready[j]=u.max-killed;
    });
    const ready=total(g.ready),dead=start-ready;
    g.dead+=dead;g.wounded=ready-hp;
    return {start,hp,wounded:g.wounded,dead,ready};
   });
   const [a,b]=losses.map(l=>l.hp);
   let loser=a===0?0:b===0?1:-1;
   reason=result.outcome;
   if(loser<0){
    draws++;reason=`八回合平局 · 连平 ${draws}/${limit} 场`;
    if(draws===limit){
     if(match.mode==='exercise'){loser=0;reason+=' · 军演判我方溃败'}
     else if(match.mode==='balance'&&a!==b){loser=a<b?0:1;reason+=` · 按剩余兵力 ${a} : ${b} 判定${loser?'敌方':'我方'}退场`}
     else{outcome='超时平局';reason+=match.mode==='balance'?' · 剩余兵力相同，超时平局':' · 超时平局'}
    }
   }
   if(details)logs.push({number:count,index:[...index],restored,losses,reason,loser,result,seed:gameSeed});
   if(loser>=0){
    active[loser].out=true;draws=0;
    if(++index[loser]===groups[loser].length)outcome=loser?'我方胜利':'我方战败';
   }
  }
  const loss=groups.map(group=>group.reduce((s,g)=>s+g.dead+g.wounded,0));
  return {outcome,reason,count,loss,logs,groups};
 }
 function relayPortrait(u){
  const camp=byHero.get(u.id)?.camp||'',arm=u.arm?img('gold'+u.arm,armName[u.arm],'relayArm'):'';
  return `<span class="relayUnit"><span class="relayPortrait">
   ${img(u.face,u.name,'relayFace')}<span class="relayInsignia">${esc(camp)}${arm}</span>
   <strong>${esc(u.name)}</strong>${u.cost?`<span class="relayCost">${u.cost}御</span>`:''}
  </span><span class="relayUnitHP">${u.hp}<span>/${u.max}</span></span></span>`;
 }
 function relayWing(log,side){
  const units=log.result.all.filter(u=>u.side===side),first=units[0],info=first.opening;
  const troop=armyRules.troops[first.troop],morale=first.morale;
  const {start,hp,wounded,dead}=log.losses[side];
  const label=`${side?'敌':'我'}方 ${log.index[side]+1} 队`;
  return `<span class="relayWing ${side?'foe':'ally'}">
   <span class="relaySideHead"><b>${label}</b><span>${info.level} 级</span><span class="relayArmy">${first.arm?img('gold'+first.arm,armName[first.arm],'relayArm'):''}${esc(troop?.name||'未选兵种')}</span><span>${esc(info.guardName||info.formation)}</span></span>
   <span class="relayWingBody">
    <span class="relayNumbers"><b title="余兵 / 本场入场兵力" aria-label="余兵 ${hp}，入场 ${start}">${hp}/${start}</b><span class="relayMorale" title="战意 ${morale.n}">${morale.name}</span><span title="死兵 ${dead}" aria-label="死兵 ${dead}">${dead}</span></span>
    <span class="relayMeter" role="img" aria-label="余兵 ${hp}，伤兵 ${wounded}，死兵 ${dead}" title="余兵 ${hp} · 伤兵 ${wounded} · 死兵 ${dead}"><span style="width:${100*hp/start}%"></span><span style="width:${100*wounded/start}%"></span></span>
    <span class="relayUnits">${units.map(relayPortrait).join('')}</span>
   </span></span>`;
 }
 function relayCard(log,open){
  const {number,result,loser,index,reason}=log;
  const verdict=loser===1?'胜利':loser===0?'败北':'平局';
  const title=`第 ${number} 场 · 我方 ${index[0]+1} 队 对 敌方 ${index[1]+1} 队 · ${reason}`;
  const adjudicated=loser>=0&&result.outcome==='八回合平局';
  return `<details class="relayLog"${open?' open':''}><summary title="${esc(title)}">
   ${relayWing(log,0)}
   <span class="relayCenter"><span class="relayNumber">第 ${number} 场</span>
    <span class="relayOutcome ${loser===1?'win':loser===0?'loss':'draw'}">${verdict}</span>
    <span class="relayRounds">${result.events.length-1} 回合${adjudicated?' · 判定':''}</span>
    <span class="relayToggle"></span>
   </span>${relayWing(log,1)}
   </summary><div class="relayBreakdown">
   <b>${esc(reason)}</b>${log.losses.map((x,i)=>`<p>${i?'敌':'我'}方 · 入场 ${x.start}${log.restored[i]?`（含恢复伤兵 ${log.restored[i]}）`:''}　战后余兵 ${x.hp}　当场兵损 ${x.start-x.hp}（伤兵 ${x.wounded}，死兵 ${x.dead}）</p>`).join('')}
   ${report(result,log.seed,adjudicated?'八回合平局（判定前）':result.outcome)}</div></details>`;
 }
 function relayReport(match,seed){
  const r=runRelay(match,seed);
  return `<div class="duelVerdict"><h2>${r.outcome}</h2><span>${match.title} · 共 ${r.count} 场 · 种子 ${seed}</span><b>净兵损　我 ${r.loss[0]} / 敌 ${r.loss[1]}</b></div>${analysisReportButton({mode:'relay',title:match.title,seed,relay:analysisRelay(r)})}
   <div class="relayHistory">${r.logs.map(log=>relayCard(log,r.count===1)).reverse().join('')}</div>
   <p class="duelLimit">兵力条：亮色为余兵，深色为伤兵，黑色为死兵。上方显示余兵 / 本场入场兵力，另一端为死兵数。死兵率 ${match.death}%（试算）。续战恢复全部伤兵，净兵损只计累计死兵和各队最后一场未恢复的伤兵。</p>`;
 }
 $('fightNow').onclick=()=>{
  if(!own()?.members.some(Boolean))return;
  if(lastFightSeed===state.seed)nextFightSeed();
  $('drillReport').innerHTML=relayReport(relayMatch(),state.seed);
  lastFightSeed=state.seed;
  $('drillMessage').textContent=`本次种子 ${state.seed} · 再次开始会自动换种子，手动输入种子可复盘。`;
  $('drillReport').scrollIntoView({block:'start'});
 };
 $('fightBatch').onclick=()=>runBatch($('drillReport'),state.seed,[relayMatch()]);
 function batchSeeds(first){
  // Adjacent seeds produce nearly identical first initiative rolls in battle().
  const seeds=new Set([first]);let x=first;
  while(seeds.size<100){
   x^=x<<13;x^=x>>>17;x^=x<<5;
   seeds.add(1+(x>>>0)%999999999);
  }
  return [...seeds];
 }
 function batchSummary(match,rows){
  const wins=rows.filter(r=>r.outcome==='我方胜利').length,losses=rows.filter(r=>r.outcome==='我方战败').length;
  const draws=rows.length-wins-losses,rate=n=>`${n*100/rows.length}%（${n} 场）`;
  const body=match.labels.map((label,i)=>{
   const values=rows.map(r=>r.loss[i]),avg=values.reduce((a,b)=>a+b,0)/values.length;
   const extreme=n=>`<td>${n}<br><small>种子 ${rows[values.indexOf(n)].seed}</small></td>`;
   return `<tr><th>${label}</th><td>${avg.toFixed(2)}</td>${extreme(Math.min(...values))}${extreme(Math.max(...values))}</tr>`;
  }).join('');
  return `<section><h3>${esc(match.title)}</h3><div class="duelVerdict"><h2>${match.labels[0]}胜率 ${rate(wins)}</h2><span>平局率 ${rate(draws)}</span><b>${match.labels[1]}胜率 ${rate(losses)}</b></div>
   <div class="duelTable"><table><thead><tr><th>阵营</th><th>平均兵损</th><th>最低兵损</th><th>最高兵损</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
 }
 async function runBatch(target,first,matches){
  if(!Number.isInteger(first)||first<1||first>999999999||matches.some(m=>m.sides.some(s=>!s.length)))return;
  const progress=document.createElement('p');progress.setAttribute('role','status');
  progress.textContent='正在批量演练…';target.replaceChildren(progress);
  const seeds=batchSeeds(first),results=matches.map(()=>[]);
  try{
   let start=performance.now();
   for(const seed of seeds){
    matches.forEach((match,i)=>{
     if(match.teams){const {outcome,loss}=runRelay(match,seed,false);results[i].push({seed,outcome,loss});return}
     const {sides}=match;
     // Combat mutates stats, positions, HP and cooldowns. Always restart from the snapshot.
     const freshSides=structuredClone(sides),{outcome}=battle(freshSides,seed);
     const loss=freshSides.map(team=>team.reduce((n,u)=>n+u.max-u.hp,0));
     results[i].push({seed,outcome,loss});
    });
    if(performance.now()-start>12){
     progress.textContent=`正在批量演练：${results[0].length} / ${seeds.length}`;
     await new Promise(resolve=>setTimeout(resolve,0));
     // A new run or an edit replaces the progress element and cancels this batch.
     if(progress.parentNode!==target||root.hidden||target.closest('[hidden]'))return;
     start=performance.now();
    }
   }
   target.innerHTML=`<h3>批量演练 · ${matches.length>1?'A、B 各 ':''}${seeds.length} 场 · 起始种子 ${first}</h3>`+
     matches.map((m,i)=>batchSummary(m,results[i])).join('')+
     `<p class="duelLimit">本地估算 · ${matches[0].teams?'每轮兵损只计累计死兵和各队最后一场未恢复的伤兵':'每场兵损为初始兵力减去战后剩余兵力'}，平均值包含胜、平、负全部场次。${matches.length>1?'两套方案使用同一组种子。':''}相同配置和起始种子可复现整批结果；填入表中种子可单场复盘。</p>`;
    target.insertAdjacentHTML('afterbegin',analysisReportButton({mode:'batch',title:`批量演练 · ${matches.length} 组`,seed:first,groups:matches.map((m,i)=>({title:m.title,labels:m.labels,rows:results[i].map(x=>({seed:x.seed,outcome:x.outcome,loss:x.loss}))}))}));
   target.insertAdjacentHTML('beforeend',`<div class="batchReview"><label>单场复盘 <select aria-label="选择复盘场次"><option value="">选择场次和种子</option>${seeds.map((seed,i)=>`<option value="${seed}">第 ${i+1} 场 · ${results.map(rows=>rows[i].outcome).join(' / ')} · ${seed}</option>`).join('')}</select></label><div></div></div>`);
   const review=target.querySelector('.batchReview');
   review.querySelector('select').onchange=e=>{
    e.stopPropagation();const seed=+e.target.value;
    review.querySelector('div').innerHTML=seed?matches.map(m=>m.teams?relayReport(m,seed):`<h3>${esc(m.title)}</h3>${report(battle(structuredClone(m.sides),seed),seed)}`).join(''):'';
   };
   target.scrollIntoView({block:'start'});
  }catch(error){progress.textContent='批量演练失败，请检查队伍配置后重试。';console.error(error)}
 }
 function resultCard(u){
  const actions=u.actions.map((a,i)=>{
   if(i>3&&!a.count)return '';
   if(i<3&&!u.skills[i]&&!a.count)return '<div class="resultAction empty">空槽</div>';
   return `<div class="resultAction"><b>${esc(a.name)}</b><span>${a.count} 次</span><small>伤害 ${a.damage}</small><small>治疗 ${a.heals}</small></div>`;
  }).join('');
  return `<article class="resultCard ${u.side?'foe':'ally'}"><div class="resultHero">${u.face?img(u.face,u.name,'duelFace'):''}<strong>${esc(u.name)}</strong>${u.hp?'':'<b>溃败</b>'}</div>
   <div class="resultHP">${u.hp} / ${u.max}<progress value="${u.hp}" max="${u.max}"></progress></div>${actions}
   <div class="resultTotal"><span>伤害 ${u.damage}</span><i> · </i><span>治疗 ${u.heals}</span></div></article>`;
 }
 function reportStats({all,events}){
  const heading=all.map(u=>`<th scope="col" class="${u.side?'foe':'ally'}">${u.side?'敌':'我'} · ${esc(u.name)}</th>`).join('');
  const group=(title,rows)=>`<details class="statGroup" open><summary>${title}</summary><div class="duelTable"><table><thead><tr><th>武将</th>${heading}</tr></thead><tbody>${rows.map(([key,value])=>`<tr><th scope="row">${key}</th>${all.map((u,i)=>`<td>${value(u,i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  const missing=()=>'<small>未模拟</small>';
  const parts=key=>[['宝物',u=>u.actions.slice(0,3).reduce((n,a)=>n+a[key],0)],['战法',missing],['其他',u=>u.actions.slice(3).reduce((n,a)=>n+a[key],0)]];
  const controls=key=>[['失策',u=>u[key].silence],['怯战',u=>u[key].disarm]];
  return group('统计总览',[['伤害总量',u=>u.damage],['治疗总量',u=>u.heals],['暴击次数',u=>u.crits],['闪避次数',u=>u.evaded],['抵御次数',u=>u.resisted]])+
   group('伤害统计',[...parts('damage'),['承受伤害',u=>u.received],['盾甲吸收',u=>u.blocked]])+
   group('治疗统计',[...parts('heals'),['承受治疗',u=>u.recovered]])+
   group('技能发动',[...['自带宝物','宝物 2','宝物 3'].map((name,i)=>[name,u=>u.skills[i]||u.actions[i].count?`<small>${esc(u.actions[i].name)}</small> ${u.actions[i].count} 次`:'—']),['普通攻击',u=>u.actions[3].count],['连击',u=>u.actions[4].count],['骑兵冲锋',u=>u.actions[5].count],['反制冲锋',u=>u.actions[6].count],['战法（已模拟）',u=>u.tacticCount]])+
   group('伤亡统计 · 兵力变化',[...events.map(e=>[e.title,(_,i)=>e.hp[i]]),['剩余兵力',u=>u.hp],['净兵损',u=>u.max-u.hp]])+
   group('造成控制统计',controls('inflicted'))+group('受到控制统计',controls('suffered'));
 }
 const tipSelector='[data-report-tactic],[data-report-bond],[data-report-treasure]';
 let tipOwner=null,tipBox=null;
 function hideReportTip(){
  if(!tipOwner)return;
  tipOwner.removeAttribute('aria-describedby');tipOwner=null;
  tipBox.remove();
 }
 function showReportTip(button){
  if(tipOwner===button)return;
  hideReportTip();
  const bond=button.dataset.reportBond?armyRules.teamBonus.bonds.find(b=>b.id===+button.dataset.reportBond):null;
  const {reportTreasure,effect}=button.dataset;
  const t=reportTreasure?{name:reportTreasure,effect}:bond||byTactic.get(+button.dataset.reportTactic);if(!t)return;
  let text=t.effect;
  if(bond){
   const candidates=bond.ids.map(id=>byHero.get(id)?.name).filter(Boolean);
   const group=candidates.length===bond.ids.length?candidates.join('、'):'缘分武将';
   text=`条件：${group}中至少 ${bond.need} 人${bond.sameRow?'同排':'同时'}上阵。\n本场：${button.dataset.participants}\n效果：${bond.desc}\n仅展示已满足的将缘，未计入本地结算。`;
  }
  if(!text)return;
  tipOwner=button;
  tipBox=document.createElement('div');tipBox.id='drillTacticTip';tipBox.setAttribute('role','tooltip');
  const title=document.createElement('strong');title.textContent=t.name;
  tipBox.append(title,document.createTextNode(text));document.body.append(tipBox);
  button.setAttribute('aria-describedby',tipBox.id);
  const r=button.getBoundingClientRect(),w=tipBox.offsetWidth,h=tipBox.offsetHeight;
  const top=r.top>=h+14?r.top-h-6:r.bottom+6;
  tipBox.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+(r.width-w)/2))+'px';
  tipBox.style.top=Math.max(8,Math.min(innerHeight-h-8,top))+'px';
 }
 function switchReportPage(e){
  const ai=e.target.closest('[data-drill-ai]');if(ai){runDrillAnalysis(ai.dataset.drillAi);return}
  const tipButton=e.target.closest(tipSelector);
  if(tipButton){showReportTip(tipButton);return}
  hideReportTip();
  const jump=e.target.closest('[data-phase-jump]');
  if(jump){
   const timeline=jump.closest('.combatTimeline');
   for(const b of timeline.querySelectorAll('[data-phase-jump]'))b.setAttribute('aria-pressed',String(b===jump));
   const target=timeline.querySelector(`[data-phase="${jump.dataset.phaseJump}"]`);
   const scroll=timeline.querySelector('.combatScroll');
   scroll.scrollTop+=target.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
   return;
  }
  const button=e.target.closest('[data-report-page]');if(!button)return;
  const box=button.closest('.battleReport');
  for(const tab of box.querySelectorAll('[data-report-page]'))tab.setAttribute('aria-pressed',String(tab===button));
  for(const panel of box.querySelectorAll('[data-report-panel]'))panel.hidden=panel.dataset.reportPanel!==button.dataset.reportPage;
 }
 function technologyReport(team,info,side){
  if(info.landGuard)return '资源地守军不计技术加成。';
  const rows=[],first=team[0],rule=armyRules.arms?.[first.arm];
  const tag=name=>`<mark>【${esc(name)}】</mark>`;
  const effect=(name,scope,stat,verb,value)=>rows.push(`<div class="techEffect">${tag(name)}效果生效，${scope}${stat}${verb}<mark>${value}</mark>。</div>`);
  for(const stat of ['先攻','统率','智力','武力']){
   const points=info.tech[stat];
   if(points)effect(statTechNames[stat]||'属性科技',side?'敌方所有武将':'我方所有武将',stat,'增加',points);
  }
  if(!rows.length)rows.push('<div>未研究全体属性技术。</div>');
  if(!rule)rows.push('<div>未选择有效兵种，兵系技术未激活。</div>');
  else if(!info.research){
   const reason=info.match<3?`仅 ${info.match}/3 名武将匹配${tag(rule.name)}，未激活`:`尚未研究，${tag(rule.name)}未获得加成`;
   rows.push(`<div class="techEffect">${tag(rule.tech)}${reason}。</div>`);
  }else{
   const scope=tag(rule.name)+'队伍武将';
   for(const stat of ['统率','武力','智力']){
    effect(rule.tech,scope,stat,'提高',info.research+'%');
    if(first.statSteps.bowBonus)effect(rule.tech,scope,stat,'额外增加',first.statSteps.bowBonus);
   }
  }
  return rows.join('');
 }
 function openingTeams(all,attributes){
  const teams=[0,1].map(side=>all.filter(u=>u.side===side));
  const line=(u,text)=>`<div><b class="${u.side?'foe':'ally'}">【${esc(u.name)}】</b>${esc(text)}</div>`;
  const section=(title,content)=>`<div class="teamBrief"><h5>【${title}】</h5><div class="briefSides">${teams.map((team,side)=>`<div class="${side?'foe':'ally'}">${content(team,team[0].opening,side)}</div>`).join('')}</div></div>`;
  const troop=u=>armyRules.troops[u.troop]?.name||(!u.troop?'未选兵种':'特殊兵种 '+u.troop);
  const formations=teams.map((team,side)=>{
   const m=team[0].morale;
   return `<div class="${side?'foe':'ally'}"><h5>【${side?'防守':'攻击'}阵容】</h5><div class="formationRoster">${team.map(u=>line(u,`${u.opening.level}级 兵力${u.max}。${u.npcId?' · NPC '+u.npcId:''}`)).join('')}</div>
    <p class="moraleReport" data-penalty="${m.penalty}">${m.text}</p>
    <div class="counterReport"><span>【兵种克制】</span>${esc(counterText(team[0],teams[1-side][0]))}</div></div>`;
  }).join('');
  return `<div class="briefSides combatFormations">${formations}</div>`+section('阵营加成',(team,info,side)=>{
   const rows=attributes.filter(a=>a.side===side);
   return team.map((u,j)=>{
    const a=rows[j];if(!a.campRate)return '';
    return ['先攻','统率','武力','智力'].map(stat=>`<div><b class="${side?'foe':'ally'}">【${esc(u.name)}】</b>${stat}提高<mark>${a.campRate}%</mark>。</div>`).join('');
   }).join('')||'未激活阵营加成。';
  })+section('阵型效果',(team,info)=>`<strong>${esc(info.formation||'当前阵型')}</strong>`+team.map(u=>line(u,`${u.positionLabel||eyeNames[u.cell-1]||u.row} · ${u.bonus||'无阵位加成'}`)).join(''))+
  section('兵种特性',team=>{
   const first=team[0],traits={1:'受到骑兵冲锋时反制',2:'首次进入近战范围时冲锋',3:'移动时获得当前兵力 2% 的盾甲',4:'普攻射程 3 格'};
   return `<strong>${esc(troop(first))}</strong>${first.troop===4002?' · 不计兵种克制':''}${traits[first.arm]?' · '+traits[first.arm]:''}`+team.map(u=>line(u,u.speedBonus?'兵系匹配 · 先攻 +10%':u.same?'匹配先攻加成已关闭':'无兵系先攻加成')).join('');
  })+section('技术加成',technologyReport)+section('建筑加成',(team,info,side)=>{
   if(info.landGuard)return '资源地守军不计建筑加成。';
   const active=Object.entries(info.totems).filter(([,level])=>level>0);
   if(!active.length)return '未建造图腾。';
   return active.map(([camp,level])=>{
    const targets=teams[1-side].filter(v=>v.camp===camp);
    return `<div><strong>【${esc(camp)}图腾】${level} 级</strong>${targets.length?`对${targets.map(v=>esc(v.name)).join('、')}造成伤害提高<mark>${level*12/10}%</mark>，受到其伤害降低<mark>${level*8/10}%</mark>。`:`对方无${esc(camp)}阵营武将，未生效。`}</div>`;
   }).join('');
  })+`<div class="briefSides bondReport">${teams.map((team,side)=>{
   const active=matchBonds(team,u=>u.row).filter(b=>b.active);
   const rows=active.map(b=>`<div><button type="button" data-report-bond="${b.id}" data-participants="${esc(b.present.map(u=>u.name).join('、'))}">【${esc(b.name)}】</button>将缘已激活。</div>`).join('');
   return `<div class="${side?'foe':'ally'}"><h5>【将缘加成】</h5>${rows||'未激活将缘。'}</div>`;
  }).join('')}</div>`;
 }
 function openingStats(rows){
  const cols=[3,2,0,1];
  return `<h3>战前属性加成</h3><div class="duelTable"><table><thead><tr><th>武将</th><th>先攻</th><th>统率</th><th>武力</th><th>智力</th><th>生效依据</th></tr></thead><tbody>${rows.map(r=>{
   const camp=r.campRate?`${r.campName}阵营 ${r.sameCamp} 人 · 四维 +${r.campRate}%`:'无同阵营加成';
   return `<tr class="${r.side?'foe':'ally'}"><th>${esc(r.name)}</th>${cols.map(i=>{
    const fixed=[],rates=[],points=r.tech[statNames[i]];
     const familyTech=esc(armyRules.arms?.[r.arm]?.tech||'兵系科技');
     if(points)fixed.push(`${esc(statTechNames[statNames[i]]||'属性科技')} +${points} 点`);
     if(i<3&&r.bowBonus)fixed.push(`${familyTech}满级 +${r.bowBonus} 点`);
    if(r.campRate)rates.push(`阵营 +${r.campRate}%`);
    if(i===3&&r.speedBonus)rates.push('兵种匹配 +10%');
     if(i<3&&r.research)rates.push(`${familyTech} +${r.research}%`);
    const steps=[r.base[i]];
    if(fixed.length&&rates.length)steps.push(r.fixed[i]);
    if(fixed.length||rates.length)steps.push(`<b>${r.after[i]}</b>`);
    const sources=[fixed.join('、'),rates.join('、')+(rates.length>1?`（合计 +${r.rates[i]}%）`:'')].filter(Boolean);
    return `<td>${steps.join(' → ')}${sources.length?`<br><small>${sources.join('<br>')}</small>`:''}</td>`;
   }).join('')}<td>${esc(camp)}<br>${r.speedBonus?'兵种匹配 · 先攻 +10%':'无兵种先攻加成'}</td></tr>`;
  }).join('')}</tbody></table></div><p class="duelLimit">演练试算：先加固定点数，再合计同一属性的百分比并乘一次。基础值已含等级成长、加点和装备固定属性。出手排序使用最终先攻。</p>`;
 }
 function initiativeTable(e,colorNames){
  const person=r=>`<b class="${r.side?'foe':'ally'}" aria-label="${r.side?'敌方':'我方'}${esc(r.name)}">【${esc(r.name)}】</b>`;
  const title=e.attributes?'战前技能生效顺序':'出手顺序';
  return `<details class="turnOrder"><summary>${title}<strong>【判断结果】</strong>：${e.initiative.map(person).join(' → ')}</summary>
   <div class="orderPanel"><h4>${title}</h4><ol>${e.initiative.map((r,i)=>`<li>${person(r)} 出手顺序 ${i+1}（先攻 ${r.speed}）<small>${colorNames(r.reason)}</small></li>`).join('')}</ol>
   <ol class="orderRules"><li>每回合开始前，重新判定存活武将的出手顺序。</li><li>同队武将按先攻从高到低排序，先攻高的优先出手。</li><li>双方按队内顺序依次比拼，先攻领先越多，优先出手概率越高。</li><li>双方先攻差超过 40 时，先攻高的武将必定先出手。</li></ol>
   <p>本地试算：同队同速按队位排序。敌我先攻差不超过 40 时，我方先手概率 = 50% +（我方先攻 − 敌方先攻）÷ 82 × 100%。抽值低于该概率时我方先出手。具体概率公式未经游戏确认。</p></div></details>`;
 }
 function troopPreparations(initiative){
  // APK Textreportdcse_13066/13069: preparation does not count as a hit.
  const actions={1:'反制',2:'冲锋'};
  return initiative.filter(u=>actions[u.arm]).map(u=>
   `<div class="combatLine troopReady ${u.side?'foe':'ally'}"><span>${img('gold'+u.arm,armName[u.arm],'readyIcon')}<b>【${esc(u.name)}】</b><span>【${actions[u.arm]}】(预备)。</span></span></div>`
  ).join('');
 }
 function linkTreasure(html,treasure){
  if(!treasure?.desc)return html;
  const {name,level,type,chance,desc}=treasure;
  const meta=[level&&`${level} 级`,treasure.stars!=null&&`${treasure.stars} 星`,type,chance!=null&&`发动概率 ${chance}%`].filter(Boolean).join(' · ');
  const label=`【${esc(name)}】`;
  return html.replace(label,()=>`<button type="button" data-report-treasure="${esc(name)}" data-effect="${esc(meta+'\n'+desc)}">${label}</button>`);
 }
 function roundDetails(events,all){
  const tacticIds=new Map();
  for(const u of all)for(const id of u.tactics){
   const t=byTactic.get(id);if(t?.effect)tacticIds.set(esc(t.name),id);
  }
  const names=events[0].attributes.map(r=>r.name).sort((a,b)=>b.length-a.length);
  const actors=new RegExp('('+names.map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','g');
  const colorNames=text=>text.split(actors).map((part,i)=>i%2?`<b class="${part.startsWith('敌·')?'foe':'ally'}">${esc(part)}</b>`:esc(part)).join('');
  const highlight=s=>colorNames(s).replace(/([+−-]?\d+(?:\.\d+)?%?)(?=[（(，。层点）)]|兵力的盾甲|$)/g,'<mark>$1</mark>');
  function combatLines(e,start=0,end=e.lines.length){
   let rows='';
   for(let line=start;line<end;line++){
    const s=e.lines[line],side=s.startsWith('敌·')?'foe':s.startsWith('我·')?'ally':'';
    if(!side){rows+=`<div class="combatStep">${highlight(s)}</div>`;continue}
    const html=highlight(s).replace(/(触发|携带)战法【([^】]+)】/g,(full,verb,name)=>tacticIds.has(name)?`${verb}战法<button type="button" data-report-tactic="${tacticIds.get(name)}">【${name}】</button>`:full);
    const source=linkTreasure(html,e.treasures?.[line]);
    let effects='';
    while(line+1<end&&e.effectLines?.[line+1]){
     line++;effects+=`<span class="combatEffect">${linkTreasure(highlight(e.lines[line]),e.treasures?.[line])}</span>`;
    }
    rows+=`<div class="combatLine ${side}"><span>${source}${effects}</span></div>`;
   }
   return rows;
  }
  function openingLines(e){
   const stage=(title,rows)=>`<div class="teamBrief skillStage"><h5>【${title}】</h5>${rows||'<div class="combatStep">暂无战前记录</div>'}</div>`;
   return stage('武将战法',combatLines(e,0,e.treasureStart))+stage('武将宝物',combatLines(e,e.treasureStart));
  }
  const rounds=events.map((e,i)=>`<section data-phase="${i}"><h4 class="combatHeading">${i?'战斗阶段－第'+'一二三四五六七八'[i-1]+'回合':'被动与指挥阶段'}</h4>
   ${i===0?troopPreparations(e.initiative):''}<div class="combatOrder">${initiativeTable(e,colorNames)}</div>${i?combatLines(e):openingLines(e)}<div class="combatStep">${e.title} <small><span class="ally">我 ${e.left[0]}</span> · <span class="foe">敌 ${e.left[1]}</span></small></div></section>`).join('');
  const phases=[['team','队','队伍信息'],...events.map((e,i)=>[i,i?'一二三四五六七八'[i-1]:'被',i?e.title:'被动与指挥阶段']),['end','结','战斗结算']];
  return `<div class="combatTimeline"><div class="combatScroll" tabindex="0" aria-label="逐回合战报"><section data-phase="team"><h4 class="combatHeading">队伍信息</h4>${openingTeams(all,events[0].attributes)}${openingStats(events[0].attributes)}</section>${rounds}<section data-phase="end"><h4 class="combatHeading">战斗结算</h4>${all.map(u=>`<div class="combatLine ${u.side?'foe':'ally'}"><span>【${esc(u.name)}】余兵 ${u.hp}，伤害 ${u.damage}，治疗 ${u.heals}，暴击 ${u.crits||0} 次</span></div>`).join('')}</section></div><div class="combatRail" role="group" aria-label="跳转战斗阶段">${phases.map(([key,glyph,title])=>`<button type="button" aria-label="${title}" title="${title}" data-phase-jump="${key}" aria-pressed="${key==='team'}"><span>${glyph}</span></button>`).join('')}</div></div>`;
 }
 function report(result,seed,verdict=result.outcome){
   const {events,all}=result,[a,b]=events.at(-1).left;
   return `<div class="duelVerdict"><h2>${verdict}</h2><span>${events.length-1} 回合 · 种子 ${seed}</span><b>剩余兵力　我 ${a}　/　敌 ${b}</b></div>${analysisReportButton({mode:'single',seed,verdict,battle:analysisBattle(result)})}
   <div class="battleReport"><div class="reportTabs" role="group" aria-label="战报视图">${['战果','统计','详情'].map((title,i)=>`<button type="button" data-report-page="${i}" aria-pressed="${!i}">${title}</button>`).join('')}</div>
   <div data-report-panel="0"><div class="duelSides">${[0,1].map(side=>{
    const team=all.filter(u=>u.side===side),start=events[0].left[side],end=events.at(-1).left[side];
    return `<section class="resultSide ${side?'foe':'ally'}"><h4>${side?'敌方':'我方'}　${end} / ${start} 兵 · 兵损 ${start-end}</h4><div class="resultLine">${team.map(resultCard).join('')}</div></section>`;
   }).join('')}</div></div>
   <div data-report-panel="1" hidden><p class="duelLimit">宝物按槽位统计。一次发动命中多名目标只计一次，准备阶段不计。其他包含普攻、连击和兵种效果。控制按每个目标每次施加计数。</p>${reportStats(result)}</div>
   <div data-report-panel="2" hidden><h3>逐回合战报</h3>
    <p class="duelLimit"><b class="ally">左侧我方</b> · <b class="foe">右侧敌方</b>。双方战法结算后，武将宝物按同一出手顺序生效。缩进行显示属性变化，括号内为变化后的数值。点击「判断结果」查看先攻比拼。</p>
    ${roundDetails(events,all)}</div>
    <p class="duelLimit">本地估算 · ${result.uncertain.length?'仅部分模拟或尚未结算的宝物：'+esc(result.uncertain.join('、'))+'。':''}仅部分战法生效，青衿氅的属性修正按战报估算，非官方公式。阵石、装备词条与地形效果未计入。</p>
   </div>`;
 }
 const compareKey='dianjiang.compare.v1.'+playerName;
 let comparison=null;
 const root=$('drill'),normal=[...root.children].filter(el=>!el.classList.contains('title')&&!el.classList.contains('duelRules'));
 root.onpointerover=e=>{if(e.pointerType==='mouse'&&e.target.matches(tipSelector))showReportTip(e.target)};
 root.onpointerout=e=>{if(e.pointerType==='mouse'&&e.target===tipOwner)hideReportTip()};
 root.onfocusin=e=>{if(e.target.matches(tipSelector))showReportTip(e.target)};
 root.onfocusout=e=>{if(e.target===tipOwner)hideReportTip()};
 root.onkeydown=e=>{if(e.key==='Escape')hideReportTip()};
 document.addEventListener('pointerdown',e=>{if(e.target!==tipOwner)hideReportTip()},true);
 document.addEventListener('scroll',hideReportTip,true);
 window.addEventListener('resize',hideReportTip);
 root.querySelector('.title').insertAdjacentHTML('afterend',`<div id="compareBoard" hidden>
 <div class="compareHead"><h3 id="compareTitle">单队对比</h3><button id="compareRestart">重新复制原队</button><button id="compareNormal">普通演练 / 配置敌方</button></div>
 <p id="compareTech"></p><p>两套方案分别使用个人库，可跨方案复用。队内选择已用的武将或物品会交换位置。调整只保留在本浏览器的演练副本中。</p>
 <div class="duelSides" id="compareSides"></div>
 <div class="duelRun"><label>对战方式<select id="compareMode"><option value="duel">A、B 直接交手</option><option value="enemy">分别挑战同一敌队</option></select></label><label>每将兵力<input id="compareHP" type="number" min="100" max="50000" required></label><label>种子<input id="compareSeed" type="number" min="1" max="999999999" required></label><button id="compareRun" class="primary">开始对战</button></div>
 <p id="compareHint" role="status"></p><div id="compareResult"></div></div>`);
 const board=$('compareBoard');
 $('drillReport').onclick=$('compareResult').onclick=switchReportPage;
 $('compareRun').insertAdjacentHTML('beforebegin','<button type="button" id="compareNpc">选择 NPC</button>');
 $('compareRun').insertAdjacentHTML('afterend','<button type="button" id="compareBatch">批量演练 100 次</button>');
 $('compareNpc').onclick=()=>openGuards(state);
 function setComparison(on){board.hidden=!on;for(const el of normal)el.hidden=on;$('compareReturn').hidden=on||!comparison}
 root.querySelector('.title').insertAdjacentHTML('beforeend','<button id="compareReturn" hidden>返回单队对比</button>');
 const emptySlot=()=>({items:[0,0],weapon:'',mount:''});
 function fromHero(id){
  if(!id)return emptySlot();
  const slot={items:gearPair(id).map(x=>x||0)};
  for(const kind of ['weapon','mount'])slot[kind]=kitEntries(kind).find(([,v])=>v.owner===String(id))?.[0]||'';
  return slot;
 }
 function fromTeam(t){const members=positions(t);return {members,slots:members.map(fromHero),troop:t.troop||0,shape:t.shape||15501,positions:[...battleOrder(t)],cells:t.cells?.slice(),level:t.level}}
 function stash(){try{sessionStorage.setItem(compareKey,JSON.stringify(comparison))}catch{notice('浏览器未能保存对比副本',true)}}
 function startComparison(i){
  const team=poolState.teams[i];if(!team?.members.some(Boolean))return;
  const a=fromTeam(team);a.morale=state.morale[i]??100;comparison={index:i,sides:[a,structuredClone(a)],mode:'duel',hp:state.hp,seed:state.seed};
  setComparison(true);drawComparison();window.scrollTo(0,0);
 }
 window.drillComparing=()=>!board.hidden;
 window.resumeComparison=()=>{
  try{comparison=JSON.parse(sessionStorage.getItem(compareKey));if(!comparison)return;setComparison(true);drawComparison()}catch{comparison=null;setComparison(false)}
 };
 window.compareFromList=startComparison;
 $('compareReturn').onclick=()=>{setComparison(true);drawComparison()};
 $('compareRestart').onclick=()=>{if(confirm('用当前队伍重新覆盖两个对比副本？'))startComparison(comparison.index)};
 $('compareNormal').onclick=()=>{setComparison(false);render()};
 function choice(label,field,value,entries){
  return `<label>${label}<select data-compare-field="${field}">${entries.map(([k,n])=>`<option value="${esc(k)}" ${String(k)===String(value)?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`;
 }
 function renderSide(t,i){
  const letter=i?'B':'A';const troops=[[0,'未选兵种'],...Object.entries(armyRules.troops).map(([id,v])=>[id,v.name])];
  const formations=Object.entries(armyRules.shapes).map(([id,v])=>[id,v.name]);
  const roster=[[0,'空位'],...heroes.filter(h=>poolState.heroes[h.id]).map(h=>[h.id,h.camp+' · '+h.name])];
  const loot=[[0,'不佩戴'],...treasures.filter(x=>poolState.items[x.id]).map(x=>[x.id,`${personalItemName(x)} · ${poolState.items[x.id]} 级`])];
  const kits=kind=>[['','不穿戴'],...kitEntries(kind).map(([k,v])=>[k,heroGear.items[v.piece.id].name+' · '+(kitSummary(v.piece)||'无附加属性')+' · '+kitOwnerName(v)])];
  const members=units(t,i,t),cost=members.reduce((n,u)=>n+trainedQuality(byHero.get(u.id)).cost,0);
  return `<section class="duelSide ${i?'away':''}" data-compare-side="${i}"><div class="duelHeader"><h3>方案 ${letter}</h3><small>${t.level} 级 · ${cost} 御 · ${members.filter(u=>u.same).length}/3 匹配</small><button data-copy-side="${i}">复制${i?' A 到 B':' B 到 A'}</button></div>
   ${moraleField(i,t.morale,'方案 '+letter)}<div class="comparePair">${choice('兵种','troop',t.troop,troops)}${choice('阵型','shape',t.shape,formations)}</div>
   ${t.members.map((id,j)=>{
    const u=members.find(x=>x.j===j),gear=t.slots[j];
    const options=armyRules.shapes[t.shape].defaultEyes.map((p,k)=>[k,eyeNames[p-1]]);
    const spot=formationSpot(t,j);
    if(spot.slot<0)options.unshift([-1,spot.label]);
    const eye=choice('阵位','eye',spot.slot,options);
    return `<article data-compare-slot="${j}"><div class="duelPerson">${u?img(u.face,u.name,'duelFace'):'<span class="duelFace symbol">空</span>'}${choice(`队位 ${j+1}`,'hero',id||0,roster)}${eye}</div>${u?`<p>${u.stats.map((v,k)=>['武','智','统','先'][k]+' '+Math.floor(v)).join('　')} · ${u.bonus}</p>
     <small>${u.skills.map(s=>s?esc(s.name):'空槽').join(' / ')}</small><div class="comparePair">${choice('宝物 1','item0',gear.items[0],loot)}${choice('宝物 2','item1',gear.items[1],loot)}${choice('战具','weapon',gear.weapon,kits('weapon'))}${choice('坐骑','mount',gear.mount,kits('mount'))}</div>`:''}</article>`;
   }).join('')}</section>`;
 }
 function drawComparison(){
  const c=comparison;
  for(const side of c.sides){
   side.members.forEach((id,j)=>{
    if(!poolState.heroes[id]){side.members[j]=null;side.slots[j]=emptySlot();return}
    const kit=side.slots[j];kit.items=kit.items.map(n=>poolState.items[n]?n:0);
    for(const k of ['weapon','mount'])if(!poolState.kitLibrary[kit[k]])kit[k]='';
   });
  }
  $('compareTitle').textContent=`第 ${c.index+1} 队 · 单队对比`;
  $('compareTech').textContent='双方共用科技：'+Object.entries(statBonuses()).map(([k,n])=>k+' +'+n).join(' · ')+`。兵系科技按各方案实际匹配生效。${peakLevel()<30?'战具与坐骑尚未解锁，仅预配。':''}`;
  $('compareSides').innerHTML=c.sides.map(renderSide).join('');
  $('compareMode').value=c.mode;$('compareHP').value=c.hp;$('compareSeed').value=c.seed;
  const noEnemy=c.mode==='enemy'&&!state.npc&&!state.enemy.members.some(Boolean);
  $('compareBatch').disabled=$('compareRun').disabled=noEnemy||c.sides.some(s=>!s.members.some(Boolean));
  $('compareNpc').hidden=c.mode!=='enemy';
  $('compareHint').textContent=noEnemy?'请先在普通演练中配置敌方队伍。':$('compareRun').disabled?'双方至少各需一名武将。':c.mode==='duel'?'A 为我方，B 为敌方。每次使用相同种子可复现结果。':state.npc?`共同敌方：${npcTitle(state.npc)} · ${population(state.npc)} 兵。两场均使用守军原始兵力。`:`共同敌方：${names(state.enemy)} · ${state.enemy.level} 级。两场使用相同兵力和随机种子。`;
  $('compareResult').replaceChildren();stash();
 }
 function switchGear(t,j,k,value){
  const idx=k==='item0'?0:k==='item1'?1:-1,cur=t.slots[j];
  if(idx>=0){
   if(value)for(const slot of t.slots){const pos=slot.items.indexOf(value);if(pos>=0){slot.items[pos]=cur.items[idx];break}}
   cur.items[idx]=value;
  }else{
   const prior=value&&t.slots.find(s=>s[k]===value);if(prior)prior[k]=cur[k];cur[k]=value;
  }
 }
 board.onchange=e=>{
  e.stopPropagation();const x=e.target,k=x.dataset.compareField,c=comparison;
  if(x.dataset.morale!==undefined){
   if(!x.checkValidity()){x.reportValidity();x.value=c.sides[+x.dataset.morale].morale??100;return}
   c.sides[+x.dataset.morale].morale=+x.value;
  }else if(x.id==='compareMode')c.mode=x.value;
  else if(x.id==='compareHP'||x.id==='compareSeed'){
   if(!x.checkValidity()){x.reportValidity();$('compareBatch').disabled=$('compareRun').disabled=true;$('compareResult').replaceChildren();return}
   c[x.id==='compareHP'?'hp':'seed']=+x.value;
  }else if(k){
   const t=c.sides[+x.closest('[data-compare-side]').dataset.compareSide],j=+x.closest('[data-compare-slot]')?.dataset.compareSlot,n=+x.value;
   if(k==='shape'){t.shape=n;t.positions=[0,1,2];delete t.cells}
   else if(k==='troop')t.troop=n;
   else if(k==='eye'&&n>=0){const cells=teamCells(t);moveCell(cells,j,boardFor(t.shape).eyes[n]);setTeamCells(t,cells)}
   else if(k==='hero'){
    const prev=t.members.indexOf(n);
    if(prev>=0){[t.members[j],t.members[prev]]=[n,t.members[j]];[t.slots[j],t.slots[prev]]=[t.slots[prev],t.slots[j]]}
    else{
     t.members[j]=n||null;t.slots[j]=emptySlot();const fresh=fromHero(n);
     for(const kind of ['weapon','mount'])if(!t.slots.some(s=>s[kind]===fresh[kind]))t.slots[j][kind]=fresh[kind];
     fresh.items.forEach((it,l)=>{if(!t.slots.some(s=>s.items.includes(it)))t.slots[j].items[l]=it});
    }
   }else switchGear(t,j,k,k.startsWith('item')?n:x.value);
  }else return;
  drawComparison();
 };
 board.onclick=e=>{
  const copy=e.target.closest('[data-copy-side]');if(!copy)return;const i=+copy.dataset.copySide;
  comparison.sides[i]=structuredClone(comparison.sides[1-i]);drawComparison();
 };
 function comparisonMatches(){
  const {sides,mode,hp}=comparison;
  const testSide=(index,side)=>units(sides[index],side,sides[index]);
  if(mode==='duel')return [{title:'方案 A 对方案 B',labels:['方案 A','方案 B'],sides:[testSide(0,0),testSide(1,1)]}];
  return [0,1].map(i=>{
   const foe=foeUnits(state),label=`方案 ${i?'B':'A'}`;
   if(!state.npc)for(const u of foe)u.hp=u.max=hp;
   return {title:`${label} 对 ${state.npc?npcTitle(state.npc):names(state.enemy)}`,labels:[label,'敌方'],sides:[testSide(i,0),foe]};
  });
 }
 $('compareBatch').onclick=()=>runBatch($('compareResult'),comparison.seed,comparisonMatches());
 $('compareRun').onclick=()=>{
  const {mode,seed}=comparison,matches=comparisonMatches();
  const html=(r,title)=>`<section><h3>${esc(title)}</h3>${report(r,seed)}</section>`;
  const total=(units,k)=>units.reduce((n,u)=>n+u[k],0);
  let output='';
  if(mode==='duel'){
   const r=battle(matches[0].sides,seed);
   const verdict=r.outcome==='我方胜利'?'方案 A 胜':r.outcome==='我方战败'?'方案 B 胜':'八回合平局';
   output=html(r,verdict+' · 我方 A 对敌方 B');
  }else{
   const results=matches.map(m=>battle(m.sides,seed));
   output=`<div class="duelTable"><table><thead><tr><th>方案</th><th>结果</th><th>我方兵损</th><th>敌方兵损</th><th>伤害</th><th>恢复</th></tr></thead><tbody>${results.map((r,i)=>{const allies=r.all.filter(u=>!u.side),foes=r.all.filter(u=>u.side);return `<tr><th>${i?'B':'A'}</th><td>${r.outcome}</td><td>${total(allies,'max')-total(allies,'hp')}</td><td>${total(foes,'max')-total(foes,'hp')}</td><td>${total(allies,'damage')}</td><td>${total(allies,'heals')}</td></tr>`}).join('')}</tbody></table></div>`+results.map((r,i)=>html(r,matches[i].title)).join('');
  }
  $('compareResult').innerHTML=output;$('compareResult').scrollIntoView({block:'start'});
 };
})();
