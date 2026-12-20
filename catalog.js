const $=id=>document.getElementById(id);
const index=rows=>new Map(rows.map(r=>[r.id,r]));
const byHero=index(heroes),byTactic=index(tactics),byItem=index(treasures);
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const normalize=name=>name.replaceAll('马云禄','马云騄');
const armName=['','枪兵','骑兵','盾兵','弓兵'];
const img=(key,label,cls='')=>key?`<img class="${cls}" alt="${esc(label)}" src="${media[key]}" loading="lazy">`:`<span class="symbol ${cls}" title="${esc(label)}">${esc(label[0])}</span>`;
const badges=h=>h.arms.map(a=>`<span title="${armName[a]}">${img(arms[a],armName[a],'badge')}</span>`).join('');
const effect=v=>esc(v).replace(/\d+(?:\.\d+)?%/g,'<b>$&</b>');
const opt=(key,label)=>`<option value="${key}">${esc(label)}</option>`;
const complete=h=>!!h.byQuality[0].skillLevels.length;
const absent=h=>h.exclusive.some(id=>!byTactic.get(id)?.effect);
const status={itemEffect:h=>!complete(h),tacticEffect:absent,none:h=>!h.exclusive.length,full:h=>complete(h)&&!absent(h)};
const scope={owned:h=>owned.has(h.name)};
const inventoryKey='dianjiang.owned.v1',owned=new Set();
let editing=false,arm=0,tab='hero',active,quality=0,level=10;
try{
 const names=typeof savedRoster==='undefined'?JSON.parse(localStorage.getItem(inventoryKey)||'[]'):savedRoster;
 if(Array.isArray(names))for(const name of names)if(typeof name==='string')owned.add(normalize(name));
}catch{$('storageHint').hidden=false}
$('editOwned').onclick=()=>{
 editing=!editing;if(editing)$('ownership').value='';
 $('ownership').disabled=editing;$('editOwned').textContent=editing?'完成':'选择已有武将';
 $('editOwned').ariaPressed=String(editing);$('selectionHint').hidden=!editing;render();
};
function setArm(value){
 arm=value;$('arm').innerHTML=armName.map((name,i)=>`<button title="${name||'全部兵种'}" data-arm="${i}" aria-pressed="${arm===i}">${i?img(arms[i],name,'badge'):'全部兵种'}</button>`).join('');
}
$('arm').onclick=e=>{const b=e.target.closest('[data-arm]');if(b){const value=+b.dataset.arm;setArm(arm===value?0:value);render()}};
const searches=new Map(heroes.map(h=>[h.id,[h.name,h.mainSkill.name,...h.tags,...h.exclusive.map(id=>byTactic.get(id)?.name),...h.treasures.map(id=>byItem.get(id).name),...h.common.map(id=>byTactic.get(id).name)].join(' ')]));
function render(){
 const filter=$('missing').value,owner=$('ownership').value,query=normalize($('query').value.trim());
 const list=heroes.filter(h=>(!filter||status[filter](h))&&(!owner||scope[owner](h))&&searches.get(h.id).includes(query)&&(!arm||h.arms.includes(arm))&&['grade','cost','camp'].every(k=>!$(k).value||String(h[k])===$(k).value));
 $('found').textContent=`显示 ${list.length} / ${heroes.length} 名武将${editing?' · 已选 '+owned.size+' 人':''}`;
 $('grid').innerHTML=list.map(h=>`<button class="card" data-id="${h.id}" ${editing?`aria-pressed="${owned.has(h.name)}"`:''}><span class="face">${img(h.face,h.name,'avatar')}<span class="camp ${h.camp}">${h.camp}</span><span class="marks">${badges(h)}</span></span><span class="name"><strong>${h.name}</strong><small>${h.cost} 御</small></span><span class="sub ${complete(h)?'':'muted'}">${h.grade} · ${!h.isUnlock?'未开放':complete(h)?h.tags[0]:'仅宝物名'}</span></button>`).join('');
 $('empty').textContent=owner==='owned'&&!owned.size?'还没有选择武将。点击「选择已有武将」添加。':'没有符合条件的武将，请调整筛选条件。';$('empty').hidden=!!list.length;
}
function entry(t,item=false){
 const meta=item?`${t.type} · ${t.category} · ${t.level} 级 · ${t.chance}%`:t.owner?`${t.owner} · 专属战法`:'通用战法';
 return `<article class="entry" data-color="${t.grade}">${img(t.icon,t.name,'icon')}<div><small>${meta}</small><h3>${t.name}</h3><p>${effect(t.effect)}</p></div></article>`;
}
function renderLibrary(){
 const q=normalize($('tacticName').value.trim()),kind=$('tacticType').value,item=tab==='item';
 const rows=item?(typeof personalItemPreview==='function'?treasures.map(personalItemPreview):treasures):tactics;
 const list=rows.filter(t=>(!kind||kind===(item?t.type:t.owner?'exclusive':'shared'))&&[t.name,t.owner,t.effect].some(v=>v?.includes(q)));
 $('tacticCount').textContent=`${list.length} / ${rows.length} 项`;$('tacticGrid').innerHTML=list.map(t=>item&&typeof itemChoice==='function'?itemChoice(t):entry(t,item)).join('');$('tacticEmpty').hidden=!!list.length;
}
function selectTab(next){
 tab=next;for(const id of ['hero','tactic','item'])$(id+'Tab').ariaPressed=String(tab===id);
 $('roster').hidden=tab!=='hero';$('library').hidden=tab==='hero';if(tab==='hero')return;
 const item=tab==='item';$('libTitle').textContent=item?'宝物库':'战法库';$('tacticName').placeholder=item?'搜索宝物或效果':'搜索战法、效果或专属武将';
 $('tacticType').innerHTML=item?opt('','全部类型')+[...new Set(treasures.map(t=>t.type))].map(t=>opt(t,t)).join(''):opt('','全部战法')+opt('exclusive','专属战法')+opt('shared','通用战法');
 $('clearTactics').onclick();
}
for(const key of ['hero','tactic','item'])$(key+'Tab').onclick=()=>selectTab(key);
$('tacticName').oninput=$('tacticType').onchange=renderLibrary;
$('clearTactics').onclick=()=>{$('tacticType').value='';$('tacticName').value='';renderLibrary()};
function skillPanel(h,q){
 const s=h.mainSkill,lv=q.skillLevels[level-1];
 const choose=lv?`<select aria-label="宝物等级" id="skillLevel">${q.skillLevels.map(l=>opt(l.level,`${l.level} 级${l.level===10?'满级':''}`)).join('')}</select>`:'';
 return `<section class="innate"><div class="skillHead">${img(h.skill,s.name,'icon')}<div><small>专属宝物</small><h3>${s.name}</h3></div>${choose}</div>${lv?`<p class="meta">${s.type} · ${s.category}　发动概率 <b>${lv.chancePct}%</b></p><p>${effect(lv.description)}</p>`:'<p>名称来自战斗文本，安装包未收录技能效果和概率。</p>'}</section>`;
}
function showProfile(){
 const h=active,q=h.byQuality[quality];
 const options=h.byQuality.map((v,i)=>opt(i,v.grade+(i?'':' · 初始'))).join('');
 const panel=`<div class="traits">${h.tags.map(t=>`<span>${t}</span>`).join('')}<div class="army">${badges(h)}</div></div><div class="line"><h4>1 级初始面板 · ${q.cost} 御</h4>${h.byQuality.length>1?`<select id="quality" aria-label="武将品质">${options}</select>`:`<small>${q.grade} · 每级成长</small>`}</div><div class="stats">${q.stats.map(([title,value,growth])=>`<div>${title}<strong>${value}</strong><small>+${growth.toFixed(2)}</small></div>`).join('')}</div>`;
 const extra=(title,ids,item)=>ids.length?`<details><summary>${title} <small>${ids.length} 项</small></summary>${ids.map(id=>entry((item?byItem:byTactic).get(id),item)).join('')}</details>`:'';
 const exclusive=h.exclusive.map(id=>byTactic.has(id)?entry(byTactic.get(id)):`<p class="missing">专属战法 ${id} · 安装包仅收录编号</p>`).join('');
 $('detail').innerHTML=`<aside><button class="expand" data-card="${h.id}" ${h.art?'':'disabled'}>${img(h.card,h.name,'portrait')}${h.art?`<span>查看${h.artLabel}</span>`:''}</button><blockquote>${esc(h.recruitLine)}</blockquote><small>${h.camp} · ${h.sex} · ${h.id}${h.isUnlock?'':' · 标记未开放'}</small></aside><div class="sheet">${panel}${skillPanel(h,q)}${exclusive||'<p class="missing">未配置专属战法池</p>'}${extra('关联宝物',h.treasures,true)}${extra('通用战法',h.common,false)}<details><summary>武将小传</summary><p class="bio">${esc(h.biography)}</p></details></div>`;
 if(h.byQuality.length>1)$('quality').value=String(quality);
 if(q.skillLevels.length)$('skillLevel').value=String(level);
}
$('detail').onchange=e=>{
 if(e.target.id==='quality'){quality=+e.target.value;showProfile();$('quality').focus({preventScroll:true})}
 if(e.target.id==='skillLevel'){
  level=+e.target.value;const box=e.target.closest('.innate');box.outerHTML=skillPanel(active,active.byQuality[quality]);$('skillLevel').value=String(level);$('skillLevel').focus({preventScroll:true});
 }
};
function zoomArt(on){
 const pane=$('artPane');pane.classList.toggle('zoomed',on);
 $('zoomArt').ariaPressed=String(on);$('zoomArt').textContent=on?'适应屏幕':'放大';
 pane.scrollLeft=(pane.scrollWidth-pane.clientWidth)/2;
 pane.scrollTop=(pane.scrollHeight-pane.clientHeight)/2;
}
$('detail').onclick=e=>{
 if(!active.art||!e.target.closest('.expand'))return;
 $('artTitle').textContent=$('fullArt').alt=active.name+' · '+active.artLabel;
 $('fullArt').src=media[active.art];$('artView').showModal();zoomArt(false);
};
$('zoomArt').onclick=$('fullArt').onclick=()=>zoomArt(!$('artPane').classList.contains('zoomed'));
$('exitArt').onclick=()=>$('artView').close();
$('artView').onclose=()=>$('fullArt').removeAttribute('src');
$('grid').onclick=e=>{
 const button=e.target.closest('button[data-id]');if(!button)return;
 const h=byHero.get(+button.dataset.id);
 if(editing){
  if(owned.has(h.name))owned.delete(h.name);else owned.add(h.name);
  button.ariaPressed=String(owned.has(h.name));$('found').textContent=$('found').textContent.replace(/已选 \d+ 人$/,`已选 ${owned.size} 人`);
  if(typeof saveRoster==='function')saveRoster([...owned]);
  else try{localStorage.setItem(inventoryKey,JSON.stringify([...owned]));$('storageHint').hidden=true}catch{$('storageHint').hidden=false}
  return;
 }
 openProfile(h);
};
function openProfile(h){
 active=h;quality=0;level=10;$('who').textContent=h.name;showProfile();$('viewer').showModal();$('viewer').scrollTop=0;
}
$('close').onclick=()=>$('viewer').close();$('query').oninput=render;
const filters=['camp','cost','grade','ownership','missing'];for(const id of filters)$(id).onchange=render;
$('reset').onclick=()=>{for(const id of ['query',...filters])$(id).value='';setArm(0);render()};
$('version').textContent='APK · '+version;$('total').textContent=heroes.length+' 人';
$('cost').innerHTML=opt('','全部御值')+[...new Set(heroes.map(h=>h.cost))].sort((a,b)=>b-a).map(c=>opt(c,c+' 御')).join('');
const camps=[...'魏蜀吴群汉'].filter(c=>heroes.some(h=>h.camp===c));
$('camp').innerHTML=opt('','全部阵营')+camps.map(c=>opt(c,c)).join('');
$('counts').innerHTML=camps.map(c=>`<span>${c}<b>${heroes.filter(h=>h.camp===c).length}</b></span>`).join('');
$('progress').textContent=`${heroes.length} 份初始面板 · ${heroes.filter(complete).length} 份分级宝物效果`;
setArm(0);render();
