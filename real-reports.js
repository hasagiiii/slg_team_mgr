'use strict';
(()=>{
 const css=document.createElement('link');css.rel='stylesheet';css.href='/real-reports.css';document.head.append(css);
 $('mine').insertAdjacentHTML('afterend',`<section class="wrap" id="realReports" hidden>
  <div class="title"><h2>战报采集 <small id="rrCount"></small></h2><div class="rrActions">
   <button id="rrDrill">前往对战演练</button>
   <button id="rrImport">导入战报</button><button id="rrLocal" hidden>导入本机采集</button><button id="rrProbe" hidden>检查连接</button>
   <button id="rrStart" class="primary" hidden>一键采集战报</button><input type="file" id="rrFile" accept=".txt,.json" hidden></div></div>
  <div id="rrStatus" role="status"><span id="rrHint"></span><progress hidden id="rrProgress" aria-label="正在处理战报"></progress><button id="rrCancel" hidden>取消</button><button id="rrRefresh">刷新</button></div>
  <details class="rrRuns"><summary>采集记录 <small id="rrRunCount"></small></summary><div id="rrRuns"></div></details>
  <div id="rrList"><div class="filters"><input id="rrQuery" type="search" aria-label="搜索历史战报" placeholder="输入武将、文件名或日期，例如 2026-12-26"><select id="rrWinner" aria-label="按胜负筛选"><option value="">全部战果</option><option value="attack">进攻胜</option><option value="defense">防守胜</option><option value="unknown">未判定</option></select></div><div id="rrRows"></div></div>
  <div id="rrDetail" hidden></div>
  <dialog id="rrOld"><div class="top"><h3>导入本机采集</h3><button id="rrClose">关闭</button></div><p id="rrOwner"></p><div id="rrSources"></div></dialog>
 </section>`);
 const root=$('realReports'),detail=$('rrDetail'),hint=$('rrHint');
 const key='djt.report.'+playerName;
 let items=[],current=null,timer,epoch=0,local=false,following=false;
 const winner={attack:'进攻胜',defense:'防守胜',unknown:'未判定'};
 const names=a=>a.map(h=>h.name).join('、')||'阵容未识别';
 const time=s=>new Date(s).toLocaleString('sv-SE',{hour12:false});
 const num=n=>n==null?'—':Number(n).toLocaleString('zh-CN');
 const heroesByName=new Map(heroes.map(h=>[h.name,h]));
 function message(text,warn=false){hint.textContent=text;hint.classList.toggle('rrWarning',warn)}
 async function api(action,body={},onEvent){
  if(onEvent){
   await teamsReady;
   if(!window.consumeAIResponse)throw Error('流式响应组件未加载，请刷新页面后重试。');
  }
  const res=await fetch(action==='ai'?'/api/real-analysis':'/api/real-reports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,account:playerName,...body})});
  if(onEvent){
   if(res.ok&&!res.headers.get('content-type')?.includes('ndjson'))onEvent('legacy');
   return window.consumeAIResponse(res,onEvent);
  }
  const data=await res.json().catch(()=>null);
  if(!res.ok||!data)throw Error(data?.message||'读取失败，请检查点将台服务是否已更新。');return data;
 }
 function handle(fn){return async e=>{try{await fn(e)}catch(err){message(err.message,true)}}}
 function team(a,side){
  const total=a.reduce((s,h)=>s+h.troops,0);
  const portraits=a.map(h=>{
   const hero=heroesByName.get(h.name);
   const portrait=window.reportDeckUI.portrait({id:hero?.id,face:hero?.face,name:h.name});
   return `<span class="relayUnit">${portrait}<span class="relayUnitHP">${num(h.troops)} <span>${num(h.level)} 级</span></span></span>`;
  }).join('');
  return `<section class="duelSide ${side==='attack'?'':'away'}"><div class="duelHeader"><h3>${side==='attack'?'进攻方':'防守方'}</h3><small>开场兵力 ${a.length?num(total):'—'}</small></div><div class="relayUnits">${portraits||'阵容未识别'}</div></section>`;
 }
 function tokens(r){
  const t=r.tokens||{},n=t.calls?.length??r.aiCalls??0;
  if(!n)return '本地采集与反推 0 Token';
  return `本地 0 Token · AI ${n} 次 · ${t.unknown===n?'用量未知':num(t.reported)+' Token'+(t.unknown?'（另有 '+t.unknown+' 次未报告）':'')}`;
 }
 function usageTable(r){
  const calls=r.tokens?.calls||[];
  return `<p>${tokens(r)}。自动翻页、文字识别和反推均在本机完成。用量以服务商返回为准。</p>`+(calls.length?table(['时间','模型','状态','输入','输出','合计 Token'],calls.slice().reverse().map(c=>[time(c.at),c.model,c.ok?'完成':'失败',num(c.input),num(c.output),num(c.total)])):'');
 }
 function reportTitle(r){return r.title==='实战战报'?'采集战报':r.title}
 function title(r){return `<div class="rrHead"><strong class="rrBadge ${r.winner}">${winner[r.winner]}</strong><span>${r.rounds||'—'} 回合</span><small>${time(r.created)} · ${esc(reportTitle(r))} · ${r.pages} 张图 · ${r.count} 行</small><small class="rrTokens">${tokens(r)}</small></div>`}
 function runs(rows){
  $('rrRunCount').textContent=`最近 ${rows.length} 次`;
  $('rrRuns').innerHTML=rows.length?rows.map(j=>`<div class="rrRun"><time>${time(j.started)}</time><b>${j.source==='legacy'?'本机导入':'自动采集'}</b><span>${j.count} 张 · ${j.seconds} 秒 · ${j.tokens} Token</span><span>${esc(j.message)}</span>${items.some(r=>r.id===j.id)?`<button data-run="${j.id}">打开</button>`:''}</div>`).join(''):'<p>这里会记录采集和本机导入任务，包括取消及失败原因。旧战报仍可在历史列表查看。</p>';
 }
 $('rrRuns').onclick=handle(e=>{const id=e.target.closest('[data-run]')?.dataset.run;if(id){$('rrRuns').parentElement.open=false;return open(id)}});
 $('rrDrill').onclick=openDrill;
 function list(){
  const q=$('rrQuery').value.trim().toLowerCase().split(/\s+/),win=$('rrWinner').value;
  const filtered=items.filter(r=>(!win||r.winner===win)&&q.every(t=>[reportTitle(r),names(r.attack),names(r.defense),time(r.created)].join(' ').toLowerCase().includes(t)));
  $('rrCount').textContent=`${filtered.length} / ${items.length} 场`;
  $('rrRows').innerHTML=filtered.map(r=>`<section class="rrCard">${title(r)}<div class="rrMatch">${team(r.attack,'attack')}${team(r.defense,'defense')}<button data-open="${r.id}">查看详情 →</button></div></section>`).join('')||`<div class="rrEmpty"><h3>${items.length?'未找到匹配的战报':'还没有采集战报'}</h3><p>${items.length?'试试只输入一个武将名。':local?'在 MuMu 中打开战报详情后点击「一键采集战报」，或从本机采集导入已有截图。':'导入 TXT 或从战报采集页导出的 JSON 即可开始复盘。'}</p></div>`;
 }
 function showList(){actualFlow=[];current=null;detail.hidden=true;detail.replaceChildren();$('rrList').hidden=false;sessionStorage.removeItem(key);list()}
 function update(job){
  clearTimeout(timer);
  const busy=!!job.running;
  for(const id of ['rrStart','rrLocal','rrProbe']){$(id).hidden=!local;$(id).disabled=busy}
  $('rrCancel').hidden=!busy;$('rrProgress').hidden=!busy;
  if(job.message)message(job.message,job.stage==='error');
  else message(local?'在 MuMu 打开「战报 → 详情」。录完流水会自动进入战果，逐将采集宝物星级、战具和坐骑，再切回详情。请等采集结束再切换游戏页面。':'可导入 TXT 或战报 JSON。本机管理员可使用 MuMu 采集。');
  if(busy){
   following=true;const seq=epoch;
   timer=setTimeout(handle(async()=>{const j=await api('status');if(seq!==epoch||root.hidden)return;if(j.running)update(j);else await refresh(j.id)}),1100);
  }
 }
 async function refresh(id){
  const seq=++epoch;clearTimeout(timer);const data=await api('list');if(seq!==epoch||root.hidden)return;
  items=data.items;local=data.local;const next=id||(following&&data.job.id)||sessionStorage.getItem(key);following=false;
  update(data.job);runs(data.runs||[]);list();if(next&&items.some(x=>x.id===next))await open(next);else showList();
 }
 window.pauseRealReports=()=>{clearTimeout(timer);epoch++;if($('rrOld').open)$('rrOld').close()};
 window.showRealReports=handle(async()=>{root.hidden=false;await refresh()});
 $('rrRefresh').onclick=handle(()=>refresh());
 $('rrQuery').oninput=$('rrWinner').onchange=list;
 $('rrRows').onclick=handle(e=>{const id=e.target.closest('[data-open]')?.dataset.open;if(id)return open(id)});
 $('rrProbe').onclick=handle(async()=>{message('正在检查 MuMu…');const data=await api('probe');message(data.message,!data.ready)});
 async function begin(action,body){
  $('rrStart').disabled=$('rrLocal').disabled=true;
  try{const job=await api(action,body);if(!root.hidden)update(job)}catch(e){$('rrStart').disabled=$('rrLocal').disabled=false;throw e}
 }
 $('rrStart').onclick=handle(()=>begin('start'));
 $('rrCancel').onclick=handle(async()=>{await api('cancel');message('正在取消…')});
 $('rrImport').onclick=()=>$('rrFile').click();
 $('rrFile').onchange=handle(async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  if(f.size>2*1024*1024)throw Error('战报文件不能超过 2 MB。');
  const r=await api('import',{title:f.name,text:await f.text()});await refresh(r.id);
 });
 $('rrLocal').onclick=handle(async()=>{
  const sources=await api('sources');if(root.hidden)return;
  $('rrOwner').textContent=`选中后会将该场截图与识别文字保存到 ${playerName} 的历史战报。`;
  $('rrSources').innerHTML=sources.items.map(s=>{
   const saved=items.some(x=>x.source==='legacy:'+s);
   return `<div class="line"><span>${esc(s.replace(/^guest-/,'').replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d).*/,'$1-$2-$3  $4:$5:$6'))}</span><button data-source="${esc(s)}" ${saved?'disabled':''}>${saved?'已导入':'导入'}</button></div>`;
  }).join('')||'未找到带拼接记录的本机采集。';$('rrOld').showModal();
 });
 $('rrClose').onclick=()=>$('rrOld').close();
 $('rrSources').onclick=handle(e=>{const source=e.target.closest('[data-source]')?.dataset.source;if(source){$('rrOld').close();return begin('legacy',{source})}});
 function table(head,rows){return `<div class="duelTable rrScroll"><table><thead><tr>${head.map(s=>`<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(s=>`<td>${esc(s)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
 function stats(r){
  return table(['武将','造成兵损','自身兵损','收到治疗','攻击','暴击','控制','末次余兵'],r.stats.map(v=>[(v.side==='attack'?'攻 · ':'守 · ')+v.name,...['damage','loss','heal','attacks','crits','controls','remaining'].map(k=>num(v[k]))]))+`<small>${esc(r.statsNote)}</small>`;
 }
 function showPage(i,y){
  if(!current?.pages)return;
  i=Math.max(0,Math.min(i,current.pages-1));$('rrPage').value=i;
  $('rrPrev').disabled=!i;$('rrNext').disabled=i===current.pages-1;
  $('rrImage').src=`/api/real-reports/${current.id}/${i}.webp`;
  $('rrFull').href=$('rrImage').src;$('rrMark').hidden=y==null;
  $('rrMark').style.top=`${100*(y||0)/current.height}%`;
 }
 // Build each entry once, before filtering. A filtered line still belongs to
 // the same phase, side and original screenshot as it did in the full report.
 function eventSide(e){return e.kind==='attack'||e.kind==='control'?e.actorSide:e.targetSide}
 function flowRows(report,rows){
  const sides=new Map(),columns={};
  for(const [i,key] of wings.entries())for(const h of report[key]){
   sides.set(h.name,sides.has(h.name)?null:i);
  }
  for(const row of report.lines)if(row.kind==='member'&&row.side)columns[row.side]=row.x;
  const split=columns.attack<columns.defense?(columns.attack+columns.defense)/2:null;
  let passive=false,lineup=null;
  return rows.map((l,index)=>{
   const round=l.round||0,text=l.text;
   const compact=text.normalize('NFKC').replace(/\s/g,'');
   const label=compact.replace(/^[《【]+|[】。:]+$/g,'');
   if(!round&&/^(被动阶段|指挥阶段|武将战法|武将战具|武将坐骑|武将宝物)$/.test(label))passive=true;
   const phase=label==='战斗结束'?'end':round?String(round):passive?'0':'team';
   const heading=/^出手顺序/.test(label)||/^(?:战斗阶段.?)?第[一二三四五六七八九十\d]+回合(?:开始)?$|^(?:攻击阵容|进攻阵容|防守阵容|防御阵容|队伍信息|战斗结束|战斗开始|.{1,5}阶段|阵营加成|阵型效果|兵种特性|技术加成|建筑加成|武将战法|武将宝物|武将坐骑|武将战具|阵型阵石)$/.test(label);
   const teamTitle=/^(攻击|进攻)阵容$/.test(label)?0:/^(防守|防御)阵容$/.test(label)?1:null;
   if(heading||round)lineup=teamTitle;
   const first=(l.kind==='loss'||l.kind==='heal'?l.target:l.actor)||l.name||compact.match(/^【([^】]+)】/)?.[1];
   const col=split!=null&&l.x>0?Number(l.x>=split):null;
   const explicit=eventSide(l)||l.side;
   const side=teamTitle??(explicit?wings.indexOf(explicit):sides.get(first)??col??lineup);
   return {index,round,phase,text,side,heading:heading&&teamTitle==null,kind:teamTitle!=null?'teamTitle':l.kind,raw:l.raw,inferred:l.inferred};
  });
 }
 function flowText(text,side){
  return text.split(/(【[^【】]{1,32}】|[+−-]?\d+(?:\.\d+)?%?)/g).map((t,i)=>{
   if(!(i%2))return esc(t);
   if(!t.startsWith('【'))return `<mark>${esc(t)}</mark>`;
   const name=t.slice(1,-1),owners=wings.map(key=>current[key].some(h=>h.name===name));
   if(!owners.some(Boolean))return `<strong>${esc(t)}</strong>`;
   const which=owners[0]===owners[1]?side:owners.indexOf(true);
   return `<b class="${which===0?'ally':which===1?'foe':''}">${esc(t)}</b>`;
  }).join('');
 }
 function actualLine(row){
  const {index,text,side,kind,raw,heading,inferred}=row;
  const style=heading?'combatHeading':side==null?'combatStep':`combatLine ${side?'foe':'ally'}`;
  return `<button type="button" data-line="${index}" class="${style} ${kind||''}" title="${esc(raw)}"><span><small>${index+1}</small>${flowText(text,side)}${inferred?'（推算）':''}</span></button>`;
 }
 let actualFlow=[];
 function lines(){
  const q=$('rrText').value.trim(),round=$('rrRound').value,kind=$('rrKind').value,log=$('rrLog');
  const filtered=actualFlow.filter(l=>(!q||l.text.includes(q)||l.raw?.includes(q))&&(!round||l.round===+round)&&(!kind||l.kind===kind));
  $('rrMatched').textContent=`${filtered.length} 行`;
  if(!filtered.length){log.innerHTML='<p>没有匹配的记录。</p>';return}
  const phases=[],content=[];
  const lineup=[[],[]];
  function flushLineup(){
   if(!lineup[0].length&&!lineup[1].length)return;
   content.push(`<div class="rrLineup">${lineup.map(side=>`<div>${side.join('')}</div>`).join('')}</div>`);
   lineup[0].length=lineup[1].length=0;
  }
  let last;
  for(const row of filtered){
   if(row.phase!==last){
    flushLineup();
    if(last!=null)content.push('</section>');
    const [glyph,title]=({team:['队','队伍信息'],'0':['被','被动与指挥阶段'],end:['结','战斗结算']})[row.phase]||['一二三四五六七八'[row.round-1]||row.round,`第 ${row.round} 回合`];
    const key=row.phase;
    phases.push([key,glyph,title]);last=row.phase;
    content.push(`<section data-phase="${key}">${row.heading?'':`<h4 class="combatHeading">${title}</h4>`}`);
   }
   if(row.side!=null&&(row.kind==='teamTitle'||row.kind==='member'))lineup[row.side].push(actualLine(row));
   else{flushLineup();content.push(actualLine(row))}
  }
  flushLineup();
  log.innerHTML=window.reportDeckUI.combatTimeline(phases,content.join('')+'</section>');
  log.querySelector('[data-line]').click();
 }
 function download(r){
  const body={format:'djt-real-1',rows:r.lines.map(l=>({text:l.raw,x:l.x,page:l.page,y:l.y}))};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(body)],{type:'application/json'}));a.download=`采集战报-${r.id.slice(0,8)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 }
 const wings=['attack','defense'];
 function resultPanels(r){
  const p=r.panels;
  if(!p)return '<small>这份记录没有战果面板。重新采集该场战报可补充装备和星级。</small>';
  const link=(key,label)=>p.images.includes(key)?`<a href="/api/real-reports/${r.id}/panel-${key}.webp" target="_blank" rel="noopener">${esc(label)}</a>`:'';
  const star=n=>Number.isInteger(n)?`${n} 星`:'星级待核对';
  function piece(c,kind){
   const v=c.kit?.[kind],t=heroGear.items[v?.id];if(!t)return '未识别或空槽';
   return [t.name,['','','蓝','紫','橙','红'][t.quality],...Object.entries(v.stats).map(([k,n])=>`${k} +${(n/100).toFixed(2)}`),...v.skills.map(id=>heroGear.skills[id]?.name)].filter(Boolean).join(' · ');
  }
  return `<details class="rrPanelData"><summary>战果面板 · 已匹配 ${p.cards.filter(c=>c.side).length} / 6 名武将</summary>
   <div class="rrActions">${link('result','查看双方战果原图')}<small>点击属性、装备或宝物名称查看截图。四维为面板读数，演练仍按配置计算，避免重复计入加成。</small></div>
   <p class="rrWarning">${esc(p.warnings.join(' '))}</p><div class="rrPanelGrid">${p.cards.map(c=>{
    const tag=c.side==='attack'?'攻方':c.side==='defense'?'守方':'未匹配';
    const id=c.index;
    return `<section><div class="rrActions"><strong>${tag} · ${esc(c.name||'武将 '+(id+1))}　${star(c.stars)}</strong>${link(id+'-hero','属性')}${link(id+'-gear','装备')}</div>
     <div>${['武力','智力','统率','先攻'].map(k=>`${k} ${num(c.stats?.[k])}`).join('　')}</div>
     <div>战具　${esc(piece(c,'weapon'))}</div><div>坐骑　${esc(piece(c,'mount'))}</div>
     <div>战法　${esc((c.tactics||[]).map(t=>t||'待核对').join('、')||'待核对')}</div>
     <div class="rrPanelItems">${(c.treasures||[]).map((t,j)=>{const label=t.name||`宝物 ${j+1}`;return `<span>${link(id+'-item'+j,label)||esc(label)} ${t.quality?kitGrades[t.quality]+'品 ':''}${num(t.level)} 级 · ${j?star(t.stars):'自带'}</span>`}).join('')}</div></section>`;
   }).join('')}</div></details>`;
 }
 function layoutPicker(form,s,i,calibration){
  const shape=form.elements.namedItem('shape'+i),pane=$('rrBoard'+i);
  const candidates=()=>+shape.value===s.shape?s.layouts||[]:[];
  const key=`board${i}_`,variants=new Map();
  function base(){return {positions:[0,1,2],stones:{}}}
  function fromSaved(){
   if(calibration[key+'shape']!==+shape.value)return null;
   const board=boardFor(+shape.value),cells=[0,1,2].map(j=>calibration[key+'cell'+j]);
   if(new Set(cells).size!==3||cells.some(p=>!Number.isInteger(p)||!['1','2'].includes(board.matrix.join('')[p])))return null;
   const layout={shape:+shape.value,stones:{}},occupied=new Set(cells);
   setTeamCells(layout,cells);
   for(const id of board.stones){
    const pos=calibration[key+'stone'+id];if(pos==null)continue;
    if(!Number.isInteger(pos)||pos<0||pos>=72)return null;
    const tiles=stoneCells(id,pos,board);
    if(!tiles||tiles.some(p=>occupied.has(p)))return null;
    tiles.forEach(p=>occupied.add(p));layout.stones[id]=pos;
   }
   return layout;
  }
  const members=[0,1,2].map(j=>heroesByName.get(s.heroes[j]?.name)?.id??null);
  function active(){return variants.get(+shape.value)??candidates()[0]??base()}
  function team(){return {...active(),shape:+shape.value,members,level:s.heroes[0]?.level||1,troop:+form.elements.namedItem('troop'+i).value,config:{research:s.research}}}
  function label(option){return s.heroes.map((h,j)=>h.name+' '+formationSpot({...option,shape:+shape.value},j).label).join(' · ')}
  function match(a,b){return teamCells({...a,shape:+shape.value}).join()===teamCells({...b,shape:+shape.value}).join()&&JSON.stringify(Object.entries(a.stones))===JSON.stringify(Object.entries(b.stones))}
  function draw(){
   const t=team(),b=boardFor(t.shape),list=candidates(),cells=teamCells(t),used=occupiedCells(t.stones,b);
   const selected=list.findIndex(o=>match(t,o));
   const occupied=[...b.matrix.join('')].flatMap((c,p)=>c==='0'?[]:[p]);
   const cols=occupied.map(p=>p%9),left=Math.min(...cols),top=Math.floor(occupied[0]/9);
   const stones=Object.keys(t.stones),tileIds=new Map(stones.map((id,j)=>[id,j+1]));
   const saved=calibration[key+'shape']===t.shape;
   const msg=t.shape!==s.shape?'此阵型与战报不一致，需自行布阵。':(s.layoutNotes||[]).join(' ');
   const heading=selected<0?(variants.has(t.shape)?'自定义布局':'默认站位'):list.length===1?'匹配到 1 种布局':`候选 ${selected+1} / ${list.length}`;
   pane.innerHTML=`<div class="rrActions"><b>${heading}</b><small>${stones.length} 块阵石</small><button type="button" data-edit-board>调整阵石与站位</button></div>
    ${msg?`<small class="rrWarning">${esc(msg)}</small>`:''}
    ${list.length>1||selected<0&&list.length?`<select aria-label="${i?'守':'攻'}方阵石站位候选" data-layout-choice>${selected<0?'<option value="" selected disabled>手动布局</option>':''}${list.map((o,j)=>`<option value="${j}" ${selected===j?'selected':''}>方案 ${j+1} · ${esc(label(o))}</option>`).join('')}</select>`:''}
    <div class="rrTiles" style="--cols:${Math.max(...cols)-left+1}">${occupied.map(p=>{
     const j=cells.indexOf(p),h=s.heroes[j],id=used.get(p),piece=armyRules.pieces[id],eye=b.eyes.indexOf(p);
     const text=h?h.name:piece?piece.name+tileIds.get(String(id)):eye>=0?'阵眼':'·';
     const tip=h?formationSpot(t,j).label:piece?piece.description:'空位';
     return `<span class="${h?'rrUnit':piece?'rrStone rrS'+tileIds.get(String(id)):''}" title="第 ${Math.floor(p/9)+1} 行 ${p%9+1} 列 · ${esc(tip)}" style="grid-area:${Math.floor(p/9)-top+1}/${p%9-left+1}">${esc(text)}</span>`;
    }).join('')}</div>
    <div class="rrCoverage">${s.heroes.map((h,j)=>{
     const spot=formationSpot(t,j),ids=spot.slot<0?[]:[...adjacentStones(used,cells[j])];
     return `<div><b>${esc(h.name)}</b>　${esc(spot.label)} · ${esc(spot.bonus)}　${ids.map(id=>esc(armyRules.pieces[id].name)+tileIds.get(String(id))).join('、')||'无相邻阵石'}</div>`;
    }).join('')}</div><small>同一编号为同一块阵石。${saved?'已读取本场校准。':''}</small>`;
   const choose=pane.querySelector('[data-layout-choice]');
   if(choose)choose.onchange=()=>{variants.set(t.shape,structuredClone(list[+choose.value]));draw();form.oninput()};
   pane.querySelector('[data-edit-board]').onclick=()=>editLayout(-1,{team:team(),title:(i?'守方':'攻方')+' · 战报校准',commit:changed=>{
    const {positions,cells,stones}=changed;shape.value=changed.shape;
    variants.set(changed.shape,{positions,cells,stones});draw();form.oninput();return true;
   }});
  }
  const restored=fromSaved();if(restored)variants.set(+shape.value,restored);
  shape.onchange=()=>{draw();form.oninput()};draw();
  return {
   read(){const {positions,cells,stones}=team();return {positions,cells,stones}},
   save(values){const t=team();values[key+'shape']=t.shape;teamCells(t).forEach((p,j)=>values[key+'cell'+j]=p);for(const [id,p] of Object.entries(t.stones))values[key+'stone'+id]=p}
  };
 }
 function kitSkills(hero,kind,model){
  const skills=[null,null],traits=hero.traits?.[kind]||[];
  if(kind==='weapon'&&model.quality===3&&traits.length>1)return null;
  for(const id of traits){
   const slot=model.pools.findIndex((ids,i)=>!skills[i]&&ids.includes(id));
   if(slot<0)return null;
   skills[slot]=id;
  }
  return skills;
 }
 function equipmentFields(s,i,saved){
  function starField(key,name,stars,max=5){
   const value=saved[key]??stars??-1;
   return `<label>${esc(name)}星级<select name="${key}"><option value="-1">未确认</option>${Array.from({length:max+1},(_,n)=>`<option value="${n}" ${n===value?'selected':''}>${n} 星</option>`).join('')}</select></label>`;
  }
  function levels(key,label,level,max=10){
   const value=saved[key]??level??0;
   return `<label>${esc(label)}<select name="${key}"><option value="0">未知 · 按满级</option>${Array.from({length:max},(_,j)=>`<option value="${j+1}" ${j+1===value?'selected':''}>${j+1} 级</option>`).join('')}</select></label>`;
  }
  return `<details class="rrGear"><summary>装备型号与宝物等级核对</summary><small>只列出匹配已识别词条的型号。型号未知时仅在校验中计算词条，存队时该槽留空。补选的型号按已知词条与零附加属性试算。</small>${s.heroes.map((h,j)=>{
   const k=`u${i}${j}`;
   const kits=['weapon','mount'].map(kind=>{
    const value=saved[k+kind]??h.heroKit?.[kind]?.id??0;
    const choices=Object.entries(heroGear.items).filter(([id,v])=>v.kind===kind&&(+id===h.heroKit?.[kind]?.id||kitSkills(h,kind,v))).map(([id,v])=>`<option value="${id}" ${+id===value?'selected':''}>${esc(v.name)} · ${['','','蓝','紫','橙','红'][v.quality]||v.quality}</option>`).join('');
    return `<label>${kind==='weapon'?'战具':'坐骑'}<select name="${k+kind}"><option value="0">未确认</option>${choices}</select></label>`;
   });
   const quality=heroesByName.get(h.name)?.byQuality?.[0]?.quality??4;
   return `<div><b>${esc(h.name)}</b>${starField(k+'stars','武将',h.stars,quality+1)}${kits.join('')}${levels(k+'innate',h.innateName||'自带宝物',h.innateLevel)}${h.items.map(id=>{
    const name=byItem.get(id)?.name||id;
    return levels(k+'item'+id,name,h.itemLevels?.[id],treasureLevels[id]?.length||10)+starField(k+'star'+id,name,h.itemStars?.[id],(h.itemQuality?.[id]??armyRules.treasureRules.items[id]?.quality??4)+1);
   }).join('')}</div>`;
  }).join('')}</details>`;
 }
 function correctedHero(hero,k,v){
  const h=structuredClone(hero);h.id=heroesByName.get(h.name).id;h.heroKit??={};
  h.innateLevel=v[k+'innate']||null;
  h.stars=v[k+'stars']>=0?v[k+'stars']:null;
  h.itemStars=Object.fromEntries(h.items.filter(id=>v[k+'star'+id]>=0).map(id=>[id,v[k+'star'+id]]));
  h.itemLevels=Object.fromEntries(h.items.filter(id=>v[k+'item'+id]).map(id=>[id,v[k+'item'+id]]));
  for(const kind of ['weapon','mount']){
   const id=v[k+kind],model=heroGear.items[id];
   if(!id)delete h.heroKit[kind];
   else if(h.heroKit[kind]?.id!==id){
    const skills=model&&kitSkills(h,kind,model);
    if(!skills||model.kind!==kind)throw Error('装备型号和已识别的词条不匹配。');
    h.heroKit[kind]={id,skills,stats:{}};
   }
  }
  return h;
 }
 function evidence(side){
  const facts=side.facts||[];
  const groups=[...new Set(facts.map(f=>f.category))];
  return `<div class="rrProof">${groups.map(group=>`<details><summary>${esc(group)} <small>${facts.filter(f=>f.category===group).length} 条</small></summary>${facts.filter(f=>f.category===group).map(f=>`<div><span>${esc(f.label)}</span><strong>${esc(f.value)}</strong><small>${f.estimated?'推算':'原文'}</small>${f.line>0?`<button type="button" data-proof="${Number(f.line)}">第 ${Number(f.line)} 行</button>`:''}</div>`).join('')}</details>`).join('')||'<small>没有足够的战报证据。</small>'}</div>`;
 }
 function compareForm(r){
  if(!r.inferred||!window.realRuleDefs)return '<p>请刷新点将台，载入新版演练引擎。</p>';
  const saved=r.calibration||{};
  // Older calibrations always stored a seed, even when it was the default 1.
  const locked=saved.seedLocked===1&&Number.isInteger(saved.seed)&&saved.seed>=1&&saved.seed<=999999999;
  const seed=locked?saved.seed:window.reportDeckUI.rollFightSeed(1);
  const choices=(options,value)=>Object.entries(options).map(([id,o])=>`<option value="${id}" ${+id===value?'selected':''}>${esc(o.name)}</option>`).join('');
  const forms=wings.map((key,i)=>{
   const s=r.inferred[key];
   const missing=[!s.shape&&'阵型',!s.troop&&'兵种',s.morale==null&&'战意'].filter(Boolean);
   return `<section class="duelSide" id="rrSide${i}">
    <div class="duelHeader"><h3>${i?'防守':'进攻'}方 · <span data-identity></span></h3>
    ${window.reportDeckUI.moraleField(i,saved['morale'+i]??s.morale??100,i?'防守方':'进攻方','morale'+i)}</div>
    <div class="rrFallback" hidden>
    <label>阵型<select name="shape${i}">${choices(armyRules.shapes,saved['shape'+i]??s.shape??15501)}</select></label>
    <label>兵种<select name="troop${i}"><option value="0">未指定</option>${choices(armyRules.troops,saved['troop'+i]??s.troop)}</select></label>
    <small>${esc(names(s.heroes))}</small></div>
    ${missing.length?`<small class="rrWarning">${missing.join('、')}未识别，请核对预填值。</small>`:''}
    <details class="foeBonuses"><summary>技术与建筑加成 <small class="foeBonusSummary"></small></summary><div class="foeBonusFields"></div></details>
    <div class="rrDeck"></div>
    <details class="rrBoardDetails"><summary>阵石与站位 · ${s.layouts?.length>1?s.layouts.length+' 种候选':'查看阵图'}</summary><section class="rrBoard" id="rrBoard${i}"></section></details>
    ${equipmentFields(s,i,saved)}<details><summary>反推依据 · ${s.facts?.length||0} 条</summary>${evidence(s)}</details></section>`;
  });
  const rules=window.realRuleDefs.map(d=>`<label class="rrRule"><span>${esc(d.label)}<small>默认 ${d.value} · ${d.min} 至 ${d.max}</small></span><input type="number" name="${d.key}" value="${saved[d.key]??d.value}" min="${d.min}" max="${d.max}" step="${d.step}" required><small>${esc(d.formula)}</small></label>`).join('');
  return `<form id="rrSim"><div class="duelRun"><label>我方<select name="mine"><option value="0">进攻方</option><option value="1" ${saved.mine===1?'selected':''}>防守方</option></select></label><button type="button" id="rrSaveBoth">一键保存双方到对战队伍</button><button type="button" id="rrGoDrill">前往对战演练</button><span id="rrSaved" role="status"></span></div>
   <small>点击队伍卡上的兵种、阵型、星级或等级可校准本场。多个候选布局默认选第一种，可展开「阵石与站位」切换。保存时将两队新增到「已保存敌队」，个人编队不变。</small>
   <div class="duelSides drillDecks rrSet">${forms.join('')}</div>
   <div class="duelRun"><button class="primary" type="submit">一键对比演练和采集</button>
    <button type="button" id="rrBatch">批量演练 100 次</button>
    <label>本场种子<input name="seed" type="number" min="1" max="999999999" value="${seed}" ${locked?'':'readonly'} required></label>
    <label><input type="checkbox" name="seedLocked" value="1" ${locked?'checked':''}>固定种子</label>
    <label><input type="checkbox" id="rrLive" checked>实时重算</label><button type="button" id="rrStore">保存本场校准</button><span id="rrStored" role="status"></span></div>
   <details class="duelRules" id="rrRules"><summary>战斗算法与参数 · ${window.realRuleDefs.length} 项</summary><p>先攻排序 → 移动与普攻 → 主动技能 → 回合结算。固定种子可减少随机差异，修改参数后在本场重新试算。</p>
    <div class="rrMath"><strong>点将台的单次命中计算</strong>
     <div>兵力缺口 d = 1 − min(1, 当前兵力 ÷ 8000)，兵力修正 = 1 − 0.25d − 0.04d²。麻沸期间取兵力上限。</div>
     <div>有效武防 = 统率 × (1 − 穿透)，有效智防 = (智力 × 0.8 + 统率 × 0.2) × max(0, 1 − 洞察)。</div>
     <div>命中基数 = 攻击基数 × 兵力修正 × 攻防差修正 × 兵种系数 × 伤害率 × 普攻或技能倍率。</div>
     <div>结算伤害 = 命中基数 × max(0, 1 + 增伤及暴击加成) × max(0.18, 1 − 对应免伤) × 特殊效果修正。抵御、闪避先判定，再扣护盾与兵力。</div>
     <div>回合末余兵 = 上回合余兵 − 实际兵损 + 实际恢复。对照值取自战报，演练为本地估算。</div></div><div class="rrRules">${rules}</div>
    <div class="rrActions"><button type="button" id="rrReadRules">读取常规演练参数</button><button type="button" id="rrDefault">恢复表单默认值</button><button type="button" id="rrApplyRules" class="primary">应用到本机常规演练</button><button type="button" id="rrClearRules">还原常规演练默认值</button></div><span id="rrApplied" role="status"></span></details>
   <section id="rrBatchResult" aria-label="批量演练结果" hidden></section>
   <section id="rrCompared" aria-label="演练与采集对比"></section></form>`;
 }
 function observed(r){
  const members=wings.flatMap(side=>r[side].map(h=>({...h,side,hp:h.troops})));
  const unique=new Map(members.filter(h=>members.filter(v=>v.name===h.name).length===1).map(h=>[h.name,h]));
  const rounds=new Map(),issues=[];
  if(!members.length||unique.size!==members.length)return {rounds,issues:['阵容为空或有同名武将，逐回合归属不确定。']};
  for(const [index,line] of r.lines.entries()){
   if(['loss','heal'].includes(line.kind)){
    const h=unique.get(line.target);
    if(h){
     const calc=h.hp+line.amount*(line.kind==='heal'?1:-1);
     if(line.remaining!=null&&calc!==line.remaining)issues.push(`第 ${index+1} 行 ${h.name} 余兵按前值计算为 ${calc}，战报显示 ${line.remaining}`);
     h.hp=line.text.includes('已溃灭')?0:line.remaining??calc;
    }
   }
   if(line.round&&r.lines[index+1]?.round!==line.round)rounds.set(line.round,wings.map(s=>members.reduce((n,h)=>n+(h.side===s?h.hp:0),0)));
  }
  return {rounds,issues};
 }
 // Compare only facts shared by the OCR parser and the simulation ledger.
 function flowFact(row,index,roster,report){
  const {kind,actor}=row;
  if(!['member','attack','control','loss','heal'].includes(kind))return null;
  const member=kind==='member',target=member?row.name:row.target;
  const targetSide=row.targetSide??row.side??roster.get(target),actorSide=row.actorSide??roster.get(actor);
  const unit=member&&report[targetSide]?.find(h=>h.name===target);
  const amount=member?row.troops??unit?.troops:row.amount;
  const metric={member:'初始兵力',loss:'兵损',heal:'恢复'}[kind];
  if(!target||metric&&!Number.isFinite(amount)||!member&&amount===0)return null;
  const phase=['普攻阶段','主动阶段'].includes(row.phase)?row.phase:null;
  const attackType=({兵刃:'武力',谋略:'智力'})[row.attackType]??row.attackType;
  return {...row,round:row.round||0,index,target,targetSide,actorSide,phase,metric,amount,
   attackType:attackType==='攻击'?null:attackType,level:row.level??unit?.level,
   uncertain:!targetSide||!!actor&&!actorSide||!!row.inferred};
 }
 function factChanges(a,b){
  const fields={amount:a.metric,level:'等级',critical:'暴击',attackType:'攻击类型',effect:'控制'};
  return Object.keys(fields).filter(k=>a[k]!=null&&b[k]!=null&&a[k]!==b[k]).map(k=>fields[k]);
 }
 function alignFlow(left,right){
  // Preserve order for repeated events on this target. Missing fields are unknown.
  const score=(a,b)=>{
   if(a.actor&&b.actor&&a.actor!==b.actor||a.actorSide&&b.actorSide&&a.actorSide!==b.actorSide||
      a.phase&&b.phase&&a.phase!==b.phase||a.cause&&b.cause!==a.cause)return 0;
   const exact=a.amount===b.amount&&a.critical===b.critical&&a.attackType===b.attackType&&a.effect===b.effect;
   return 4+Number(exact)*2+Number(!!a.actor&&!!b.actor);
  };
  const width=right.length+1,pairs=[];
  let i=0,j=0;
  const pair=(a,b)=>{
   const changes=a&&b?factChanges(a,b):[];
   const state=a?.uncertain||b?.uncertain?'uncertain':!a?'sim':!b?'real':changes.length?'changed':'same';
   const delta=a?.amount!=null&&b?.amount!=null?b.amount-a.amount:null;
   const estimated=delta!=null&&a.kind!=='member'&&(!a.actor||!b.actor);
   pairs.push({a,b,state,delta,estimated,changes});
  };
  // Bound memory for long imports with missing round headers.
  if(left.length*right.length>2000000){
   for(const a of left){
    let k=j;while(k<right.length&&k<j+64&&!score(a,right[k]))k++;
    if(k===right.length||k===j+64){pair(a,null);continue}
    while(j<k)pair(null,right[j++]);pair(a,right[j++]);
   }
   i=left.length;
  }else if(left.length&&right.length){
   const dp=new Uint32Array((left.length+1)*width);
   for(let x=left.length-1;x>=0;x--)for(let y=right.length-1;y>=0;y--){
    const k=x*width+y;
    dp[k]=Math.max(dp[k+width],dp[k+1],dp[k+width+1]+score(left[x],right[y]));
   }
   while(i<left.length&&j<right.length){
    const k=i*width+j,n=score(left[i],right[j]);
    if(n&&dp[k]===dp[k+width+1]+n)pair(left[i++],right[j++]);
    else if(dp[k+width]>=dp[k+1])pair(left[i++],null);
    else pair(null,right[j++]);
   }
  }
  while(i<left.length)pair(left[i++],null);
  while(j<right.length)pair(null,right[j++]);
  return pairs;
 }
 function compareFlows(report,actual,simulation){
  const roster=new Map();
  for(const key of wings)for(const h of report[key])roster.set(h.name,roster.has(h.name)?null:key);
  const groups=new Map();
  for(const [side,rows] of [actual,simulation].entries())for(const [index,row] of rows.entries()){
   const entry=flowFact(row,index,roster,report);if(!entry)continue;
   const key=JSON.stringify([entry.round,entry.kind,entry.targetSide,entry.target]);
   if(!groups.has(key))groups.set(key,[[],[]]);
   groups.get(key)[side].push(entry);
  }
  const pairs=[...groups.values()].flatMap(sides=>alignFlow(...sides));
  return pairs.sort((x,y)=>(x.a||x.b).round-(y.a||y.b).round||
   (x.a?.index??Infinity)-(y.a?.index??Infinity)||(x.b?.index??0)-(y.b?.index??0));
 }
 function factText(e){
  const who=(side,name)=>(side==='attack'?'攻·':side==='defense'?'守·':'')+name;
  const target=who(e.targetSide,e.target);
  if(e.kind==='member')return `${target} ${e.level??'—'}级 · 兵力 ${e.amount}`;
  const source=e.actor?who(e.actorSide,e.actor)+' → ':'';
  const skill=e.skill||e.cause;
  const action=e.kind==='attack'?(e.attackType||'')+'攻击':e.kind==='control'?e.effect:
   `${e.metric} ${e.amount}${e.critical?' 暴击':''}`;
  return `${source}${target} · ${action}${skill?'【'+skill+'】':''}`;
 }
 function showFlowDiff(panel,report,result,prior){
  const pairs=compareFlows(report,report.lines,result.flow);
  for(const {a,b} of pairs){if(a)a.text=factText(a);if(b)b.text=factText(b)}
  const labels={changed:'有变化',sim:'仅演练',real:'仅采集',same:'相同',uncertain:'待核对'};
  const rounds=[...new Set(pairs.map(p=>(p.a||p.b).round))];
  const count=kind=>pairs.filter(p=>p.state===kind).length;
  panel.innerHTML=`<div class="rrActions rrDiffTools">
   <select aria-label="流水对比回合" id="rrDiffRound"><option value="">全部回合</option>${rounds.map(n=>`<option value="${n}">${n?'第 '+n+' 回合':'战前'}</option>`).join('')}</select>
   <select aria-label="流水差异类型" id="rrDiffKind"><option value="">全部流水</option><option value="diff">只看差异</option><option value="amount">兵损与恢复差额</option>${Object.entries(labels).map(([k,title])=>`<option value="${k}">${title} · ${count(k)}</option>`).join('')}</select>
   <input type="search" id="rrDiffQuery" placeholder="检索武将、宝物或战法" aria-label="搜索对比流水"><small role="status" id="rrDiffCount"></small></div>
   <p class="duelLimit">对比初始等级与兵力、攻击、控制、实际兵损、暴击和恢复。按回合、目标与同类事件顺序配对，双方都有记录时核对阶段和来源。差额为演练减采集，累计余兵见「采集差异」。点击右侧采集事件核对原文。推算或归属不清的记录单列为待核对。</p>
   <div id="rrDiffLog" tabindex="0" aria-label="战斗事件对比"><div class="rrDiffGrid">
    <div class="rrDiffHead"><b class="ally">演练 · 进攻方</b><b class="foe">演练 · 防守方</b><b class="ally">采集 · 进攻方</b><b class="foe">采集 · 防守方</b></div>
    <div id="rrDiffRows"></div></div></div>`;
  const filter=$('rrDiffKind'),round=$('rrDiffRound'),search=$('rrDiffQuery'),log=$('rrDiffLog');
  if(prior){filter.value=prior.kind;search.value=prior.q;round.value=prior.round;if(round.selectedIndex<0)round.value=''}
  function draw(){
   const q=search.value.trim(),mode=filter.value;
   const show=p=>(!round.value||(p.a||p.b).round===Number(round.value))&&(!q||p.a?.text.includes(q)||p.b?.text.includes(q))&&
    (!mode||(mode==='diff'?['real','sim','changed'].includes(p.state):mode==='amount'?p.a?.kind!=='member'&&!!p.delta:p.state===mode));
   const body=[];let last,n=0;
   for(const p of pairs){
    if(!show(p))continue;
    const {a,b,state,delta}=p,entry=a||b;
    if(entry.round!==last){last=entry.round;body.push(`<h4 class="combatHeading">${last?'第 '+last+' 回合':'战前'}</h4>`)}
    const value=state==='changed'?p.changes.map(k=>k===a.metric?`${k} ${delta>0?'+':''}${num(delta)}`:k).join('、')+(p.estimated?'<small>来源待核对</small>':''):labels[state];
    const badge=`<b class="rrDelta">${value}</b>`;
    const left=b?`<span data-wing="${eventSide(b)||'unknown'}"><small>${b.index+1}</small>${flowText(b.text,wings.indexOf(eventSide(b)))}${badge}</span>`:'';
    const right=a?`<button type="button" data-wing="${eventSide(a)||'unknown'}" data-proof="${a.index+1}" title="${esc(a.raw)}"><small>${a.index+1}</small>${flowText(a.text,wings.indexOf(eventSide(a)))}${a.inferred?'（推算）':''}${b?'':badge}</button>`:'';
    body.push(`<div class="rrDiffRow ${state}">${left}${right}</div>`);n++;
   }
   $('rrDiffCount').textContent=`显示 ${n} / ${pairs.length} 行`;
   $('rrDiffRows').innerHTML=body.join('')||'<p class="combatStep">没有符合筛选条件的流水。</p>';log.scrollTop=0;
  }
  panel.oninput=e=>{e.stopPropagation();draw()};
  panel.onkeydown=e=>{if(e.key==='Enter'&&e.target===search)e.preventDefault()};
  draw();
 }
 function renderCompare(r,result,seed,openDiff){
  const observedData=observed(r),sim=new Map(result.roundData.map(d=>[d.round,d.left]));
  const delta=(n,m)=>n==null||m==null?'—':(n>m?'+':'')+num(n-m);
  const rows=[...new Set([...observedData.rounds.keys(),...sim.keys()])].sort((a,b)=>a-b).map(n=>{
   const a=observedData.rounds.get(n)||[],b=sim.get(n)||[];
   return [n,...[0,1].flatMap(i=>[num(b[i]),num(a[i]),delta(b[i],a[i])])];
  });
  const verdict=result.outcome.replace('我方胜利','进攻胜').replace('我方战败','防守胜');
  const box=$('rrCompared');
  const active=openDiff?'4':box.querySelector('[data-report-page][aria-pressed=true]')?.dataset.reportPage;
  const prior=$('rrDiffKind')&&{kind:$('rrDiffKind').value,q:$('rrDiffQuery').value,round:$('rrDiffRound').value};
  window.reportDeckUI.hideReportTip();
  box.innerHTML=`<div class="duelVerdict" role="status"><strong>演练 ${esc(verdict)} · ${result.rounds} 回合 · 种子 ${seed}</strong><strong>采集 ${winner[r.winner]} · ${r.rounds} 回合</strong><span>${r.winner==='unknown'?'胜负无法核对':verdict===winner[r.winner]?'胜负一致':'胜负不同'} · ${r.rounds===result.rounds?'回合数一致':'回合数不同'}</span></div>`+result.reportHtml;
  const difference=box.querySelector('[data-report-panel="3"]');
  difference.innerHTML='<h4>武将兵力校验</h4>'+table(['武将','演练余兵','采集余兵','差值','演练兵损','采集兵损','演练受疗','采集受疗'],result.units.map(u=>{
   const attack=u.side==='我方',v=r.stats.find(s=>s.name===u.name&&s.side===(attack?'attack':'defense'));
   return [(attack?'攻 · ':'守 · ')+u.name,num(u.hp),num(v?.remaining),delta(u.hp,v?.remaining),num(u.received),num(v?.loss),num(u.recovered),num(v?.heal)];
  }));
  const paired=[...observedData.rounds].filter(([n])=>sim.has(n));
  const errors=paired.map(([n,hp])=>[n,hp.reduce((sum,v,i)=>sum+Math.abs(v-sim.get(n)[i]),0)]);
  const first=errors.find(([,error])=>error>0),worst=errors.slice().sort((a,b)=>b[1]-a[1])[0];
  const statement=first?`第 ${first[0]} 回合首次出现余兵差异。第 ${worst[0]} 回合差异最大，双方绝对差值合计 ${num(worst[1])} 兵。`:paired.length?'可核对回合的双方余兵一致。':'没有可核对的完整回合。';
  const proof=first?r.lines.findIndex(l=>l.round===first[0])+1:0;
  const rounds=document.createElement('div');rounds.id='rrRounds';difference.append(rounds);
  rounds.innerHTML=`<h4>回合末余兵校验</h4><p>${statement} ${proof?`<button type="button" data-proof="${proof}">定位首次差异</button>`:''}</p>${table(['回合','攻 · 演练','攻 · 采集','攻 · 差值','守 · 演练','守 · 采集','守 · 差值'],rows)}<small>差值 = 演练 − 采集。采集余兵按已识别的兵损、治疗和余兵记录累计，缺失回合以 — 标记。随机判定、装备与 OCR 误差均可能影响结果。</small><p class="rrWarning">${esc(observedData.issues.slice(0,8).join('。'))}</p>`;
  showFlowDiff(box.querySelector('[data-report-panel="4"]'),r,result,prior);
  if(active&&active!=='0')box.querySelector(`[data-report-page="${active}"]`).click();
 }
 function bindLab(r){
  const f=$('rrSim');if(!f)return;
  window.reportDeckUI.bindReport($('rrCompared'));
  let timeout;
  const layouts=wings.map((key,i)=>layoutPicker(f,r.inferred[key],i,r.calibration||{}));
  const fields=()=>Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,Number(v)]));
  function readSide(v,key,i){
   const s=r.inferred[key],a=s.heroes;
   if(!a.length||a.length>3||a.some(h=>!heroesByName.has(h.name)||h.level<1||h.level>50||h.level!==a[0].level||h.troops<1||h.troops>50000))throw Error('请核对阵容、等级与初始兵力，当前资料不足以还原双方。');
   return {...s,...layouts[i].read(),isMine:v.mine===i,heroes:a.map((h,j)=>correctedHero(h,`u${i}${j}`,v)),shape:v['shape'+i],troop:v['troop'+i],morale:v['morale'+i]};
  }
  const teams=v=>wings.map((key,i)=>readSide(v,key,i));
  function refreshDecks(){
   const v=fields();
   wings.forEach((key,i)=>{
    const box=$('rrSide'+i),deck=box.querySelector('.rrDeck'),tech=box.querySelector('.foeBonuses');
    box.classList.toggle('away',v.mine!==i);
    box.querySelector('[data-identity]').textContent=v.mine===i?'我方':'敌方';
    const m=window.reportDeckUI.moraleRule(v['morale'+i]),badge=box.querySelector('[data-penalty]');
    badge.dataset.penalty=m.penalty;badge.textContent=m.name+' · 伤害和治疗'+(m.penalty?' −'+m.penalty+'%':'不变');
    let view;
    try{
     const side=readSide(v,key,i);
     view=window.reportDeckUI.render(side,i,j=>{
      const h=side.heroes[j],stats=h.panelStats;
      const panel=stats?`<div class="draftStats">面板 · ${['武力','智力','统率','先攻'].map(k=>k[0]+' '+num(stats[k])).join(' · ')}</div>`:'';
      const unknown=[];
      if(v[`u${i}${j}stars`]<0)unknown.push('武将星级');
      if(!h.innateLevel||h.items.some(id=>!h.itemLevels[id]))unknown.push('宝物等级');
      if(h.items.some(id=>h.itemStars[id]==null))unknown.push('宝物星级');
      return `${panel}${unknown.length?`<small class="rrWarning">${unknown.join('、')}未确认</small>`:''}<div class="draftFoot"><button type="button" data-check-gear>核对装备</button><b>兵力 ${num(h.troops)}</b></div>`;
     });
    }catch(err){
     box.querySelector('.rrFallback').hidden=false;tech.hidden=true;deck.textContent=err.message;return;
    }
    box.querySelector('.rrFallback').hidden=true;tech.hidden=false;
    const research=view.draft.team.config.research;
    tech.querySelector('summary small').textContent=Object.keys(research).length?view.bonuses.summary:'暂无可确认的科技和建筑记录';
    tech.querySelector('.foeBonusFields').innerHTML=view.bonuses.fields;
    for(const select of tech.querySelectorAll('select')){
     if(!Object.hasOwn(research,select.dataset.research))select.selectedOptions[0].textContent='未确认';
     select.disabled=true;
    }
    const expanded=deck.querySelector('.formationInfo')?.open;
    deck.innerHTML=view.deck;deck.querySelector('.formationInfo').open=!!expanded;
    for(const el of deck.querySelectorAll('[data-treasure-quality],.wearSlot,[data-view-hero]')){el.disabled=true;el.removeAttribute('title')}
    for(const el of deck.querySelectorAll('[data-kit]')){
     const j=el.closest('[data-slot]').dataset.slot;
     if(!v[`u${i}${j}${el.dataset.kit}`])el.textContent=kitKinds[el.dataset.kit]+' 未确认';
    }
    const field=(el,suffix)=>f.elements.namedItem(`u${i}${el.closest('[data-slot]').dataset.slot}${suffix}`);
    for(const select of deck.querySelectorAll('select[data-level],select[data-innate-level]')){
     const target=field(select,select.dataset.level?'item'+select.dataset.level:'innate');
     if(target.value==='0'){select.add(new Option('未知','0'),0);select.value='0'}
     select.oninput=e=>{e.stopPropagation();target.value=select.value;f.oninput()};
    }
    deck.onclick=e=>{
     const b=e.target.closest('button');if(!b)return;
     const d=b.dataset;
     if(d.layout!==undefined)return $('rrBoard'+i).querySelector('[data-edit-board]').click();
     if(d.pickTroop!==undefined)return openTroops(-1,null,{...view.draft,commit:team=>{f.elements.namedItem('troop'+i).value=team.troop||0;f.oninput();return true}});
     if(d.bonus)return showBonuses(-1,d.bonus,view.draft);
     if(d.heroStar||d.treasureStars){
      const dest=field(b,d.heroStar?'stars':'star'+d.treasureStars.slice(1));
      dest.value=d.heroStar?(dest.value===d.rank?'0':d.rank):b.value;f.oninput();return;
     }
     if(d.kit||d.checkGear!==undefined){
      box.querySelector('.rrGear').open=true;field(b,d.kit||'stars').focus();
     }
    };
   });
  }
  refreshDecks();
  const seedField=f.elements.namedItem('seed'),lock=f.elements.namedItem('seedLocked');
  let lastSeed=null,batchRun=0;
  const batchButton=$('rrBatch'),batchBox=$('rrBatchResult'),compared=$('rrCompared');
  function clearBatch(){
   batchRun++;batchButton.disabled=false;batchBox.hidden=true;batchBox.replaceChildren();
  }
  function snapshot(){
   const v=fields(),rules=Object.fromEntries(window.realRuleDefs.map(d=>[d.key,v[d.key]]));
   const seed=!lock.checked&&lastSeed!==null?window.reportDeckUI.rollFightSeed(lastSeed):v.seed;
   return {lineups:teams(v),seed,rules};
  }
  batchButton.onclick=async()=>{
   if(!f.reportValidity())return;
   clearTimeout(timeout);clearBatch();
   const run=batchRun,visit=epoch;
   const active=()=>batchRun===run&&current===r&&visit===epoch&&!root.hidden;
   batchButton.disabled=true;batchBox.hidden=false;
   batchBox.innerHTML='<div class="rrActions"><span role="status">正在批量演练…</span><progress max="100" value="0" aria-label="批量演练进度"></progress><button type="button">取消</button></div>';
   const status=batchBox.querySelector('span'),bar=batchBox.querySelector('progress');
   batchBox.querySelector('button').onclick=clearBatch;
   try{
    const {lineups,seed,rules}=snapshot();
    lastSeed=seed;seedField.value=seed;
    window.reportDeckUI.hideReportTip();compared.replaceChildren();
    const result=await window.reportDeckUI.runRealBatch(lineups,seed,rules,(done,total)=>{
     if(!active())return false;
     status.textContent=`正在批量演练 ${done} / ${total}`;bar.value=done;return true;
    });
    if(!active()||!result)return;
    const verdict={'我方胜利':'进攻胜','我方战败':'防守胜'};
    batchBox.innerHTML=result.html+`<p class="duelLimit">本地试算，兵损为初始兵力减去战后余兵。平均值包含胜、平、负全部场次。</p>
     <label>单场复盘 <select aria-label="选择批量演练场次"><option value="">选择场次查看流水对比</option>${result.rows.map((row,i)=>`<option value="${row.seed}">第 ${i+1} 场 · ${verdict[row.outcome]||'平局'} · 种子 ${row.seed}</option>`).join('')}</select></label>`;
    batchBox.querySelector('select').onchange=e=>{
     const selected=Number(e.target.value);
     if(!selected){compared.replaceChildren();return}
     try{
      const single=window.simulateRealReport(lineups,selected,rules,r.stats||[]);
      renderCompare(r,single,selected,true);
      compared.scrollIntoView({block:'start'});
     }catch(err){compared.textContent=err.message}
    };
    batchBox.scrollIntoView({block:'nearest'});
   }catch(err){if(active())batchBox.textContent=err.message}
   finally{if(run===batchRun){if(!active())clearBatch();else batchButton.disabled=false}}
  };
  batchBox.oninput=e=>e.stopPropagation();
  lock.oninput=e=>{
   e.stopPropagation();seedField.readOnly=!lock.checked;$('rrStored').textContent='';
   if(!lock.checked)seedField.value=lastSeed??window.reportDeckUI.rollFightSeed(1);
  };
  function compare(openDiff=false){
   clearTimeout(timeout);if(current!==r||root.hidden)return;
   clearBatch();
   if(!f.checkValidity()){$('rrCompared').textContent='请检查标出的数值范围。';return}
   try{
    const {lineups,seed,rules}=snapshot();
    const result=window.simulateRealReport(lineups,seed,rules,r.stats||[]);
    lastSeed=seed;seedField.value=seed;
    renderCompare(r,result,seed,openDiff);
   }catch(err){$('rrCompared').textContent=err.message}
  }
  f.onsubmit=e=>{e.preventDefault();compare(true);$('rrCompared').scrollIntoView({block:'start'})};
  f.oninput=e=>{clearBatch();if(!e||e.target.closest('.rrSet')||e.target.name==='mine')refreshDecks();clearTimeout(timeout);$('rrStored').textContent='';$('rrSaved').textContent='';if($('rrLive').checked)timeout=setTimeout(compare,200);else{$('rrCompared').textContent='参数已变化，请重新对比。'}};
  f.onclick=e=>{const b=e.target.closest('[data-proof]');if(!b)return;
   $('rrText').value=$('rrRound').value=$('rrKind').value='';lines();
   const l=$('rrLog').querySelector(`[data-line="${Number(b.dataset.proof)-1}"]`);
   l?.click();l?.scrollIntoView({block:'center'});
  };
  $('rrDefault').onclick=()=>{for(const d of window.realRuleDefs)f.elements.namedItem(d.key).value=d.value;$('rrStored').textContent='已恢复默认值，尚未保存。';compare()};
  const readRules=()=>{const applied=window.getRealRules();for(const d of window.realRuleDefs)f.elements.namedItem(d.key).value=applied[d.key]??d.value;compare()};
  $('rrReadRules').onclick=()=>{readRules();$('rrApplied').textContent='已读取常规演练参数。'};
  $('rrApplyRules').onclick=handle(()=>{
   if(!f.reportValidity())return;
   const v=fields();window.applyRealRules(Object.fromEntries(window.realRuleDefs.map(d=>[d.key,v[d.key]])));
   $('rrApplied').textContent='已应用。下次常规演练使用这组参数。';compare();
  });
  $('rrClearRules').onclick=handle(()=>{window.applyRealRules({});readRules();$('rrApplied').textContent='已还原本机常规演练和当前表单的默认参数。'});
  $('rrStore').onclick=async()=>{
   if(!f.reportValidity())return;
   const out=$('rrStored'),values=fields();layouts.forEach(board=>board.save(values));
   if(!lock.checked)delete values.seed;
   try{await api('calibrate',{id:r.id,values});out.textContent='阵图和参数已保存至本场战报。'}catch(e){out.textContent=e.message}
  };
  $('rrSaveBoth').onclick=async e=>{
   if(!f.reportValidity())return;
   const b=e.currentTarget,out=$('rrSaved');b.disabled=true;out.textContent='正在保存…';
   try{const saved=await window.saveRealTeams(teams(fields()),'采集 '+time(r.created).slice(5,16));out.textContent='已新增 '+saved.join('、')}catch(err){out.textContent=err.message}finally{b.disabled=false}
  };
  $('rrGoDrill').onclick=openDrill;
 }
 function reviewSkills(r){
  const tips=new Map(),observed=new Map();
  function add(name,meta,text,chance,owner){
   if(!name||!text)return;
   const info=[owner,...meta,chance!=null&&`发动概率 ${chance}%`].filter(Boolean).join(' · ')+'\n'+text;
   if(owner)observed.set(name,[observed.get(name),info].filter(Boolean).join('\n\n'));
   else tips.set(name,info);
  }
  for(const skill of Object.values(heroGear.skills))add(skill.name,['装备技能'],skill.desc);
  for(const t of byTactic.values())add(t.name,[t.owner?`${t.owner}专属战法`:'通用战法'],t.effect);
  for(const t of byItem.values())add(t.name,['自由宝物',t.type,`图鉴 ${t.level} 级`],t.effect,t.chance);
  for(const h of heroes){
   const lv=h.byQuality[0].skillLevels.at(-1);
   if(lv)add(h.mainSkill.name,[`${h.name}自带宝物`,h.mainSkill.type,`图鉴 ${lv.level} 级`],lv.description,lv.chancePct);
  }
  // The same treasure may have different levels on opposing teams.
  for(const side of wings)for(const h of r.inferred?.[side]?.heroes||[]){
   const owner=(side==='attack'?'进攻方':'防守方')+' · '+h.name;
   const hero=heroesByName.get(h.name),lv=hero?.byQuality[0].skillLevels[h.innateLevel-1];
   if(lv)add(hero.mainSkill.name,['自带宝物',hero.mainSkill.type,`${lv.level} 级`],lv.description,lv.chancePct,owner);
   for(const id of h.items){
    const t=byItem.get(id),n=h.itemLevels[id],stars=h.itemStars?.[id];
    if(!t||!n)continue;
    const item=personalTreasureLevel(id,n,{treasureQuality:h.itemQuality,treasureStars:{['i'+id]:stars}});
    if(item)add(t.name,['自由宝物',t.type,`${n} 级`,stars!=null&&`${stars} 星`],item.effect,item.chance,owner);
   }
  }
  for(const [name,text] of observed)tips.set(name,text);
  return tips;
 }
 function linkReviewSkills(container,r){
  const tips=reviewSkills(r);
  if(!tips.size)return;
  const names=[...tips.keys()].sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const pattern=new RegExp(names.join('|'),'g');
  // Operate on rendered text only, preserving Markdown structure and escaping.
  const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT),nodes=[];
  while(walker.nextNode())if(!walker.currentNode.parentElement.closest('button,a,pre'))nodes.push(walker.currentNode);
  for(const node of nodes){
   const text=node.data,fragment=document.createDocumentFragment();
   let start=0;
   for(const match of text.matchAll(pattern)){
    const name=match[0],button=document.createElement('button');
    button.type='button';button.textContent=name;button.dataset.resultSkill=name;button.dataset.effect=tips.get(name);
    fragment.append(text.slice(start,match.index),button);start=match.index+name.length;
   }
   if(start)node.replaceWith(fragment,text.slice(start));
  }
 }
 // Fill only missing matchups, without making another paid request. Use the
 // report's troop, never infer a deployed troop from a hero's talents.
 function supplementMatchups(answer,report){
  const teams=[null,['赵云','关羽','刘备'],['张辽','夏侯渊','曹操'],['曹仁','郭嘉','司马懿'],['黄盖','周瑜','鲁肃']];
  const arms=['','枪兵','骑兵','盾兵','弓兵'],missing=[];
  const rows=answer.split('\n').filter(line=>line.includes('|')).map(line=>line.replace(/[*`\s]/g,'').replace(/^\||\|$/g,'').split('|'));
  for(const side of wings){
   const label=side==='attack'?'进攻方':'防守方',troop=report.inferred?.[side]?.troop;
   const arm=armyRules.troops[troop]?.arm;
   for(const advantage of [true,false]){
    const direction=label+(advantage?'克制':'被克制');
    if(rows.some(row=>row[0]===direction&&heroes.filter(h=>row[1]?.includes(h.name)).length>=3))continue;
    const other=advantage?arm%4+1:(arm+2)%4+1;
    if(!report[side]?.length||!arm||troop===4002||!teams[other]?.every(name=>heroesByName.has(name))){
     const reason=troop===4002?'白马义从不计兵种克制':'缺少可核对的阵容或兵种';
     missing.push(`| ${direction} | 待核对 | ${reason}，需结合技能判断 |`);
     continue;
    }
    const reason=advantage?`${arms[arm]}克${arms[other]}`:`${arms[other]}克${arms[arm]}`;
    missing.push(`| ${direction} | ${teams[other].join('、')}（${arms[other]}） | ${reason} |`);
   }
  }
  if(!missing.length)return answer;
  return [answer,'','## 双方克制与被克制队伍 · 本地补充','以下仅按本场兵种举例，未计算技能、练度和站位。','',
   '| 对局方向 | 对手三将 | 依据 |','| --- | --- | --- |',...missing].join('\n');
 }
 let request=0;
 async function open(id){
  const token=++request,seq=epoch,r=await api('detail',{id});if(token!==request||seq!==epoch||root.hidden)return;
  current=r;sessionStorage.setItem(key,id);$('rrList').hidden=true;detail.hidden=false;
  const rounds=[...new Set(r.lines.map(l=>l.round))];
  detail.innerHTML=`<div class="rrCard"><div class="rrActions"><button id="rrBack">← 历史战报</button>${title(r)}<button id="rrExport" ${r.count?'':'disabled'}>导出文字 JSON</button><button id="rrRemove">移除</button></div>
   <div class="rrMatch" ${r.inferred?'hidden':''}>${team(r.attack,'attack')}${team(r.defense,'defense')}</div>
   <p class="rrWarning">${esc((r.warnings||[]).join(' '))}</p>
   <details open class="rrLab"><summary>双方配置反推与演练校验</summary>${compareForm(r)}</details>
   ${resultPanels(r)}
   <details><summary>武将统计</summary>${stats(r)}</details>
   <details><summary>AI 复盘与 Token 明细</summary><div id="rrUsage">${usageTable(r)}</div><p>将本场识别文字、阵容配置、统计、武将与自由宝物图鉴摘要和出场武将可选战法发送至已配置的 AI 服务，不发送截图。可能产生模型费用。</p>
    <button id="rrAI" ${r.count?'':'disabled'}>发送并复盘</button> <span id="rrAIStatus" role="status"></span>
    <details id="rrThinking" hidden open><summary>思考摘要</summary><div id="rrSummary"></div></details>
    <div id="rrAnswer" class="drillAIAnswer"></div></details></div>
   <div class="rrCard"><h3>采集 · 战斗流水</h3><small>左侧进攻方，右侧防守方。悬停查看识别原文，点击行号定位截图。识别文字可能有误。</small>
   <div class="rrActions"><input id="rrText" type="search" aria-label="检索战斗流水" placeholder="搜索武将、状态或战法"><select id="rrRound" aria-label="回合"><option value="">全部回合</option>${rounds.map(n=>`<option value="${n}">${n?'第 '+n+' 回合':'战前'}</option>`).join('')}</select><select id="rrKind" aria-label="行动类型"><option value="">全部记录</option><option value="attack">攻击</option><option value="loss">兵损</option><option value="heal">恢复</option><option value="control">控制</option></select><small id="rrMatched"></small></div>
   <div class="rrBody ${r.pages?'':'rrTextOnly'}"><div id="rrLog"></div>
    <div ${r.pages?'':'hidden'}><div class="rrActions"><button id="rrPrev">上一张</button><select aria-label="选择截图" id="rrPage">${Array.from({length:r.pages},(_,i)=>`<option value="${i}">${i+1} / ${r.pages}</option>`).join('')}</select><button id="rrNext">下一张</button><a id="rrFull" target="_blank" rel="noopener">查看大图</a><button id="rrLong">连续长图</button></div>
     <div id="rrPicture"><img id="rrImage" alt="战报正文"><div id="rrMark" hidden></div></div></div></div></div>
     <dialog id="rrStrip"><div class="top"><h3>连续长图</h3><button id="rrEnd">关闭</button></div><div id="rrSlices"></div></dialog>`;
  $('rrBack').onclick=showList;$('rrExport').onclick=()=>download(r);
  $('rrRemove').onclick=handle(async()=>{if(!confirm('确定移除这场战报及其存档截图？原始导入文件不受影响。'))return;await api('remove',{id,confirm:true});showList();await refresh()});
  $('rrText').oninput=$('rrRound').onchange=$('rrKind').onchange=lines;
  actualFlow=flowRows(r,r.lines);
  window.reportDeckUI.bindReport($('rrLog'));
  $('rrLog').addEventListener('click',e=>{const b=e.target.closest('[data-line]');if(!b)return;$('rrLog').querySelector('.active')?.classList.remove('active');b.classList.add('active');
   const phase=b.closest('[data-phase]').dataset.phase;
   for(const jump of $('rrLog').querySelectorAll('[data-phase-jump]'))jump.ariaPressed=String(jump.dataset.phaseJump===phase);
   const l=r.lines[+b.dataset.line];showPage(l.page,l.y);
  });
  $('rrPrev').onclick=()=>showPage(+$('rrPage').value-1);$('rrNext').onclick=()=>showPage(+$('rrPage').value+1);$('rrPage').onchange=e=>showPage(+e.target.value);
  $('rrLong').onclick=()=>{
   const h=r.height;
   $('rrSlices').innerHTML=r.offsets.map((d,i)=>{
    const top=Math.floor((h-d)/2),end=i===r.pages-1?h:Math.floor((h+r.offsets[i+1])/2);
    return `<div style="aspect-ratio:${r.width}/${end-top}"><img loading="lazy" style="transform:translateY(-${100*top/h}%)" src="/api/real-reports/${id}/${i}.webp" alt="第 ${i+1} 段"></div>`;
   }).join('');$('rrStrip').showModal();$('rrStrip').scrollTop=0;
  };
  $('rrEnd').onclick=()=>$('rrStrip').close();$('rrStrip').onclose=()=>$('rrSlices').replaceChildren();
  bindLab(r);
  window.reportDeckUI.bindReport($('rrAnswer'));
  $('rrAI').onclick=async e=>{
   const b=e.currentTarget,a=$('rrAnswer'),status=$('rrAIStatus'),thinking=$('rrThinking'),summary=$('rrSummary');
   b.disabled=true;status.textContent='正在准备战报…';thinking.hidden=false;thinking.open=true;
   let hasSummary=false,legacy=false;
   summary.textContent='等待服务商返回思考摘要…';a.replaceChildren();a.classList.add('rrPlain');
   function progress(type,text){
    if(current!==r)return;
    if(type==='legacy')legacy=true;
    if(type==='status')status.textContent=text;
    if(type==='summary'){
     if(!hasSummary){summary.replaceChildren();hasSummary=true}
     status.textContent='正在接收思考摘要…';
     const follow=summary.scrollHeight-summary.scrollTop-summary.clientHeight<36;
     summary.append(text);if(follow)summary.scrollTop=summary.scrollHeight;
    }
    if(type==='output'){
     if(!a.firstChild){
      status.textContent='正在生成复盘…';
      if(!hasSummary)summary.textContent='当前模型尚未返回公开摘要，正文已开始生成。';
     }
     a.append(text);
    }
   }
   try{
    const result=await api('ai',{id,stream:true},progress);r.tokens=result.tokens;
    const item=items.find(v=>v.id===id);if(item)item.tokens=r.tokens;
    if(current!==r)return;
    $('rrUsage').innerHTML=usageTable(r);detail.querySelector('.rrTokens').textContent=tokens(r);
    const answer=result.answer?.trim();
    if(!answer)throw Error('AI 没有返回复盘内容。');
    if(!hasSummary)summary.textContent=legacy?'本地服务返回了非流式结果，请重启点将台服务并刷新页面。':'本次模型未提供公开思考摘要。可检查模型是否支持摘要以及思考深度设置。';
    const formatted=await window.reportDeckUI.renderAnalysis(a,supplementMatchups(answer,r));
    a.classList.toggle('rrPlain',!formatted);
    linkReviewSkills(a,r);
    status.textContent='复盘完成';
   }catch(err){status.textContent=err.message;if(!hasSummary)thinking.hidden=true}finally{b.disabled=false}
  };
  showPage(0);lines();window.scrollTo(0,0);
 }
})();
