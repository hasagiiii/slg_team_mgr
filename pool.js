'use strict';
// The catalog continues to own the public filters and profile dialog.
const mineTab=document.createElement('button');
mineTab.id='mineTab';mineTab.textContent='我的';mineTab.ariaPressed='false';
$('itemTab').after(mineTab);
$('library').querySelector('.filters').insertAdjacentHTML('afterend','<div class="poolTools" id="itemTools" hidden><small>点击「加入我的」收藏，可在我的宝物库调整等级。</small><button id="toItems">我的宝物库</button></div>');
$('editOwned').insertAdjacentHTML('afterend','<button id="toHeroes">我的武将池</button>');
let poolKind='heroes',poolState=personalPool,pendingWrites=0,writeQueue=Promise.resolve(),noticeTimer;
const selected=new Set();
const account=document.createElement('div');account.id='account';$('version').after(account);
account.innerHTML=playerName?'<button id="avatarButton" title="更换头像" aria-label="更换头像"><img id="playerFace" alt=""><span></span></button><button id="signOut">退出</button>':'<button id="signIn">登录</button><button id="signUp">注册</button>';
document.body.insertAdjacentHTML('beforeend',`<dialog id="authBox" aria-labelledby="authTitle"><form id="authForm">
 <div class="top"><h3 id="authTitle">登录点将台</h3><button type="button" id="authClose">关闭</button></div>
 <p>登录后可管理个人武将池、宝物库和等级。</p>
 <label><span id="userLabel">邮箱或旧用户名</span><input name="username" id="userName" autocomplete="username" required minlength="2" maxlength="254" placeholder="邮箱或旧用户名"></label>
 <div id="verification" hidden><label>邮箱验证码<input id="emailCode" autocomplete="one-time-code" maxlength="16" placeholder="输入验证码或本机注册码"></label><button id="sendCode" type="button">获取验证码</button></div>
 <label>密码<input id="password" name="password" type="password" autocomplete="current-password" required minlength="8" maxlength="128" placeholder="至少 8 位"></label>
 <p id="authMsg" role="alert"></p><button class="primary" id="authSubmit">登录</button><button type="button" id="authSwitch">注册新账号</button>
</form></dialog><div id="rubberBand" hidden></div>`);
let registering=false;
function authMode(on){
 $('userLabel').textContent=$('userName').placeholder=on?'邮箱地址':'邮箱或旧用户名';$('userName').type=on?'email':'text';
 $('verification').hidden=!on;$('emailCode').required=on;$('emailCode').value='';
 registering=on;$('authTitle').textContent=on?'注册个人账号':'登录点将台';$('authMsg').textContent='';
 $('password').autocomplete=on?'new-password':'current-password';$('password').value='';
 $('authSubmit').textContent=on?'注册并登录':'登录';$('authSwitch').textContent=on?'已有账号，去登录':'注册新账号';
}
function permitted(){if(playerName)return true;authMode(false);$('authBox').showModal();$('userName').focus();return false}
$('authClose').onclick=()=>$('authBox').close();$('authSwitch').onclick=()=>authMode(!registering);
async function authRequest(action,body){
 const res=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!res.ok)throw Error((await res.json()).message||'操作失败，请重试');
}
$('authForm').onsubmit=async e=>{
 e.preventDefault();$('authSubmit').disabled=true;
 try{
  await authRequest(registering?'register':'login',{email:$('userName').value.trim(),password:$('password').value,code:$('emailCode').value.trim()});
  if(location.hash!=='#settings')sessionStorage.setItem('showMine','yes');location.reload();
 }catch(err){$('authMsg').textContent=err.message}finally{$('authSubmit').disabled=false}
};
if(!playerName){
 $('signIn').onclick=()=>permitted();
 $('signUp').onclick=()=>{authMode(true);$('authBox').showModal();$('userName').focus()};
}else{
 $('signOut').onclick=async()=>{
  try{await writeQueue;await authRequest('logout',{});location.replace('/')}catch{notice('退出失败，请重试。',true)}
 };
 $('avatarButton').querySelector('span').textContent=playerName;
 const avatarUrl=id=>media[byHero.get(id)?.face??defaultAvatarFace];
 let currentFace=avatarId;
 $('playerFace').src=avatarUrl(currentFace);
 document.body.insertAdjacentHTML('beforeend',`<dialog id="facePicker" aria-labelledby="faceTitle">
  <div class="top"><h3 id="faceTitle">选择武将头像</h3><button id="closeFaces">关闭</button></div>
  <div class="faceFilters"><input type="search" id="faceQuery" aria-label="搜索武将姓名" placeholder="搜索武将姓名"><button id="defaultFace">恢复默认</button></div>
  <p id="faceMessage" role="status"></p><div id="faces"></div></dialog>`);
 function showFaces(){
  const q=normalize($('faceQuery').value.trim());
  const ids=[null,...avatarOptions].filter(id=>(id===null?'默认':byHero.get(id).name).includes(q));
  $('faceMessage').textContent=ids.length?'点击头像即可保存':'没有匹配的武将';
  $('faces').innerHTML=ids.map(id=>`<button data-avatar="${id??''}" aria-pressed="${currentFace===id}"><img loading="lazy" src="${avatarUrl(id)}" alt=""><span>${id===null?'默认':esc(byHero.get(id).name)}</span></button>`).join('');
 }
 let savingFace=false;
 async function pickFace(id){
  if(savingFace)return;
  if(currentFace===id){$('facePicker').close();return}
  savingFace=true;$('faceMessage').textContent='正在保存…';
  try{
   const res=await fetch('/api/avatar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:playerName,avatarId:id})});
   if(res.status===401||res.status===409){location.reload();return}
   if(!res.ok)throw Error();
   currentFace=(await res.json()).avatarId;$('playerFace').src=avatarUrl(currentFace);
   $('facePicker').close();notice(currentFace===null?'已恢复默认头像':'头像已更新');
  }catch{$('faceMessage').textContent='头像保存失败，请重试。'}finally{savingFace=false}
 }
 $('avatarButton').onclick=()=>{$('faceQuery').value='';showFaces();$('facePicker').showModal();$('faces').scrollTop=0};
 $('closeFaces').onclick=()=>$('facePicker').close();$('faceQuery').oninput=showFaces;
 $('defaultFace').onclick=()=>pickFace(null);
 $('faces').onclick=e=>{const b=e.target.closest('[data-avatar]');if(b)pickFace(Number(b.dataset.avatar)||null)};
}
for(const h of heroes)if(owned.has(h.name))poolState.heroes[h.id]??=1;
function notice(text,error=false){
 clearTimeout(noticeTimer);const box=$('poolStatus');box.hidden=false;box.className=error?'error':'';box.textContent=text;
 if(!error)noticeTimer=setTimeout(()=>box.hidden=true,1800);
}
function syncPool(keepDrillReport=false){
 poolState.treasureStars??={};
 poolState.treasureQuality??={};
 poolState.kitLibrary??={};
 for(const [kind,id] of [['mount','myMounts'],['weapon','myWeapons']])$(id).textContent=kitKinds[kind]+'库 · '+kitEntries(kind).length;
 poolState.heroKit??={};
 poolState.tacticSlots??={};
 poolState.tacit??={};
 poolState.equipment??={};
 poolState.research??={};
 poolState.teams??=Array.from({length:10},()=>({level:1,members:[]}));
 for(const id of Object.keys(poolState.heroes))if(!byHero.has(+id))delete poolState.heroes[id];
 owned.clear();for(const h of heroes)if(poolState.heroes[h.id])owned.add(h.name);
 $('myHeroes').textContent=`武将池 · ${owned.size}`;$('myItems').textContent=`宝物库 · ${Object.keys(poolState.items).length}`;
 if(!$('mine').hidden){updatePeak(true);renderPool()}
 else if($('drill')&&!$('drill').hidden){
  for(const id of Object.keys(poolState.heroes))poolState.heroes[id]=poolState.teams[teamOf(+id)]?.level||1;
  window.syncDrillAlly?.(keepDrillReport);
 }else if(tab==='item')renderLibrary();else if(tab==='hero')render();
}
function saveChanges(kind,changes){
 if(!permitted())return;
 if(!Object.keys(changes).length)return;
 poolState.training??={};
 if(['heroes','training','teams'].includes(kind)){
  const levels={...poolState.heroes},train={...poolState.training};
  const teams=structuredClone(poolState.teams);
  if(kind==='teams')Object.assign(teams,changes);
  else Object.assign(kind==='heroes'?levels:train,changes);
  for(const t of teams)t.members=t.members.map(id=>levels[id]?id:null);
  const peak=Math.max(...teams.map(t=>t.level));
  for(const h of heroes){
   if(!levels[h.id]||!train[h.id]||!teams.some(t=>t.members.includes(h.id)))continue;
   const over=spent(train[h.id])-budget(h,train[h.id],peak);
   if(over>0){notice(`${h.name} 原加点超出 ${over} 点，请提高队伍等级或先重置加点`,true);renderPool();return false}
  }
  poolState.teams=teams;
 }
 for(const [id,n] of Object.entries(changes)){
  if(kind==='tacit'){poolState.tacit[id]={...poolState.tacit[id],...n};continue}
  if(kind==='treasureQuality')delete poolState.treasureStars['i'+id];
  if(n===null&&kind==='items'){
   delete poolState.treasureStars['i'+id];delete poolState.treasureQuality[id];
  }
  if(n===null&&kind==='heroes'){
   delete poolState.equipment[id];delete poolState.tacticSlots[id];delete poolState.heroKit[id];
   for(const entry of Object.values(poolState.kitLibrary))if(entry.owner===id)entry.owner=null;
  }
  if(n===null&&kind==='items')for(const pair of Object.values(poolState.equipment)){
   const pos=pair.indexOf(+id);if(pos>=0)pair[pos]=null;
  }
  if(n===null)delete poolState[kind][id];else poolState[kind][id]=n;
 }
 if(kind==='kitLibrary'){
  poolState.heroKit={};
  for(const {owner,piece} of Object.values(poolState.kitLibrary))if(owner)(poolState.heroKit[owner]??={})[heroGear.items[piece.id].kind]=piece;
 }
 pendingWrites++;syncPool();notice('正在保存…');
 writeQueue=writeQueue.then(async()=>{
  try{
    const res=await fetch('/api/pool',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,changes,account:playerName}),keepalive:true});
   if(res.status===401||res.status===409){location.reload();return}
   if(!res.ok)throw Error((await res.json()).message);const result=await res.json();
   if(pendingWrites===1){poolState=result;syncPool(true);notice('已保存到我的收藏')}
  }catch(error){
   if(pendingWrites===1){
    try{const r=await fetch('/api/catalog');if(r.ok){poolState=(await r.json()).personalPool;syncPool()}}catch{}
    notice(error.message||'保存失败，请检查本地服务并刷新后重试。',true);
   }
  }finally{pendingWrites--}
 });
 return true;
}
// Report snapshots are dense, while personal formations can have gaps. Keep the
// original empty slots and compare only the fields the report editor changed.
function reportPersonalChanges(index,before,after){
 const team=poolState.teams[index],a=before.enemy,b=after.enemy;
 const conflict=()=>{throw Error('个人配队已变化，请重新选择队伍或改存临时库。')};
 const unsafe=()=>{throw Error('此项调整无法安全写回个人配队，请改存临时库。')};
 const equal=(x,y)=>x===y||!!x&&!!y&&typeof x==='object'&&typeof y==='object'&&
  Array.isArray(x)===Array.isArray(y)&&Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(k=>Object.hasOwn(y,k)&&equal(x[k],y[k]));
 if(!team||team.level!==a.level||!equal(team.members.filter(Boolean),a.members.filter(Boolean)))conflict();
 if(b.level!==a.level||!equal([...a.members].sort(),[...b.members].sort()))unsafe();
 const changes={},expected={},old=a.config,next=b.config;
 const put=(kind,key,value)=>{
  const prior=poolState[kind]?.[key]??null;
  if(equal(prior,value))return;
  (expected[kind]??={})[key]=prior;
  (changes[kind]??={})[key]=value;
 };
 const slots=[0,1,2].sort((l,r)=>Number(!!team.members[r])-Number(!!team.members[l]));
 const sparse=values=>[0,1,2].map(j=>values[slots.indexOf(j)]);
 const updated=structuredClone(team);
 if(a.troop!==b.troop){
  if((team.troop||0)!==a.troop)conflict();
  updated.troop=b.troop;
 }
 const formation=t=>[t.shape||15501,teamCells(t),t.stones||{}];
 if(!equal(a.members,b.members)||!equal(formation(a),formation(b))){
  const [shape,cells,stones]=formation(team);
  if(!equal([shape,slots.map(j=>cells[j]),stones],formation(a)))conflict();
  updated.members=sparse(b.members);updated.shape=b.shape;updated.stones=b.stones||{};
  setTeamCells(updated,sparse(teamCells(b)));
 }
 put('teams',index,updated);
 for(const kind of ['heroKit','equipment','tacticSlots','familiarity'])if(!equal(old[kind],next[kind]))unsafe();
 for(const id of b.members.filter(Boolean)){
  const hero=byHero.get(id),prior=training(hero),build={...prior};
  for(const k of ['tier','stars','points','innateLevel']){
   if(equal(old.training[id][k],next.training[id][k]))continue;
   const current=prior[k]??(k==='innateLevel'?trainedQuality(hero,prior).skillLevels?.length??10:0);
   if(!equal(current,old.training[id][k]))conflict();
   build[k]=next.training[id][k];
  }
  if(!equal(prior,build))put('training',id,build);
 }
 for(const kind of ['research','items','treasureQuality','treasureStars']){
  for(const key of new Set([...Object.keys(old[kind]),...Object.keys(next[kind])])){
   const fallback=kind==='treasureStars'?0:kind==='treasureQuality'?armyRules.treasureRules.items[key].quality:null;
   const prior=old[kind][key]??fallback,value=next[kind][key]??fallback;
   if(prior===value)continue;
   if(value===null)unsafe();
   if((poolState[kind]?.[key]??fallback)!==prior)conflict();
   put(kind,key,value);
  }
 }
 // Promotion resets stars. Explicitly restore the requested star count even if unchanged.
 for(const id of Object.keys(changes.treasureQuality||{})){
  const key='i'+id;
  if((poolState.treasureStars?.[key]??0)!==(old.treasureStars[key]??0))conflict();
  (expected.treasureStars??={})[key]=poolState.treasureStars?.[key]??null;
  (changes.treasureStars??={})[key]=next.treasureStars[key]??0;
 }
 return {kind:'reportPersonal',account:playerName,index,team,expected,changes};
}
async function saveReportPersonal(index,before,after){
 if(!permitted())throw Error('请先登录。');
 const request=reportPersonalChanges(index,before,after);
 if(!Object.keys(request.changes).length)return false;
 const body=JSON.stringify(request);
 const pending=writeQueue.catch(()=>{}).then(async()=>{
  const res=await fetch('/api/pool',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true});
  const result=await res.json();
  if(!res.ok||!result?.teams)throw Error(result?.message||'个人配队保存失败，请重试或改存临时库。');
  if(!pendingWrites){poolState=result;syncPool(true)}
  return true;
 });
 writeQueue=pending.catch(()=>false);
 return pending;
}
function personalItemPreview(t){
 const current=poolState.items[t.id];
 const mine=current&&armyRules.treasureRules.starBonuses?.[t.id]?personalTreasureLevel(t.id,current):null;
 return mine?{...t,...mine,level:current,category:`${t.category} · 我的 ${mine.stars} 星`}:t;
}
function itemChoice(t){
 const current=poolState.items[t.id];
 return `<div class="choiceWrap">${entry(t,true)}<button data-item="${t.id}" class="itemChoice" aria-pressed="${!!current}">${current?`已加入 · ${current} 级　移除`:'＋ 加入我的'}</button></div>`;
}
$('tacticGrid').onclick=e=>{
 const b=e.target.closest('[data-item]');if(!b)return;const id=b.dataset.item;
 saveChanges('items',{[id]:poolState.items[id]?null:1});
};
const originalClick=$('grid').onclick,originalEdit=$('editOwned').onclick;
$('grid').onclick=e=>{
 if(!editing)return originalClick(e);
 const card=e.target.closest('button[data-id]');if(!card)return;const id=card.dataset.id;
 saveChanges('heroes',{[id]:poolState.heroes[id]?null:1});
};
$('editOwned').onclick=()=>{if(!permitted())return;originalEdit();if(!editing)openMine('heroes')};
function goLibrary(id){
 window.hideSettingsPage?.();
 hideDrill();
 if(editing)originalEdit();$('mine').hidden=true;mineTab.ariaPressed='false';$('itemTools').hidden=id!=='item';selectTab(id);
}
for(const id of ['hero','tactic','item'])$(id+'Tab').onclick=()=>goLibrary(id);
function optionsFor(max,value){
 return Array.from({length:max},(_,i)=>`<option value="${i+1}"${i+1===value?' selected':''}>${i+1} 级</option>`).join('');
}
function levelField(hero,n,name,id,inputId){
 const attrs=`${inputId?`id="${inputId}"`:id?`data-level="${id}"`:'id="batchLevel"'} aria-label="${esc(name)}等级"`;
 const step=x=>`<button type="button" data-step="${x}" aria-label="${name}${x>0?'增加':'减少'}${Math.abs(x)}级">${x>0?'+':''}${x}</button>`;
 return hero?`<span class="levelPad">${step(-10)}${step(-1)}<span class="heroLevel"><input ${attrs} type="number" inputmode="numeric" min="1" max="50" step="1" required value="${n}" title="输入 1～50 级"><button type="button" class="scrub" title="按住上拖或右拖升级，下拖或左拖降级" aria-label="拖动调节等级">↕</button></span>${step(1)}${step(10)}</span>`:`<select ${attrs}>${optionsFor(10,n)}</select>`;
}
function checkLevel(input){
 if(input.tagName==='SELECT'||(/^\d+$/.test(input.value)&&input.validity.valid))return true;
 notice('队伍等级请输入 1～50 的整数',true);
 if(input.dataset.level)input.value=poolState.teams[input.dataset.level].level;
 else input.focus();
 return false;
}
const batchSlot=document.createElement('span');$('batchLevel').replaceWith(batchSlot);
$('mine').addEventListener('keydown',e=>{
 if(!e.target.matches('.heroLevel input'))return;
 if(e.key==='Enter'){
  e.preventDefault();if(e.target.id==='batchLevel')$('applyLevel').click();else e.target.blur();
 }else if(e.key==='Escape'){
  e.target.value=poolState.teams[e.target.dataset.level].level;e.target.blur();
 }
});
function openMine(kind){
 if(!permitted())return;
 window.hideSettingsPage?.();
 hideDrill();
 const keepPosition=!$('mine').hidden;
 const previousTop=keepPosition?$('collectionTabs').getBoundingClientRect().top:0;
 if(editing)originalEdit();poolKind=kind;selected.clear();$('poolQuery').value='';
 $('mine').hidden=false;$('roster').hidden=$('library').hidden=true;mineTab.ariaPressed='true';
 for(const id of ['hero','tactic','item'])$(id+'Tab').ariaPressed='false';
  const hero=kind==='heroes',library=!!kitKinds[kind];
  if($('kitImport'))$('kitImport').hidden=!library;
  for(const [key,id] of Object.entries({heroes:'myHeroes',items:'myItems',mount:'myMounts',weapon:'myWeapons'}))$(id).ariaPressed=String(kind===key);
  $('poolCheck').closest('.line').hidden=library;
  const help=$('mine').querySelector('.boxHelp');help.hidden=false;
  help.textContent=hero?'拖动头像或姓名入队，拖动队员可换位。':kind==='items'?'拖动宝物图标到队员或指定自由宝物槽。':`拖动${kitKinds[kind]}图标到队员即可穿戴。`;
  function showCollection(){
   if(keepPosition){
    renderPool();
    const shift=$('collectionTabs').getBoundingClientRect().top-previousTop;
    if(shift)window.scrollBy(0,shift);
   }else{syncPool();window.scrollTo(0,0)}
  }
  $('poolQuery').placeholder=library?'搜索名称、品质、技能、属性或武将':'搜索已选名称';
  if(library){$('poolAdd').textContent='＋ 添加'+kitKinds[kind];showCollection();return}
 $('poolAdd').textContent=hero?'＋ 从武将名册添加':'＋ 从宝物库添加';
 batchSlot.innerHTML=hero?`<select id="batchLevel" aria-label="分配队伍">${teamOptions(-1)}</select>`:levelField(false,1,'批量');
 $('applyLevel').textContent=hero?'调整队伍':'批量设置';
 help.textContent+=hero?' 空白处框选，Alt + 单击追加选择。':' 空白处框选可批量设置等级。';
 showCollection();
}
mineTab.onclick=()=>openMine(poolKind);
$('myHeroes').onclick=$('toHeroes').onclick=()=>openMine('heroes');
$('myItems').onclick=$('toItems').onclick=()=>openMine('items');
$('myMounts').onclick=()=>openMine('mount');$('myWeapons').onclick=()=>openMine('weapon');
$('poolAdd').onclick=()=>{
 if(kitKinds[poolKind])return openKit(null,poolKind);
 const hero=poolKind==='heroes';goLibrary(hero?'hero':'item');
 if(hero){$('reset').onclick();originalEdit()}
 window.scrollTo(0,0);
};
function visibleEntries(){
 if(kitKinds[poolKind])return [];
 const q=normalize($('poolQuery').value.trim());return (poolKind==='heroes'?heroes:treasures).filter(t=>poolState[poolKind][t.id]&&t.name.includes(q));
}
function updateChecked(){
 const list=visibleEntries(),count=selected.size;
 $('poolSelected').textContent=`已选 ${count} 项`;$('applyLevel').disabled=!count;
 $('poolCheck').disabled=!list.length||count===list.length;
 $('clearPicked').hidden=!count;
 for(const card of $('poolRows').querySelectorAll('[data-owned]')){
  const picked=selected.has(+card.dataset.owned);
  card.classList.toggle('picked',picked);
  const button=card.querySelector('[data-pick]');
  button.hidden=!count;button.ariaPressed=String(picked);
  button.textContent=picked?'已选':'选择';
 }
}
function gearPair(id,pool=poolState){return pool.equipment?.[id]??[null,null]}
function wornBy(item,pool=poolState){
 for(const [id,pair] of Object.entries(pool.equipment||{})){
  const slot=pair.indexOf(item);if(slot!==-1)return {hero:+id,slot};
 }
 return null;
}
function treasureQuality(id,pool=poolState){return pool.treasureQuality?.[id]??Number(armyRules.treasureRules.items[id].quality)}
function personalTreasureLevel(id,level,pool=poolState){
 const q=pool.treasureQuality?.[id],rules=armyRules.treasureRules;
 const promoted=q===4?rules.orangeLevels?.[id]:q===3?rules.purpleLevels?.[id]:null;
 const base=(promoted||treasureLevels[id])?.[level-1],rule=rules.starBonuses?.[id];
 if(!base)return base;
 // stepParameter 是该星级的累计加成。只修改个人副本，不污染守军或图鉴基础值。
 const stars=pool.treasureStars?.['i'+id]??0;
 const skill=rules.skillSteps?.[id],step=skill?.qualities[q??rules.items[id].quality];
 if(stars&&step){
  // Match parameter positions only. Fixed counts and durations remain unchanged.
  const parts=skill.template.split(/\{(\d+)\}/),values=[];
  let offset=0;
  for(let i=1;i<parts.length;i+=2){
   offset+=parts[i-1].length;
   const num=base.effect.slice(offset).match(/^\d+(?:\.\d+)?%?/)[0];
   const index=+parts[i],bonus=step.values[index][stars-1];
   values[index]=String(Math.round((parseFloat(num)+bonus)*10000)/10000)+(num.endsWith('%')?'%':'');
   offset+=num.length;
  }
  return {...base,stars,chance:Math.round((base.chance+step.chance[stars-1])*10000)/10000,
   effect:skill.template.replace(/\{(\d+)\}/g,(_,i)=>values[i])};
 }
 if(!rule)return base;
 if(rule.critByStar){
  const add=(n,values)=>Math.round((Number(n)+(values[stars]??0))*10)/10;
  const effect=base.effect.replace(/获得([\d.]+)%武力暴击/,(_,n)=>`获得${add(n,rule.critByStar)}%武力暴击`)
   .replace(/伤害率([\d.]+)%/,(_,n)=>`伤害率${add(n,rule.damageByStar)}%`);
  return {...base,stars,effect};
 }
 if(rule.guardByStar){
  const add=(n,values)=>Math.round((Number(n)+(values[stars]||0))*100)/100;
  const effect=base.effect.replace(/([\d.]+)%免伤增加状态/,(_,n)=>`${add(n,rule.guardByStar)}%免伤增加状态`)
   .replace(/恢复率([\d.]+)%/,(_,n)=>`恢复率${add(n,rule.healByStar)}%`);
  return {...base,stars,effect};
 }
 if(rule.chanceByStar){
  const bonus=rule.chanceByStar[stars]??0;
  return {...base,stars,effect:base.effect.replace(/([\d.]+)%几率/,(_,n)=>`${Math.round((Number(n)+bonus)*10)/10}%几率`)};
 }
 const bonus=rule.pointsByStar[stars]??0;
 const effect=base.effect.replace(/(\d+(?:\.\d+)?)点/g,(full,n,offset,text)=>
  text.slice(0,offset).endsWith(rule.attribute)?`${Math.round((Number(n)+bonus)*10)/10}点`:full);
 return {...base,stars,effect};
}
function qualityField(t,pool=poolState){
 if(!armyRules.treasureRules.orangeLevels?.[t.id])return '';
 const q=treasureQuality(t.id,pool);
 const grades=armyRules.treasureRules.purpleLevels?.[t.id]?[2,3,4]:[3,4];
 const options=grades.map(n=>`<option value="${n}"${q===n?' selected':''}>${kitGrades[n]}色</option>`).join('');
 return `<span class="wearLevel treasureQuality" data-grade="${kitGrades[q]}"><select data-treasure-quality="${t.id}" aria-label="${esc(t.name)}品质" title="切换品质后星级归零，保留等级与佩戴位置">${options}</select></span>`;
}
function changeTreasureQuality(field){
 const id=+field.dataset.treasureQuality,quality=+field.value,previous=treasureQuality(id);
 if(quality===previous)return;
 if(!saveChanges('treasureQuality',{[id]:quality})){field.value=previous;return}
 function refresh(){
  if($('trainingBox').open)$('trainingGear').innerHTML=gearSlots(editor.h.id);
  if($('wearDialog').open){const top=$('wearChoices').scrollTop;renderWear();$('wearChoices').scrollTop=top}
 }
 refresh();writeQueue.then(()=>{if(treasureQuality(id)!==quality)refresh()});
}
function treasureStarField(t,compact=false,pool=poolState){
 const key='i'+t.id;
 const cap=treasureQuality(t.id,pool)+1,name=t.name;
 const stars=Math.min(pool.treasureStars?.[key]||0,cap);
 if(compact){
  const buttons=Array.from({length:cap},(_,i)=>{
   const n=i+1,current=n===stars,action=current?'再次点击清零':`设为 ${n} 星`;
   return `<button type="button" class="treasureStar${n<=stars?' lit':''}" data-treasure-stars="${key}" value="${current?0:n}" aria-pressed="${current}" aria-label="${esc(name)} ${n} 星${current?'，再次点击清零':''}" title="${esc(name)} · ${action}"></button>`;
  }).join('');
  return `<div class="deckStars" role="group" aria-label="${esc(name)} · ${stars}/${cap} 星">${buttons}</div>`;
 }
 const options=Array.from({length:cap+1},(_,n)=>`<option value="${n}"${n===stars?' selected':''}>${n} 星</option>`).join('');
 return `<span class="wearLevel treasureStars"><select data-treasure-stars="${key}" title="${esc(name)} · 宝物星级（上限 ${cap} 星）" aria-label="${esc(name)}宝物星级">${options}</select></span>`;
}
function changeTreasureStars(field){
 const key=field.dataset.treasureStars,n=Number(field.value),prev=poolState.treasureStars?.[key]||0;
 if(n===prev)return;
 if(!saveChanges('treasureStars',{[key]:n})){field.value=prev;return}
 function sync(){
  const value=poolState.treasureStars?.[key]||0;
  for(const el of document.querySelectorAll(`select[data-treasure-stars="${key}"]`))el.value=Math.min(value,el.options.length-1);
  if($('trainingBox').open)$('trainingGear').innerHTML=gearSlots(editor.h.id);
  if($('wearDialog').open){
   const choices=$('wearChoices'),top=choices.scrollTop;
   renderWear();choices.scrollTop=top;
  }
 }
 sync();writeQueue.then(()=>{if((poolState.treasureStars?.[key]??0)!==n)sync()});
}
function treasureLevelField(t,pool=poolState){
 return `<span class="wearLevel">${levelField(false,pool.items[t.id],t.name,t.id)}</span>`;
}
function wearLevel(t,pool=poolState){
 return qualityField(t,pool)+treasureLevelField(t,pool)+treasureStarField(t,false,pool);
}
function innateLevelField(h,pool=poolState){
 const levels=trainedQuality(h,training(h,pool)).skillLevels;
 if(!levels.length)return '';
 const n=Math.min(training(h,pool).innateLevel??levels.length,levels.length);
 return `<span class="wearLevel innateLevel"><select data-innate-level="${h.id}" aria-label="${esc(h.name+' · '+h.mainSkill.name)}等级" title="${esc(levels[n-1].description||'调整专属宝物等级')}">${optionsFor(levels.length,n)}</select></span>`;
}
function changeInnateLevel(field){
 const h=byHero.get(+field.dataset.innateLevel),n=+field.value;
 if(!h||!trainedQuality(h).skillLevels[n-1])return;
 const prev=training(h);
 if(n===prev.innateLevel)return;
 if(!saveChanges('training',{[h.id]:{...prev,innateLevel:n}})){
  field.value=prev.innateLevel??trainedQuality(h).skillLevels.length;return;
 }
 function refresh(){
  const saved=training(h).innateLevel;
  if($('trainingBox').open&&editor.h.id===h.id){
   if(saved==null)delete editor.b.innateLevel;else editor.b.innateLevel=saved;
  }
  if($('wearDialog').open&&wearing.id===h.id)$('wearInnate').innerHTML=deckInnate(h,innateLevelField(h));
 }
 refresh();
 writeQueue.then(()=>{if(training(h).innateLevel!==n)refresh()});
}
function gearSlots(id,compact=false,editLevels=false,pool=poolState){
 const pair=gearPair(id,pool),hero=byHero.get(id);
 const buttons=pair.map((item,i)=>{
  const t=byItem.get(item),unlock=i?20:5,locked=peakLevel(pool)<unlock;
  const stars=pool.treasureStars?.['i'+item]||0;
  const grade=t?kitGrades[treasureQuality(item,pool)]:'';
  const label=`自由宝物 ${i+1} · ${t?t.name+' '+grade+' '+pool.items[item]+' 级 · '+stars+' 星':'选择宝物'}${locked?' · '+unlock+' 级解锁':''}`;
  const hint=compact&&t?`data-deck-item="${item}" data-grade="${grade}" title=""`:`title="${esc(label)}"`;
  const button=`<button type="button" class="wearSlot ${t?'filled':''}" data-wear="${id}" data-index="${i}" ${hint} aria-label="${esc(hero.name+' '+label)}">${t?img(t.icon,t.name,'wearIcon'):'<b>＋</b>'}<span>${t?esc(t.name):'自由宝物 '+(i+1)}${compact?'':`<small>${locked?unlock+' 级解锁 · 预配':t?'槽 '+(i+1)+' · '+pool.items[item]+' 级':'点击佩戴'}</small>`}</span></button>`;
  if(compact&&t)return `<div class="deckTreasure" data-grade="${grade}">${button}${treasureStarField(t,true,pool)}<div class="deckTreasureFields">${qualityField(t,pool)}${treasureLevelField(t,pool)}</div></div>`;
  if(!editLevels||!t)return button;
  return `<div class="wearEquipped">${img(t.icon,t.name,'wearIcon')}<div class="wearName"><strong>${esc(t.name)}</strong>${wearLevel(t,pool)}</div><small>${locked?unlock+' 级解锁 · 预配':'自由宝物 '+(i+1)}</small><button type="button" data-wear="${id}" data-index="${i}" aria-label="${esc(label)}"></button></div>`;
 });
 return `<div class="wearRow${compact?' wearCompact':''}">${buttons[0]}${compact?'':`<button type="button" data-flip="${id}" aria-label="交换两件宝物顺序" title="交换顺序" ${pair.some(Boolean)?'':'disabled'}>⇄</button>`}${buttons[1]}</div>`;
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="wearDialog" aria-labelledby="wearTitle"><div class="top"><h3 id="wearTitle"></h3><button id="wearClose">关闭</button></div><div class="wearBody"><p id="wearInnate"></p><div id="wearCurrent"></div><div class="wearTools"><input type="search" id="wearSearch" placeholder="搜索名称或效果" aria-label="搜索个人宝物"><button id="wearOff">卸下此槽</button></div><p id="wearInfo"></p><div id="wearChoices"></div></div></dialog>`);
let wearing=null;
const skillUnlock=[15,25,35];
$('wearChoices').insertAdjacentHTML('beforebegin',`<div id="recommendTools"><div class="wearRankHead"><span id="wearSource"></span><label><input id="onlyRecommended" type="checkbox"> 只看推荐</label></div><details id="wearSkills"><summary>设置已装备战法</summary><div id="wearSkillFields"></div><small>按最高队伍等级解锁。按槽位顺序，第一条有推荐名单的已解锁战法替换武将推荐。</small></details></div>`);
function recommendFor(id,pool=poolState){
 const rules=armyRules.treasureRules,base=rules.heroes[id]||{list:[],tags:[]},slots=pool.tacticSlots?.[id]||[];
 for(let i=0;i<3;i++){
  const list=rules.tactics[slots[i]];
  if(peakLevel(pool)>=skillUnlock[i]&&list?.length)return {list,tags:base.tags,source:`战法 ${i+1} · ${byTactic.get(slots[i]).name}`};
 }
 return {list:base.list,tags:base.tags,source:`${byHero.get(id).name} · 武将推荐`};
}
function tacticFields(h,compact=false,pool=poolState){
 const chosen=pool.tacticSlots?.[h.id]||[null,null,null];
 const candidates=[...new Set([...h.exclusive,...h.common])].filter(id=>byTactic.has(id));
 const level=peakLevel(pool);
 return skillUnlock.map((required,i)=>{
  const locked=level<required,current=byTactic.get(chosen[i]);
  const label=`战法 ${i+1}`,hint=locked?`最高队伍 ${required} 级解锁`:current?.effect||'选择战法后自动保存';
  const options=candidates.filter(id=>chosen[i]===id||!chosen.includes(id)).map(id=>{
   const t=byTactic.get(id),suffix=!compact&&armyRules.treasureRules.tactics[id]?.length?' · 推荐':'';
   return `<option value="${id}" ${chosen[i]===id?'selected':''} title="${esc(t.effect||'')}">${esc(t.name+suffix)}</option>`;
  }).join('');
  const empty=locked&&compact?`${required}级解锁`:'未装备';
  const listId=`tactic-${compact?pool.prefix||'deck':'wear'}-${h.id}-${i}`;
  return `<label title="${esc(hint)}"><span>${label}${locked&&!compact?' · '+required+' 级解锁':''}</span><span class="tacticCombo">
   <input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${listId}" aria-label="${esc(h.name)} ${label}" autocomplete="off" spellcheck="false" value="${esc(current?.name||'')}" placeholder="${empty}" ${locked?'disabled':''}>
   <select hidden aria-hidden="true" data-tactic-hero="${h.id}" data-wear-skill="${i}">${opt('',empty)}${options}</select>
   <span id="${listId}" class="tacticMenu" role="listbox" aria-label="${label}" popover="manual" hidden></span>
  </span></label>`;
 }).join('');
}
function deckInnate(h,levelFieldHtml='',inDeck=false,pool=poolState){
 const skill=h.mainSkill;
 if(inDeck)return `<span class="deckInnate" data-deck-innate="${h.id}" data-grade="${kitGrades[trainedQuality(h,training(h,pool)).quality]}" title=""><span class="innateName">${img(h.skill,skill.name,'wearIcon')}<strong>${esc(skill.name)}</strong></span>${levelFieldHtml}</span>`;
 const hint=`title="${esc(skill.type||'专属宝物')} · 固定"`;
 return `<span class="deckInnate" ${hint}>${img(h.skill,skill.name,'wearIcon')}<span>专属宝物</span><strong>${esc(skill.name)}</strong>${levelFieldHtml}<small>固定</small></span>`;
}
function deckTreasureInfo(el,pool=poolState){
 if(el.dataset.deckInnate){
  const h=byHero.get(+el.dataset.deckInnate),levels=trainedQuality(h,training(h,pool)).skillLevels;
  const n=Math.min(training(h,pool).innateLevel??levels.length,levels.length),lv=levels[n-1];
  return {name:h.mainSkill.name,level:n,meta:['专属宝物',el.dataset.grade,h.mainSkill.type],chance:lv?.chancePct,text:lv?.description};
 }
 const id=+el.dataset.deckItem,t=byItem.get(id),n=pool.items[id],lv=personalTreasureLevel(id,n,pool);
 const unlock=+el.dataset.index?20:5,stars=pool.treasureStars?.['i'+id]||0;
 const grade=kitGrades[treasureQuality(id,pool)];
 const promotion=grade==='蓝'?'蓝 3 星满星。升阶后为紫 0 星，紫 4 星可升橙 0 星，等级保留。':grade==='紫'?'紫 4 星满星。升阶后为橙 0 星，等级保留，橙色最高 5 星。':'';
 return {name:t.name,level:n,meta:['自由宝物',t.type,t.category,`${grade} ${stars} 星`,peakLevel(pool)<unlock?`预配 · ${unlock} 级解锁`:''],chance:lv?.chance,text:lv?.effect,promotion};
}
// Center the visible pixels rather than the padded portrait. Sample once per asset.
function setupDeckArt(root){
 const offsets=new Map(),canvas=document.createElement('canvas');
 const w=canvas.width=64,h=canvas.height=96;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)return;
 root.addEventListener('load',({target:icon})=>{
  if(!icon.matches('.soldier img.wearIcon'))return;
  const src=icon.currentSrc;
  if(!offsets.has(src)){
   ctx.clearRect(0,0,w,h);
   ctx.drawImage(icon,0,0,w,h);
   const rgba=ctx.getImageData(0,0,w,h).data;
   let top=h,bottom=-1;
   for(let i=3;i<rgba.length;i+=4)if(rgba[i]>64){
    const y=Math.floor(i/(4*w));
    if(top===h)top=y;
    bottom=y;
   }
   offsets.set(src,(h-top-bottom-1)/(2*h));
  }
  icon.style.setProperty('--art-shift',offsets.get(src));
 },true);
}
setupDeckArt($('mine'));
function setupDeckTreasureTip(root,poolFor=()=>poolState){
 const tip=document.createElement('div');
 tip.id=root.id==='mine'?'deckTreasureTip':root.id+'TreasureTip';tip.hidden=true;tip.setAttribute('role','tooltip');
 tip.style.cssText='position:fixed;z-index:1000;pointer-events:none;box-sizing:border-box;width:min(340px,calc(100vw - 16px));padding:12px 15px;background:#1b2524fa;color:#fff8e9;border:1px solid #a18a5b;border-radius:8px;box-shadow:0 6px 24px #0004;font-size:14px;line-height:1.65;overflow-wrap:anywhere;white-space:pre-line';
 document.body.append(tip);
 let active=null;
 function hide(){
  if(!active)return;
  active.removeAttribute('aria-describedby');active=null;tip.hidden=true;
 }
 function show(e){
  const el=e.target.closest('[data-deck-item],[data-deck-innate]');
  if(!el||active===el||e.pointerType==='touch')return;
  hide();
  const {name,level,meta,chance,text,promotion}=deckTreasureInfo(el,poolFor(el));
  if(chance!=null)meta.push(`发动概率 ${chance}%`);
  tip.innerHTML=`<strong style="color:#ffe1a2;font-size:16px">${esc(name)}${level?' · '+level+' 级':''}</strong><div style="color:#bcd9ce;margin:2px 0 6px">${esc(meta.filter(Boolean).join(' · '))}</div>${text?effect(text):'暂无效果说明'}`;
  if(promotion)tip.insertAdjacentHTML('beforeend',`<div class="promotionNote">${esc(promotion)}</div>`);
  active=el;el.setAttribute('aria-describedby',tip.id);tip.hidden=false;
  const r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
  tip.style.left=Math.max(8,Math.min(r.left+(r.width-w)/2,innerWidth-w-8))+'px';
  tip.style.top=Math.max(8,r.bottom+8+h<=innerHeight-8?r.bottom+8:r.top-h-8)+'px';
 }
 function leave(e){if(active&&!active.contains(e.relatedTarget))hide()}
 root.addEventListener('pointerover',show);root.addEventListener('pointerout',leave);
 root.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))show(e)});
 root.addEventListener('focusout',leave);
 document.addEventListener('pointerdown',hide,true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='Enter')hide()},true);
 document.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);window.addEventListener('blur',hide);
}
setupDeckTreasureTip($('mine'));
function changeTactic(field){
 const id=+field.dataset.tacticHero,i=+field.dataset.wearSkill;
 if(field.disabled||peakLevel()<skillUnlock[i])return false;
 const slots=[...(poolState.tacticSlots[id]||[null,null,null])];
 slots[i]=Number(field.value)||null;
 return saveChanges('tacticSlots',{[id]:slots});
}
// Keep the slot's saved ID separate from the text being searched.
function setupTacticSearch(root){
 let active=null;
 function close(){
  if(!active)return;
  const {input,menu}=active;active=null;
  if(menu.isConnected&&menu.hidePopover&&!menu.hidden)menu.hidePopover();
  menu.hidden=true;menu.replaceChildren();input.value=input.defaultValue;
  input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
 }
 function position(){
  if(!active)return;
  const {input,menu}=active,r=input.getBoundingClientRect();
  if(!input.isConnected||!r.width||r.bottom<0||r.top>innerHeight)return close();
  const width=Math.min(Math.max(r.width,230),innerWidth-16),below=innerHeight-r.bottom-10,above=r.top-10;
  const up=below<210&&above>below;
  Object.assign(menu.style,{width:width+'px',left:Math.max(8,Math.min(r.left,innerWidth-width-8))+'px',top:up?'auto':r.bottom+4+'px',bottom:up?innerHeight-r.top+4+'px':'auto',maxHeight:Math.min(280,Math.max(40,up?above:below))+'px'});
 }
 function highlight(index){
  const {input,menu,rows}=active;
  input.removeAttribute('aria-activedescendant');
  if(!rows.length)return;
  active.index=(index+rows.length)%rows.length;
  const row=menu.children[active.index];
  menu.querySelector('.active')?.classList.remove('active');row.classList.add('active');
  input.setAttribute('aria-activedescendant',row.id);
  if(row.offsetTop<menu.scrollTop)menu.scrollTop=row.offsetTop;
  else if(row.offsetTop+row.offsetHeight>menu.scrollTop+menu.clientHeight)menu.scrollTop=row.offsetTop+row.offsetHeight-menu.clientHeight;
 }
 function show(input,query=''){
  if(input.disabled)return;
  if(active?.input!==input){
   close();
   const wrap=input.closest('.tacticCombo');
   active={input,field:wrap.querySelector('select'),menu:wrap.querySelector('.tacticMenu')};
  }
  const {field,menu}=active,q=query.trim();
  const options=[...field.options];
  const rows=active.rows=q?options.filter(o=>fuzzyMatch(o.textContent,q)).concat(options.filter(o=>!fuzzyMatch(o.textContent,q)&&fuzzyMatch(o.title,q))):options;
  menu.innerHTML=rows.map((o,i)=>`<span role="option" id="${menu.id}-${i}" data-choice="${i}" aria-selected="${o.selected}" title="${esc(o.title)}">${esc(o.textContent)}</span>`).join('')||'<span class="tacticEmpty">没有匹配的战法</span>';
  if(menu.hidden){menu.hidden=false;menu.showPopover?.();input.setAttribute('aria-expanded','true')}
  position();if(active)highlight(q?0:Math.max(0,rows.findIndex(o=>o.selected)));
 }
 function choose(index){
  const {field,rows,input}=active,option=rows[index];if(!option)return;
  close();if(option.selected)return;
  field.value=option.value;
  input.value=input.defaultValue=byTactic.get(+option.value)?.name||'';
  field.dispatchEvent(new Event('change',{bubbles:true}));
 }
 root.addEventListener('focusin',e=>{
  if(!e.target.matches('.tacticCombo input'))return;
  show(e.target);e.target.select();
 });
 root.addEventListener('focusout',e=>{if(active?.input===e.target)close()});
 root.addEventListener('mousedown',e=>{if(e.target.closest('.tacticMenu'))e.preventDefault()});
 root.addEventListener('click',e=>{
  const choice=e.target.closest('[data-choice]');
  if(active&&choice&&active.menu.contains(choice)){e.preventDefault();choose(+choice.dataset.choice);return}
  if(e.target.matches('.tacticCombo input')&&!e.target.disabled){
   if(active?.input!==e.target)show(e.target);
   if(e.target.value===e.target.defaultValue)e.target.select();
  }
 });
 root.addEventListener('input',e=>{if(e.target.matches('.tacticCombo input'))show(e.target,e.target.value)});
 root.addEventListener('keydown',e=>{
  if(!e.target.matches('.tacticCombo input')||e.isComposing||e.keyCode===229)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();if(active?.input!==e.target)show(e.target);
   else highlight(active.index+(e.key==='ArrowDown'?1:-1));
  }else if(active?.input===e.target&&['Enter','Escape'].includes(e.key)){
   e.preventDefault();e.stopPropagation();if(e.key==='Escape')close();else choose(active.index);
  }
 });
 window.addEventListener('resize',position);
 document.addEventListener('scroll',e=>{if(active&&e.target!==active.menu)position()},true);
}
$('wearSkillFields').onchange=e=>{
 if(wearing.draft||!e.target.matches('[data-wear-skill]')||!changeTactic(e.target))return;
 const id=wearing.id;renderWear();$('wearChoices').scrollTop=0;
 writeQueue.then(()=>{if($('wearDialog').open&&wearing.id===id)renderWear()});
};
setupTacticSearch($('wearSkillFields'));
$('onlyRecommended').onchange=()=>{renderWear();$('wearChoices').scrollTop=0};
// Only materialize an item's values in the draft when it is edited or equipped.
function wearPool(draft){
 if(!draft)return poolState;
 const pool=draft.team.config;
 if(draft.away){
  const items={...pool.items};
  for(const t of treasures)items[t.id]??=10;
  return {...pool,items};
 }
 const items={...poolState.items,...pool.items},treasureQuality={...poolState.treasureQuality},treasureStars={...poolState.treasureStars};
 for(const id of Object.keys(pool.items)){
  treasureQuality[id]=pool.treasureQuality[id];treasureStars['i'+id]=pool.treasureStars['i'+id]||0;
 }
 return {...pool,items,treasureQuality,treasureStars};
}
function initDraftItem(pool,id,away){
 if(!id||pool.items[id])return;
 if(away){pool.items[id]=10;return}
 pool.items[id]=poolState.items[id]||10;
 pool.treasureQuality[id]=poolState.treasureQuality?.[id];
 pool.treasureStars['i'+id]=poolState.treasureStars?.['i'+id]||0;
}
function editDraftField(draft,field){
 const pool=draft.team.config;
 const d=field.dataset,v=+field.value;
 const item=d.treasureQuality||d.level||d.treasureStars?.slice(1);
 if(item)initDraftItem(pool,item,draft.away);
 if(d.treasureQuality){pool.treasureQuality[item]=v;delete pool.treasureStars['i'+item]}
 else if(d.treasureStars)pool.treasureStars[d.treasureStars]=v;
 else if(d.level)pool.items[item]=v;
 else if(d.innateLevel){const id=+d.innateLevel;pool.training[id]={...training(byHero.get(id),pool),innateLevel:v}}
 else if(d.wearSkill!==undefined)(pool.tacticSlots[d.tacticHero]??=[null,null,null])[+d.wearSkill]=v||null;
 else return false;
 return true;
}
function rankedTreasures(id,query,pool=poolState){
 const {list,tags,source}=recommendFor(id,pool),rank=new Map();
 list.forEach((sid,i)=>{if(!rank.has(sid))rank.set(sid,i)});
 const entries=[];
 for(const t of treasures){
  const level=pool.items[t.id];if(!level)continue;
  const cfg=armyRules.treasureRules.items[t.id],owner=wornBy(t.id,pool);
  const recommended=rank.has(t.id),tag=tags.indexOf(cfg.category);
  const score=[+recommended,owner?-1:0,Number(owner?.hero===id),recommended?-rank.get(t.id):0,tag<0?-99:-tag,level,treasureQuality(t.id,pool),-cfg.order];
  entries.push({t,score,recommended});
 }
 entries.sort((a,b)=>{for(let i=0;i<a.score.length;i++){const delta=b.score[i]-a.score[i];if(delta)return delta}return a.t.id-b.t.id});
 const hits=entries.filter(x=>x.recommended).length;
 $('wearSource').textContent=`${source} · ${pool===poolState?'已有':'可选'} ${hits}/${rank.size} 件`;
 return entries.filter(({t,recommended})=>(!$('onlyRecommended').checked||recommended)&&[t.name,personalTreasureLevel(t.id,pool.items[t.id],pool).effect].some(x=>x.includes(query)));
}
function renderWear(){
 const {id,index,draft}=wearing,h=byHero.get(id),pool=wearPool(draft),pair=gearPair(id,pool);
 $('wearTitle').textContent=`${draft?draft.title+' · ':''}${h.name} · 自由宝物 ${index+1}`;
 $('wearInnate').innerHTML=deckInnate(h,innateLevelField(h,pool));
 $('wearCurrent').innerHTML=gearSlots(id,false,true,pool);
 $('wearCurrent').querySelector(`[data-index="${index}"]`).ariaPressed='true';
 $('wearOff').disabled=!pair[index];
 const query=$('wearSearch').value.trim();
 $('wearSkillFields').innerHTML=tacticFields(h,false,pool);
 const rows=rankedTreasures(id,query,pool);
 $('wearInfo').textContent=(peakLevel(pool)<(index?20:5)?`当前槽位为预配，最高队伍达到 ${index?20:5} 级后解锁。`:'点击宝物即可佩戴。')+(draft?'仅修改当前演练队伍。':'修改等级会自动同步到宝物库。');
 $('wearChoices').innerHTML=rows.map(({t,recommended})=>{
  const n=pool.items[t.id],lv=personalTreasureLevel(t.id,n,pool),owner=wornBy(t.id,pool),same=pair[index]===t.id;
  const action=same?'已佩戴':owner?.hero===id?'交换槽位':owner?`从${byHero.get(owner.hero)?.name||'其他武将'}调入`:'佩戴';
  return `<div class="wearChoiceRow">${img(t.icon,t.name,'wearIcon')}<div class="wearDetails"><div class="wearName"><strong>${esc(t.name)}</strong>${wearLevel(t,pool)}${recommended?'<em class="wearRecommended">推荐</em>':''}</div><small>${esc(t.type)} · ${lv.chance}%</small><div>${effect(lv.effect)}</div></div><button type="button" class="wearAction" data-equip="${t.id}" aria-label="${esc(action+' · '+t.name)}" ${same?'disabled':''}>${esc(action)}</button></div>`;
 }).join('')||`<p>${query?'没有匹配的宝物。':$('onlyRecommended').checked?'暂无可选的推荐宝物，取消「只看推荐」可查看其他宝物。':'个人宝物库为空，请先在「宝物库」点击「加入我的」。'}</p>`;
}
$('wearDialog').addEventListener('change',e=>{
 const field=e.target;
 if(wearing.draft){
  const {draft}=wearing;
  if(!editDraftField(draft,field))return;
  const top=field.dataset.wearSkill!==undefined?0:$('wearChoices').scrollTop;
  draft.commit();renderWear();$('wearChoices').scrollTop=top;return;
 }
 if(field.matches('[data-treasure-quality]'))return changeTreasureQuality(field);
 if(field.matches('[data-treasure-stars]'))return changeTreasureStars(field);
 if(field.matches('[data-innate-level]'))return changeInnateLevel(field);
 if(!field.matches('.wearLevel select[data-level]'))return;
 const item=+field.dataset.level,level=+field.value,previous=poolState.items[item];
 if(!previous||previous===level)return;
 const area=field.closest('#wearCurrent,#wearChoices'),top=$('wearChoices').scrollTop;
 if(!saveChanges('items',{[item]:level})){field.value=previous;return}
 function refresh(){
  if($('trainingBox').open)$('trainingGear').innerHTML=gearSlots(editor.h.id);
  if($('wearDialog').open)renderWear();
 }
 refresh();
 $('wearChoices').scrollTop=top;
 const updated=area.querySelector(`select[data-level="${item}"]`);
 updated?.focus({preventScroll:true});
 if(area.id==='wearChoices')updated?.scrollIntoView({block:'nearest'});
 const pending=writeQueue;
 pending.then(()=>{if(pending===writeQueue&&poolState.items[item]!==level)refresh()});
});
function openWear(id,index,draft=null){
 if(!$('wearDialog').open||wearing?.id!==id){$('onlyRecommended').checked=false;$('wearSkills').open=false}
 wearing={id,index,draft};$('wearSearch').value='';$('wearSearch').setAttribute('aria-label',draft?.away?'搜索全部宝物':'搜索个人宝物');renderWear();
 if(!$('wearDialog').open)$('wearDialog').showModal();
 $('wearChoices').scrollTop=0;
}
function saveWear(changes,draft=null){
 if(draft){
  const pool=draft.team.config;
  for(const pair of Object.values(changes))for(const item of pair)initDraftItem(pool,item,draft.away);
  Object.assign(pool.equipment,changes);draft.commit();$('wearDialog').close();return;
 }
 if(!saveChanges('equipment',changes))return;
 if($('trainingBox').open)$('trainingGear').innerHTML=gearSlots(editor.h.id);
 if($('wearDialog').open)$('wearDialog').close();
}
function wearItem(item){
 const {id,index,draft}=wearing,pool=draft?.team.config||poolState,pair=[...gearPair(id,pool)],changes={};
 if(item===pair[index])return;
 const previous=item&&wornBy(item,pool);
 if(previous?.hero===id){saveWear({[id]:pair.reverse()},draft);return}
 if(previous){
  if(!confirm(`将「${byItem.get(item).name}」从${byHero.get(previous.hero).name}转给${byHero.get(id).name}？`))return;
  const other=[...gearPair(previous.hero,pool)];other[previous.slot]=null;changes[previous.hero]=other;
 }
 pair[index]=item;changes[id]=pair;saveWear(changes,draft);
}
$('wearClose').onclick=()=>$('wearDialog').close();$('wearSearch').oninput=renderWear;
$('wearOff').onclick=()=>wearItem(null);
$('wearChoices').onclick=e=>{const btn=e.target.closest('[data-equip]');if(btn)wearItem(+btn.dataset.equip)};
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-wear],[data-flip]');if(!btn||btn.closest('#drill'))return;
 e.stopPropagation();
 const draft=btn.closest('#wearDialog')?wearing?.draft:null;
 if(btn.dataset.wear)openWear(+btn.dataset.wear,+btn.dataset.index,draft);
 else saveWear({[btn.dataset.flip]:[...gearPair(btn.dataset.flip,draft?.team.config)].reverse()},draft);
},true);
function renderPool(){
 if(kitKinds[poolKind])return renderKitLibrary();
 const hero=poolKind==='heroes',list=visibleEntries();
 for(const id of selected)if(!poolState[poolKind][id])selected.delete(id);
 $('poolRows').innerHTML=list.map(t=>{
  const n=poolState[poolKind][t.id],lv=hero?null:personalTreasureLevel(t.id,n);
  const build=hero?training(t):null,q=hero?trainedQuality(t):null;
  const meta=hero?`${t.camp} · ${q.grade} ${build.stars} 星 · ${q.cost} 御`:`${t.type} · ${t.category} · ${lv.chance}%`;
  const title=`${img(hero?t.face:t.icon,t.name,hero?'heroPic':'itemPic')}<span><strong>${esc(t.name)}</strong><small>${meta}</small></span>`;
  const pick=`<button type="button" class="pickLabel" data-pick="${t.id}" aria-label="选择${esc(t.name)}" hidden></button>`;
  if(hero)return `<article class="personalCard trained" data-owned="${t.id}"><div class="poolHead"><button class="personalTitle" data-open="${t.id}">${title}</button><button class="trainLink" data-open="${t.id}">${teamOf(t.id)<0?'星阶':`加点 ${budget(t,build)-spent(build)}`}</button></div><p>${t.tags.join(' · ')}　${t.arms.map(i=>armName[i]).join(' / ')}</p><label class="assignment">编队<select data-assign="${t.id}" aria-label="${t.name}所在队伍">${teamOptions(teamOf(t.id))}</select></label><div class="trainFoot"><button data-profile="${t.id}">查看资料</button>${pick}<button data-remove="${t.id}">移除</button></div></article>`;
  return `<article class="personalCard" data-owned="${t.id}"><div class="poolHead"><div class="personalTitle">${title}</div>${pick}</div><p>${effect(lv.effect)}</p><div class="poolActions"><span class="wearName">宝物 ${wearLevel(t)}</span><button data-remove="${t.id}">移除</button></div></article>`;
 }).join('');
 for(const card of $('poolRows').querySelectorAll('[data-owned]')){
  const id=+card.dataset.owned;
  if(hero)card.querySelector('.trainFoot').insertAdjacentHTML('beforebegin',gearSlots(id)+kitRow(id));
  else{
   card.querySelector('.personalTitle').dataset.dragTreasure=String(id);
   const owner=wornBy(id);
   if(owner)card.querySelector('.poolHead').insertAdjacentHTML('afterend',`<button class="wearOwner" data-wear="${owner.hero}" data-index="${owner.slot}">${byHero.get(owner.hero).name} · 自由宝物 ${owner.slot+1}</button>`);
  }
 }
 $('poolHint').textContent=list.length?'':$('poolQuery').value?'没有匹配的收藏。':hero?'还没有武将，点击「从武将名册添加」开始选择。':'还没有宝物，点击「从宝物库添加」开始选择。';
 updateChecked();
}
$('poolRows').onchange=e=>{
 if(e.target.matches('[data-treasure-quality]'))return changeTreasureQuality(e.target);
 if(e.target.matches('[data-treasure-stars]'))return changeTreasureStars(e.target);
 if(e.target.dataset.assign)return assignHeroes([+e.target.dataset.assign],+e.target.value);
 const {level}=e.target.dataset;
 if(level&&checkLevel(e.target)&&+e.target.value!==poolState[poolKind][level])saveChanges(poolKind,{[level]:+e.target.value});
};
$('poolRows').onclick=e=>{
 const btn=e.target.closest('button');const card=e.target.closest('.trained');
 if(e.altKey&&card&&!e.target.closest('input,.levelPad,[data-profile],[data-remove]')){
  e.preventDefault();
  selected.add(Number(card.dataset.owned));
  updateChecked();
  return;
 }
 if(btn?.dataset.pick){
  const id=+btn.dataset.pick;
  if(selected.has(id))selected.delete(id);else selected.add(id);
  updateChecked();return;
 }
 if(btn?.dataset.profile)return openProfile(byHero.get(+btn.dataset.profile));
 if(btn?.dataset.remove)return saveChanges(poolKind,{[btn.dataset.remove]:null});
 if(card&&!e.target.closest('input,select,label,.levelPad,.trainFoot'))openTraining(byHero.get(+card.dataset.owned),card);
};
$('poolQuery').oninput=()=>{selected.clear();renderPool()};
$('poolCheck').onclick=()=>{for(const t of visibleEntries())selected.add(t.id);updateChecked()};
$('clearPicked').onclick=()=>{selected.clear();updateChecked()};
$('applyLevel').onclick=()=>{if(poolKind==='heroes')return assignHeroes([...selected],+$('batchLevel').value);const changes=Object.fromEntries([...selected].map(id=>[id,+$('batchLevel').value]));selected.clear();saveChanges(poolKind,changes)};
const ownershipChange=$('ownership').onchange;
$('ownership').onchange=()=>{if($('ownership').value==='owned'&&!permitted())$('ownership').value='';ownershipChange()};
$('sendCode').onclick=async()=>{
 if(!$('userName').reportValidity())return;
 $('sendCode').disabled=true;$('authMsg').textContent='正在发送…';
 try{await authRequest('send-code',{email:$('userName').value.trim()});$('authMsg').textContent='验证码已发送，10 分钟内有效。'}
 catch(err){$('authMsg').textContent=err.message}finally{$('sendCode').disabled=false}
};
function loadPanelScript(src){
 return new Promise(resolve=>{
  const script=document.createElement('script');script.src=src;
  script.onload=script.onerror=()=>resolve();document.body.append(script);
 });
}
const settingsReady=isAdmin?loadPanelScript('/settings.js'):Promise.resolve();
const teamsReady=playerName?loadPanelScript('/team-ai.js'):Promise.resolve();
const drillTab=document.createElement('button');drillTab.id='drillTab';drillTab.textContent='对战演练';drillTab.ariaPressed='false';mineTab.before(drillTab);
const reportsTab=document.createElement('button');reportsTab.id='reportsTab';reportsTab.textContent='战报采集';reportsTab.ariaPressed='false';drillTab.after(reportsTab);
reportsTab.insertAdjacentHTML('afterend','<button type="button" id="temporaryTab" aria-haspopup="dialog">临时队伍库</button>');
const drillRoute=()=>['#drill','#reports','#drill-ai','#drill-history'].includes(location.hash);
let drillReady,realReady,drillVisit=0,drillMounted=false;
async function temporaryLibrary(){
 if(!permitted())throw Error('请先登录。');
 drillReady??=loadPanelScript('/drill.js');await drillReady;
 if(!window.temporarySquads){drillReady=null;throw Error('临时配队库未加载，请刷新后重试。')}
 return window.temporarySquads;
}
function hideDrill(){
 drillVisit++;drillMounted=false;drillTab.ariaPressed=reportsTab.ariaPressed='false';
 if($('drill'))$('drill').hidden=true;
 if($('realReports'))$('realReports').hidden=true;
 window.pauseRealReports?.();
 if(drillRoute())history.replaceState(null,'',location.pathname+location.search);
}
async function openBattlePage(reports){
 if(!permitted())return;
 const visit=++drillVisit;
 window.hideSettingsPage?.();
 if(editing)originalEdit();
 $('mine').hidden=$('roster').hidden=$('library').hidden=true;
 for(const key of ['heroTab','tacticTab','itemTab','mineTab'])$(key).ariaPressed='false';
 drillTab.ariaPressed=String(!reports);reportsTab.ariaPressed=String(reports);
 history.replaceState(null,'',location.pathname+location.search+(reports?'#reports':'#drill'));
 if(!reports&&$('realReports')&&!$('realReports').hidden){$('realReports').hidden=true;window.pauseRealReports?.()}
 if(reports&&$('drill'))$('drill').hidden=true;
 // Both pages use the simulation engine. Each module loads its own stylesheet.
 drillReady??=loadPanelScript('/drill.js');await drillReady;
 if(visit!==drillVisit)return;
 if(!window.showDrill){drillReady=null;goLibrary('hero');notice('演练模块读取失败，请刷新重试。',true);return}
 window.scrollTo(0,0);
 if(reports){
  realReady??=loadPanelScript('/real-reports.js');await realReady;
  if(visit!==drillVisit)return;
  if(!window.showRealReports||!$('realReports')){realReady=null;notice('战报采集模块读取失败，请刷新重试。',true);return openDrill()}
  if($('realReports').hidden)await window.showRealReports();
 }else if(drillMounted){
  // Calling showDrill again would clear the result and exit comparison mode.
  $('drill').hidden=false;
 }else{
  window.showDrill();drillMounted=true;
 }
}
function openDrill(){return openBattlePage(false)}
function openReal(){return openBattlePage(true)}
drillTab.onclick=openDrill;reportsTab.onclick=openReal;
async function openBattleLink(){
 if(location.hash==='#reports')return openReal();
 if(location.hash==='#drill')return openDrill();
 // Bookmarks for the former drill subpages now open the original dialogs.
 if(!permitted())return;
 const button=location.hash==='#drill-ai'?'teamAI':'myPlans';
 openMine('heroes');
 const visit=drillVisit;await teamsReady;
 if(visit!==drillVisit)return;
 if($(button))return $(button).onclick();
 notice('配将模块加载失败，请刷新重试。',true);
}
$('mine').addEventListener('click',async e=>{
 const button=e.target.closest('[data-compare-team]');
 if(!button||button.disabled)return;
 const index=Number(button.dataset.compareTeam);
 await writeQueue;
 if(!poolState.teams[index]?.members.some(Boolean))return;
 await openDrill();
 if(drillTab.ariaPressed==='true')window.compareFromList?.(index);
});
if(playerName)loadPanelScript('/kit-scan.js');
$('selectionHint').textContent='单击切换已有武将，或按住鼠标左键拖框添加多名武将。按住 Alt 框选可移除，完成后进入武将池。';
$('itemTools').querySelector('small').textContent='拖框可批量加入宝物，按住 Alt 框选可移除。也可以逐件点击加入。';
$('poolHint').insertAdjacentHTML('beforebegin','<p class="boxHelp">拖动框选后可批量设置等级。Alt + 单击武将追加选择，Alt + 拖动取消框内选择。</p>');
function marquee(root,selector,kind){
 const band=$('rubberBand');
 let drag=null,frame=0,holdTimer;
 document.querySelector('nav').addEventListener('click',clear);
 root.addEventListener('touchmove',e=>{
  if(e.touches.length!==1){clear();return}
  if(drag?.held&&e.cancelable)e.preventDefault();
 },{passive:false});
 root.addEventListener('contextmenu',e=>{if(drag?.touch)e.preventDefault()});
 root.addEventListener('dragstart',e=>{if(kind!=='items'||tab==='item')e.preventDefault()});
 function clear(){
  if(!drag)return;
  clearTimeout(holdTimer);cancelAnimationFrame(frame);frame=0;
  for(const card of root.querySelectorAll('.inBox'))card.classList.remove('inBox');
  band.hidden=true;document.body.classList.remove('boxing');drag=null;
 }
 function paint(){
  const x=drag.startX-scrollX,y=drag.startY-scrollY;
  const left=Math.min(x,drag.x),top=Math.min(y,drag.y),right=Math.max(x,drag.x),bottom=Math.max(y,drag.y);
  band.hidden=false;band.classList.toggle('removing',drag.remove);
  Object.assign(band.style,{left:left+'px',top:top+'px',width:Math.max(2,right-left)+'px',height:Math.max(2,bottom-top)+'px'});
  drag.ids=[];
  for(const card of root.querySelectorAll(selector)){
   const r=card.getBoundingClientRect();const inside=r.right>left&&r.left<right&&r.bottom>top&&r.top<bottom;
   card.classList.toggle('inBox',inside);
   if(inside)drag.ids.push(+(card.dataset.owned||card.dataset.id||card.querySelector('[data-item]').dataset.item));
  }
  band.dataset.count=(drag.remove?'取消 ':'选中 ')+drag.ids.length+' 项';
 }
 function scrollEdge(){
  frame=0;if(!drag?.started)return;
  const speed=drag.y<36?-13:drag.y>innerHeight-36?13:0;
  if(!speed)return;
  const prev=scrollY;window.scrollBy(0,speed);
  if(prev!==scrollY){paint();frame=requestAnimationFrame(scrollEdge)}
 }
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||kind==='items'&&tab!=='item'||kind==='mine'&&kitKinds[poolKind])return;
  if(e.target.closest('dialog,input,select,textarea,a,label,nav,header,.levelPad,.trainFoot,.trained .personalTitle,[data-drag-treasure],#peakTools,.wearRow,.wearOwner,.kitRow')||!root.getClientRects().length)return;
  if(!root.contains(e.target)&&(e.pointerType==='touch'||e.target.closest('button,.filters,.line,.poolTools')))return;
  const rect=root.getBoundingClientRect();
  if(e.clientY<rect.top-18||e.clientY>rect.bottom+18||e.clientX>=document.documentElement.clientWidth)return;
  if(!root.querySelector(selector))return;
  drag={id:e.pointerId,startX:e.pageX,startY:e.pageY,x:e.clientX,y:e.clientY,remove:e.altKey,started:false};
  if(e.pointerType==='touch'){
   drag.touch=true;
   holdTimer=setTimeout(()=>{
    if(!drag||drag.id!==e.pointerId)return;
    drag.held=true;drag.started=true;document.body.classList.add('boxing');paint();
   },330);
  }
 },true);
 function move(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(drag.touch&&!drag.held){
   if(Math.hypot(e.pageX-drag.startX,e.pageY-drag.startY)>7)clear();
   return;
  }
  if(!drag.started){
   if(Math.hypot(e.pageX-drag.startX,e.pageY-drag.startY)<5)return;
   drag.started=true;document.body.classList.add('boxing');
   if(e.type==='pointermove'&&root.isConnected)root.setPointerCapture(e.pointerId);
  }
  drag.x=e.clientX;drag.y=e.clientY;paint();
  if(!frame&&e.type==='pointermove')frame=requestAnimationFrame(scrollEdge);
 }
 window.addEventListener('pointermove',move,true);
 window.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  move(e);if(!drag?.started){clear();return}
  const {ids,remove}=drag;clear();
  // The synthetic click following a drag can target a freshly rendered card.
  const suppress=click=>{if(click.detail){click.preventDefault();click.stopImmediatePropagation()}};
  window.addEventListener('click',suppress,{capture:true,once:true});
  setTimeout(()=>window.removeEventListener('click',suppress,true),e.pointerType==='touch'?120:0);
  if(!ids.length||!permitted())return;
  if(kind==='mine'){
   for(const id of ids)if(remove)selected.delete(id);else selected.add(id);
   renderPool();return;
  }
  if(kind==='heroes'&&!editing)originalEdit();
  const changes={};for(const id of ids)if(remove?!!poolState[kind][id]:!poolState[kind][id])changes[id]=remove?null:1;
  if(!Object.keys(changes).length){notice(remove?'框内没有已收藏的条目':'框内条目已全部收藏');return}
  saveChanges(kind,changes);
 },true);
 window.addEventListener('pointercancel',clear);window.addEventListener('blur',clear);
 window.addEventListener('keydown',e=>{if(e.key==='Escape')clear()});
}
const kitKinds={weapon:'战具',mount:'坐骑'},kitGrades=['','','蓝','紫','橙','红'];
const kitStats=['武力','智力','统率','先攻','攻城'];
function kitRow(id,compact=false,pool=poolState,allowScan=true){
 const label=esc(`${byHero.get(+id).name} · 从图片导入战具和坐骑`);
 // Lucide image-up, ISC license in kit-scan.css.
 const scan=compact&&allowScan?`<button type="button" data-scan-kit="${id}" aria-label="${label}" title="${label}"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21"/><path d="m14 19.5 3-3 3 3"/><path d="M17 22v-5.5"/><circle cx="9" cy="9" r="2"/></svg></button>`:'';
 return `<div class="kitRow${compact?' kitCompact':''}">${Object.entries(kitKinds).map(([kind,title])=>{
  const worn=pool.heroKit?.[id]?.[kind],item=heroGear.items[worn?.id];
  const summary=worn?Object.entries(worn.stats).map(([k,v])=>`${esc(k)} +${(v/100).toFixed(2)}`).join(' · '):'';
  const effects=(worn?.skills||[]).filter(Boolean).map(s=>heroGear.skills[s].name).join('、');
  const detail=[item&&peakLevel(pool)<30?'预配':'',summary,esc(effects)].filter(Boolean).join(' · ');
  const label=title+' · '+(item?esc(item.name):'未穿戴')+(detail?' · '+detail:'');
  return `<button type="button" data-kit="${kind}" data-owner="${id}" title="${label}" aria-label="${label}">${item?img(item.icon,item.name,'kitIcon'):'<b>＋</b>'}<span>${item?esc(item.name):title}${compact?'':`<small>${item?title+(detail?' · '+detail:''):'点击选择'}</small>`}</span></button>`;
 }).join('')}${scan}</div>`;
}
function kitAmount(id,kind,attr,pool=poolState){return pool.heroKit?.[id]?.[kind]?.stats?.[attr]||0}
function refreshKit(){
 if(!$('trainingBox').open)return;
 $('trainBody').querySelector('.kitRow').outerHTML=kitRow(editor.h.id);drawTraining();
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="kitBox" aria-labelledby="kitTitle"><form id="kitForm">
 <div class="top"><h3 id="kitTitle"></h3><button type="button" id="kitCancel">取消</button></div>
 <div class="kitBody"><label for="kitSearch" id="kitLabel"></label><div class="kitCombo"><input id="kitSearch" type="search" autocomplete="off" aria-label="模糊搜索"><select id="kitItem" required></select></div><small id="kitMatch"></small><div id="kitInfo"></div>
 <div id="kitFields"></div><p id="kitMessage" role="status"></p>
 <details id="kitLibrary"><summary></summary><input type="search" id="kitQuery" placeholder="搜索技能名称或效果" aria-label="搜索装备技能"><div id="kitResults"></div></details></div>
  <div class="kitFoot"><button type="button" id="kitRemove">卸下</button><button class="primary" id="kitSave">保存</button></div></form></dialog>`);
 let kitOwner,kitKind,kitKey,editingKit=false,kitDraft=null;
 function kitEntries(kind){return Object.entries(poolState.kitLibrary||{}).filter(([,x])=>heroGear.items[x.piece.id]?.kind===kind)}
 function kitSummary(piece){return [...Object.entries(piece.stats).map(([k,n])=>`${k} +${(n/100).toFixed(2)}`),...piece.skills.filter(Boolean).map(id=>heroGear.skills[id].name)].join(' · ')}
 function kitOwnerName(x){return x.owner?byHero.get(+x.owner)?.name||'已佩戴':'闲置'}
 function fuzzyMatch(text,query){
  const target=text.toLowerCase().normalize('NFKC');let pos=0;
  for(const c of query.trim().toLowerCase().normalize('NFKC').replace(/\s/g,'')){
   pos=target.indexOf(c,pos);if(pos<0)return false;pos+=c.length;
  }
  return true;
 }
 function kitText(id,entry){
  const t=heroGear.items[id];
  return [itemLabel(id,t),t.genus||'',entry?kitSummary(entry.piece)+' '+kitOwnerName(entry):'',...(entry?entry.piece.skills:t.pools.flat()).filter(Boolean).map(n=>kitSkillLabel(n)+' '+heroGear.skills[n].desc)].join(' ');
 }
  function renderKitLibrary(){
  const list=kitEntries(poolKind).filter(([,x])=>fuzzyMatch(kitText(x.piece.id,x),$('poolQuery').value));
  $('poolRows').innerHTML=list.map(([key,x])=>{
   const p=x.piece,t=heroGear.items[p.id];
    return `<article class="personalCard kitCard"><div class="poolHead" data-drag-kit="${key}">${img(t.icon,t.name,'kitIcon')}<div><h3>${esc(t.name)}</h3><small>${esc(itemLabel(p.id,t))}</small></div><span class="kitState">${esc(kitOwnerName(x))}</span></div><p>${esc(kitSummary(p)||'暂无附加属性')}</p>${p.skills.filter(Boolean).map(n=>`<p><b>${esc(heroGear.skills[n].name)}</b> ${esc(heroGear.skills[n].desc)}</p>`).join('')}<div class="kitControls"><button data-modify="${key}">编辑</button>${x.owner?`<button data-detach="${key}">卸下</button>`:''}<button data-discard="${key}">删除</button></div></article>`;
  }).join('');
  $('poolHint').textContent=list.length?'':$('poolQuery').value?'没有匹配项。':`还没有${kitKinds[poolKind]}，可在这里添加，也可以从武将卡片配置。`;
 }
 $('poolRows').addEventListener('click',e=>{
  const b=e.target.closest('.kitCard button');if(!b)return;
  const {modify,detach,discard}=b.dataset;
  if(modify)return openKit(null,poolKind,modify);
  if(detach)return saveChanges('kitLibrary',{[detach]:{...poolState.kitLibrary[detach],owner:null}});
  if(discard){const x=poolState.kitLibrary[discard];if(confirm(`删除${heroGear.items[x.piece.id].name}？${x.owner?'将同时从'+kitOwnerName(x)+'身上卸下。':''}`))saveChanges('kitLibrary',{[discard]:null})}
 });
  function kitOptions(value='',refresh=false){
  const q=$('kitSearch').value,name=kitKinds[kitKind],select=$('kitItem');
  const saved=editingKit&&!kitDraft?kitEntries(kitKind).filter(([key])=>key===kitKey):[];
  // Only a saved instance has rolled traits. The catalog lists templates by name/grade.
  const models=editingKit?[]:Object.entries(heroGear.items).filter(([id,t])=>t.kind===kitKind&&(fuzzyMatch(itemLabel(id,t),q)||fuzzyMatch(kitGrades[t.quality]+'品'+t.name,q)));
  const group=(label,opts)=>opts.length?`<optgroup label="${label}">${opts.join('')}</optgroup>`:'';
  if(kitDraft&&editingKit){
   const piece=kitDraft.team.config.heroKit[kitOwner][kitKind];
   select.innerHTML=opt('','请选择'+name)+opt('draft',itemLabel(piece.id,heroGear.items[piece.id]));
  }else select.innerHTML=opt('','请选择'+name)+group('我的'+name+'库',saved.map(([k,x])=>opt('owned:'+k,[itemLabel(x.piece.id,heroGear.items[x.piece.id]),kitSummary(x.piece),kitOwnerName(x)].filter(Boolean).join(' · '))))+group('新增'+name,models.map(([id,t])=>opt(id,itemLabel(id,t))));
  const options=[...select.options].slice(1);
  const next=options.some(o=>o.value===value)?value:options.length===1?options[0].value:'';
  select.value=next;
  if(kitDraft)$('kitMatch').textContent=options.length?`${kitDraft.title} · 保存后自动穿戴，仅用于此队，不写入个人库。`:'没有匹配项，请换个关键词。';
  else $('kitMatch').textContent=editingKit?'修改会同步到当前佩戴者。':options.length?`匹配 ${options.length} 项 · ${kitOwner?'保存后自动穿戴并加入个人库。':'每次添加都会单独保存，同名可有不同属性。'}`:'没有匹配项，请换个关键词。';
  if(refresh||!value||value!==next||!$('kitFields').childElementCount)showKitItem();
 }
 $('kitSearch').oninput=()=>kitOptions($('kitItem').value);
 $('kitSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('kitItem').focus()}};
function itemLabel(id,item){
 const duplicate=Object.values(heroGear.items).filter(t=>t.name===item.name&&t.quality===item.quality).length>1;
 return `${item.name} · ${kitGrades[item.quality]||''}品${duplicate?' #'+id:''}`;
}
function traitLabels(){return kitKind==='mount'?['天赋','领悟']:['特技','特效']}
function kitSkillLabel(id){
 const skill=heroGear.skills[id];
 return skill.aliases?.length?`${skill.name}（${skill.aliases.join('、')}）`:skill.name;
}
function kitSkillGrade(id){
 const grade=kitGrades[heroGear.skills[id].quality];return grade?' · '+grade+'品':'';
}
function listKitSkills(){
 const q=$('kitQuery').value.trim(),all=new Map();
 for(const t of Object.values(heroGear.items))if(t.kind===kitKind)t.pools.forEach((pool,i)=>pool.forEach(s=>all.set(s,traitLabels()[i])));
 $('kitLibrary').querySelector('summary').textContent=`${kitKinds[kitKind]}技能图鉴 · ${all.size} 条`;
 $('kitResults').innerHTML=[...all].map(([id,tag])=>{
  const s=heroGear.skills[id],label=kitSkillLabel(id);if(![label,s.desc,tag].some(x=>x.includes(q)))return '';
  return `<article><strong>${esc(label)}</strong> <small>${tag}${kitSkillGrade(id)}</small><p>${esc(s.desc)}</p></article>`;
 }).join('')||'没有匹配的技能';
}
function selectedKit(){
 const value=$('kitItem').value;
 if(value==='draft')return kitDraft.team.config.heroKit[kitOwner][kitKind];
 return value.startsWith('owned:')?poolState.kitLibrary[value.slice(6)]?.piece:null;
}
function showKitItem(){
 const worn=selectedKit(),id=worn?.id||+$('kitItem').value,t=heroGear.items[id];
 $('kitSave').textContent=kitOwner?(worn?'保存修改':'新增并穿戴'):'保存'+kitKinds[kitKind];
 $('kitFields').innerHTML='';$('kitInfo').textContent='';$('kitMessage').textContent='';$('kitSave').disabled=!t;
 if(!t)return;
 const saved=worn?.id===id?worn:null,attrs=Object.entries(saved?.stats||{});
 $('kitInfo').innerHTML=`${img(t.icon,t.name,'kitIcon')}<div><strong>${esc(t.name)}</strong>${t.genus?' · '+esc(t.genus)+'系':''}<p>${esc(t.desc)}</p></div>`;
 $('kitFields').innerHTML=`<h4>基础属性</h4><small>按游戏面板填写，最多两条不同属性。只填实际拥有的数值。</small>`+['主属性','副属性'].map((title,i)=>`<div class="kitField"><label>${title}<select id="kitStat${i}">${opt('','无')}${kitStats.map(n=>opt(n,n)).join('')}</select></label><label>加成数值<input id="kitAmount${i}" type="number" min="0.01" max="9999.99" step="0.01" inputmode="decimal" placeholder="0.00" value="${attrs[i]?(attrs[i][1]/100).toFixed(2):''}"></label></div>`).join('')+
 `<h4>技能词条</h4>`+(t.pools.some(p=>p.length)?t.pools.map((pool,i)=>`<label>${traitLabels()[i]}<select id="kitSkill${i}">${opt('','无')}${pool.map(s=>opt(s,kitSkillLabel(s)+kitSkillGrade(s))).join('')}</select></label><p class="kitEffect" id="kitEffect${i}"></p>`).join(''):'<small>该战具没有可选技能词条。</small>');
 for(let i=0;i<2;i++){
  $('kitStat'+i).value=attrs[i]?.[0]||'';
  const skill=$('kitSkill'+i);if(!skill)continue;
  skill.value=String(saved?.skills[i]||'');skill.onchange=()=>{$('kitEffect'+i).textContent=heroGear.skills[skill.value]?.desc||''};skill.onchange();
 }
}
function openKit(id,kind,key=null,draft=null){
 kitDraft=draft;kitOwner=id;kitKind=kind;editingKit=!!key;
 kitKey=draft?draft.team.config.kitKeys[id]?.[kind]:key||kitEntries(kind).find(([,v])=>v.owner===String(id))?.[0];
 const title=kitKinds[kind];$('kitTitle').textContent=(id?byHero.get(id).name+' · ':'')+(editingKit?'编辑':'新增')+title;
 $('kitLabel').textContent='选择'+title;$('kitItem').setAttribute('aria-label','选择'+title);
 $('kitSearch').value='';$('kitSearch').placeholder=`搜索${title}名称或品质`;$('kitSearch').hidden=editingKit;$('kitItem').disabled=editingKit;
 $('kitRemove').hidden=true;$('kitQuery').value='';$('kitLibrary').open=false;
 kitOptions(editingKit?(draft?'draft':'owned:'+kitKey):'',true);listKitSkills();$('kitBox').showModal();$('kitBox').scrollTop=0;
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="kitPicker" aria-labelledby="kitPickTitle">
 <div class="top"><h3 id="kitPickTitle"></h3><button type="button" id="kitPickClose">关闭</button></div>
 <div class="kitSearchBar"><input id="kitPickSearch" type="search" aria-label="搜索个人库" placeholder="搜索名称、属性、词条或佩戴者"><button id="kitCreate" type="button" class="primary"></button></div>
 <small id="kitPickHint"></small><div id="kitPickList"></div>
 <div class="kitFoot" id="kitWornActions"><button id="kitTakeOff" type="button">卸下</button><button id="kitEditWorn" type="button">编辑当前物品</button></div>
</dialog>`);
function draftKitEntries(draft,kind){
 const pool=draft.team.config;
 const entries=new Map(draft.away?[]:kitEntries(kind).map(([key,x])=>[key,{piece:x.piece,owner:null}]));
 for(const [key,piece] of Object.entries(pool.customKits||{})){
  if(heroGear.items[piece.id]?.kind===kind)entries.set(key,{piece,owner:null,custom:true});
 }
 for(const [owner,keys] of Object.entries(pool.kitKeys)){
  const key=keys[kind],piece=pool.heroKit[owner]?.[kind];
  if(key&&piece)entries.set(key,{piece,owner,custom:!!pool.customKits?.[key]});
 }
 return [...entries];
}
function equipDraftKit(draft,id,kind,piece,key=null,edit=false,commit=true){
 const pool=draft.team.config,keys=pool.kitKeys[id]??={},gear=pool.heroKit[id]??={};
 if(piece&&!key){
  // Editing a personal item creates a local copy instead of mutating the library.
  const custom=pool.customKits??={};
  key=edit&&custom[keys[kind]]?keys[kind]:'drill-'+crypto.randomUUID();
  custom[key]=structuredClone(piece);
 }
 if(key)for(const [owner,worn] of Object.entries(pool.kitKeys)){
  if(+owner===id||worn[kind]!==key)continue;
  worn[kind]=keys[kind];pool.heroKit[owner][kind]=gear[kind];break;
 }
 keys[kind]=key;gear[kind]=piece?structuredClone(piece):null;
 if(commit)draft.commit();
}
function drawKitPicker(){
 const title=kitKinds[kitKind],q=$('kitPickSearch').value.trim();
 const pool=kitDraft?.team.config;
 const entries=pool?draftKitEntries(kitDraft,kitKind):kitEntries(kitKind);
 const list=entries.filter(([,entry])=>fuzzyMatch(kitText(entry.piece.id,entry),q));
 const priority=([key,x])=>key===kitKey?0:x.custom?1:x.owner?3:2;
 list.sort((a,b)=>priority(a)-priority(b));
 $('kitPickHint').textContent=`${kitDraft?.title||'我的'}${title}库 · ${list.length} 件${peakLevel(pool)<30?' · 最高队伍 30 级后生效':''}`;
 $('kitPickList').innerHTML=list.map(([key,x])=>{
  const p=x.piece,t=heroGear.items[p.id],worn=key===kitKey;
  const action=worn?'已穿戴':x.owner?'调入':'穿戴';
  const traits=p.skills.filter(Boolean).map(s=>`<small>${esc(heroGear.skills[s].name)} · ${esc(heroGear.skills[s].desc)}</small>`).join('');
  const stats=Object.entries(p.stats).map(([k,v])=>`${esc(k)} +${(v/100).toFixed(2)}`).join('　');
  return `<button type="button" class="kitChoice" data-choose-kit="${esc(key)}" ${worn?'disabled':''}>${img(t.icon,t.name,'kitIcon')}<span><strong>${esc(t.name)}</strong> <small>${kitGrades[t.quality]}品 · ${x.custom?'演练专用 · ':''}${esc(kitOwnerName(x))}</small><span>${stats||'未填写属性'}</span>${traits}</span><b>${action}</b></button>`;
 }).join('')||`<p>${q?'没有匹配的物品，请更换关键词。':kitDraft?.away?`点击「新增${title}」可为当前敌队直接创建并穿戴。`:kitDraft?`请先在「我的」中添加${title}。`:`还没有${title}，点击「新增${title}」即可入库并穿戴。`}</p>`;
 $('kitPickList').scrollTop=0;
}
function chooseKit(id,kind,draft=null){
 kitDraft=draft;kitOwner=id;kitKind=kind;editingKit=false;
 kitKey=draft?draft.team.config.kitKeys[id]?.[kind]:kitEntries(kind).find(([,x])=>x.owner===String(id))?.[0];
 $('kitPickTitle').textContent=byHero.get(id).name+' · 选择'+kitKinds[kind];
 $('kitCreate').textContent='＋ 新增'+kitKinds[kind];$('kitPickSearch').value='';
 $('kitPickSearch').setAttribute('aria-label',draft?.away?'搜索本队'+kitKinds[kind]+'库':'搜索个人库');
 $('kitCreate').hidden=$('kitEditWorn').hidden=!!draft&&!draft.away;
 $('kitWornActions').hidden=draft?!draft.team.config.heroKit[id]?.[kind]:!kitKey;drawKitPicker();$('kitPicker').showModal();
}
$('kitPickClose').onclick=()=>$('kitPicker').close();
$('kitPickSearch').oninput=drawKitPicker;
$('kitCreate').onclick=()=>openKit(kitOwner,kitKind,null,kitDraft);
$('kitEditWorn').onclick=()=>openKit(kitOwner,kitKind,kitDraft?'draft':kitKey,kitDraft);
$('kitTakeOff').onclick=()=>storeKit(null,null,kitDraft);
$('kitPickList').onclick=e=>{
 const key=e.target.closest('[data-choose-kit]')?.dataset.chooseKit;
 if(!key||key===kitKey)return;
 const x=kitDraft?draftKitEntries(kitDraft,kitKind).find(([k])=>k===key)?.[1]:poolState.kitLibrary[key];
 if(x)storeKit(x.piece,key,kitDraft);
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-kit]');if(!b||b.closest('#drill'))return;e.stopPropagation();chooseKit(+b.dataset.owner,b.dataset.kit)},true);
$('kitItem').onchange=showKitItem;$('kitQuery').oninput=listKitSkills;$('kitCancel').onclick=()=>$('kitBox').close();
function storeKit(piece,selectedKey=null,draft=null){
 if(draft){
  equipDraftKit(draft,kitOwner,kitKind,piece,selectedKey,editingKit);
  if($('kitBox').open)$('kitBox').close();
  $('kitPicker').close();return;
 }
 const key=selectedKey||(editingKit&&piece?kitKey:crypto.randomUUID());
 const current=poolState.kitLibrary[key],changes={};
 if(piece&&kitOwner&&current?.owner&&current.owner!==String(kitOwner)&&!confirm(`将${heroGear.items[piece.id].name}从${kitOwnerName(current)}转给${byHero.get(kitOwner).name}？`))return;
 if(kitOwner&&kitKey&&(!piece||key!==kitKey))changes[kitKey]={...poolState.kitLibrary[kitKey],owner:null};
 if(piece)changes[key]={piece,owner:kitOwner?String(kitOwner):current?.owner||null};
 if(saveChanges('kitLibrary',changes)){
  if($('kitBox').open)$('kitBox').close();
  if($('kitPicker').open)$('kitPicker').close();
  refreshKit();writeQueue.then(refreshKit);
 }
}
$('kitRemove').onclick=()=>storeKit(null);
$('kitForm').onsubmit=e=>{
 e.preventDefault();const id=selectedKit()?.id||+$('kitItem').value,t=heroGear.items[id];if(!t||t.kind!==kitKind)return;
 const stats={},skills=[];
 for(let i=0;i<2;i++){
  const name=$('kitStat'+i).value,n=$('kitAmount'+i).value;
  if(!!name!==!!n||name in stats)return $('kitMessage').textContent='请成对填写属性和数值，主副属性不能相同。';
  if(name)stats[name]=Math.round(Number(n)*100);
  skills.push(+$('kitSkill'+i)?.value||null);
 }
 if(kitKind==='weapon'&&t.quality===3&&skills.every(Boolean))return $('kitMessage').textContent='紫色战具只能选择一条特技或特效。';
 storeKit({id,stats,skills},null,kitDraft);
};
function training(h,pool=poolState){return pool.training?.[h.id]??{tier:h.byQuality[0].quality,stars:0,points:[0,0,0,0]}}
function trainedQuality(h,b=training(h)){return h.byQuality.find(q=>q.quality===b.tier)||h.byQuality[0]}
const spent=b=>b.points.reduce((a,n)=>a+n,0);
const peakLevel=(pool=poolState)=>pool.peak??Math.max(...pool.teams.map(t=>t.level));
function teamOf(id){return poolState.teams.findIndex(t=>t.members.includes(id))}
function teamOptions(current){
 return [{level:1},...poolState.teams].map((t,i)=>`<option value="${i-1}" ${current===i-1?'selected':''}>${i?`第 ${i} 队 · ${t.level} 级`:'未入队'}</option>`).join('');
}
function positions(team){return Array.from({length:3},(_,i)=>team.members[i]??null)}
const defaultEyes=[0,1,2];
const eyeMap=Object.fromEntries(Object.entries(armyRules.shapes).map(([id,s])=>[id,s.defaultEyes]));
const eyeNames=['左前','中前','右前','左后','中后','右后'];
function battleOrder(team){return team.positions||defaultEyes}
function boardFor(shape){return armyRules.boards[shape||15501]}
function adjacentStones(used,eye){
 const near=new Set();
 for(const [p,sid] of used)if(Math.abs(p%9-eye%9)<=1&&Math.abs(Math.floor(p/9)-Math.floor(eye/9))<=1)near.add(sid);
 return [...near];
}
// positions 是旧版的阵眼排列；只要有人站在阵台上，就以 cells 中的棋盘坐标为准。
function teamCells(team){
 return team.cells?[...team.cells]:battleOrder(team).map(eye=>boardFor(team.shape).eyes[eye]);
}
function setTeamCells(team,cells){
 const eyes=boardFor(team.shape).eyes,order=cells.map(p=>eyes.indexOf(p));
 const free=defaultEyes.filter(eye=>!order.includes(eye));
 team.positions=order.map(eye=>eye<0?free.shift():eye);
 if(order.includes(-1))team.cells=[...cells];else delete team.cells;
}
function moveCell(cells,j,to){
 const other=cells.indexOf(to);
 if(other>=0)cells[other]=cells[j];
 cells[j]=to;
}
function formationSpot(team,j){
 const shape=armyRules.shapes[team.shape||15501],p=team.cells?.[j];
 const slot=p==null?battleOrder(team)[j]:boardFor(team.shape).eyes.indexOf(p);
 if(slot>=0){
  const cell=shape.defaultEyes[slot],[row,bonus]=shape.rows[slot];
  return {slot,cell,row,bonus,label:eyeNames[cell-1]};
 }
 // 演练只有两排三列：按阵眼行的中线分前后，棋盘每三列对应一条战斗纵列。
 const rows=boardFor(team.shape).eyes.map(pos=>Math.floor(pos/9));
 const front=Math.floor(p/9)<=(Math.min(...rows)+Math.max(...rows))/2;
 const cell=(front?1:4)+Math.floor(p%9/3);
 return {slot,cell,row:front?'前排':'后排',bonus:'无阵眼加成',label:`阵台 ${p+1} · ${eyeNames[cell-1]}`};
}
function positionState(team){
 const s=armyState(team);
 const rows=defaultEyes.map(j=>{const {row,bonus}=formationSpot(team,j);return [row,bonus]});
 return {...s,shape:{...s.shape,rows}};
}
function armyState(t){
 const troop=armyRules.troops[t.troop],family=troop?.arm,rule=armyRules.arms[family];
 const shape=armyRules.shapes[t.shape||15501];
 const trained=(t.config||poolState).research?.[family]||0;
 const matches=t.members.filter(id=>id&&byHero.get(id).arms.includes(family)).length;
 const techActive=matches===3&&trained>0;
 return {troop,family,rule,shape,trained,matches,techActive};
}
function armyControls(t,i,s){
 const shape=armyRules.shapes[t.shape||15501];
 const label=s.troop?.name||'选兵种';
 return `<div class="armyPick"><button type="button" class="troopTrigger" data-pick-troop="${i}" aria-haspopup="dialog" aria-label="第${i+1}队兵种：${esc(label)}" title="${esc(label)}">${s.troop?img(s.troop.icon,'','troopMark'):'<span aria-hidden="true">＋</span>'}<span>${esc(label)}</span></button><button type="button" class="troopTrigger shapeTrigger" data-layout="${i}" aria-haspopup="dialog" aria-label="第${i+1}队 ${esc(shape.name)}，选择阵型与站位" title="选择阵型与站位">${img(shape.icon,'','shapeMark')}<span>${esc(shape.name)}</span></button></div>`;
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="troopDialog" aria-labelledby="troopHeading">
 <div class="top"><h3 id="troopHeading">选择兵种</h3><button type="button" id="troopClose">取消</button></div>
 <div id="troopBrowser"><div id="troopFamilies" role="group" aria-label="兵系"></div><div id="troopChoices" role="group" aria-label="兵种"></div>
 <div id="troopPanel"></div></div>
 <div class="troopFooter"><button type="button" id="troopClear">清除兵种</button><small id="troopCurrent"></small><button type="button" class="primary" id="troopUse">确认使用</button></div>
</dialog>`);
let troopTeam=0,previewTroop=1000,troopDraft;
const currentTroopTeam=()=>troopDraft?.team??poolState.teams[troopTeam];
function openTroops(index,preview,draft=null){
 troopTeam=index;troopDraft=draft;const team=currentTroopTeam();
 previewTroop=armyRules.troops[preview]?+preview:team.troop||1000;
 $('troopHeading').textContent=`${draft?.title||'第 '+(index+1)+' 队'} · 选择兵种`;
 $('troopCurrent').textContent='当前：'+(armyRules.troops[team.troop]?.name||'未选择');
 $('troopClear').disabled=!team.troop;
 paintTroops();$('troopDialog').showModal();$('troopBrowser').scrollTop=0;
}
function paintTroops(){
 const team=currentTroopTeam();
 const {troop:t,rule,trained,matches,techActive}=armyState({...team,troop:previewTroop});
 const players=team.members.filter(Boolean).map(id=>byHero.get(id));
 const eligible=players.filter(h=>h.arms.includes(t.arm));
 $('troopFamilies').innerHTML=Object.entries(armyRules.arms).map(([id,f])=>`<button type="button" data-family="${id}" aria-pressed="${t.arm===+id}">${img(arms[id],'','troopMark')}${esc(f.name)} <small>${players.filter(h=>h.arms.includes(+id)).length}/3</small></button>`).join('');
 $('troopChoices').innerHTML=Object.entries(armyRules.troops).filter(([,v])=>v.arm===t.arm).map(([id,v])=>`<button type="button" data-unit="${id}" aria-pressed="${previewTroop===+id}">${img(previewTroop===+id?v.active:v.icon,'','unitBadge')}<span>${esc(v.name)}</span>${team.troop===+id?'<small>使用中</small>':''}</button>`).join('');
 const source=t.special?`入驻已修建【武卫营-${armName[t.arm][0]}】的相应城池，在该城池所属郡内使用。专长兵种有公共使用上限，随演义阶段开放。`:'本兵系的基础兵种，默认解锁。';
 const tech=techActive?`全队武力、智力、统率 +${rule.rates[trained]}%`:(matches<3?`还需 ${3-matches} 名匹配武将`:'需研究对应兵系科技');
 const description=v=>esc(v).replace(/\d+(?:\.\d+)?%/g,'<b>$&</b>');
 const trait=(name,value)=>`<div class="troopTrait"><dt>${name}</dt><dd>${description(value)}</dd></div>`;
 $('troopPanel').innerHTML=`<div class="unitIllustration">${img(t.art,rule.name+'半身图','unitArt')}<div class="unitStats"><span>速度 <b>${t.speed}</b></span><span>攻城 <b>${t.siege}</b></span></div></div>
  <div class="unitDetails"><div class="unitHeading">${img(t.active,'','unitBadge')}<h3>${esc(t.name)}</h3><small>${t.special?'专长兵种':'基础兵种'}</small></div>
  <p class="unitStory">${esc(t.description.replace(/<[^>]*>/g,''))}</p>
  <dl>${trait('基础',t.talents[0])}${trait('专长',t.talents.slice(1).join('\n')||'无额外专长')}${trait('兵种来源',source)}</dl>
  <section class="unitBonus"><strong>第 ${troopTeam+1} 队 · 天赋匹配 ${matches}/3</strong>
  <p>${eligible.length?eligible.map(h=>esc(h.name)).join('、')+`：先攻 <b>+${rule.initiative}%</b>`:players.length?'当前队伍没有匹配该兵系的武将。':'队伍暂无武将，匹配者先攻 +10%。'}</p>
  <p>${esc(rule.tech)} ${trained} 级 · ${esc(tech)}</p><small>${techActive&&trained===rule.maxLv?'已生效 · ':''}${esc(rule.techText.split('\n').at(-1))}</small></section></div>`;
 $('troopUse').textContent=team.troop===previewTroop?'使用中':'确认使用';$('troopUse').disabled=team.troop===previewTroop;
}
$('mine').addEventListener('click',e=>{const b=e.target.closest('[data-pick-troop]');if(b)openTroops(+b.dataset.pickTroop)});
$('troopFamilies').onclick=e=>{
 const b=e.target.closest('[data-family]');if(!b||b.ariaPressed==='true')return;
 const current=currentTroopTeam().troop;
 previewTroop=armyRules.troops[current]?.arm===+b.dataset.family?current:+b.dataset.family*1000;
 paintTroops();$('troopFamilies').querySelector('[aria-pressed="true"]').focus({preventScroll:true});
};
$('troopChoices').onclick=e=>{
 const b=e.target.closest('[data-unit]');if(!b)return;previewTroop=+b.dataset.unit;paintTroops();
 $('troopChoices').querySelector('[aria-pressed="true"]').focus({preventScroll:true});
};
function confirmTroop(id){
 const next={...currentTroopTeam(),troop:id};
 if(troopDraft?troopDraft.commit(next):saveChanges('teams',{[troopTeam]:next}))$('troopDialog').close();
}
$('troopClose').onclick=()=>$('troopDialog').close();
$('troopUse').onclick=()=>confirmTroop(previewTroop);
$('troopClear').onclick=()=>confirmTroop(0);
function buffLine(s,j,h){
 const [row,bonus]=s.shape.rows[j];
 const active=h?.arms.includes(s.family);
 const badge=h&&s.family?img(active?'gold'+s.family:arms[s.family],s.rule.name,'affinity'):'';
 const affinity=h&&s.family?(active?`先攻 +${s.rule.initiative}%`:'未匹配'):'';
 return `<span class="positionBuff ${active?'matched':''}"><span>${row} · ${bonus}</span><span>${badge}${affinity}</span></span>`;
}
function armySummary(t,s){
 const {shape,troop,rule,trained,matches,techActive}=s;
 const unlock=t.shape===15506?'<small>锋矢阵需满足职业或特殊兵种解锁条件，按已解锁预览。</small>':'';
 const tech=techActive?`全队武力、智力、统率 +${rule.rates[trained]}%`:'三人匹配且研究后生效';
 return `<div class="armySummary">${troop?`<b>${rule.name} ${matches}/3</b> · 匹配者先攻 +${rule.initiative}%<div>${rule.tech} ${trained} 级 · ${tech}</div>`:'选择兵种查看天赋匹配'}</div>
 <details class="formationInfo"><summary>加成详情</summary><b>${shape.name}</b><p>${shape.desc}</p>${unlock}${troop?`<b>${troop.name} · 兵种特性</b>${troop.talents.map(v=>`<p>${esc(v)}</p>`).join('')}<b>${rule.tech} · ${techActive?'已满足条件':'未激活'}</b><p>${esc(rule.techText)}</p><small>${techActive&&trained===10?'满级效果生效':'满级效果未激活'}</small>`:''}</details>`;
}
function statBonuses(pool=poolState){
 return Object.fromEntries(Object.entries(armyRules.statTech||{}).map(([id,r])=>[r.stat,(pool.research?.[id]||0)*r.perLevel]));
}
function statTechPanel(pool=poolState){
 const bonus=statBonuses(pool);
 const controls=Object.entries(armyRules.statTech||{}).map(([id,r])=>`<label>${r.name}<select aria-label="${r.name}等级" data-research="${id}">${opt(0,'未研究')}${optionsFor(r.maxLv,pool.research?.[id])}</select><b>${r.stat} +${bonus[r.stat]}</b></label>`).join('');
 return `<div class="statTechBlock"><b>全体武将 · 属性科技</b><small>每级固定 +2 点，满级 +20 点。${pool===poolState?'所有队伍共用。':''}</small><div class="researchLine">${controls}</div></div>`;
}
function statBreakdown(pool=poolState){
 return `<small class="statBreakdown">战斗试算另计全体科技：${Object.entries(statBonuses(pool)).map(([name,n])=>`${name} +${n}`).join(' · ')}</small>`;
}
const totemCamps=['魏','蜀','吴','群'];
function totemLevels(pool=poolState){
 return Object.fromEntries(totemCamps.map(camp=>[camp,pool.research?.['totem'+camp]||0]));
}
function totemFields(levels){
 return `<div class="totemFields">${totemCamps.map(c=>{
  const n=levels[c];
  return `<label>${c}图腾<select aria-label="${c}图腾等级" data-research="totem${c}">${opt(0,'未建造')}${optionsFor(10,n)}</select><small>对${c}增伤 +${n*12/10}% · 受${c}伤害 −${n*8/10}%</small></label>`;
 }).join('')}</div>`;
}
function totemPanel(){
 const levels=totemLevels();
 return `<details id="totemSettings"><summary>建筑加成 · 阵营图腾 <small>${totemCamps.map(c=>`${c} ${levels[c]}级`).join('　')}</small></summary>
  ${totemFields(levels)}<small>所有队伍共用。按每次交手的对方武将阵营生效，不同阵营的图腾不叠加。</small></details>`;
}
function familyTechFields(pool=poolState){
 return `<div class="researchLine">${Object.entries(armyRules.arms).map(([id,r])=>`<label>${r.tech}<select aria-label="${r.tech}等级" data-research="${id}">${opt(0,'未研究')}${optionsFor(r.maxLv,pool.research?.[id])}</select></label>`).join('')}</div>`;
}
function researchPanel(){
 return `<details id="researchSettings"><summary>全体属性科技 · 兵系科技</summary>${statTechPanel()}${familyTechFields()}<small>三名武将均匹配时激活对应科技，所有队伍共用科技等级。专长兵种及职业阵型按已解锁预览。</small></details>`;
}
function commitTeams(teams){
 const changes={};
 teams.forEach((t,i)=>{
  if(positions(t).every((v,j)=>v===(poolState.teams[i].members[j]??null)))return;
  while(t.members.length&&t.members.at(-1)==null)t.members.pop();
  changes[i]=t;
 });
 selected.clear();if(!saveChanges('teams',changes))renderPool();
}
function placeHero(id,index,slot){
 if(!poolState.heroes[id]||index<0||index>4||slot<0||slot>2)return;
 const teams=poolState.teams.map(t=>({...t,members:positions(t)}));
 const source=teamOf(id),target=teams[index].members;
 if(target[slot]===id)return;
 if(source>=0){
  const origin=teams[source].members;
  origin[origin.indexOf(id)]=target[slot];
 }
 target[slot]=id;
 commitTeams(teams);
}
function assignHeroes(ids,index){
 const teams=poolState.teams.map(t=>({...t,members:positions(t)}));
 for(const id of ids){
  const src=teamOf(id);if(src===index)continue;
  if(src>=0)teams[src].members[teams[src].members.indexOf(id)]=null;
  if(index<0)continue;
  const members=teams[index].members,free=members.indexOf(null);
  if(free===-1){notice('每队最多 3 人，请先移出队员或减少选择',true);renderPool();return}
  members[free]=id;
 }
 commitTeams(teams);
}
function budget(h,b,peak=peakLevel()){
 let steps=b.stars;
 for(let q=h.byQuality[0].quality;q<b.tier;q++)steps+=q+2;
 return 10*(Math.floor(peak/10)+steps);
}
const collectionTabs=$('myHeroes').parentElement;
collectionTabs.id='collectionTabs';
const mineTitle=$('mine').querySelector('.title');
mineTitle.querySelector('h2').textContent='配队列表';
mineTitle.after(Object.assign(document.createElement('div'),{id:'peakTools'}),collectionTabs);
mineTitle.insertAdjacentHTML('beforeend',`<div id="mineActions" class="poolTabs">
 <button type="button" id="mineTemporary" aria-haspopup="dialog">临时配队库</button>
 <button type="button" id="pasteMine" title="粘贴完整个人备份，核对后覆盖当前账号数据">粘贴导入</button>
 <button type="button" id="copyMine" title="复制完整个人备份，含配队、装备、已保存敌队和配将历史">复制我的数据</button>
 <button type="button" id="importMine" title="从「导出我的数据」生成的 JSON 文件恢复当前账号">导入我的数据</button>
 <button type="button" id="exportMine" title="下载全部个人游戏数据、配将历史和本机演练设置（JSON）">导出我的数据</button></div>`);
$('temporaryTab').onclick=$('mineTemporary').onclick=async()=>{
 try{await (await temporaryLibrary()).open()}catch(err){notice(err.message,true)}
};
// Both clipboard and file input go through the same preview and confirmation.
function transferDialog(label,initial,receive){
 const box=document.createElement('dialog'),paste=!!receive;
 box.id='transferDialog';box.setAttribute('aria-labelledby','transferTitle');
 box.innerHTML=`<div class="top"><h3 id="transferTitle"></h3><button type="button">关闭</button></div>
  <div class="importBody"><p role="status"></p><textarea aria-labelledby="transferTitle" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="在这里粘贴 JSON 文本"></textarea></div>
  <div class="importActions"><button type="button" class="primary">${paste?'核对导入内容':'全选文本'}</button></div>`;
 const field=box.querySelector('textarea'),action=box.querySelector('.primary'),status=box.querySelector('p');
 box.querySelector('h3').textContent=(paste?'粘贴':'复制')+label;
 box.querySelector('button').onclick=()=>box.close();
 box.onclose=()=>box.remove();
 field.readOnly=!paste;field.value=initial;
 document.body.append(box);box.showModal();field.focus();
 if(!paste){
  status.textContent='浏览器无法自动复制。请按 Ctrl+C 或长按选中的文本复制。';
  action.onclick=()=>{field.focus();field.select()};action.onclick();return;
 }
 const manual='请按 Ctrl+V 或长按粘贴导出的 JSON 文本。';
 status.textContent=manual;action.disabled=true;
 let edited=false;
 field.oninput=()=>{edited=true;action.disabled=!field.value.trim();status.textContent=manual};
 action.onclick=()=>{
  const source=new Blob([field.value.trim()]);
  box.close();return receive(Object.assign(source,{name:'粘贴的'+label}));
 };
 navigator.clipboard?.readText?.().then(text=>{
  if(!box.open||edited||!text.trim().startsWith('{'))return;
  field.value=text;action.disabled=false;status.textContent='已从剪贴板填入，确认导入后才会写入数据。';
 }).catch(()=>{});
}
async function copyTransfer(data,label){
 const text=JSON.stringify(data);
 try{await navigator.clipboard.writeText(text);return true}
 catch{transferDialog(label,text);return false}
}
function playerSummary(pool){
 const heroName=id=>id==null?null:byHero.get(+id)?.name??`武将 #${id}`;
 const research=pool.research;
 const tech=rules=>Object.fromEntries(Object.entries(rules).map(([id,r])=>[r.tech||r.name,research[id]??0]));
 const teams=pool.teams.map((t,i)=>({
  队号:i+1,等级:t.level,兵种:armyRules.troops[t.troop]?.name??null,阵型:armyRules.shapes[t.shape||15501]?.name??null,
  武将:t.members.map(heroName),阵位:t.positions??[0,1,2],...(t.cells?{站位格号:t.cells.map(p=>p+1)}:{}),阵石:t.stones??{},
  默契:t.members.map(id=>id==null?null:pool.tacit[i]?.[id]??0)
 }));
 const roster=Object.entries(pool.heroes).map(([id,level])=>{
  const hero=byHero.get(+id),build=pool.training[id]??{},quality=hero?.byQuality.find(q=>q.quality===build.tier)??hero?.byQuality[0];
  return {编号:+id,姓名:heroName(id),等级:level,品质:quality?.grade??build.tier,星级:build.stars??0,
   加点:Object.fromEntries(['武力','智力','统率','先攻'].map((name,i)=>[name,build.points?.[i]??0])),
   专属宝物:hero?.mainSkill.name,专属宝物等级:build.innateLevel??10,
   自由宝物:(pool.equipment[id]??[]).map(n=>byItem.get(n)?.name??n),战法:(pool.tacticSlots[id]??[]).map(n=>byTactic.get(n)?.name??n)};
 });
 const items=Object.entries(pool.items).map(([id,level])=>({编号:+id,名称:byItem.get(+id)?.name,等级:level,
  品质:kitGrades[pool.treasureQuality[id]]||byItem.get(+id)?.grade,星级:pool.treasureStars['i'+id]??0}));
 const gear={战具:[],坐骑:[]};
 for(const [key,{piece,owner}] of Object.entries(pool.kitLibrary)){
  const entry=heroGear.items[piece.id],kind=kitKinds[entry?.kind]||'其他装备';
  (gear[kind]??=[]).push({实例编号:key,名称:entry?.name??piece.id,品质:kitGrades[entry?.quality],佩戴武将:heroName(owner),
   属性:Object.fromEntries(Object.entries(piece.stats).map(([k,n])=>[k,n/100])),词条:piece.skills.map(s=>heroGear.skills[s]?.name??s)});
 }
 return {配队:teams,建筑:Object.fromEntries(totemCamps.map(c=>[c+'图腾',research['totem'+c]??0])),
  属性科技:tech(armyRules.statTech),兵系科技:tech(armyRules.arms),武将:roster,宝物:items,...gear};
}
async function exportMine(copy=false){
 const button=$(copy?'copyMine':'exportMine');if(button.disabled||!permitted())return;
 const title=button.textContent;
 $('copyMine').disabled=$('exportMine').disabled=true;button.textContent=copy?'正在复制…':'正在导出…';
 try{
  // 等待本页排队的更改落库，读取同一时刻的全量数据，不受当前搜索、筛选或勾选影响。
  let pending;
  do{pending=writeQueue;await pending}while(pending!==writeQueue);
  const res=await fetch('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:playerName})});
  if(!res.ok){
   notice(res.status===401?'登录已过期，请重新登录后导出。':res.status===409?'账号已切换，请刷新后重新导出。':'导出失败，请检查本地服务后重试。',true);return;
  }
  const {avatarId,savedRoster,personalPool,plans,savedFoes,temporaryTeams}=await res.json();
  const warnings=[];
  function readLocal(storage,key,label){
   try{return JSON.parse(window[storage].getItem(key+playerName)??'null')}
   catch{warnings.push(label+'读取失败');return null}
  }
  const browser={drill:readLocal('localStorage','dianjiang.drill.1.','演练设置'),comparison:readLocal('sessionStorage','dianjiang.compare.v1.','对比副本')};
  const exportedAt=new Date().toISOString();
  const data={format:'dianjiang.player',schemaVersion:1,exportedAt,catalogVersion:version,
   明细:playerSummary(personalPool),avatarId,savedRoster,personalPool,plans,savedFoes,temporaryTeams,browser,warnings};
  if(copy){
   if(await copyTransfer(data,'个人备份'))notice(warnings.length?`已复制个人备份，但${warnings.join('、')}。`:'已复制完整个人备份，含配队和配将历史，请妥善保管。',!!warnings.length);
   return;
  }
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  try{
   a.download=`点将台-我的数据-${exportedAt.replace(/[:.]/g,'-')}.json`;
   document.body.append(a);a.click();
  }finally{a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
  notice(warnings.length?`已导出账号数据，但${warnings.join('、')}。`:`已开始下载：${data.明细.武将.length} 名武将、${data.明细.宝物.length} 件宝物、${plans.length} 份配将方案等。`,!!warnings.length);
 }catch{notice('导出失败，请检查本地服务，刷新后重试。',true)}
 finally{$('copyMine').disabled=$('exportMine').disabled=false;button.textContent=title}
}
$('copyMine').onclick=()=>exportMine(true);
$('exportMine').onclick=()=>exportMine();
setupTacticSearch($('peakTools'));
const importInput=Object.assign(document.createElement('input'),{type:'file',accept:'.json,application/json',hidden:true});
document.body.append(importInput);
document.body.insertAdjacentHTML('beforeend',`<dialog id="importDialog" aria-labelledby="importTitle">
 <div class="top"><h3 id="importTitle">导入我的数据</h3><button type="button" id="importCancel">取消</button></div>
 <div class="importBody"><p class="importSummary" id="importSummary"></p><div class="importStats" id="importStats"></div>
  <p class="importWarning" id="importWarning"></p><p id="importMsg" role="alert"></p>
  <small>请使用「复制我的数据」或「导出我的数据」生成的备份。旧版本的备份可能因格式变化而无法导入。</small></div>
 <div class="importActions"><button type="button" class="primary" id="importConfirm">覆盖并导入</button></div></dialog>`);
let pendingImport=null,importing=false,browserBackup=null;
function applyBrowserBackup(browser,account){
 let skipped=[];
 if(!browser||typeof browser!=='object'||Array.isArray(browser))return '';
 for(const [storage,slot,key,label] of [[window.localStorage,'drill','dianjiang.drill.1.'+account,'演练设置'],[window.sessionStorage,'comparison','dianjiang.compare.v1.'+account,'对比副本']]){
  if(!Object.hasOwn(browser,slot)||browser[slot]==null)continue;
  const value=browser[slot];
  if(typeof value!=='object'||Array.isArray(value)){skipped.push(label);continue}
  try{storage.setItem(key,JSON.stringify(value))}catch{skipped.push(label)}
 }
 return skipped.length?`本机${skipped.join('、')}未恢复`:'' ;
}
$('pasteMine').onclick=()=>{if(permitted()&&!importing)transferDialog('个人备份','',previewMine)};
$('importMine').onclick=()=>{if(!permitted()||importing)return;browserBackup=null;importInput.value='';importInput.click()};
importInput.onchange=async()=>{
 const file=importInput.files?.[0];importInput.value='';if(!file)return;
 return previewMine(file);
};
async function previewMine(file){
 try{
  if(file.size>32*1024*1024)throw Error('个人备份不能超过 32 MB。');
  let data;
  try{data=JSON.parse(await file.text())}catch{throw Error('备份不是有效的 JSON，请检查内容是否完整。')}
  if(data?.format==='dianjiang.foes')throw Error('这是敌队数据，请在「对战演练 → 已保存敌队」中导入。');
  if(!data||typeof data!=='object'||Array.isArray(data)||data.format!=='dianjiang.player'||data.schemaVersion!==1||
    !data.personalPool||typeof data.personalPool!=='object'||Array.isArray(data.personalPool)||
    !Array.isArray(data.personalPool.teams)||!Array.isArray(data.savedRoster)||!Array.isArray(data.plans))throw Error('请使用「复制我的数据」或「导出我的数据」生成的个人备份。');
  const p=data.personalPool,heroCount=p.heroes&&typeof p.heroes==='object'&&!Array.isArray(p.heroes)?Object.keys(p.heroes).length:0;
  const itemCount=p.items&&typeof p.items==='object'&&!Array.isArray(p.items)?Object.keys(p.items).length:0;
  const gearCount=p.kitLibrary&&typeof p.kitLibrary==='object'&&!Array.isArray(p.kitLibrary)?Object.keys(p.kitLibrary).length:0;
  const activeTeams=p.teams.filter(t=>t&&Array.isArray(t.members)&&t.members.some(Boolean)).length;
  const date=Date.parse(data.exportedAt);
  const when=Number.isFinite(date)?new Date(date).toLocaleString('zh-CN'):'时间未记录';
  pendingImport=data;browserBackup=data.browser;
  $('importSummary').innerHTML=`将恢复 <strong>${esc(file.name)}</strong> 中的个人数据。<small>备份时间：${esc(when)}</small>`;
  $('importStats').innerHTML=[['武将',heroCount],['宝物',itemCount],['已配置队伍',activeTeams],['战具 / 坐骑',gearCount],['配将历史',data.plans.length]].map(([label,n])=>`<div><b>${n}</b><small>${label}</small></div>`).join('');
  const hasBrowser=browserBackup&&(typeof browserBackup==='object')&&!Array.isArray(browserBackup)&&[browserBackup.drill,browserBackup.comparison].some(v=>v&&typeof v==='object'&&!Array.isArray(v));
  const foeWarning=(Array.isArray(data.savedFoes)?`已保存敌队将替换为备份中的 ${data.savedFoes.length} 队。`:'')+
   (Array.isArray(data.temporaryTeams)?`临时配队库将替换为备份中的 ${data.temporaryTeams.length} 队。`:'');
  const legacyCount=browserBackup?.drill?.savedFoes?.length;
  $('importWarning').textContent=`将覆盖当前账号「${playerName}」已有的武将池、宝物、配队、装备、默契、科技和配将历史。${foeWarning}${legacyCount?`另合并 ${legacyCount} 支旧版敌队。`:''}此操作无法撤销。账号密码及系统设置不受影响。${hasBrowser?'备份中的本机演练设置和对比副本也会恢复。':''}`;
  $('importMsg').textContent='';$('importConfirm').disabled=$('importCancel').disabled=false;$('importConfirm').textContent='覆盖并导入';
  $('importDialog').showModal();
 }catch(err){notice(err.message||'无法读取个人备份，请重试。',true)}
}
$('importCancel').onclick=()=>{if(!importing)$('importDialog').close()};
$('importDialog').oncancel=e=>{if(importing)e.preventDefault()};
$('importDialog').onclose=()=>{if(!importing&&!$('importDialog').open){pendingImport=null;browserBackup=null}};
$('importConfirm').onclick=async()=>{
 if(importing||!pendingImport||!permitted())return;
 importing=true;
 const backup=pendingImport,browser=browserBackup,target=playerName;
 $('importConfirm').disabled=$('importCancel').disabled=$('importMine').disabled=$('exportMine').disabled=$('pasteMine').disabled=$('copyMine').disabled=true;
 $('importConfirm').textContent='正在导入…';$('importMsg').textContent='正在校验并导入备份，请稍候…';
 try{
  let pending;
  do{pending=writeQueue;await pending}while(pending!==writeQueue);
  if(target!==playerName)throw Error('账号已切换，请刷新后重试。');
  let res,result={};
  try{res=await fetch('/api/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:target,replace:true,backup})});result=await res.json().catch(()=>({}))}
  catch{throw Error('无法连接本地服务，导入未完成，请检查服务后重试。')}
  if(!res.ok)throw Error(result.message||(res.status===401?'登录已过期，请重新登录后重试。':res.status===409?'账号已切换，请刷新后重试。':'导入失败，请检查备份文件和本地服务。'));
  // Only strip legacy snapshots when the server confirms it handled them.
  if(result.foesRestored&&browser?.drill?.savedFoes)delete browser.drill.savedFoes;
  let warning='';
  try{warning=applyBrowserBackup(browser,target)}catch{warning='本机演练设置未恢复'}
  const message=warning?`游戏数据已恢复，但${warning}。`:'备份导入成功，个人数据已恢复。';
  importing=false;pendingImport=null;$('importDialog').close();
  try{sessionStorage.setItem('dianjiang.afterImport.v1',JSON.stringify({account:target,message}));sessionStorage.setItem('showMine','yes')}catch{}
  location.reload();
 }catch(err){
  importing=false;$('importMsg').textContent=err.message||'导入失败，请重试。';
  $('importConfirm').disabled=$('importCancel').disabled=$('importMine').disabled=$('exportMine').disabled=$('pasteMine').disabled=$('copyMine').disabled=false;
  $('importConfirm').textContent='覆盖并导入';
 }
};
try{
 const savedNotice=JSON.parse(sessionStorage.getItem('dianjiang.afterImport.v1')||'null');
 sessionStorage.removeItem('dianjiang.afterImport.v1');
 if(savedNotice?.account===playerName&&typeof savedNotice.message==='string')notice(savedNotice.message);
 }catch{}
collectionTabs.after($('mine').querySelector('.boxHelp'));
// The three formation badges summarize the current roster, not the AI recommendation.
const bonusLabels={camp:'阵营',arm:'兵系',bond:'将缘'};
function matchBonds(members,rowOf){
 const bonds=[];
 const distinct=[...new Map(members.map(h=>[h.id,h])).values()];
 for(const rule of armyRules.teamBonus.bonds){
  const present=distinct.filter(h=>rule.ids.includes(h.id));
  if(!present.length)continue;
  const missing=rule.need-present.length;
  // 有凤来仪的同排要求只限制救援效果，二人同队即激活将缘。
  const rowOk=!rule.sameRow||new Set(present.map(rowOf)).size===1;
  bonds.push({...rule,present,active:missing<=0&&(rowOk||rule.id===33042),rowOk,missing});
 }
 return bonds.sort((a,b)=>Number(b.active)-Number(a.active)||a.missing-b.missing||a.id-b.id);
}
function activeTactics(id,pool,peak){
 return (pool.tacticSlots?.[id]||[]).filter((n,k)=>n&&peak>=skillUnlock[k]);
}
// An alliance changes only the faction tier used for the opening four stats.
// Keep the original camp for totems and other combat checks.
function wuAlliance(members,tacticsOf){
 if(members.length!==3||members.filter(h=>h.camp==='吴').length!==2||!members.some(h=>h.camp==='蜀'))return null;
 for(const id of [13202,13209]){
  const tactic=byTactic.get(id);
  if(tactic&&members.some(h=>tactic.owners.includes(h.id)&&tacticsOf(h).includes(id)))return tactic;
 }
 return null;
}
function teamBonuses(t){
 const state=positionState(t),members=t.members.filter(Boolean).map(id=>byHero.get(id));
 const faction=members.filter(h=>members.some(m=>m.id!==h.id&&m.camp===h.camp));
 const step=peakLevel(t.config);
 const phoenix=members.find(h=>gearPair(h.id,t.config).some((id,i)=>id===11404&&step>=(i?20:5)));
 const converted=!!phoenix&&members.length===3&&!faction.length;
 const alliance=wuAlliance(members,h=>activeTactics(h.id,t.config||poolState,step));
 const recipients=converted||alliance?members:faction;
 const campText=armyRules.teamBonus.camp[recipients.length]||'';
 const campRate=campText.match(/[\d.]+%/)?.[0]||'';
 const matching=members.filter(h=>h.arms.includes(state.family));
 const bonds=matchBonds(members,h=>state.shape.rows[t.members.indexOf(h.id)][0])
  .filter(rule=>rule.ids.filter(id=>byHero.has(id)).length>=rule.need);
 for(const b of bonds)b.others=b.ids.map(id=>byHero.get(id)).filter(h=>h&&!b.present.includes(h));
 const active=bonds.filter(b=>b.active);
 const lines={camp:alliance?`${alliance.name} · 吴 3 人 · +${campRate}`:converted?'凤凰步摇 · +'+campRate:recipients.length?`${recipients[0].camp} ${recipients.length} 人 · +${campRate}`:'同阵营不足 2 人',
  arm:state.troop?`${state.rule.name} ${matching.length}/3${matching.length?' · 先攻 +'+state.rule.initiative+'%':''}`:'未选兵种',
  bond:active.length?active.map(b=>b.name).join('、'):'未激活将缘'};
 return {members,state,matching,recipients,converted,phoenix,alliance,campText,bonds,active,lines,on:{camp:!!recipients.length,arm:!!matching.length,bond:!!active.length}};
}
function badgePanel(t,i){
 const b=teamBonuses(t);
 const keys=Object.keys(bonusLabels);
 const glyph={camp:'阵',arm:'兵',bond:'缘'};
 const badges=keys.map(k=>`<button type="button" data-bonus="${k}" class="sealBonus ${b.on[k]?'lit':''}" aria-label="第 ${i+1} 队${bonusLabels[k]}加成 · ${b.on[k]?'已激活':'未激活'}" title="${bonusLabels[k]} · ${esc(b.lines[k])}"><span>${glyph[k]}</span></button>`).join('');
 const rows=keys.map(k=>`<button type="button" data-bonus="${k}" class="bonusLine ${b.on[k]?'lit':''}"><b>${bonusLabels[k]}</b><span>${esc(b.lines[k])}</span></button>`).join('');
 return `<div class="bonusStrip" data-bonus-team="${i}"><div class="bonusSeals">${badges}</div><div class="bonusLines">${rows}</div></div>`;
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="bonusBox" aria-labelledby="bonusHeading"><div class="top"><h3 id="bonusHeading">阵容加成</h3><button id="bonusClose">关闭</button></div><div class="bonusTabs" id="bonusTabs"></div><div id="bonusContent"></div></dialog>`);
let bonusTeam=0,bonusSection='camp',bonusDraft;
function soldierBonusPanel(b){
 const {members,matching,state:s}=b;
 if(!s.troop)return '<h4>尚未选择队伍兵种</h4><p>请先在配队列表选择兵种，查看每位武将的先攻加成和部队科技条件。</p>';
 const r=s.rule,trained=s.trained>0;
 const conditions=[
  ['上阵武将',`${members.length}/3`,members.length===3],
  ['武将兵系激活',`${matching.length}/3`,matching.length===3],
  [`解锁科技：${r.tech}`,trained?`${s.trained} 级`:'未研究',trained]
 ];
 const count=conditions.filter(c=>c[2]).length;
 const gaps=[];
 if(members.length<3)gaps.push(`补齐 ${3-members.length} 名匹配${r.name}的武将`);
 const off=members.filter(h=>!matching.includes(h));
 if(off.length)gaps.push(`${off.map(h=>h.name).join('、')}未匹配${r.name}`);
 if(!trained)gaps.push(`将${r.tech}研究至 1 级`);
 const cards=members.map(h=>{
  const hit=matching.includes(h);
  return `<div class="bonusChip ${hit?'isOn':''}">${img(h.face,h.name,'bonusAvatar')}<div><strong>${esc(h.name)}</strong><small>${esc(h.camp)} · ${hit?'已匹配':'未匹配'}</small><b>${hit?`先攻 +${r.initiative}%`:'无先攻加成'}</b></div></div>`;
 }).join('');
 const steps=conditions.map(([label,value,ok])=>`<div class="condition ${ok?'met':''}"><span>${ok?'✓':'○'} ${esc(label)}</span><b>${esc(value)}</b></div>`).join('');
 const effect=`全队武力、智力、统率 +${r.rates[s.trained||1]}%`;
 const full=s.techActive&&s.trained===r.maxLv;
 const extra=esc(r.techText.split('\n').at(-1).replace(/^满级激活[：:]/,''));
 const pending=!full?`<section class="unitPending">
  <strong>未达成 · 以下效果未生效</strong>
  ${s.techActive?'':`<p>尚缺：${esc(gaps.join('；'))}。</p><p class="unitRate">${trained?'三项达成后':'三人匹配且科技达到 1 级后'}：${effect}</p>`}
  <p>三人匹配且${esc(r.tech)}达到 ${r.maxLv} 级后：${extra}</p>
  ${!bonusDraft&&s.trained<r.maxLv?`<button type="button" id="jumpResearch">设置${esc(r.tech)}等级 ›</button>`:''}
 </section>`:'';
 const applied=s.techActive?`<section class="unitApplied">
  <strong>已生效 · 部队加成</strong>
  <p class="unitRate">${effect}</p>
  ${full?`<p>${esc(r.tech)}满级：${extra}</p>`:''}
 </section>`:'';
 return `<section class="armBreakdown"><h4>当前队伍兵系：${esc(r.name)} · ${esc(s.troop.name)}</h4>
  <h5>武将加成</h5><div class="bonusPeople">${cards||'<small>暂无上阵武将</small>'}</div>
  <div class="unitProgress"><h5>部队加成（${count}/3）</h5><b class="${s.techActive?'met':''}">${s.techActive?'已生效':'未生效'}</b></div>
  <div class="unitConditions">${steps}</div>
  ${pending}${applied}
  ${!bonusDraft&&s.trained>=r.maxLv?`<button type="button" id="jumpResearch">设置${esc(r.tech)}等级 ›</button>`:''}</section>`;
}
$('bonusContent').addEventListener('click',e=>{
 if(!e.target.closest('#jumpResearch'))return;
 const family=armyState(poolState.teams[bonusTeam]).family;
 $('bonusBox').close();$('researchSettings').open=true;
 const field=$('researchSettings').querySelector(`[data-research="${family}"]`);
 if(field){field.scrollIntoView({block:'center'});field.focus({preventScroll:true})}
});
function showBonuses(index,section,draft=null){
 bonusDraft=draft;
 const t=draft?.team??poolState.teams[index],b=teamBonuses(t),s=b.state;
 bonusTeam=index;bonusSection=section;
 const names=people=>people.map(h=>esc(h.name)).join('、')||'无';
 const chips=(people,active)=>people.map(h=>`<span class="bonusChip ${active.includes(h)?'isOn':''}">${img(h.face,h.name,'bonusAvatar')}<span>${esc(h.name)}<small>${h.camp} · ${active.includes(h)?'已匹配':'未匹配'}</small></span></span>`).join('');
 $('bonusHeading').textContent=`${draft?.title||'第 '+(index+1)+' 队'} · 阵容加成`;
 $('bonusTabs').innerHTML=Object.entries(bonusLabels).map(([key,label])=>`<button type="button" data-section="${key}" aria-pressed="${key===section}">${label}加成 <small>${b.on[key]?'已激活':'未激活'}</small></button>`).join('');
 let html='';
 if(section==='camp'){
  html=`<h4>${esc(b.lines.camp)}</h4><div class="bonusPeople">${chips(b.members,b.recipients)}</div>
    <p>${b.recipients.length?`${esc(b.campText)}受益武将：${names(b.recipients)}。`:'至少上阵两名同阵营武将，才有基础阵营加成。'}</p>
    ${b.alliance?`<p>【${esc(b.alliance.name)}】生效，蜀将仅在计算阵营加成时计入吴阵营。</p>`:''}
   ${b.phoenix?`<p>${esc(b.phoenix.name)} · 凤凰步摇：${b.converted?'三人阵营各异，按三人同阵营加成展示。':'未满足三人阵营各异的条件。'}</p>`:''}
   <div class="bonusRules">${[2,3].map(n=>`<div class="${b.recipients.length===n?'isOn':''}"><b>${n} 人同阵营</b> ${esc(armyRules.teamBonus.camp[n])}</div>`).join('')}</div>
   <small>只展示最高一档。两人档按游戏队伍详情文案显示 3%，另有通用配置为 5%；此处不叠入四维试算。未实际装备的推荐战法不参与判断。</small>`;
 }else if(section==='arm'){
   html=soldierBonusPanel(b);
 }else{
  const row=r=>`<article class="bondEntry ${r.active?'isOn':''}"><div><strong>${esc(r.name)}</strong><small>${r.present.length}/${r.need} · ${r.active?'已激活':r.missing>0?`还差 ${r.missing} 人`:'需同排'}</small></div><p>${esc(r.desc)}</p><small>已上阵：${names(r.present)}${r.missing>0?`　候选：${names(r.others)}`:!r.rowOk?'　当前不同排，需同排才能触发效果。':''}</small></article>`;
  const rest=b.bonds.filter(r=>!r.active);
  html=`<h4>已激活 ${b.active.length} 条将缘</h4>${b.active.map(row).join('')||'<p>当前队伍未激活将缘。</p>'}${rest.length?`<h4>可搭配的将缘 · ${rest.length}</h4>${rest.map(row).join('')}`:''}`;
 }
 $('bonusContent').innerHTML=html;
 if(!$('bonusBox').open)$('bonusBox').showModal();$('bonusBox').scrollTop=0;
}
$('mine').addEventListener('click',e=>{const btn=e.target.closest('[data-bonus]');if(btn)showBonuses(+btn.closest('[data-bonus-team]').dataset.bonusTeam,btn.dataset.bonus)});
$('bonusTabs').onclick=e=>{const btn=e.target.closest('[data-section]');if(btn)showBonuses(bonusTeam,btn.dataset.section,bonusDraft)};
$('bonusClose').onclick=()=>$('bonusBox').close();
// APK game_help_newtable_body_cfg: columns 36–37 (team) and 38–39 (reference only).
const meritSteps=[[0,0],[30,0.5],[60,1],[90,1.5],[120,2],[150,2.5],[180,3],[210,3.5],[240,4],[270,4.5],[300,5]];
const fatigueReference=[[0,0],[10,30],[20,60],[30,90],[40,120],[50,180],[60,210],[70,240],[80,270],[90,300],[100,330]];
function meritSummary(total){
 const next=meritSteps.find(([threshold])=>threshold>total);
 const rate=meritSteps.filter(([threshold])=>threshold<=total).at(-1)[1];
 return {rate,next};
}
function tacitBadge(team,index){
 const values=team.config?team.config.familiarity:poolState.tacit?.[index];
 const total=team.members.reduce((sum,id)=>sum+(id?Number(values?.[id])||0:0),0);
  return `<button class="tacitTrigger" type="button" data-tacit-team="${index}" title="设置武将默契，查看功勋与怠战说明">总默契 ${total}% · 功勋 +${meritSummary(total).rate}% <span>›</span></button>`;
}
function tacitTable(rows,heading,unit){
 return `<details><summary>${heading}</summary><table><thead><tr><th>${rows===meritSteps?'队伍总默契':'武将默契'}</th><th>${unit}</th></tr></thead><tbody>${rows.map(([n,v])=>`<tr><td>${n}%</td><td>${rows===meritSteps?'+'+v+'%':v+' 分钟'}</td></tr>`).join('')}</tbody></table></details>`;
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="tacitDialog" aria-labelledby="tacitTitle"><form id="tacitForm">
 <div class="top"><h3 id="tacitTitle">队伍默契</h3><button type="button" id="tacitClose">关闭</button></div>
 <div class="tacitBody"><div id="tacitInputs"></div><div id="tacitResult" aria-live="polite"></div>
 <p>演义「剪除奸宄」解锁。战斗每获得 1,500 功勋，上阵武将在当前队伍的默契增加 1%。每人 0～100%，按武将与队伍分别记录。</p>
 ${tacitTable(meritSteps,'队伍默契与功勋加成','额外功勋')}
 <section class="tacitWarning"><strong>换队与怠战 · 规则说明</strong><p>下阵后默契每 72 秒减少 1%。武将默契达到 10% 时调入其他队伍，游戏会清空原默契并触发怠战。</p><p>队中有人怠战时，与其他主公交战，全队基础属性降低 33%，多人怠战不叠加。怠战期间获得功勋不增加默契。</p>
 ${tacitTable(fatigueReference,'查看游戏怠战时长表','怠战时长')}</section>
 <small>按游戏内当前值手动记录。点将台不模拟衰减、清零、怠战计时或属性扣减。</small></div>
 <div class="tacitFoot"><button type="submit" class="primary" id="saveTacit">保存默契</button></div></form></dialog>`);
let tacitTeam=0,tacitDraft;
function previewTacit(){
 const fields=[...$('tacitInputs').querySelectorAll('input')];
 const valid=fields.every(f=>f.validity.valid);
 $('saveTacit').disabled=!fields.length||!valid;
 if(!valid){$('tacitResult').textContent='请输入 0～100 的整数。';return}
 const total=fields.reduce((sum,f)=>sum+Number(f.value),0),{rate,next}=meritSummary(total);
 $('tacitResult').innerHTML=`<strong>队伍总默契 ${total}%</strong><b>功勋 +${rate}%</b><small>${next?`距下一档还差 ${next[0]-total} 个百分点，达到 ${next[0]}% 后功勋 +${next[1]}%。`:'已达到最高奖励档。'}</small>`;
}
function openTacit(i,draft=null){
 tacitTeam=i;tacitDraft=draft;$('tacitTitle').textContent=`${draft?.title||'第 '+(i+1)+' 队'} · 默契`;
 const t=draft?.team??poolState.teams[i],values=draft?t.config.familiarity:poolState.tacit?.[i];
 $('tacitInputs').innerHTML=t.members.filter(Boolean).map(id=>{
  const h=byHero.get(id);return `<label>${img(h.face,h.name,'bonusAvatar')}<strong>${esc(h.name)}</strong><input data-tacit-id="${id}" aria-label="${esc(h.name)}默契" type="number" inputmode="numeric" required min="0" max="100" step="1" value="${Number(values?.[id])||0}">%</label>`;
 }).join('')||'<p>请先将武将加入本队，再设置默契。</p>';
 previewTacit();$('tacitDialog').showModal();$('tacitDialog').scrollTop=0;
}
$('mine').addEventListener('click',e=>{const b=e.target.closest('[data-tacit-team]');if(b)openTacit(+b.dataset.tacitTeam)});
$('tacitClose').onclick=()=>$('tacitDialog').close();
$('tacitInputs').oninput=previewTacit;
$('tacitForm').onsubmit=e=>{
 e.preventDefault();const fields=[...$('tacitInputs').querySelectorAll('input')];if(!fields.length)return;
 const values=Object.fromEntries(fields.map(f=>[f.dataset.tacitId,+f.value]));
 if(tacitDraft){Object.assign(tacitDraft.team.config.familiarity,values);tacitDraft.commit();$('tacitDialog').close()}
 else if(saveChanges('tacit',{[tacitTeam]:values}))$('tacitDialog').close();
};
function heroStarField(h,build,readOnly=false){
 const cap=build.tier+1;
 const unknown=readOnly&&(!Number.isInteger(build.stars)||build.stars<0);
 const label=esc(`${h.name} · 武将星级${unknown?'未确认':` ${build.stars}/${cap} 星`}`);
 if(unknown)return `<span class="heroStars reportStars" role="img" aria-label="${label}" title="${label}"><span class="heroStar"></span>?</span>`;
 const buttons=Array.from({length:cap},(_,i)=>{
  const n=i+1,current=n===build.stars;
  const cls=`heroStar${n<=build.stars?' lit':''}`;
  if(readOnly)return `<span class="${cls}"></span>`;
  const label=`${h.name} · ${n} 星${current?'，再次点击清零':''}`;
  return `<button type="button" class="${cls}" data-hero-star="${h.id}" data-rank="${n}" aria-pressed="${current}" aria-label="${esc(label)}" title="${esc(label)}"></button>`;
 });
 if(readOnly)return `<span class="heroStars reportStars" role="img" aria-label="${label}" title="${label}">${buttons.join('')}</span>`;
 return `<span class="heroStars" role="group" aria-label="${esc(h.name)} · ${build.stars}/${cap} 星">${buttons.join('')}</span>`;
}
function changeHeroStar(button,draft=null){
 const id=+button.dataset.heroStar,n=+button.dataset.rank,h=byHero.get(id);
 const pool=draft?.team.config||poolState,build=training(h,pool);
 if(!Number.isInteger(n)||n<1||n>build.tier+1)return;
 const next={...build,stars:build.stars===n?0:n};
 const over=spent(next)-budget(h,next,peakLevel(pool));
 if(over>0){notice(`${h.name} 降星后加点会超出 ${over} 点，请先点击头像收回加点。`,true);return}
 const root=button.closest('#peakTools,#allyPreview,#foePreview');
 const restoreFocus=()=>{
  if(root&&document.activeElement===document.body)root.querySelector(`[data-hero-star="${id}"][data-rank="${n}"]`)?.focus({preventScroll:true});
 };
 const focused=root&&button.matches(':focus-visible');
 if(draft){pool.training[id]=next;draft.commit();if(focused)restoreFocus()}
 else if(saveChanges('training',{[id]:next})&&focused)writeQueue.then(restoreFocus);
}
function teamDeck(t,i,draft=null){
  // Report snapshots allow calibration, but never recruitment or personal training.
  const snapshot=draft?.snapshot;
  const pool=t.config||(draft?{...poolState,prefix:'ally'}:poolState);
  const players=t.members.filter(Boolean),cost=players.reduce((sum,id)=>sum+trainedQuality(byHero.get(id),training(byHero.get(id),pool)).cost,0),s=positionState(t);
  const slots=positions(t).map((id,j)=>{
   const attrs=`data-team="${i}" data-slot="${j}"${draft?` data-duel-slot="${j}"`:''}`;
   if(!id&&snapshot)return `<div class="slot" ${attrs}>未识别武将${buffLine(s,j,null)}</div>`;
   if(!id)return `<button class="slot" ${attrs} data-join="${i}">＋ 选择武将${buffLine(s,j,null)}</button>`;
    const h=byHero.get(id);
    const tacit=Number((t.config?pool.familiarity:pool.tacit?.[i])?.[id])||0;
    const build=training(h,pool),left=budget(h,build,peakLevel(pool))-spent(build);
    const tactics=snapshot?pool.tacticSlots[id].map((key,k)=>{
     const skill=byTactic.get(key);
     return `<label title="${esc(skill?.effect)}"><span>战法 ${k+1}</span><b>${esc(skill?.name||'未确认')}</b></label>`;
    }).join(''):tacticFields(h,true,pool);
    const points=snapshot?`<button type="button" class="pendingPoints" data-report-points="${id}" title="调整${esc(h.name)}的星阶与属性加点">${left<0?'请收回 '+(-left):left?'待加点 '+left:'调整加点'}</button>`:
     left>0?`<button type="button" class="pendingPoints" data-train-points="${id}" title="点击分配剩余的 ${left} 点属性">待加点 ${left}</button>`:'';
    return `<div class="soldier" ${attrs}>
     <div class="deckHeroHead">
      <button type="button" data-view-hero="${id}" title="拖动换位，点击培养">${img(h.face,h.name,'soldierPic')}<strong class="deckHeroName">${esc(h.name)}</strong><small>${t.level} 级</small><small class="heroTacit">默契 ${tacit}%</small></button>
      <div class="heroProgress">${heroStarField(h,build)}${points}</div>
     </div>
     ${snapshot?'':`<button data-leave="${id}" aria-label="${h.name}离队" title="离队">×</button>`}${deckInnate(h,innateLevelField(h,pool),true,pool)}${gearSlots(id,true,false,pool)}${kitRow(id,true,pool,!snapshot)}<div class="deckTactics">${tactics}</div>${buffLine(s,j,h)}${draft?draft.footer(j):''}</div>`;
  }).join('');
  return `<section class="deck"><div class="deckTop">
   <div class="deckIdentity"><b>${draft?.title||'第 '+(i+1)+' 队'}</b><small>${players.length}/3 · ${cost} 御</small></div>
   <div class="deckLevel">等级${snapshot?t.level:levelField(true,t.level,'第'+(i+1)+'队',String(i),draft?.levelId)}</div>${armyControls(t,i,s)}
   <div class="deckActions">${draft?draft.actions:`<button type="button" data-compare-team="${i}" class="editEyes" ${players.length?'':'disabled title="请先上阵武将"'}>单队对比</button>
   <button type="button" data-consult-team="${i}" class="editEyes" aria-label="第 ${i+1} 队 AI 咨询" aria-controls="consultPanel" ${players.length?'':'disabled title="请先上阵武将"'}>AI 咨询</button>`}</div>
  </div>${slots}<div class="deckBonuses"><h4>队伍加成</h4>${badgePanel(t,i)}${armySummary(t,s)}</div></section>`;
}
function updatePeak(hero){
 $('peakTools').hidden=!hero;if(!hero)return;
 const levels=poolState.teams;
 for(const id of Object.keys(poolState.heroes))poolState.heroes[id]=levels[teamOf(+id)]?.level||1;
 const active=levels.filter(t=>t.members.some(Boolean)).length;
 const summary=`已配置 ${active}/${levels.length} 队 · `+(active?`最高 ${peakLevel()} 级 · 在队武将各获 ${Math.floor(peakLevel()/10)*10} 点等级加点`:'选择武将入队后可分配属性点');
 const left=$('peakTools').querySelector('.decks')?.scrollLeft||0;
  const researchOpen=$('researchSettings')?.open;
  const totemsOpen=$('totemSettings')?.open;
 const expanded=[...$('peakTools').querySelectorAll('.formationInfo')].map(el=>el.open);
 $('peakTools').innerHTML=`<div class="deckTop"><small>${summary}</small><small>从下方四个库拖入武将或物品 · 拖动队员可换位</small></div><div class="decks">${levels.map((t,i)=>{
  return teamDeck(t,i);
 }).join('')}</div>`;
 for(const el of $('peakTools').querySelectorAll('[data-deck-innate] select'))el.removeAttribute('title');
 $('peakTools').querySelector('.decks').scrollLeft=left;
  $('peakTools').querySelector('.decks').insertAdjacentHTML('beforebegin',researchPanel()+totemPanel());
  $('totemSettings').open=!!totemsOpen;
 const panel=$('researchSettings');
 panel.open=!!researchOpen;
 $('peakTools').querySelectorAll('.deck').forEach((deck,i)=>{
  deck.querySelector('.armySummary').insertAdjacentHTML('beforeend',tacitBadge(levels[i],i));
  if(poolState.teamNotes?.[i])deck.querySelector('.armySummary').insertAdjacentHTML('beforeend',`<button type="button" class="planNote" data-team-note="${i}">查看配队分析</button>`);
  deck.querySelectorAll('[data-slot]').forEach((el,j)=>{
   const {slot,cell,label}=formationSpot(levels[i],j);
   el.title=label+(slot<0?' · 无阵眼加成':' · 阵眼 '+cell);
  });
  deck.querySelector('.formationInfo').open=!!expanded[i];
 });
 $('peakTools').dispatchEvent(new Event('teamsupdated'));
 if(poolKind==='heroes'&&$('batchLevel')){const prev=+$('batchLevel').value;$('batchLevel').innerHTML=teamOptions(prev)}
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="joinBox" aria-labelledby="joinTitle">
 <div class="top"><h3 id="joinTitle"></h3><button id="joinClose">关闭</button></div>
 <div class="joinTools">
  <div id="joinCamps" role="group" aria-label="按阵营筛选">${['',...camps].map(c=>`<button type="button" data-join-camp="${c}" aria-pressed="false">${c||'全部'}</button>`).join('')}</div>
  <input type="search" id="joinSearch" placeholder="搜索武将姓名" aria-label="搜索池内武将">
 </div>
 <div class="joinSummary"><span id="joinCount" role="status"></span><span>品质 ↓　等级 ↓　星级 ↓</span></div>
 <div id="joinCandidates"></div></dialog>`);
let joinIndex=0,joinSlot=0,joinCamp='',joinDraft=null;
function openJoin(index,slot,draft=null){
 joinIndex=index;joinSlot=slot;joinDraft=draft;joinCamp='';$('joinSearch').value='';
 const team=draft?.team??poolState.teams[index];
 $('joinSearch').setAttribute('aria-label',draft?.away?'搜索全部武将':'搜索池内武将');
 $('joinTitle').textContent=`选择武将 · ${draft?.title||'第 '+(index+1)+' 队'} · ${team.level} 级`;
 joinChoices();$('joinBox').showModal();
}
function joinChoices(){
 const q=normalize($('joinSearch').value.trim());
 const rows=[];
 for(const h of heroes){
  if((!joinDraft?.away&&!poolState.heroes[h.id])||(joinCamp&&h.camp!==joinCamp)||!normalize(h.name).includes(q))continue;
  const source=joinDraft?joinDraft.team.members.indexOf(h.id):teamOf(h.id);
  if(source===(joinDraft?joinSlot:joinIndex))continue;
  const pool=joinDraft?.team.config;
  const build=training(h,(joinDraft?.away||pool?.training[h.id])?pool:poolState);
  const level=(joinDraft?.away||joinDraft&&source>=0)?joinDraft.team.level:poolState.heroes[h.id];
  const status=joinDraft?(source<0?'可上阵':`与第 ${source+1} 位交换`):(source<0?'未入队':`从第 ${source+1} 队调入`);
  rows.push({h,status,quality:trainedQuality(h,build).quality,level,stars:build.stars});
 }
 rows.sort((a,b)=>b.quality-a.quality||b.level-a.level||b.stars-a.stars||a.h.id-b.h.id);
 for(const button of $('joinCamps').children)button.ariaPressed=String(button.dataset.joinCamp===joinCamp);
 $('joinCount').textContent=`可选 ${rows.length} 人`;
 const list=$('joinCandidates');
 list.innerHTML=rows.map(({h,status,quality,level,stars})=>`<button type="button" data-recruit="${h.id}" data-quality="${quality}" title="${esc(h.name)} · ${kitGrades[quality]}色品质">
  ${img(h.face,h.name,'soldierPic')}<span><strong>${esc(h.name)}</strong> <span class="joinCamp">${esc(h.camp)}</span>
  <small class="joinStats">${level} 级 · ${stars} 星</small><small>${status}</small></span>
 </button>`).join('')||`<p>${joinCamp||q?'没有匹配的武将，请切换阵营或修改姓名。':'暂无可选武将，请先从武将名册添加。'}</p>`;
 list.scrollTop=0;
}
$('joinCamps').onclick=e=>{
 const button=e.target.closest('[data-join-camp]');if(!button)return;
 joinCamp=button.dataset.joinCamp;joinChoices();
};
$('joinSearch').oninput=joinChoices;$('joinClose').onclick=()=>$('joinBox').close();
$('joinCandidates').onclick=e=>{
 const b=e.target.closest('[data-recruit]');if(!b)return;
 const id=+b.dataset.recruit;$('joinBox').close();
 if(joinDraft)joinDraft.recruit(joinSlot,id);else placeHero(id,joinIndex,joinSlot);
};
$('peakTools').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.scanKit)return window.scanHeroKit(+b.dataset.scanKit);
 if(b.dataset.heroStar)return changeHeroStar(b);
 if(b.matches('.treasureStar')){
  const index=Array.from(b.parentElement.children).indexOf(b);
  changeTreasureStars(b);
  if(!e.detail)writeQueue.then(()=>{
   if(document.activeElement===document.body)$('peakTools').querySelectorAll(`button[data-treasure-stars="${b.dataset.treasureStars}"]`)[index]?.focus({preventScroll:true});
  });
  return;
 }
 const {join,leave,viewHero,trainPoints}=b.dataset;
 if(join!==undefined)openJoin(+join,+b.dataset.slot);
 if(leave)assignHeroes([+leave],-1);
 if(viewHero||trainPoints)openTraining(byHero.get(+(viewHero||trainPoints)),b);
};
function changePersonalDeckField(field,index){
 if(field.matches('[data-treasure-quality]'))return changeTreasureQuality(field);
 if(field.matches('[data-treasure-stars]'))return changeTreasureStars(field);
 if(field.matches('[data-innate-level]'))return changeInnateLevel(field);
 if(field.matches('.deckTreasureFields select[data-level]')){
  const item=+field.dataset.level,level=+field.value,previous=poolState.items[item];
  if(previous&&previous!==level&&!saveChanges('items',{[item]:level}))field.value=previous;
  return;
 }
 if(field.matches('[data-wear-skill]'))return changeTactic(field);
 const {research}=field.dataset;
 if(research!==undefined){
  if(!field.reportValidity())return;
  return saveChanges('research',{[research]:field.value===''?null:+field.value});
 }
 const i=field.id==='allyLevel'?index:field.dataset.level;if(i===undefined)return;
 const team=poolState.teams[i];
 if(!checkLevel(field)||(team.level!==+field.value&&!saveChanges('teams',{[i]:{...team,level:+field.value}})))field.value=team.level;
}
$('peakTools').onchange=e=>changePersonalDeckField(e.target);
document.body.insertAdjacentHTML('beforeend',`<dialog id="trainingBox" aria-labelledby="trainTitle"><div class="top"><h3 id="trainTitle"></h3><button id="trainCancel">取消</button></div><div id="trainBody"></div></dialog>`);
let editor;
function openTraining(h,card,draft=null){
 const pool=draft?.team.config||poolState;
 const box=$('trainingBox'),r=card.getBoundingClientRect();
 editor={h,b:structuredClone(training(h,pool)),level:draft?.team.level??pool.heroes[h.id],draft};
 const deployed=!!draft||teamOf(h.id)>=0;
 $('trainTitle').textContent=h.name+(deployed?' · 星阶与加点':' · 星阶');
 $('trainBody').innerHTML=`<div class="trainIntro">${img(h.face,h.name,'heroPic')}<div><b>${h.tags.join(' · ')}</b><small id="trainMeta"></small></div></div><div class="trainStars"><select id="trainTier" aria-label="武将品质">${h.byQuality.map(q=>opt(q.quality,q.grade)).join('')}</select><div id="trainStars"></div></div><div class="trainBalance"><span id="trainSource"></span><strong id="trainLeft"></strong></div><div id="attrRows"></div><small>每次升星或进阶 +10 点。四维按队伍等级成长，未入队按 1 级预览。等级加点取所有队伍中的最高等级。</small><div class="line"><button id="resetPoints">重置加点</button><button id="trainSave" class="primary">保存培养</button></div>`;
 if(draft)$('attrRows').nextElementSibling.textContent=`演练副本 · 每次升星或进阶 +10 点。等级加点按 ${peakLevel(pool)} 级计算。`;
 else $('trainBody').querySelector('.trainIntro').insertAdjacentHTML('afterend',`<div id="trainingGear">${gearSlots(h.id)}</div>${kitRow(h.id)}`);
 $('trainTier').value=String(editor.b.tier);
 if(!deployed){
  $('trainBody').querySelector('.trainBalance').hidden=true;
  $('trainBody').querySelector('.trainBalance').style.display='none';
  $('attrRows').nextElementSibling.textContent='未入队，按 1 级预览。入队后可以分配属性点，原有分配将在入队后恢复。';
  $('resetPoints').textContent='清除原分配';
  $('trainSave').textContent='保存星阶';
 }
 $('trainTier').onchange=e=>{editor.b.tier=+e.target.value;editor.b.stars=0;drawTraining()};
 $('trainStars').onclick=e=>{
  const button=e.target.closest('[data-hero-star]');if(!button)return;
  const rank=+button.dataset.rank,focused=button.matches(':focus-visible');
  editor.b.stars=editor.b.stars===rank?0:rank;
  drawTraining();
  if(focused)$('trainStars').querySelector(`[data-rank="${rank}"]`)?.focus({preventScroll:true});
 };
 $('resetPoints').onclick=()=>{editor.b.points.fill(0);drawTraining()};
 $('trainSave').onclick=()=>{
  if(draft){pool.training[h.id]=editor.b;draft.commit(draft.team);box.close()}
  else if(saveChanges('training',{[h.id]:editor.b}))box.close();
 };
 drawTraining();box.showModal();box.scrollTop=0;
 const dest=box.getBoundingClientRect();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)box.animate([{transform:`translate(${r.left+r.width/2-dest.left-dest.width/2}px,${r.top+r.height/2-dest.top-dest.height/2}px) scale(${Math.min(.8,r.width/dest.width)},${Math.min(.8,r.height/dest.height)})`,opacity:.45},{transform:'none',opacity:1}],{duration:235,easing:'cubic-bezier(.2,.8,.2,1)'});
}
$('trainCancel').onclick=()=>$('trainingBox').close();
function drawTraining(){
 const {h,b,level,draft}=editor,pool=draft?.team.config||poolState,q=trainedQuality(h,b);
 $('trainMeta').textContent=`${h.camp} · ${q.grade} ${b.stars} 星 · ${q.cost} 御 · ${draft?draft.title:teamOf(h.id)<0?'未入队':`第 ${teamOf(h.id)+1} 队`} · ${level} 级`;
 $('trainStars').innerHTML=heroStarField(h,b);
 // Match the client's local panel: sum fixed-point values before flooring.
 // Global research belongs in the separate combat estimate below.
 const flatTech=statBonuses(pool),inTeam=!!draft||teamOf(h.id)>=0;
 const unlocked=peakLevel(pool)>=30;
 const extra=(kind,name)=>unlocked?kitAmount(h.id,kind,name,pool):0;
 const totals=q.stats.map(([name,base,g],i)=>(Math.round(base*10000)+Math.round(g*10000)*(inTeam?level-1:0)+(inTeam?b.points[i]:0)*10000+(extra('weapon',name)+extra('mount',name))*100)/10000);
 const breakdown=`<details><summary>面板计算明细</summary>${q.stats.map(([name,base,g],i)=>`<p>${name}：${base} + ${g.toFixed(2)} × ${inTeam?level-1:0} + 加点 ${inTeam?b.points[i]:0} + 战具 ${(extra('weapon',name)/100).toFixed(2)} + 坐骑 ${(extra('mount',name)/100).toFixed(2)} = ${totals[i].toFixed(2)} → ${Math.floor(totals[i])}</p>`).join('')}<small>基础属性合计后向下取整，条件技能不直接加进面板。</small></details>`;
 const statLine=i=>`<span>${q.stats[i][0]}<strong>${Math.floor(totals[i])}</strong><small style="display:block">成长 +${q.stats[i][2].toFixed(2)}</small></span>`;
 if(!inTeam){
  $('resetPoints').hidden=!spent(b);
  $('attrRows').innerHTML=q.stats.map((_,i)=>`<div class="attrLine">${statLine(i)}</div>`).join('')+breakdown;
  return;
 }
 const peak=peakLevel(pool);
 const total=budget(h,b,peak),left=total-spent(b),earned=10*Math.floor(peak/10);
 $('trainSource').textContent=`等级 ${earned} + 星阶 ${total-earned} · 已分 ${spent(b)}`;
 $('trainLeft').textContent=left<0?`请收回 ${-left} 点`:`剩余 ${left} 点`;
 $('trainSave').disabled=left<0;
 const team=draft?.team??poolState.teams[teamOf(h.id)],s=positionState(team),slot=team.members.indexOf(h.id);
 $('attrRows').innerHTML=q.stats.map(([name],i)=>`<div class="attrLine">${statLine(i)}<button data-attr="${i}" data-add="-1" ${!b.points[i]?'disabled':''}>−</button><input type="number" inputmode="numeric" min="0" max="${Math.max(b.points[i],b.points[i]+left)}" aria-label="${name}加点" data-attr="${i}" value="${b.points[i]}"><button data-attr="${i}" data-add="1" ${left<=0?'disabled':''}>+</button><button data-attr="${i}" data-add="${left}" ${left<=0?'disabled':''}>全加</button></div>`).join('');
 $('attrRows').insertAdjacentHTML('beforeend',breakdown+statBreakdown(pool));
 const speed=h.arms.includes(s.family)?s.rule.initiative:0;
 const pct=s.techActive?s.rule.rates[s.trained]:0,flat=s.techActive&&s.trained===10&&s.family===4?10:0;
 const projected=totals.map((v,i)=>`${q.stats[i][0]} ${((v+(flatTech[q.stats[i][0]]||0))*(1+(i===3?speed:pct)/100)+(i===3?0:flat)).toFixed(2)}`).join(' · ');
 $('attrRows').insertAdjacentHTML('beforeend',`<div class="battlePreview"><b>${s.shape.name} · ${s.troop?.name||'未选兵种'}</b>${buffLine(s,slot,h)}<small>兵系加成后试算：${projected}</small></div>`);
}
$('trainBody').addEventListener('click',e=>{
 const button=e.target.closest('#attrRows button[data-add]');if(!button)return;
 const {attr,add}=button.dataset;
 editor.b.points[attr]+=Number(add);drawTraining();
});
$('trainBody').addEventListener('change',e=>{
 const el=e.target;if(!el.matches('#attrRows input[data-attr]'))return;
 editor.b.points[el.dataset.attr]=Math.min(+el.max,Math.max(0,Math.floor(+el.value)));
 drawTraining();
});
$('trainBody').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();e.target.blur()}});
function setPad(pad,value,commit){
 const field=pad.querySelector('input');field.value=Math.min(50,Math.max(1,value));
 field.dispatchEvent(new Event('input',{bubbles:true}));
 if(commit)field.dispatchEvent(new Event('change',{bubbles:true}));
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-step]');if(!btn)return;
 const pad=btn.closest('.levelPad');setPad(pad,+pad.querySelector('input').value+Number(btn.dataset.step),true);
});
document.addEventListener('pointerdown',e=>{
 const grip=e.target.closest('.scrub');if(!grip||e.button!==0)return;
 e.preventDefault();const pad=grip.closest('.levelPad'),start=+pad.querySelector('input').value;
 grip.setPointerCapture(e.pointerId);
 grip.onpointermove=p=>{const x=p.clientX-e.clientX,y=e.clientY-p.clientY;setPad(pad,start+Math.round((Math.abs(x)>Math.abs(y)?x:y)/4),false)};
 grip.onpointerup=()=>{grip.onpointermove=null;setPad(pad,+pad.querySelector('input').value,true)};
 grip.onpointercancel=()=>{grip.onpointermove=null;setPad(pad,start,false)};
});
function dropLibraryItem(d,hero,slot){
 if(!hero){notice('请拖到已上阵的武将身上',true);return}
 if(d.kind==='treasure'){
  const pair=gearPair(hero);
  if(slot==null&&pair.includes(d.id))return;
  if(slot==null)slot=pair.indexOf(null);
  if(slot<0){
   $('replaceSlots').innerHTML=pair.map((item,i)=>`<button data-replace="${i}">${img(byItem.get(item).icon,byItem.get(item).name,'wearIcon')}替换 ${i+1} · ${esc(byItem.get(item).name)}</button>`).join('');
   $('replaceTitle').textContent=`${byHero.get(hero).name} · 佩戴${byItem.get(d.id).name}`;
   $('replaceSlots').onclick=e=>{const b=e.target.closest('[data-replace]');if(b){$('replaceDialog').close();dropLibraryItem(d,hero,+b.dataset.replace)}};
   $('replaceDialog').showModal();return;
  }
  wearing={id:hero,index:slot};wearItem(d.id);return;
 }
 const entry=poolState.kitLibrary[d.key];if(!entry||entry.owner===String(hero))return;
 kitOwner=hero;kitKind=d.kind;kitKey=kitEntries(kitKind).find(([,x])=>x.owner===String(hero))?.[0];
 storeKit(entry.piece,d.key);
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="replaceDialog"><div class="top"><h3 id="replaceTitle"></h3><button id="replaceCancel">取消</button></div><div id="replaceSlots"></div></dialog><div id="dropDock" hidden></div>`);
$('replaceCancel').onclick=()=>$('replaceDialog').close();
function showDropDock(kind){
 const dock=$('dropDock');
 dock.innerHTML=poolState.teams.map((team,i)=>`<div class="dropTeam"><b>${i+1} 队</b>${positions(team).map((id,j)=>`<div class="dockCell" data-team="${i}" data-slot="${j}" data-member="${id||''}">${id?esc(byHero.get(id).name):kind==='hero'?'＋':'—'}</div>`).join('')}</div>`).join('');
 dock.hidden=false;
}
function enableHeroDrag(){
 const mine=$('mine'),selector='.trained .personalTitle,[data-view-hero],[data-drag-treasure],[data-drag-kit]';
 let state,frame,blockClick=false;
 function highlight(){
  const under=document.elementFromPoint(state.x,state.y);
  const hit=under?.closest('#peakTools [data-slot],#dropDock [data-slot]');
  const target=hit&&+(hit.dataset.member||hit.querySelector('[data-view-hero]')?.dataset.viewHero||0);
  const sub=state.kind==='treasure'?(under?.closest('[data-wear][data-index]')||under?.closest('.deckTreasure')?.querySelector('[data-wear]')):null;
  if(hit===state.hit&&sub===state.sub)return;
  state.sub?.classList.remove('dropSlot');state.sub=sub;
  state.hit?.classList.remove('dropHere');state.hit=hit;state.target=target;
  if(state.kind==='hero'||target)hit?.classList.add('dropHere');
  sub?.classList.add('dropSlot');
  if(state.kind==='hero')state.label.textContent=!hit?'拖入队伍':!target?'放入此位':target===state.id?'原位':teamOf(state.id)<0?'替换队员':'交换位置';
  else state.label.textContent=target?`${byHero.get(target).name}${sub?' · 宝物 '+(+sub.dataset.index+1):' · 穿戴'}`:'拖到武将身上';
 }
 function scroll(){
  frame=0;if(!state?.ghost)return;
  const {x,y}=state,rail=$('peakTools').querySelector('.decks');
  if(document.elementFromPoint(x,y)?.closest('#dropDock'))return;
  const r=rail.getBoundingClientRect(),dy=y<54?-16:y>innerHeight-54?16:0;
  const dx=y>=r.top&&y<=r.bottom?(x<r.left+30?-10:x>r.right-30?10:0):0;
  if(!dx&&!dy)return;
  if(dy)window.scrollBy(0,dy);if(dx)rail.scrollLeft+=dx;
  highlight();frame=requestAnimationFrame(scroll);
 }
 function finish(commit){
  if(!state)return;
  const d=state,{source,id,ghost,hit,pointer}=d;state=null;
  cancelAnimationFrame(frame);frame=0;
  if(source.isConnected&&source.hasPointerCapture(pointer))source.releasePointerCapture(pointer);
  if(!ghost)return;
  blockClick=true;source.classList.remove('dragOrigin');hit?.classList.remove('dropHere');
  document.body.classList.remove('movingHero');ghost.remove();
  $('dropDock').hidden=true;d.sub?.classList.remove('dropSlot');
  if(commit&&hit?.isConnected){
   if(d.kind==='hero')placeHero(id,+hit.dataset.team,+hit.dataset.slot);
   else dropLibraryItem(d,d.target,d.sub?+d.sub.dataset.index:null);
  }
 }
 mine.addEventListener('pointerdown',e=>{
  blockClick=false;
  const source=e.target.closest(selector);
  if(!source||e.button!==0||!e.isPrimary||e.altKey||state)return;
  const key=source.dataset.dragKit,entry=key&&poolState.kitLibrary[key];
  const id=+(source.dataset.open||source.dataset.viewHero||source.dataset.dragTreasure||entry?.piece.id);
  const kind=entry?heroGear.items[id].kind:source.dataset.dragTreasure?'treasure':'hero';
  state={source,id,kind,key,pointer:e.pointerId,x:e.clientX,y:e.clientY};
  source.setPointerCapture(e.pointerId);
 });
 mine.addEventListener('dragstart',e=>{if(e.target.closest(selector))e.preventDefault()});
 mine.addEventListener('contextmenu',e=>{if(state)e.preventDefault()});
 window.addEventListener('pointermove',e=>{
  if(!state||state.pointer!==e.pointerId)return;
  if(!state.ghost){
   if(Math.hypot(e.clientX-state.x,e.clientY-state.y)<6)return;
   const h=state.kind==='hero'?byHero.get(state.id):state.kind==='treasure'?byItem.get(state.id):heroGear.items[state.id];
   state.ghost=document.createElement('div');state.ghost.className='heroGhost';
   state.ghost.innerHTML=`${img(h.face||h.icon,h.name,'soldierPic')}<div><b>${esc(h.name)}</b><small>拖入队伍</small></div>`;
   if(state.source.closest('#poolRows')&&$('peakTools').querySelector('.decks').getBoundingClientRect().top<0)showDropDock(state.kind);
   state.label=state.ghost.querySelector('small');document.body.append(state.ghost);
   state.source.classList.add('dragOrigin');document.body.classList.add('movingHero');
  }
  state.x=e.clientX;state.y=e.clientY;
  state.ghost.style.transform=`translate(${Math.min(innerWidth-138,state.x+12)}px,${Math.max(0,state.y-64)}px)`;
  highlight();if(!frame)frame=requestAnimationFrame(scroll);
 },true);
 window.addEventListener('pointerup',e=>{if(state?.pointer===e.pointerId){if(state.ghost){state.x=e.clientX;state.y=e.clientY;highlight()}finish(true)}},true);
 window.addEventListener('click',e=>{if(blockClick&&e.detail){blockClick=false;e.preventDefault();e.stopImmediatePropagation()}},true);
 window.addEventListener('pointerdown',()=>{blockClick=false},true);
 window.addEventListener('pointercancel',()=>finish(false));window.addEventListener('blur',()=>finish(false));
 window.addEventListener('keydown',e=>{if(e.key==='Escape')finish(false)});
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="layoutDialog" aria-labelledby="layoutTitle"><div class="top"><h3 id="layoutTitle"></h3><button id="exitLayout">取消</button></div><div class="layoutBody">
 <div id="shapePicker" role="group" aria-label="选择阵型"></div><div id="shapeInfo"></div>
 <p>拖动武将到任意空格，拖到另一名武将上可互换。也可先点武将，再点目标格。只有金色阵眼提供阵型加成。</p>
 <div class="enemySide">敌方方向 ↑</div><div id="layoutGrid"></div><p id="layoutHint" role="status"></p>
 <div id="boardLegend"></div><div id="stonePanel"><div class="line"><b>阵石预配</b><button id="clearStones">清空阵石</button></div><div id="stoneShelf"></div><p id="stoneDesc"></p><div id="stoneBenefits"></div></div>
 <div class="line"><button id="resetLayout">恢复默认站位</button><button class="primary" id="saveLayout">保存阵型与站位</button></div></div></dialog>`);
let layoutIndex=0,layoutCells=[],pickedCell=null,eyeDrag=null,layoutStones={},selectedStone=null;
const layoutBox=$('layoutDialog');
let layoutShape=15501;
const shapeDrafts=new Map();
function layoutBoard(){return boardFor(layoutShape)}
let layoutDraft;
const layoutSource=()=>layoutDraft?.team??poolState.teams[layoutIndex];
function layoutTeam(){return {...layoutSource(),shape:layoutShape,cells:layoutCells,stones:layoutStones}}
function pickShape(id){
 if(id===layoutShape||!armyRules.shapes[id])return;
 cancelEyeDrag();shapeDrafts.set(layoutShape,{cells:[...layoutCells],stones:{...layoutStones}});
 layoutShape=id;const draft=shapeDrafts.get(id);
 layoutCells=[...(draft?.cells||layoutBoard().eyes)];layoutStones={...draft?.stones};
 selectedStone=null;pickedCell=null;paintLayout();
}
$('shapePicker').onclick=e=>{const b=e.target.closest('[data-preview-shape]');if(b)pickShape(+b.dataset.previewShape)};
function stoneCells(sid,anchor,board=layoutBoard()){
 const cells=[];
 for(const [dy,dx] of armyRules.pieces[sid].cells){
  const r=Math.floor(anchor/9)+dy,c=anchor%9+dx;
  if(board.matrix[r]?.[c]!=='1')return null;
  cells.push(9*r+c);
 }
 return cells;
}
function occupiedCells(stones=layoutStones,board=layoutBoard()){
 const used=new Map();
 for(const [id,a] of Object.entries(stones)){
  if(!board.stones.includes(+id)||!armyRules.pieces?.[id]||!Number.isInteger(a))continue;
  for(const p of stoneCells(id,a,board)||[])used.set(p,id);
 }
 return used;
}
function placement(sid,p,used){
 for(const [dy,dx] of armyRules.pieces[sid].cells){
  const anchor=p-dy*9-dx,cells=stoneCells(sid,anchor);
  if(cells?.includes(p)&&cells.every(k=>!used.has(k)&&!layoutCells.includes(k)))return {anchor,cells};
 }
 return null;
}
function iconForStone(piece){
 const min=Math.min(...piece.cells.map(c=>c[1]));
 return `<span class="stoneGlyph" aria-hidden="true">${piece.cells.map(([y,x])=>`<i style="grid-area:${y+1}/${x-min+1}"></i>`).join('')}</span>`;
}
function stoneText(id){const p=armyRules.pieces[id];return esc(p.name)+(p.description?' · '+esc(p.description):'')}
function renderStones(board,used){
 const t=layoutTeam();
 $('stoneShelf').innerHTML=board.stones.map(id=>{
  const piece=armyRules.pieces[id],placed=layoutStones[id]!=null;
  return `<button type="button" data-piece="${id}" class="pieceQ${piece.quality}" aria-pressed="${String(id)===selectedStone}" title="${stoneText(id)}">${iconForStone(piece)}${esc(piece.name)}${placed?' ✓':''}</button>`;
 }).join('');
 $('stoneDesc').textContent=selectedStone?`${armyRules.pieces[selectedStone].name} · ${armyRules.pieces[selectedStone].description||'按图形放置'}${document.querySelector('#layoutGrid .canPlace')?'':'（没有合适的空位）'}`:'按当前阵型的阵石库预配，阵石按图示形状占格，不能覆盖武将、重叠或占用阵眼。';
 $('stoneBenefits').innerHTML=board.eyes.map((p,eye)=>{
  const slot=layoutCells.indexOf(p),h=slot>=0?byHero.get(t.members[slot]):null,near=adjacentStones(used,p);
  return `<div><b>${eyeNames[eyeMap[t.shape||15501][eye]-1]} · ${h?esc(h.name):'空位'}</b><small>${[...near].map(stoneText).join('；')||'周围八格无阵石'}</small></div>`;
 }).join('');
 $('clearStones').disabled=!used.size;
}
function paintLayout(message=''){
 const t=layoutTeam(),s=armyState(t),map=eyeMap[layoutShape],live=layoutSource().shape||15501;
 $('layoutTitle').textContent=`${layoutDraft?.title||'第 '+(layoutIndex+1)+' 队'} · 阵型与站位`;
 const picker=$('shapePicker');
 if(picker.dataset.current!==String(live)){
  picker.dataset.current=String(live);
  picker.innerHTML=Object.entries(armyRules.shapes).map(([id,shape])=>`<button type="button" data-preview-shape="${id}">${img(shape.icon,'','shapeMark')}<span>${esc(shape.name)}</span>${+id===live?'<small>使用中</small>':''}</button>`).join('');
 }
 for(const b of picker.children)b.ariaPressed=String(+b.dataset.previewShape===layoutShape);
 $('shapeInfo').innerHTML=`<b>${esc(s.shape.name)}</b> ${esc(s.shape.desc)}<small>默认阵位：${map.map((p,j)=>`${j+1} 号 ${eyeNames[p-1]}`).join('　')}</small>`;
 const board=layoutBoard(),used=occupiedCells(),cells=[...board.matrix.join('')].map((v,i)=>v==='0'?-1:i).filter(i=>i>=0);
 const cols=cells.map(i=>i%9),x0=Math.min(...cols),y0=Math.floor(cells[0]/9);
 $('layoutGrid').style.setProperty('--columns',Math.max(...cols)-x0+1);
 $('layoutGrid').innerHTML=cells.map(p=>{
  const style=`grid-area:${Math.floor(p/9)-y0+1}/${p%9-x0+1}`;
  const eye=board.eyes.indexOf(p),slot=layoutCells.indexOf(p),h=byHero.get(t.members[slot]);
  const attrs=`type="button" style="${style}" data-cell="${p}" ${eye>=0?`data-eye="${eye}"`:`data-pad="${p}"`}`;
  if(h){
   const spot=formationSpot(t,slot),label=esc(`${spot.label} · 队位 ${slot+1} · ${h.name} · ${spot.bonus}`);
   return `<button ${attrs} class="heroCell" title="${label}" aria-label="${label}" aria-pressed="${pickedCell===p}">${img(h.face,h.name,'eyeFace')}<strong>${esc(h.name)}</strong></button>`;
  }
  if(eye>=0){
   const name=slot>=0?`队位 ${slot+1}`:'空阵眼',label=esc(`${eyeNames[map[eye]-1]} · ${name} · ${s.shape.rows[eye][1]}`);
   return `<button ${attrs} class="emptyEye" title="${label}" aria-label="${label}"><span class="eyeFace">${slot>=0?slot+1:'＋'}</span><strong>${name}</strong></button>`;
  }
  const id=used.get(p),piece=armyRules.pieces[id],ok=selectedStone&&!id&&placement(selectedStone,p,used);
  return `<button ${attrs} class="${id?'occupied pieceQ'+piece.quality:ok?'canPlace':''}" title="${id?'卸下'+esc(piece.name):'阵台 · 可放置武将或阵石'}" aria-label="阵台 ${p+1}${id?' '+esc(piece.name):''}">${id?esc(piece.name):'＋'}</button>`;
 }).join('');
 $('boardLegend').innerHTML=`<b>${cells.length} 格 · 3 阵眼 · ${cells.length-3} 阵台</b>`+layoutCells.map((p,j)=>{
  const {label,bonus}=formationSpot(t,j);
  return `<span>${esc(byHero.get(t.members[j])?.name||'空位')} · ${label} · ${esc(bonus)}</span>`;
 }).join('');
 renderStones(board,used);
 $('layoutHint').textContent=message||(pickedCell!==null?'已选中武将，请点目标格。再次点击原位取消选择。':selectedStone?'点击高亮格放置阵石。':'');
}
// 空队位仍可接收队员，但不要让离队武将或空位占用可放阵石的阵台。
function releaseEmptyPads(){
 const eyes=layoutBoard().eyes;
 layoutCells.forEach((p,j)=>{
  if(!layoutSource().members[j]&&!eyes.includes(p))layoutCells[j]=eyes.find(eye=>!layoutCells.includes(eye));
 });
}
function moveHeroToken(from,to){
 const a=layoutCells.indexOf(from);if(a<0||!layoutSource().members[a])return false;
 if(from===to){pickedCell=null;paintLayout();return true}
 const used=occupiedCells();
 if(used.has(to)){pickedCell=null;paintLayout('该格已放置阵石，请先卸下阵石再放置武将。');return false}
 moveCell(layoutCells,a,to);releaseEmptyPads();pickedCell=null;selectedStone=null;paintLayout();return true;
}
function editLayout(i,draft=null){
 layoutIndex=i;layoutDraft=draft;shapeDrafts.clear();layoutShape=layoutSource().shape||15501;
 layoutCells=teamCells(layoutSource());layoutStones={...layoutSource().stones};
 releaseEmptyPads();selectedStone=null;pickedCell=null;paintLayout();layoutBox.showModal();layoutBox.scrollTop=0;
}
$('stoneShelf').onclick=e=>{
 const b=e.target.closest('[data-piece]');if(!b)return;
 const key=b.dataset.piece;
 if(layoutStones[key]!=null){delete layoutStones[key];selectedStone=key}
 else selectedStone=selectedStone===key?null:key;
 pickedCell=null;paintLayout();
};
$('clearStones').onclick=()=>{layoutStones={};selectedStone=null;paintLayout()};
$('peakTools').addEventListener('click',e=>{const btn=e.target.closest('[data-layout]');if(btn)editLayout(+btn.dataset.layout)});
$('exitLayout').onclick=()=>$('layoutDialog').close();
$('resetLayout').onclick=()=>{layoutCells=[...layoutBoard().eyes];pickedCell=null;selectedStone=null;paintLayout()};
$('saveLayout').onclick=()=>{
 const original=layoutSource();
 if(layoutShape!==(original.shape||15501)&&Object.keys(original.stones||{}).length&&!confirm('保存新阵型会替换原有阵石布局，确认保存？'))return;
 const team={...original,shape:layoutShape,stones:{...layoutStones}};
 setTeamCells(team,layoutCells);
 if(layoutDraft?layoutDraft.commit(team):saveChanges('teams',{[layoutIndex]:team}))$('layoutDialog').close();
};
const eyeGrid=$('layoutGrid');
eyeGrid.onpointerover=e=>{
 if(!selectedStone)return;const el=e.target.closest('.canPlace');
 eyeGrid.querySelectorAll('.stonePreview').forEach(n=>n.classList.remove('stonePreview'));
 if(!el)return;
 const where=placement(selectedStone,+el.dataset.pad,occupiedCells());
 for(const p of where?.cells||[])eyeGrid.querySelector(`[data-pad="${p}"]`).classList.add('stonePreview');
};
eyeGrid.onpointerleave=()=>eyeGrid.querySelectorAll('.stonePreview').forEach(n=>n.classList.remove('stonePreview'));
eyeGrid.ondragstart=e=>e.preventDefault();
eyeGrid.onclick=e=>{
 const cell=e.target.closest('[data-cell]');if(!cell)return;
 const p=+cell.dataset.cell,board=layoutBoard(),onEye=board.eyes.includes(p);
 if(pickedCell!==null){moveHeroToken(pickedCell,p);return}
 const slot=layoutCells.indexOf(p),t=layoutTeam(),hero=slot>=0&&byHero.get(t.members[slot]);
 if(hero){selectedStone=null;pickedCell=p;paintLayout();return}
 if(onEye){
  $('layoutHint').textContent='这是空阵眼，可把武将拖到这里占位，或先点击一名武将再点此处。';
  return;
 }
 const used=occupiedCells(),id=used.get(p);
 if(id){delete layoutStones[id];selectedStone=null;paintLayout();return}
 if(!selectedStone){$('layoutHint').textContent='这是阵台：可把武将拖到这里占位（无阵眼加成），或先从下方选择阵石。';return}
 const pos=placement(selectedStone,p,used);
 if(!pos){$('layoutHint').textContent='该位置放不下这块阵石，请选高亮格。';return}
 layoutStones[selectedStone]=pos.anchor;selectedStone=null;paintLayout();
};
eyeGrid.onpointerdown=e=>{
 const el=e.target.closest('.heroCell');if(!el||!e.isPrimary||e.button!==0)return;
 eyeDrag={el,cell:+el.dataset.cell,x:e.clientX,y:e.clientY,id:e.pointerId};el.setPointerCapture(e.pointerId);
};
function cancelEyeDrag(){
 if(!eyeDrag)return;
 eyeDrag.el.classList.remove('eyeMoving');eyeDrag.target?.classList.remove('eyeTarget');eyeDrag.denied?.classList.remove('eyeDenied');eyeDrag.ghost?.remove();eyeDrag=null;
}
eyeGrid.onpointermove=e=>{
 const d=eyeDrag;if(!d||e.pointerId!==d.id)return;
 if(!d.ghost){
  if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;
  d.ghost=d.el.querySelector('.eyeFace').cloneNode(true);d.ghost.classList.add('eyeGhost');$('layoutDialog').append(d.ghost);d.el.classList.add('eyeMoving');
 }
 d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';
 d.target?.classList.remove('eyeTarget');d.denied?.classList.remove('eyeDenied');d.target=d.denied=null;
 const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('#layoutGrid [data-cell]');
 if(hit&&hit!==d.el){
  if(hit.classList.contains('occupied')){d.denied=hit;hit.classList.add('eyeDenied')}
  else{d.target=hit;hit.classList.add('eyeTarget')}
 }
};
eyeGrid.onpointerup=e=>{
 const d=eyeDrag;if(!d||e.pointerId!==d.id)return;
 const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('#layoutGrid [data-cell]');cancelEyeDrag();
 if(!d.ghost)return;
 const stop=event=>{event.preventDefault();event.stopImmediatePropagation()};
 eyeGrid.addEventListener('click',stop,{capture:true,once:true});setTimeout(()=>eyeGrid.removeEventListener('click',stop,true),0);
 if(hit)moveHeroToken(d.cell,+hit.dataset.cell);
};
eyeGrid.onpointercancel=cancelEyeDrag;$('layoutDialog').onclose=cancelEyeDrag;
enableHeroDrag();
marquee($('grid'),'.card','heroes');marquee($('tacticGrid'),'.choiceWrap','items');marquee($('poolRows'),'.personalCard','mine');
syncPool();
if(!playerName&&location.hash.startsWith('#import='))permitted();
// Keep one navigation snapshot per browser tab. Never serialize a form or a dialog's HTML.
const viewKey='dianjiang.reload.v1';
function rememberView(){
 const page=$('systemSettings')?.ariaPressed==='true'?'settings':reportsTab.ariaPressed==='true'?'reports':drillTab.ariaPressed==='true'?'drill':$('mine').hidden?tab:'mine';
 const fields=page==='mine'?['poolQuery']:page==='hero'?['query',...filters]:['tacticName','tacticType'];
  const state={page,kind:poolKind,account:playerName,arm,y:scrollY,fields:Object.fromEntries(fields.map(id=>[id,$(id).value]))};
  if(page==='drill')state.comparing=!!window.drillComparing?.();
 if(page==='mine')state.ids=[...selected];
 if($('viewer').open&&active){
  state.profile={id:active.id,quality,level,art:$('artView').open,scroll:$('viewer').scrollTop,
   expanded:[...$('detail').querySelectorAll('details')].map(d=>d.open)};
 }
 if($('trainingBox').open&&editor)state.training=editor.h.id;
 if($('layoutDialog').open)state.layout=layoutIndex;
 if($('tacitDialog').open)state.tacit=tacitTeam;
 if($('bonusBox').open)state.bonus={index:bonusTeam,section:bonusSection};
 if($('troopDialog').open)state.troopPicker={team:troopTeam,preview:previewTroop};
 if($('teamWindow')?.open)state.team={count:$('teamCount').value,cap:$('teamCap').value,elite:$('teamElite').checked,excludeDeployed:$('teamExcludeDeployed').checked,scroll:$('teamWindow').scrollTop};
 if($('planWindow')?.open)state.plans={id:$('savedTeam').dataset.planId,scroll:$('planWindow').scrollTop};
 try{sessionStorage.setItem(viewKey,JSON.stringify(state))}catch{}
}
function restoreFields(fields){
 for(const [id,value] of Object.entries(fields)){
  if(!['poolQuery','query',...filters,'tacticName','tacticType'].includes(id))continue;
  const el=$(id);
  if(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===value))el.value=value;
 }
}
async function restoreView(){
 let state;
 const linked=drillRoute();
 if(location.hash==='#settings'){
  if(!playerName){permitted();return}
  if(!isAdmin){notice('仅管理员可查看系统设置。',true);return}
  await settingsReady;
  if(location.hash==='#settings'&&$('systemSettings'))await $('systemSettings').onclick();
  return;
 }
 try{
  const raw=sessionStorage.getItem(viewKey);sessionStorage.removeItem(viewKey);
  if(linked)sessionStorage.removeItem('showMine');
  else if(playerName&&sessionStorage.getItem('showMine')){sessionStorage.removeItem('showMine');openMine('heroes');return}
  if(raw&&performance.getEntriesByType('navigation')[0]?.type==='reload')state=JSON.parse(raw);
 }catch{}
 if(linked&&(!playerName||state?.account!==playerName||'#'+state.page!==location.hash))return openBattleLink();
 if(!state||state.account!==playerName||$('authBox').open)return;
 if(state.page==='drill'&&playerName){await openDrill();if(drillTab.ariaPressed!=='true')return;if(state.comparing)window.resumeComparison?.()}
 else if(state.page==='reports'&&playerName){await openReal();if(reportsTab.ariaPressed!=='true')return}
 else if(state.page==='mine'&&playerName){
  openMine(['items','mount','weapon'].includes(state.kind)?state.kind:'heroes');restoreFields(state.fields);
  const shown=new Set(visibleEntries().map(t=>t.id));
  for(const id of state.ids||[])if(shown.has(id))selected.add(id);
  renderPool();
 }else if(state.page==='hero'){
  restoreFields(state.fields);setArm(state.arm);render();
 }else if(['tactic','item'].includes(state.page)){
  goLibrary(state.page);restoreFields(state.fields);renderLibrary();
 }else return;
 window.scrollTo(0,state.y);
 if(state.profile&&byHero.has(state.profile.id)){
  const p=state.profile;openProfile(byHero.get(p.id));
  if(active.byQuality[p.quality]&&p.level>=1&&p.level<=10){quality=p.quality;level=p.level;showProfile()}
  $('detail').querySelectorAll('details').forEach((d,i)=>d.open=!!p.expanded[i]);
  if(p.art)$('detail').querySelector('.expand')?.click();
  $('viewer').scrollTop=p.scroll;
 }else if(state.troopPicker&&state.page==='mine'&&poolState.teams[state.troopPicker.team]){
  openTroops(state.troopPicker.team,state.troopPicker.preview);
 }else if(Number.isInteger(state.tacit)&&state.page==='mine'&&poolState.teams[state.tacit]){
  openTacit(state.tacit);
 }else if(state.bonus&&state.page==='mine'&&poolState.teams[state.bonus.index]&&Object.hasOwn(bonusLabels,state.bonus.section)){
  showBonuses(state.bonus.index,state.bonus.section);
 }else if(Number.isInteger(state.layout)&&state.page==='mine'&&poolState.teams[state.layout]){
  editLayout(state.layout);
 }else if(state.training&&state.page==='mine'&&poolKind==='heroes'){
  const card=$('poolRows').querySelector(`[data-owned="${Number(state.training)}"]`);
  if(card)openTraining(byHero.get(state.training),card);
 }else if(state.page==='mine'&&(state.team||state.plans)){
  await teamsReady;
  if(state.team&&$('teamAI')){
   $('teamCount').value=state.team.count;$('teamCap').value=state.team.cap;$('teamElite').checked=state.team.elite;
   $('teamExcludeDeployed').checked=!!state.team.excludeDeployed;
   $('teamAI').click();$('teamWindow').scrollTop=state.team.scroll;
  }else if(state.plans&&$('myPlans')){
   await $('myPlans').onclick();
   const b=$('planList').querySelector(`[data-view="${Number(state.plans.id)}"]`);
   if(b)await $('planList').onclick({target:b});
   $('planWindow').scrollTop=state.plans.scroll;
  }
 }
}
window.addEventListener('pagehide',rememberView);
window.addEventListener('hashchange',()=>{
 for(const id of ['teamWindow','planWindow'])if($(id)?.open)$(id).close();
 if(drillRoute())openBattleLink();
 else if(location.hash==='#settings')restoreView();
 else if(drillTab.ariaPressed==='true'||reportsTab.ariaPressed==='true'||$('systemSettings')?.ariaPressed==='true')goLibrary('hero');
});
restoreView().catch(()=>notice('部分页面状态未能恢复，请重新选择。',true));
