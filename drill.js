'use strict';
(()=>{
 const css=document.createElement('link');css.rel='stylesheet';css.href='/drill.css';document.head.append(css);
 const terrains=['平原','高原','山地','山谷','河流','沼泽'];
 const terrainName=value=>terrains.includes(value)?value:'未指定';
 const terrainControl=id=>`<label class="drillTerrain">战场地形 <select id="${id}" title="双方共用，切换后可用相同种子重新演练"><option value="">未指定</option>${terrains.map(t=>`<option>${t}</option>`).join('')}</select></label>`;
 $('mine').insertAdjacentHTML('afterend',`<section id="drill" class="wrap" hidden>
 <div class="title"><h2>对战演练 <small>本地模拟</small></h2>
 <small id="drillRuleNotice" hidden>已应用本机校验参数，说明中的数值为默认值</small><button id="tempOpen" aria-haspopup="dialog">临时配队库</button><button id="drillBack">前往我的队伍</button></div>
 <div class="duelSides drillDecks"><section class="duelSide"><div class="duelHeader"><h3>我方</h3><button type="button" id="relayAddAlly" aria-label="我方增加接战队伍">＋ 增加接战队伍</button></div>
 <div class="relayTabs" id="allyTabs" role="group" aria-label="我方出战顺序"></div>
 <div class="duelHeader"><select id="allyIndex" aria-label="我方队伍"></select><button type="button" id="tempAllySave">存入临时库</button><button type="button" id="tempAllyUpdate" hidden>更新临时队</button></div><div id="allyMorale"></div><div id="allyPreview"></div></section>
 <section class="duelSide away"><div class="duelHeader"><h3>敌方</h3><button type="button" id="relayAdd" aria-label="敌方增加接战队伍">＋ 增加接战队伍</button></div>
 <div class="relayTabs" id="foeTabs" role="group" aria-label="敌方出战顺序"></div>
 <div class="foeMineTools"><select id="foeMine" aria-label="从我的队伍选择敌队"></select><button type="button" id="mirrorAlly">与我方相同</button><button id="tempFoeSave" type="button">存入临时库</button></div>
 <div class="duelHeader foeTools"><select id="foePreset" aria-label="敌方模板和已保存队伍"></select><button class="primary" id="pickNpc">NPC 库</button><button id="saveFoe" type="button">保存敌队</button><button id="savedFoes" type="button">已保存敌队</button></div><div id="foeMorale"></div>
 <details id="foeBonuses"><summary>敌方技术与建筑加成 <small id="foeBonusSummary"></small></summary>
 <div class="foeBonusTools"><span id="foeBonusScope"></span><button type="button" id="copyFoeTech">套用我的加成</button><button type="button" id="clearFoeTech">清空加成</button></div>
 <div id="foeBonusFields"></div></details><div id="foePreview"></div></section></div>
 <div class="duelRun">
  <div class="runSettings">
   <label><span>每将兵力<small>（NPC 除外）</small></span><input type="number" id="drillHP" min="100" max="50000" required></label>
   <div class="seedGroup"><label>演练种子<input id="drillSeed" type="number" min="1" max="999999999" required></label><button id="newSeed">换种子</button></div>
  </div>
  <div class="runActions"><div class="drillStart">${terrainControl('drillTerrain')}<button class="primary" id="fightNow">开始演练</button></div><button id="fightBatch">批量演练 100 次</button></div>
 </div>
 <section class="duelRules relayBox"><b>多队接战</b> · 我方最多 2 队，敌方最多 3 队。点击队号分别配置，按编号依次出战。
 <div class="relaySettings"><label>连续平局处理 <select id="relayRule"><option value="timeout">超时平局（试算）</option><option value="exercise">军演 · 连平 4 场我方溃败</option><option value="balance">连平 5 场比剩余兵力（参考天锋赛）</option></select></label>
 <label id="relayLimitLabel">超时场数 <input id="relayLimit" type="number" min="1" max="10" value="5"></label><label>死兵率（试算） <input type="number" id="relayDeath" min="0" max="100" value="30"> %</label></div>
 <p>每场最多 8 回合。平局原队再战，败方退场，胜方迎战下一队。续战前伤兵全部恢复，下场入场兵力 = 本场入场兵力 − 本场死兵。死兵按每将当场兵损和死兵率估算。</p></section>
 <p id="drillMessage" role="status"></p><details class="duelRules"><summary>模拟范围与计算说明</summary>
 <p>盾兵接敌按实战样例试算：盾兵对盾兵首回合前两次移动只举盾推进，第三次起移动到相邻格（含斜角）可接普攻。已在射程内则正常普攻。举盾产生的盾甲暂按最多吸收每击伤害的 85% 并向下取整，其他护盾优先结算。武力攻击造成兵损时，招降基数暂计入举盾抵挡量，最多补回自身伤兵。</p>
 <p>玉具剑按回合开始时的损兵比例试算：满兵按面板的 30% 生效，随损兵比例线性升至面板值。兕虎甲兵按存活队员的剩余兵力占比判断，并列最低算自身；恢复率按 60% ×（1 + 已损兵力比）试算。损兵修正曲线尚未完全实测。</p>
 <p>镇军印的统率倍率暂借青衿氅的属性样本曲线估算，不是官方公式。可在镇军印携带者卡片「战报校准」填入实测的未衰减免伤。免伤分武力、智力两路，按战报暂估超过 50% 后叠加衰减。麈尾扇按每个施加者每回合首次施加负面状态判定，两种效果暂按等概率试算。</p>
 <p>先攻排序，普通攻击优先就近前排；每轮前三次为移动与普攻阶段，第四次按宝物槽序判定主动技能。八回合仍有双方存活即平局。</p>
 <p>战前技能和第 1 回合共用一次出手判定。第 2 回合起，每回合按存活武将的当前先攻重新排序，再逐将处理战法、宝物和连带状态。太平要术随机选 2～3 名目标，人数按等概率试算。奇策集按每个目标每回合首次受负面效果判定，承疗减少与碧血佩按智力、獬豸冠按统率估算。回合开始阶段施加的持续伤害在本回合首次普攻行动前结算。主动阶段新增的持续伤害及行动中新增的溃逃从下回合首次普攻行动前起结算，其他普攻中新增的持续伤害暂按回合末结算。</p>
 <p>战意按出战时的数值计算，连战期间保持不变。80～100 点不影响伤害和治疗，40～79 点降低 25%，0～39 点降低 50%。战意只影响本队造成的伤害和施加的治疗。</p>
  <p>模拟参数：双方同起始兵力，可分别修改；近战射程 1 格，弓系 3 格。普攻基础伤害率 40%，按当前兵力、攻防属性差、克制和增免伤估算。数值曲线按单场战报校准，非官方公式；保留暴击、闪避、选敌与技能概率，不额外随机浮动每一击。敌我同速时先手各半，先攻不同时每次比拼的反超概率低于 10%（本地试算），差值超过 40 时高者必先手。治疗最多回复本次演练中已损兵力。</p>
  <p>我方队伍与「我的」双向同步，兵力和战意只用于演练。敌方套用个人队伍时会复制培养、宝物、装备、战法和科技，之后独立编辑。除资源地守军外，每支敌队可独立设置属性科技、兵系科技与阵营图腾。未设置等级的专属宝物按满级预览。仅部分战法、宝物及兵种特性参与结算。暴击基础增伤 50%，青衿氅按两份战报估算最高属性修正，横槊赋诗另加 20%。战具和坐骑随最高队伍等级达到 30 级解锁。阵石作用于周围八格内的阵眼。属性修正按说明基础值试算，地形与未模拟的联动会在战报中标明。</p></details>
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
  // Older drafts stored treasure-only fields on both worn and spare equipment.
  for(const kit of [c.customKits,...Object.values(c.heroKit)])for(const piece of Object.values(kit)){
   if(piece){delete piece.level;delete piece.stars}
  }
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
 if(!terrains.includes(state.terrain))state.terrain='';
 // Never apply an old browser draft over a saved personal team.
 if(state.tempAlly?.enemy)restoreEnemy(state.tempAlly.enemy);
 const allyTeam=index=>index===-2?state.tempAlly?.enemy:poolState.teams[index];
 const allyUnits=index=>index===-2?units(allyTeam(index),0,null,index,state.tempAlly.hp,state.tempAlly.morale):units(allyTeam(index),0,null,index);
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
  const teamChoices=()=>((!allyTab&&state.tempAlly)?opt(-2,'临时 · '+(state.tempAlly.name||'未存档副本')):'')+poolState.teams.map((t,i)=>{
   if(i===(allyTab?state.ally:relay.ally))return '';
   return opt(i,`第 ${i+1} 队 · ${names(t)}`);
  }).join('');
 const own=()=>allyTeam(state.ally);
 // APK GameHelpTips_Supply and BattleRecordSupplyType_1–3.
 state.morale??={};
 document.body.insertAdjacentHTML('beforeend',`<dialog id="foeLibrary" aria-labelledby="foeLibraryTitle">
  <div class="top"><h3 id="foeLibraryTitle">已保存敌队</h3><button id="closeFoeLibrary" type="button">关闭</button></div>
  <form id="foeSaveForm"><label for="foeName">队伍名称</label><input id="foeName" maxlength="40" required autocomplete="off" aria-describedby="foeSaveTarget"><button type="button" id="foeSaveNew" hidden>取消选择</button><button type="submit" id="foeSaveSubmit" class="primary">新建保存</button><small id="foeSaveTarget" aria-live="polite"></small></form>
  <p id="foeSaveHint" role="status"></p><div id="foeTransfers"><strong id="foeChooseLabel" hidden>选择要覆盖的敌队</strong><input type="search" id="foeSearch" placeholder="搜索队伍名称或武将" aria-label="搜索已保存敌队">
   <button id="pasteFoes" type="button">粘贴敌队</button><button id="copyFoes" type="button">复制全部</button>
   <button id="importFoes" type="button">导入敌队</button><button id="exportFoes" type="button">导出全部</button><input type="file" id="foeFile" accept=".json,application/json" hidden></div><div id="foeList"></div>
 </dialog>
 <dialog id="foeOverwrite" aria-labelledby="foeOverwriteTitle" aria-describedby="foeOverwriteMessage">
  <div class="top"><h3 id="foeOverwriteTitle">覆盖已保存的敌队？</h3></div>
  <p id="foeOverwriteMessage">将用当前敌队覆盖「<strong id="foeOverwriteName"></strong>」。原有的队伍配置、兵力、战意、科技和建筑等级将被替换。</p>
  <form method="dialog"><button value="cancel" autofocus>取消</button><button class="primary" value="overwrite">确认覆盖</button></form>
 </dialog>`);
 document.body.insertAdjacentHTML('beforeend',`<dialog id="drillAIBox" aria-labelledby="drillAITitle"><div class="top"><h3 id="drillAITitle">AI 战报分析</h3><button type="button" id="drillAIClose">关闭</button></div><p id="drillAIStatus" role="status"></p><div id="drillAIAnswer" class="drillAIAnswer"></div></dialog>`);
 const drillAI=$('drillAIBox'),drillAIStatus=$('drillAIStatus'),drillAIAnswer=$('drillAIAnswer');
 $('drillAIClose').onclick=()=>drillAI.close();
 const analysisPayloads=new Map();let analysisBusy=false;
 function analysisId(payload){let hash=2166136261;for(const c of JSON.stringify(payload))hash=Math.imul(hash^c.charCodeAt(0),16777619);return `ai-${(hash>>>0).toString(36)}`}
 const analysisButton=payload=>{
  const id=analysisId(payload);analysisPayloads.set(id,payload);
  if(analysisPayloads.size>100&&document.querySelectorAll){
   const visible=new Set(Array.from(document.querySelectorAll('[data-drill-ai]'),b=>b.dataset.drillAi));
   for(const key of [...analysisPayloads.keys()].slice(0,-50))if(!visible.has(key))analysisPayloads.delete(key);
  }
  return `<button type="button" class="primary drillAIButton" data-drill-ai="${id}">AI 解析本场战报</button>`;
 };
 function analysisBuild(u){
  const morale=u.opening?.morale;
  return {side:u.side?'敌方':'我方',id:u.id,name:u.name,camp:u.camp,兵种:armyRules.troops[u.troop]?.name||'未选兵种',兵系:u.arm,
   等级:u.opening?.level,阵型:u.opening?.formation,战意:morale?.n??morale,位置:u.positionLabel||eyeNames[u.cell-1]||u.row,站位加成:u.bonus,兵种匹配:u.same,
   先攻:u.statSteps?.final?.[3]??u.stats?.[3],四维:u.statSteps?.final||u.stats,起始兵力:u.max,...u.allocation,
   tactics:(u.tactics||[]).map(id=>byTactic.get(id)?.name||String(id)),
   treasures:(u.skills||[]).map(s=>s&&{name:s.name,type:s.type,level:s.level,stars:s.stars,chance:s.chance,效果:s.desc}),
   附加技能:u.traits?.map(t=>({来源:traitStages[t.kind],名称:t.name,锁定:t.locked,效果:t.desc}))};
 }
 function analysisUnit(u){
  return {side:u.side?'敌方':'我方',name:u.name,actions:(u.actions||[]).map(a=>({name:a.name,count:a.count,damage:a.damage,heals:a.heals})),
   词条触发:u.traitActions?.map(a=>[a.name,a.status,a.count]),max:u.max,hp:u.hp,damage:u.damage,heals:u.heals,received:u.received,blocked:u.blocked,recovered:u.recovered,crits:u.crits,evaded:u.evaded,resisted:u.resisted,tacticCount:u.tacticCount,inflicted:u.inflicted,suffered:u.suffered};
 }
 function analysisBattle(result,full=true){
  return {战场地形:terrainName(result.terrain),outcome:result.outcome,uncertain:result.uncertain,rounds:Math.max(0,(result.events?.length||1)-1),left:result.events?.map(e=>e.left),
   initiative:result.events?.map(e=>(e.initiative||[]).map(x=>full?{name:x.name,side:x.side?'敌方':'我方',speed:x.speed,reason:x.reason}:[x.side?'敌方':'我方',x.name,x.speed])),
   units:(result.all||[]).map(u=>full?{...analysisBuild(u),...analysisUnit(u)}:analysisUnit(u))};
 }
 function analysisLineups(match){
  return (match.teams||match.sides.map(side=>[side])).flatMap((teams,i)=>teams.map((team,j)=>({阵营:match.labels[i],队号:j+1,units:team.map(analysisBuild)})));
 }
 function analysisRelay(r,match){
  const stages=r.logs.map(log=>({number:log.number,teams:log.index.map(x=>x+1),reason:log.reason,loser:log.loser<0?'平局':log.loser?'敌方':'我方',losses:log.losses,battle:analysisBattle(log.result,false)}));
  const summary={outcome:r.outcome,count:r.count,loss:r.loss,lineups:analysisLineups(match),stages};
  // Long chains can repeat the same lineups for many draws. Retain the decisive stage in detail.
  if(new Blob([JSON.stringify(summary)]).size>115000){
   for(const {battle} of stages.slice(0,-1)){
    delete battle.initiative;delete battle.units;battle.left=battle.left?.slice(-1);
   }
   summary.精简说明='末场前仅保留判定、剩余兵力与兵损';
  }
  return summary;
 }
 function analysisBatch(match,rows){
  const wins=rows.filter(r=>r.outcome==='我方胜利').length,losses=rows.filter(r=>r.outcome==='我方战败').length;
  const 兵损=match.labels.map((阵营,i)=>{
   const values=rows.map(r=>r.loss[i]);
   return {阵营,平均:+(values.reduce((a,b)=>a+b,0)/rows.length).toFixed(2),最低:Math.min(...values),最高:Math.max(...values)};
  });
  return {title:match.title,战场地形:terrainName(match.terrain),labels:match.labels,lineups:analysisLineups(match),场次:rows.length,首方胜:wins,首方负:losses,平局:rows.length-wins-losses,兵损};
 }
 function analysisReportButton(payload){
  const switchTeam=payload.mode==='batch'?payload.groups.some(g=>g.首方胜*2<=g.场次):(payload.relay||payload.battle).outcome!=='我方胜利';
  return `<div class="drillAITools">${analysisButton(payload)}<small>分析阵型、技能、战法与加点${switchTeam?'，推荐替代队伍':''}。点击向已配置的 AI 发送战报、可选战法和宝物摘要${switchTeam?'，以及已有队伍和武将摘要':''}。</small></div>`;
 }
 function analysisMarkdown(MarkdownIt,answer){
  const md=new MarkdownIt({html:false,breaks:true,linkify:false}).disable(['image','link','autolink']);
  md.renderer.rules.table_open=()=>'<div class="analysisTable" tabindex="0"><table>';
  md.renderer.rules.table_close=()=>'</table></div>';
  const wrapped=answer.match(/^```(?:markdown|md)\s*\n([\s\S]*?)\n```$/i);
  return md.render(wrapped?wrapped[1]:answer);
 }
 async function renderAnalysis(target,answer){
  try{
   const {default:MarkdownIt}=await import('./vendor/markdown-it/markdown-it.esm.min.mjs');
   target.innerHTML=analysisMarkdown(MarkdownIt,answer);
   return true;
  }catch{
   target.textContent=answer;
   return false;
  }
 }
 async function runDrillAnalysis(id){
  if(analysisBusy){drillAI.showModal();return}
  const payload=analysisPayloads.get(id);if(!payload)return;
  analysisBusy=true;drillAIAnswer.textContent='';drillAIStatus.textContent='正在复盘对局，核对阵容和培养方案…';drillAI.showModal();
  try{
   const res=await fetch('/api/drill-analysis',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:playerName,report:payload})});
   const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.message||'AI 战报分析失败，请稍后重试。');
   const answer=data.answer?.trim();if(!answer)throw Error('AI 没有返回分析内容。');
   drillAIStatus.textContent=`${payload.verdict||payload.title} · 种子 ${payload.seed} · 本地试算，建议需复测`;
   if(!await renderAnalysis(drillAIAnswer,answer))drillAIStatus.textContent+=' · 排版加载失败，已显示原文';
   drillAIAnswer.scrollTop=0;
  }catch(e){drillAIStatus.textContent=`分析失败：${e.message||'本地服务未响应。'}`}finally{analysisBusy=false}
 }
 function snapshotFoe(entry){
  const morale=foeMorale(entry)??100;
  if(entry.npc)return {npc:structuredClone(entry.npc),npcSpeed:entry.npcSpeed??true,morale};
  const hp=[0,1,2].map(j=>(entry===state?state.individual[`1:0:${j}`]:entry.hp[j])??state.hp);
  return {enemy:structuredClone(entry.enemy),hp,morale};
 }
 function applyFoe(copy){
  const entry=editingFoe();
  if(copy.npc){entry.npc=copy.npc;entry.npcSpeed=copy.npcSpeed}
  else{
   delete entry.npc;entry.enemy=restoreEnemy(copy.enemy);
   if(foeTab)entry.hp=copy.hp;
   else copy.hp.forEach((hp,j)=>state.individual[`1:0:${j}`]=hp);
  }
  if(foeTab)entry.morale=copy.morale;else state.morale.foe=copy.morale;
 }
 function loadFoe(i){
  const saved=savedFoes[i];if(!saved)return;
  applyFoe(structuredClone(saved));
  if($('foeLibrary').open)$('foeLibrary').close();
  const persisted=save();render();
  if(persisted)notice(`已将「${saved.name}」载入敌方第 ${foeTab+1} 队`);
 }
 function foeControls(){
  const entry=editingFoe();
  $('saveFoe').disabled=foesBusy||(!entry.npc&&!entry.enemy.members.some(Boolean));
  $('savedFoes').disabled=foesBusy;
  $('savedFoes').textContent='已保存敌队 · '+(foesReady?savedFoes.length:foesBusy?'…':'重试');
  $('copyFoes').disabled=$('exportFoes').disabled=!savedFoes.length;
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
 let overwriteFoe=null,foeNameDraft='';
 function nextFoeName(){
  const base=$('foeName').value.trim(),taken=new Set(savedFoes.map(e=>e.name));
  let name=base;
  for(let n=2;taken.has(name);n++){
   const suffix=` (${n})`;
   name=Array.from(base).slice(0,40-suffix.length).join('').trimEnd()+suffix;
  }
  return name;
 }
 function showSaveTarget(){
  const selected=overwriteFoe!==null,input=$('foeName');
  input.readOnly=selected;$('foeSaveNew').hidden=!selected;
  $('foeSaveSubmit').textContent=selected?'覆盖保存':'新建保存';
  const name=selected?overwriteFoe:nextFoeName();
  $('foeSaveTarget').textContent=selected?`将覆盖「${name}」，保留原队名。`:name!==input.value.trim()?`已有同名敌队，将新建「${name}」。`:'不选存档即新建，重名自动编号。';
 }
 function chooseFoe(name){
  if(overwriteFoe===null)foeNameDraft=$('foeName').value;
  overwriteFoe=name===overwriteFoe?null:name;
  $('foeName').value=overwriteFoe??foeNameDraft;
  showSaveTarget();
  for(const button of $('foeList').querySelectorAll('[data-overwrite-foe]')){
   button.setAttribute('aria-pressed',String(savedFoes[+button.dataset.overwriteFoe]?.name===overwriteFoe));
  }
 }
 $('foeName').oninput=showSaveTarget;
 $('foeSaveNew').onclick=()=>chooseFoe(null);
 function savedFoeMembers(e){
  if(e.npc)return e.npc.units.map(u=>({name:u.name,face:byHero.get(u.id)?.face,
   skills:[u.innateName,...u.items.map(x=>x.name)].filter(Boolean),tactics:u.tactics.map(x=>x.name||byTactic.get(x.id)?.name).filter(Boolean)}));
  const pool=e.enemy.config||{};
  return e.enemy.members.map((id,j)=>{
   if(!id)return null;
   const h=byHero.get(id),items=pool.equipment?.[id]||e.enemy.builds?.[j]?.items||[];
   const freeSkills=items.filter(Boolean).map(n=>byItem.get(n)).filter(Boolean).map(t=>personalItemName(t,pool));
   return {name:h?.name||`武将 ${id}`,face:h?.face,skills:[h?.mainSkill?.name,...freeSkills].filter(Boolean),
    tactics:(pool.tacticSlots?.[id]||[]).filter(Boolean).map(n=>byTactic.get(n)?.name||`战法 ${n}`)};
  });
 }
 function foeChoice(e,i,meta,q){
  const members=savedFoeMembers(e);
  if(q&&![e.name,...members.flatMap(m=>m?[m.name,...m.skills,...m.tactics]:[])].join(' ').toLowerCase().includes(q))return '';
  const roster=members.map(m=>m?`<span class="foeChoiceHero">${img(m.face,m.name,'foeChoiceFace')}<span><b>${esc(m.name)}</b><small>技能　${esc(m.skills.join(' · ')||'无')}</small>${m.tactics.length?`<small>战法　${esc(m.tactics.join(' · '))}</small>`:''}</span></span>`:'<span class="foeChoiceEmpty">空位</span>').join('');
  return `<button type="button" class="foeChoice" data-overwrite-foe="${i}" aria-pressed="${overwriteFoe===e.name}"><span class="foeChoiceHead"><strong>${esc(e.name)}</strong><small>${esc(meta)} · 战意 ${Number(e.morale)}</small></span><span class="foeChoiceRoster">${roster}</span></button>`;
 }
 function listFoes(){
  const q=$('foeSearch').value.trim().toLowerCase();
  const saving=!$('foeSaveForm').hidden;
  $('foeList').innerHTML=savedFoes.map((e,i)=>{
   const meta=e.npc?'NPC · '+guardLabel(e.npc):`${e.enemy.level} 级 · ${armyRules.troops[e.enemy.troop]?.name||'未选兵种'} · ${armyRules.shapes[e.enemy.shape||15501].name}`;
   if(saving)return foeChoice(e,i,meta,q);
   const roster=foeNames(e);
   if(!(e.name+' '+roster).toLowerCase().includes(q))return '';
   return `<article><div><strong>${esc(e.name)}</strong><span>${esc(roster)}</span><small>${esc(meta)} · 战意 ${Number(e.morale)}</small><small>${esc(foeBonusSummary(e))}</small></div><button type="button" class="primary" data-load-foe="${i}">选用</button><button type="button" data-temp-foe="${i}">存入临时库</button><button type="button" data-copy-foe="${i}">复制</button><button type="button" data-export-foe="${i}">导出</button><button type="button" data-delete-foe="${i}">删除</button></article>`;
  }).join('')||`<p>${q?'没有匹配的队伍。':saving?'还没有存档，点击「新建保存」即可保存第一支敌队。':'还没有存档。配置敌方队伍后，点击「保存敌队」。'}</p>`;
  $('foeList').scrollTop=0;
 }
 async function openFoes(saving){
  if(foesBusy||((saving||!foesReady)&&!await refreshFoes()))return;
  const entry=editingFoe();
  overwriteFoe=null;
  $('foeLibraryTitle').textContent=saving?`保存敌方第 ${foeTab+1} 队`:'已保存敌队';
  $('foeSaveForm').hidden=$('foeChooseLabel').hidden=!saving;
  $('pasteFoes').hidden=$('copyFoes').hidden=$('importFoes').hidden=$('exportFoes').hidden=saving;
  $('foeSearch').placeholder=saving?'搜索队名、武将、技能或战法':'搜索队伍名称或武将';
  $('foeSaveHint').textContent=saving?`将保存当前配置、兵力和战意。${foeBonusSummary(entry)}`:`选用后会替换敌方第 ${foeTab+1} 队及其科技和建筑等级。编辑副本不会改变存档。`;
  $('foeSearch').value='';
  if(saving){$('foeName').value=(entry.npc?guardLabel(entry.npc):names(entry.enemy)).slice(0,40);showSaveTarget()}
  listFoes();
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
   e.preventDefault();const name=overwriteFoe??nextFoeName(),entry=editingFoe();
   const button=$('foeSaveSubmit');
   if(!name){$('foeSaveHint').textContent='保存失败：请输入队伍名称。';$('foeName').focus();return}
   if(!entry.npc&&!entry.enemy.members.some(Boolean)){$('foeSaveHint').textContent='保存失败：敌队至少需要一名武将。';return}
   const overwrite=overwriteFoe===null?[]:[overwriteFoe];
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
   finally{button.disabled=false;showSaveTarget()}
  };
 async function exportFoes(rows,copy=false){
  const exportedAt=new Date().toISOString();
  const data={format:'dianjiang.foes',schemaVersion:1,exportedAt,savedFoes:rows};
  if(copy){
   if(await copyTransfer(data,'敌队数据'))$('foeSaveHint').textContent=`已复制 ${rows.length} 支敌队，可用「粘贴敌队」导入。`;
   return;
  }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json;charset=utf-8'}));
  a.download=`点将台-敌队-${rows.length}队-${exportedAt.replace(/[:.]/g,'-')}.json`;
  try{$('foeLibrary').append(a);a.click()}
  finally{a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
 }
 $('exportFoes').onclick=()=>exportFoes(savedFoes);
 $('copyFoes').onclick=()=>exportFoes(savedFoes,true);
 $('pasteFoes').onclick=()=>transferDialog('敌队数据','',importFoes);
 $('importFoes').onclick=()=>$('foeFile').click();
 $('foeFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  return importFoes(file);
 };
 async function importFoes(file){
  const hint=$('foeSaveHint');
  if(file.size>8*1024*1024){hint.textContent='敌队数据不能超过 8 MB。';return}
  let data;
  try{data=JSON.parse(await file.text())}catch{hint.textContent='无法读取 JSON，请检查敌队数据是否完整。';return}
  if(data?.format==='dianjiang.player'){hint.textContent='这是完整个人备份，请在「我的」中导入。';return}
  const rows=data?.savedFoes;
  if(data?.format!=='dianjiang.foes'||data.schemaVersion!==1||!Array.isArray(rows)||!rows.length||rows.length>500||rows.some(r=>typeof r?.name!=='string'||!r.name.trim())){
   hint.textContent='请使用已保存敌队中复制或导出的敌队 JSON。';return;
  }
  const names=new Set(savedFoes.map(r=>r.name)),overwrite=rows.map(r=>r.name.trim()).filter(n=>names.has(n));
  if(!$('foeLibrary').open||!confirm(`导入 ${rows.length} 支敌队？${overwrite.length?`将覆盖 ${overwrite.length} 支同名队伍：${overwrite.slice(0,3).join('、')}${overwrite.length>3?'…':''}。`:''}其他存档不变。`))return;
  if(await requestFoes('merge',{savedFoes:rows,overwrite})){
   $('foeSearch').value='';listFoes();hint.textContent=`已导入 ${rows.length} 支敌队，覆盖 ${overwrite.length} 支同名队伍。`;
  }
 }
 $('foeList').onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.overwriteFoe!==undefined)return chooseFoe(savedFoes[+b.dataset.overwriteFoe].name);
  if(b.dataset.loadFoe!==undefined)return loadFoe(+b.dataset.loadFoe);
  if(b.dataset.tempFoe!==undefined)return saveTemporaryButton(b,()=>savedFoes[+b.dataset.tempFoe],$('foeSaveHint'));
  if(b.dataset.copyFoe!==undefined)return exportFoes([savedFoes[+b.dataset.copyFoe]],true);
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
 function moraleField(key,value,label,name=''){
  const m=moraleRule(value);
  return `<label class="moraleField">战意 <input type="number" ${name?`name="${name}"`:`data-morale="${key}"`} aria-label="${label}战意" min="0" max="100" step="1" required value="${m.n}"><small data-penalty="${m.penalty}">${m.name} · 伤害和治疗${m.penalty?' −'+m.penalty+'%':'不变'}</small></label>`;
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
  const alliance=wuAlliance(n.units.map((u,i)=>({...u,camp:camps[i]})),u=>(u.tactics||[]).map(t=>t.id));
  const rainbow=new Set(camps).size===3&&n.units.flatMap(u=>u.items).filter(t=>t.id===11404).length===1;
  const bonuses=isLandGuard(n)?{landGuard:true}:openingBonuses(n,n.units.map(u=>u.id),arm);
  return n.units.map(u=>{
   const j=u.slot-1,h=byHero.get(u.id),cell=shape.defaultEyes[j],front=cell<=3,[row,bonus]=shape.rows[j];
   const same=!!h?.arms.includes(arm),camp=h?.camp||'NPC'+u.npcId,sameCamp=camps.filter(c=>c===camp).length;
   const campRate=alliance||rainbow||sameCamp===3?10:sameCamp===2?3:0,speedBonus=same&&speed!==false;
   const statSteps=statStages(u.stats,{campRate,troopMatch:speedBonus,family:arm,...bonuses});
   const stats=statSteps.final;
   const lv=h?.mainSkill.id===u.innate?h.byQuality[0].skillLevels[u.innateLevel-1]:null;
   const first={name:u.innateName,level:u.innateLevel,type:lv?h.mainSkill.type:null,desc:lv?.description||'',chance:lv?.chancePct||0,params:lv?.parameters||[]};
   return {side:1,j,id:u.id,npcId:u.npcId,name:u.name,camp,face:h?.face,...(u.star!=null?{heroStars:u.star}:{}),arm,troop:n.troop,row,bonus,slot:j,cell,front,same,stats,campRate,sameCamp,statSteps,baseSpeed:u.stats[3],speedBonus,
    opening:{level:u.level??n.level,formation:shape.name,npc:true,guardName:n.name,morale,alliance:alliance?.id,...bonuses},cost:h?.cost,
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
  // 弦惊的满级固定值在被动阶段施加，不参与阵营和兵系百分比。
  const bowBonus=research===10&&family===4?10:0;
  const fixed=base.map((value,i)=>value+(tech[statNames[i]]||0));
  const rates=base.map((_,i)=>campRate+(i===3?(troopMatch?10:0):research));
  const final=fixed.map((value,i)=>roundStat(value*(100+rates[i])/100));
  return {base,fixed,rates,final,bowBonus};
 }
 const traitStages={weapon:'武将战具',mount:'武将坐骑',stone:'阵型阵石'};
 function unitTraits(pool,id,loadout,peak,stoneIds){
  const traits=[];
  for(const kind of ['weapon','mount']){
   const piece=loadout?poolState.kitLibrary?.[loadout[kind]]?.piece:pool.heroKit?.[id]?.[kind];
   for(const sid of new Set(piece?.skills||[])){
    if(!sid)continue;
    const skill=heroGear.skills?.[sid];
    traits.push({kind,id:+sid,name:skill?.name||`词条 ${sid}`,desc:skill?.desc||'效果待核实。',locked:peak<30});
   }
  }
  for(const sid of stoneIds){
   const p=armyRules.pieces[sid];
   traits.push({kind:'stone',id:+sid,name:p.name,desc:p.description});
  }
  return traits;
 }
 function units(team,side,variant=null,armyIndex=state.ally,customHP=null,morale=variant?variant.morale:state.morale[side?'foe':armyIndex]){
  const shape=armyRules.shapes[team.shape||15501],family=armyRules.troops[team.troop]?.arm||0;
  const pool=team.config||poolState,peak=peakLevel(pool);
  const bonuses=openingBonuses(pool,team.members,family);
  const members=team.members.filter(Boolean).map(id=>byHero.get(id));
  const camps=members.map(h=>h.camp);
  const alliance=wuAlliance(members,h=>activeTactics(h.id,pool,peak));
  const rainbow=new Set(camps).size===3&&team.members.flatMap((id,j)=>id?(variant?.slots[j]?.items||gearPair(id,pool)).filter((n,k)=>n===11404&&peak>=(k?20:5)):[]).length===1;
  const opening={level:team.level,formation:shape.name,morale,alliance:alliance?.id,...bonuses};
  const board=boardFor(team.shape),placed=team.stones&&board?occupiedCells(team.stones,board):null;
  const entries=[];
  team.members.forEach((id,j)=>{
   if(!id)return;
   const h=byHero.get(id),b=training(h,pool),q=trainedQuality(h,b);
   const loadout=variant?.slots[j];
   const {slot,cell,row,bonus,label}=formationSpot(team,j),front=cell<=3,same=h.arms.includes(family);
   const sameCamp=camps.filter(c=>c===h.camp).length;
   const campRate=alliance||rainbow||sameCamp===3?10:sameCamp===2?3:0;
   const initial=q.stats.map(([,v,g],i)=>v+g*(team.level-1)+b.points[i]);
   // Keep equipment in hundredths until both bonuses are added, as in the personal library.
   const amounts=kind=>q.stats.map(([k])=>peak<30?0:loadout?(poolState.kitLibrary[loadout[kind]]?.piece.stats[k]||0):kitAmount(id,kind,k,pool));
   const weapon=amounts('weapon'),mount=amounts('mount');
   const baseStats=initial.map((value,i)=>value+(weapon[i]+mount[i])/100);
   const steps=statStages(baseStats,{campRate,troopMatch:same,family,...bonuses});
   steps.equipment={initial,weapon,mount,unlocked:peak>=30};
   const stats=steps.final;
   const hp=variant?comparison.hp:(customHP?customHP[j]:state.individual[`${side}:${armyIndex}:${j}`])??state.hp;
   const skills=[skill(h,q,b.innateLevel),...(loadout?loadout.items:gearPair(id,pool)).map((n,k)=>n&&peak>=(k?20:5)?free(n,pool.items[n],pool):null)];
   const tactics=activeTactics(id,pool,peak);
   const traits=unitTraits(pool,id,loadout,peak,placed&&slot>=0?adjacentStones(placed,board.eyes[slot]):[]);
   entries.push({side,j,id,name:h.name,camp:h.camp,face:h.face,heroStars:b.stars,heroTier:b.tier,cost:q.cost,arm:family,troop:team.troop,row,bonus,slot,cell,front,same,skills,tactics,traits,stats,opening,campRate,sameCamp,statSteps:steps,baseSpeed:baseStats[3],speedBonus:same,
    allocation:{加点:[...b.points],点数上限:budget(h,b,peak),可用战法槽:skillUnlock.filter(n=>peak>=n).length,可用自由宝物槽:Number(peak>=5)+Number(peak>=20)},
    positionLabel:label,x:(cell-1)%3,y:side?(front?5:6):(front?1:0),hp,max:hp,shield:0,out:pct(bonus.replaceAll('+',''),'增伤'),guard:pct(bonus.replaceAll('+',''),'免伤'),
    normal:0,damage:0,heals:0,received:0,blocked:0,dodge:0,combo:0,resist:0,charge:false,disarm:0,silence:0,ready:{}});
  });
  if(!variant)for(const u of entries)for(const [kind,rule] of Object.entries(observationRules)){
   if(!u.skills.some(s=>s?.id===rule.id))continue;
   const value=state.observed?.[observationKey(u,(side?'foe':'ally')+armyIndex,kind)];
   if(Number.isFinite(value)&&value>0&&value<=rule.max)(u.observed??={})[kind]=rule.percent?value/100:value;
  }
  return entries;
 }
 function foeUnits(entry){
  const morale=foeMorale(entry);
  return entry.npc?guardUnits(entry.npc,entry.npcSpeed??true,morale):units(entry.enemy,1,null,entry===state?0:relay.enemies.indexOf(entry)+1,entry===state?null:entry.hp,morale);
 }
 // Keep observed rates local to this browser, lineup, skill and opening stats.
 const observationRules={
  seal:{id:11014,label:'镇军印 · 未衰减免伤',percent:true,max:100},
  crown:{id:11407,label:'天子冕 · 下次技能减伤',percent:true,max:100},
  capacity:{id:11407,label:'天子冕 · 最大可携带兵力',max:100000}
 };
 function observationKey(u,teamKey,kind){
  const s=u.skills.find(x=>x?.id===observationRules[kind].id);
  return [teamKey,u.id,kind,s.level,s.stars||0,...u.stats,...u.tactics].join(':');
 }
 function rateFields(u){
  const fields=Object.entries(observationRules).filter(([,r])=>u.skills.some(s=>s?.id===r.id));
  if(!fields.length)return '';
  const inputs=fields.map(([key,r])=>{
   const value=u.observed?.[key],step=r.percent ? .01 : 1;
   return `<label>${r.label}<input data-rate="${key}" type="number" step="${step}" min="${step}" max="${r.max}" placeholder="${r.percent?'估算':'按入场兵力'}" value="${value?roundStat(value/step):''}">${r.percent?'%':''}</label>`;
  }).join('');
  return `<details class="sealRates"><summary>战报校准${u.observed?' · 已使用实测值':''}</summary>${inputs}<small>填战报实际加成，已含统率、星级和战法修正。最大兵力仅用于天子冕判定。留空恢复估算，仅本机使用。</small></details>`;
 }
 // Both temporary allies and enemies use the independent draft editors.
 const decks=[];
 function showDeck(away){
  const index=editingAlly(),temporary=!away&&index===-2,detached=away||temporary;
  const entry=temporary?state.tempAlly:editingFoe(),tab=away?foeTab:allyTab;
  const team=away?entry.enemy:allyTeam(index),teamIndex=detached?tab:index;
  const box=$(away?'foePreview':'allyPreview'),pool=team.config||poolState;
  if(detached)pool.prefix=away?'foe':'temp';
  const members=away?foeUnits(entry):allyUnits(index);
  const draft={team,away:detached,teamIndex,title:`${away?'敌':'我'}方第 ${tab+1} 队`,levelId:away?'foeLevel':'allyLevel',
   actions:temporary?'<small>临时副本 · 独立编辑</small>':away?'<small>演练副本</small>':`<small>同步「我的」第 ${index+1} 队</small>`,
   footer(j){
    const u=members.find(x=>x.j===j);
    return `<div class="draftStats">${u.stats.map((v,k)=>statNames[k][0]+' '+Math.floor(v)).join(' · ')}</div>${rateFields(u)}<div class="draftFoot"><button type="button" data-replace>换将</button><label>兵力 <input data-hp="${+away}" type="number" min="1" max="50000" value="${u.max}"></label></div>`;
   }
  };
  if(detached){
   draft.recruit=(j,id)=>switchMember(draft,j,id);
   draft.commit=(next=team)=>{entry.enemy=next;save();render();return true};
  }
  const editor=detached?draft:null;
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
   if(Object.hasOwn(observationRules,d.rate)){
    if(!x.reportValidity())return;
    const j=+x.closest('[data-duel-slot]').dataset.duelSlot,u=members.find(v=>v.j===j);
    const key=observationKey(u,away?'foe'+tab:'ally'+index,d.rate);
    state.observed??={};if(x.value==='')delete state.observed[key];else state.observed[key]=v;
    save();render();box.querySelector(`[data-duel-slot="${j}"] .sealRates`).open=true;return;
   }
   if(!detached)return changePersonalDeckField(x,index);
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
   else if(d.leave){if(!detached)return assignHeroes([+d.leave],-1);team.members[j]=null;draft.commit()}
   else if(d.join!==undefined||d.replace!==undefined)openJoin(teamIndex,j,editor);
   else if(d.wear)openWear(+d.wear,+d.index,editor);
   else if(d.scanKit)window.scanHeroKit(+d.scanKit,editor);
   else if(d.kit)chooseKit(+d.owner,d.kit,editor);
   else if(d.treasureStars){if(!detached)return changeTreasureStars(button);editDraftField(draft,button);draft.commit()}
  };
 }
 function switchMember(draft,j,id){
  if(!draft.away)return placeHero(id,draft.teamIndex,j);
  const t=draft.team,prev=t.members.indexOf(id);
  if(prev>=0)t.members[prev]=t.members[j];
  t.members[j]=id;draft.commit();
 }
 for(const [i,box] of [$('allyPreview'),$('foePreview')].entries()){
  setupTacticSearch(box);setupDeckArt(box);setupDeckTreasureTip(box,()=>decks[i]?.team.config||poolState);
  bindMemberDrag(box,(j,id)=>switchMember(decks[i],j,id));
 }
 function bindMemberDrag(box,move,selector='[data-duel-slot]'){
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
   const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest(selector);
   drag.target=slot&&box.contains(slot)?slot:null;drag.target?.classList.add('dropHere');
  };
  box.onpointercancel=()=>{drag?.target?.classList.remove('dropHere');drag=null};
  box.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   box.onpointermove(e);
   const {target,btn}=drag;box.onpointercancel();
   if(target&&!target.contains(btn)&&box.contains(btn))move(+target.dataset.duelSlot,+btn.dataset.viewHero);
  };
 }
 function foeBonusPool(entry){return entry.npc||entry.enemy.config}
 function renderFoeBonuses(entry){
  $('foeBonuses').hidden=isLandGuard(entry.npc);
  if($('foeBonuses').hidden){$('foeBonusFields').replaceChildren();return}
  const pool=foeBonusPool(entry),team=entry.npc||entry.enemy;
  const view=bonusView(team,pool,entry.npc?team.units.map(u=>u.id):team.members);
  $('foeBonusSummary').textContent=view.summary;
  $('foeBonusScope').textContent=`仅作用于敌方第 ${foeTab+1} 队，随敌队保存。`;
  $('clearFoeTech').disabled=!Object.values(pool.research||{}).some(Boolean);
  $('foeBonusFields').innerHTML=view.fields;
 }
 function bonusView(team,pool,ids,fromReport=false){
  const family=armyRules.troops[team.troop]?.arm,rule=armyRules.arms[family];
  const {tech,match,research,totems}=openingBonuses(pool,ids,family);
  const levelState=fromReport&&pool.research?.[family]==null?'未确认':'未研究';
  const familyText=!rule?'未选兵种':research?`${rule.tech} +${research}%`:`${rule.tech} · ${match<3?`匹配 ${match}/3`:levelState}`;
  const flat=Object.entries(tech).filter(([,n])=>n).map(([name,n])=>`${name} +${n}`);
  const buildings=Object.entries(totems).filter(([,n])=>n).map(([camp,n])=>`${camp} ${n}级`);
  const summary=[flat.join('、')||'未研究属性科技',familyText,buildings.length?'图腾 '+buildings.join('、'):'未建造图腾'].join('　');
  const fields=statTechPanel(pool)+`<b>兵系科技</b><small>三名武将均匹配当前兵系时生效。${esc(familyText)}</small>${familyTechFields(pool)}
   <b>建筑加成 · 阵营图腾</b><small>按对方武将阵营，分别计算本队的增伤和减伤。</small>${totemFields(totems)}`;
  return {summary,fields};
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
 // The archive owns independent copies. A deployed copy is written back only by an explicit update.
 document.body.insertAdjacentHTML('beforeend',`<dialog id="tempLibrary" aria-labelledby="tempTitle">
  <div class="top"><h3 id="tempTitle">临时配队库</h3><button type="button" id="tempClose">关闭</button></div>
  <div class="tempBar"><input type="search" id="tempSearch" placeholder="搜索队名、武将或宝物" aria-label="搜索临时配队"><span id="tempCount"></span><button type="button" id="tempPaste">粘贴 MCP 战报</button></div>
  <p id="tempHint" role="status"></p><div id="tempList"></div></dialog>`);
 const tempBox=$('tempLibrary'),tempList=$('tempList'),tempHint=$('tempHint');
 let temporary=[];
 function tempRequest(action,fields={}){
  const body=JSON.stringify({account:playerName,library:'temporary',action,...fields});
  const pending=writeQueue.catch(()=>{}).then(async()=>{
   const res=await fetch('/api/foes',{method:'POST',headers:{'Content-Type':'application/json'},body});
   const result=await res.json().catch(()=>({}));
   if(!res.ok||!Array.isArray(result.temporaryTeams))throw Error(result.message||'临时配队库未加载，请刷新页面重试。');
   temporary=result.temporaryTeams;
   return temporary;
  });
  writeQueue=pending.catch(()=>false);return pending;
 }
 async function addTemporary(rows){
  const snapshots=structuredClone(rows);
  for(const row of snapshots){
   if(!row?.npc&&!row?.enemy?.members?.some(Boolean))throw Error('请先配置队伍。');
   row.name=row.name||foeNames(row);
  }
  const saved=await tempRequest('add',{teams:snapshots});
  if(tempBox.open)renderTemporary();
  return saved.slice(0,rows.length).map(row=>row.name);
 }
 async function saveTemporaryButton(button,getRow,status=$('drillMessage')){
  button.disabled=true;
  try{const [name]=await addTemporary([getRow()]);status.textContent=`已存入临时配队库「${name}」`}
  catch(err){status.textContent=err.message}finally{button.disabled=false}
 }
 function renderTemporary(){
  const q=$('tempSearch').value.trim().toLowerCase();
  $('tempCount').textContent=`共 ${temporary.length} 队`;
  tempList.innerHTML=temporary.map((row,i)=>{
   const team=row.npc||row.enemy,members=savedFoeMembers(row),land=isLandGuard(row.npc);
   if(q&&![row.name,...members.flatMap(m=>m?[m.name,...m.skills,...m.tactics]:[])].join(' ').toLowerCase().includes(q))return '';
   const roster=members.filter(Boolean).map(m=>`<div>${img(m.face,m.name,'foeChoiceFace')}<span><b>${esc(m.name)}</b><small>${esc(m.skills.join(' · '))}</small></span></div>`).join('');
   const meta=`${team.level||team.units?.[0]?.level||'—'} 级 · ${armyRules.shapes[team.shape||15501]?.name||'未选阵型'} · ${armyRules.troops[team.troop]?.name||'未选兵种'} · 战意 ${row.morale}`;
   return `<article data-temporary="${i}"><div class="tempBar"><strong>${esc(row.name)}</strong><small>${esc(meta)}</small></div>
    <div class="tempRoster">${roster}</div><small>${esc(foeBonusSummary(row))}</small>
    <details><summary>${land?'修改名称':'修改名称、科技与建筑'}</summary><label>队名 <input maxlength="40" data-temp-name value="${esc(row.name)}"></label>
    <div class="foeBonusFields"></div><button type="button" class="primary" data-temp="update">保存设置</button></details>
    <div class="tempBar">${row.npc?'':'<button type="button" data-temp="ally" class="primary">载入我方</button>'}<button type="button" data-temp="foe">载入敌方</button><button type="button" data-temp="copy">复制一队</button><button type="button" data-temp="delete">删除</button></div></article>`;
  }).join('')||`<p>${q?'没有匹配的临时队伍。':'还没有临时队伍。可从对战演练、采集战报或 AI 演练战报存入。'}</p>`;
  for(const details of tempList.querySelectorAll('details'))details.ontoggle=()=>{
   const row=temporary[+details.closest('article').dataset.temporary],fields=details.querySelector('.foeBonusFields');
   if(!details.isConnected||!details.open||fields.childElementCount||isLandGuard(row.npc))return;
   const team=row.npc||row.enemy;
   fields.innerHTML=bonusView(team,foeBonusPool(row),row.npc?team.units.map(u=>u.id):team.members).fields;
  };
 }
 async function openTemporary(){
  if(!tempBox.open)tempBox.showModal();
  $('tempSearch').value='';tempList.replaceChildren();tempHint.textContent='正在读取…';
  try{await tempRequest('list');renderTemporary();tempHint.textContent='各队独立保存，可重复使用武将和装备。载入我方后可编辑并更新临时队。'}
  catch(err){tempHint.textContent=err.message}
 }
 async function deployTemporary(row,ally){
  const copy=structuredClone(row);
  if(ally){
   if(!copy.enemy)throw Error('NPC 守军仅能载入敌方。');
   copy.enemy=restoreEnemy(copy.enemy);state.tempAlly=copy;state.ally=-2;allyTab=0;
  }else applyFoe(copy);
  if(tempBox.open)tempBox.close();
  if($('drill').hidden)await openDrill();
  setComparison(false);save();render();
  $('drillMessage').textContent=`已将「${row.name}」载入${ally?'我方首队':'敌方第 '+(foeTab+1)+' 队'}，当前为独立副本。`;
 }
 tempList.onclick=async e=>{
  const button=e.target.closest('[data-temp]');if(!button)return;
  const article=button.closest('article'),row=temporary[+article.dataset.temporary],action=button.dataset.temp;
  tempList.inert=true;
  try{
   if(action==='ally'||action==='foe')return await deployTemporary(row,action==='ally');
   if(action==='copy'){
    const [name]=await addTemporary([row]);tempHint.textContent=`已复制为「${name}」`;return;
   }
   if(action==='delete'){
    if(!confirm(`从临时库删除「${row.name}」？已载入的演练副本会保留。`))return;
    await tempRequest('delete',{name:row.name});tempHint.textContent='已删除临时队伍。';
    if(state.tempAlly?.name===row.name){delete state.tempAlly.name;save();if(!$('drill').hidden)render()}
   }else if(action==='update'){
    const team=structuredClone(row);team.name=article.querySelector('[data-temp-name]').value.trim();
    if(!team.name)throw Error('请填写队名。');
    const pool=foeBonusPool(team);pool.research??={};
    for(const field of article.querySelectorAll('[data-research]'))pool.research[field.dataset.research]=+field.value;
    await tempRequest('update',{name:row.name,team});
    if(state.tempAlly?.name===row.name){
     state.tempAlly.name=team.name;state.tempAlly.enemy.config.research={...pool.research};save();
     if(!$('drill').hidden)render();
    }
    tempHint.textContent='已保存临时队伍设置。';
   }
   renderTemporary();
  }catch(err){tempHint.textContent=err.message}finally{tempList.inert=false}
 };
 $('tempClose').onclick=()=>tempBox.close();$('tempSearch').oninput=renderTemporary;
 $('tempPaste').onclick=()=>transferDialog('MCP 战报','',async file=>{
  try{
   if(file.size>1024*1024)throw Error('战报超过 1 MB，请仅粘贴本次演练的结构化结果。');
   const data=JSON.parse(await file.text());
   const report=data?.result?.structuredContent??data?.structuredContent??data;
   if(!report?.ok||!report.left?.snapshot||!report.right?.snapshot)throw Error('请粘贴包含双方开场配置的新版 MCP 演练结果。');
   const rows=[report.left,report.right].map(({snapshot},i)=>{
    const {enemy,hp,morale}=snapshot;
    if(!Array.isArray(enemy?.members)||!enemy.members.some(Boolean)||enemy.members.some(id=>id!=null&&!byHero.has(id)))throw Error('战报中的武将未匹配当前图鉴。');
    return {enemy,hp,morale,name:`MCP · ${i?'对方':'我方'} · ${names(enemy)}`};
   });
   if(!tempBox.open||!confirm(`将以下两队新增到临时配队库？\n${rows.map(r=>r.name).join('\n')}`))return;
   $('tempSearch').value='';const saved=await addTemporary(rows);
   tempHint.textContent=`已存入 ${saved.join('、')}`;
  }catch(err){tempHint.textContent=err instanceof SyntaxError?'无法解析战报，请粘贴完整 JSON。':err.message}
 });
 $('tempOpen').onclick=openTemporary;
 $('tempFoeSave').onclick=e=>saveTemporaryButton(e.currentTarget,()=>snapshotFoe(editingFoe()));
 $('tempAllySave').onclick=e=>saveTemporaryButton(e.currentTarget,()=>{
  const index=editingAlly();
  return index===-2?state.tempAlly:{enemy:copySquad(index),hp:[0,1,2].map(j=>state.individual[`0:${index}:${j}`]??state.hp),morale:state.morale[index]??100};
 });
 $('tempAllyUpdate').onclick=async()=>{
  const team=state.tempAlly;if(!team||editingAlly()!==-2)return;
  if(!confirm(`将当前我方副本保存到临时库并覆盖「${team.name}」？`))return;
  try{await tempRequest('update',{name:team.name,team});$('drillMessage').textContent=`已更新临时队伍「${team.name}」`}
  catch(err){$('drillMessage').textContent=err.message}
 };
 window.temporarySquads={open:openTemporary,add:addTemporary,
  async list(){return structuredClone((await tempRequest('list')).filter(row=>!row.npc&&row.enemy?.members.some(Boolean)))},
  async updateReport(original,after){
   const name=original.name;
   const team=structuredClone(original),t=team.enemy,c=t.config,next=after.enemy.config;
   // Report HP belongs to the battle. Keep the library HP paired with its member.
   const order=after.enemy.members.map(id=>id?t.members.indexOf(id):-1);
   const empty=t.members.flatMap((id,j)=>id?[]:[j]);
   team.hp=order.map(j=>team.hp[j<0?empty.shift():j]);
   team.morale=after.morale;
   for(const key of ['members','shape','troop','positions','cells','stones'])t[key]=after.enemy[key];
   c.research=next.research;
   for(const id of t.members.filter(Boolean)){
    c.training[id]={...c.training[id],...next.training[id]};
    for(const item of next.equipment[id].filter(Boolean)){
     c.items[item]=next.items[item];(c.treasureStars??={})['i'+item]=next.treasureStars['i'+item]??0;
    }
    for(const kind of ['weapon','mount']){
     const piece=next.heroKit[id][kind];
     const old=c.heroKit?.[id]?.[kind];
     if(JSON.stringify(old??null)===JSON.stringify(piece??null))continue;
     const kit=(c.heroKit??={})[id]??={},keys=(c.kitKeys??={})[id]??={};
     if(!piece){delete kit[kind];delete keys[kind];continue}
     const library=c.customKits??={};let key=`real-${id}-${kind}`,n=1;
     while(Object.hasOwn(library,key))key=`real-${id}-${kind}-${++n}`;
     keys[kind]=key;library[key]=kit[kind]=piece;
    }
   }
   const rows=await tempRequest('update',{name,team,expected:original});
   return structuredClone(rows.find(row=>row.name===name));
  }
 };
 function renderFoeOptions(){
  const savedOptions=savedFoes.map((s,i)=>opt('saved'+i,s.name)).join('');
  $('foePreset').innerHTML=opt('','套用敌方模板')+(savedOptions?`<optgroup label="已保存敌队">${savedOptions}</optgroup>`:'')+presets.map(([name],i)=>opt(i,name)).join('');
  const mine=poolState.teams.map((t,i)=>t.members.some(Boolean)?opt(i,`第 ${i+1} 队 · ${names(t)}`):'').join('');
  $('foeMine').innerHTML=opt('',mine?'从我的队伍选择':'我的队伍暂无武将')+mine;
  $('foeMine').disabled=!mine;
  const mirror=$('mirrorAlly');
  mirror.disabled=!allyTeam(editingAlly())?.members.some(Boolean);
  mirror.textContent=relay.ally>=0?`与我方第 ${allyTab+1} 队相同`:'与我方相同';
  mirror.title='复制当前我方队伍、兵力和战意到当前敌队，之后可独立调整';
 }
 function copyToFoe(index){
  if(!allyTeam(index)?.members.some(Boolean))return;
  if(index===-2){applyFoe(structuredClone(state.tempAlly));save();render();return}
  const hp=[0,1,2].map(j=>state.individual[`0:${index}:${j}`]??state.hp);
  applyFoe({enemy:copySquad(index),hp,morale:state.morale[index]??100});
  const persisted=save();render();
  if(persisted)$('drillMessage').textContent=`已将我的第 ${index+1} 队复制到敌方第 ${foeTab+1} 队，可独立调整，不影响原队伍。`;
 }
 $('mirrorAlly').onclick=()=>copyToFoe(editingAlly());
 function render(keepReport=false){
  if(relay.ally===state.ally||!poolState.teams[relay.ally])relay.ally=-1;
  if(relay.ally<0)allyTab=0;
  foeTab=Math.min(foeTab,relay.enemies.length);
  const index=editingAlly(),entry=editingFoe();
  $('allyIndex').innerHTML=teamChoices();$('allyIndex').value=index;
  $('tempAllySave').disabled=!allyTeam(index).members.some(Boolean);
  $('tempAllyUpdate').hidden=index!==-2||!state.tempAlly?.name;
  $('tempFoeSave').disabled=!entry.npc&&!entry.enemy.members.some(Boolean);
  renderFoeOptions();foeControls();
  $('drillHP').value=state.hp;$('drillSeed').value=state.seed;
  $('allyMorale').innerHTML=moraleField(index,index===-2?state.tempAlly.morale:state.morale[index],`我方第 ${allyTab+1} 队`);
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
  $('drillMessage').textContent=empty?`我方第 ${empty} 队为空，请选择或上阵武将。`:missing>=0?`敌方第 ${missing+1} 队为空，请选择或上阵武将。`:state.ally===-2?'我方首队使用临时副本。点击「更新临时队」保存编辑，个人队伍不变。':'我方配置与「我的」同步。演练兵力、战意和敌方配置独立保存。';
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
  if(e.target.id==='drillTerrain'||e.target.id==='compareTerrain'){
   state.terrain=terrains.includes(e.target.value)?e.target.value:'';
   $('drillTerrain').value=$('compareTerrain').value=state.terrain;lastFightSeed=null;save();
   $('drillReport').replaceChildren();$('compareResult').replaceChildren();
   if(board.hidden)render();else drawComparison();
   return;
  }
  const x=e.target,v=+x.value,entry=editingFoe(),j=+x.closest('[data-duel-slot]')?.dataset.duelSlot;
  if(x.type==='number'&&(!x.value||!x.checkValidity()||!Number.isInteger(v))){notice('请填写范围内的整数',true);render();return}
  if(x.dataset.morale!==undefined){
   const key=x.dataset.morale;
   if(key==='-2')state.tempAlly.morale=v;
   else if(key==='foe'&&foeTab)entry.morale=v;
   else state.morale[key]=v;
  }else if(x.id==='relayRule')relay.mode=x.value;
  else if(x.id==='relayLimit'||x.id==='relayDeath')relay[x.id==='relayLimit'?'limit':'death']=v;
  else if(x.id==='npcSpeed')entry.npcSpeed=x.checked;
  else if(x.id==='allyIndex'){if(allyTab)relay.ally=v;else state.ally=v}
  else if(x.id==='foeMine'){if(x.value!=='')copyToFoe(v);return}
  else if(x.id==='foePreset'){
   if(!x.value)return;
   if(x.value.startsWith('saved'))return loadFoe(+x.value.slice(5));
   delete entry.npc;
   entry.enemy=buildEnemy(v);
   if(foeTab)entry.hp=[];else for(let k=0;k<3;k++)delete state.individual[`1:0:${k}`];
  }
  else if(x.id==='drillHP'){state.hp=v;state.individual={};for(const other of relay.enemies)other.hp=[];if(state.ally===-2)state.tempAlly.hp=[v,v,v]}
  else if(x.id==='drillSeed')state.seed=v;
  else if(x.dataset.hp!==undefined){
   if(!+x.dataset.hp&&editingAlly()===-2)state.tempAlly.hp[j]=v;
   else if(+x.dataset.hp&&foeTab)entry.hp[j]=v;
   else state.individual[+x.dataset.hp?`1:0:${j}`:`0:${editingAlly()}:${j}`]=v;
  }
  else return;
  save();render();
 }
 $('drill').onchange=change;
 let lastFightSeed=null;
 function rollFightSeed(previous){
  return 1+(previous+Math.floor(Math.random()*999999998))%999999999;
 }
 function nextFightSeed(){
  state.seed=rollFightSeed(state.seed);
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
 // 普攻行为 100000 → 伤害效果 10000000301。以下曲线来自骑对枪战报的估计，
 // 兵种、图腾与绝对基数不能靠一场独立识别；不按武将名或种子修正结果。
 const ruleDefs=[
  ['base','攻击基数',100,1000,5,450,'伤害基数 × 兵力修正 × 攻防差修正 × 兵种系数'],
  ['basicRate','普攻系数（%）',10,100,1,40,'普攻和连击 = 攻击基数结算值 × 普攻系数 × (1 + 普攻加成)'],
  ['skillRate','技能倍率（%）',20,200,1,100,'非普攻命中 = 攻击基数结算值 × 技能伤害率 × 技能倍率，不含直接扣兵'],
  ['physicalGap','武力顺差分母',50,500,5,200,'武力攻击 ≥ 有效统率时，攻防差修正 = 1 + 差值 ÷ 分母'],
  ['mentalGap','智力顺差分母',50,500,5,230,'智力攻击 ≥ 有效智防时，攻防差修正 = 1 + 差值 ÷ 分母'],
  ['negativeGap','攻防逆差分母',50,500,5,165,'攻击低于防御时，攻防差修正 = exp((攻击 − 防御) ÷ 分母)'],
  ['advantage','兵种克制倍率（%）',100,170,1,114,'克制时攻击基数乘此倍率，无克制时为 100%'],
  ['disadvantage','兵种被克倍率（%）',30,100,1,87,'被克时攻击基数乘此倍率'],
  ['critBonus','基础暴击增伤（%）',0,150,1,50,'暴击时额外增伤 = 基础暴击增伤 + 武将暴击伤害加成'],
  ['marchGuard','举盾吸收上限（%）',0,100,1,85,'移动盾吸收上限 = 向下取整(其他护盾后伤害 × 上限比例)'],
  ['healing','技能治疗倍率（%）',10,200,1,100,'治疗率 × (110 + 属性 × 1.7) × 施疗承疗及兵力修正 × 倍率，不含固定恢复']
 ].map(([key,label,min,max,step,value,formula])=>Object.freeze({key,label,min,max,step,value,formula}));
 window.realRuleDefs=Object.freeze(ruleDefs);
 const ruleStorage='dianjiang.real.rules.v1.'+playerName;
 function normalizedRules(input){
  return Object.fromEntries(ruleDefs.map(({key,min,max,value})=>{
   const n=input?.[key];
   return [key,Number.isFinite(n)?Math.max(min,Math.min(max,n)):value];
  }));
 }
 let activeRules=normalizedRules();
 try{activeRules=normalizedRules(JSON.parse(localStorage.getItem(ruleStorage)))}catch{}
 function markRules(){ $('drillRuleNotice').hidden=ruleDefs.every(d=>activeRules[d.key]===d.value) }
 markRules();
 window.getRealRules=()=>({...activeRules});
 window.applyRealRules=input=>{
  const next=normalizedRules(input);
  localStorage.setItem(ruleStorage,JSON.stringify(next));
  activeRules=next;markRules();
  for(const id of ['drillReport','compareResult'])$(id).replaceChildren();
  return {...activeRules};
 };
 // 仅用于说明明确受属性影响的宝物；比例按实测点近似，低属性不下调面板值。
 const attributeBonus=stat=>1+Math.max(0,Math.round((stat-200)/32))/10;
 // 战报中奇策集在智力 271.4 / 280.7 / 293.3 时，40% 分别变为 50.2% / 51.2% / 52.6%。
 // 碧血佩与獬豸冠的点数也落在同一曲线附近。区间外为估算，最低保留基础值。
 const scaledEffect=stat=>1+Math.max(0,stat-178)*.00272;
 function strengthScale(hp){
  const deficit=1-Math.min(1,Math.max(0,hp)/8000);
  return 1-.25*deficit-.04*deficit*deficit;
 }
 function attackBase(hp,attack,defense,advantage,mental,rules){
  const gap=Math.max(0,attack)-Math.max(0,defense);
  const attribute=gap<0?Math.exp(gap/rules.negativeGap):1+gap/(mental?rules.mentalGap:rules.physicalGap);
  const counter=advantage===1 ? rules.advantage/100 : advantage===-1 ? rules.disadvantage/100 : 1;
  return rules.base*strengthScale(hp)*attribute*counter;
 }
 function battle(sides,seed,terrain=state.terrain,details=true,rules=activeRules,calibrating=false,flow=null){
  const basicRate=rules.basicRate/100;
  const all=sides.flat(),events=[],uncertain=new Set();let round=0,randomState=seed;
  const sideKey=u=>u.side?'defense':'attack';
  function fact(kind,u,v,data,entry){
   const fields={round,kind,phase:step===4?'主动阶段':step?'普攻阶段':null,
    actor:u.name,actorSide:sideKey(u),target:v.name,targetSide:sideKey(v),...data};
   if(entry)return Object.assign(entry,fields);
   flow.push(fields);return fields;
  }
  function stage(target){if(flow)flow.push({round,kind:'stage',target})}
  function openingFacts(){
   const teamFact=(side,data)=>flow.push({round:0,targetSide:sideKey(side[0]),target:'全队',...data});
   const bonus=(u,scope,stat,amount,unit='%',extra={})=>fact('bonus',u,u,{scope,stat,amount,unit,...extra});
   for(const team of sides)teamFact(team,{kind:'bonus',scope:'队伍信息',stat:'战意',unit:'',amount:team[0].morale.n});
   stage('兵种克制');
   const [attack,defense]=sides.map(team=>team[0]);
   const advantage=troopAdvantage(attack,defense);
   const counter=advantage?{mode:'counter',by:sideKey(advantage>0?attack:defense),attackArm:attack.arm,defenseArm:defense.arm}
    :{mode:advantage===null?'disabled':'neutral'};
   sides.forEach((team,side)=>teamFact(team,{kind:'setting',stat:'兵种克制',counter,value:counterText(team[0],sides[1-side][0])}));
   stage('阵营加成');
   for(const u of all)if(u.campRate)for(const stat of ['先攻','统率','武力','智力'])bonus(u,'阵营加成',stat,u.campRate);
   stage('阵型效果');
   for(const u of all){
    const formation=u.opening.formation;
    if(u.out)bonus(u,'阵型效果','增伤',fmt(u.out*100),'%',{formation});
    if(u.guard)bonus(u,'阵型效果','免伤',fmt(u.guard*100),'%',{formation});
    if(!u.guard&&!u.out)fact('setting',u,u,{stat:'阵型',value:formation||'未指定'});
   }
   stage('兵种特性');
   for(const team of sides){
    teamFact(team,{kind:'setting',stat:'兵种',value:armyRules.troops[team[0].troop]?.name||'未指定'});
    for(const u of team)if(u.speedBonus)bonus(u,'兵种特性','先攻',10);
   }
   stage('技术加成');
   for(const team of sides){
    const first=team[0],{tech,research}=first.opening;
    for(const stat of ['先攻','统率','智力','武力'])if(tech[stat])teamFact(team,{kind:'bonus',scope:'属性科技',skill:statTechNames[stat],stat,unit:'',amount:tech[stat]});
    for(const effect of familyTechEffects(first,research))teamFact(team,effect);
   }
   stage('建筑加成');
   for(const team of sides)for(const [camp,n] of Object.entries(team[0].opening.totems))if(n>0)
    teamFact(team,{kind:'totem',stat:camp+'图腾',boost:n*12/10,guard:n*8/10});
   stage('将缘加成');
   for(const [side,team] of sides.entries())for(const bond of activeBonds[side])
    teamFact(team,{kind:'setting',scope:'将缘加成',stat:bond.name,value:bond.rowOk});
   stage('被动阶段');
  }
  const activeBonds=sides.map(team=>matchBonds(team,u=>u.front).filter(b=>b.active));
  const phoenix=activeBonds.map(bonds=>bonds.find(b=>b.id===33042&&b.rowOk));
  for(const u of all){
   // 战前基础属性留在 statSteps，战法和宝物只改变本场的数值。
   if(flow){
    if(u===sides[u.side][0])flow.push({round:0,kind:'stage',target:'阵容',targetSide:sideKey(u)});
    flow.push({round:0,kind:'member',name:u.name,side:sideKey(u),level:u.opening.level,troops:u.max});
   }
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
   u.armorPierce=u.insight=u.convert=u.recruit=u.avoidUntil=0;u.convertAction=u.recruitAction=null;
   u.fan=u.id===10003&&u.skills[0]?.name==='麈尾扇'?{convert:0,magicCrit:0}:null;
   u.controlVulnerability=u.lowerIntBoost=u.magicBoost=u.innateBoost=0;
   u.activeChance=u.preparationBoost=u.bladeReturn=0;u.elixirs=[];u.bladeSources=[];u.reflection=null;
   u.preparedDamage=null;
   u.robe=u.id===10319&&u.skills[0]?.name==='红锦百花袍'?{checks:0,bonus:0}:null;
   u.scarf=u.id===10320&&u.skills[0]?.name==='惊鸿披帛'?{duels:0,extra:0}:null;
   u.traitActions=(u.traits||[]).map(t=>({...t,...source(t.name,`${traitStages[t.kind]}·${t.name}`),status:'待判定'}));
   u.physBoost=u.basicGuard=u.innateHeal=0;
   u.tactics??=[];u.temporary=[];
   u.openingStats=u.stats.slice();
   u.banner=u.id===10305&&u.skills[0]?.name==='太平幡';
   u.stratagem=u.skills.findIndex(s=>s?.id===11017);
   u.inflicted={silence:0,disarm:0};u.suffered={silence:0,disarm:0};
  }
  // One activation can cause several hits or heals. Keep the same source for all of them.
  function activate(u,index,verb='触发',treasure=u.skills[index]){
   const action=u.actions[index];action.count++;
   if(index<3){
    if(flow)fact('trigger',u,u,{skill:action.name,scope:'武将宝物',value:'生效'});
    const text=`${label(u)} ${verb}【${action.name}】。`;
    if(action===gate?.source){
     gateEffect(text,treasure);
     gate.depth=2;
    }else log(text,treasure);
   }
   return action;
  }
  function control(u,v,key,duration=1){
   if(!v?.hp)return;
   const name=key==='silence'?'失策':'怯战';
   v=negativeTarget(v,name);u.inflicted[key]++;v.suffered[key]++;
   if(flow)fact('control',u,v,{effect:name});
   const missedPhase=key==='disarm'?inActivePhase:acted.has(v);
   v[key]=Math.max(v[key]||0,round+duration-1+Number(missedPhase));
   if(key==='disarm')statuses.get(v).disarmEnd=0;
   log(`${label(v)} 陷入${name}`);onNegative(u,v);return v;
  }
  const rand=()=>((randomState=(Math.imul(randomState,1664525)+1013904223)>>>0)/4294967296);
  const alive=i=>sides[i].filter(x=>x.hp>0);
  const actorLabels=new Map(all.map(u=>[u,(u.side?'敌·':'我·')+u.name+
   (sides[u.side].some(v=>v!==u&&v.name===u.name)?`（${u.j+1}号位）`:'')]));
  const label=x=>actorLabels.get(x)??(x.side?'敌·':'我·')+x.name;
  let moment='战前';
  // 日志行只保存提及角色的原始数值副本，避免战斗结束或下一次接战覆盖旧值。
  function capture(text){
   const frame=Object.create(null);
   for(const [u,name] of actorLabels){
    if(text&&!text.includes(name))continue;
    const rates=[u.out,u.basicGuard,u.physBoost,u.magicBoost,guardValue(u,false),guardValue(u,true),
     u.crit+u.physCrit,u.crit+u.magicCrit,u.critBonus,u.dodge+(u.cloudLayers||0)*.25,
     u.combo,u.insight,u.healingGiven,u.healingTaken,u.recruit,u.convert,u.activeBoost,u.innateBoost,
     u.aid,u.bladeReturn,u.counterMagic,u.basicBoost];
    frame[name]={moment,values:[u.hp,u.max,u.shield||0,u.morale.n,...u.stats.slice(0,3).map(fmt),fmt(speed(u)),
     ...rates.map(rate=>fmt((rate||0)*100))]};
   }
   return frame;
  }
  let gate=null,basicParent=null;
  const log=(text,treasure,depth=0)=>{
   const event=events.at(-1);
   if(basicParent&&depth<=basicParent.depth)basicParent=null;
   if(depth)(event.effectLines??={})[event.lines.length]=depth;
   else if(gate)gate.depth=0;
   // 同名宝物的等级和品质可能不同，按日志行保留触发者的实际配置。
   if(treasure)(event.treasures??={})[event.lines.length]=treasure;
   if(details)(event.frames??=[]).push(capture(text));
   if(flow){
    // Preserve every engine line as evidence. Only typed facts participate in equality.
    const last=flow.at(-1);
    if(last&&last.round===round&&!last.detail&&!['order','member','note','attack','setting'].includes(last.kind)&&
       (last.kind!=='stage'||['普攻阶段','主动阶段'].includes(last.target)))last.detail=text;
    else flow.push({round,kind:'note',detail:text,targetSide:text.startsWith('我·')?'attack':text.startsWith('敌·')?'defense':null});
    (event.flowIndices??=[]).push(flow.length-1);
   }
   event.lines.push(text);
  };
  // 子行与来源连续写入；即使目标在对面，也归到施加者的同一组。
  function logEffect(text,treasure){
   log(text,treasure,gate?.depth||1);
  }
  // 只把本次普攻的结算挂到攻击声明下；遇到独立事件时由 log 结束分组。
  function announceBasic(u,v,step=''){
   const depth=gate?.depth||0;
   log(`${label(u)} ${step?step+'，':''}对${label(v)}发动普通攻击。`,null,depth);
   basicParent={source:u.actions[3],depth,entry:flow?.at(-1)};
  }
  // 反击等独立事件会中断当前分组。继续时保留时间顺序，避免追击挂到对方名下。
  function gateEffect(text,treasure){
   if(!gate.depth){
    log(`${label(gate.owner)} 继续执行【辕门射戟】。`);
    gate.depth=1;
   }
   logEffect(text,treasure);
  }
  const record=()=>{
   const event=events.at(-1);
   event.left=sides.map(a=>a.reduce((s,u)=>s+u.hp,0));event.hp=all.map(u=>u.hp);
   if(calibrating)event.totals=all.map(u=>({loss:u.received,heal:u.recovered,damage:u.damage}));
   if(details)event.endFrame=capture();
  };
  const fmt=n=>Number(n.toFixed(2));
  const percent=n=>fmt(n*100)+'%';
  const effectNames={crit:'暴击率',physCrit:'武力暴击率',magicCrit:'智力暴击率',critBonus:'暴击伤害',guard:'免伤',physGuard:'武力免伤',magicGuard:'智力免伤',out:'增伤',magicBoost:'智力增伤',combo:'连击率',dodge:'闪避率',basicBoost:'普攻系数',activeBoost:'主动宝物增伤',healingGiven:'施疗',healingTaken:'承疗',preparationBoost:'准备宝物发动概率',bladeReturn:'反刃'};
  Object.assign(effectNames,{convert:'兵力策反',recruit:'兵力招降',insight:'看破',armorPierce:'破甲',activeChance:flow?'主动技能概率':'主动宝物发动概率加成',physBoost:'武力增伤',basicGuard:'普攻免伤'});
  Object.assign(effectNames,{aid:'援护',counterMagic:'反计',innateChance:'自带宝物发动概率'});
  // 惊鸿披帛46.2%不衰减，叠加阵位到50.2%显示50.1%；镇军印64.3%显示56.3%。
  function guardValue(u,mental){
   const raw=u.guard+(mental?u.magicGuard:u.physGuard)+(u.hp*100>u.max*65?statuses.get(u).highGuard||0:0);
   const low=.50,high=.643,observed=.563;
   return raw<=low?raw:Math.min(.82,low+(raw-low)*(observed-low)/(high-low));
  }
  function effectValue(u,key){
   if(key==='physGuard'||key==='magicGuard')return guardValue(u,key==='magicGuard');
   return key==='basicBoost'?basicRate*(1+(u.basicBoost||0)):u[key];
  }
  // 常驻词条的统计直接取本次结算的变化量，保留实际生效值。
  let openingTrait=null;
  function recordTraitChange(u,key,value){
   if(openingTrait?.owner===u)openingTrait.action.changes.push(`${key} ${value}`);
  }
  function gain(u,key,amount,until=0,expiry={}){
   if(!amount)return;
   if(key==='guard'){
    gain(u,'physGuard',amount,until,expiry);gain(u,'magicGuard',amount,until,expiry);return;
   }
   const defense=key==='physGuard'||key==='magicGuard',before=effectValue(u,key)||0;
   u[key]=(u[key]||0)+amount;
   if(until){
    const entry={key,amount,until,...expiry};u.temporary.push(entry);
    if(amount<0&&immuneDebuff(u)){u[key]-=amount;entry.suspended=true}
    if(amount>0&&round)freeGained(u);
   }
   const total=effectValue(u,key);
   const applied=defense||key==='basicBoost'?total-before:amount,attenuated=defense&&Math.abs(applied-amount)>1e-8;
   if(flow)fact('bonus',u,u,{stat:effectNames[key]||key,amount:fmt((key==='basicBoost'?amount:applied)*100),unit:'%',total:fmt(total*100)});
   recordTraitChange(u,effectNames[key],(applied>0?'+':'')+percent(applied));
   const trace=attenuated?'，原值 '+percent(before)+'，叠加衰减前变化 '+percent(Math.abs(amount))+'（试算）':key==='out'&&amount<0&&until?'，原增伤 '+percent(before):'';
   const duration=expiry.endStep?`，至第 ${until} 回合${expiry.endStep%4?'行动 '+expiry.endStep%4:'主动阶段'}前`:
    expiry.owner?'，随来源失效':until?'，持续至第 '+until+' 回合结束':'';
   logEffect(`${label(u)} 的${effectNames[key]}${amount>0?'增加':'减少'}${percent(Math.abs(applied))}（${percent(total)}）${trace}${duration}。`);
  }
  function changeStat(u,index,amount,openingSkill){
   const delta=fmt(amount);
   if(!delta)return;
   u.stats[index]=fmt(u.stats[index]+delta);
   if(flow)fact('bonus',u,u,{stat:statNames[index],amount:delta,unit:'',total:u.stats[index],...(openingSkill?{skill:openingSkill}:{})});
   recordTraitChange(u,statNames[index],(delta>0?'+':'')+delta);
   const text=`${label(u)} 的${statNames[index]}${delta>0?'增加':'减少'}${Math.abs(delta)}（${u.stats[index]}）。`;
   if(openingSkill)log(text,null,index===0?0:1);else logEffect(text);
  }
  const rateKeys={增伤:'out',免伤:'guard',武力免伤:'physGuard',智力免伤:'magicGuard',暴击:'crit',暴击伤害:'critBonus',连击:'combo',闪避:'dodge',普攻系数:'basicBoost',施疗:'healingGiven',承疗:'healingTaken'};
  Object.assign(rateKeys,{兵力策反:'convert',兵力招降:'recruit',看破:'insight',智力增伤:'magicBoost',武力增伤:'physBoost',主动宝物概率:'activeChance'});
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
  function tactic(u,name,applied=false){
   u.tacticCount++;
   if(flow)fact('trigger',u,u,{skill:name,scope:'武将战法',value:'生效'});
   log(`${label(u)} 触发战法【${name}】${flow&&applied?'，效果已施加':''}。`);
  }
  function carried(u,skill,treasure){
   if(flow)fact('trigger',u,u,{skill,scope:treasure?'武将宝物':'武将战法',value:'携带'});
   log(`${label(u)} 携带${treasure?'宝物':'战法'}【${skill}】。`,treasure);
  }
  // APK 100008、100080–83、100100、101039。每场独立，避免把来源引用带入接战副本。
  const statuses=new Map(all.map(v=>[v,{dots:new Map(),erosion:[],sorcery:null,marks:new Map(),shields:[],resists:[]} ]));
  const acted=new Set(),delayed=[],reacting=new Set(),actedThisStep=new Set();
  const contacts=new Map(all.map(u=>[u,new Set()]));
  let inActivePhase=false,step=0;
  // 战报中，同一回合内已行动与未行动的目标在下回合不同小节解控。
  const clock=()=>4*round+step;
  function beforeStep(v){
   const st=statuses.get(v);
   if(st.disarmEnd&&st.disarmEnd<=clock()){
    v.disarm=0;st.disarmEnd=0;log(`${label(v)} 的【怯战】效果结束。`);
   }
   for(const [k,m] of st.marks)if((m.endStep&&m.endStep<=clock())||(k==='挑衅'&&!m.u.hp)){
    st.marks.delete(k);log(`${label(v)} 的【${k}】效果结束。`);
   }
   for(const x of st.resists)if((x.endStep&&x.endStep<=clock())||(x.owner&&!x.owner.hp)){
    const count=x.amount;
    v.resist=Math.max(0,v.resist-count);x.amount=0;
    if(x.innate)resistEnded(v,count);
   }
   if(st.assault&&!st.assault.owner.hp)finishAssault(v);
   for(const aura of st.auras||[])if(!aura.owner.hp&&!aura.ended){
    aura.ended=true;v[aura.key]-=aura.amount;
    log(`${label(v)} 来自${label(aura.owner)}的${effectNames[aura.key]}效果失效（${percent(effectValue(v,aura.key))}）。`);
   }
   for(const e of v.temporary.slice())if((e.endStep&&e.endStep<=clock())||(e.owner&&!e.owner.hp))expireLayer(v,e);
   if(step===4&&st.saint&&st.saint.until<=round)endSaint(v);
   if(step===1&&round===2&&st.gateTarget){
    log(`${label(st.gateTarget)} 来自${label(v)}的优先锁定效果已失效。`);st.gateTarget=null;
   }
  }
  function expireLayer(v,e){
   const i=v.temporary.indexOf(e);if(i<0)return;
   v.temporary.splice(i,1);if(!e.suspended)adjustLayer(v,e,-1);
   if(v.hp&&e.key)log(`${label(v)} 的${effectNames[e.key]}临时效果结束（${percent(effectValue(v,e.key))}）。`);
  }
  function aura(owner,v,key,amount){
   gain(v,key,amount);(statuses.get(v).auras??=[]).push({owner,key,amount});
  }
  const friends=u=>alive(u.side).filter(v=>v!==u);
  const priority=(team,front=true)=>team.some(v=>v.front===front)?team.filter(v=>v.front===front):team;
  const wounded=(team,n=1)=>[...team].sort((a,b)=>(b.max-b.hp)-(a.max-a.hp)||a.j-b.j).slice(0,n);
  const afterRounds=(duration,fn)=>delayed.push({until:round+duration-1,fn});
  const controls=new Set(['失策','怯战','震慑','内讧','混乱','难愈','挑衅','虚弱']);
  const abnormal=new Set(['受伤','连环','妖术','溺水']);
  const immuneDebuff=v=>statuses.get(v).marks.has('无懈')||statuses.get(v).marks.has('克己');
  function has(v,key){
   if(!v)return false;
   const {marks,dots,sorcery}=statuses.get(v),allOff=marks.has('无懈');
   if(controls.has(key)&&(allOff||marks.has('镇定')))return false;
   if(key==='怯战'||key==='失策')return round>0&&v[key==='怯战'?'disarm':'silence']>=round;
   if(abnormal.has(key)&&(allOff||marks.has('御患')))return false;
   if(key==='妖术')return !!sorcery;
   if(dotTypes.includes(key))return !allOff&&dots.has(key);
   if(key==='抵御')return v.resist>0;
   return marks.has(key);
  }
  const hasDot=v=>statuses.get(v).dots.size>0&&!has(v,'无懈');
  const hasDebuff=v=>!immuneDebuff(v)&&(v.temporary.some(e=>e.amount<0)||statuses.get(v).erosion.length>0);
  const hasNegative=v=>hasDot(v)||hasDebuff(v)||controlled(v)||[...abnormal].some(k=>has(v,k));
  function adjustLayer(v,e,sign){
   if(e.arrowSource){
    v.stats[1]=fmt(v.stats[1]+e.amount*sign);
    if(sign>0){
     if(flow)fact('bonus',v,v,{stat:'智力',amount:-20,unit:'%',skill:'神射破谋'});
     logEffect(`${label(v)} 的智力降低20%（${v.stats[1]}）。`);
    }else{
     if(flow)fact('expire',v,v,{effect:'智力降低',origin:e.arrowSource.name});
     log(`${label(v)} 来自${label(e.arrowSource)}的智力降低效果已失效（${v.stats[1]}）。`);
    }
   }else if(e.index!=null)changeStat(v,e.index,e.amount*sign);else v[e.key]+=e.amount*sign;
   if(e.partner)changeStat(e.partner,e.index,-e.amount*sign);
  }
  function syncImmunity(v){
   const state=statuses.get(v),suppress=immuneDebuff(v);
   for(const e of v.temporary)if(e.amount<0&&!!e.suspended!==suppress){adjustLayer(v,e,suppress?-1:1);e.suspended=suppress}
   const sorcery=state.sorcery;
   if(sorcery&&!!sorcery.suspended===has(v,'妖术')){
    const amount=sorcery.suspended?-60:60;changeStat(v,sorcery.high,amount);changeStat(v,sorcery.low,-amount);sorcery.suspended=!sorcery.suspended;
   }
  }
  function mark(v,key,duration,u=v,source=u.actions[0],expires=0){
   if(!v?.hp)return;
   if(key==='失策'||key==='怯战')return control(u,v,key==='失策'?'silence':'disarm',duration);
   if(key==='妖术'||dotTypes.includes(key))return applyNegative(u,v,key,duration,source);
   if(key==='随机免疫')key=sample(['无懈','镇定','克己','避祸','抵御','御患','坚韧'],1)[0];
   if(key==='抵御')return resistFor(v,1,duration);
   const bad=controls.has(key)||abnormal.has(key);
   if(bad)v=negativeTarget(v,key);
   if(flow)fact(controls.has(key)?'control':'status',u,v,{effect:key});
   const marks=statuses.get(v).marks,prev=marks.get(key);
   // 古锭刀的难愈跨回合延续到目标对应行动前。缚蛟索的虚弱在下次主动判定前结束。
   const fullTurn=(key==='难愈'&&step)||(key==='虚弱'&&u===v&&step===4);
   const endStep=expires||(fullTurn?clock()+4*duration:0);
   const until=Math.max(prev?.until||0,endStep?Math.ceil(endStep/4)-1:round+duration-1+Number(controls.has(key)&&(acted.has(v)||key==='虚弱'||key==='混乱'&&v===u))+Number(abnormal.has(key)&&u.banner));
   marks.set(key,{u,source,until,endStep,level:u.skills[u.actions.indexOf(source)]?.level||1,total:prev?.total||0});
   logEffect(`${label(v)} 获得【${key}】，持续至第 ${until} 回合${endStep?(endStep%4?'行动 '+endStep%4+' 前':'主动阶段前'):'结束'}。`);
   // 先攻跟随状态本身，转移、驱散和免疫都使用同一目标，不再另投一次避祸。
   if(key==='溺水'&&!prev&&has(v,key)){
    if(flow)fact('bonus',u,v,{stat:'先攻',amount:-30,unit:'',total:speed(v)});
    logEffect(`${label(v)} 的先攻减少30（${fmt(speed(v))}）。`);
   }
   if(key==='无懈'||key==='克己'||key==='御患')syncImmunity(v);
   if(bad){if(u.banner&&abnormal.has(key))erode(u,v,until);onNegative(u,v)}
  }
  function grant(v,key,amount,duration){if(v?.hp)gain(v,key,amount,round+duration-1)}
  function timedStat(v,index,delta,duration,u,source,partner,expiry={}){
   if(!v?.hp||!delta)return;
   if(delta<0&&u)v=negativeTarget(v,statNames[index]+'减少');
   const until=round+duration-1+Number(delta<0&&!!u?.banner);
   const e={index,amount:fmt(delta),until,partner,suspended:delta<0&&immuneDebuff(v),...expiry};
   v.temporary.push(e);if(!e.suspended)adjustLayer(v,e,1);
   if(delta<0&&u){if(u.banner)erode(u,v,until);onNegative(u,v)}else if(delta>0&&round)freeGained(v);
  }
  function transferStat(from,to,index,amount,duration,owner,source){
   if(!from?.hp||!to?.hp||from===to)return;
   if(from===owner)timedStat(to,index,amount,duration,owner,source,from);
   else timedStat(from,index,-amount,duration,owner,source,to);
  }
  function shieldFor(v,amount,duration){
   if(!v?.hp)return;
   const layer={amount:Math.round(amount),until:round+duration-1};statuses.get(v).shields.push(layer);v.shield+=layer.amount;
   if(flow)fact('shield',v,v,{stat:'获得',amount:layer.amount});
   logEffect(`${label(v)} 获得 ${layer.amount} 盾甲，持续至第 ${layer.until} 回合结束。`);
  }
  function resistFor(v,layers,duration,endStep,innate=false,owner=null){
   if(!v?.hp||!layers)return;
   const until=round+duration-1;statuses.get(v).resists.push({amount:layers,until,endStep,innate,owner});v.resist+=layers;v.resistUntil=Math.max(v.resistUntil||0,until);
   if(flow)fact('status',v,v,{effect:'抵御',actor:null,actorSide:null});
   logEffect(`${label(v)} 获得 ${layers} 层抵御（共 ${v.resist} 层），持续至第 ${until} 回合${endStep?(endStep%4?'行动 '+endStep%4+' 前':'自身主动行动前'):'结束'}。`);
  }
  function resistEnded(v,count){
   if(!v.hp||!v.tactics.includes(12208))return;
   for(let i=0;i<count&&friends(v).length;i++){
    const [target]=sample(friends(v),1);
    heal(v,target,.32,tacticSource(v,12208),2);
   }
  }
  function consumeLayers(list,amount){
   for(const layer of list){const used=Math.min(amount,layer.amount);layer.amount-=used;amount-=used;if(!amount)break}
  }
  function clearSorcery(v){
   const state=statuses.get(v),s=state.sorcery;state.sorcery=null;
   if(!s.suspended){changeStat(v,s.high,60);changeStat(v,s.low,-60)}
  }
  function cleanse(v,count=1,mode='negative'){
   const state=statuses.get(v),positive=mode==='positive',choices=[];
   for(const key of state.marks.keys()){
    const bad=controls.has(key)||abnormal.has(key);
    if((mode==='dot'?abnormal.has(key):mode!=='debuff'&&bad!==positive)&&!['武圣','云龙','锐气'].includes(key))choices.push([key,()=>state.marks.delete(key)]);
   }
   if(!positive&&mode!=='debuff'){
    for(const key of state.dots.keys())choices.push([key,()=>state.dots.delete(key)]);
    if(state.sorcery)choices.push(['妖术',()=>clearSorcery(v)]);
    if(mode!=='dot')for(const [key,name] of [['disarm','怯战'],['silence','失策']])if(v[key]>=round)choices.push([name,()=>v[key]=0]);
   }
   if(positive&&v.resist)choices.push(['抵御',()=>{
    const innate=state.resists.find(x=>x.amount)?.innate;
    v.resist--;consumeLayers(state.resists,1);if(innate)resistEnded(v,1);
   }]);
   if(mode!=='dot')for(const e of v.temporary)if((e.amount>0)===positive)choices.push([statNames[e.index]||effectNames[e.key],()=>{
    if(!e.suspended)adjustLayer(v,e,-1);v.temporary.splice(v.temporary.indexOf(e),1);
   }]);
   if(!positive&&mode!=='dot')for(const layer of state.erosion)choices.push(['妖蚀',()=>{
    state.erosion.splice(state.erosion.indexOf(layer),1);for(const i of erosionOrder)changeStat(v,i,layer.amount);
   }]);
   const chosen=sample(choices,count);for(const [key,clear] of chosen){clear();logEffect(`${label(v)} 的【${key}】被清除。`)}
   syncImmunity(v);return chosen.length;
  }
  // 血战八方先折换伤害，再结算目标盾甲。治疗按折换量的五倍计算，受伤兵上限约束。
  function convertDamage(u,v,amount){
   if(amount<=0||u.side===v.side||!u.tactics.includes(13104))return amount;
   const [ally]=wounded(alive(u.side));
   if(ally&&ally.hp<ally.max){
    const recovered=flatHeal(u,ally,amount*.75*Math.max(0,1+ally.healingTaken),tacticSource(u,13104),true,false);
    if(recovered)logEffect(`${label(u)} 为${label(ally)}恢复兵力${recovered}（${ally.hp}）。`);
   }
   return amount*.85;
  }
  function specialLoss(u,v,amount,source,reason){
   if(!v?.hp||!amount||u.banner)return 0;
   const {loss}=applyLoss(u,v,Math.round(convertDamage(u,v,amount)),source,true,logEffect);
   logEffect(`${label(u)} 的【${reason}】令${label(v)} 损失 ${loss} 兵力（剩余 ${v.hp}）。`);return loss;
  }
  function transferTroops(from,to,amount,owner,source){
   if(!to?.hp)return;
   const loss=specialLoss(owner,from,Math.min(amount,to.max-to.hp),source,'蛊惑');if(loss)flatHeal(owner,to,loss,source);
  }
  // 自带被动、指挥的状态只属于本场。锁定武将和宝物名，避免误认 NPC 的替换技能。
  const passiveNames={10004:'忠候剑',10006:'雁翅刀',10007:'逐虎戟',10008:'沥泉枪',10012:'济河论',10018:'愍侯剑',10019:'贯石枪',10020:'九星笄',
   10101:'蜀主剑',10104:'玉狮银盔',10107:'八宝麒麟弓',10108:'眉心坠',10110:'天工簪',10115:'白毦兜鍪',10121:'环首剑',
   10201:'赤霄笛',10204:'赤锋剑',10207:'知止剑',10208:'衠钢槊',10215:'玉骨伞',10220:'断江刀',
   10302:'思召剑',10307:'破虏槊',10308:'烈鬃盔',10310:'灵枢九针',10314:'棘皮铠',10315:'裂胆槊'};
  const passiveState=new Map(all.map(v=>[v,{}]));
  function innateDodge(v,attacker){
   const extra=passiveState.get(v).dotDodge;
   return extra&&hasDot(attacker)?extra:0;
  }
  function innateActiveChance(u){
   const state=passiveState.get(u),extra=state.nextActive||0;
   if(extra){state.nextActive=0;logEffect(`${label(u)} 的【眉心坠】本次主动概率增加${percent(extra)}。`)}
   return extra;
  }
  function orderOwner(u,mental){
   return sides[u.side].find(v=>v.hp&&passiveState.get(v).orders?.[Number(mental)]>0);
  }
  // 此处只读倍率；实际扣兵后再消耗号令及一次性减伤，避免预估、抵御和闪避消耗。
  function innateScale(u,v,mental,basic,dot,source){
   const state=passiveState.get(v);
   let scale=u.poShi&&source===u.actions[0]?1+.25*u.poShi:1;
   const oppositeGuard=statuses.get(v).oppositeGuard;
   if(oppositeGuard&&byHero.get(u.id)?.sex&&byHero.get(v.id)?.sex&&byHero.get(u.id).sex!==byHero.get(v.id).sex)scale*=1-oppositeGuard;
   if(state.craft&&byHero.get(u.id)?.sex==='男')scale*=1-state.craft.reduction;
   if(basic&&v.resist&&state.resistGuard)scale*=1-state.resistGuard;
   if(!basic&&!dot&&u.side!==v.side){
    const owner=orderOwner(u,mental);
    if(owner)scale*=1+param(owner.skills[0],0,.2);
    if(state.balance?.mental===mental)scale*=1-state.balance.reduction;
   }
   return scale;
  }
  function innateDealt(u,v,damage,mental,basic,dot,source){
   if(!damage||basic||dot||u.side===v.side)return;
   const targetState=passiveState.get(v);
   if(targetState.balance?.mental===mental){
    logEffect(`${label(v)} 触发【文武相济】，本次${mental?'智力':'武力'}技能伤害降低${percent(targetState.balance.reduction)}。`);
    targetState.balance=null;
   }
   const owner=orderOwner(u,mental);if(!owner)return;
   const s=owner.skills[0],orders=passiveState.get(owner).orders;
   const left=--orders[Number(mental)],action=activate(owner,0);
   logEffect(`${label(u)} 的【${source.name}】消耗 1 个${mental?'士林':'将门'}号令（余 ${left} 个），本次增伤${percent(param(s,0,.2))}。`);
   const [keeper]=alive(u.side).sort((a,b)=>b.stats[2]-a.stats[2]||a.j-b.j);
   const reduction=param(s,2,.12);
   passiveState.get(keeper).balance={mental:!mental,reduction};
   const restored=flatHeal(owner,keeper,damage*param(s,1,.4),action);
   logEffect(`${label(keeper)} 触发【文武相济】，恢复 ${restored} 兵力，下次受到${mental?'武力':'智力'}技能伤害降低${percent(reduction)}。`);
  }
  // 101002 屯田是特殊状态，按层同步加减，避免将其增伤惩罚误算为可净化的负面状态。
  function farmLayers(v,count){
   const farm=passiveState.get(v).farm,delta=count-farm.count;
   farm.count=count;
   logEffect(`${label(v)} 的【屯田】${delta>0?'增加':'减少'} ${Math.abs(delta)} 层（余 ${count} 层）。`);
   gain(v,'healingTaken',delta*farm.healing);gain(v,'guard',delta*farm.guard);gain(v,'out',-delta*farm.penalty);
  }
  function teamLossPassives(v,damage){
   const farm=passiveState.get(v).farm;
   if(v.hp&&farm?.count&&farm.owner.hp&&rand()<.18){
    const action=activate(farm.owner,0);logEffect(`${label(v)} 受击触发【屯田】恢复。`);
    heal(farm.owner,v,farm.recovery,action);
   }
   for(const owner of sides[v.side]){
    const state=passiveState.get(owner);
    if(!owner.hp||state.loyalty==null||state.loyalty>=6)continue;
    // 101011 每次受击只增加一层，溢出部分不带入下次。按受击者初始兵力折算。
    state.lostRatio+=damage/v.max;
    if(state.lostRatio<.1-1e-10)continue;
    state.lostRatio=0;state.loyalty++;
    const s=owner.skills[0],rate=.015*(s.level||10);
    activate(owner,0);logEffect(`${label(owner)} 的【忠勇】增加 1 层（${state.loyalty}/6）。`);
    gain(owner,'basicBoost',rate);gain(owner,'recruit',rate);
    if(state.loyalty===6)gain(owner,'guard',param(s,2,.33));
   }
  }
  // 按受益者各自的主动行动结算，而非刘备行动时一次性治疗全队。
  function shuSword(v){
   for(const u of alive(v.side)){
    const s=u.skills[0];if(u.id!==10101||s?.name!=='蜀主剑')continue;
    const action=activate(u,0);
    heal(u,v,param(s,0,.6),action,highest(u));
    if(v===wounded(alive(v.side))[0])heal(u,v,param(s,1,.7),action,highest(u));
    else if(hasNegative(v)&&rand()<param(s,2,.75))cleanse(v);
   }
  }
  function innateEvent(event,u,ctx={}){
   if(event==='damaged'&&ctx.damage>0)teamLossPassives(u,ctx.damage);
   if(!u.hp)return false;
   const state=passiveState.get(u),s=u.skills[0];
   if(event==='end'&&state.farm?.count)farmLayers(u,Math.max(0,state.farm.count-state.farm.decay));
   if(event==='afterActive'&&state.craft?.owner.hp){
    const {owner,recovery}=state.craft;
    heal(owner,u,recovery,activate(owner,0));
   }
   if(event==='beforeBasic')for(const owner of sides[u.side]){
    if(!owner.hp||!passiveState.get(owner).river)continue;
    const weapon=owner.skills[0],power=rand()<.5,boost=rand()<.5;
    if(!power&&!boost)continue;
    activate(owner,0);
    if(power)timedStat(u,0,parseFloat(weapon.params?.[0]??10),1);
    if(boost)grant(u,'out',param(weapon,1,.08),1);
   }
   if(!s||!passiveNames[u.id]||passiveNames[u.id]!==s.name)return false;
   const p=(i,fallback)=>param(s,i,fallback),trigger=()=>activate(u,0);
   if(event==='open'){
    switch(u.id){
     case 10007:state.loyalty=state.lostRatio=0;uncertain.add(s.name);break;
     case 10008:trigger();gain(u,'dodge',p(0,.35));u.poShi=0;return true;
     case 10018:{
      const others=friends(u);
      if(!others.length)break;
      trigger();for(const v of others){changeStat(v,0,parseFloat(s.params?.[0]??30.5));gain(v,'recruit',p(1,.152))}
      return true;
     }
     case 10104:trigger();gain(u,'basicBoost',p(0,.2));return true;
     case 10110:{
      const [v]=sample(friends(u).filter(x=>x.front),1);
      if(!v){log(`${label(u)} 携带宝物【${s.name}】，没有可选前排友军。`,s);return true}
      trigger();const amount=u.stats[1]*p(0,.12);
      changeStat(v,1,amount);changeStat(v,2,amount);
      passiveState.get(v).craft={owner:u,reduction:p(1,.12),recovery:p(2,1)};
      logEffect(`${label(v)} 受到男性武将的伤害降低${percent(p(1,.12))}，主动行动后恢复兵力。`);return true;
     }
     case 10207:
      trigger();for(const v of alive(u.side)){
       gain(v,'dodge',p(0,.15));passiveState.get(v).dotDodge=p(1,.25)-p(0,.15);
      }return true;
     case 10208:state.resistGuard=p(5,.4);break;
     case 10220:state.river=true;break;
     case 10302:state.orders=[0,0];break;
     case 10307:trigger();gain(u,'dodge',p(0,.25));return true;
     case 10314:trigger();gain(u,'combo',p(0,.5));gain(u,'recruit',p(1,.4));return true;
     case 10315:trigger();changeStat(u,0,u.stats[0]*p(0,.255));gain(u,'physBoost',p(1,.34));gain(u,'magicGuard',-p(2,.15));return true;
    }
    log(`${label(u)} 携带宝物【${s.name}】。`,s);return true;
   }
   if(event==='start'){
    switch(u.id){
     case 10006:{
      const [v]=sample(priority(opponents(u),false),1);if(v)mark(v,'挑衅',1,u,trigger());break;
     }
     case 10012:if(round===1){
      trigger();const level=s.level||10;
      for(const v of alive(u.side)){
       passiveState.get(v).farm={owner:u,count:0,healing:.0025*level,guard:.0025*level,penalty:.004*level,recovery:p(3,.75),decay:u.tactics.includes(12012)?3:2};
       farmLayers(v,10);
      }
     }break;
     case 10019:if(round<=4){
      const [v]=sample(priority(opponents(u)),1);if(!v)break;
      hit(u,v,p(0,2.4),false,trigger());if(u.hp&&v.hp&&rand()<p(1,1))control(u,v,'silence');
     }break;
     case 10115:trigger();grant(u,'aid',p(0,.35),1);break;
     case 10121:if(alive(u.side).length>=opponents(u).length){trigger();grant(u,'physBoost',p(0,.72),1)}break;
     case 10302:
      trigger();state.orders[0]+=2;state.orders[1]+=2;
      logEffect(`${label(u)} 获得将门号令、士林号令各 2 个（累计 ${state.orders[0]}、${state.orders[1]} 个）。`);break;
     case 10310:{
      const [v]=wounded(friends(u));if(!v)break;
      const action=trigger();heal(u,v,p(0,1.5),action);grant(v,'out',p(1,.16),2);
      for(const kind of ['镇定','克己'])if(rand()<p(2,.75))mark(v,kind,1,u,action);
      break;
     }
    }
   }else if(event==='beforeActive'){
    switch(u.id){
     case 10020:{
      const action=trigger(),[ally]=sample(alive(u.side),1),[foe]=sample(opponents(u),1);
      heal(u,ally,p(0,1.1),action);if(foe)mark(foe,'难愈',1,u,action);break;
     }
     case 10107:if(state.bow===4){
      const action=trigger();
      for(const v of sample(opponents(u),2)){
       hit(u,v,p(1,2.2),false,action);if(u.hp&&v.hp&&rand()<.75)mark(v,'难愈',1,u,action);
      }
     }break;
     case 10204:{
      const [v]=sample(priority(opponents(u)),1);if(v)hit(u,v,p(0,1.64),false,trigger(),false,'',p(1,.6),hasDot(v)?p(2,.6):0);
      break;
     }
     case 10208:{
      const aid=rand()<p(0,1),layers=[2,3,4].filter(i=>rand()<p(i,1-(i-2)*.25)).length;
      if(aid||layers)trigger();
      if(aid)gain(u,'aid',p(1,.4),round+1,{endStep:clock()+4});
      if(layers)resistFor(u,layers,2,clock()+4,true);
      break;
     }
    }
   }else if(event==='afterActive'&&u.id===10207){
    const action=trigger();
    if(u.stats[0]>u.stats[1])for(const v of opponents(u))hit(u,v,p(2,.76),false,action);
    else for(const v of alive(u.side))heal(u,v,p(3,.48),action);
   }else if(event==='afterActiveCast'&&(u.id===10108||u.id===10201)&&opponents(u).length){
    const flute=u.id===10201;
    if(!flute&&state.lastCast===round)return;
    state.lastCast=round;const action=trigger();
    for(const v of sample(opponents(u),2)){
     if(!u.hp)break;
     const dot=hasDot(v);
     hit(u,v,p(0,flute?1.46:1.3),flute,action,false,'',0,flute&&dot?p(1,.5):0);
     if(flute){if(u.hp&&v.hp&&rand()<.5)applyNegative(u,v,'灼烧',1,action)}
     else if(dot)state.nextActive=p(1,.15);
    }
   }else if(event==='end'&&u.id===10107){
    const count=state.bow||0,next=Math.min(4,count+(hasNegative(u)?1:2));
    if(next>count){trigger();state.bow=next;logEffect(`${label(u)} 武力增伤已叠加 ${next}/4 层。`);gain(u,'physBoost',(next-count)*p(0,.1))}
   }else if(event==='damaged'&&ctx.damage>0){
    const v=ctx.attacker;
    switch(u.id){
     case 10004:if(v?.hp){
      const reduce=rand()<.2,counter=rand()<.2;if(!reduce&&!counter)break;
      const action=trigger();if(reduce)applyNegative(u,v,'增伤减少',1,action,p(0,.15));
      if(counter)hit(u,v,p(1,.72),false,action);
     }break;
     case 10006:if(ctx.basic&&rand()<p(2,.22)){
      const action=trigger();if((state.guards||0)<8){state.guards=(state.guards||0)+1;gain(u,'guard',p(0,.05))}
      heal(u,u,p(1,.4),action,2);
     }break;
     case 10115:if(rand()<p(1,.2)){
      // 额外损兵修正未获实测，按已损比例线性试算。
      uncertain.add(s.name);heal(u,u,p(2,.44)*(2-u.hp/u.max),trigger(),2);
     }break;
     case 10215:
      if(ctx.basic){if(rand()<p(2,.2))heal(u,u,p(1,.45),trigger(),2)}
      else if(!ctx.dot&&v?.hp&&rand()<p(0,.5)){trigger();control(u,v,rand()<.5?'silence':'disarm')}
      break;
     case 10308:if(ctx.basic&&rand()<p(0,.12)){
      const foes=opponents(u),available=foes.filter(x=>!has(x,'挑衅'));
      const [target]=sample(available.length?available:foes,1);if(!target)break;
      const restore=v&&hasDot(v),action=trigger();applyNegative(u,target,'伤损',1,action);mark(target,'挑衅',1,u,action);
      if(restore)heal(u,u,p(1,.9),action,2);
     }break;
    }
   }else if(event==='dodge'&&(u.id===10008||u.id===10307)){
    if(state.evadeRound!==round){state.evadeRound=round;state.evadeAttacks=0}
    if(u.id===10008&&state.evadeAttacks<4){
     const [v]=sample(opponents(u),1);if(!v)return;
     state.evadeAttacks++;const action=trigger();
     u.poShi=Math.max(0,(u.poShi||0)+(v.hp/v.max>u.hp/u.max?1:-1));
     logEffect(`${label(u)} 现有 ${u.poShi} 层破势，本次自带宝物增伤${percent(u.poShi*.25)}。`);
     hit(u,v,p(1,.45),false,action);
    }else if(u.id===10307&&state.evadeAttacks<3&&u.disarm<round&&rand()<p(1,1)){
     const target=u.target?.hp?u.target:nearest(u);if(!target)return;
     state.evadeAttacks++;trigger();hit(u,target,1+(u.basicBoost||0),false,activate(u,3),true);
    }
   }else if(event==='afterBasic'&&u.id===10104&&ctx.damage>0&&opponents(u).some(v=>v!==ctx.target)){
    // 100006–100009 分为减益、控制、持续伤害及其他负面四类，同类不重复计算。
    const live=all.filter(v=>v.hp);
    const count=[hasDebuff,v=>controlled(v)||['震慑','内讧','混乱','难愈','挑衅','虚弱'].some(k=>has(v,k)),hasDot,
     v=>statuses.get(v).sorcery||['溺水','受伤','连环'].some(k=>has(v,k))].filter(test=>live.some(v=>test(v))).length;
    const action=trigger();
    for(let i=0;i<=count;i++){
     const [v]=sample(opponents(u).filter(x=>x!==ctx.target),1);if(!v)break;
     specialLoss(u,v,ctx.damage*(i?p(1,.3):p(2,.55)),action,'溅射');
    }
   }
  }
  // 自由宝物按本场的等级、升阶和星级效果读取。计数和目标引用仅保留在本场。
  const freeWatch=new Map(),freeStates=new Map();
  for(const u of all)for(let i=1;i<u.skills.length;i++){
   const s=u.skills[i];if(!s?.id||!['被动','指挥'].includes(s.type))continue;
   const values=unit=>Array.from((s.desc||'').matchAll(/([\d.]+)(%|点)/g)).filter(m=>m[2]===unit).map(m=>Number(m[1])/(unit==='%'?100:1));
   const entry={u,s,i,r:values('%'),p:values('点'),seen:new Map(),count:0};
   freeStates.set(u.actions[i],entry);
   if(!freeWatch.has(s.id))freeWatch.set(s.id,[]);
   freeWatch.get(s.id).push(entry);
  }
  function freeBest(team,k){return team.slice().sort((a,b)=>b.stats[k]-a.stats[k]||a.j-b.j)[0]}
  function freeLowest(team){return team.slice().sort((a,b)=>a.hp-b.hp||a.j-b.j)[0]}
  function freeBasic(attacker){
   for(const a of freeWatch.get(11006)||[]){ // 龟钮金印：累计所有敌军的普攻，包括连击。
    const {u,i,r}=a;if(!u.hp||attacker.side===u.side||++a.count%8)continue;
    const [v]=sample(opponents(u),1);if(!v)continue;
    const source=activate(u,i);logEffect(`敌方累计发动 ${a.count} 次普攻。`);
    if(rand()<.5)applyNegative(u,v,'增伤减少',1,source,r[0]);else control(u,v,'disarm',1);
   }
  }
  function freeGained(v){
   if(!round||!v.hp)return;
   for(const a of freeWatch.get(11213)||[]){ // 苍竹璧：每个目标分别限次，先标记以免增益连锁重入。
    const {u,i,r,seen}=a;if(!u.hp||u.side!==v.side||seen.get(v)===round)continue;
    seen.set(v,round);const source=activate(u,i);
    heal(u,v,r[0],source);mark(v,'随机免疫',1,u,source);
   }
  }
  function freeHealed(healer,target,amount){
   if(!round||!amount||!healer.hp)return;
   for(const {u,i,r} of freeWatch.get(11569)||[]){ // 昭武盔：反制施疗者。
    if(u.hp&&healer.side!==u.side&&rand()<r[1])applyNegative(u,healer,'免伤减少',1,activate(u,i),r[2]);
   }
  }
  function freeHitFactor(u,v,mental,basic,dot){
   let factor=1;
   if(!mental&&freeWatch.has(11566)&&hasDebuff(v))for(const a of freeWatch.get(11566)){
    if(a.u===u){activate(u,a.i);factor*=1+a.r[0];logEffect(`目标处于减益状态，武力伤害提高${percent(a.r[0])}。`)}
   }
   if(!basic&&!dot){
    for(const a of freeWatch.get(11304)||[])if(a.u===v){
     activate(v,a.i);factor*=1-a.r[0];logEffect(`本次技能伤害降低${percent(a.r[0])}。`);
    }
    for(const a of freeWatch.get(11407)||[])if(a.u===v&&a.pending){
     const reduction=a.pending;a.pending=0;factor*=1-reduction;logEffect(`${label(v)} 的【${a.s.name}】使本次技能伤害降低${percent(reduction)}。`,a.s);
    }
   }
   return factor;
  }
  function freeDealt(attacker,v,damage,mental){
   if(mental||!damage||!attacker.hp)return;
   for(const a of freeWatch.get(11413)||[]){ // 遁甲天书：第三回合指定施疗者，以实际兵损为基础。
    if(a.bearer!==attacker)continue;
    const target=freeLowest(alive(attacker.side));if(!target)continue;
    if(!a.action){
     a.action={name:a.s.name,title:a.s.name,desc:a.s.desc,count:0,damage:0,heals:0};
     attacker.actions.push(a.action);
    }
    a.action.count++;
    const rate=damage*a.r[1]/(110+Math.max(0,attacker.stats[1])*1.7);
    const healed=heal(attacker,target,rate,a.action,1,true);
    logEffect(`${label(attacker)} 触发【${a.s.name}】，武力伤害 ${damage} × ${percent(a.r[1])}，为${label(target)}恢复 ${healed} 兵力。`,a.s);
   }
  }
  function freeEvent(event,u,s,i,ctx={}){
   const a=freeStates.get(u.actions[i]);if(!a||!u.hp)return false;
   const {r,p}=a,fire=()=>activate(u,i);
   if(event==='open'){
    // 其余常驻加成由 openingBonus 读取，已有专用逻辑的宝物继续走原路径。
    switch(s.id){
     case 11210: // 吴都督印：增伤、暴击和代价均仅作用于队友。
      if(friends(u).length){fire();for(const v of friends(u)){gain(v,'out',r[0]);gain(v,'crit',r[1]);gain(v,'guard',-r[2])}}
      uncertain.add(s.name);return true;
     case 11404:{ // 凤凰步摇：阵营转换计入基础属性，此处只结算全女条件。
      const team=sides[u.side];fire();
      if(team.every(v=>byHero.get(v.id)?.sex==='女')){
       for(const [index,key] of [[0,'out'],[2,'guard'],[1,'healingGiven']])gain(freeBest(team,index),key,r[1]);
      }else logEffect('未满足全女性队伍条件。');
      return true;
     }
     case 11406: // 皇羲篇
      fire();for(const v of friends(u)){changeStat(v,0,-p[0]);changeStat(v,1,-p[0])}
      changeStat(u,2,p[1]);changeStat(u,3,p[1]);gain(u,'activeChance',r[0]);return true;
     case 11558:fire();changeStat(u,highest(u),p[0]);return true; // 貔貅罐
     case 11569:fire();changeStat(u,2,u.stats[0]*r[0]);uncertain.add(s.name);return true;
     default:return false;
    }
   }
   if(event==='start')switch(s.id){
    case 11008:{ // 天人橹：分别传递当前武力和智力免伤，不复制负值。
     const team=friends(u),phys=Math.max(0,guardValue(u,false))*r[0],magic=Math.max(0,guardValue(u,true))*r[0];
     if(team.length&&(phys||magic)){fire();for(const v of team){grant(v,'physGuard',phys,1);grant(v,'magicGuard',magic,1)}}
     break;
    }
    case 11019:{ // 玉具剑：同一次判定和损兵快照，不能让第一项增益触发的治疗改变第二项。
     if(rand()>=r[0]){log(`${label(u)} 的【${s.name}】触发失败（概率 ${percent(r[0])}）。`,s);break}
     // 满兵实战为 10.8%（按满级面板 36% 折算）；其余区间暂按线性插值。
     const lost=1-u.hp/u.max,rate=r[1]*(.3+.7*lost);
     activate(u,i,'触发',{...s,desc:`${s.desc}\n已损兵力比 ${percent(lost)}，面板 ${percent(r[1])} → ${percent(rate)}（试算）。`});
     for(const key of ['recruit','physBoost']){
      logEffect(`${label(u)} 已损兵力比 ${percent(lost)}，【${effectNames[key]}增加】由 ${percent(r[1])} 衰减至 ${percent(rate)}（试算）。`);
      grant(u,key,rate,1);
     }
     break;
    }
    case 11120: // 獬豸冠
     if(round>=3){
      const factor=scaledEffect(u.stats[2]);fire();
      timedStat(freeBest(alive(u.side),0),0,p[0]*factor,1);
      grant(freeBest(alive(u.side),1),'healingGiven',r[1]*factor,1);
     }break;
    case 11205:{ // 赤罽帻：两个目标分别掷骰，同一人第二次判定可吃到已挑衅加成。
     if(round%2)break;
     let source;
     for(const k of [0,1]){
      const v=freeBest(opponents(u),k);if(!v||rand()>=r[0])continue;
      source??=fire();const extra=has(v,'挑衅')?r[2]:0;
      mark(v,'挑衅',1,u,source);applyNegative(u,v,'增伤减少',1,source,r[1]+extra);
     }
     break;
    }
    case 11413:
     if(round===1){const source=fire();for(const v of sample(opponents(u),2))applyNegative(u,v,'增伤减少',2,source,r[0])}
     if(round===3&&friends(u).length){a.bearer=freeBest(friends(u),0);fire();logEffect(`${label(a.bearer)} 造成武力伤害后将为我方兵力最低者恢复兵力。`)}
     break;
    case 11504: // 杂诗
     if(round===1&&friends(u).length){fire();for(const v of friends(u))gain(v,'magicBoost',r[0])}break;
    case 11560: // 先锋铠
     if(u.front&&rand()<r[0]){
      fire();
      const layers=1+Number(rand()<.5);
      // The battle report records each application separately.
      for(let n=0;n<layers;n++)resistFor(u,1,1);
     }break;
    case 11563: // 孙子残篇
     if(round===1){const source=fire();for(const v of opponents(u)){timedStat(v,1,-p[0],2,u,source);timedStat(v,2,-p[1],2,u,source)}}break;
   }
   if(event==='beforeBasicPhase'||event==='beforeActive'){
    if(s.id===11307&&hasNegative(u)&&rand()<r[0]){fire();cleanse(u,1)} // 传国玉玺
    if(s.id===11114&&a.last!==round){ // 七星灯，每回合首次行动前。
     // 只计此刻剩余的盾甲。先行动的友军可能已举盾，施术者本次移动的盾尚未获得。
     const strength=v=>v.hp+v.shield;
     const [v]=alive(u.side).sort((a,b)=>strength(a)-strength(b)||a.j-b.j);
     if(!v)return;
     a.last=round;
     const source=fire();
     if(flow)fact('status',u,v,{effect:'治疗'});
     logEffect(`${label(u)} 为${label(v)}施加【治疗】。`);
     const full=v.hp===v.max;
     const restored=heal(u,v,r[0],source);
     if(full&&!restored){
      if(flow)fact('heal',u,v,{amount:0,remaining:v.hp,skill:s.name});
      logEffect(`${label(v)} 恢复兵力0（${v.hp}）。`);
     }
     mark(v,'续命',1,u,source);
    }
   }
   if(event==='beforeActive'&&s.id===11306&&friends(u).length){ // 西园校尉印：实际攻击者出手并计伤。
    fire();
    for(const k of [0,1]){
     const ally=freeBest(friends(u),k),[target]=sample(opponents(u),1);if(!ally||!target||!u.hp)break;
     let action=a.seen.get(ally);
     if(!action){action={name:s.name,title:s.name,desc:s.desc,count:0,damage:0,heals:0};ally.actions.push(action);a.seen.set(ally,action)}
     action.count++;logEffect(`指挥${label(ally)} 对${label(target)}发动${k?'智力':'武力'}攻击。`);
     hit(ally,target,r[k+1],Boolean(k),action);
    }
   }
   if(event==='afterBasic')switch(s.id){
    case 11007:{ // 游侠双戟：按本次普攻兵损与举盾抵挡量溅射，特殊伤害不再走普攻触发。
     const others=opponents(u).filter(v=>v!==ctx.target);if(!ctx.damage||!others.length)break;
     const source=fire();for(const v of others)specialLoss(u,v,ctx.damage*r[1],source,'游侠双戟溅射');break;
    }
    case 11112: // 云尘双枪
     if(opponents(u).length&&rand()<r[2])hit(u,sample(opponents(u),1)[0],r[3],false,fire());break;
    case 11204: // 古锭刀
     if(++a.count%5===0){
      const v=freeLowest(opponents(u));if(!v)break;
      const source=fire();hit(u,v,r[1],false,source);if(v.hp&&u.hp&&rand()<r[2])mark(v,'难愈',1,u,source);
     }
     break;
    case 11403: // 飞将紫金冠
     if(opponents(u).length&&rand()<r[1])hit(u,sample(priority(opponents(u)),1)[0],r[2],false,fire());break;
   }
   if(event==='charge'){
    const v=ctx.target;
    if(s.id===11107&&!a.charged){ // 狮盔兽带
     a.charged=true;const source=fire();
     if(v?.hp){
      const victim=negativeTarget(v,'武力免伤减少'),rate=Math.ceil(r[0]*(1+Math.max(0,u.stats[0]-100)/250)*1000-1e-9)/1000;
      gain(victim,'physGuard',-rate,8,{owner:u});onNegative(u,victim);
     }
     for(const target of opponents(u).filter(x=>x!==v)){
      const end=clock()+4+Number(actedThisStep.has(target));
      if(u.stats[0]>target.stats[0]){
       mark(target,'混乱',2,u,source);const m=statuses.get(target).marks.get('混乱');if(m?.source===source)m.endStep=end;
      }else{
       const victim=control(u,target,'disarm',2);
       if(victim&&victim.disarm===round+1)statuses.get(victim).disarmEnd=end;
      }
     }
    }
    if(s.id===11508&&!ctx.countered&&v?.hp){hit(u,v,r[0],false,fire());if(v.hp&&u.hp)control(u,v,'silence',2)} // 马槊
   }
   if(event==='prepare'&&s.id===11108){ // 鹦鹉战袍在开始准备时触发，并非次回合释放时。
    fire();resistFor(u,2,2,clock()+4);u.nextActiveChance=(u.nextActiveChance||0)+r[0];
    logEffect(`${label(u)} 下次主动宝物发动概率增加${percent(r[0])}。`);
   }
   if(event==='afterActive')switch(s.id){
    case 11412: // 伤寒杂病论：控制和减益不属于异常状态。
     if(round%2===0){
      const source=fire();for(const v of alive(u.side)){
       heal(u,v,r[0],source);
       if(hasDot(v)||statuses.get(v).sorcery||['妖术','溺水','受伤','连环'].some(key=>has(v,key)))heal(u,v,r[1],source);
      }
     }break;
    case 11553:{const [v]=wounded(alive(u.side));if(v)heal(u,v,r[0],fire());break} // 博雅爵
    case 11556:heal(u,u,r[1],fire(),2);break; // 丹心石
   }
   if(event==='dodge'){
    if(s.id===11020&&rand()<r[1]){heal(u,u,r[2],fire(),highest(u));uncertain.add(s.name)} // 先登虎符
    if(s.id===11217){ // 隐晦白衣，智力和武力独立上限。
     const k=rand()<.5?0:1,layers=a.seen.get(k)||0;if(layers===9)return;
     a.seen.set(k,layers+1);fire();changeStat(u,k,p[0]);
    }
   }
   if(event==='damaged'&&ctx.damage>0)switch(s.id){
    case 11004: // 巾帼素衣
     if(a.count<6&&rand()<r[0]){
      const source=fire();a.count++;gain(u,'out',r[1]);logEffect(`增伤 ${a.count}/6 层。`);
      if(a.count===6)for(const v of opponents(u))if(byHero.get(v.id)?.sex==='男')hit(u,v,r[2],true,source);
     }break;
    case 11211: // 青罗伞
     if(ctx.basic&&a.last!==round&&friends(u).length&&rand()<r[1]){
      a.last=round;fire();grant(sample(friends(u),1)[0],'out',r[2],1);
     }break;
    case 11304: // 九节杖，伤害降低和附加负面状态共用一次发动。
     if(!ctx.basic&&!ctx.dot&&ctx.attacker?.hp&&rand()<r[1]){
      const [kind]=sample(['妖术','溃逃','伤损','silence','disarm'],1);
      if(kind==='silence'||kind==='disarm')control(u,ctx.attacker,kind,1);
      else applyNegative(u,ctx.attacker,kind,1,u.actions[i]);
     }break;
    case 11407: // 天子冕
     if(!ctx.basic&&!ctx.dot){
      const source=fire();
      const capacity=Math.max(u.max,u.observed?.capacity||0),small=ctx.damage<capacity*r[0];
      logEffect(`${label(u)} 当次伤害低于最大可携带兵力 ${percent(r[0])} 判断${small?'成功':'失败'}（${capacity} 兵）。`);
      if(small){a.pending=u.observed?.crown??r[1];logEffect(`下次技能伤害降低${percent(a.pending)}。`)}else heal(u,u,r[2],source,2);
     }break;
    case 11507:if(rand()<r[0])heal(u,u,r[1],fire(),2);break; // 掩心镜
    case 11551: // 大汉宗亲谱：同一击跨越两条血线时各结算一次。
     while(a.count<2&&u.hp<u.max*r[a.count]){
      a.count++;fire();grant(u,'out',r[2],2);shieldFor(u,Math.round((u.max-u.hp)*r[3]),2);
     }break;
    case 11558:if(!a.count&&u.hp<u.max*r[0]){a.count++;mark(u,'镇定',2,u,fire())}break;
   }
   if(event==='end'){
    if(s.id===11405&&byHero.get(u.id)?.sex==='女')heal(u,u,r[1],fire(),highest(u)); // 闭月钗
    if(s.id===11117){ // 连环秘策：两排各自选取，无人时不重复命中另一排。
     let source;
     for(const front of [true,false]){
      const [v]=sample(opponents(u).filter(x=>x.front===front),1);if(!v||!u.hp)continue;
      source??=fire();hit(u,v,r[0]*(hasDebuff(v)?1+r[1]:1),true,source);
     }
    }
   }
   return false;
  }
  function endSaint(u){
   const state=statuses.get(u);
   for(const {target,layer} of state.saint.layers)expireLayer(target,layer);
   state.saint=null;state.marks.delete('武圣');log(`${label(u)} 的【武圣】效果结束。`);
  }
  function beginSaint(u,source,targets){
   const state=statuses.get(u);if(state.saint)endSaint(u);
   mark(u,'武圣',3,u,source);
   const status=state.saint={until:round+2,layers:[]};
   // 先完成三次免伤判定，再对每支存活部队攻击一次。缺额轮流补给现有目标。
   for(let i=0;i<3&&targets.length;i++){
    const target=targets[i%targets.length],bad=hasNegative(target),rate=bad ? .4 : .24;
    if(bad)logEffect(`${label(target)} 处于负面状态判断成功。`);
    const start=target.temporary.length;
    gain(target,'guard',-rate,status.until,{owner:u});
    for(const layer of target.temporary.slice(start))status.layers.push({target,layer});
   }
  }
  function castInnate(u,s,index,source){
   const team=alive(u.side),foes=opponents(u),p=(i,b=0)=>param(s,i,b),points=i=>parseFloat(s.params?.[i]||0);
   const pick=(n=1,front=false)=>attackTargets(u,front?priority(foes):foes,n);
   const strike=(v,rate=p(0),mental=false,crit=0)=>hit(u,v,rate,mental,source,false,'',0,crit);
   const negative=(v,key,duration=1,amount=0)=>applyNegative(u,v,key,duration,source,amount);
   const buff=(v,key,duration=1)=>mark(v,key,duration,u,source);
   if(!s.desc||!s.params?.length)return false;
   switch(s.name){
    case '游龙珏':
     for(const v of pick(3)){
      if(!u.hp||!v.hp)continue;
      const negative=hasNegative(v),chance=negative?.65:.4;
      strike(v,p(0),true);
      if(!u.hp||!v.hp)continue;
      const success=rand()<chance;
      logEffect(`${label(v)} ${negative?'已有':'没有'}负面状态，失策和怯战判断${success?'成功':'失败'}（概率 ${percent(chance)}）。`);
      if(success){control(u,v,'silence');control(u,v,'disarm')}
     }break;
    case '令君香囊':for(const v of team){heal(u,v,p(0),source);buff(v,'克己');buff(v,'坚韧')}break;
    case '虎步鹖冠':for(const v of pick(2)){for(const k of [1,2])timedStat(v,k,-v.stats[k]*p(0),1,u,source);strike(v,p(1))}break;
    case '狼牙锤':timedStat(u,2,-u.stats[2]*p(0),2,u,source);timedStat(u,0,points(1),2);grant(u,'physCrit',p(2),2);break;
    case '肃军刀':grant(u,'guard',p(0),1);for(const v of foes)buff(v,'挑衅');heal(u,u,p(1),source,2);break;
    case '亚夫剑':for(const v of pick(1,true)){
     const previous=source.damage,extra=controlled(v);strike(v);const amount=(source.damage-previous)*p(1);
     if(extra)for(const x of foes)if(x!==v)specialLoss(u,x,amount,source,'亚夫剑溅射');
    }break;
    case '朔风烈弓':for(const v of pick(2)){strike(v);if(rand()<p(1))control(u,v,'disarm')}break;
    case '赎龙盔':grant(u,'aid',p(0),2);shieldFor(u,u.max*p(1),2);break;
    case '魏律':for(const v of sample(team,2)){heal(u,v,p(0),source);resistFor(v,points(1),1)}break;
    case '忠义帻':{
     const targets=pick(3);beginSaint(u,source,targets);for(const v of targets)strike(v);break;
    }
    case '吞山铠':for(const v of pick(3)){const dot=hasDot(v);strike(v);negative(v,'溃逃');if(dot)for(const k of [0,1])timedStat(v,k,-v.stats[k]*p(1),1,u,source)}break;
    case '明光铠':case '缚蛟索':{
     const cloud=s.name==='明光铠';if(!cloud)u.sharpLayers=3;
     for(let n=0;n<(cloud?7:3)&&u.hp&&opponents(u).length;n++){
      const [v]=attackTargets(u,cloud?opponents(u):priority(opponents(u)),1);if(!v)break;strike(v);
      if(cloud&&rand()<p(1)){u.cloudLayers=(u.cloudLayers||0)+1;logEffect(`${label(u)} 获得 1 层云龙（共 ${u.cloudLayers} 层）。`)}
     }break;
    }
    case '白狼绦':for(const v of pick(2))strike(v,p(0),false,p(1));break;
    case '昭烈袍':for(const v of foes){buff(v,'连环');negative(v,'免伤减少',1,p(0))}break;
    case '蜀科':{
     buff(u,'休整',2);const [ally]=sample(friends(u).filter(v=>!v.front),1);if(!ally)break;
     buff(ally,'休整',2);afterRounds(2,()=>{
      if(!ally.hp||has(ally,'休整')||!opponents(ally).length)return;
      const a=commandAction(ally,u,s,source);
      for(const v of opponents(ally).sort((a,b)=>a.hp/a.max-b.hp/b.max).slice(0,2))hit(ally,v,p(1),ally.stats[1]>ally.stats[0],a);
     });break;
    }
    case '空节剑':for(const v of friends(u)){heal(u,v,p(0),source);if(rand()<p(1))cleanse(v)}break;
    case '经纬卷':for(const v of pick()){negative(v,'免伤减少',2,p(0));strike(v,p(1),true)}break;
    case '厚格剑':for(const v of team){grant(v,'combo',p(0),1);resistFor(v,points(1),1)}break;
    case '关刀':case '虎翼旗':for(const v of pick(2)){
     const blade=s.name==='关刀',weak=hasDebuff(v),dot=hasDot(v);strike(v);
     if(blade||dot)timedStat(v,0,-points(1),1,u,source);if(!blade||weak)negative(v,'溃逃');
    }break;
    case '射虎珏':for(const v of team){
     const endStep=clock()+4,k=highest(v);
     resistFor(v,2,2,endStep,false,u);
     if(k===1)gain(v,'activeChance',p(0),round+1,{endStep,owner:u});
     else if(!k)gain(v,'combo',p(1),round+1,{endStep,owner:u});
     else heal(u,u,p(2),source,highest(u));
    }break;
    case '榻上策':for(const k of [0,1,2]){
     const ally=freeBest(friends(u),k);if(!ally)break;
     transferStat(u,ally,k,u.stats[k]*p(0),2,u,source);
     afterRounds(2,()=>{for(const v of [u,ally])heal(u,v,p(1),source,highest(u))});
    }break;
    case '焚江雷':for(const v of foes){negative(v,'增伤减少',2,p(0));if(!has(v,'灼烧'))negative(v,'灼烧',2);if(u.hp<u.max*.5)buff(v,'混乱',rand()<.5?1:2)}break;
    case '镇军佩':strike(pick(1,true)[0]);heal(u,u,p(1),source,2);break;
    case '刚谏笏':for(const v of sample(friends(u),1)){const k=highest(v);timedStat(v,k,points(0),2);buff(v,k===2?'养晦':'化伤',2)}break;
    case '枭姬铃':case '固陵刀':{
     const bell=s.name==='枭姬铃';for(const v of pick(1,!bell)){
      const sex=byHero.get(v.id)?.sex,own=byHero.get(u.id)?.sex;
      const pearl=bell&&u.tactics.includes(12213)&&sex&&own&&sex!==own;
      if(pearl){
       tactic(u,'明珠步障');gain(u,'physCrit',.1,round+1,{endStep:clock()+4});
      }
      for(const k of [0,2]){
       const amount=v.stats[k]*p(0)*(pearl?1.8:1);
       if(bell){
        const endStep=clock()+4+Number(actedThisStep.has(v));
        timedStat(v,k,-amount,2,u,source,u,{endStep,until:Math.ceil(endStep/4)-1});
       }else transferStat(v,u,k,amount,1,u,source);
      }
      strike(v,p(1));
      if(bell)strike(attackTargets(u,priority(opponents(u)),1)[0],p(1));
     }break;
    }
    case '合欢结':for(const v of pick(2)){const had=controlled(v);strike(v,p(0),true);control(u,v,'silence');if(had)negative(v,'免伤减少',1,p(1))}break;
    case '解烦兜鍪':grant(u,'physCrit',p(0),2);strike(pick(1,true)[0],p(1));break;
    case '贯鳞枪':for(const v of pick(2)){
     strike(v);strike(v,p(1),true);const better=[0,1].filter(k=>u.stats[k]>v.stats[k]);if(better.length)strike(v,p(2),!!sample(better,1)[0]);
    }break;
    case '止戈珏':{const [v]=wounded(team);grant(v,'guard',p(0),2);buff(v,'养晦',2);break}
    case '鸩羽笔':heal(u,wounded(team)[0],p(0),source);for(const v of foes)negative(v,'中毒',2);break;
    case '万军刀':for(const v of pick(3)){const dot=hasDot(v);strike(v);if(rand()<.65)negative(v,'伤损',2);if(dot)negative(v,'免伤减少',1,p(1))}break;
    case '伏魔刀':buff(u,'无懈');for(const v of foes)if(has(v,'妖术'))heal(u,u,p(2),source,2);
     for(const v of pick(2)){buff(v,'挑衅');for(const k of [0,1])timedStat(v,k,-v.stats[k]*p(0),1,u,source)}break;
    case '飞燕刀':for(const v of pick(2))strike(v,p(0)*(controlled(v)||has(v,'妖术')?1.5:1));break;
    case '天师冠':gain(u,'healingGiven',p(0));for(const v of team.sort((a,b)=>a.hp/a.max-b.hp/b.max).slice(0,2))heal(u,v,p(1),source);break;
    case '韘形佩':grant(u,'physGuard',p(0),1);grant(u,'aid',p(1)*foes.filter(v=>v.hp/v.max>u.hp/u.max).length,1);break;
    case '双环流星锤':for(const v of pick())for(const k of [0,1])transferStat(v,freeBest(team,k),k,points(0),2,u,source);break;
    case '悲愤诗':for(const v of pick(2)){strike(v,p(0),true);timedStat(v,rand()<.5?0:1,-points(1),1,u,source)}break;
    case '黄天法袍':return yellowRobe(u,s,source);
    default:return false;
   }
   return true;
  }
  function yellowRobe(u,s,source){
   // 已有妖术按受击前的状态判断，转移按扣兵后的兵力计算。
   for(const v of attackTargets(u,opponents(u),3)){
    const alreadySorcery=has(v,'妖术');
    hit(u,v,param(s,0,.44),true,source);
    if(!v.hp||!u.hp)continue;
    if(alreadySorcery){
     const [ally]=sample(alive(u.side),1);
     log(`${label(u)} 对${label(v)}发动【蛊惑】。`,s);
     transferTroops(v,ally,v.hp*param(s,1,.06),u,source);
    }else if(rand()<.65)applyNegative(u,v,'妖术',2,source);
    else log(`${label(u)} 对${label(v)}施加【妖术】失败（概率 65%）。`,s);
   }
   return true;
  }
  // 自由宝物的系数取本场技能文案，保留升阶、等级与星级修正。单段直伤沿用 resolveCast。
  function castFree(u,s,index,source){
   const id=s.id,d=s.desc||'';
   if(!id||!d||[11106,11402,11554,11503,11571].includes(id))return false;
   const r=Array.from(d.matchAll(/([\d.]+)%/g),m=>+m[1]/100),points=Number(d.match(/([\d.]+)点/)?.[1]);
   const foes=opponents(u),team=alive(u.side),front=priority(foes),pick=(n=1,list=foes)=>attackTargets(u,list,n);
   const strike=(v,mental=false,rate=pct(d,'伤害率'),crit=0)=>hit(u,v,rate,mental,source,false,'',0,crit);
   const negative=(v,key,duration=1,amount=0)=>applyNegative(u,v,key,duration,source,amount);
   const restore=(v,stat=1)=>heal(u,v,pct(d,'恢复率'),source,stat);
   switch(id){
    case 11002:case 11218:
     for(const v of pick(id===11002?2:1)){
      const had=controlled(v);strike(v,id===11002,r[0]*(had?1+r[1]:1));
      if(!had&&rand()<r[2])control(u,v,id===11002?'silence':'disarm');
     }break;
    case 11003:
     for(const v of pick(2)){
      if(!u.hp||!v.hp)continue;
      applyNegative(u,v,'智力免伤减少',9-round,source,r[0],{peacock:true});
      strike(v,true);
     }break;
    case 11005:
     for(const k of ['bladeReturn','counterMagic'])gain(u,k,r[0],round+2,{endStep:clock()+8});
     for(const v of pick(rand()<.5?1:2)){
      mark(v,'挑衅',2,u,source);logEffect(`${label(v)} 对非施加者造成伤害降低10%。`);
     }break;
    case 11009:case 11505:
     for(const v of sample(team,2)){restore(v);if(id===11009&&v.hp/v.max>=r[1])grant(v,'out',r[2],2)}break;
    case 11010:{
     const [v]=pick(1,front);if(v){const ratio=Math.min(u.hp,v.hp)/Math.max(u.hp,v.hp);strike(v,false,r[0]*(1+ratio*r[2]));uncertain.add(s.name)}break;
    }
    case 11011:{
     const [v]=pick();if(!v)break;
     for(const e of u.temporary.slice())if(e.amount<0){
      if(!e.suspended)adjustLayer(u,e,-1);u.temporary.splice(u.temporary.indexOf(e),1);
      if(e.index!=null)timedStat(v,e.index,e.amount,e.until-round+1,u,source);
      else{gain(v,e.key,e.amount,e.until);onNegative(u,v)}
     }
     strike(v);break;
    }
    case 11012:{const v=weakest(1-u.side);timedStat(v,2,-points,2,u,source);strike(v);break}
    case 11013:{const [v]=pick();if(v){const extra=v.stats[0]===freeBest(foes,0).stats[0];strike(v);if(extra)strike(v,false,r[1])}break}
    case 11015:
     for(const v of pick(rand()<.5?1:2)){
      const had=controlled(v);mark(v,'挑衅',1,u,source);negative(v,'免伤减少',1,r[0]);if(had)grant(u,'healingTaken',r[1],2);
     }break;
    case 11016:case 11216:{
     const [v]=id===11016?pick(1,front):foes.sort((a,b)=>b.hp/b.max-a.hp/a.max);if(!v)break;
     const dot=hasDot(v),duration=id===11016?2:1;strike(v);
     if(dot)negative(v,id===11016?'免伤减少':'增伤减少',duration,r[1]);else negative(v,'伤损',duration);break;
    }
    case 11018:{const [v]=pick();strike(v,true);if(rand()<r[1])mark(v,'混乱',1,u,source);break}
    case 11021:for(const v of pick(2))strike(v,true);restore(wounded(team)[0]);break;
    case 11022:case 11411:{
     if(id===11411)grant(u,'aid',r[0],1);
     const actor=freeBest(id===11411?friends(u):team,0);if(!actor)break;
     const action=commandAction(actor,u,s,source);
     if(id===11022){
      const targets=attackTargets(actor,foes,2);
      if(targets.length===1)targets.push(targets[0]);
      // 智力323.5时，92%基础率在两名目标上约为136.5%，其余区间为外推。
      const rate=r[0]*(1+Math.max(0,u.stats[1]-100)/460);
      for(const v of targets)if(v.hp&&actor.hp)hit(actor,v,rate,false,action);
     }
     else for(let k=0;k<4&&actor.hp;k++)hit(actor,attackTargets(actor,opponents(actor),1)[0],r[1],false,action);
     break;
    }
    case 11024:for(const v of team)cleanse(v,2);restore(wounded(team)[0]);break;
    case 11102:
     if(!d.includes('溃逃'))return false;
     for(const v of pick(3)){
     const old=has(v,'溃逃');strike(v);if(old)strike(v,false,r[1]);negative(v,'溃逃',2);
     }break;
    case 11103:for(const v of pick(3)){strike(v);if(has(v,'溃逃'))negative(v,'增伤减少',1,r[1])}break;
    case 11104:grant(u,'recruit',r[0],2);for(const v of pick(2))strike(v);break;
    case 11105:{
     if(source.count<=3)gain(u,'physCrit',r[0]);
     const lowest=freeLowest(foes);strike(foes.sort((a,b)=>a.stats[0]-b.stats[0])[0]);strike(lowest);break;
    }
    case 11110:case 11561:
     for(const v of id===11110?pick(3):pick(1,front)){strike(v);strike(v,true,r[1])}break;
    case 11111:
     for(const v of pick(2)){
      strike(v);const old=statuses.get(v).dots.get('溃逃');
      if(old){old.until++;logEffect(`${label(v)} 的【溃逃】延长至第 ${old.until} 回合结束。`)}else negative(v,'溃逃');
     }break;
    case 11113:case 11570:
     for(const v of wounded(team,2)){if(id===11113)grant(v,'healingTaken',r[0],2);restore(v)}break;
    case 11115:timedStat(u,1,u.stats[1]*r[0],2);for(const v of pick(2))strike(v,true);break;
    case 11201:
     for(const v of pick(rand()<.5?1:2)){
      if(has(v,'灼烧')){grant(u,'magicCrit',r[0],2);grant(u,'critBonus',r[0],2)}negative(v,'灼烧',2);
     }break;
    case 11202:for(const v of pick(3))strike(v,true,r[0]*(has(v,'中毒')||has(v,'灼烧')?1+r[1]:1));break;
    case 11206:for(const v of pick(front.length,front)){strike(v,false,r[0]*(front.length===1?1+r[1]:1));negative(v,'伤损')}break;
    case 11209:{const [v]=wounded(team);if(v.resist)restore(v,0);else resistFor(v,2,2,clock()+4);break}
    case 11212:{
     const [v]=sample(priority(team),1);hit(u,v,r[0],false,source,false,'',0,0,u.stats[2]);
     for(const t of pick(2)){if(rand()<r[1])control(u,t,'silence');if(rand()<r[1])control(u,t,'disarm')}break;
    }
    case 11214:{
     const selected=[true,false].flatMap(row=>sample(foes.filter(v=>v.front===row),1));
     for(const v of selected)strike(v);
     const sex=byHero.get(u.id)?.sex;
     if(sex&&selected.some(v=>byHero.get(v.id)?.sex&&byHero.get(v.id).sex!==sex))grant(u,'combo',r[1],1);break;
    }
    case 11215:{const [v]=pick(1,front);if(v)cleanse(v,1,'positive');grant(u,'innateChance',r[0],1);break}
    case 11302:for(const v of team)if(!cleanse(v,1,'dot'))restore(v);break;
    case 11303:
     for(const v of pick(2)){const old=hasDot(v);negative(v,'中毒',2);negative(v,'灼烧');if(old){strike(v,true);negative(v,'妖术')}}break;
    case 11305:grant(u,'guard',r[0],2);grant(u,'aid',r[1],2);break;
    case 11308:for(const v of pick()){negative(v,'免伤减少',1,r[0]);strike(v)}break;
    case 11309:{
     const others=friends(u);for(const v of others)mark(v,'麻沸',2,u,source);
     const [v]=wounded(others);if(v){grant(v,'healingTaken',r[0],2);restore(v)}break;
    }
    case 11311:for(const v of [u,freeBest(friends(u),0)].filter(Boolean)){
     const expiry={owner:u===v?null:u,endStep:clock()+4};
     timedStat(v,0,(v.openingStats[0]+(v.permanentForce||0))*r[0],2,u,source,null,expiry);
     gain(v,'physBoost',r[1],round+1,expiry);
    }break;
    case 11312:for(const v of pick(2))strike(v,false,r[0],has(v,'伤损')?r[1]:0);break;
    case 11401:timedStat(u,0,points,1);timedStat(u,2,points,1);grant(u,'guard',r[0],1);mark(u,'混乱',1,u,source);break;
    case 11408:for(const v of foes)if(v.front)timedStat(v,2,-v.stats[2]*r[0],1,u,source);for(const v of wounded(team,2))restore(v);break;
    case 11409:{
     const targets=foes.filter(controlled);
     if(!targets.length)logEffect(`${label(u)} 的【${s.name}】没有处于控制状态的敌方目标。`,s);
     for(const v of targets){
      // 碧血佩在主动阶段附加的受伤和减益延续一整轮。
      const endStep=clock()+4+Number(actedThisStep.has(v));
      for(const j of [1,2])timedStat(v,j,-points*scaledEffect(u.stats[1]),2,u,source,null,{endStep,until:Math.ceil(endStep/4)-1});
      mark(v,'受伤',1,u,source,endStep);
     }
     break;
    }
    case 11501:control(u,freeBest(foes,0),'disarm');break;
    case 11506:for(const v of pick(2)){strike(v,true);negative(v,'智力增伤减少',1,r[1])}break;
    case 11509:grant(u,'physBoost',r[0],1);strike(pick()[0]);break;
    case 11510:for(const v of pick(2)){strike(v);negative(v,'伤损')}break;
    case 11512:{const [v]=pick();strike(v);if(rand()<.5)strike(v);break}
    case 11555:for(const v of pick(3)){strike(v,true);if(rand()<r[1])negative(v,'承疗减少',1,r[2])}break;
    case 11557:for(const v of pick(2)){strike(v,u.stats[1]>u.stats[0]);negative(v,sample(dotTypes,1)[0])}break;
    case 11559:for(const v of pick(2)){negative(v,'免伤减少',1,r[0]);strike(v,true)}break;
    case 11562:for(const sex of ['男','女'])control(u,sample(foes.filter(v=>byHero.get(v.id)?.sex===sex),1)[0],'silence');break;
    case 11564:if(rand()<r[0]){logEffect('触发玄棋。');for(const v of pick(2))strike(v,true)}else{logEffect('触发白棋。');for(const v of sample(team,2))restore(v)}break;
    case 11565:for(const v of pick()){strike(v);control(u,v,'disarm')}break;
    case 11567:timedStat(u,0,points,1);for(const v of foes.filter(hasDot))strike(v);break;
    case 11568:strike(pick(1,front)[0]);grant(u,'combo',r[1],1);break;
    case 11572:for(const v of pick())strike(v,false,r[0]*(hasNegative(v)?1:1+r[1]));break;
    default:return false;
   }
   return true;
  }
  function commandAction(actor,owner,s,source){
   if(actor===owner)return source;
   const title=`${owner.name}·${s.name}`;
   let a=actor.actions.find(x=>x.title===title);
   if(!a){a={name:s.name,title,desc:s.desc,damage:0,heals:0,count:0};actor.actions.push(a)}
   a.count++;logEffect(`${label(owner)} 指挥${label(actor)}发动攻击。`);return a;
  }
  function treasureEvent(event,u,ctx={}){
   const key=event+':'+u.side+':'+u.j;
   if(reacting.has(key))return;
   reacting.add(key);
   try{
    innateEvent(event,u,ctx);
    if(u.hp)for(let i=1;i<u.skills.length;i++)if(u.skills[i])freeEvent(event,u,u.skills[i],i,ctx);
   }finally{reacting.delete(key)}
  }
  // 卧龙铛守护同侧存活部队，反击对象是造成伤害的武将。
  const bells=sides.map(team=>team.filter(v=>v.id===10105&&v.skills[0]?.name==='卧龙铛'));
  for(const keeper of bells.flat())keeper.bellStats={checks:0,counters:0,reductions:0};
  const yellow=sides.map(team=>team.length===3&&team.every(v=>byHero.get(v.id)?.tags?.includes('黄巾')));
  const dotTypes=['灼烧','中毒','溃逃','伤损'];
  const erosionOrder=[3,2,0,1];
  const checked=new Map(); // 奇策集：每个施加者对每名目标每回合只判定一次，失败也消耗机会。
  // 100023 避祸：仅转移负面状态，不转移伤害或同一技能的正向部分。
  function negativeTarget(v,kind){
   if(!round||(v.avoidUntil<round&&!has(v,'避祸')))return v;
   const candidates=all.filter(x=>x!==v&&x.hp>0);
   if(!candidates.length)return v;
   const [target]=sample(candidates,1);
   if(flow&&kind==='智力降低')fact('status',v,target,{effect:'转移智力降低'});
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
     if(flow)fact('trigger',u,u,{skill:fan.name,scope:'武将宝物',value:'生效'});
     logEffect(`${label(u)} 触发【${fan.name}】效果（${label(source)} 本回合首次施加负面状态）。`,fan);
     u.actions[0].count++;
     if(u.fan[key]>=6){logEffect(`${label(u)} 的${effectNames[key]}已满 6 层。`);continue}
     u.fan[key]++;u[key]+=amount;
     if(flow)fact('bonus',u,u,{stat:effectNames[key],amount:fmt(amount*100),unit:'%',total:fmt(u[key]*100)});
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
   const tip={...s,desc:s.desc+'\n承疗减少按当前智力估算。'};
   if(rand()*100>=chance){logEffect(`${label(u)} 的【${s.name}】对${label(v)}触发失败。`,tip);return}
   const src=u.actions[i];src.count++;
   logEffect(`${label(u)} 的【${s.name}】触发成功。`,tip);
   // 图鉴的数值在属性名之前，通用 pct 只识别属性名在前的格式。
   const reduction=Number(s.desc.match(/([0-9.]+)%承疗减少/)?.[1]||0)/100||pct(s.desc,'承疗');
   applyNegative(u,v,'承疗减少',1,src,reduction*scaledEffect(u.stats[1]));
   applyNegative(u,v,dotTypes[Math.floor(rand()*dotTypes.length)],1,src);
  }
  function applyNegative(u,v,kind,duration,source,amount=0,expiry){
   if(!v?.hp||!u.hp)return;
   v=negativeTarget(v,kind);
   const state=statuses.get(v),until=round+duration-1+Number(u.banner);
   if(expiry?.peacock){
    const layers=v.temporary.filter(e=>e.peacock).length;
    if(layers>=3){logEffect(`${label(v)} 的【孔雀羽扇】智力免伤减少已满 3 层。`);return}
    logEffect(`${label(v)} 获得【孔雀羽扇】智力免伤减少（${layers+1}/3 层）。`);
   }
   if(u.banner)erode(u,v,until);
   // 回合开始施加的减疗可与下一回合的新层叠加，在目标首次行动前移除旧层。
   if(kind==='承疗减少')gain(v,'healingTaken',-amount,until+1,{endStep:clock()+4*duration+Number(!step||actedThisStep.has(v))});
   else if(kind==='增伤减少')gain(v,'out',-amount,until,expiry);
   else if(kind==='免伤减少')gain(v,'guard',-amount,until);
   else if(kind==='妖术'){
    if(flow)fact('status',u,v,{effect:kind});
    logEffect(`${label(u)} 为${label(v)}施加【妖术】效果，持续至第 ${until} 回合结束。`);
    if(state.sorcery){
     state.sorcery.until=Math.max(state.sorcery.until,until);
     logEffect(`${label(v)} 的【妖术】已存在，不重复转移属性。`);
    }else{
     const high=v.stats.indexOf(Math.max(...v.stats)),low=v.stats.lastIndexOf(Math.min(...v.stats));
     state.sorcery={high,low,until};
     changeStat(v,high,-60);changeStat(v,low,60);
    }
    syncImmunity(v);
   }else if(dotTypes.includes(kind)){
    const beforeAction=step===0||step===4||kind==='溃逃';
    const first=round+Number(step===4||(step!==0&&kind==='溃逃'));
    const end=until+first-round;
    if(flow)fact('status',u,v,{effect:kind});
    logEffect(`${label(u)} 为${label(v)}施加【${kind}】效果，持续至第 ${end} 回合结束。`);
    const old=state.dots.get(kind);
    if(old){
     logEffect(`${label(v)} 来自${label(old.u)}的【${kind}】效果失效（被替换）。`);
     state.dots.delete(kind);
    }
    state.dots.set(kind,{u,source,until:end,first,beforeAction});
   }else if(rateKeys[kind.replace(/减少$/,'')])gain(v,rateKeys[kind.replace(/减少$/,'')],-amount,until,expiry);
   else{uncertain.add(kind);return}
   onNegative(u,v);
  }
  function tickDamage(v,beforeAction=false){
   const state=statuses.get(v);
   for(const [kind,{u,source,until,first,beforeAction:early}] of state.dots){
    if(early!==beforeAction||round<first)continue;
    if(v.hp&&u.hp&&!has(v,'无懈')){
     const mental=kind==='灼烧'||kind==='中毒';
     const rate=.65*(u.tactics.includes(13305)?2.2:1);
     hit(u,v,rate,mental,source,false,kind);
    }
    if(until<=round&&!beforeAction){state.dots.delete(kind);if(v.hp)log(`${label(v)} 的【${kind}】效果结束。`)}
   }
  }
  function finishAssault(v){
   const state=statuses.get(v);
   log(`${label(v)} 的【陷阵】效果结束。`);
   for(const [i,delta] of state.assault.bonuses)changeStat(v,i,-delta);
   state.assault=null;
  }
  function expireStatuses(v){
   const state=statuses.get(v);
   state.duelTarget=null;
   if(state.assault?.until===round)finishAssault(v);
   for(const [kind,dot] of state.dots)if(dot.beforeAction&&dot.until<=round){
    state.dots.delete(kind);log(`${label(v)} 的【${kind}】效果结束。`);
   }
   if(state.sorcery?.until===round){
     log(`${label(v)} 的【妖术】效果结束。`);clearSorcery(v);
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
  function singleBlade(u){
   const state=statuses.get(u),negative=[...state.dots.keys()];
   if(u.silence>=round)negative.push('失策');
   if(u.disarm>=round)negative.push('怯战');
   if(state.sorcery)negative.push('妖术');
   if(state.erosion.length)negative.push('妖蚀');
   for(const {key,index,amount,owner} of u.temporary)if(amount<0&&(!owner||owner.hp))negative.push((statNames[index]||effectNames[key])+'减少');
   for(const key of state.marks.keys())if(controls.has(key)||abnormal.has(key))negative.push(key);
   if(negative.length){
    log(`${label(u)} 携带战法【单刀赴会】，本回合未触发。`);
    logEffect(`${label(u)} 当前负面状态为${[...new Set(negative)].join('、')}。`);return;
   }
   tactic(u,'单刀赴会');
   logEffect(`${label(u)} 当前无负面状态。`);
   gain(u,'out',.27,round);gain(u,'activeChance',.15,round);
   for(const s of u.skills)if(s?.type==='主动'){
    logEffect(`${label(u)} 的【${s.name}】发动概率 ${skillChance(u,s,0)}% → ${skillChance(u,s)}%（上限 100%）。`,s);
   }
  }
  function huntWolf(u){
   if(!u.tactics.includes(12206)||rand()>=.2)return;
   const [target]=sample(priority(opponents(u)),1);if(!target)return;
   tactic(u,'猎挽天狼');
   const v=negativeTarget(target,'统率降低');
   if(v.temporary.some(e=>e.huntWolf)){
    logEffect(`${label(v)} 的统率降低挂载失败（已满层）。`);return;
   }
   // 同类百分比不重复相乘，基数先按入场统率近似。到下回合对应普攻前失效。
   const e={index:2,amount:-fmt(v.openingStats[2]*.33),huntWolf:true,until:round+1,endStep:clock()+4,suspended:immuneDebuff(v)};
   v.temporary.push(e);
   if(!e.suspended)adjustLayer(v,e,1);
   onNegative(u,v);
  }
  function divineArrow(u){
   if(!u.hp||!u.tactics.includes(13206))return;
   const foes=opponents(u);
   if(!foes.length||rand()>=.2)return;
   tactic(u,'神射破谋');
   for(const original of sample(foes,2)){
    // 避祸先转移，再按实际承受者的智力计算。已行动者在下一小节才满一回合。
    const v=negativeTarget(original,'智力降低');
    const endStep=clock()+4+Number(actedThisStep.has(v));
    const existing=v.temporary.find(e=>e.arrowSource===u);
    if(existing){
     existing.endStep=endStep;existing.until=round+1;
     logEffect(`${label(v)} 的【神射破谋】智力降低效果刷新，持续1回合。`);
     continue;
    }
    const e={index:1,amount:-fmt(v.stats[1]*.2),arrowSource:u,endStep,until:round+1,suspended:immuneDebuff(v)};
    v.temporary.push(e);
    if(!e.suspended)adjustLayer(v,e,1);
    else logEffect(`${label(v)} 免疫【智力降低】。`);
    onNegative(u,v);
   }
  }
  function tacticSource(u,id){
   const t=byTactic.get(id),state=statuses.get(u);
   const actions=state.tacticActions??=new Map();
   if(!actions.has(id)){
    const action={kind:'tactic',name:t.name,title:t.name,desc:t.effect,count:0,damage:0,heals:0};
    actions.set(id,action);u.actions.push(action);
   }
   const action=actions.get(id);action.count++;tactic(u,t.name);
   return action;
  }
  function tigerArmor(u){
   const t=byTactic.get(13007),state=statuses.get(u);
   if(!state.tigerArmor){
    state.tigerArmor={kind:'tactic',name:t.name,title:t.name,desc:t.effect,count:0,damage:0,heals:0};
    u.actions.push(state.tigerArmor);
   }
   const action=state.tigerArmor;
   action.count++;tactic(u,t.name);
   // 战报比较的是兵力比而非绝对兵力。全队满兵时也能触发自身治疗。
   const lowest=alive(u.side).every(v=>u.hp*v.max<=v.hp*u.max);
   logEffect(`${label(u)} 队伍中兵力比最低的武将是自身判断${lowest?'成功':'失败'}。`);
   if(!lowest){grant(u,'aid',.30,1);return}
   const rate=.60*(2-u.hp/u.max);
   logEffect(`${label(u)} 为${label(u)}施加【治疗】（恢复率 ${percent(rate)}，受武力影响，损兵加成试算）。`);
   const restored=heal(u,u,rate,action,0,true);
   logEffect(`${label(u)} 恢复兵力${restored}（${u.hp}）${has(u,'难愈')?'，受【难愈】限制':''}。`);
  }
  function mountainCost(u){
   tactic(u,'陆拔山岳');
   const cost=Math.ceil(u.hp*6/100);u.hp-=cost;u.received+=cost;
   if(flow&&cost)fact('loss',u,u,{amount:cost,remaining:u.hp,skill:'陆拔山岳'});
   logEffect(`${label(u)} 损失兵力${cost}（${u.hp}）。`);
   for(const v of opponents(u))if(statuses.get(v).dots.size)applyNegative(u,v,'免伤减少',1,null,.26);
  }
  function startTactics(u){
   if(!u.hp)return;
   const team=alive(u.side),foes=alive(1-u.side),total=group=>group.reduce((n,x)=>n+x.hp,0);
   for(const id of u.tactics){
    if(id===12102&&round===2){
     const source=tacticSource(u,id);
     for(const target of foes)mark(target,'溺水',3,u,source);
    }
    if(id===13102&&round>=2)singleBlade(u);
    if(id===13105&&round===3){
     tactic(u,'观星知命');mark(u,'续命',2);statuses.get(u).marks.get('续命').level=10;
    }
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
    if(id===12210&&!(round===1&&u.skills.some(s=>s?.id===11301)))mountainCost(u);
    if(id===13202&&round===1){
     tactic(u,'孙刘之好');
     for(const v of sample(team,rand()<.5?1:2))resistFor(v,1,1);
    }
   }
  }
  // 形兵之极按受益者自己的入场属性计算。实战中高顺溃灭后，友军下次行动前失效。
  function startAssault(u,list,s){
   if(!u.front){log(`${label(u)} 位于后排，【${s.name}】未生效。`,s);return}
   const linked=u.tactics.includes(12311);
   if(linked){tactic(u,'形兵之极');u.actions[0].count++}
   else activate(u,0);
   const [ally]=sample(list.filter(v=>v!==u&&v.side===u.side&&v.hp&&v.front),1);
   const targets=ally?[u,ally]:[u];
   const levelData=byHero.get(u.id)?.byQuality?.[0]?.skillLevels?.[(s.level||10)-1];
   const chance=param(s.params?.length?s:{params:levelData?.parameters},0,.4);
   for(const v of targets){
    const state=statuses.get(v);
    const bonuses=linked?[0,2].map(i=>{
     const base=i===0&&v.permanentForce?v.openingStats[0]+v.permanentForce:v.stats[i];
     return [i,fmt(base*.06),fmt(base)];
    }):[];
    state.assault={until:4,owner:u,bonuses,chance,rate:param(s,1,.6),pierce:param(s,2,.6),penalty:param(s,3,.08)};
    logEffect(`${label(u)} 为${label(v)}施加【陷阵】效果。`);
   }
   if(linked)for(const v of list)if(targets.includes(v))for(const [i,delta,base] of statuses.get(v).assault.bonuses){
    const before=v.stats[i];
    v.stats[i]=fmt(before+delta);
    logEffect(`${label(v)} 的${statNames[i]}增加 ${delta} 点（${before} → ${v.stats[i]}），按自身${statNames[i]} ${base} × 6% 试算。`);
   }
   logEffect(`【${s.name}】的陷阵持续至第 4 回合结束，每次移动、普攻或主动阶段行动前独立判定，触发概率 ${percent(chance)}（试算）。`,s);
  }
  function assaultStrike(u){
   const state=statuses.get(u).assault;
   if(!state||!u.hp||rand()>=state.chance)return;
   const [v]=attackTargets(u,opponents(u),1);if(!v)return;
   if(!state.action){
    state.action={name:'陷阵',title:'陷阵',count:0,damage:0,heals:0,desc:`攒鳞甲赋予。行动前有 ${percent(state.chance)} 概率发动一次武力攻击（伤害率 ${percent(state.rate)}）。对前排无视 ${percent(state.pierce)} 统率，命中后排使其增伤减少 ${percent(state.penalty)}。`};
    u.actions.push(state.action);
   }
   const src=state.action;src.count++;
   log(`${label(u)} 触发【陷阵】效果（来自攒鳞甲）。`);
   logEffect(`${label(u)} 对${label(v)}发动武力攻击（伤害率${percent(state.rate)}）。`);
   hit(u,v,state.rate,false,src);
  }
  function startTreasures(u,list){
   if(!u.hp||round!==1)return;
   u.skills.forEach((s,i)=>{
    if(i===0&&u.id===10311&&s?.name==='攒鳞甲'){startAssault(u,list,s);return}
    if(s?.id===11301){
     // 战前的常驻加成已计发动，首回合只触发第二段，不再加一次四维。
     log(`${label(u)} 触发【${s.name}】。`,s);
     const selected=sample(opponents(u),rand()<.5?2:3);
     for(const v of list)if(selected.includes(v)){
      applyNegative(u,v,'妖术',2,u.actions[i]);
      applyNegative(u,v,'中毒',2,u.actions[i]);
     }
     // 同一携带者先结算太平要术及奇策集，再逐一检查持续伤害。
     if(u.hp&&u.tactics.includes(12210))mountainCost(u);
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
   for(const v of list)if(v.hp)treasureEvent('end',v);
   if(round===2)for(const {u,src,rate,treasure} of seals)if(u.hp){
    log(`${label(u)}【${treasure.name}】回合结束治疗生效。`,treasure);
    for(const v of alive(u.side))heal(u,v,rate,src,2);
   }
   for(const v of list)tickDamage(v);
   for(const v of list){
    expireStatuses(v);
    if(v.avoidUntil===round){v.avoidUntil=0;log(`${label(v)} 的【避祸】和禁止援护效果结束。`)}
    for(const e of v.temporary)if(e.until===round){
     if(!e.suspended)adjustLayer(v,e,-1);
     if(v.hp&&e.key){
      if(flow)fact('expire',v,v,{effect:(effectNames[e.key]||e.key)+(e.amount>0?'增加':'减少')});
      log(`${label(v)} 的${effectNames[e.key]}临时效果结束（${percent(effectValue(v,e.key))}）。`);
     }
    }
    v.temporary=v.temporary.filter(x=>x.until>round);
    const st=statuses.get(v);
    for(const [name,e] of st.marks)if(e.until<=round){st.marks.delete(name);if(flow)fact('expire',v,v,{effect:name});log(`${label(v)} 的【${name}】效果结束。`)}
    for(const [key,field] of [['resists','resist'],['shields','shield']]){
     for(const e of st[key])if(e.until<=round){
      v[field]=Math.max(0,v[field]-e.amount);
      if(key==='resists'&&e.innate)resistEnded(v,e.amount);
     }
     st[key]=st[key].filter(e=>e.until>round&&e.amount);
    }
    syncImmunity(v);
   }
   for(const task of delayed)if(task.until===round)task.fn();
  }
  const speed=u=>u.stats[3]-(has(u,'溺水')?30:0)+(u.bookSpeedUntil>=round?u.bookSpeed:0);
  const order=(locked=null)=>{
   moment=round?`第 ${round} 回合 · 排序`:'战前 · 入场';
   if(details)events.at(-1).startFrame=capture();
   // 首回合保留战前判定依据，但悬浮属性必须包含战前已生效的加成。
   if(locked){
    events.at(-1).initiative=events[0].initiative;
    return locked;
   }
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
      // 本地试算：不同速时将原反超概率缩至五分之一，差值恰好 40 仍可反超。
      const upset=.1*(41-gap)/41;
      const chance=gap===0?.5:delta>0?1-upset:upset;
      const roll=rand();side=roll<chance?0:1;
      reason=duel+`，我方先手概率 ${fmt(chance*100)}%（试算），抽值 ${fmt(roll*100)}%`;
     }
    }
    const u=queues[side].shift();arr.push(u);
    initiative.push({name:u.name,side,j:u.j,arm:u.arm,speed:fmt(speed(u)),reason,actor:label(u)});
   }
   events.at(-1).initiative=initiative;
   return arr;
  };
  const sample=(list,n)=>{const copy=[...list],out=[];while(n-->0&&copy.length)out.push(...copy.splice(Math.floor(rand()*copy.length),1));return out};
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const meleeRange=1;
  const nearest=u=>alive(1-u.side).sort((a,b)=>Number(b.front)-Number(a.front)||distance(u,a)-distance(u,b))[0];
  const opponents=u=>alive(1-u.side);
  // 101021：锁定仅属于施加者，回合结束或目标被击溃后恢复通常选敌。
  function attackTargets(u,targets,count){
   const duel=statuses.get(u).duelTarget;
   if(duel?.hp&&count>0)return targets.includes(duel)?[duel]:[];
   const locked=round===1&&statuses.get(u).gateTarget||taunter(u);
   if(!locked?.hp||!targets.includes(locked)||count<1)return sample(targets,count);
   return [locked,...sample(targets.filter(v=>v!==locked),count-1)];
  }
  function gateShot(u){
   const rear=opponents(u).filter(v=>!v.front);
   const v=rear.length?sample(rear,1)[0]:nearest(u);
   if(!v)return;
   tactic(u,'辕门射戟');
   if(rear.length){
    statuses.get(u).gateTarget=v;u.target=v;
    logEffect(`${label(u)} 为${label(v)}施加【优先锁定】效果，持续至第 1 回合结束。`);
   }else logEffect('敌方无存活后排，按默认普攻目标试算。');
   if(has(u,'怯战')){logEffect(`${label(u)} 处于怯战，无法普攻及追击。`);return}
   gate={owner:u,source:activate(u,3),depth:1};
   try{
    announceBasic(u,v);
    hit(u,v,1+(u.basicBoost||0),false,gate.source,true);
    if(!u.hp||!opponents(u).length)return;
    const index=u.skills.findIndex(s=>s?.type==='追击');
    if(index<0){gateEffect(`${label(u)} 未携带追击宝物，无法追加追击。`);return}
    gate.source=u.actions[index];
    cast(u,u.skills[index],index,true);
   }finally{gate=null}
  }
  function beforeFirstAction(u){
   if(round===1&&u.id===10319&&u.tactics.includes(12319))gateShot(u);
   if(!u.hp||!opponents(u).length||round%2===0||!u.tactics.includes(14023))return;
   const [v]=attackTargets(u,opponents(u),1);
   const name='乱军引胜',state=statuses.get(u);
   if(!state.chaos){
    state.chaos={kind:'tactic',name,title:name,count:0,damage:0,heals:0};
    u.actions.push(state.chaos);
   }
   tactic(u,name);state.chaos.count++;
   logEffect(`${label(u)} 对${label(v)}发动武力攻击（伤害率33%）。`);
   hit(u,v,.33,false,state.chaos);
  }
  const controlled=v=>has(v,'失策')||has(v,'怯战')||[...statuses.get(v).marks.keys()].some(k=>controls.has(k)&&has(v,k));
  function taunter(v){
   const owner=!v.poShi&&has(v,'挑衅')&&statuses.get(v).marks.get('挑衅').u;
   return owner?.hp&&owner.side!==v.side?owner:null;
  }
  function actionTarget(u,v,source){
   const state=statuses.get(u);
   if(state.duelTarget?.hp||round===1&&state.gateTarget?.hp||u.skills[u.actions.indexOf(source)]?.id===11005)return v;
   if(has(u,'混乱')||has(u,'内讧')){
    const pool=has(u,'内讧')?friends(u):all.filter(x=>x!==u&&x.hp);
    if(pool.length)return sample(pool,1)[0];
   }
   return v;
  }
  function movementShield(u,skill,gained){
   const st=statuses.get(u);
   st.marchShield=(st.marchShield||0)+gained;
   u.shield+=gained;
   if(flow)fact('shield',u,u,{stat:'获得',amount:gained,skill});
   log(`${label(u)} 触发【${skill}】，获得${gained}兵力的盾甲。`);
  }
  // 实战举盾：36 → 30+6，55 → 46+9，210 → 178+32。只对移动盾试算此上限。
  function absorbed(v,damage,bypass){
   if(bypass||!v.shield)return 0;
   const other=v.shield-(statuses.get(v).marchShield||0);
   if(other>=damage)return damage;
   return Math.min(v.shield,other+Math.floor((damage-other)*rules.marchGuard/100));
  }
  function applyLoss(u,v,damage,source,dot=false,write=log,critical=false){
   // 试算：在致命一击扣兵前按现有伤兵和同伴当前兵力结算，每方每场一次。
   const bond=phoenix[v.side];
   if(bond&&bond.present.includes(v)&&damage-absorbed(v,damage,dot||u.poShi)>=v.hp){
    const partner=bond.present.find(x=>x!==v&&x.hp>0);
    if(partner){
     phoenix[v.side]=null;
     const restored=Math.round((v.max-v.hp)*.15),armor=Math.round(partner.hp*.75);
     v.hp+=restored;v.recovered+=restored;v.heals+=restored;v.shield+=armor;
     if(flow&&restored)fact('heal',v,v,{amount:restored,remaining:v.hp,skill:bond.name});
     v.actions.push({name:bond.name,title:bond.name,desc:bond.desc,count:1,damage:0,heals:restored});
     write(`${label(v)} 触发将缘【${bond.name}】，恢复 ${restored} 兵力，获得 ${armor} 盾甲（${label(partner)} 当前兵力 ${partner.hp} 的75%）。`);
    }
   }
   const shield=absorbed(v,damage,dot||u.poShi),st=statuses.get(v);
   const marchBlocked=Math.max(0,shield-(v.shield-(st.marchShield||0)));
   if(shield){
    if(flow)fact('shield',u,v,{stat:'抵挡',amount:shield});
    v.shield-=shield;consumeLayers(st.shields,shield);
    if(marchBlocked)st.marchShield-=marchBlocked;
   }
   const loss=Math.min(v.hp,Math.max(0,damage-shield));v.hp-=loss;u.damage+=loss;v.received+=loss;
   if(flow&&loss){
    if(shield&&source===u.actions[3])logEffect(`${label(v)} 的盾甲抵挡了${shield}兵力损失（剩余盾甲 ${v.shield}）。`);
    else if(shield)flow.at(-1).sourceIndex=flow.length;
    fact('loss',u,v,{amount:loss,remaining:v.hp,critical,skill:source.name,cause:typeof dot==='string'?dot:''});
   }
   source.damage+=loss;v.blocked+=shield;
   // 裹甲衔枚只登记首次其他部队溃灭。下一回合末跳过准备和概率，不占常规发动。
   if(loss&&!v.hp)for(const owner of all){
    const state=statuses.get(owner),skill=owner.skills[0];
    if(!owner.hp||state.extraInnate||!owner.tactics.includes(12205)||skill?.type!=='主动')continue;
    state.extraInnate=true;
    afterRounds(2,()=>{
     if(!owner.hp||!opponents(owner).length)return;
     tactic(owner,'裹甲衔枚');cleanse(owner,Infinity);
     const action=activate(owner,0);
     if(!castInnate(owner,skill,0,action))resolveCast(owner,skill,0,action,false);
     if(owner.hp)treasureEvent('afterActiveCast',owner,{s:skill,index:0});
    });
   }
   return {loss,shield,marchBlocked};
  }
  function cavalryCharge(u,v,before,after){
   contacts.get(u).add(v);
   const charge=activate(u,5);
   log(`${label(u)} 对${label(v)}发起【冲锋】（距离 ${fmt(before)} → ${fmt(after)} 格）。`);
   if(v.arm===1){
    logEffect(`${label(v)} 对${label(u)}【反制】成功，冲锋伤害无效。`);
    remove(v,u,v.hp*.065,activate(v,6));
   }else remove(u,v,u.hp*.03,charge);
   if(u.hp)statuses.get(u).pendingCharge={target:v,countered:v.arm===1};
  }
  function finishCharge(u){
   const st=statuses.get(u),pending=st.pendingCharge;
   if(!pending)return;
   st.pendingCharge=null;if(u.hp)treasureEvent('charge',u,pending);
  }
  function remove(u,v,n,source,dot='',withoutPreparation=null,write=log,critical=false,physical=false){
   if(!v?.hp||!u.hp||(u.banner&&!dot))return {loss:0,shield:0,marchBlocked:0};
   const defenseLevel=v.opening?.totems?.[u.camp]||0;
   const vulnerable=controlled(v)?v.controlVulnerability:0;
   const counter=source===u.actions[6],charge=source===u.actions[5];
   // 反制按实战样本向上取整试算：8232 × 6.5% = 535.08，战报扣兵 536。
   const adjusted=(value,commit=false)=>{
    // 反制直接按兵力计，图腾不重复放大/抵扣；其余攻击的图腾增伤在 hit 内合并。
    const raw=value*u.morale.scale*(counter||charge?1:(1-defenseLevel*.008)*(1+vulnerable));
    if(physical&&u.tactics.includes(13104)&&u.side!==v.side)return Math.round(commit?convertDamage(u,v,raw):raw*.85);
    return counter?Math.ceil(raw-1e-9):Math.round(raw);
   };
   const damage=adjusted(n,true);
   const baseDamage=withoutPreparation===null?0:adjusted(withoutPreparation);
   const baseShield=withoutPreparation===null?0:absorbed(v,baseDamage,dot||u.poShi);
   const resultHit=applyLoss(u,v,damage,source,dot,write,critical),{loss,shield}=resultHit;
   const separateShield=flow&&loss&&source===u.actions[3];
   const result=(shield&&!separateShield?`（盾甲吸收 ${shield}，剩余盾甲 ${v.shield}）`:'')+(v.hp?'':'，击溃');
   if(charge||counter)logEffect(`${label(v)} 损失兵力${loss}（剩余 ${v.hp}）${result}。`);
   else write(`${label(u)} · ${source.title}${dot?'【'+dot+'】持续伤害':''} → ${label(v)} −${loss}${result}（剩余 ${v.hp}）`);
   if(withoutPreparation!==null){
    // 在本次结算的盾甲和兵力上限下比较，增量已包含在宝物伤害中。
    const baseLoss=Math.min(loss,baseDamage-baseShield);
    const stats=u.preparedDamage;
    stats.hits++;stats.damage+=loss;stats.bonus+=loss-baseLoss;
    logEffect(`【节如发机】对${label(v)}的伤害 ${baseLoss} → ${loss}，额外造成 ${loss-baseLoss}。`);
   }
   if(loss)firstDamageCounter(v,u);
   return resultHit;
  }
  function firstDamageCounter(v,attacker){
   if(!v.hp||v.side===attacker.side||!v.tactics.includes(14031))return;
   const st=statuses.get(v);
   if(st.counterRound===round)return;
   st.counterRound=round; // 首次受伤即消耗判定；先标记，防止双方反击循环。
   if(!attacker.hp||has(v,'虚弱'))return;
   const t=byTactic.get(14031);
   if(rand()>=.5){
    if(details)log(`${label(v)} 的【${t.name}】首次受伤追加判定失败（概率 50%）。`);
    return;
   }
   if(!st.counter){
    st.counter={kind:'tactic',name:t.name,title:t.name,desc:t.effect,count:0,damage:0,heals:0};
    v.actions.push(st.counter);
   }
   tactic(v,t.name);st.counter.count++;
   logEffect(`${label(v)} 的受伤后对伤害来源追加触发成功。`);
   logEffect(`${label(v)} 对${label(attacker)}发动武力攻击（伤害率40%）。`);
   hit(v,attacker,.4,false,st.counter);
  }
  function bellCounter(keeper,attacker,source){
   if(!keeper.hp||!attacker.hp)return;
   const bell=keeper.skills[0],stats=keeper.bellStats,success=rand()<.5;
   stats.checks++;
   log(`${label(keeper)} 触发【${bell.name}】效果。`,bell);
   logEffect(`${label(keeper)} 的概率发动智力攻击触发${success?'成功':'失败'}（50%，来自${label(attacker)}的【${source.name}】）。`);
   if(!success)return;
   const rate=param(bell,1,pct(bell.desc,'伤害率'));
   stats.counters++;keeper.actions[0].count++;
   logEffect(`${label(keeper)} 对${label(attacker)}发动智力攻击（伤害率${percent(rate)}）。`);
   hit(keeper,attacker,rate,true,keeper.actions[0]);
  }
  function robeStrike(u,v,source){
   const s=u.skills[0],state=u.robe;
   const chance=param(s,0,.5),rate=param(s,1,.44),step=param(s,2,.2),cap=param(s,3,2);
   state.checks++;
   if(rand()>=chance){
    log(`${label(u)} 的【${s.name}】未触发（来自【${source.name}】，概率 ${percent(chance)}）。`,s);return;
   }
   const action=activate(u,0);
   logEffect(`【${source.name}】命中${label(v)}，以 ${percent(chance)} 概率追加武力攻击（伤害率${percent(rate)}，本次增伤${percent(state.bonus)}）。`);
   // 本次使用已有层数。增伤只作用于百花袍，从下一次追加攻击开始计算。
   hit(u,v,rate,false,action);
   if(state.bonus>=cap){logEffect(`${label(u)} 的【自带宝物伤害提高】挂载失败（已满层）。`);return}
   state.bonus=Math.min(cap,fmt(action.count*step));
   log(`${label(u)} 的【${s.name}】累计增伤${percent(state.bonus)}${state.bonus>=cap?'（已达上限）':''}。`,s);
  }
  // 实战战报中的决水千仞看当前兵力比，不看绝对兵力。每击独立判断，并列最高也满足。
  function targetTacticBoost(u,v,write){
   const effects=statuses.get(u).targetBoosts;
   if(!effects||u.side===v.side)return 0;
   let total=0;
   for(const {id,name,rate} of effects){
    const applies=id===14004?sides[v.side].every(x=>!x.hp||v.hp*x.max>=x.hp*v.max):
     id===14007?v.stats[0]<u.stats[0]:id===14008?v.stats[2]<u.stats[2]:speed(v)<speed(u);
    if(!applies)continue;
    total+=rate;
    if(details)write(`${label(u)} 的【${name}】对${label(v)}生效，本次伤害提高${percent(rate)}。`);
   }
   return total;
  }
  function hit(u,v,rate,mental,source,basic=false,dot='',pierce=0,bonusCrit=0,attackStat=null){
   const parent=basic&&basicParent?.source===source?basicParent:null;
   let attackFact;
   if(!v?.hp||!u.hp||(u.banner&&!dot)||has(u,'虚弱')){
    if(parent)basicParent=null;
    return;
   }
   if(!dot){
    if(basic){huntWolf(u);treasureEvent('beforeBasic',u,{target:v})}
    // 百花袍追随父击的实际受击者，不因混乱或援护再随机一次。
    const followsParent=!!u.robe&&source===u.actions[0];
    if(!followsParent)v=actionTarget(u,v,source);
    const protector=!followsParent&&roundOrder.find(a=>a.hp&&a.side===v.side&&a!==v&&a.aid>0&&a.avoidUntil<round&&!has(a,'避祸')&&rand()<a.aid);
    if(protector){logEffect(`${label(protector)} 为${label(v)}援护。`);v=protector}
    if(flow){
     const data={attackType:basic?'普通':mental?'智力':'武力',skill:source.name};
     // The announcement precedes targeting. Keep its original line and attach the resolved hit.
     attackFact=fact('attack',u,v,data,parent?.entry?.kind==='note'?parent.entry:null);
    }
   }
   // 先处理改选目标和援护，再按实际受击者的阵位决定陷阵效果。
   const assault=statuses.get(u).assault;
   const assaultHit=!!assault&&assault.action===source&&!dot;
   if(assaultHit){
    if(v.front){
     pierce=assault.pierce;
     logEffect(`${label(v)} 处于前排，本次攻击无视其 ${percent(pierce)} 的统率。`);
    }else logEffect(`${label(v)} 前排判断失败，处于后排。`);
   }
   const sharp=source===u.actions[0]&&!dot&&u.sharpLayers||0;
   const sure=has(u,'必中')||sharp>0&&rand()<sharp*.15;
   if(sharp&&!--u.sharpLayers)mark(u,'虚弱',1,u,source);
   const basicDone=damage=>{
    if(!basic)return;
    divineArrow(u);
    freeBasic(u);if(u.hp)treasureEvent('afterBasic',u,{target:v,damage});
    if(u.hunterShot&&source===u.actions[3]){
     u.hunterShot=false;
     if(!u.hp||!v.hp)return;
     const action={name:'山岳猎手',title:'山岳猎手·首次普攻追加',count:1,damage:0,heals:0};
     u.actions.push(action);log(`${label(u)} 触发【山岳猎手】，追加一次武力攻击（伤害率100%）。`);
     hit(u,v,1,false,action);
    }
   };
   // 卧龙铛也在中毒、灼烧减伤前和溃逃扣兵后判定。其他直接技能判定不变。
   const bellHit=!basic&&u.side!==v.side,skillHit=bellHit&&!dot;
   const nested=assaultHit||skillHit&&(source===statuses.get(u).counter||source===statuses.get(u).chaos||u.skills[u.actions.indexOf(source)]?.id===11106||((u.bellStats||u.robe)&&source===u.actions[0]));
   let write=source===gate?.source?gateEffect:nested?logEffect:log;
   if(parent&&parent===basicParent){
    basicParent=null;
    write=text=>log(text,null,parent.depth+1);
   }
   // Some hits only have a result line. Share it with the loss, dodge or resist fact.
   if(attackFact&&!attackFact.detail){
    const emit=write;
    write=text=>{emit(text);attackFact.sourceIndex=flow.length-1};
   }
   // 抵御同样消耗在行动前结算的中毒、灼烧等持续伤害上。
   if(!basic&&!sure&&v.resist){
    const innate=statuses.get(v).resists.find(x=>x.amount)?.innate;
    v.resist--;consumeLayers(statuses.get(v).resists,1);v.resisted++;
    if(flow)fact('avoid',u,v,{effect:'抵御'});
    write(`${label(v)} 抵御了${source.title}`);logEffect(`${label(v)} 消耗 1 层抵御（剩余 ${v.resist} 层）。`);
    if(innate)resistEnded(v,1);
    return;
   }
   if(!dot&&!sure&&rand()<v.dodge+innateDodge(v,u)+(v.cloudLayers||0)*.25){
    if(flow)fact('avoid',u,v,{effect:'闪避'});
    v.evaded++;write(`${label(v)} 闪避了${source.title}`);
    if(v.cloudLayers){
     v.cloudLayers--;v.cloudSpent=(v.cloudSpent||0)+1;
     logEffect(`${label(v)} 消耗 1 层云龙，剩余 ${v.cloudLayers} 层。`);
     if(v.cloudSpent===7){v.cloudSpent=0;const action=activate(v,0);for(const t of opponents(v))hit(v,t,1.2,false,action)}
    }
    treasureEvent('dodge',v,{attacker:u});basicDone(0);return;
   }
   const attack=attackStat??u.stats[mental?1:0],def=mental?(v.stats[1]*.8+v.stats[2]*.2)*Math.max(0,1-u.insight):v.stats[2]*(1-pierce)*(1-u.armorPierce);
   const advantage=troopAdvantage(u,v);
   const critChance=u.crit+(mental?u.magicCrit:u.physCrit)+bonusCrit,critical=critChance>0&&!has(v,'坚韧')&&rand()<critChance;
   const extra=critical?rules.critBonus/100+u.critBonus:0;
   if(critical){u.crits++;write(`${label(u)} 触发${mental?'智力':'武力'}暴击，增伤增加${percent(extra)}。`)}
   const slowGuard=v.slowGuard&&speed(u)<speed(v)?v.slowGuard:0;
   const activeBoost=!dot&&u.activeBoost&&u.skills[u.actions.indexOf(source)]?.type==='主动'?u.activeBoost:0;
   // 改选、援护、抵御、闪避都已结算，条件增伤只计入当前命中的实际目标。
   const tacticBoost=targetTacticBoost(u,v,write)+(u.stats[1]>v.stats[1]?u.lowerIntBoost:0)+(mental?u.magicBoost:u.physBoost)+(source===u.actions[0]?u.innateBoost:0);
   const prepared=!dot&&!basic&&u.preparedDamage&&needsPreparation(u.skills[u.actions.indexOf(source)])?u.preparedDamage.rate:0;
   const hemp=has(u,'麻沸');
   const base=attackBase(hemp?u.max:u.hp,attack,def,advantage,mental,rules)*rate*(basic?basicRate:rules.skillRate/100);
   const sail=!mental&&!basic&&!dot&&u.skills[u.actions.indexOf(source)]?.sailRate||0;
   const multiplier=1+u.out+extra+activeBoost+tacticBoost+sail+(hemp?.1:0),defense=Math.max(.18,1-guardValue(v,mental)-(basic?v.basicGuard:0));
   let bellScale=1;
   if(bellHit&&mental)for(const keeper of bells[v.side])if(keeper.hp){
    const bell=keeper.skills[0],reduction=Math.min(1,param(bell,0,pct(bell.desc,'伤害'))*attributeBonus(keeper.stats[1]));
    bellScale*=1-reduction;keeper.bellStats.reductions++;
    logEffect(`${label(keeper)} 的【${bell.name}】使本次智力技能伤害降低${percent(reduction)}（含智力修正估算）。`,bell);
   }
   // 袍每层20%与图腾、挑衅加算：实测对蜀每层相对增幅约20/112，受挑衅改打他人约20/102。
   const forced=taunter(u),robe=u.robe&&source===u.actions[0]?u.robe.bonus:0;
   const outgoing=1+(u.opening?.totems?.[v.camp]||0)*.012+robe-(forced&&forced!==v ? .1 : 0);
   const scale=innateScale(u,v,mental,basic,dot,source)*freeHitFactor(u,v,mental,basic,dot)*outgoing;
   const damageAt=boost=>base*Math.max(0,multiplier+boost)*defense*(1-slowGuard)*bellScale*scale*(1+sharp*.5);
   const {loss:dealt,marchBlocked}=remove(u,v,damageAt(prepared),source,dot,prepared?damageAt(0):null,write,critical,!mental&&!dot);if(basic)u.normal+=dealt;
   // 先完整结算子击，再回到本击受伤事件、招降和反刃。反刃/溅射不再进入 hit。
   if(bellHit&&!mental&&dealt>0)for(const keeper of bells[v.side])bellCounter(keeper,u,source);
   if(u.robe&&u.hp&&v.hp&&u.side!==v.side&&dealt>0&&!mental&&!dot&&source!==u.actions[0])robeStrike(u,v,source);
   if(dealt)treasureEvent('damaged',v,{attacker:u,mental,basic,source,damage:dealt,crit:critical,dot});
   innateDealt(u,v,dealt,mental,basic,dot,source);freeDealt(u,v,dealt,mental);
   const recovery=has(u,'难愈')?0:mental?u.convert:u.recruit;
   if(dealt&&recovery>0&&u.hp&&u.hp<u.max){
    // 实战：典韦追加造成 32 兵损、178 举盾抵挡，招降 10.8% 补满 9 伤兵。只改招降，不虚增伤害统计。
    const recoveryBase=mental?dealt:dealt+marchBlocked;
    const restored=Math.min(u.max-u.hp,Math.ceil(recoveryBase*recovery*Math.max(0,1+u.healingTaken)-1e-9));
    if(restored){
     const key=mental?'convertAction':'recruitAction',name=mental?'兵力策反':'兵力招降';
     if(!u[key]){u[key]={name,count:0,heals:0,damage:0};u.actions.push(u[key])}
     u[key].count++;u[key].heals+=restored;u.heals+=restored;u.recovered+=restored;u.hp+=restored;
     if(flow)fact('heal',u,u,{amount:restored,remaining:u.hp,skill:name,cause:name});
     logEffect(`${label(u)} 的${name}恢复兵力 ${restored}（${u.hp}）。`);
    }
   }
   if(assaultHit&&v.hp&&!v.front&&!v.temporary.some(e=>e.assaultSource===source)){
    applyNegative(u,v,'增伤减少',9-round,source,assault.penalty,{owner:u,assaultSource:source});
   }
   if(dealt&&v.hp&&!mental&&!v.banner)for(const {rate,treasure} of v.bladeSources){
    if(!u.hp)break;
    // 反刃按实际武力兵损试算，不再次调用 hit，避免双方反刃循环。
    if(!v.reflection){v.reflection={name:'反刃',title:'反刃',count:0,damage:0,heals:0};v.actions.push(v.reflection)}
    v.reflection.count++;
    const {loss,shield}=applyLoss(v,u,Math.round(dealt*rate),v.reflection);
    log(`${label(v)} 触发【${treasure?.name||'枪戟兵'}】反刃。`,treasure);
    logEffect(`受到武力伤害 ${dealt} × ${percent(rate)}，${label(u)} 损失 ${loss} 兵力（剩余 ${u.hp}）${shield?'，盾甲吸收 '+shield:''}${u.hp?'':'，击溃'}。`);
   }
   if(critical&&dealt)for(const x of alive(u.side))if(x.id===10203&&x.skills[0]&&rand()<.45)heal(x,x,param(x.skills[0],2,.8),activate(x,0),2);
   if(dealt){
    if(sail)for(const other of opponents(u))if(other!==v)specialLoss(u,other,dealt*sail,source,'锦帆铃溅射');
    if(has(v,'连环')&&v.hp)for(const other of alive(v.side))if(other!==v&&has(other,'连环'))specialLoss(u,other,dealt*.35,source,'连环');
    if(has(v,'受伤'))specialLoss(u,v,Math.ceil(dealt/4),source,'受伤');
    const reflect=mental?v.counterMagic:(v.bladeReturn||0)-v.bladeSources.reduce((sum,x)=>sum+x.rate,0);
    if(reflect>1e-8&&u.hp&&v.hp){const action=v.actions[v.skills.findIndex(s=>s?.id===11005)];if(action)specialLoss(v,u,Math.floor(dealt*reflect+1e-9),action,mental?'反计':'反刃')}
    reactiveHeal(v,'续命',dealt);reactiveHeal(v,'养晦',dealt);reactiveHeal(u,'化伤',dealt);
   }
   // 举盾抵挡计入普攻溅射基数，普通护盾与过量伤害除外。
   basicDone(dealt+marchBlocked);return true;
  }
  function reactiveHeal(v,key,damage){
   const e=statuses.get(v).marks.get(key);if(!e||!v.hp)return;
   if(key==='续命'){
    e.total+=damage;if(e.total<v.max*.15)return;e.total=0;
   }else{
    if(e.round!==round){e.round=round;e.count=0}
    if(e.count>=2||rand()>=.4)return;e.count++;
   }
   heal(e.u,v,key==='续命'?.033*e.level:.8,e.source,highest(e.u));
  }
  function flatHeal(u,v,amount,source,detail=false,treatment=true){
   if(!v?.hp||!u.hp||has(v,'难愈'))return 0;
   const n=Math.max(0,Math.min(v.max-v.hp,Math.round(amount)));
   if(n){
    u.heals+=n;source.heals+=n;v.recovered+=n;v.hp+=n;
    if(flow)fact('heal',u,v,{amount:n,remaining:v.hp,skill:source.name});
    if(!detail)log(`${label(u)} · ${source.title} → ${label(v)} 恢复 ${n}`);
    // 直接折换兵力没有施加【治疗】，不触发针对施疗者的昭武盔。
    if(treatment)freeHealed(u,v,n);
   }
   return n;
  }
  function heal(u,v,rate,source,stat=1,detail=false){
   if(!v?.hp||!u.hp)return 0;
   const st=statuses.get(u),first=u.tactics.includes(14059)&&st.healedRound!==round&&v.hp<v.max&&!has(v,'难愈');
   const scale=u.morale.scale*Math.max(0,1+u.healingGiven+(first ? .1 : 0)+(source===u.actions[0]?u.innateHeal:0))*Math.max(0,1+v.healingTaken);
   if(first){st.healedRound=round;tactic(u,'虚怀若谷');logEffect(`${label(u)} 当次治疗施疗增加10%。`)}
   return flatHeal(u,v,rate*(110+Math.max(0,u.stats[stat])*1.7)*scale*strengthScale(u.hp)*(rules.healing/100),source,detail);
  }
  const weakest=i=>alive(i).sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];
  const needsPreparation=s=>s?.type==='主动'&&(!!s.sailRate||/准备\s*1\s*回合/.test(s.desc));
  const strikePattern=/(\d+)次(武力|智力|自适应)攻击[（(]伤害率([\d.]+)%/;
  const skillChance=(u,s,activeChance=u.activeChance)=>{
   if(s.type!=='主动')return s.chance;
   return Math.min(100,fmt(s.chance+100*(activeChance+(needsPreparation(s)?u.preparationBoost:0))));
  };
  function elixir(u,s,i){
   const boost=pct(s.desc,'准备宝物概率'),rate=pct(s.desc,'恢复率');
   activate(u,i,'使用宝物');gain(u,'preparationBoost',boost);
   u.elixirs.push({index:i,rate});
   const prepared=u.skills.filter(needsPreparation);
   for(const skill of prepared)logEffect(`${label(u)} 的【${skill.name}】发动概率 ${skill.chance}% → ${skillChance(u,skill)}%（上限 100%）。`,skill);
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
  function tigerLance(u,s){
   const match=s.desc.match(/获得([\d.]+)%武力暴击/);
   if(!match)return;
   // 一星满级实测：386.8 → 25%，422.3 → 26.6%，不是25%封顶。
   const base=Number(match[1]),force=u.stats[0];
   const estimate=base*Math.max(0,1+(force-100)/500+Math.max(0,force-386.8)*.0008);
   const bonus=Math.round(estimate*10)/10;
   gain(u,'physCrit',bonus/100,round+1,{endStep:clock()+4});
   logEffect(`武力 ${fmt(force)}，武力暴击率基础加成 ${base}%，修正后约 ${fmt(estimate)}%，按 ${bonus}% 试算（战报两点校准）。`);
   logEffect(`追击伤害率 ${percent(pct(s.desc,'伤害率'))}，按本次武力与目标统率结算。`);
  }
  function scarfAttack(u,v,step){
   if(!u.hp||!v?.hp)return;
   if(has(u,'怯战')){log(`${label(u)} 怯战，${step}未能普攻。`);return}
   announceBasic(u,v,step);
   hit(u,v,1+(u.basicBoost||0),false,activate(u,3),true);
   if(!u.hp||!v.hp)return;
   for(const [i,s] of u.skills.entries()){
    if(!u.hp||!v.hp)break;
    if(s?.type==='追击')cast(u,s,i);
   }
  }
  function dancingScarf(u){
   const s=u.skills[0],action=activate(u,0);
   const [ally]=alive(u.side).sort((a,b)=>a.stats[1]-b.stats[1]||a.j-b.j);
   const rate=param(s,0,3.8),guard=param(s,1,.33)*attributeBonus(u.stats[1]);
   const healed=heal(u,ally,rate,action,1,true);
   logEffect(`${label(ally)} 智力最低（${fmt(ally.stats[1])}），恢复率${percent(rate)}，实际恢复 ${healed} 兵力（现有 ${ally.hp}/${ally.max}）。`);
   gain(ally,'guard',guard,round+1,{owner:u===ally?null:u,endStep:clock()+4});
   logEffect('免伤已计携带者智力修正（试算）。');
   const men=opponents(u).filter(v=>byHero.get(v.id)?.sex==='男');
   if(!men.length){
    logEffect(`${label(u)} 未找到存活的敌方男性武将，令${label(ally)}额外普攻 2 次。`);
    for(let i=1;i<=2&&ally.hp&&opponents(u).length;i++){
     const target=ally.target?.hp?ally.target:nearest(ally);
      if(!has(ally,'怯战'))u.scarf.extra++;
     scarfAttack(ally,target,`额外普攻 ${i}/2`);
    }
    return;
   }
   const [man]=sample(men,1);u.scarf.duels++;
   logEffect(`${label(u)} 魅惑${label(man)}，与${label(ally)}决斗至本回合结束，双方各普攻 4 次。`);
   for(const [a,b] of [[ally,man],[man,ally]]){
    const old=statuses.get(a).duelTarget;
    if(old&&statuses.get(old).duelTarget===a)statuses.get(old).duelTarget=null;
    statuses.get(a).duelTarget=b;
   }
   for(let i=1;i<=4&&ally.hp&&man.hp;i++){
    scarfAttack(ally,man,`决斗 ${i}/4`);
    scarfAttack(man,ally,`决斗 ${i}/4`);
   }
  }
  // 十胜十败在携带者的主动行动前独立结算，不以任何一件主动宝物发动为前提。
  function tenVictories(u){
   const foes=opponents(u),fresh=foes.filter(v=>!statuses.get(v).dots.size);
   const [v]=sample(fresh.length?fresh:foes,1);
   if(!v)return;
   const st=statuses.get(u),t=byTactic.get(12002);
   if(!st.tenVictories){
    st.tenVictories={kind:'tactic',name:t.name,title:t.name,desc:t.effect,count:0,damage:0,heals:0};
    u.actions.push(st.tenVictories);
   }
   const action=st.tenVictories;
   tactic(u,t.name);action.count++;
   applyNegative(u,v,sample(dotTypes,1)[0],1,action);
  }
  // 普攻、连击和七尺具剑的追加普攻分别判定追击，七尺具剑本身每回合限一次。
  function pursue(u){
   for(const [i,s] of u.skills.entries())if(s?.type==='追击'&&!(u.id===10206&&!i&&u.extra===round))cast(u,s,i);
  }
  function cast(u,s,index,guaranteedPursuit=false){
   if(!u.hp||!opponents(u).length)return;
   const active=s.type==='主动',detail=s.desc;
   if(active&&has(u,'失策')){log(`${label(u)} 失策，${s.name}未能发动`);return}
   if(u.ready[index]){if(round<u.ready[index])return;delete u.ready[index]}
   else{
    const preparing=needsPreparation(s);
    const extra=active?innateActiveChance(u)+(u.nextActiveChance||0)+(index===0?u.innateChance||0:0):0;
    if(active)u.nextActiveChance=0;
    if(!guaranteedPursuit&&rand()*100>=skillChance(u,s,u.activeChance+extra)){
     if(active){
      if(flow)fact('roll',u,u,{skill:s.name,value:'失败'});
      log(`${label(u)} 的${index===0?'自带':''}宝物【${s.name}】因概率影响未发动。`,s);
     }
     return;
    }
    if(preparing){
     if(flow)fact('roll',u,u,{skill:s.name,value:'成功'});
     u.ready[index]=round+1;log(`${label(u)} 的宝物【${s.name}】概率判断成功。`,s);
     treasureEvent('prepare',u,{s,index});
     if(flow)fact('prepare',u,u,{skill:s.name});
     log(`${label(u)} · ${u.actions[index].title} 开始准备`);return;
    }
   }
   if(u.id===10206&&!index&&u.extra===round)return;
    const source=activate(u,index,guaranteedPursuit?'必定追击，触发':'触发');
    if(u.preparedDamage&&needsPreparation(s)&&strikePattern.test(detail)){
     u.preparedDamage.casts++;
     logEffect(`【节如发机】使【${s.name}】的直接伤害提高${percent(u.preparedDamage.rate)}。`,s);
    }
    if(!(index?castFree(u,s,index,source):castInnate(u,s,index,source)))resolveCast(u,s,index,source,guaranteedPursuit);
    if(!u.hp||!active)return;
    if(u.elixirs.length&&needsPreparation(s))healAfterPreparation(u,s);
    treasureEvent('afterActiveCast',u,{s,index});
  }
  function resolveCast(u,s,index,source,guaranteedPursuit){
    const detail=s.desc;
    if(s.id===11106)tigerLance(u,s);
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
   if(u.id===10206&&!index){
    u.extra=round;
    for(let i=0;i<3&&u.hp&&opponents(u).length;i++){
     hit(u,nearest(u),1,false,source,true);
     pursue(u);
    }
    return;
   }
   const strike=detail.match(strikePattern);
   const restore=detail.match(/恢复率([\d.]+)%/);
   if(s.id===11402&&strike){
    const rates=Array.from(detail.matchAll(/伤害率([\d.]+)%/g),m=>+m[1]/100);
    for(let j=0;j<+strike[1]&&u.hp&&opponents(u).length;j++){
     const [target]=attackTargets(u,opponents(u),1);
     hit(u,target,rates[0],false,source);
    }
    const weaker=opponents(u).filter(v=>v.stats[0]<u.stats[0]);
    const duel=statuses.get(u).duelTarget;
    for(const v of weaker)if(u.hp&&(!duel?.hp||duel===v)){
     logEffect(`${label(v)} 武力低于${label(u)}判断成功。`);hit(u,v,rates[1]??rates[0],false,source);
    }
    return;
   }
   if(strike){
    const n=+strike[1],mental=strike[2]==='智力'||(strike[2]==='自适应'&&u.stats[1]>u.stats[0]);
    const count=/敌方全体|全体敌方/.test(detail)?3:+(detail.match(/(\d+)支/)?.[1]||1);
     let targets=opponents(u);
     const locked=statuses.get(u).duelTarget?.hp||(round===1&&statuses.get(u).gateTarget?.hp);
     if(!locked&&/优先前排/.test(detail)&&targets.some(v=>v.front))targets=targets.filter(v=>v.front);
     if(s.id===11554){
      targets=targets.filter(controlled);
      if(!targets.length)log(`${label(u)} · ${s.name} 未找到处于控制状态的目标。`);
     }
    if(!locked&&/优先后排/.test(detail)&&targets.some(v=>!v.front))targets=targets.filter(v=>!v.front);
    // 战国策对所有受控目标各攻击一次，描述中的“1次”不是只选一人。
    const chosen=attackTargets(u,targets,s.id===11554?targets.length:count);
    for(let j=0;j<n;j++)for(const v of (detail.includes('独立判断')?attackTargets(u,opponents(u),count):chosen)){
     if((guaranteedPursuit||s.id===11106)&&v.hp&&u.hp)logEffect(`${label(u)} 对${label(v)}发动${mental?'智力':'武力'}攻击。`);
     hit(u,v,+strike[3]/100,mental,source);
     if(!v.hp||!u.hp)continue;
      if(u.id===10002&&!index&&rand()<.4){control(u,v,'silence');control(u,v,'disarm')}
      if(u.id===10214&&!index)control(u,v,'silence');
      if(u.id===10016&&!index&&rand()<.65)control(u,v,'disarm');
    }
   }
   if(!u.hp)return;
   if(restore){const group=detail.includes('自身伤兵')?[u]:/我方全体|全体友方/.test(detail)?alive(u.side):[weakest(u.side)];for(const v of group)heal(u,v,+restore[1]/100,source)}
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
   events[0].attributes.push({name:label(u),side:u.side,arm:u.arm,base:stages.base.map(fmt),fixed:stages.fixed.map(fmt),rates:stages.rates,bowBonus:stages.bowBonus,after:u.stats.map(fmt),campRate:u.campRate||0,sameCamp:u.sameCamp||1,alliance:u.opening?.alliance,speedBonus:u.speedBonus,campName:u.camp,tech:u.opening?.tech||{},research:u.opening?.research||0});
   if(stages.equipment){
    const {initial,weapon,mount,unlocked}=stages.equipment;
    events[0].attributes.at(-1).equipment={initial:initial.map(fmt),weapon:weapon.map(n=>n/100),mount:mount.map(n=>n/100),unlocked};
   }
  }
  // 锦帆铃仅转换原本无需准备的主动宝物。复制技能，避免污染接战中的下一场。
  for(const u of all){
   const sail=u.skills.find(s=>s?.id===11208);
   if(sail){
    const rate=Number(sail.desc.match(/武力增伤增加([\d.]+)%/)?.[1])/100;
    if(rate)u.skills=u.skills.map(s=>s?.type==='主动'&&!needsPreparation(s)?{...s,sailRate:rate}:s);
   }
  }
  // 预备提示、战法目标及宝物共用这一次先攻判定。
  if(flow)openingFacts();
  const openingOrder=order();
  // Passive bonds affect single and batch fights equally, even without a comparison timeline.
  {
   for(const u of openingOrder)for(const b of activeBonds[u.side]){
    if(!b.present.includes(u))continue;
    const recruit=b.rowOk&&b.desc?.match(/^缘分武将兵力招降增加(\d+(?:\.\d+)?)%。?$/);
    const source={bondId:b.id,skill:b.name};
    if(recruit){
     const amount=Number(recruit[1]);
     u.recruit+=amount/100;
     if(flow)fact('bonus',u,u,{...source,stat:'兵力招降',amount,total:amount,unit:'%'});
    }else{
     if(b.rowOk&&b.id===33018)statuses.get(u).oppositeGuard=.08;
     if(flow)fact('trigger',u,u,{...source,value:b.rowOk?'生效':'未生效',scope:'被动阶段'});
    }
   }
   if(flow)for(const u of openingOrder)if(u.arm===1||u.arm===2)fact('prepare',u,u,{skill:u.arm===1?'反制':'冲锋'});
  }
  moment='战前 · 被动与指挥';
  // Use the result-card order supplied by the lineup, independent of initiative.
  // openingBonuses 只为三人匹配的队伍开启兵系科技。破甲按剩余统率折算。
  for(const u of all)if(u.arm===1&&u.opening?.match===3&&u.opening.research===10){
   gain(u,'armorPierce',.05);gain(u,'insight',.05);
  }
  for(const u of all)if(u.statSteps?.bowBonus){
   for(let i=0;i<3;i++)changeStat(u,i,u.statSteps.bowBonus,'弦惊');
  }
  events[0].bowEnd=events[0].lines.length;
  if(flow)flow.push({round,kind:'order',target:'出手顺序',value:openingOrder.map(u=>u.name).join(' → ')});
  // 只处理战斗内条件，行军速度和地图战意恢复不改变回合顺序。
  const mountain=terrain==='山地'||terrain==='山谷';
  for(const u of openingOrder){
   u.longShot=u.troop===4001&&(terrain==='高原'||terrain==='山地');
   u.hunterShot=u.troop===4003&&mountain;
   const terrainEffect=text=>log(`${label(u)} 的【${armyRules.troops[u.troop]?.name||'兵种'}】在${terrain}生效。${text}`);
   if(u.longShot)terrainEffect('远射无视战斗距离。');
   if(u.hunterShot)terrainEffect('首次普攻附带一次武力攻击。');
   if(mountain&&u.troop===1001){terrainEffect('');gain(u,'bladeReturn',.07);u.bladeSources.push({rate:.07})}
   if(mountain&&u.troop===1002){terrainEffect('');gain(u,'magicBoost',.10)}
   if(mountain&&u.troop===3003){terrainEffect('');gain(u,'healingTaken',.10)}
   if(terrain==='河流'&&u.troop===1003){terrainEffect('');gain(u,'out',.025);gain(u,'guard',.025)}
   if(terrain==='河流'&&u.troop===3004){terrainEffect('');gain(u,'guard',.05)}
   if(terrain==='沼泽'&&u.troop===3005){terrainEffect('');gain(u,'guard',.12)}
  }
  events[0].tacticStart=events[0].lines.length;
  stage('武将战法');
  for(const u of openingOrder){
   for(const id of new Set(u.tactics)){
    const t=byTactic.get(id);if(!t?.name)continue;
    const trigger=()=>tactic(u,t.name);
    if(id===13202&&u.opening?.alliance===id){
     trigger();logEffect('阵营加成按三名吴将结算，四维提高10%（已计入战前属性）。');
    }else if(id===12001&&u.id===10001&&u.skills[0]){
     trigger();logEffect(`${label(u)} 的自带宝物属性加成提高20%。`);
    }else if(id===13003){
     const match=openingOrder.find(v=>v.side===u.side&&v.skills.some(s=>[11004,11214,11404,11405].includes(s?.id)));
     if(match){
      const item=match.skills.find(s=>[11004,11214,11404,11405].includes(s?.id));
      trigger();logEffect(`${label(match)} 携带【${item.name}】，满足战法条件。`,item);
      gain(u,'physGuard',pct(t.effect,'武力免伤'));gain(u,'insight',pct(t.effect,'看破'));
     }else log(`${label(u)} 携带战法【${t.name}】，己方未携带指定宝物，未生效。`);
    }else if(id===14056||id===14061){ // 不战而屈、侵掠如火
     const allies=friends(u);
     const [target]=id===14056?allies.sort((a,b)=>b.stats[1]-a.stats[1]||a.j-b.j):sample(allies.filter(v=>!v.front),1);
     if(target){trigger();aura(u,target,'out',pct(t.effect,'增伤'))}
     else carried(u,t.name);
    }else if(id===14539&&!u.front){
     trigger();gain(u,'healingGiven',pct(t.effect,'施疗'));
    }else if(id===14039){
     trigger();statuses.get(u).highGuard=pct(t.effect,'免伤');
    }else if(id===14055){ // 斗乱不乱：友方不含自身，武力相同时按队位选择。
     const [target]=openingOrder.filter(v=>v.side===u.side&&v!==u).sort((a,b)=>b.stats[0]-a.stats[0]||a.j-b.j);
     if(target){trigger();aura(u,target,'out',pct(t.effect,'增伤'))}
     else log(`${label(u)} 携带战法【${t.name}】，没有可选友军，未生效。`);
    }else if(id===14050){ // 三军夺气
     trigger();for(const v of friends(u))aura(u,v,'out',pct(t.effect,'增伤'));
    }else if(id===12102){
     trigger();gain(u,'physBoost',pct(t.effect,'当次伤害'));
    }else if(id===14011){
     trigger();u.permanentForce=fmt(u.stats[0]*pct(t.effect,'武力'));changeStat(u,0,u.permanentForce);
    }else if(id===13320){ // 芳魂永烈
     trigger();gain(u,'healingGiven',pct(t.effect,'施疗'));
     for(const v of openingOrder)gain(v,'healingTaken',pct(t.effect,'承疗'));
    }else if(id===12319||id===14023){
     carried(u,t.name);logEffect(t.effect);
     if(id===12319&&u.skills.filter(s=>s?.type==='追击').length>1)logEffect('多件追击宝物按槽位选择第一件必定追击（试算）。');
    }else if(id===12311||id===13102){
     carried(u,t.name);logEffect(t.effect);
    }else if(id===13206||id===12206||id===12213){
     if(flow)fact('trigger',u,u,{skill:t.name,scope:'武将战法',value:'生效'});
     log(`${label(u)} 携带战法【${t.name}】，效果已施加。`);
    }else if(id===12002){ // 十胜十败
     const rate=pct(t.effect,'伤害');trigger();
     for(const v of openingOrder)if(v.side!==u.side){
      v.controlVulnerability+=rate;
      logEffect(`${label(v)} 获得效果：处于控制状态时受到伤害提高${percent(rate)}。`);
     }
     logEffect('主动阶段行动前，对随机一支敌军施加持续伤害，优先选择尚无持续伤害的目标，持续 1 回合。');
    }else if(id===14004||id===14007||id===14008||id===14009){ // 决水千仞、借刀杀人、声东击西
     const rate=pct(t.effect,'伤害');
     (statuses.get(u).targetBoosts??=[]).push({id,name:t.name,rate});
     u.tacticCount++;
     if(flow)fact('trigger',u,u,{skill:t.name});
     log(`${label(u)} 触发战法【${t.name}】，效果已施加。`);
     logEffect(`${label(u)} 获得效果：${id===14004?`对兵力比最高的敌方部队造成伤害提高${percent(rate)}。`:t.effect}`);
    }else if(id===14006){ // 奇正相生
     trigger();u.lowerIntBoost=pct(t.effect,'伤害');
     logEffect(`${label(u)} 获得效果：对智力低于自身的敌方部队造成的伤害提高${percent(u.lowerIntBoost)}。`);
    }else if(id===14502){ // 先敌而谋
     trigger();gain(u,'magicBoost',pct(t.effect,'智力增伤'));
    }else if(id===14016){ // 节如发机
     const rate=pct(t.effect,'伤害');
     const eligible=u.skills.filter(s=>needsPreparation(s)&&strikePattern.test(s.desc));
     u.preparedDamage={rate,casts:0,hits:0,damage:0,bonus:0};
     if(eligible.length)trigger();else carried(u,t.name);
     logEffect(`需准备的主动宝物直接伤害提高${percent(rate)}，完成准备并释放时生效。`);
     if(!eligible.length)logEffect('本场没有可计入增伤的准备类攻击宝物。');
     for(const s of eligible)logEffect(`${label(u)} 的【${s.name}】可获得此加成。`,s);
    }else if(id===14014){ // 破釜沉舟
     trigger();u.innateBoost=pct(t.effect,'伤害');
     logEffect(`${label(u)} 获得效果：自带宝物造成的伤害提高${percent(u.innateBoost)}。`);
    }else if(id===13105){ // 观星知命
     const rate=pct(t.effect,'自身'),intelligence=u.stats[1];trigger();
     changeStat(u,2,intelligence*rate);
     logEffect(`依据：自身智力 ${fmt(intelligence)} × ${percent(rate)}。第 3 回合开始时获得满级续命，持续 2 回合。`);
    }else if(id===13002){
     trigger();gain(u,'activeBoost',pct(t.effect,'伤害'));changeStat(u,2,-20);changeStat(u,3,-20);
    }else if(id===14046){
     trigger();u.slowGuard=pct(t.effect,'伤害');
     logEffect(`${label(u)} 获得效果：受到先攻低于自身武将的伤害降低${percent(u.slowGuard)}。`);
    }else if(!openingDebuff(u,t)&&!openingBonus(u,t.effect,()=>tactic(u,t.name,true)))carried(u,t.name);
   }
  }
  // 每个阶段沿用战前队列。开场登记与回合触发分开计数。
  const traitRates={武力暴击:'physCrit',智力暴击:'magicCrit',武力增伤:'physBoost',智力增伤:'magicBoost',主动概率:'activeChance',...rateKeys};
  const scheduled=new Set(['踏营','急鼓','慧眼','怀柔','反戈','回枯','伏波','星晷','机枢','潜龙','蹈火','毒息','吼啸','裂石']);
  const highest=u=>u.stats.indexOf(Math.max(...u.stats));
  const fieldAttack=sides[1].some(v=>v.opening?.landGuard);
  const fieldBuffs=new Set();
  const terrainBuffs=new Set();
  function traitLine(u,a,text){
   const e=events.at(-1);
   if(flow)fact('trigger',u,u,{skill:a.name,value:['已生效','待触发'].includes(a.status)?'生效':a.status,scope:traitStages[a.kind]});
   (e.traitLines??={})[e.lines.length]={arm:u.arm,name:a.name,desc:a.desc,kind:a.kind};
   log(`${label(u)} 的【${a.name}】${text}`);
  }
  function applyTrait(u,a){
   const {name,desc}=a;
   function skip(status,reason){a.status=status;traitLine(u,a,`${status}。`);logEffect(reason)}
   function applied(){a.status='已生效';a.count++;traitLine(u,a,'效果已施加。')}
   if(a.locked)return skip('未解锁','最高队伍等级未达 30 级。');
   if(desc.includes('地形下')){
    const rule=desc.match(/^(.+?)地形下(自身|全队)免伤增加([\d.]+)%[（(]效果不叠加[）)]。?$/);
    if(!rule)return skip('未模拟',desc);
    const [,required,scope,amount]=rule;
    if(!terrain)return skip('未生效',`未指定战场地形，请在开始按钮旁选择${required}。`);
    if(terrain!==required)return skip('未生效',`当前为${terrain}，需要${required}地形。`);
    const team=scope==='全队',key=`${u.side}:${team?'team':u.j}:${name}`;
    if(terrainBuffs.has(key))return skip('未叠加',`${scope}已获得【${name}】的地形免伤。`);
    terrainBuffs.add(key);applied();
    logEffect(`${terrain}地形，${scope}免伤增加${amount}%，同名效果不叠加。`);
    for(const v of openingOrder)if(v===u||(team&&v.side===u.side))gain(v,'guard',Number(amount)/100);
    return;
   }
   if(/^(攻打|驻守)/.test(desc)){
    if(u.side||!fieldAttack||!desc.startsWith('攻打野地'))return skip('未生效',`当前演练未满足场景条件。${desc}`);
    if(fieldBuffs.has(a.id))return skip('未叠加','同名全队效果已生效。');
    if(desc.includes('全队'))fieldBuffs.add(a.id);
    applied();for(const v of openingOrder)if(v===u||(!v.side&&desc.includes('全队')))gain(v,'out',pct(desc,'增伤'));
    return;
   }
   if(scheduled.has(name)){
    a.status='待触发';traitLine(u,a,'效果已施加。');logEffect(desc);
    if(name==='潜龙'){a.count++;gain(u,'out',-.08,2)}
    return;
   }
   if(name==='破霄'){
    applied();u.innateBoost+=.08;u.innateHeal+=.08;logEffect(desc);return;
   }
   if(name==='御侮'){applied();gain(u,'basicGuard',.07);return}
   if(name==='偃旗'){
    applied();gain(u,'out',-.07);const [v]=sample(opponents(u),1);if(v)gain(v,'out',-.07);return;
   }
   // 只结算能完整识别的常驻条款，防止把条件效果误作常驻属性。
   const clauses=desc.replace(/（受[^）]+影响）/g,'').replace(/。$/,'').split('，').map(s=>{
    const m=s.match(/^(?:但)?(?:自身)?(.+?)(增加|减少)([\d.]+)(点|%)$/);
    if(!m)return null;
    const [,attr,verb,n,unit]=m,amount=Number(n)*(verb==='减少'?-1:1);
    if(unit==='%'&&traitRates[attr])return ()=>gain(u,traitRates[attr],amount/100);
    if(unit!=='点')return null;
    if(attr==='最高属性')return ()=>changeStat(u,highest(u),amount);
    const indices=attr.split('、').map(k=>statNames.indexOf(k));
    if(!indices.includes(-1))return ()=>indices.forEach(i=>changeStat(u,i,amount));
    return null;
   });
   if(clauses.some(fn=>!fn))return skip('未模拟',desc);
   applied();for(const fn of clauses)fn();
   if(desc.includes('影响'))logEffect('按说明基础值试算，未计属性修正。');
  }
  function roundTraits(u,activePhase=false){
   for(const a of u.traitActions){
    if(!u.hp||!opponents(u).length)break;
    if(a.status!=='待触发')continue;
    const fire=()=>{a.count++;traitLine(u,a,'触发。')};
    const dot={蹈火:'灼烧',毒息:'中毒',吼啸:'溃逃',裂石:'伤损'}[a.name];
    if(activePhase){
     if(dot&&round===2){fire();applyNegative(u,sample(opponents(u),1)[0],dot,1,a)}
     continue;
    }
    if((round===2||round===5)&&['踏营','急鼓','慧眼'].includes(a.name)){
     const targets=sample(opponents(u),a.name==='慧眼'&&rand()<.5?2:1);
     const strikes=a.name==='踏营'?[true,false]:a.name==='慧眼'?[true]:rand()<.5?[false]:[false,false];
     fire();
     for(const v of targets)for(const mental of strikes){
      if(!u.hp||!v.hp)break;
      logEffect(`${label(u)} 对${label(v)}发动${mental?'智力':'武力'}攻击（伤害率24%）。`);
      hit(u,v,.24,mental,a);
     }
    }else if(a.name==='怀柔'&&round%2){fire();gain(u,'recruit',.07,round)}
    else if(a.name==='反戈'&&round%2===0){fire();gain(u,'convert',.08,round)}
    else if(a.name==='潜龙'&&round===3){fire();gain(u,'out',.30)}
    else if(a.name==='伏波'&&(round===3||round===6)){fire();hit(u,sample(opponents(u),1)[0],1.1,u.stats[1]>u.stats[0],a)}
    else if(a.name==='回枯'&&(round===3||round===6)){fire();heal(u,u,.55,a)}
    else if(a.name==='星晷'&&round%2===0){fire();heal(u,u,.38,a,highest(u))}
    else if(a.name==='机枢'&&rand()<.33){fire();heal(u,sample(alive(u.side),1)[0],.5,a)}
   }
  }
  const starts=events[0].traitStarts={};
  for(const kind of Object.keys(traitStages)){
   stage(traitStages[kind]);
   starts[kind]=events[0].lines.length;
   for(const u of openingOrder)for(const a of u.traitActions)if(a.kind===kind){
    a.changes=[];openingTrait={owner:u,action:a};
    applyTrait(u,a);
    openingTrait=null;
    if(a.status==='待触发')u.actions.push(a);
   }
  }
  events[0].treasureStart=events[0].lines.length;
  stage('武将宝物');
  for(const u of openingOrder){
   const innate=u.skills[0];
   if(u.banner){
    activate(u,0,'使用自带宝物');
    logEffect(`${label(u)} 无法造成非持续伤害。`);
    logEffect(`${label(u)} 我方 3 支部队为黄巾判断${yellow[u.side]?'成功，妖蚀效果减半，最多 3 层':'失败，妖蚀最多 1 层'}。`);
   }
   const handled=innate&&[10001,10203,10217].includes(u.id);
   if(handled){
    if(u.id===10001)applyCloak(u,innate);
    else activate(u,0);
    if(u.id===10203)for(const v of openingOrder)if(v.side===u.side){gain(v,'crit',param(innate,0,.15));gain(v,'critBonus',param(innate,1,.15))}
    if(u.id===10217){gain(u,'combo',param(innate,0,.2));gain(u,'basicBoost',param(innate,1,.15))}
   }
   u.skills.forEach((s,i)=>{
    if(!s||(!i&&(handled||u.banner)))return;
    if(!s.type&&!s.desc){uncertain.add(`${s.name}（缺少技能资料）`);return}
    if(!i?innateEvent('open',u):freeEvent('open',u,s,i))return;
    if(s.id===11208){
     const changed=u.skills.filter(x=>x?.sailRate);
     if(changed.length){activate(u,i);logEffect(`${changed.map(x=>x.name).join('、')} 改为准备 1 回合。`)}
     else log(`${label(u)} 携带【${s.name}】，没有符合条件的主动宝物。`,s);
     return;
    }
    if(!i&&(u.bellStats||u.robe||u.scarf||u.id===10311&&s.name==='攒鳞甲')){
     carried(u,s.name,s);logEffect(s.desc);
    }else if(s.id===11014)log(`${label(u)} 使用宝物【${s.name}】。`,s);
    else if(s.id===11310)elixir(u,s,i);
    else if(s.id===11109)whitePlume(u,s,i);
    else if(s.id===11410)officerSeal(u,s,i);
    else if(s.id===11511){
     activate(u,i);gain(u,'basicBoost',pct(s.desc,'普攻系数'));
     logEffect('按基础系数试算，未计队伍最高统率修正。');
    }else if(s.type==='被动'||s.type==='指挥'){
     if(!openingBonus(u,s.desc,()=>activate(u,i)))carried(u,s.name,s);
    }
   });
   for(const s of u.skills)if(s&&/受[^。；]*影响|额外受/.test(s.desc)&&![11310,11109].includes(s.id)&&!['青衿氅','七尺具剑','红锦百花袍'].includes(s.name))uncertain.add(s.name);
  }
  record();
  for(round=1;round<=8&&alive(0).length&&alive(1).length;round++){
   events.push({title:'第 '+round+' 回合',lines:[]});const list=order(round===1?openingOrder:null);
   stage('回合开始');
   if(flow)flow.push({round,kind:'order',target:'出手顺序',value:list.map(u=>u.name).join(' → ')});
   // 先锁定当回合顺序；逐将完成战法、宝物及其引发的连锁，再交给下一名武将。
   moment=`第 ${round} 回合 · 开始`;
   checked.clear();appliedThisRound.clear();acted.clear();actedThisStep.clear();step=0;inActivePhase=false;roundOrder=list;
   for(const u of list){
    if(!u.hp||!opponents(u).length)continue;
    startTactics(u);roundTraits(u);if(!u.hp||!opponents(u).length)continue;
    startTreasures(u,list);
    treasureEvent('start',u);
    if(u.hp&&u.tactics.includes(13007))tigerArmor(u);
    if(round===1&&u.id===10001&&u.tactics.includes(12001)){
     tactic(u,'横槊赋诗');u.avoidUntil=3;
     if(flow)fact('status',u,u,{effect:'避祸'});
     logEffect(`${label(u)} 为${label(u)}施加【避祸】效果，受到负面状态时转移给其他随机部队，无法援护，持续至第 3 回合结束。`);
    }
   }
   for(const u of list){if(u.resistUntil<round)u.resist=0;u.target=taunter(u)||nearest(u)}
    for(let turn=1;turn<=4;turn++){
    step=turn;actedThisStep.clear();inActivePhase=turn===4;
    moment=`第 ${round} 回合 · ${inActivePhase?'主动阶段':'行动 '+turn}`;
    if(!alive(0).length||!alive(1).length)break;
    stage(turn===4?'主动阶段':'普攻阶段');
    if(turn<=3)log('【普攻阶段】');
    log(turn===4?'主动阶段':'行动 '+turn+' · 移动 / 普攻');
    for(const u of list){
     if(!u.hp||!opponents(u).length)continue;
     beforeStep(u);actedThisStep.add(u);
     if(turn===1)tickDamage(u,true);
     if(!u.hp||!opponents(u).length)continue;
     if(turn<=3)treasureEvent('beforeBasicPhase',u);
     if(turn===1){
      if(round%2===0&&u.tactics.includes(14060)){
       const [target]=sample(alive(u.side),1);
       heal(u,target,.35,tacticSource(u,14060));
      }
      beforeFirstAction(u);
      if(!u.hp||!opponents(u).length)continue;
     }
     // 陷阵在本次行动前追加攻击，不占用移动、冲锋或普通攻击。
     assaultStrike(u);
     if(!u.hp||!opponents(u).length)continue;
     if(turn===4){
      if(u.tactics.includes(12002))tenVictories(u);
      shuSword(u);
      if(u.scarf&&round%2===0)dancingScarf(u);
      if(!u.hp||!opponents(u).length)continue;
      roundTraits(u,true);
      treasureEvent('beforeActive',u);
      if(u.hp&&u.fan&&round%2===0){const src=activate(u,0);for(const a of sample(opponents(u),2))hit(u,a,param(u.skills[0],2,1.36),true,src)}
      u.skills.forEach((s,k)=>{if(s?.type==='主动')cast(u,s,k)});
      acted.add(u);
      if(u.hp){
       treasureEvent('afterActive',u);
       const rest=statuses.get(u).marks.get('休整');
       if(rest){heal(rest.u,u,1.2,rest.source,highest(rest.u));cleanse(u)}
      }
      continue;
     }
     if(taunter(u)&&!statuses.get(u).duelTarget?.hp&&!(round===1&&statuses.get(u).gateTarget?.hp))u.target=taunter(u);
     if(!u.target?.hp)u.target=nearest(u);
     const v=u.target,before=distance(u,v);
     // 弓对枪、盾的开场样例：前两次推进到相邻格（含斜角）才接普攻，第三次按通常弓程。
     const advancingBow=u.arm===4&&!u.longShot&&(v.arm===1||v.arm===3)&&round===1&&turn<=2;
     const range=u.longShot?Infinity:advancingBow?Math.SQRT2:u.arm===4?3:meleeRange;
     if(before>range){
      const from={x:u.x,y:u.y};
      if(Math.abs(v.y-u.y)>=Math.abs(v.x-u.x))u.y+=Math.sign(v.y-u.y);else u.x+=Math.sign(v.x-u.x);
      if(u.arm===3){
       // 三将匹配后才有兵系加成。实战第 1、6 回合均按开场兵力向上取整。
       if(u.opening?.research===10)movementShield(u,'盾坚',Math.ceil(u.max/40));
       movementShield(u,'举盾',Math.ceil(u.max/50));
      }
      // 前排已与另一目标交锋时，侧翼骑兵可以跟进接敌。格距是阵位近似。
      if(u.arm===2&&v.front&&v.target?.hp&&v.target!==u&&distance(u,v)<=Math.sqrt(5)&&distance(v,v.target)<=2){
       u.x=v.x;u.y=v.y+Math.sign(from.y-v.y);
      }
      const after=distance(u,v);
      if(flow)fact('move',u,v,{});
      log(`${label(u)} 朝${label(v)}方向移动。（距离 ${fmt(before)} → ${fmt(after)} 格）`);
      const charging=u.arm===2&&!contacts.get(u).has(v)&&after<=meleeRange;
      if(charging)cavalryCharge(u,v,before,after);
      // 目标主动进入射程时也判定首次冲锋，场外触发不额外消耗或赠送普攻。
      for(const rider of list){
       if(!u.hp)break;
       if(!rider.hp||rider.side===u.side||rider.arm!==2||contacts.get(rider).has(u)||rider.target!==u)continue;
       const previous=distance(rider,from),current=distance(rider,u);
       if(previous>meleeRange&&current<=meleeRange){
        cavalryCharge(rider,u,previous,current);
        if(actedThisStep.has(rider)||!u.hp)finishCharge(rider);
       }
      }
      // 盾对弓与盾对盾相同，首轮前两次推进只举盾。
      const shieldContact=u.arm===3&&after<=Math.SQRT2&&(![3,4].includes(v.arm)||round>1||turn===3);
      // 枪对近战兵系的第三次推进，抵达相邻格可接普攻。枪对弓样本只移动。
      const spearContact=u.arm===1&&turn===3&&[1,2,3].includes(v.arm)&&after<=Math.SQRT2;
      if(!spearContact&&!charging&&!shieldContact&&!(advancingBow&&after<=range))continue;
      // 反制只取消冲锋伤害，接敌后的普攻仍需检查存活和怯战。
      if(!u.hp||!v.hp){finishCharge(u);continue}
     }else if(u.arm===2&&contacts.get(u).size&&!contacts.get(u).has(v)){
      cavalryCharge(u,v,before,before);
      if(!u.hp||!v.hp){finishCharge(u);continue}
     }
     if(has(u,'怯战')){log(`${label(u)} 怯战，本次普攻失败`);finishCharge(u);continue}
     // 采集将带盾普攻分为发动、抵挡和兵损，每项保留独立的对比行。
     if(before>range||flow&&v.shield)announceBasic(u,v);
     hit(u,v,1+(u.basicBoost||0),false,activate(u,3),true);
     finishCharge(u);
     if(!u.hp)continue;
     pursue(u);
     if(u.hp&&rand()<u.combo&&v.hp){
      hit(u,v,1+(u.basicBoost||0),false,activate(u,4),true);
      pursue(u);
     }
    }
   }
   moment=`第 ${round} 回合 · 结束`;
   endEffects(list);record();
  }
  return {events,all,terrain,uncertain:[...uncertain],outcome:!alive(1).length?'我方胜利':!alive(0).length?'我方战败':'八回合平局'};
 }
 const regularSides=()=>[allyUnits(state.ally),foeUnits(state)];
 function relayMatch(){
  const [home,away]=regularSides(),teams=[[home],[away]];
  if(relay.ally>=0)teams[0].push(units(allyTeam(relay.ally),0,null,relay.ally));
  for(const entry of relay.enemies)teams[1].push(foeUnits(entry));
  const labels=['我方','敌方'];
  return {title:`多队接战 · ${teams[0].length} 队对 ${teams[1].length} 队`,terrain:state.terrain,labels,teams,sides:teams.map(a=>a.flat()),mode:relay.mode,limit:relay.limit,death:relay.death};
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
   const result=battle(sides,gameSeed,match.terrain,details);count++;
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
 function portraitStars(u){
  if(!Object.hasOwn(u,'heroStars'))return '';
  const tier=u.heroTier??byHero.get(u.id)?.byQuality?.[0]?.quality??4;
  return `<span class="portraitStars">${heroStarField(u,{tier,stars:u.heroStars},true)}</span>`;
 }
 function relayPortrait(u){
  const camp=byHero.get(u.id)?.camp||'',arm=u.arm?img('gold'+u.arm,armName[u.arm],'relayArm'):'';
  return `<span class="relayPortrait">
   ${img(u.face,u.name,'relayFace')}<span class="relayInsignia">${esc(camp)}${arm}</span>${portraitStars(u)}
   <strong>${esc(u.name)}</strong>${u.cost?`<span class="relayCost">${u.cost}御</span>`:''}
  </span>`;
 }
 function relayUnits(units,showHP){
  return `<span class="relayUnits">${units.map(u=>`<span class="relayUnit">${relayPortrait(u)}${showHP?`<span class="relayUnitHP">${u.hp}<span>/${u.max}</span></span>`:''}</span>`).join('')}</span>`;
 }
 function relayWing(log,side,sideLabel){
  const units=log.result.all.filter(u=>u.side===side),first=units[0],info=first.opening;
  const troop=armyRules.troops[first.troop],morale=first.morale;
  const {start,hp,wounded,dead}=log.losses[side];
  const label=sideLabel||`${side?'敌':'我'}方 ${log.index[side]+1} 队`;
  const meter=dead==null?`演练余兵 ${hp}，兵损 ${start-hp}`:`余兵 ${hp}，伤兵 ${wounded}，死兵 ${dead}`;
  return `<span class="relayWing ${side?'foe':'ally'}">
   <span class="relaySideHead"><b>${label}</b><span>${info.level} 级</span><span class="relayArmy">${first.arm?img('gold'+first.arm,armName[first.arm],'relayArm'):''}${esc(troop?.name||'未选兵种')}</span><span>${esc(info.guardName||info.formation||'阵型未确认')}</span></span>
   <span class="relayWingBody">
    <span class="relayNumbers"><b title="余兵 / 本场入场兵力" aria-label="余兵 ${hp}，入场 ${start}">${hp}/${start}</b><span class="relayMorale" title="战意 ${morale.n}">${morale.name}</span>${dead==null?`<span>兵损 ${start-hp}</span>`:`<span title="死兵 ${dead}" aria-label="死兵 ${dead}">${dead}</span>`}</span>
    <span class="relayMeter" role="img" aria-label="${meter}" title="${meter}"><span style="width:${100*hp/start}%"></span>${wounded==null?'':`<span style="width:${100*wounded/start}%"></span>`}</span>
    ${relayUnits(units,true)}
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
  return `<div class="duelVerdict"><h2>${r.outcome}</h2><span>${match.title} · 共 ${r.count} 场 · 地形 ${terrainName(match.terrain)} · 种子 ${seed}</span><b>净兵损　我 ${r.loss[0]} / 敌 ${r.loss[1]}</b></div>${analysisReportButton({mode:'relay',title:match.title,seed,relay:analysisRelay(r,match)})}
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
 function batchLineups(match){
  const sides=match.teams||match.sides.map(side=>[side]);
  return `<div class="batchLineups">${sides.map((teams,i)=>`<div class="relayWing ${i?'foe':'ally'}">
   ${teams.map((team,j)=>`<div class="batchTeam">
    <span class="relaySideHead"><b>${esc(match.labels[i])}${teams.length>1?` ${j+1} 队`:''}</b></span>
    <span class="relayWingBody">${relayUnits(team,false)}</span>
   </div>`).join('')}
  </div>`).join('')}</div>`;
 }
 function batchSummary(match,rows){
  const wins=rows.filter(r=>r.outcome==='我方胜利').length,losses=rows.filter(r=>r.outcome==='我方战败').length;
  const draws=rows.length-wins-losses,rate=n=>`${n*100/rows.length}%（${n} 场）`;
  const body=match.labels.map((label,i)=>{
   const values=rows.map(r=>r.loss[i]),avg=values.reduce((a,b)=>a+b,0)/values.length;
   const extreme=n=>`<td>${n}<br><small>种子 ${rows[values.indexOf(n)].seed}</small></td>`;
   return `<tr><th>${label}</th><td>${avg.toFixed(2)}</td>${extreme(Math.min(...values))}${extreme(Math.max(...values))}</tr>`;
  }).join('');
  return `<section><h3>${esc(match.title)}</h3>${match.sides||match.teams?batchLineups(match):''}
   <div class="duelVerdict"><h2>${match.labels[0]}胜率 ${rate(wins)}</h2><span>平局率 ${rate(draws)}</span><b>${match.labels[1]}胜率 ${rate(losses)}</b></div>
   <div class="duelTable"><table><thead><tr><th>阵营</th><th>平均兵损</th><th>最低兵损</th><th>最高兵损</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
 }
 function batchFight(sides,seed,terrain,rules){
  // Combat mutates stats, positions, HP and cooldowns. Always restart from the snapshot.
  const fresh=structuredClone(sides),{outcome}=battle(fresh,seed,terrain,false,rules);
  const loss=fresh.map(team=>team.reduce((n,u)=>n+u.max-u.hp,0));
  return {seed,outcome,loss};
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
     results[i].push(batchFight(match.sides,seed,match.terrain));
    });
    if(performance.now()-start>12){
     progress.textContent=`正在批量演练：${results[0].length} / ${seeds.length}`;
     await new Promise(resolve=>setTimeout(resolve,0));
     // A new run or an edit replaces the progress element and cancels this batch.
     if(progress.parentNode!==target||root.hidden||target.closest('[hidden]'))return;
     start=performance.now();
    }
   }
   target.innerHTML=`<h3>批量演练 · ${matches.length>1?'A、B 各 ':''}${seeds.length} 场 · 起始种子 ${first} · 地形 ${terrainName(matches[0].terrain)}</h3>`+
     matches.map((m,i)=>batchSummary(m,results[i])).join('')+
     `<p class="duelLimit">本地估算 · ${matches[0].teams?'每轮兵损只计累计死兵和各队最后一场未恢复的伤兵':'每场兵损为初始兵力减去战后剩余兵力'}，平均值包含胜、平、负全部场次。${matches.length>1?'两套方案使用同一组种子。':''}相同配置和起始种子可复现整批结果；填入表中种子可单场复盘。</p>`;
    target.insertAdjacentHTML('afterbegin',analysisReportButton({mode:'batch',title:`批量演练 · ${matches.length} 组`,seed:first,groups:matches.map((m,i)=>analysisBatch(m,results[i]))}));
   target.insertAdjacentHTML('beforeend',`<div class="batchReview"><label>单场复盘 <select aria-label="选择复盘场次"><option value="">选择场次和种子</option>${seeds.map((seed,i)=>`<option value="${seed}">第 ${i+1} 场 · ${results.map(rows=>rows[i].outcome).join(' / ')} · ${seed}</option>`).join('')}</select></label><div></div></div>`);
   const review=target.querySelector('.batchReview');
   review.querySelector('select').onchange=e=>{
    e.stopPropagation();const seed=+e.target.value;
    review.querySelector('div').innerHTML=seed?matches.map(m=>m.teams?relayReport(m,seed):`<h3>${esc(m.title)}</h3>${report(battle(structuredClone(m.sides),seed,m.terrain),seed,undefined,m.labels)}`).join(''):'';
   };
   target.scrollIntoView({block:'start'});
  }catch(error){progress.textContent='批量演练失败，请检查队伍配置后重试。';console.error(error)}
 }
 const actionEffects={
  普通攻击:'进入射程后对当前目标发动武力攻击，基础伤害率40%。怯战时无法普攻。',
  连击:'普通攻击后按连击率判定，成功时对目标追加一次普通攻击。',
  骑兵冲锋:'与每名目标首次接敌时，按骑兵当前兵力的 3% 造成直接伤害。枪兵反制成功时冲锋伤害无效。',
  反制冲锋:'枪兵受到骑兵冲锋时取消冲锋伤害，并按自身当前兵力的 6.5% 反击。',
  兵力招降:'造成武力伤害后，按兵力招降比例恢复自身伤兵，不超过已损兵力。',
  兵力策反:'造成智力伤害后，按兵力策反比例恢复自身伤兵，不超过已损兵力。',
  反刃:'受到武力伤害后，按实际兵损和反刃比例对攻击者造成伤害。',
  陷阵:'普攻阶段和主动阶段行动前，有几率对随机敌军发动武力攻击。对前排无视 60% 统率，对后排使其增伤减少 8%。'
 };
 function resultSkill(name,effect){
  if(!effect)return `<b>${esc(name)}</b>`;
  return `<button type="button" data-result-skill="${esc(name)}" data-effect="${esc(effect)}">${esc(name)}</button>`;
 }
 function resultHero(u){
  return `<div class="resultHero">${u.face?`<span class="resultPortrait">${img(u.face,u.name,'duelFace')}${portraitStars(u)}</span>`:''}<strong>${esc(u.name)}</strong>${u.hp?'':'<b>溃败</b>'}</div>`;
 }
 function resultMetric(label,value){return `<div class="resultMetric"><span>${label}</span><span>${value}</span></div>`}
 function troopCheckCard(u,actual){
  const number=n=>n==null?'—':Number(n).toLocaleString('zh-CN');
  const metric=(label,value)=>resultMetric(label,number(value));
  const gap=actual?.remaining==null?null:u.hp-actual.remaining;
  return `<article class="resultCard ${u.side?'foe':'ally'}">${resultHero(u)}
   <div class="rrTroopPair">${metric('演练余兵',u.hp)}${metric('采集余兵',actual?.remaining)}</div>
   <div class="resultTotal">${resultMetric('余兵差值',(gap>0?'+':'')+number(gap))}</div>
   <div class="rrTroopPair">${metric('演练净兵损',u.max-u.hp)}${metric('采集净兵损',actual?.netLoss)}</div>
   <div class="rrTroopPair">${metric('演练累计受损',u.received)}${metric('采集累计受损',actual?.loss)}</div>
   <div class="rrTroopPair">${metric('演练受疗',u.recovered)}${metric('采集受疗',actual?.heal)}</div></article>`;
 }
 function resultCard(u,actual){
  const metric=resultMetric;
  const totals=entry=>metric('伤害',entry.damage)+metric('治疗',entry.heals);
  const actions=u.actions.map((a,i)=>{
   if(i>3&&!a.count)return '';
   if(i<3&&!u.skills[i]&&!a.count)return '<div class="resultAction empty">空槽</div>';
   const treasure=i<3;
   const effect=treasure?treasureEffectText(u.skills[i]):a.desc||actionEffects[a.name]||u.tactics.map(id=>byTactic.get(id)).find(t=>t?.name===a.name)?.effect;
   return `<div class="resultAction"><div class="resultActionHead${treasure?' resultTreasure':''}">${resultSkill(a.name,effect)}<span>${a.count} 次</span></div>${totals(a)}</div>`;
  }).join('');
   const prep=u.preparedDamage;
   return `<article class="resultCard ${u.side?'foe':'ally'}">${resultHero(u)}
    <div class="resultHP">${u.hp} / ${u.max}<progress value="${u.hp}" max="${u.max}"></progress>${actual?`<small>采集余兵 ${actual.remaining??'—'}</small>`:''}</div>${actions}
    ${prep?`<div class="resultAction"><div class="resultActionHead">${resultSkill('节如发机',byTactic.get(14016)?.effect)}<span>${prep.casts} 次释放</span></div>${metric('命中',prep.hits+' 次')}${metric('增伤','+'+prep.bonus)}</div>`:''}
   <div class="resultTotal">${totals(u)}</div></article>`;
 }
 function reportStats({all,events},sides=['我','敌']){
  const heading=all.map(u=>`<th scope="col" class="${u.side?'foe':'ally'}">${sides[u.side]} · ${esc(u.name)}</th>`).join('');
  const group=(title,rows)=>`<details class="statGroup" open><summary>${title}</summary><div class="duelTable"><table><thead><tr><th>武将</th>${heading}</tr></thead><tbody>${rows.map(([key,value])=>`<tr><th scope="row">${key}</th>${all.map((u,i)=>`<td>${value(u,i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  const kinds=Object.keys(traitStages).filter(kind=>all.some(u=>u.traitActions?.some(a=>a.kind===kind)));
  const byKind=(u,kind)=>u.traitActions.filter(a=>a.kind===kind);
  const parts=key=>[['宝物',u=>u.actions.slice(0,3).reduce((n,a)=>n+a[key],0)],['战法直接'+(key==='damage'?'伤害':'治疗'),u=>u.actions.reduce((n,a)=>n+(a.kind==='tactic'?a[key]:0),0)],
   ...kinds.map(kind=>[traitStages[kind],u=>byKind(u,kind).reduce((n,a)=>n+a[key],0)]),
   ['其他',u=>u.actions.slice(3).reduce((n,a)=>n+(a.kind?0:a[key]),0)]];
  const traits=kinds.length?group('战具、坐骑与阵石 · 生效明细',kinds.map(kind=>[traitStages[kind],u=>byKind(u,kind).map(a=>{
   const status=a.status==='待触发'?`触发 ${a.count} 次`:a.status;
   const totals=[...a.changes,a.damage&&`伤害 ${a.damage}`,a.heals&&`治疗 ${a.heals}`].filter(Boolean);
   return `<b>${esc(a.name)}</b> ${status}${totals.length?`<br><small>${totals.join(' · ')}</small>`:''}`;
  }).join('<br>')||'—'])):'';
  const prepared=all.some(u=>u.preparedDamage)?group('节如发机 · 增伤已计入宝物伤害',[
   ['准备类攻击宝物释放','casts'],['命中次数','hits'],['命中造成的伤害','damage'],['其中额外伤害','bonus']
  ].map(([name,key])=>[name,u=>u.preparedDamage?.[key]??'—'])):'';
  const controls=key=>[['失策',u=>u[key].silence],['怯战',u=>u[key].disarm]];
  const robe=all.some(u=>u.robe)?group('红锦百花袍 · 逐击判定',[
   ['非自带宝物武力命中判定',u=>u.robe?.checks??'—'],['成功追加',u=>u.robe?u.actions[0].count:'—'],
   ['累计增伤',u=>u.robe?`${roundStat(u.robe.bonus*100)}%`:'—'],['追加伤害（已计入自带宝物）',u=>u.robe?u.actions[0].damage:'—']
  ]):'';
  const scarf=all.some(u=>u.scarf)?group('惊鸿披帛 · 治疗与决斗',[
   ['发动次数',u=>u.scarf?u.actions[0].count:'—'],['实际治疗（已计入自带宝物）',u=>u.scarf?u.actions[0].heals:'—'],
   ['发起决斗',u=>u.scarf?.duels??'—'],['无男性目标时额外普攻',u=>u.scarf?.extra??'—']
  ]):'';
  const bell=all.some(u=>u.bellStats)?group('卧龙铛 · 判定与反击',[
   ['武力技能伤害判定',u=>u.bellStats?.checks??'—'],['成功发动反击',u=>u.bellStats?.counters??'—'],
   ['反击伤害（已计入自带宝物）',u=>u.bellStats?u.actions[0].damage:'—'],['智力技能减伤次数',u=>u.bellStats?.reductions??'—']
  ]):'';
  return group('统计总览',[['伤害总量',u=>u.damage],['治疗总量',u=>u.heals],['暴击次数',u=>u.crits],['闪避次数',u=>u.evaded],['抵御次数',u=>u.resisted]])+
   group('伤害统计',[...parts('damage'),['承受伤害',u=>u.received],['盾甲吸收',u=>u.blocked]])+prepared+
   group('治疗统计',[...parts('heals'),['承受治疗',u=>u.recovered]])+traits+robe+scarf+bell+
   group('技能发动',[...['自带宝物','宝物 2','宝物 3'].map((name,i)=>[name,u=>u.skills[i]||u.actions[i].count?`<small>${esc(u.actions[i].name)}</small> ${u.actions[i].count} 次`:'—']),['普通攻击',u=>u.actions[3].count],['连击',u=>u.actions[4].count],['骑兵冲锋',u=>u.actions[5].count],['反制冲锋',u=>u.actions[6].count],['战法（已模拟）',u=>u.tacticCount]])+
   group('伤亡统计 · 兵力变化',[...events.map(e=>[e.title,(_,i)=>e.hp[i]]),['剩余兵力',u=>u.hp],['净兵损',u=>u.max-u.hp]])+
   group('造成控制统计',controls('inflicted'))+group('受到控制统计',controls('suffered'));
 }
 // 每个名字随所在战报保存自己的数据，切换接战场次或对比方案时无需全局索引。
 function reportActor(name,frame,display=name){
  const snapshot=frame?.[name],side=name.startsWith('敌·')?'foe':'ally';
  const data=snapshot?` tabindex="0" data-report-actor="${esc(name)}" data-moment="${snapshot.moment}" data-values="${snapshot.values.join(',')}"`:'';
  return `<b class="${side}"${data}>${esc(display)}</b>`;
 }
 function actorTip(button){
  const {reportActor,moment,values}=button.dataset;
  const [hp,max,shield,morale,force,intellect,command,speed,...rates]=values.split(',').map(Number);
  const labels=['通用增伤','普攻免伤','武力增伤','智力增伤','武力免伤','智力免伤','武力暴击','智力暴击','暴伤加成','闪避','连击','看破','施疗','承疗','兵力招降','兵力策反','主动增伤','自带增伤','援护','反刃','反计','普攻加成'];
  const cells=[['兵力',`${hp} / ${max}`],['盾甲',shield],['武力',force],['智力',intellect],['统率',command],['先攻',speed]];
  rates.forEach((rate,i)=>{if(i<8||rate)cells.push([labels[i],rate+'%'])});
  const name=button.closest?.('#rrCompared')?reportActor.replace(/^我·/,'攻·').replace(/^敌·/,'守·'):reportActor;
  return {name,effect:`${moment} · 战意 ${morale}`,cells};
 }
 const tipSelector='[data-report-actor],[data-report-tactic],[data-report-bond],[data-report-treasure],[data-report-trait],[data-result-skill]';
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
  const {reportTreasure,reportTrait,resultSkill,effect}=button.dataset;
  const name=reportTreasure||reportTrait||resultSkill;
  const t=button.dataset.reportActor?actorTip(button):name?{name,effect}:bond||byTactic.get(+button.dataset.reportTactic);if(!t)return;
  let text=t.effect;
  if(bond){
   const candidates=bond.ids.map(id=>byHero.get(id)?.name).filter(Boolean);
   const group=candidates.length===bond.ids.length?candidates.join('、'):'缘分武将';
   const phoenix=bond.id===33042;
   const note=phoenix?'本地试算：同排时，每场仅在首次致命伤害扣兵前结算一次，按受击前的伤兵和同伴当前兵力计算。':bond.id===33018||/^缘分武将兵力招降增加/.test(bond.desc)?'满足生效条件时已计入本地结算。':'仅展示已满足的将缘，未计入本地结算。';
   text=`条件：${group}中至少 ${bond.need} 人${bond.sameRow&&!phoenix?'同排':'同时'}上阵。\n本场：${button.dataset.participants}\n效果：${bond.desc}\n${note}`;
  }
  if(!text)return;
  tipOwner=button;
  tipBox=document.createElement('div');tipBox.id='drillTacticTip';tipBox.setAttribute('role','tooltip');
  const title=document.createElement('strong');title.textContent=t.name;
  tipBox.append(title,document.createTextNode(text));
  if(t.cells){
   tipBox.className='actorTip';
   const grid=document.createElement('div');grid.className='actorStats';
   grid.innerHTML=t.cells.map(([key,value])=>`<span>${key}<b>${value}</b></span>`).join('');
   tipBox.append(grid);
  }
  document.body.append(tipBox);
  button.setAttribute('aria-describedby',tipBox.id);
  const r=button.getBoundingClientRect(),w=tipBox.offsetWidth,h=tipBox.offsetHeight;
  const top=r.top>=h+14?r.top-h-6:r.bottom+6;
  tipBox.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+(r.width-w)/2))+'px';
  tipBox.style.top=Math.max(8,Math.min(innerHeight-h-8,top))+'px';
 }
 function switchReportPage(e){
  const ai=e.target.closest('[data-drill-ai]');if(ai){runDrillAnalysis(ai.dataset.drillAi);return}
  const tipButton=e.target.closest(tipSelector);
  if(tipButton){if(tipButton.dataset.reportActor)e.preventDefault();showReportTip(tipButton);return}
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
 // The report and its comparison flow share the game's order and grouping.
 function familyTechEffects(first,research){
  if(!research)return [];
  const data={kind:'bonus',scope:'兵系科技',skill:armyRules.arms[first.arm].tech};
  const effects=['统率','武力','智力'].map(stat=>({...data,stat,unit:'%',amount:research}));
  const extra=first.statSteps.bowBonus;
  if(extra)effects.push({...data,stat:'武力/智力/统率',unit:'点',amount:extra,maxLevel:true});
  return effects;
 }
 function technologyReport(team,info,side,sides=['我','敌'],save){
  if(info.landGuard)return '资源地守军不计技术加成。';
  const rows=[],first=team[0],rule=armyRules.arms?.[first.arm];
  const tag=name=>`<mark>【${esc(name)}】</mark>`;
  const effect=(scope,{skill,stat,amount,unit='',maxLevel=false})=>{
   const verb=maxLevel?'额外增加':unit==='%'?'提高':'增加';
   const html=`${tag(skill)}${maxLevel?'满级':''}效果生效，${scope}${stat}${verb}<mark>${amount}${unit}</mark>。`;
   save?.(side,`tech:${skill}:${stat}:${unit}`,html);
   rows.push(`<div class="techEffect">${html}</div>`);
  };
  for(const stat of ['先攻','统率','智力','武力']){
   const points=info.tech[stat];
   if(points)effect(sides[side]+'方所有武将',{skill:statTechNames[stat]||'属性科技',stat,amount:points});
  }
  if(!rows.length)rows.push('<div>未研究全体属性技术。</div>');
  if(!rule)rows.push('<div>未选择有效兵种，兵系技术未激活。</div>');
  else if(!info.research){
   const reason=info.match<3?`仅 ${info.match}/3 名武将匹配${tag(rule.name)}，未激活`:`尚未研究，${tag(rule.name)}未获得加成`;
   rows.push(`<div class="techEffect">${tag(rule.tech)}${reason}。</div>`);
  }else{
   const scope=tag(rule.name)+'队伍武将';
   for(const data of familyTechEffects(first,info.research))effect(scope,data);
  }
  return rows.join('');
 }
 function bondLink(b,label){
  return `<button type="button" data-report-bond="${b.id}" data-participants="${esc(b.present.map(u=>u.name).join('、'))}">${esc(label)}</button>`;
 }
 function openingTeams(all,events,bonds,sides,save){
  const {attributes,initiative}=events[0];
  const firstTurn=events[1]?.initiative??initiative;
  const teams=[0,1].map(side=>all.filter(u=>u.side===side));
  const actor=u=>reportActor(attributes[all.indexOf(u)].name,events[0].startFrame,`【${u.name}】`);
  const line=(u,text,key,prefix='',rosterRow)=>{
   const html=actor(u)+esc(text);
   save?.(u.side,key+':'+u.name,prefix+html,rosterRow);
   return `<div>${html}</div>`;
  };
  const section=(title,content)=>`<div class="teamBrief"><h5>【${title}】</h5><div class="briefSides">${teams.map((team,side)=>`<div class="${side?'foe':'ally'}">${content(team,team[0].opening,side)}</div>`).join('')}</div></div>`;
  const troop=u=>armyRules.troops[u.troop]?.name||(!u.troop?'未选兵种':'特殊兵种 '+u.troop);
  const formations=teams.map((team,side)=>{
   const m=team[0].morale;
   // Only the roster follows turn order. Attribute rows still match formation slots.
   const rank=new Map(firstTurn.filter(r=>r.side===side).map((r,i)=>[r.j,i]));
   const roster=[...team].sort((a,b)=>(rank.get(a.j)??team.length)-(rank.get(b.j)??team.length));
   const title=`【${side?'防守':'攻击'}阵容】`;
   const counter=esc(counterText(team[0],teams[1-side][0]));
   save?.(side,'阵容',title,0);save?.(side,'战意',m.text);save?.(side,'兵种克制',counter);
   return `<div class="${side?'foe':'ally'}"><h5>${title}</h5><div class="formationRoster">${roster.map((u,i)=>line(u,`${u.opening.level}级 兵力${u.max}。${u.npcId?' · NPC '+u.npcId:''}`,'member','',i+1)).join('')}</div>
    <p class="moraleReport" data-penalty="${m.penalty}">${m.text}</p>
    <div class="counterReport"><span>【兵种克制】</span>${counter}</div></div>`;
  }).join('');
  return `<div class="briefSides combatFormations">${formations}</div>`+section('阵营加成',(team,info,side)=>{
   const rows=attributes.filter(a=>a.side===side);
   return team.map((u,j)=>{
    const a=rows[j];if(!a.campRate)return '';
    return ['先攻','统率','武力','智力'].map(stat=>{
     const html=`${actor(u)}${stat}提高<mark>${a.campRate}%</mark>。`;
     save?.(side,`camp:${u.name}:${stat}`,html);return `<div>${html}</div>`;
    }).join('');
   }).join('')||'未激活阵营加成。';
  })+section('阵型效果',(team,info)=>{
   const title=`<strong>${esc(info.formation||'当前阵型')}</strong>`;
   return title+team.map(u=>line(u,`${u.positionLabel||eyeNames[u.cell-1]||u.row} · ${u.bonus||'无阵位加成'}`,'formation',title+' ')).join('');
  })+
  section('兵种特性',team=>{
    const first=team[0],traits={1:'反制骑兵冲锋，取消冲锋伤害并按自身当前兵力的 6.5% 反击（向上取整试算）',2:'与每名新目标首次接敌时冲锋，按当前兵力的 3% 造成直接伤害。普攻只在自身行动时判定',3:'移动时获得当前兵力 2% 的盾甲',4:'通常射程 3 格，首回合前两次对枪、盾推进至相邻格可接普攻（试算）'};
   const title=`<strong>${esc(troop(first))}</strong>${first.troop===4002?' · 不计兵种克制':''}${traits[first.arm]?' · '+traits[first.arm]:''}`;
   save?.(first.side,'兵种',title);
   return title+team.map(u=>line(u,u.speedBonus?'兵系匹配 · 先攻 +10%':u.same?'匹配先攻加成已关闭':'无兵系先攻加成','speed')).join('');
  })+section('技术加成',(team,info,side)=>technologyReport(team,info,side,sides,save))+section('建筑加成',(team,info,side)=>{
   if(info.landGuard)return '资源地守军不计建筑加成。';
   const active=Object.entries(info.totems).filter(([,level])=>level>0);
   if(!active.length)return '未建造图腾。';
   return active.map(([camp,level])=>{
    const targets=teams[1-side].filter(v=>v.camp===camp);
    const html=`<strong>【${esc(camp)}图腾】${level} 级</strong>${targets.length?`对${targets.map(actor).join('、')}造成伤害提高<mark>${level*12/10}%</mark>，受到其伤害降低<mark>${level*8/10}%</mark>。`:`对方无${esc(camp)}阵营武将，未生效。`}`;
    save?.(side,camp+'图腾',html);return `<div>${html}</div>`;
   }).join('');
  })+`<div class="briefSides bondReport">${bonds.map((active,side)=>{
   const rows=active.map(b=>{
    const html=bondLink(b,`【${b.name}】`)+(b.rowOk?'将缘效果生效。':'将缘已激活。当前不同排，无法触发效果。');
    save?.(side,b.name,html);return `<div>${html}</div>`;
   }).join('');
   return `<div class="${side?'foe':'ally'}"><h5>【将缘加成】</h5>${rows||'未激活将缘。'}</div>`;
  }).join('')}</div>`;
 }
 function openingStats(rows,frame,actor=reportActor){
  const cols=[3,2,0,1];
  return `<h3>战前属性加成</h3><div class="duelTable openingStats"><table><thead><tr><th>武将</th><th>阶段</th><th>先攻</th><th>统率</th><th>武力</th><th>智力</th><th>生效依据</th></tr></thead>${rows.map(r=>{
   const camp=r.alliance?`${byTactic.get(r.alliance).name} · 按吴阵营 3 人结算 · 四维 +${r.campRate}%`:r.campRate===10&&r.sameCamp===1?'凤凰步摇 · 三阵营四维 +10%':r.campRate?`${r.campName}阵营 ${r.sameCamp} 人 · 四维 +${r.campRate}%`:'无同阵营加成';
   const gear=r.equipment;
   const bonus=(label,values)=>{
    const parts=cols.filter(i=>values[i]).map(i=>`${statNames[i]} +${values[i]}`);
    return parts.length?`${label} ${parts.join('、')}`:'';
   };
   const gearNote=gear&&!gear.unlocked?'最高队伍等级未达 30 级，装备未生效':gear&&[bonus('战具',gear.weapon),bonus('坐骑',gear.mount)].filter(Boolean).join('<br>');
   const cells=values=>cols.map(i=>`<td>${values[i]}</td>`).join('');
   const before=gear?`<th scope="row">初始</th>${cells(gear.initial)}<td>含等级成长和加点</td></tr>
    <tr><th scope="row">装备后</th>${cells(r.base)}<td>${gearNote||'战具、坐骑无四维加成'}</td></tr>`:
    `<th scope="row">初始</th>${cells(r.base)}<td>守军面板值，无独立装备数据</td></tr>`;
   return `<tbody class="${r.side?'foe':'ally'}"><tr><th scope="rowgroup" rowspan="${gear?3:2}">${actor(r.name,frame)}</th>${before}
    <tr><th scope="row">战前结算</th>${cols.map(i=>{
    const fixed=[],rates=[],points=r.tech[statNames[i]];
     const familyTech=esc(armyRules.arms?.[r.arm]?.tech||'兵系科技');
     if(points)fixed.push(`${esc(statTechNames[statNames[i]]||'属性科技')} +${points} 点`);
    if(r.campRate)rates.push(`阵营 +${r.campRate}%`);
    if(i===3&&r.speedBonus)rates.push('兵种匹配 +10%');
     if(i<3&&r.research)rates.push(`${familyTech} +${r.research}%`);
    const steps=[r.base[i]];
    if(fixed.length&&rates.length)steps.push(r.fixed[i]);
    if(fixed.length||rates.length)steps.push(`<b>${r.after[i]}</b>`);
    const sources=[fixed.join('、'),rates.join('、')+(rates.length>1?`（合计 +${r.rates[i]}%）`:'')].filter(Boolean);
    return `<td>${steps.join(' → ')}${sources.length?`<br><small>${sources.join('<br>')}</small>`:''}</td>`;
   }).join('')}<td>${esc(camp)}<br>${r.speedBonus?'兵种匹配 · 先攻 +10%':'无兵种先攻加成'}</td></tr></tbody>`;
  }).join('')}</table></div><p class="duelLimit">战前结算先加属性科技固定点数，再合计同一属性的百分比并乘一次。弦惊满级的额外 10 点在被动阶段另加，不影响先攻。</p>`;
 }
 function initiativeTable(e,colorNames,firstSide='我'){
  const person=r=>reportActor(r.actor,e.startFrame,`【${r.name}】`);
  const title=e.attributes?'战前技能生效顺序':'出手顺序';
  const summary=`${title}<strong>【判断结果】</strong>：${e.initiative.map(person).join(' → ')}`;
  const panel=`<div class="orderPanel"${e.attributes?' popover="auto" tabindex="0"':''}><h4>${title}</h4><ol>${e.initiative.map((r,i)=>`<li>${person(r)} 出手顺序 ${i+1}（先攻 ${r.speed}）<small>${colorNames(r.reason)}</small></li>`).join('')}</ol>
   <ol class="orderRules"><li>战前技能和第 1 回合共用入场时的先攻判定。第 2 回合起，按存活武将的当前先攻重新排序。</li><li>同队武将按先攻从高到低排序，先攻高的优先出手。</li><li>双方按队内顺序依次比拼，先攻领先越多，优先出手概率越高。</li><li>双方先攻差超过 40 时，先攻高的武将必定先出手。</li></ol>
   <p>本地试算：同队同速按队位排序，敌我同速时先手各半。先攻差大于 0 且不超过 40 时，低先攻者反超概率 = 10% ×（41 − 先攻差）÷ 41。抽值低于${firstSide}方先手概率时${firstSide}方先出手。具体概率公式未经游戏确认。</p></div>`;
  if(e.attributes)return `<div class="turnOrder preOrder"><div class="orderTrigger" tabindex="0">${summary}</div>${panel}</div>`;
  return `<details class="turnOrder"><summary>${summary}</summary>${panel}</details>`;
 }
 function bondPreparations(initiative,bonds,frame,save){
  return initiative.map(u=>bonds[u.side].filter(b=>b.present.some(v=>v.j===u.j)).map(b=>{
   const icon=armName[u.arm]?img('gold'+u.arm,armName[u.arm],'readyIcon'):'';
   const note=!b.rowOk?'将缘已激活，未同排，效果未施加。':b.id===33042?'击溃前追加效果已施加。':'将缘已激活。';
   const html=`${icon}${reportActor(u.actor,frame,`【${u.name}】`)}的${bondLink(b,`[${b.name}]`)}${note}`;
   save?.(u.side,`bond:${u.name}:${b.id}`,html);
   return `<div class="combatLine bondReady ${u.side?'foe':'ally'}"><span>${html}</span></div>`;
  }).join('')).join('');
 }
 function troopPreparations(initiative,frame,save){
  // APK Textreportdcse_13066/13069: preparation does not count as a hit.
  const actions={1:'反制',2:'冲锋'};
  return initiative.filter(u=>actions[u.arm]).map(u=>{
   const html=`${img('gold'+u.arm,armName[u.arm],'readyIcon')}${reportActor(u.actor,frame,`【${u.name}】`)}<span>【${actions[u.arm]}】(预备)。</span>`;
   save?.(u.side,'prepare:'+u.name,html);
   return `<div class="combatLine troopReady ${u.side?'foe':'ally'}"><span>${html}</span></div>`;
  }).join('');
 }
 function treasureEffectText(treasure){
  if(!treasure?.desc)return '';
  const {level,type,chance,desc}=treasure;
  const meta=[level&&`${level} 级`,treasure.stars!=null&&`${treasure.stars} 星`,type,chance!=null&&`发动概率 ${chance}%`].filter(Boolean).join(' · ');
  return [meta,desc].filter(Boolean).join('\n');
 }
 function linkTreasure(html,treasure){
  const effect=treasureEffectText(treasure);if(!effect)return html;
  const name=esc(treasure.name),label=`【${name}】`;
  return html.replace(label,()=>`<button type="button" data-report-treasure="${name}" data-effect="${esc(effect)}">${label}</button>`);
 }
 function roundDetails(events,all,sides=['我','敌'],views){
  // Capture the very same rendered fragments for the aligned comparison cells.
  const save=views&&((side,key,html,rosterRow)=>views.set(`${side}:${key}`,{html,side,rosterRow}));
  // Keep the engine's keys for snapshot lookup. Report captions use the
  // attack/defense order even if the player selected the defending side.
  const actor=(name,frame)=>reportActor(name,frame,sides[+name.startsWith('敌·')]+name.slice(1));
  const bonds=[0,1].map(side=>matchBonds(all.filter(u=>u.side===side),u=>u.front).filter(b=>b.active));
  const tacticIds=new Map();
  for(const u of all)for(const id of u.tactics){
   const t=byTactic.get(id);if(t?.effect)tacticIds.set(esc(t.name),id);
  }
  const names=events[0].attributes.map(r=>r.name).sort((a,b)=>b.length-a.length);
  const actors=new RegExp('('+names.map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','g');
  const numbers=s=>esc(s).replace(/([+−-]?\d+(?:\.\d+)?%?)(?=[（(，。层点）)]|兵力的盾甲|$)/g,'<mark>$1</mark>');
  const colorNames=(text,frame,format=esc)=>text.split(actors).map((part,i)=>i%2?actor(part,frame):format(part)).join('');
  function combatLines(e,start=0,end=e.lines.length){
   let rows='';
   for(let line=start;line<end;line++){
    const highlight=s=>colorNames(s,e.frames?.[line],numbers);
    const s=e.lines[line],side=s.startsWith('敌·')?'foe':s.startsWith('我·')?'ally':'';
    const remember=(html,depth=0)=>views?.set(e.flowIndices[line],{html,side:side?Number(side==='foe'):null,depth,trait:!!e.traitLines?.[line]});
    if(!side){
     const html=highlight(s);remember(html);
     rows+=s==='【普攻阶段】'?`<h5 class="combatHeading">${html}</h5>`:`<div class="combatStep">${html}</div>`;continue;
    }
    const html=highlight(s).replace(/(触发|携带)战法【([^】]+)】/g,(full,verb,name)=>tacticIds.has(name)?`${verb}战法<button type="button" data-report-tactic="${tacticIds.get(name)}">【${name}】</button>`:full);
    const trait=e.traitLines?.[line];
    const icon=trait&&armName[trait.arm]?img('gold'+trait.arm,armName[trait.arm],'readyIcon'):'';
    const source=trait?icon+html.replace(`【${esc(trait.name)}】`,text=>`<button type="button" data-report-trait="${esc(trait.name)}" data-effect="${esc(trait.desc)}">${text}</button>`):linkTreasure(html,e.treasures?.[line]);
    remember(source);
    function effects(depth){
     let children='';
     while(line+1<end&&e.effectLines?.[line+1]===depth){
      line++;
      const text=linkTreasure(highlight(e.lines[line]),e.treasures?.[line]);
      remember(text,depth);
      children+=`<span class="combatEffect">${text}${effects(depth+1)}</span>`;
     }
     return children;
    }
    rows+=`<div class="combatLine ${trait?'traitLine ':''}${side}"><span>${source}${effects(1)}</span></div>`;
   }
   return rows;
  }
  function openingLines(e){
   const stage=(title,rows)=>`<div class="teamBrief skillStage"><h5>【${title}】</h5>${rows||'<div class="combatStep">暂无战前记录</div>'}</div>`;
   const {weapon,mount,stone}=e.traitStarts;
   return (e.tacticStart>e.bowEnd?stage('兵种地形效果',combatLines(e,e.bowEnd,e.tacticStart)):'')+
    stage('武将战法',combatLines(e,e.tacticStart,weapon))+
    stage(traitStages.weapon,combatLines(e,weapon,mount))+
    stage(traitStages.mount,combatLines(e,mount,stone))+
    stage(traitStages.stone,combatLines(e,stone,e.treasureStart))+
    stage('武将宝物',combatLines(e,e.treasureStart));
  }
  const rounds=events.map((e,i)=>{
   const title=i?'战斗阶段－第'+'一二三四五六七八'[i-1]+'回合':'被动与指挥阶段';
   const order=initiativeTable(e,s=>colorNames(s,e.startFrame),sides[0]);
   save?.(null,'round:'+i,title);save?.(null,'order:'+i,order);
   return `<section data-phase="${i}"><h4 class="combatHeading">${title}</h4>
   ${i===0?bondPreparations(e.initiative,bonds,e.startFrame,save)+troopPreparations(e.initiative,e.startFrame,save)+combatLines(e,0,e.bowEnd):''}<div class="combatOrder">${order}</div>${i?combatLines(e):openingLines(e)}<div class="combatStep">${e.title} <small><span class="ally">${sides[0]} ${e.left[0]}</span> · <span class="foe">${sides[1]} ${e.left[1]}</span></small></div></section>`;
  }).join('');
  const phases=[['team','队','队伍信息'],...events.map((e,i)=>[i,i?'一二三四五六七八'[i-1]:'被',i?e.title:'被动与指挥阶段']),['end','结','战斗结算']];
  const settlement=all.map((u,i)=>{
   const html=`${reportActor(events[0].attributes[i].name,events.at(-1).endFrame,`【${u.name}】`)}余兵 ${u.hp}，伤害 ${u.damage}，治疗 ${u.heals}，暴击 ${u.crits||0} 次`;
   save?.(u.side,'settlement:'+u.name,html);
   return `<div class="combatLine ${u.side?'foe':'ally'}"><span>${html}</span></div>`;
  }).join('');
  return combatTimeline(phases,`<section data-phase="team"><h4 class="combatHeading">队伍信息</h4>${openingTeams(all,events,bonds,sides,save)}${openingStats(events[0].attributes,events[0].startFrame,actor)}</section>${rounds}<section data-phase="end"><h4 class="combatHeading">战斗结算</h4>${settlement}</section>`);
 }
 function combatTimeline(phases,content){
  return `<div class="combatTimeline"><div class="combatScroll" tabindex="0" aria-label="逐回合战报">${content}</div><div class="combatRail" role="group" aria-label="跳转战斗阶段">${phases.map(([key,glyph,title])=>`<button type="button" aria-label="${esc(title)}" title="${esc(title)}" data-phase-jump="${key}" aria-pressed="${key===phases[0][0]}"><span>${esc(glyph)}</span></button>`).join('')}</div></div>`;
 }
 function report(result,seed,verdict=result.outcome,labels){
   const {events}=result,[a,b]=events.at(-1).left;
   return `<div class="duelVerdict"><h2>${verdict}</h2><span>${events.length-1} 回合 · 地形 ${terrainName(result.terrain)} · 种子 ${seed}</span><b>剩余兵力　我 ${a}　/　敌 ${b}</b></div>${analysisReportButton({mode:'single',seed,verdict,labels,battle:analysisBattle(result)})}
   ${battlePanels(result)}`;
 }
 function resultSides({all,events},comparison,card){
   return `<div class="duelSides">${[0,1].map(side=>{
    const team=all.filter(u=>u.side===side),start=events[0].left[side],end=events.at(-1).left[side];
    const label=comparison?.labels[side]||(side?'敌方':'我方');
    const cards=team.map(u=>card(u,comparison?.stats.find(h=>h.side===(side?'defense':'attack')&&h.name===u.name))).join('');
    return `<section class="resultSide ${side?'foe':'ally'}"><h4>${label}　${end} / ${start} 兵 · 兵损 ${start-end}</h4><div class="resultLine">${cards}</div></section>`;
   }).join('')}</div>`;
 }
 function battlePanels(result,comparison){
   const {all,events}=result,sides=comparison?['攻','守']:['我','敌'];
   const tabs=['战果','统计','详情'];
   if(comparison)tabs.push('采集差异','流水对比');
   return `<div class="battleReport"><div class="reportTabs" role="group" aria-label="战报视图">${tabs.map((title,i)=>`<button type="button" data-report-page="${i}" aria-pressed="${!i}">${title}</button>`).join('')}</div>
   <div data-report-panel="0">${resultSides(result,comparison,resultCard)}</div>
    <div data-report-panel="1" hidden><p class="duelLimit">宝物按槽位统计。战具、坐骑和阵石按来源统计直接伤害和治疗，常驻加成列出生效状态。一次发动命中多次只计一次，准备阶段不计。其他包含普攻、连击、兵种和招降、策反恢复。控制按每个目标每次施加计数。</p>${reportStats(result,sides)}</div>
   <div data-report-panel="2" hidden><h3>逐回合战报</h3>
    <p class="duelLimit"><b class="ally">左侧${comparison?'进攻方':'我方'}</b> · <b class="foe">右侧${comparison?'防守方':'敌方'}</b>。悬停或点按武将名查看该行属性，变化行显示生效后的值。战法、战具、坐骑、阵石、宝物依次结算。点击「判断结果」查看先攻比拼。</p>
    ${roundDetails(events,all,sides,comparison?.views)}</div>
    ${comparison?`<div data-report-panel="3" hidden><h4>武将兵力校验</h4><p class="duelLimit">净兵损 = 开场兵力 − 余兵。累计受损包含治疗后再次损失的兵力，可能超过开场兵力。</p>${resultSides(result,comparison,troopCheckCard)}</div><div data-report-panel="4" hidden></div>`:''}
    <p class="duelLimit">本地估算 · ${result.uncertain.length?'含估算或资料缺失的宝物：'+esc(result.uncertain.join('、'))+'。':''}部分属性修正、概率叠加及状态时序按说明试算。仅部分战法生效，青衿氅的属性修正按战报估算。地形影响双方坐骑和部分兵种，具体见战前记录。地图行军、战意恢复及战后地形效果未模拟。标为未模拟、未生效或未解锁的词条不计入结算。</p>
   </div>`;
 }
 const compareKey='dianjiang.compare.v1.'+playerName;
 let comparison=null;
 const root=$('drill'),normal=[...root.children].filter(el=>!el.classList.contains('title')&&!el.classList.contains('duelRules'));
 function bindPreOrder(root){
  function show(order){
   const panel=order.querySelector('.orderPanel');
   if(panel.matches(':popover-open'))return;
   const rect=order.getBoundingClientRect(),above=rect.top,below=innerHeight-rect.bottom;
   const up=above>below;
   panel.style.maxHeight=`${Math.max(100,Math.max(above,below)-10)}px`;
   panel.style.left=`${Math.max(8,Math.min(rect.left,innerWidth-688))}px`;
   panel.style.top=up?'auto':`${rect.bottom-1}px`;
   panel.style.bottom=up?`${innerHeight-rect.top-1}px`:'auto';
   panel.showPopover();
  }
  root.addEventListener('pointerover',e=>{
   const order=e.target.closest('.preOrder');
   if(order&&e.pointerType==='mouse'&&!order.contains(e.relatedTarget))show(order);
  });
  root.addEventListener('pointerout',e=>{
   const order=e.target.closest('.preOrder');
   if(order&&e.pointerType==='mouse'&&!order.contains(e.relatedTarget))order.querySelector('.orderPanel').hidePopover();
  });
  root.addEventListener('focusin',e=>{
   if(e.target.matches('.orderTrigger:focus-visible'))show(e.target.parentElement);
  });
  root.addEventListener('focusout',e=>{
   const order=e.target.closest('.preOrder');
   if(order&&!order.contains(e.relatedTarget))order.querySelector('.orderPanel').hidePopover();
  });
  root.addEventListener('pointerup',e=>{
   const trigger=e.target.closest('.orderTrigger');
   if(trigger&&e.pointerType==='touch')show(trigger.parentElement);
  });
  root.addEventListener('scroll',e=>{
   const panel=root.querySelector('.preOrder .orderPanel:popover-open');
   if(panel&&!panel.contains(e.target))panel.hidePopover();
  },true);
 }
 function bindReportTips(root){
  bindPreOrder(root);
  root.onpointerover=e=>{if(e.pointerType==='mouse'&&e.target.matches(tipSelector))showReportTip(e.target)};
  root.onpointerout=e=>{if(e.pointerType==='mouse'&&e.target===tipOwner)hideReportTip()};
  root.addEventListener('focusin',e=>{if(e.target.matches(tipSelector))showReportTip(e.target)});
  root.addEventListener('focusout',e=>{if(e.target===tipOwner)hideReportTip()});
  root.onkeydown=e=>{if(e.key==='Escape')hideReportTip()};
 }
 bindReportTips(root);
 document.addEventListener('pointerdown',e=>{if(e.target!==tipOwner)hideReportTip()},true);
 document.addEventListener('scroll',hideReportTip,true);
 window.addEventListener('resize',hideReportTip);
 root.querySelector('.title').insertAdjacentHTML('afterend',`<div id="compareBoard" hidden>
 <div class="compareHead"><h3 id="compareTitle">单队对比</h3><button id="compareRestart">重新复制原队</button><button id="compareNormal">普通演练 / 配置敌方</button></div>
 <p id="compareTech"></p><p>两套方案分别使用个人库，可跨方案复用。队内选择已用的武将或物品会交换位置。调整只保留在本浏览器的演练副本中。</p>
 <div class="duelSides" id="compareSides"></div>
 <div class="duelRun">
  <div class="runSettings"><label>对战方式<select id="compareMode"><option value="duel">A、B 直接交手</option><option value="enemy">分别挑战同一敌队</option></select></label><label>每将兵力<input id="compareHP" type="number" min="100" max="50000" required></label><label>种子<input id="compareSeed" type="number" min="1" max="999999999" required></label></div>
  <div class="runActions"><button type="button" id="compareNpc">选择 NPC</button><div class="drillStart">${terrainControl('compareTerrain')}<button id="compareRun" class="primary">开始对战</button></div><button type="button" id="compareBatch">批量演练 100 次</button></div>
 </div>
 <p id="compareHint" role="status"></p><div id="compareResult"></div></div>`);
 const board=$('compareBoard');
 $('drillReport').onclick=$('compareResult').onclick=switchReportPage;
 $('drillTerrain').value=$('compareTerrain').value=state.terrain;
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
 function fromTeam(t){const members=positions(t);return {members,slots:members.map(fromHero),troop:t.troop||0,shape:t.shape||15501,positions:[...battleOrder(t)],cells:t.cells?.slice(),stones:{...t.stones},level:t.level}}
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
 // Detached squads only. Never send these through the personal-team editor.
 function realSquads(lineups){
  if(!Array.isArray(lineups)||lineups.length!==2)throw Error('请核对攻守双方阵容。');
  return lineups.map(realSquad);
 }
 function personalReportLineup(index){
  if(!poolState.teams[index]?.members.some(Boolean))throw Error('该配队已清空，请重新选择。');
  return reportLineup(copySquad(index),[0,1,2].map(j=>state.individual[`0:${index}:${j}`]??state.hp),state.morale[index]??100);
 }
 function reportLineup(t,hp,morale){
  const c=t.config;
  // Report rows are dense. Move each occupied slot together with its formation cell and HP.
  const slots=[0,1,2].sort((a,b)=>Number(!!t.members[b])-Number(!!t.members[a]));
  const layout={positions:slots.map(j=>battleOrder(t)[j]),cells:t.cells&&slots.map(j=>t.cells[j]),stones:{...t.stones}};
  const heroes=slots.filter(j=>t.members[j]).map(j=>{
   const id=t.members[j],h=byHero.get(id),build=c.training[id]??{tier:h.byQuality[0].quality,points:[0,0,0,0]},items=(c.equipment[id]||[]).filter(Boolean);
   const itemData=fn=>Object.fromEntries(items.map(n=>[n,fn(n)]));
   return {id,name:h.name,level:t.level,troops:hp[j]??state.hp,
    tier:build.tier,stars:build.stars??0,points:build.points,pointsSource:'personal',
    innateName:h.mainSkill?.name,innateLevel:build.innateLevel??trainedQuality(h,build).skillLevels?.length??10,
    items,itemSlots:c.equipment[id],itemLevels:itemData(n=>c.items[n]),itemQuality:itemData(n=>c.treasureQuality[n]),
    itemStars:itemData(n=>c.treasureStars['i'+n]??0),tactics:c.tacticSlots[id],heroKit:c.heroKit[id]};
  });
  return {heroes,shape:t.shape||15501,troop:t.troop||0,morale,research:c.research,
   peak:c.peak,familiarity:c.familiarity,layouts:[layout],...layout};
 }
 function realSquad({heroes,shape,troop,morale,research,positions,cells,stones,peak,familiarity}){
   const members=heroes.map(v=>v.id),level=heroes[0]?.level;
   if(!members.length||members.length>3||members.some(id=>!byHero.has(id))||new Set(members).size!==members.length)throw Error('请核对双方武将，单队不能重复。');
   if(!Number.isInteger(level)||level<1||level>50||heroes.some(v=>v.level!==level||!Number.isInteger(v.troops)||v.troops<1||v.troops>50000))throw Error('请核对同队等级和开场兵力。');
   const config=emptyConfig(peak??level),enemy={members,shape:shape||15501,troop:troop||0,level,config};
   config.familiarity={...familiarity};
   if(!armyRules.shapes[enemy.shape]||(enemy.troop&&!armyRules.troops[enemy.troop]))throw Error('未找到相应阵型或兵种。');
   if(positions)enemy.positions=[...positions];
   if(cells)enemy.cells=[...cells];
   if(stones)enemy.stones={...stones};
   config.research={...research};
   for(const hero of heroes){
    const {id,items=[],tactics=[],heroKit={},points,innateLevel}=hero,h=byHero.get(id);
    const build={tier:hero.tier??h.byQuality[0].quality,stars:hero.stars??0,points:points?[...points]:[0,0,0,0],innateLevel:innateLevel??10};
    config.training[id]=build;
    const pair=[null,null];
    const slots=hero.itemSlots??items;
    if(slots.length>2||tactics.length>3)throw Error(`${h.name} 的自由宝物或战法超出槽位上限。`);
    slots.forEach((item,k)=>{
     if(!item)return;
     if(!byItem.has(item)||config.items[item])throw Error(`${h.name} 的自由宝物重复或无法识别。`);
     pair[k]=item;
     config.items[item]=hero.itemLevels?.[item]??(typeof treasureLevels!=='undefined'&&treasureLevels[item]?.length||10);
     if(hero.itemStars?.[item])config.treasureStars['i'+item]=hero.itemStars[item];
     if(hero.itemQuality?.[item])config.treasureQuality[item]=hero.itemQuality[item];
    });
    config.equipment[id]=pair;
    config.tacticSlots[id]=Array.from({length:3},(_,i)=>tactics[i]||null);
    config.heroKit[id]=structuredClone(heroKit);
    config.kitKeys[id]={};
    for(const kind of ['weapon','mount'])if(heroKit[kind]){
     const key=`real-${id}-${kind}`;
     config.kitKeys[id][kind]=key;config.customKits[key]=structuredClone(heroKit[kind]);
    }
   }
   while(members.length<3)members.push(null);
   return {enemy,hp:members.map((_,i)=>heroes[i]?.troops??heroes[0].troops),morale:morale??100};
 }
 // Use the same isolated configuration for the report, simulation and saved opponents.
 window.reportDeckUI={
  bindMemberDrag,
  personalTeams:()=>poolState.teams.flatMap((t,index)=>t.members.some(Boolean)?[{index,label:`第 ${index+1} 队 · ${names(t)} · ${t.level} 级`}]:[]),
   personalReportLineup,
   temporaryReportLineup:row=>reportLineup(restoreEnemy(structuredClone(row.enemy)),row.hp,row.morale),
   async savePersonal(index,before,after){
    await saveReportPersonal(index,before,after);
    if(before.morale!==after.morale){
     state.morale[index]=after.morale;
     if(!save())throw Error('个人配队已保存，但常规演练战意未能保存。');
    }
   },
  snapshot:lineup=>realSquad(structuredClone(lineup)),
  portrait:relayPortrait,moraleField,moraleRule,rollFightSeed,combatTimeline,renderAnalysis,
  async runRealBatch(lineups,first,rules,progress){
   if(!Number.isInteger(first)||first<1||first>999999999)throw Error('请检查起始种子。');
   const sides=realReportSides(lineups),applied=normalizedRules(rules),seeds=batchSeeds(first),rows=[];
   let start=performance.now();
   for(const seed of seeds){
    if(performance.now()-start>12){
     await new Promise(resolve=>setTimeout(resolve,0));
     if(!progress(rows.length,seeds.length))return null;
     start=performance.now();
    }
    rows.push(batchFight(sides,seed,'',applied));
   }
   const labels=lineups.map((s,i)=>(i?'防守方':'进攻方')+(s.isMine?'（我方）':''));
   const title=`批量演练 · ${rows.length} 场 · 起始种子 ${first}`;
   return {rows,html:batchSummary({title,labels},rows)};
  },
  bindReport(container){bindReportTips(container);container.onclick=switchReportPage},
  hideReportTip,
  render(side,index,footer){
   const {enemy:team}=realSquad(side);
   const draft={team,title:index?'防守方':'进攻方',snapshot:true,footer,actions:`<small>开场兵力 ${side.heroes.reduce((n,h)=>n+h.troops,0).toLocaleString('zh-CN')}</small>`};
   const bonuses=bonusView(team,team.config,team.members.filter(Boolean),true);
   return {draft,deck:teamDeck(team,index,draft),bonuses};
  }
 };
 function comparisonReport(result,lineups,stats,views){
  const {events,outcome}=result;
  const labels=lineups.map((side,i)=>(i?'防守方':'进攻方')+(side.isMine?'（我方）':'（敌方）'));
  const losses=events[0].left.map((start,i)=>({start,hp:events.at(-1).left[i]}));
  const log={result,losses},win=outcome==='我方胜利'?0:outcome==='我方战败'?1:-1;
  const verdict=win<0?'平局':lineups[win].isMine?'胜利':'败北';
  return `<div class="relayHistory"><details class="relayLog" open><summary>
   ${relayWing(log,0,labels[0])}
   <span class="relayCenter"><span class="relayNumber">本场演练</span>
    <span class="relayOutcome ${win<0?'draw':lineups[win].isMine?'win':'loss'}">${verdict}</span>
    <span class="relayRounds">${events.length-1} 回合</span><span class="relayToggle"></span>
   </span>${relayWing(log,1,labels[1])}
   </summary><div class="relayBreakdown">${battlePanels(result,{labels,stats,views})}</div></details></div>`;
 }
 function realReportSides(lineups){
  return realSquads(lineups).map(({enemy,hp,morale},side)=>{
   const entries=units(enemy,side,null,-1,hp,morale);
   for(const u of entries){
    delete u.observed;
    const hero=lineups[side].heroes[u.j];
    // Unknown stars use zero for simulation only. Keep the report faithful to the snapshot.
    u.heroStars=hero.stars;
    // A known affix can be simulated without guessing an item model for the archive.
    for(const kind of ['weapon','mount'])if(!hero.heroKit?.[kind]){
     for(const id of new Set(hero.traits?.[kind]||[])){
      const skill=heroGear.skills?.[id];
      if(skill)u.traits.push({kind,id:+id,name:skill.name,desc:skill.desc,locked:enemy.level<30});
     }
    }
   }
   return entries;
  });
 }
 function flowView(views,e,index){
  if(views.has(index))return views.get(index);
  if(e.sourceIndex!=null)return views.get(e.sourceIndex);
  const wing=e.side??e.targetSide,side=wing?Number(wing==='defense'):null;
  const get=key=>views.get(`${side}:${key}`);
  if(e.kind==='stage'){
   if(e.target==='阵容')return get('阵容');
   if(['被动阶段','回合开始'].includes(e.target))return get('round:'+e.round);
   return {side,html:e.target==='战斗结束'?'战斗结算':`【${esc(e.target)}】`};
  }
  if(e.kind==='order')return get('order:'+e.round);
  if(e.kind==='member')return get('member:'+e.name);
  if(e.bondId)return {...get(`bond:${e.target}:${e.bondId}`),bondReady:true};
  if(e.kind==='settlement'||e.kind==='prepare'&&!e.round)return get(e.kind+':'+e.target);
  if(e.scope==='阵营加成')return get(`camp:${e.target}:${e.stat}`);
  if(e.scope==='阵型效果'||e.stat==='阵型')return get('formation:'+e.target);
  if(e.scope==='兵种特性')return get('speed:'+e.target);
  if(e.scope==='属性科技'||e.scope==='兵系科技')return get(`tech:${e.skill}:${e.stat}:${e.unit}`);
  if(e.stat)return get(e.stat);
 }
 window.simulateRealReport=(lineups,seed,rules={},actualStats)=>{
  const sides=realReportSides(lineups),flow=actualStats?[]:null;
  const applied=normalizedRules(rules),result=battle(sides,seed,'',true,applied,true,flow);
  const sideName=n=>n?'defense':'attack';
  const roundData=result.events.slice(1).map((e,i)=>{
   const before=result.events[i].totals;
   const order=e.initiative.map(v=>({name:v.name,side:sideName(v.side)}));
   const units=result.all.map((u,j)=>({name:u.name,side:sideName(u.side),hp:e.hp[j],loss:e.totals[j].loss-before[j].loss,heal:e.totals[j].heal-before[j].heal,damage:e.totals[j].damage-before[j].damage}));
   return {round:i+1,left:e.left,hp:e.hp,order,initiative:order.map(o=>o.name),units};
  });
  const summary={outcome:result.outcome,rounds:roundData.length,units:result.all.map(analysisUnit),roundData,rules:applied};
  if(actualStats){
   const views=new Map();
   summary.reportHtml=comparisonReport(result,lineups,actualStats,views);
   flow.push({kind:'stage',round:summary.rounds,target:'战斗结束'});
   for(const u of result.all)flow.push({kind:'settlement',round:summary.rounds,target:u.name,targetSide:sideName(u.side),
    remaining:u.hp,damage:u.damage,heals:u.heals,crits:u.crits});
   summary.flow=flow;
   summary.flowViews=flow.map((e,i)=>{
    const view=flowView(views,e,i);
    if(view?.html)return view;
    // A secondary effect (e.g. shield absorption) can have no standalone log line.
    const side=e.kind==='attack'?e.actorSide:e.targetSide;
    const label={attack:'攻击',shield:'盾甲',loss:'兵损',heal:'恢复',prepare:'准备',expire:'失效'}[e.kind];
    const text=e.detail||[e.actor&&e.actor!==e.target?e.actor+' →':null,e.target||e.name,e.scope,e.skill,e.stat,
     e.attackType,label,e.effect,e.value,e.amount!=null?e.amount+(e.unit||''):null].filter(v=>v!=null&&v!=='').join(' ');
    return {side:side?Number(side==='defense'):null,html:esc(text)};
   });
  }
  return summary;
 };
 window.saveRealTeams=async(lineups,name)=>{
  const rows=realSquads(lineups),base=String(name||'采集').replace(/[\u0000-\u001f]/g,'').trim()||'采集';
  const labels=lineups.map((side,i)=>(side.isMine?'我方':'敌方')+(i?'守':'攻'));
  if(!await requestFoes('list'))throw Error('敌队库读取失败或正忙，请稍后重试。');
  const taken=new Set(savedFoes.map(e=>e.name));
  rows.forEach((row,i)=>{
   for(let n=1;;n++){
    const suffix=' · '+labels[i]+(n===1?'':` (${n})`);
    const candidate=Array.from(base).slice(0,40-suffix.length).join('').trimEnd()+suffix;
    if(!taken.has(candidate)){row.name=candidate;taken.add(candidate);break}
   }
  });
  if(!await requestFoes('merge',{savedFoes:rows,overwrite:[]}))throw Error('两队未保存，请检查阵容或刷新敌队库后重试。');
  return rows.map(row=>row.name);
 };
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
  if(e.target.id==='compareTerrain')return;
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
   if(k==='shape'&&t.shape!==n){t.shape=n;t.positions=[0,1,2];delete t.cells;delete t.stones}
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
  if(mode==='duel')return [{title:'方案 A 对方案 B',terrain:state.terrain,labels:['方案 A','方案 B'],sides:[testSide(0,0),testSide(1,1)]}];
  return [0,1].map(i=>{
   const foe=foeUnits(state),label=`方案 ${i?'B':'A'}`;
   if(!state.npc)for(const u of foe)u.hp=u.max=hp;
   return {title:`${label} 对 ${state.npc?npcTitle(state.npc):names(state.enemy)}`,terrain:state.terrain,labels:[label,'敌方'],sides:[testSide(i,0),foe]};
  });
 }
 $('compareBatch').onclick=()=>runBatch($('compareResult'),comparison.seed,comparisonMatches());
 $('compareRun').onclick=()=>{
  const {mode,seed}=comparison,matches=comparisonMatches();
  const html=(r,title,i=0)=>`<section><h3>${esc(title)}</h3>${report(r,seed,undefined,matches[i].labels)}</section>`;
  const total=(units,k)=>units.reduce((n,u)=>n+u[k],0);
  let output='';
  if(mode==='duel'){
   const r=battle(matches[0].sides,seed,matches[0].terrain);
   const verdict=r.outcome==='我方胜利'?'方案 A 胜':r.outcome==='我方战败'?'方案 B 胜':'八回合平局';
   output=html(r,verdict+' · 我方 A 对敌方 B');
  }else{
   const results=matches.map(m=>battle(m.sides,seed,m.terrain));
   output=`<div class="duelTable"><table><thead><tr><th>方案</th><th>结果</th><th>我方兵损</th><th>敌方兵损</th><th>伤害</th><th>恢复</th></tr></thead><tbody>${results.map((r,i)=>{const allies=r.all.filter(u=>!u.side),foes=r.all.filter(u=>u.side);return `<tr><th>${i?'B':'A'}</th><td>${r.outcome}</td><td>${total(allies,'max')-total(allies,'hp')}</td><td>${total(foes,'max')-total(foes,'hp')}</td><td>${total(allies,'damage')}</td><td>${total(allies,'heals')}</td></tr>`}).join('')}</tbody></table></div>`+results.map((r,i)=>html(r,matches[i].title,i)).join('');
  }
  $('compareResult').innerHTML=output;$('compareResult').scrollIntoView({block:'start'});
 };
})();
