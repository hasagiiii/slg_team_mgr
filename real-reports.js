'use strict';
(()=>{
 const css=document.createElement('link');css.rel='stylesheet';css.href='/real-reports.css';document.head.append(css);
 $('mine').insertAdjacentHTML('afterend',`<section class="wrap" id="realReports" hidden>
  <div class="title"><h2>战报采集 <small id="rrCount"></small></h2><div class="rrActions">
   <button id="rrDrill">前往对战演练</button>
   <button id="rrImport">导入战报</button><button id="rrLocal" hidden>导入本机采集</button><select id="rrMode" aria-label="采集来源" hidden>
    <option value="mumu">MuMu · 自动采集</option>
    <option value="wegame">WeGame</option>
   </select><button id="rrProbe" hidden>检查连接</button>
   <button id="rrStart" class="primary" aria-describedby="rrCaptureRequirement" hidden>一键采集战报</button><input type="file" id="rrFile" accept=".txt,.json" hidden></div></div>
  <p id="rrCaptureRequirement" role="note">支持 MuMu 自动采集和 WeGame 窗口采集。</p>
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
 async function api(action,body={}){
  const res=await fetch('/api/real-reports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,account:playerName,...body})});
  const data=await res.json().catch(()=>null);
  if(!res.ok||!data)throw Error(data?.message||'读取失败，请检查点将台服务是否已更新。');return data;
 }
 function handle(fn){return async e=>{try{await fn(e)}catch(err){message(err.message,true)}}}
 function team(a,side){
  const total=a.reduce((s,h)=>s+h.troops,0);
  const portraits=a.map(h=>{
   const hero=heroesByName.get(h.name);
   const portrait=window.reportDeckUI.portrait({id:hero?.id,face:hero?.face,name:h.name,...(Object.hasOwn(h,'stars')?{heroStars:h.stars,heroTier:h.tier}:{})});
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
  const intro=`<p>${tokens(r)}。自动翻页、文字识别和反推均在本机完成。用量以服务商返回为准。</p>`;
  if(!calls.length)return intro;
  return intro+`<div class="duelTable rrScroll"><table><thead><tr><th>时间</th><th>模型</th><th>状态</th><th>输入</th><th>输出</th><th>合计 Token</th><th>历史记录</th></tr></thead><tbody>${calls.map((c,i)=>{
   const when=time(c.at),label=c.reviewId&&c.ok?'查看复盘':'查看详情';
   const remove=`<button type="button" data-remove-review aria-label="删除 ${esc(when)} 的复盘记录" ${c.callId?'':'disabled title="请重启点将台服务并刷新页面"'}>删除</button>`;
   return `<tr data-review-index="${i}"><td>${esc(when)}</td><td>${esc(c.model)}</td><td>${c.ok?'完成':'失败'}</td><td>${num(c.input)}</td><td>${num(c.output)}</td><td>${num(c.total)}</td><td><button type="button" aria-label="${label} ${esc(when)}" aria-controls="rrHistory">${label}</button>${remove}</td></tr>`;
  }).reverse().join('')}</tbody></table></div><small>点击记录可查看已保存的内容，不消耗 Token。</small>`;
 }
 function reportTitle(r){return r.title==='实战战报'?'采集战报':r.title}
 function overviewTeams(o){
  return o.sides.map((side,i)=>`<section class="duelSide ${i?'away':''}"><div class="duelHeader"><h3>${i?'右':'左'}侧</h3><small>兵力 ${num(side.remaining)} / ${num(side.total)}</small></div>
   <div class="rrMembers">${side.members.map(m=>`<div><b>${esc(m.name)}</b><span>${num(m.remaining)} / ${num(m.total)}</span></div>`).join('')}</div></section>`).join('');
 }
 function title(r){
  if(r.overview)return `<div class="rrHead"><strong class="rrBadge">${esc(r.overview.outcome)}</strong><small>${time(r.created)} · WeGame 战果 · 1 张图</small></div>`;
  return `<div class="rrHead"><strong class="rrBadge ${r.winner}">${winner[r.winner]}</strong><span>${r.rounds||'—'} 回合</span><small>${time(r.created)} · ${esc(reportTitle(r))} · ${r.pages} 张图 · ${r.count} 行</small><small class="rrTokens">${tokens(r)}</small></div>`}
 function runs(rows){
  $('rrRunCount').textContent=`最近 ${rows.length} 次`;
  $('rrRuns').innerHTML=rows.length?rows.map(j=>`<div class="rrRun"><time>${time(j.started)}</time><b>${j.source==='wegame'?'WeGame':j.source==='wegame-result'?'WeGame 战果':j.source==='wegame-detail'?'WeGame 详情':j.source==='retry'?'重新识别':j.source==='legacy'?'本机导入':'自动采集'}</b><span>${j.count} 张 · ${j.seconds} 秒 · ${j.tokens} Token</span><span>${esc(j.message)}</span>${items.some(r=>r.id===j.id)?`<button data-run="${j.id}">打开</button>`:''}</div>`).join(''):'<p>这里会记录采集、本机导入和重新识别任务，包括取消及失败原因。旧战报仍可在历史列表查看。</p>';
 }
 $('rrRuns').onclick=handle(e=>{const id=e.target.closest('[data-run]')?.dataset.run;if(id){$('rrRuns').parentElement.open=false;return open(id)}});
 $('rrDrill').onclick=openDrill;
 function list(){
  const q=$('rrQuery').value.trim().toLowerCase().split(/\s+/),win=$('rrWinner').value;
  const filtered=items.filter(r=>(!win||r.winner===win)&&q.every(t=>[reportTitle(r),r.overview?.outcome,...(r.overview?.sides||[]).map(s=>names(s.members)),names(r.attack),names(r.defense),time(r.created)].join(' ').toLowerCase().includes(t)));
  $('rrCount').textContent=`${filtered.length} / ${items.length} 场`;
  $('rrRows').innerHTML=filtered.map(r=>`<section class="rrCard">${title(r)}<div class="rrMatch">${r.overview?overviewTeams(r.overview):team(r.attack,'attack')+team(r.defense,'defense')}<button data-open="${r.id}">查看详情 →</button></div></section>`).join('')||`<div class="rrEmpty"><h3>${items.length?'未找到匹配的战报':'还没有采集战报'}</h3><p>${items.length?'试试只输入一个武将名。':local?'选择 MuMu 或 WeGame 采集战报，也可以导入已有截图。':'导入 TXT 或从战报采集页导出的 JSON 即可开始复盘。'}</p></div>`;
 }
 function showList(){actualFlow=[];current=null;detail.hidden=true;detail.replaceChildren();$('rrList').hidden=false;sessionStorage.removeItem(key);list()}
 function setBusy(busy){
  for(const id of ['rrStart','rrLocal','rrProbe','rrMode']){$(id).hidden=!local;$(id).disabled=busy}
  if($('rrRetry'))$('rrRetry').disabled=busy;
 }
 function captureMode(value){
  return ['wegame','wegame-detail','wegame-result'].includes(value)?'wegame':'mumu';
 }
 function modeHelp(){
  const wegame=captureMode($('rrMode').value)==='wegame';
  $('rrCaptureRequirement').textContent=!local?'本机管理员可使用 MuMu 或 WeGame 采集。':!wegame?
   '在 MuMu 打开「战报 → 详情」。工具会自动翻页、采集战果与装备并切回详情。请等采集结束再切换页面。':
   '在 WeGame 打开「战报 → 详情」。点一键采集后，30 秒内切回游戏，保持 16:9 窗口完整可见。工具会自动滚动、打开战果、逐将查看宝物、战具和坐骑，然后返回详情。请勿操作游戏或切换窗口，失焦或遮挡将停止。';
 }
 const modeKey=key+'.captureMode';
 $('rrMode').value=captureMode(sessionStorage.getItem(modeKey));
 $('rrMode').onchange=()=>{sessionStorage.setItem(modeKey,captureMode($('rrMode').value));modeHelp();message('')};
 function update(job){
  clearTimeout(timer);
  const busy=!!job.running;
  if(job.running&&job.source?.startsWith('wegame'))$('rrMode').value='wegame';
  setBusy(busy);modeHelp();
  $('rrCancel').hidden=!busy;$('rrProgress').hidden=!busy;
  if(job.message)message(job.message,job.stage==='error');
  else message(local?'选择采集来源，或导入已有战报。':'可导入 TXT 或战报 JSON。');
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
 $('rrProbe').onclick=handle(async()=>{message('正在检查游戏窗口…');const data=await api($('rrMode').value==='mumu'?'probe':'wegameProbe');message(data.message,!data.ready)});
 async function begin(action,body){
  setBusy(true);
  try{const job=await api(action,body);if(!root.hidden)update(job)}catch(e){setBusy(false);throw e}
 }
 $('rrStart').onclick=handle(()=>{
  const mode=captureMode($('rrMode').value);
  return mode==='mumu'?begin('start'):begin('wegame',{mode});
 });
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
  return table(['武将','造成兵损','净兵损','累计受损','收到治疗','攻击','暴击','控制','末次余兵'],r.stats.map(v=>[(v.side==='attack'?'攻 · ':'守 · ')+v.name,...['damage','netLoss','loss','heal','attacks','crits','controls','remaining'].map(k=>num(v[k]))]))+`<small>${esc(r.statsNote)}</small>`;
 }
 function showPage(i,y){
  if(!current?.pages)return;
  $('rrShots').showBody();
  i=Math.max(0,Math.min(i,current.pages-1));$('rrPage').value=i;
  $('rrPrev').disabled=!i;$('rrNext').disabled=i===current.pages-1;
  $('rrImage').src=`/api/real-reports/${current.id}/${i}.webp`;
  $('rrFull').href=$('rrImage').src;$('rrMark').hidden=y==null;
  $('rrMark').style.top=`${100*(y||0)/current.height}%`;
 }
 // Build each entry once, before filtering. A filtered line still belongs to
 // the same phase, side and original screenshot as it did in the full report.
 function eventSide(e){return ['attack','control','move','status'].includes(e.kind)?e.actorSide??e.targetSide:e.targetSide}
 function flowRows(report,rows){
  const sides=new Map(),columns={};
  for(const [i,key] of wings.entries())for(const h of report[key]){
   sides.set(h.name,sides.has(h.name)?null:i);
  }
  for(const row of report.lines){
   if(row.x==null)continue;
   if(row.kind==='member'&&row.side)columns[row.side]=row.x;
   else if(!row.round&&row.text){
    const title=lineupSide(flowLabel(row.text.normalize('NFKC').replace(/\s/g,'')));
    if(title!=null)columns[wings[title]]??=row.x;
   }
  }
  const split=columns.attack<columns.defense?(columns.attack+columns.defense)/2:null;
  let passive=false,lineup=null,section=null,effectOwner=null;
  const entries=rows.map((l,index)=>{
   const round=l.round||0,text=l.text;
   const compact=text.normalize('NFKC').replace(/\s/g,'');
   const label=flowLabel(compact);
   if(!round&&/^(被动阶段|指挥阶段|武将战法|武将战具|武将坐骑|武将宝物)$/.test(label))passive=true;
   const phase=label==='战斗结束'?'end':round?String(round):passive?'0':'team';
   const teamTitle=lineupSide(label);
   const heading=teamTitle!=null||!!flowStage(label)||/^出手顺序/.test(label)||/^.{1,5}阶段$/.test(label);
   if(heading||round){lineup=teamTitle;section=phase==='team'?flowStage(label):null}
   const first=(l.kind==='loss'||l.kind==='heal'?l.target:l.actor)||l.name||compact.match(/^【([^】]+)】/)?.[1];
   const col=split!=null&&l.x!=null?Number(l.x>=split):null;
   const explicit=eventSide(l)||l.side||(l.event?.target==='全队'&&l.event.targetSide);
   const side=teamTitle??(explicit?wings.indexOf(explicit):sides.get(first)??col??lineup);
   // 战前连续的“获得效果”属于上一条施加记录。受术者阵营仍用于着色和对比。
   if(!round&&!heading&&effectOwner!=null&&/^【[^】]+】获得效果/.test(compact)){
    return {index,round,phase,section,text,side,displaySide:effectOwner,depth:1,heading:false,kind:l.kind,raw:l.raw,inferred:l.inferred};
   }
   effectOwner=!round&&!heading&&/^【[^】]+】的【[^】]+】效果已施加/.test(compact)?side:null;
   return {index,round,phase,section,text,side,heading:heading&&teamTitle==null,kind:teamTitle!=null?'teamTitle':l.kind,raw:l.raw,inferred:l.inferred};
  });
  joinCampBonuses(rows,entries,sides,split);
  joinOpeningLines(report,rows,entries,split);
  return entries;
 }
 // The OCR stream is ordered by y, so the middle of a sentence can arrive
 // before its prefix. Only consume boxes that form one complete effect.
 function joinOpeningLines(report,rows,entries,split){
  const pending=new Map(),wrapped=new Map();
  const bowStart=/^【弦惊[】}]满级效果生效,?【弓兵系[】}]队伍武将武力\/智力\//;
  // The round badge can hide 统率 or be read together with it (统之三).
  // Accept a damaged tail only within the fixed max-level bow effect.
  const bowTail=/^(?:统[率之丿]?|纟)?[一二三四五六七八1-8]?(?:额外增加(\d+(?:\.\d+)?)点[。.]?)?$/;
  function finish(parts){
   if(!parts?.length)return;
   let owner=parts[0],ordered=parts.slice().sort((a,b)=>rows[a.index].x-rows[b.index].x);
   let compact=ordered.map(p=>p.text).join('').normalize('NFKC').replace(/\s/g,'');
   const previous=wrapped.get(owner.side);
   wrapped.delete(owner.side);
   let event,correctedText;
   if(owner.section==='阵型效果'){
     // OCR sometimes inserts 这 or ※ immediately before the hero's name.
     const m=compact.match(/^【([^【】]+)】生效,?[这※]?【([^【】]+)】(增伤|免伤)(?:增加|提高)(\d+(?:\.\d+)?)%[。.]?$/);
    if(!m||!report[wings[owner.side]]?.some(h=>h.name===m[2]))return;
    event={kind:'bonus',scope:owner.section,formation:m[1],target:m[2],targetSide:wings[owner.side],stat:m[3],amount:Number(m[4]),unit:'%'};
   }else if(bowStart.test(compact)||previous&&/^(?:统率|率)?额外增加/.test(compact)){
    if(!bowStart.test(compact)){
     const first=rows[previous.parts[0].index],next=rows[owner.index];
     if(first.page!==next.page||next.y-first.y>60||next.y<=first.y)return;
     compact=previous.compact+compact;
     parts=previous.parts.concat(parts);ordered=previous.ordered.concat(ordered);owner=parts[0];
    }
    const m=compact.replace(bowStart,'').match(bowTail);
    if(!m)return;
    if(!m[1]){wrapped.set(owner.side,{parts,ordered,compact});return}
    event={kind:'bonus',scope:'兵系科技',skill:'弦惊',target:'全队',targetSide:wings[owner.side],stat:'武力/智力/统率',amount:Number(m[1]),unit:'点',maxLevel:true};
    correctedText=`【弦惊】满级效果生效，【弓兵系】队伍武将${event.stat}额外增加${m[1]}点。`;
   }else{
    if(ordered.length!==2||!/^【[^【】]+[】}]效果生效,?$/.test(ordered[0].text.normalize('NFKC')))return;
    event=rows[ordered[1].index].event;
    if(event?.scope!=='兵系科技'||event.targetSide!==wings[owner.side])return;
   }
   owner.event=event;
   owner.raw=ordered.map(p=>p.raw??p.text).join(' ');
   owner.text=correctedText??ordered.map(p=>p.text).join('');
   owner.inferred=parts.some(p=>p.inferred);
   for(const p of parts.slice(1))p.mergedInto=owner.index;
  }
  function flush(){pending.forEach(finish);pending.clear();wrapped.clear()}
  for(const entry of entries){
   if(entry.phase!=='team')break;
   if(entry.heading||entry.kind==='teamTitle'){flush();continue}
   if(!['阵型效果','技术加成'].includes(entry.section))continue;
   const {x,y,page}=rows[entry.index];
   if(!Number.isFinite(x)||!Number.isFinite(y)){flush();continue}
   const side=split!=null?Number(x>=split):entry.side;
   if(side==null||entry.side!==side||entry.kind&&entry.kind!=='note'){flush();continue}
   const parts=pending.get(side),first=parts&&rows[parts[0].index];
   if(first&&first.page===page&&Math.abs(first.y-y)<=10)parts.push(entry);
   else{finish(parts);pending.set(side,[entry])}
  }
  flush();
 }
 // OCR sorts boxes by y first. Within one visual line either the attribute or
 // the hero can come first, and the other army's text may be interleaved.
 function joinCampBonuses(rows,entries,sides,split){
  const pending=new Map();let camp=false;
  for(const entry of entries){
   const line=rows[entry.index],compact=entry.text.normalize('NFKC').replace(/\s/g,'');
   if(entry.heading||entry.kind==='teamTitle'){
    camp=flowLabel(compact)==='阵营加成';pending.clear();continue;
   }
   if(!camp||entry.round)continue;
   // Older archives can contain an OCR glyph for the troop icon before a name.
   const text=compact.replace(/^[这※《〈«≪<]{1,2}(?=【)/,'');
   const col=split!=null&&line.x!=null?Number(line.x>=split):null;
   const previous=pending.get(col);pending.delete(col);
   const match=text.match(/^(?:【([^】]+)】)?(先攻|统率|武力|智力)(?:提高|增加)(\d+(?:\.\d+)?)%[。.]?$/);
   const name=match?.[1]??text.match(/^【([^】]+)】$/)?.[1];
   if(name?!sides.has(name):!match)continue;
   if(text!==compact){
    entry.raw??=entry.text;
    entry.text=text;
    entry.side=sides.get(name)??entry.side;
   }
   const part={entry,line,name,match};
   let hero=part,stat=part,owner=entry;
   if(!name||!match){
    if(!previous||!!previous.name===!!name){pending.set(col,part);continue}
    hero=name?part:previous;stat=match?part:previous;
    const gap=stat.line.x-hero.line.x;
    if(line.page!==previous.line.page||!(Math.abs(line.y-previous.line.y)<=10)||!(gap>0&&gap<=260)||
       (hero.entry.side!=null&&stat.entry.side!=null&&hero.entry.side!==stat.entry.side)){
     pending.set(col,part);continue;
    }
    owner=previous.entry;
    owner.text=hero.entry.text+stat.entry.text;
    owner.raw=[hero.line.raw??hero.line.text,stat.line.raw??stat.line.text].join(' ');
    owner.side=hero.entry.side??stat.entry.side;
    owner.inferred=hero.line.inferred||stat.line.inferred;
    entry.mergedInto=owner.index;
   }
   const event=stat.line.event;
   owner.event={kind:'bonus',scope:'阵营加成',target:hero.name,targetSide:wings[owner.side],
    stat:stat.match[2],amount:Number(stat.match[3]),unit:'%',...(event?.kind==='bonus'&&event.target===hero.name?event:{})};
  }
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
 function actualLine(row,badge=null,state=''){
  const {index,text,displaySide:side=row.side,kind,raw,heading,inferred}=row;
  const style=heading?'combatHeading':side==null?'combatStep':`combatLine ${side?'foe':'ally'}`;
  const attrs=badge==null?`data-line="${index}"`:`id="rrProof${index+1}" data-proof="${index+1}" data-wing="${heading?'unknown':wings[side]||'unknown'}"`;
  const number=badge==null?`<small>${index+1}</small>`:'';
  const content=number+flowText(text,row.side)+(inferred?'（推算）':'');
  const body=row.depth?`<span class="combatEffect" style="--depth:${row.depth}">${content}</span>`:content;
  return `<button type="button" ${attrs} class="${style} ${kind||''} ${state}" title="${esc(raw)}"><span>${body}${badge||''}</span></button>`;
 }
 let actualFlow=[];
 function lines(){
  const q=$('rrText').value.trim(),round=$('rrRound').value,kind=$('rrKind').value,log=$('rrLog');
  const filtered=actualFlow.filter(l=>l.mergedInto==null&&(!q||l.text.includes(q)||l.raw?.includes(q))&&(!round||l.round===+round)&&(!kind||l.kind===kind));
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
 const shotParts=[['hero','武将属性'],['gear','战具与坐骑'],['item0','自带宝物'],['item1','自由宝物 1'],['item2','自由宝物 2']];
 function panelShots(r){
  const files=new Set(r.panels?.images||[]),shots=[];
  if(files.has('result'))shots.push({key:'result',label:'战果总图'});
  for(let i=0;i<6;i++){
   const card=r.panels?.cards?.find(c=>c.index===i);
   const side=card?.side==='attack'?'进攻方':card?.side==='defense'?'防守方':i<3?'左侧':'右侧';
   const hero=`${side} ${i%3+1} · ${card?.name||r.panels?.overview?.[i]||'未识别武将'}`;
   for(const [part,label] of shotParts){
    const key=`${i}-${part}`;
    if(!files.has(key))continue;
    const name=part.startsWith('item')?card?.treasures?.[+part.at(-1)]?.name:'';
    shots.push({key,slot:i,hero,part,label:name?`${label} · ${name}`:label});
   }
  }
  return shots;
 }
 function shotControls(r,shots){
  if(!shots.length)return '<small>本场没有存档战果或武将截图。</small>';
  const heroes=new Map(shots.filter(s=>s.hero).map(s=>[s.slot,s.hero]));
  return `<div class="rrActions" id="rrShotTabs" role="group" aria-label="采集截图">
   ${r.pages?'<button type="button" data-shot="body">战报正文</button>':''}
   ${shots.some(s=>s.key==='result')?'<button type="button" data-shot="result">战果总图</button>':''}
   ${heroes.size?'<button type="button" data-shot="hero">武将 · 战具坐骑 · 宝物</button>':''}</div>
   <div id="rrPanelViewer" hidden>
    <div id="rrHeroShots"><select id="rrShotHero" aria-label="选择截图武将">${[...heroes].map(([slot,label])=>`<option value="${slot}">${esc(label)}</option>`).join('')}</select>
     <div class="rrActions" id="rrShotParts">${shotParts.map(([part,label])=>`<button type="button" data-part="${part}">${label}</button>`).join('')}</div></div>
    <div class="rrActions"><button type="button" id="rrShotPrev">上一张</button><span id="rrShotCount"></span><button type="button" id="rrShotNext">下一张</button><a id="rrShotFull" target="_blank" rel="noopener">查看大图</a></div>
    <strong id="rrShotTitle" aria-live="polite"></strong>
    <a id="rrShotLink" target="_blank" rel="noopener"><img id="rrShotImg" alt=""></a>
    <small id="rrShotError" class="rrWarning" hidden>截图加载失败，请检查存档或重新打开战报。</small>
    <small>原图可能包含角色名、联盟等信息，分享前请核对。</small>
   </div>`;
 }
 function bindShots(r,shots){
  const box=$('rrShots'),body=$('rrBodyShots'),viewer=$('rrPanelViewer');
  const tabs=box.querySelectorAll('[data-shot]'),parts=box.querySelectorAll('[data-part]');
  function select(mode){
   body.hidden=mode!=='body';
   if(viewer)viewer.hidden=mode==='body';
   for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.shot===mode));
  }
  box.showBody=()=>select('body');
  if(!shots.length)return;
  const hero=$('rrShotHero'),img=$('rrShotImg');
  let index=0,lastHero=shots.find(s=>s.hero);
  function show(shot){
   if(!shot)return;
   index=shots.indexOf(shot);
   select(shot.hero?'hero':'result');
   $('rrHeroShots').hidden=!shot.hero;
   if(shot.hero){
    lastHero=shot;hero.value=String(shot.slot);
    for(const b of parts){
     const part=shots.find(s=>s.slot===shot.slot&&s.part===b.dataset.part);
     b.disabled=!part;b.title=part?.label||'该截图未采集';
     b.setAttribute('aria-pressed',String(shot===part));
     b.onclick=()=>show(part);
    }
   }
   $('rrShotPrev').disabled=index===0;$('rrShotNext').disabled=index===shots.length-1;
   $('rrShotCount').textContent=`${index+1} / ${shots.length}`;
   img.alt=$('rrShotTitle').textContent=[shot.hero,shot.label].filter(Boolean).join(' · ');
   $('rrShotError').hidden=true;
   img.src=$('rrShotFull').href=$('rrShotLink').href=`/api/real-reports/${r.id}/panel-${shot.key}.webp`;
  }
  img.onerror=()=>{$('rrShotError').hidden=false};
  hero.onchange=()=>{
   const options=shots.filter(s=>s.slot===+hero.value);
   show(options.find(s=>s.part===lastHero.part)||options[0]);
  };
  $('rrShotPrev').onclick=()=>show(shots[index-1]);$('rrShotNext').onclick=()=>show(shots[index+1]);
  for(const b of tabs)b.onclick=()=>b.dataset.shot==='body'?box.showBody():show(b.dataset.shot==='result'?shots[0]:lastHero);
  if(!r.pages)show(shots[0]);
 }
 function captureGallery(r){
  const images=new Set(r.panels?.images||[]);
  if(!r.pages&&!images.size)return '';
  const link=(file,label)=>`<a href="/api/real-reports/${r.id}/${file}.webp" target="_blank" rel="noopener">${esc(label)}</a>`;
  const pages=Array.from({length:r.pages},(_,i)=>link(i,`第 ${i+1} 页`)).join(' ');
  const groups=[];
  for(let i=0;i<6;i++){
   const card=r.panels?.cards?.find(c=>c.index===i);
   const links=shotParts.filter(([part])=>images.has(`${i}-${part}`)).map(([part,label])=>link(`panel-${i}-${part}`,label)).join(' ');
   if(links)groups.push(`<div class="rrActions"><b>${i<3?'左':'右'}侧 ${i%3+1} · ${esc(card?.name||'武将未识别')}</b>${links}</div>`);
  }
  return `<details class="rrPanelData"><summary>采集截图 · 战报 ${r.pages} 张 · 战果及面板 ${images.size} 张</summary>
   <small>点击查看存档截图。完整页面可能包含角色名、联盟等信息，分享前请核对。</small>
   ${pages?`<div class="rrActions"><b>战报正文</b>${pages}</div>`:''}
   ${images.has('result')?`<div class="rrActions">${link('panel-result','战果总图')}<small>开场兵力取自战报详情开头的阵容记录。</small></div>`:''}
   ${groups.join('')}</details>`;
 }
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
    const hero=heroesByName.get(c.name),name=c.name||'武将 '+(id+1);
    const stars=heroStarField({name},{tier:hero?.byQuality?.[0]?.quality??4,stars:c.stars},true);
    return `<section><div class="rrActions"><strong>${tag} · ${esc(name)}　${stars}</strong>${link(id+'-hero','属性')}${link(id+'-gear','装备')}</div>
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
 // Calibration only stores numbers. Reserve -1 in each model selector for the reviewed image.
 function scannedKit(values,key,kind){
  const prefix=key+'Scan',id=values[prefix],model=heroGear.items[id];
  if(!model||model.kind!==kind)return null;
  const skills=[0,1].map(j=>values[prefix+'Skill'+j]||null);
  if(skills.some((n,j)=>n&&!model.pools[j].includes(n))||kind==='weapon'&&model.quality===3&&skills.every(Boolean))return null;
  const stats={};
  kitStats.forEach((name,j)=>{
   const n=values[prefix+'Stat'+j];
   if(Number.isInteger(n)&&n>0&&n<=999999)stats[name]=n;
  });
  return [1,2].includes(Object.keys(stats).length)?{id,skills,stats}:null;
 }
 function scanLabel(piece){
  const model=heroGear.items[piece.id];
  return `图片识别 · ${model.name} · ${kitGrades[model.quality]}品`;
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
    const piece=scannedKit(saved,k+kind,kind);
    const scan=piece?`<option value="-1" ${value===-1?'selected':''}>${esc(scanLabel(piece))}</option>`:'';
    return `<label>${kind==='weapon'?'战具':'坐骑'}<select name="${k+kind}"><option value="0">未确认</option>${scan}${choices}</select></label>`;
   });
   const qualities=heroesByName.get(h.name)?.byQuality||[];
   const quality=qualities.find(q=>q.quality===(saved[k+'tier']??h.tier))?.quality??qualities[0]?.quality??4;
   return `<div><b>${esc(h.name)}</b>${starField(k+'stars','武将',h.stars,quality+1)}${kits.join('')}${levels(k+'innate',h.innateName||'自带宝物',h.innateLevel)}${h.items.map(id=>{
    const name=byItem.get(id)?.name||id;
    return levels(k+'item'+id,name,h.itemLevels?.[id],treasureLevels[id]?.length||10)+starField(k+'star'+id,name,h.itemStars?.[id],(h.itemQuality?.[id]??armyRules.treasureRules.items[id]?.quality??4)+1);
   }).join('')}</div>`;
  }).join('')}</details>`;
 }
 function correctedHero(hero,k,v){
  const h=structuredClone(hero);h.id=heroesByName.get(h.name).id;h.heroKit??={};
  h.troops=v[k+'hp']??hero.troops;
  h.innateLevel=v[k+'innate']||null;
  h.stars=v[k+'stars']>=0?v[k+'stars']:null;
  const base=heroesByName.get(h.name);
  if(base.byQuality.some(q=>q.quality===v[k+'tier']))h.tier=v[k+'tier'];
  const manual=[0,1,2,3].map(n=>v[k+'pt'+n]);
  if(manual.every(n=>Number.isInteger(n)&&n>=0)){
   h.points=manual;h.pointsSource='manual';
  }
  h.itemStars=Object.fromEntries(h.items.filter(id=>v[k+'star'+id]>=0).map(id=>[id,v[k+'star'+id]]));
  h.itemLevels=Object.fromEntries(h.items.filter(id=>v[k+'item'+id]).map(id=>[id,v[k+'item'+id]]));
  for(const kind of ['weapon','mount']){
   const id=v[k+kind],model=heroGear.items[id];
    if(id===-1){
     const piece=scannedKit(v,k+kind,kind);
     if(!piece)throw Error(`${h.name} 的图片识别数据无效，请重新核对装备。`);
     h.heroKit[kind]=piece;
    }else if(!id)delete h.heroKit[kind];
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
 function sideFields(s,i,saved){
  const choices=(options,value)=>Object.entries(options).map(([id,o])=>`<option value="${id}" ${+id===value?'selected':''}>${esc(o.name)}</option>`).join('');
  const missing=[!s.shape&&'阵型',!s.troop&&'兵种',s.morale==null&&'战意'].filter(Boolean);
  return `<div class="rrFallback" hidden>
    <label>阵型<select name="shape${i}">${choices(armyRules.shapes,saved['shape'+i]??s.shape??15501)}</select></label>
    <label>兵种<select name="troop${i}"><option value="0">未指定</option>${choices(armyRules.troops,saved['troop'+i]??s.troop)}</select></label>
    <small>${esc(names(s.heroes))}</small></div>
    ${missing.length?`<small class="rrWarning">${missing.join('、')}未识别，请核对预填值。</small>`:''}
    <details class="foeBonuses"><summary>技术与建筑加成 <small class="foeBonusSummary"></small></summary><div class="foeBonusFields"></div></details>
    <div class="rrDeck"></div>
    <details class="rrBoardDetails"><summary>阵石与站位 · ${s.layouts?.length>1?s.layouts.length+' 种候选':'查看阵图'}</summary><section class="rrBoard" id="rrBoard${i}"></section></details>
    ${equipmentFields(s,i,saved)}`;
 }
 function hpKeyFor(r){return 'djt.reportHP.v1.'+JSON.stringify([playerName,r.id])}
 const validHP=n=>Number.isInteger(n)&&n>=1&&n<=50000;
 const hpSlot=(i,source,h)=>JSON.stringify([i,source,h.id??heroesByName.get(h.name)?.id??h.name]);
 function draftKey(r){return 'djt.reportDraft.v1.'+JSON.stringify([playerName,r.id])}
 // Old capture calibrations used the OCR roster index. Personal copies have their own slots.
 function cardValues(r,values){
  const result={...values};
  wings.forEach((key,i)=>{
   const side=r.inferred?.[key],version=values?.['cardOrder'+i];
   if(!side?.sourceSlots||version===2)return;
   const order=version===1&&side.previousSlots?side.sourceSlots.map(slot=>side.previousSlots.indexOf(slot)):side.sourceSlots;
   result['cardOrder'+i]=2;
   if(version===1&&!side.previousSlots)return;
   for(const [k,v] of Object.entries(values||{})){
    const m=k.match(/^(u[01]|board[01]_cell)([0-2])(.*)$/);
    if(m&&(m[1]===`u${i}`||m[1]===`board${i}_cell`)&&order.includes(+m[2]))delete result[k];
   }
   order.forEach((old,j)=>{
    const prefix=`u${i}${old}`,cell=`board${i}_cell${old}`;
    for(const [k,v] of Object.entries(values||{})){
     if(k.startsWith(prefix))result[`u${i}${j}`+k.slice(prefix.length)]=v;
     if(k===cell)result[`board${i}_cell${j}`]=v;
    }
   });
  });
  return result;
 }
 function loadHP(r){
  const hp={};
  try{
   const stored=localStorage.getItem(hpKeyFor(r)),legacy=localStorage.getItem(draftKey(r));
   if(stored!=null){
    for(const [k,v] of Object.entries(JSON.parse(stored)||{}))if(k.startsWith('[')&&validHP(v))hp[k]=v;
   }else{
    let old;
    try{old=JSON.parse(legacy)}catch{}
    function migrate(i,id,heroes,values){
     heroes?.forEach((h,j)=>{
      const n=values?.[`u${i}${j}hp`];
      if(validHP(n))hp[hpSlot(i,id,h)]=n;
     });
    }
    const prior=r.priorRoster?{inferred:r.priorRoster}:r;
    const capture={...cardValues(prior,r.calibration),...cardValues(prior,old?.values)};
    wings.forEach((key,i)=>{
     migrate(i,'',prior.inferred?.[key]?.heroes,capture);
     const drafts=old?.sources?.[i]?.drafts;
     if(Array.isArray(drafts))for(const pair of drafts){
      if(!Array.isArray(pair))continue;
      const [id,d]=pair;
      if(typeof id==='string'&&/^\d+$/.test(id)&&Array.isArray(d?.side?.heroes))migrate(i,id,d.side.heroes,d.values);
     }
    });
    if(legacy||Object.keys(hp).length)localStorage.setItem(hpKeyFor(r),JSON.stringify(hp));
   }
   if(legacy)localStorage.removeItem(draftKey(r));
  }catch{}
  return hp;
 }
 function compareForm(r,hp={}){
  if(!r.inferred||!window.realRuleDefs)return '<p>请刷新点将台，载入新版演练引擎。</p>';
  const saved={},seed=window.reportDeckUI.rollFightSeed(1);
  const mine=window.reportDeckUI.personalTeams();
  const choices=mine.map(({index,label})=>`<option value="${index}">${esc(label)}</option>`).join('');
  const forms=wings.map((key,i)=>{
   const s=r.inferred[key],label=i?'防守方':'进攻方';
   return `<section class="duelSide" id="rrSide${i}">
     <div class="duelHeader"><h3>${label} · <span data-identity></span></h3>
     <button type="button" data-rr-reparse aria-label="重新解析${label}阵容" title="根据战报详情和战果面板重新解析${label}全队配置与加点">重新解析</button>
    ${window.reportDeckUI.moraleField(i,saved['morale'+i]??s.morale??100,label,'morale'+i)}<button type="button" data-rr-temp="${i}">存入临时库</button></div>
     <label class="rrSource">阵容来源<select data-rr-source="${i}" aria-label="${label}选择我的配队或临时队伍" autocomplete="off">
      <option value="">采集反推阵容</option>${choices?`<optgroup label="我的配队">${choices}</optgroup>`:''}<optgroup label="临时队伍库" data-rr-library></optgroup></select></label>
     <div class="rrActions"><button type="button" data-rr-update hidden>保存到原队</button><small data-rr-status role="status"></small></div>
    <div class="rrWarning" data-troop-difference hidden><span></span> <button type="button">恢复采集兵种</button></div>
    <div class="rrSideFields">${sideFields(s,i,saved)}</div>
     <details data-rr-evidence><summary>采集反推依据 · ${s.facts?.length||0} 条</summary>${evidence(s)}</details></section>`;
  });
  const rules=window.realRuleDefs.map(d=>`<label class="rrRule"><span>${esc(d.label)}<small>默认 ${d.value} · ${d.min} 至 ${d.max}</small></span><input type="number" name="${d.key}" value="${saved[d.key]??d.value}" min="${d.min}" max="${d.max}" step="${d.step}" required><small>${esc(d.formula)}</small></label>`).join('');
  return `<form id="rrSim"><div class="duelRun"><label>我方<select name="mine"><option value="0">进攻方</option><option value="1" ${saved.mine===1?'selected':''}>防守方</option></select></label><button type="button" id="rrSaveBoth">一键保存双方到对战队伍</button><button type="button" id="rrGoDrill">前往对战演练</button><span id="rrSaved" role="status"></span></div>
     <small>仅开场兵力自动缓存在本机。修改配队后点「保存到原队」永久更新，或「存入临时库」另存新队。切换阵容或刷新会放弃未保存的调整。拖动同队头像可换序，阵图站位不变。</small>
   <div class="duelSides drillDecks rrSet">${forms.join('')}</div>
   <div class="duelRun"><button class="primary" type="submit">一键对比演练和采集</button>
    <button type="button" id="rrBatch">批量演练 100 次</button>
    <label>本场种子<input name="seed" type="number" min="1" max="999999999" value="${seed}" readonly required></label>
    <label><input type="checkbox" name="seedLocked" value="1" >固定种子</label>
      <label><input type="checkbox" id="rrLive" checked>实时重算</label><span id="rrStored" role="status"></span>
      <button type="button" id="rrResetDraft">清除兵力缓存</button><small id="rrDraftStatus" role="status">${Object.keys(hp).length?'已读取本场兵力缓存':'仅缓存开场兵力'}</small></div>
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
 // Some saved reports have comparable events on only part of the OCR rows.
 function flowFact(row,index,roster,report,captureSide){
  if(row.event)row={...row,...row.event};
  // Promoted treasure names include a display-only colour in the drill.
  if(row.kind==='trigger'&&row.scope==='武将宝物'&&row.skill)row={...row,skill:row.skill.replace(/·[紫橙]$/,'')};
  // Compare section names independently of OCR columns. Only lineup titles have a side.
  if(row.text&&(!row.kind||['note','teamTitle','stage','heading'].includes(row.kind)||row.stat==='战意')){
   const compact=row.text.normalize('NFKC').replace(/\s/g,'');
   const label=flowLabel(compact),side=lineupSide(label),stage=flowStage(label);
   if(stage&&(!row.target||row.kind==='note'||row.kind==='heading'||row.kind==='stage')){
    row={...row,kind:'stage',target:stage};
   }else if(!row.round&&side!=null&&(!row.targetSide||row.targetSide===wings[side])){
    row={...row,kind:'stage',target:'阵容',targetSide:wings[side]};
   }else if(!row.round){
    const morale=compact.match(/^(?:战意(?:高昂|衰弱|溃散)\()?战意值:?(\d{1,3})(?=\)|[,。]|$)/);
    if(morale)row={...row,kind:'bonus',target:'全队',targetSide:row.targetSide??row.side??captureSide,
     scope:'队伍信息',stat:'战意',unit:'',amount:Number.isFinite(row.amount)?row.amount:Number(morale[1])};
    const bond=compact.match(/^【([^【】]+)】将缘(效果生效|已激活|效果未生效|已激活。当前不同排,无法触发效果)[。.]?$/);
    if(bond)row={...row,kind:'setting',scope:'将缘加成',stat:bond[1],target:'全队',
     targetSide:row.targetSide??row.side??captureSide,value:bond[2]==='效果生效'||bond[2]==='已激活'};
   }
  }
  // Earlier drill flows recorded the bond's display label instead of its effect state.
  if(!row.round&&row.kind==='setting'&&row.target==='全队'&&['将缘已激活','将缘效果生效','将缘效果未生效','不同排，未生效'].includes(row.value)){
   row={...row,scope:'将缘加成',value:row.value==='将缘已激活'||row.value==='将缘效果生效'};
  }
  if(!row.round&&(!row.kind||['note','heading','teamTitle','stage'].includes(row.kind)||row.stat==='兵种克制')){
   const side=row.targetSide??row.side??captureSide;
   const counter=row.counter??counterRelation(row.stat==='兵种克制'?row.value??row.text:row.text,side);
   if(counter)row={...row,kind:'setting',target:'全队',targetSide:side,stat:'兵种克制',counter};
  }
  const {kind,actor}=row;
  const member=kind==='member',target=member?row.name:row.target;
  const targetSide=kind==='stage'&&target!=='阵容'?null:row.targetSide??row.side??roster.get(target),actorSide=row.actorSide??roster.get(actor);
  const unit=member&&report[targetSide]?.find(h=>h.name===target);
  const amount=member?row.troops??unit?.troops:row.amount;
  const metric={member:'初始兵力',loss:'兵损',heal:'恢复',bonus:row.stat,shield:'盾甲'}[kind];
  const global=kind==='stage'||kind==='order';
  if(!kind||kind==='note'||!target||metric&&!Number.isFinite(amount)){
   return {kind:'note',index,round:row.round||0,raw:row.raw,detail:row.detail||row.text||'未识别',
    targetSide:targetSide??roster.get(row.text?.match(/^【([^】]+)】/)?.[1]),uncertain:true};
  }
  const phase=!global&&['普攻阶段','主动阶段'].includes(row.phase)?row.phase:null;
  const attackType=({兵刃:'武力',谋略:'智力'})[row.attackType]??row.attackType;
  return {...row,round:row.round||0,index,target,targetSide,actorSide,phase,metric,amount,
   attackType:attackType==='攻击'?null:attackType,level:row.level??unit?.level,
   uncertain:!global&&!targetSide||!!actor&&!actorSide||!!row.inferred};
 }
 function flowLabel(compact){return compact.replace(/^[《【〖\[]+|[》】〗\]。:]+$/g,'')}
 // OCR and older flows name only the opposing arm. In the drill's arm order
 // each arm counters the next one, including 弓兵 → 枪兵 at the wraparound.
 function counterRelation(text,side){
  if(typeof text!=='string'||!text.includes('克'))return;
  const label=flowLabel(text.normalize('NFKC').replace(/\s/g,''));
  if(label==='双方兵种互不克制')return {mode:'neutral'};
  if(label==='本场不计兵种克制')return {mode:'disabled'};
  const against=label.match(/^(?:队伍被|受到)([枪骑盾弓]兵)(?:队伍)?克制$/);
  const over=label.match(/^(?:队伍克制([枪骑盾弓]兵)|(?:队伍)?对([枪骑盾弓]兵)(?:队伍)?形成克制)$/);
  if(!against&&!over)return;
  const other=armName.indexOf(against?against[1]:over[1]||over[2]);
  const own=against?other%4+1:(other+2)%4+1;
  const attack=side==='attack',opponent=attack?'defense':'attack';
  return {mode:'counter',by:against?opponent:side,attackArm:attack?own:other,defenseArm:attack?other:own};
 }
 // Compare the relationship across perspectives, but keep each source line
 // in its original column exactly once. Never invent a second OCR proof.
 function alignCounters(actual,simulation){
  return wings.flatMap(side=>{
   const left=actual.filter(e=>e.targetSide===side),right=simulation.filter(e=>e.targetSide===side);
   return Array.from({length:Math.max(left.length,right.length)},(_,i)=>{
    const a=left[i],b=right[i];
    const observed=a??(!left.length&&actual.length===1?actual[0]:null);
    const expected=b??(!right.length&&simulation.length===1?simulation[0]:null);
    const changed=observed&&expected&&['mode','by','attackArm','defenseArm'].some(k=>observed.counter[k]!==expected.counter[k]);
    const state=observed?.uncertain||expected?.uncertain?'uncertain':!observed?'sim':!expected?'real':changed?'changed':'same';
    return {a,b,state,delta:null,changes:changed?['兵种克制']:[]};
   });
  });
 }
 function flowStage(label){
  if(/^(?:战斗阶段.?)?第[一二三四五六七八九十\d]+回合(?:开始)?$/.test(label))return '回合开始';
  if(label==='战斗结算')return '战斗结束';
  if(label==='被动与指挥阶段')return '被动阶段';
  return /^(?:队伍信息|兵种克制|阵营加成|阵型效果|兵种特性|技术加成|建筑加成|将缘加成|兵种地形效果|武将战法|武将战具|武将坐骑|阵型阵石|武将宝物|准备阶段|被动阶段|指挥阶段|普攻阶段|主动阶段|追击阶段|结算阶段|战斗开始|战斗结束|回合开始|回合结束)$/.test(label)?label:null;
 }
 function lineupSide(label){
  return /^(攻击|进攻)阵容$/.test(label)?0:/^(防守|防御)阵容$/.test(label)?1:null;
 }
 function factChanges(a,b){
  const fields={amount:a.metric,level:'等级',critical:'暴击',attackType:'攻击类型',effect:'状态',
    value:a.kind==='order'?'出手顺序':a.stat==='兵种'?'兵种':a.stat==='兵种克制'?'兵种克制':a.scope==='将缘加成'?'将缘效果':'效果',formation:'阵型',boost:'图腾增伤',guard:'图腾减伤',total:'叠加后',
   ...(a.kind==='settlement'?{remaining:'余兵',damage:'伤害',heals:'治疗',crits:'暴击次数'}:{})};
  return Object.keys(fields).filter(k=>a[k]!=null&&b[k]!=null&&a[k]!==b[k]).map(k=>fields[k]);
 }
 function alignFlow(left,right){
  // Preserve order for repeated events on this target. Missing fields are unknown.
  const score=(a,b)=>{
   if(a.actor&&b.actor&&a.actor!==b.actor||a.actorSide&&b.actorSide&&a.actorSide!==b.actorSide||
      a.phase&&b.phase&&a.phase!==b.phase||a.cause&&b.cause!==a.cause||
      a.kind==='shield'&&a.skill&&b.skill&&a.skill!==b.skill)return 0;
   const exact=a.amount===b.amount&&a.critical===b.critical&&a.attackType===b.attackType&&a.effect===b.effect;
   return 4+Number(exact)*2+Number(!!a.actor&&!!b.actor);
  };
  const width=right.length+1,pairs=[];
  let i=0,j=0;
  const pair=(a,b)=>{
   const changes=a&&b?factChanges(a,b):[];
   const state=a?.uncertain||b?.uncertain?'uncertain':!a?'sim':!b?'real':changes.length?'changed':'same';
   const delta=a?.amount!=null&&b?.amount!=null?Number((b.amount-a.amount).toFixed(4)):null;
   const estimated=delta!=null&&['loss','heal'].includes(a.kind)&&(!a.actor||!b.actor);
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
 function compareFlows(report,actual,simulation,captureRows){
  const roster=new Map();
  for(const key of wings)for(const h of report[key])roster.set(h.name,roster.has(h.name)?null:key);
  const groups=new Map(),pairs=[],counters=[[],[]];
  const passiveOpening=[false,false];
  let previousCapture;
  for(const [side,rows] of [actual,simulation].entries())for(const [index,row] of rows.entries()){
   const capture=side?null:captureRows?.[index];
   if(capture?.mergedInto!=null)continue;
   const source=capture?.event?{...row,text:capture.text,raw:capture.raw,inferred:capture.inferred,event:capture.event}:row;
   const entry=flowFact(source,index,roster,report,wings[capture?.side]);
   if(!side){
    // 同一目标可能连续受击。只把紧跟攻击声明的抵挡归给该攻击者。
    if(entry.kind==='shield'&&entry.stat==='抵挡'&&!entry.actor&&previousCapture?.kind==='attack'&&
       previousCapture.round===entry.round&&previousCapture.target===entry.target&&previousCapture.targetSide===entry.targetSide){
     entry.actor=previousCapture.actor;entry.actorSide=previousCapture.actorSide;
    }
    previousCapture=entry;
   }
   if(entry.kind==='stage')passiveOpening[side]=entry.target==='被动阶段';
   else if(entry.round||['order','prepare','trigger'].includes(entry.kind)&&!entry.bondId)passiveOpening[side]=false;
   if(entry.kind==='note'){
    pairs.push({a:side?null:entry,b:side?entry:null,state:'uncertain',delta:null,changes:[]});continue;
   }
   const {round,kind,targetSide,target,stat,scope,unit,skill}=entry;
   if(!round&&stat==='兵种克制'&&entry.counter&&wings.includes(targetSide)){
    counters[side].push(entry);continue;
   }
   // The same stat may be granted again by a weapon or tactic after preparations.
   const bondBonus=kind==='bonus'&&stat==='兵力招降'&&(entry.bondId||passiveOpening[side]&&!scope);
   const key=JSON.stringify([round,kind,targetSide,target,stat,bondBonus?'将缘预备':kind==='bonus'?scope||'':null,unit||'',
    ['trigger','prepare','roll'].includes(kind)?skill:null]);
   if(!groups.has(key))groups.set(key,[[],[]]);
   groups.get(key)[side].push(entry);
  }
  pairs.push(...alignCounters(...counters));
  for(const sides of groups.values())pairs.push(...alignFlow(...sides));
  // Anchor simulation-only lines beside the last paired event, not at the round's end.
  const bySim=new Map(pairs.filter(p=>p.b).map(p=>[p.b.index,p]));
  let anchor=-1,lastRound=-1;
  for(let i=0;i<simulation.length;i++){
   const p=bySim.get(i);
   if(p.b.round!==lastRound){lastRound=p.b.round;anchor=-1}
   if(p.a)anchor=p.a.index;
   else p.after=anchor;
  }
  return pairs.sort((x,y)=>(x.a||x.b).round-(y.a||y.b).round||
   (x.a?.index??x.after)-(y.a?.index??y.after)||Number(!x.a)-Number(!y.a)||(x.b?.index??0)-(y.b?.index??0));
 }
 function drillLine(view,index,badge,state=''){
  const {html,side,depth,trait}=view;
  const style=side==null?'combatStep':`combatLine ${side?'foe':'ally'}${trait?' traitLine':''}${view.bondReady?' bondReady':''}${view.rosterRow===0?' teamTitle':''}`;
  const content=depth?`<span class="combatEffect" style="--depth:${depth}">${html}</span>`:html;
  return `<small class="rrLineNo">${index+1}</small><div data-wing="${wings[side]||'unknown'}" class="${style} ${state}"><span>${content}${badge}</span></div>`;
 }
 // The brief is generated down each army's column, while OCR reads across.
 // Use the drill's visual order, with each capture attached to its matched cell.
 function openingDiffRows(pairs){
  const blocks=new Map(['阵容标题','阵容','队伍信息','兵种克制','阵营加成','阵型效果','兵种特性','技术加成','建筑加成','将缘加成'].map(key=>[key,{titles:[],lanes:[[],[]]}]));
  const grouped=new Set(),rows=[];
  for(const p of pairs){
   const e=p.b||p.a;
   if(e.round)continue;
   if(e.kind==='stage'&&e.target!=='阵容'){
    if(blocks.has(e.target)){blocks.get(e.target).titles.push(p);grouped.add(p)}
    continue;
   }
   let key;
   if(e.kind==='stage'&&e.target==='阵容')key='阵容标题';
   else if(e.kind==='member'||p.actual?.kind==='member')key='阵容';
   else if(e.kind==='bonus')key=['属性科技','兵系科技'].includes(e.scope)?'技术加成':e.scope;
   else if(e.kind==='totem')key='建筑加成';
   else if(e.kind==='setting')key=({阵型:'阵型效果',兵种:'兵种特性',兵种克制:'兵种克制'})[e.stat]||'将缘加成';
   else if(e.kind==='note')key=p.actual?.section;
   if(!blocks.has(key))continue;
   // Older captures can lack x coordinates or start with a formation name.
   // For paired team facts use the structured army, not an inferred OCR column.
   const side=e.targetSide!=null?wings.indexOf(e.targetSide):p.drill?.side??p.actual?.side;
   if(side!==0&&side!==1){
    if(e.kind==='note'){blocks.get(key).titles.push(p);grouped.add(p)}
    continue;
   }
   if(p.actual&&p.actual.side!==side)p.actual={...p.actual,side};
   if(p.drill&&p.drill.side!==side)p.drill={...p.drill,side};
   blocks.get(key).lanes[side].push(p);grouped.add(p);
  }
  for(const [key,{titles,lanes}] of blocks){
   for(const title of titles)rows.push({cells:[title]});
   const columns=lanes.map(lane=>{
     const drill=lane.filter(p=>p.b).sort((x,y)=>(x.drill.rosterRow??x.b.index)-(y.drill.rosterRow??y.b.index));
    const slots=new Map(drill.map((p,i)=>[p,i]));
    // Place extra OCR records before their next match without shifting later rows.
    const gaps=new Map();let next=drill.length;
    for(let i=lane.length-1;i>=0;i--){
     const p=lane[i];
     if(slots.has(p)){if(p.a&&p.b)next=slots.get(p);continue}
     if(!gaps.has(next))gaps.set(next,[]);
     gaps.get(next).push(p);
    }
    return {drill,gaps};
   });
   const lineup=key==='阵容'||key==='阵容标题',end=Math.max(...columns.map(c=>c.drill.length));
   for(let i=0;i<=end;i++){
    const gaps=columns.map(c=>c.gaps.get(i)?.reverse()||[]);
    for(let j=0;j<Math.max(...gaps.map(g=>g.length));j++)rows.push({lineup,cells:gaps.map(g=>g[j]).filter(Boolean)});
    if(i<end)rows.push({lineup,cells:columns.map(c=>c.drill[i]).filter(Boolean)});
   }
  }
  return {rows,grouped};
 }
 // A match can cross another match when the two battles play out differently.
 // Keep the longest increasing chain of matches on shared rows. All other
 // entries stay in their own source order and keep their original diff result.
 function orderedFlowRows(left,right){
  const positions=new Map(right.map((p,i)=>[p,i])),tails=[],previous=new Map();
  for(const p of left){
   if(!positions.has(p))continue;
   let lo=0,hi=tails.length;
   while(lo<hi){
    const mid=(lo+hi)>>1;
    if(positions.get(tails[mid])<positions.get(p))lo=mid+1;else hi=mid;
   }
   previous.set(p,tails[lo-1]);tails[lo]=p;
  }
  const anchors=[];
  for(let p=tails.at(-1);p;p=previous.get(p))anchors.push(p);
  const rows=[];let i=0,j=0;
  for(const match of [...anchors.reverse(),undefined]){
   while(left[i]!==match)rows.push([left[i++],null]);
   while(right[j]!==match)rows.push([null,right[j++]]);
   if(match)rows.push([left[i++],right[j++]]);
  }
  return rows;
 }
 function showFlowDiff(panel,report,result,prior){
  const pairs=compareFlows(report,report.lines,result.flow,actualFlow);
  for(const p of pairs){
   p.actual=p.a&&actualFlow[p.a.index];
   p.drill=p.b&&result.flowViews[p.b.index];
   p.searchText=p.drill?.html.replace(/<[^>]*>/g,'');
  }
  const opening=openingDiffRows(pairs);
  const labels={changed:'有变化',sim:'仅演练',real:'仅采集',same:'相同',uncertain:'待核对'};
  const rounds=[...new Set(pairs.map(p=>(p.a||p.b).round))];
  const count=kind=>pairs.filter(p=>p.state===kind).length;
  panel.innerHTML=`<div class="rrActions rrDiffTools">
   <select aria-label="流水对比回合" id="rrDiffRound"><option value="">全部回合</option>${rounds.map(n=>`<option value="${n}">${n?'第 '+n+' 回合':'战前'}</option>`).join('')}</select>
   <select aria-label="流水差异类型" id="rrDiffKind"><option value="">全部流水</option><option value="diff">只看差异</option><option value="bonus">属性与加成</option><option value="skill">被动与技能触发</option><option value="status">状态与盾甲</option><option value="amount">兵损与恢复差额</option>${Object.entries(labels).map(([k,title])=>`<option value="${k}">${title} · ${count(k)}</option>`).join('')}</select>
   <input type="search" id="rrDiffQuery" placeholder="检索武将、宝物或战法" aria-label="搜索对比流水"><small role="status" id="rrDiffCount"></small></div>
   <p class="duelLimit">战前队伍信息按演练排版整行对比，行号上攻下守。差额为演练减采集。悬停可看原文，点击右侧可定位采集行。推算、归属不清和只有说明文字的记录标为待核对。</p>
   <div id="rrDiffLog" tabindex="0" aria-label="战斗事件对比"><div class="rrDiffGrid combatTimeline">
    <div class="rrDiffHead"><small>行号</small><b class="ally">演练 · 进攻方</b><b class="foe">演练 · 防守方</b><small aria-hidden="true"></small><small>行号</small><b class="ally">采集 · 进攻方</b><b class="foe">采集 · 防守方</b></div>
    <div id="rrDiffRows"></div></div></div>`;
  const filter=$('rrDiffKind'),round=$('rrDiffRound'),search=$('rrDiffQuery'),log=$('rrDiffLog');
  if(prior){filter.value=prior.kind;search.value=prior.q;round.value=prior.round;if(round.selectedIndex<0)round.value=''}
  function draw(){
   const q=search.value.trim(),mode=filter.value;
   const kinds={bonus:['bonus','totem','setting'],skill:['trigger','prepare','roll','condition'],status:['control','status','expire','shield','avoid']};
   const show=p=>{
    const e=p.a||p.b;
    if(round.value&&e.round!==Number(round.value))return false;
    if(q&&![p.actual?.text,p.actual?.raw,p.searchText,p.b?.detail].some(s=>s?.includes(q)))return false;
    if(mode==='diff')return ['real','sim','changed'].includes(p.state);
    if(mode==='amount')return ['loss','heal'].includes(e.kind)&&!!p.delta;
    return !mode||(kinds[mode]?kinds[mode].includes(e.kind):p.state===mode);
   };
   const body=[],matches=pairs.filter(show),visible=matches.filter(p=>!opening.grouped.has(p)),owners=new Map();let n=0;
   // One original drill line can describe several comparisons. Render it once,
   // preferring the actual result over a derived attack when both are visible.
   for(const p of visible)if(p.drill){
    if(!owners.has(p.drill)||p.b.sourceIndex==null)owners.set(p.drill,p);
   }
   const extra=new Map();
   for(const p of visible)if(!p.a&&p.drill&&owners.get(p.drill)!==p){
    if(!extra.has(p.drill))extra.set(p.drill,[]);
    extra.get(p.drill).push(p);
   }
   function cell(p,left,right){
    const {a,b,state,delta}=p;
    const value=state==='changed'?p.changes.map(k=>k===a?.metric?`${esc(k)} ${delta>0?'+':''}${num(delta)}${a.unit==='%'?' 个百分点':''}`:k).join('、')+(p.estimated?'<small>来源待核对</small>':''):labels[state];
    const ref=left&&!right&&a?` · 采集 ${a.index+1}`:'';
    const badge=state==='same'?'':`<b class="rrDelta">${value}${ref}</b>`;
    const also=extra.get(p.drill)||[];
    const note=also.map(other=>`<b class="rrDelta">${({attack:'攻击 · ',shield:'盾甲 · '})[other.b.kind]||''}${labels[other.state]}</b>`).join('');
    return {state,ref,
     left:left?drillLine(p.drill,b.sourceIndex??b.index,badge+note,state+(also.some(other=>other.state==='sim')?' sim':'')):'',
     right:right?`<label class="rrLineNo" for="rrProof${a.index+1}">${a.index+1}</label>`+actualLine(p.actual,left?'':badge,state):''};
   }
   function row(cells){
    const state=cells.every(c=>c.state===cells[0].state)?cells[0].state:'mixed';
    const middle=state==='same'?`<b class="rrDiffSame">相同${cells[0].ref}</b>`:'';
    body.push(`<div class="rrDiffRow ${state}">${cells.map(c=>c.left).join('')}${middle}${cells.map(c=>c.right).join('')}</div>`);n++;
   }
   const drill=[...owners.values()].sort((x,y)=>(x.b.sourceIndex??x.b.index)-(y.b.sourceIndex??y.b.index));
   const actual=visible.filter(p=>p.actual).sort((x,y)=>x.a.index-y.a.index);
   const brief=opening.rows.filter(r=>r.cells.some(show));
   const openingRow=r=>row(r.cells.map(p=>cell(p,p.drill,p.actual)));
   const lineup=brief.filter(r=>r.lineup),details=brief.filter(r=>!r.lineup);
   if(lineup.length){body.push('<div class="rrDiffLineup">');lineup.forEach(openingRow);body.push('</div>')}
   // Keep round boundaries even when there are no matches in a whole round.
   const sections=new Map(rounds.map(n=>[n,{left:[],right:[]}]));
   for(const p of drill)sections.get(p.b.round).left.push(p);
   for(const p of actual)sections.get(p.a.round).right.push(p);
   for(const [roundNo,{left,right}] of sections){
    if(!left.length&&!right.length&&(roundNo||!details.length))continue;
    body.push(`<h4 class="combatHeading">${roundNo?'第 '+roundNo+' 回合':'战前'}</h4>`);
    if(!roundNo)details.forEach(openingRow);
    for(const [l,r] of orderedFlowRows(left,right))row([cell(l||r,l,r)]);
   }
   $('rrDiffCount').textContent=`显示 ${n} 行 · 匹配 ${matches.length} / ${pairs.length} 条记录`;
   $('rrDiffRows').innerHTML=body.join('')||'<p class="combatStep">没有符合筛选条件的流水。</p>';log.scrollTop=0;
  }
  panel.oninput=e=>{e.stopPropagation();draw()};
  panel.onkeydown=e=>{if(e.key==='Enter'&&e.target===search)e.preventDefault()};
  draw();
 }
 function renderCompare(r,result,seed,openComparison){
  const observedData=observed(r),sim=new Map(result.roundData.map(d=>[d.round,d.left]));
  const delta=(n,m)=>n==null||m==null?'—':(n>m?'+':'')+num(n-m);
  const rows=[...new Set([...observedData.rounds.keys(),...sim.keys()])].sort((a,b)=>a-b).map(n=>{
   const a=observedData.rounds.get(n)||[],b=sim.get(n)||[];
   return [n,...[0,1].flatMap(i=>[num(b[i]),num(a[i]),delta(b[i],a[i])])];
  });
  const verdict=result.outcome.replace('我方胜利','进攻胜').replace('我方战败','防守胜');
  const box=$('rrCompared');
  const active=openComparison?'3':box.querySelector('[data-report-page][aria-pressed=true]')?.dataset.reportPage??'3';
  const prior=$('rrDiffKind')&&{kind:$('rrDiffKind').value,q:$('rrDiffQuery').value,round:$('rrDiffRound').value};
  window.reportDeckUI.hideReportTip();
  box.innerHTML=`<div class="duelVerdict" role="status"><strong>演练 ${esc(verdict)} · ${result.rounds} 回合 · 种子 ${seed}</strong><strong>采集 ${winner[r.winner]} · ${r.rounds} 回合</strong><span>${r.winner==='unknown'?'胜负无法核对':verdict===winner[r.winner]?'胜负一致':'胜负不同'} · ${r.rounds===result.rounds?'回合数一致':'回合数不同'}</span></div>`+result.reportHtml;
  const difference=box.querySelector('[data-report-panel="3"]');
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
 // Refresh the captured evidence without recreating either side's form or discarding drafts.
 function prepareParsed(r,parsed){
  const {attack,defense,winner,rounds,lines:rows,stats:records,warnings,statsNote,unattributedLoss}=parsed;
  if(![attack,defense,rows,records,warnings].every(Array.isArray)||!rows.length||
     rows.length!==r.lines.length||rows.some((row,j)=>row.raw!==(r.lines[j].raw||r.lines[j].text)))
   throw Error('战报原文已变化或解析结果不完整，请刷新后重试。');
  const summary={attack,defense,winner,rounds};
  const changes={...summary,lines:rows,stats:records,warnings,statsNote,unattributedLoss};
  const item=items.find(item=>item.id===r.id);
  const same=(fields,previous)=>Object.entries(fields).every(([key,value])=>JSON.stringify(value)===JSON.stringify(previous[key]));
  if(same(changes,r)&&(!item||same(summary,item)))return ()=>{};
  const next={...r,...changes},flow=flowRows(next,rows);
  const match=team(attack,'attack')+team(defense,'defense'),table=stats(next),heading=title(next);
  return ()=>{
   Object.assign(r,changes);
   if(item)Object.assign(item,summary);
   list();
   detail.querySelector('.rrHead').outerHTML=heading;
   $('rrCaptured').innerHTML=match;
   $('rrWarnings').textContent=warnings.join(' ');
   $('rrStats').innerHTML=table;
   actualFlow=flow;lines();
  };
 }
 // Keep manual levels separate from the evidence. Calibration keys must be ASCII.
 function researchEditor(base,i,saved){
  const research={...base},keys=new Map();
  for(const [id,rule] of Object.entries({...armyRules.statTech,...armyRules.arms}))keys.set(id,[`tech${i}_${id}`,rule.maxLv]);
  totemCamps.forEach((camp,j)=>keys.set('totem'+camp,[`totem${i}_${j}`,10]));
  for(const [id,[key,max]] of keys){
   const level=saved[key];
   if(Number.isInteger(level)&&level>=0&&level<=max)research[id]=level;
  }
  let controls=[];
  function readLevel(select){
   const id=select.dataset.research,level=select.value===''?undefined:Number(select.value);
   if(level===research[id])return false;
   if(level==null)delete research[id];else research[id]=level;
   return true;
  }
  return {research,
   // Restoring a form can change the displayed levels without firing input/change.
   sync(){for(const select of controls)readLevel(select)},
   bind(tech,family,refresh){
    controls=tech.querySelectorAll('select[data-research]');
    for(const select of controls){
     const id=select.dataset.research;
     if(!Object.hasOwn(base,id)){
      const inactive=armyRules.arms[family]&&armyRules.arms[id]&&id!==String(family);
      select.add(new Option(inactive?'本场不适用':'未确认',''),0);
     }
     select.value=research[id]??'';
     select.oninput=select.onchange=e=>{
      e.stopPropagation();
      if(!readLevel(select))return;
      refresh();
      tech.querySelector(`[data-research="${id}"]`)?.focus({preventScroll:true});
     };
    }
   },
   save(values){
    for(const [id,[key]] of keys)if(research[id]!=null&&research[id]!==base[id])values[key]=research[id];
   }
  };
 }
 function bindLab(r,hp=loadHP(r)){
  const f=$('rrSim');if(!f)return;
  window.reportDeckUI.bindReport($('rrCompared'));
  let timeout,revision=0;
  const activeSides=wings.map(key=>r.inferred[key]);
  const initial={},overrides={};
  const pointSource=h=>({manual:'手动加点',panel:'面板推算',approx:'近似加点（待校验）',personal:'配队加点'})[h.pointsSource]||'战报加点';
  const pointSummary=h=>`${pointSource(h)} · ${['武力','智力','统率','先攻'].map((k,n)=>k[0]+'+'+h.points[n]).join(' · ')}`;
  const editors=activeSides.map((s,i)=>researchEditor(s.research||{},i,initial));
  const layouts=activeSides.map((s,i)=>layoutPicker(f,{...s,research:editors[i].research},i,initial));
  const fields=()=>{
   editors.forEach(editor=>editor.sync());
   return {...overrides,...Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,Number(v)]))};
  };
  // Keep calibration fields and board cells indexed by source slot, including empty slots.
  function slotOrder(i){
   const slots=activeSides[i].heroes.map((_,j)=>j);
   const order=slots.map(j=>overrides[`u${i}${j}order`]);
   return slots.every(j=>order.includes(j))?order:slots;
  }
  function readSide(v,key,i,preview=false){
   const s=activeSides[i],a=s.heroes;
   if(!a.length||a.length>3||a.some(h=>!heroesByName.has(h.name)||h.level<1||h.level>50||h.level!==a[0].level))throw Error('请核对阵容和等级，当前资料不足以还原双方。');
   const order=slotOrder(i),heroes=order.map(j=>correctedHero(a[j],`u${i}${j}`,v));
   for(const h of heroes)if(!validHP(h.troops)){
    if(!preview)throw Error(`${h.name} 的开场兵力须为 1 至 50000 的整数。`);
    // Keep the editor available even when OCR missed a troop count.
    h.troops=1;
   }
   if(!preview)for(const h of heroes)if(h.points){
    const base=heroesByName.get(h.name),limit=budget(base,{stars:h.stars??0,tier:h.tier??base.byQuality[0].quality},s.peak??h.level);
    const excess=spent(h)-limit;
    if(excess>0)throw Error(`${h.name} 加点超出 ${excess} 点，请核对星阶或收回多余点数。`);
   }
   const layout=layouts[i].read();
   for(const prop of ['positions','cells'])if(layout[prop])layout[prop]=layout[prop].map((_,j)=>layout[prop][order[j]??j]);
   return {...s,...layout,research:{...editors[i].research},isMine:v.mine===i,heroes,shape:v['shape'+i],troop:v['troop'+i],morale:v['morale'+i]};
  }
  const teams=v=>wings.map((key,i)=>readSide(v,key,i));
  function updateTotal(deck){
   const inputs=Array.from(deck.querySelectorAll('[data-rr-hp]'));
   if(!inputs.length)return;
   const total=deck.querySelector('.deckActions small');
   total.textContent=inputs.every(el=>el.validity.valid)?`开场兵力 ${num(inputs.reduce((n,el)=>n+el.valueAsNumber,0))}`:'请核对开场兵力';
  }
  function refreshDecks(){
   const v=fields();
   wings.forEach((key,i)=>{
    const box=$('rrSide'+i),deck=box.querySelector('.rrDeck'),tech=box.querySelector('.foeBonuses');
    box.classList.toggle('away',v.mine!==i);
    box.querySelector('[data-identity]').textContent=v.mine===i?'我方':'敌方';
    const original=r.inferred[key].troop,chosen=v['troop'+i],warning=box.querySelector('[data-troop-difference]');
    warning.hidden=!armyRules.troops[original]||chosen===original;
    if(!warning.hidden){
     const source=activeSides[i]!==r.inferred[key]?'所选队伍':'本次演练';
     warning.querySelector('span').textContent=`采集为${armyRules.troops[original].name}，${source}使用${armyRules.troops[chosen]?.name||'未指定兵种'}。`;
     warning.querySelector('button').onclick=()=>{f.elements.namedItem('troop'+i).value=original;f.oninput()};
    }
    const m=window.reportDeckUI.moraleRule(v['morale'+i]),badge=box.querySelector('[data-penalty]');
    badge.dataset.penalty=m.penalty;badge.textContent=m.name+' · 伤害和治疗'+(m.penalty?' −'+m.penalty+'%':'不变');
    const order=slotOrder(i);
    let view;
    try{
     const side=readSide(v,key,i,true);
     view=window.reportDeckUI.render(side,i,slot=>{
      const j=order[slot],h=side.heroes[slot],stats=h.panelStats;
      const labels=['武力','智力','统率','先攻'];
      const panel=stats&&Object.keys(stats).length?`<div class="draftStats">采集面板 · ${labels.map(k=>k[0]+' '+(Number.isInteger(stats[k])?num(stats[k]):'—')).join(' · ')}</div>`:'';
      const assigned=h.points?`<div class="draftStats">${pointSummary(h)}</div>`:'<small class="rrWarning">加点未确认，已保留可用点数</small>';
      const unknown=[];
      if(v[`u${i}${j}stars`]<0)unknown.push('武将星级');
      if(!h.innateLevel||h.items.some(id=>!h.itemLevels[id]))unknown.push('宝物等级');
      if(h.items.some(id=>h.itemStars[id]==null))unknown.push('宝物星级');
      const hpKey=`u${i}${j}hp`,original=activeSides[i].heroes[j].troops,hp=v[hpKey]??original;
      const input=`<label class="rrHP">兵力 <input type="number" inputmode="numeric" min="1" max="50000" step="1" required data-rr-hp="${hpKey}" aria-label="${i?'防守':'进攻'}方${esc(h.name)}开场兵力" value="${Number.isFinite(hp)&&hp!==0?hp:''}" title="开场兵力 1 至 50000，原值 ${num(original)}"></label>`;
      const scan=`<button type="button" data-rr-scan="${h.id}" aria-label="为${esc(h.name)}识别战具和坐骑图片">图片识别</button>`;
      return `${panel}${assigned}${unknown.length?`<small class="rrWarning">${unknown.join('、')}未确认</small>`:''}<div class="draftFoot">${scan}<button type="button" data-check-gear>核对装备</button>${input}</div>`;
     });
    }catch(err){
     box.querySelector('.rrFallback').hidden=false;tech.hidden=true;deck.textContent=err.message;return;
    }
    box.querySelector('.rrFallback').hidden=true;tech.hidden=false;
    const research=view.draft.team.config.research;
    tech.querySelector('summary small').textContent=Object.keys(research).length?view.bonuses.summary:'暂无可确认的科技和建筑记录';
    tech.querySelector('.foeBonusFields').innerHTML=view.bonuses.fields;
    editors[i].bind(tech,armyRules.troops[view.draft.team.troop]?.arm,()=>f.oninput());
    const expanded=deck.querySelector('.formationInfo')?.open;
    deck.innerHTML=view.deck;deck.querySelector('.formationInfo').open=!!expanded;
    updateTotal(deck);
    for(const el of deck.querySelectorAll('[data-treasure-quality],.wearSlot')){el.disabled=true;el.removeAttribute('title')}
    for(const el of deck.querySelectorAll('[data-view-hero]')){
     el.disabled=order.length<2;el.title=el.disabled?'':'拖到同队武将卡片上交换顺序';
    }
    window.reportDeckUI.bindMemberDrag(deck,(to,id)=>{
     const from=view.draft.team.members.indexOf(id);
     if(from<0||order[to]==null||from===to)return;
     [order[from],order[to]]=[order[to],order[from]];
     order.forEach((source,j)=>overrides[`u${i}${j}order`]=source);
     f.oninput();
    },'.soldier[data-duel-slot]');
    const sourceSlot=el=>order[el.closest('[data-slot]').dataset.slot];
    for(const el of deck.querySelectorAll('[data-kit]')){
     const j=sourceSlot(el);
     if(!v[`u${i}${j}${el.dataset.kit}`])el.textContent=kitKinds[el.dataset.kit]+' 未确认';
    }
    const field=(el,suffix)=>f.elements.namedItem(`u${i}${sourceSlot(el)}${suffix}`);
    for(const select of deck.querySelectorAll('select[data-level],select[data-innate-level]')){
     const target=field(select,select.dataset.level?'item'+select.dataset.level:'innate');
     if(target.value==='0'){select.add(new Option('未知','0'),0);select.value='0'}
     select.oninput=e=>{e.stopPropagation();target.value=select.value;f.oninput()};
    }
    deck.onclick=e=>{
     const b=e.target.closest('button');if(!b)return;
      const d=b.dataset;
      if(d.rrScan){
       if(!window.scanHeroKit)return notice('图片识别组件未加载，请刷新重试。',true);
       const k=`u${i}${sourceSlot(b)}`,side=activeSides[i];
       return window.scanHeroKit(+d.rrScan,{title:view.draft.title+' · 战报校准',applyReportKit(pieces){
        if(current!==r||activeSides[i]!==side||root.hidden)throw Error('战报或队伍已切换，请重新选择武将。');
        for(const piece of pieces){
         const kind=heroGear.items[piece.id].kind,key=k+kind,prefix=key+'Scan';
         const select=f.elements.namedItem(key);
         overrides[prefix]=piece.id;
         piece.skills.forEach((n,j)=>overrides[prefix+'Skill'+j]=n||0);
         kitStats.forEach((name,j)=>{
          const field=prefix+'Stat'+j;
          if(piece.stats[name])overrides[field]=piece.stats[name];else delete overrides[field];
         });
         select.querySelector('option[value="-1"]')?.remove();
         select.add(new Option(scanLabel(piece),'-1'),1);select.value='-1';
        }
        f.oninput();
       }});
      }
      if(d.layout!==undefined)return $('rrBoard'+i).querySelector('[data-edit-board]').click();
     if(d.pickTroop!==undefined)return openTroops(-1,null,{...view.draft,commit:team=>{f.elements.namedItem('troop'+i).value=team.troop||0;f.oninput();return true}});
      if(d.bonus)return showBonuses(-1,d.bonus,view.draft);
      if(d.reportPoints){
       const id=+d.reportPoints,j=order[view.draft.team.members.indexOf(id)],k=`u${i}${j}`;
       const star=f.elements.namedItem(k+'stars');
       return openTraining(byHero.get(id),b,{...view.draft,commit:team=>{
        const build=team.config.training[id];
        overrides[k+'tier']=build.tier;
        build.points.forEach((n,index)=>overrides[k+'pt'+index]=n);
        star.options.length=1;
        for(let n=0;n<=build.tier+1;n++)star.add(new Option(n+' 星',String(n)));
        star.value=String(build.stars===0&&v[k+'stars']===-1?-1:build.stars);
        f.oninput();
       }});
      }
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
  const library=new Map(),ui=window.reportDeckUI;
  function loadLibrary(){
   if(!window.temporarySquads?.list)return;
   return window.temporarySquads.list().then(rows=>{
    if(current!==r||$('rrSim')!==f)return;
    library.clear();
    for(const row of rows)library.set('temp:'+row.name,row);
    for(const source of sources)source.options();
   }).catch(err=>{if(current===r)$('rrSaved').textContent=err.message});
  }
  const sources=wings.map((key,i)=>{
   const box=$('rrSide'+i),picker=box.querySelector('[data-rr-source]');
   const update=box.querySelector('[data-rr-update]'),status=box.querySelector('[data-rr-status]');
   let selected='',original=null,before=null;
   function restoreHP(){
    activeSides[i].heroes.forEach((h,j)=>{
     const value=hp[hpSlot(i,selected,h)];
     if(validHP(value))overrides[`u${i}${j}hp`]=value;
    });
   }
   restoreHP();
   picker.value='';update.hidden=true;
   picker.oninput=e=>e.stopPropagation();
   function activate(next,side,row,parsed=false){
     const snapshot=next?ui.snapshot(side):null;
     box.querySelector('.rrSideFields').innerHTML=sideFields(side,i,{});
     f.elements.namedItem('morale'+i).value=side.morale??100;
     for(const k of Object.keys(overrides))if(k.startsWith('u'+i))delete overrides[k];
     activeSides[i]=side;selected=next;original=row;before=snapshot;
     picker.value=next;
     if(parsed)r.inferred={...r.inferred,[key]:side};else restoreHP();
     editors[i]=researchEditor(side.research||{},i,{});
     layouts[i]=layoutPicker(f,{...side,research:editors[i].research},i,{});
     update.hidden=!next;update.textContent=row?'更新临时队伍':'保存到我的配队';
     status.textContent=next&&!row?'个人科技与建筑由全部配队共享。':'';
     f.oninput();
   }
   picker.onchange=()=>{
    const next=picker.value;if(next===selected)return;
    const invalid=box.querySelector('[data-rr-hp]:invalid');
    if(invalid?.reportValidity){picker.value=selected;invalid.reportValidity();return}
    try{
     const row=library.get(next);
     if(next.startsWith('temp:')&&!row)throw Error('临时队伍已变更，请重新打开战报。');
     activate(next,!next?r.inferred[key]:row?ui.temporaryReportLineup(row):ui.personalReportLineup(+next),row);
    }catch(err){picker.value=selected;status.textContent=err.message}
   };
   const reparse=box.querySelector('[data-rr-reparse]');
   reparse.onclick=async()=>{
    if(reparse.disabled||update.disabled)return;
    const label=i?'防守方':'进攻方',start=revision;
    reparse.disabled=picker.disabled=update.disabled=true;
    reparse.textContent='解析中…';status.textContent=`正在重新解析${label}的存档文字与战果面板…`;
    try{
     const {lineup,parsed}=await api('reparseSide',{id:r.id,side:key});
     if(current!==r||$('rrSim')!==f||root.hidden)return;
     if(start!==revision)throw Error('处理中配置已更改，已保留调整，请重试。');
     if(!parsed)throw Error('请重启点将台服务并刷新页面。');
     const heroes=lineup.heroes;
     if(!heroes.length||heroes.length>3||heroes.some(h=>!heroesByName.has(h.name)||h.level!==heroes[0].level||!validHP(h.troops)))throw Error('武将、等级或兵力不完整，请核对详情首图。');
     ui.snapshot({...lineup,heroes:heroes.map(h=>({...h,id:heroesByName.get(h.name).id}))});
     const apply=prepareParsed(r,parsed);
     const changed=JSON.stringify(lineup)!==JSON.stringify(r.inferred[key]);
     const result=`${label}反推配置${changed?'有变动':'未变'} · ${heroes.length} 人（${names(heroes)}）· 开场兵力 ${num(heroes.reduce((n,h)=>n+h.troops,0))}`;
     const summary=heroes.map(h=>`${h.name} ${h.level}级 · ${h.troops}兵\n${h.points?pointSummary(h):'面板信息不足，加点待核对'}`).join('\n\n');
     if(!confirm(`${result}\n${summary}\n\n切回采集反推阵容，恢复该方采集兵力并放弃该方未保存的调整？另一方和已保存的队伍不受影响。`)){
      status.textContent='已取消，保留原配置。';return;
     }
     const proof=`<summary>采集反推依据 · ${lineup.facts?.length||0} 条</summary>${evidence(lineup)}`;
     activate('',lineup,null,true);
     apply();
     box.querySelector('[data-rr-evidence]').innerHTML=proof;
     const assigned=heroes.filter(h=>h.points).length,approx=heroes.filter(h=>h.pointsSource==='approx').length;
     status.textContent=`${result} · 已填入 ${assigned}/${heroes.length} 人加点${approx?`，其中 ${approx} 人为近似加点，待校验`:''}`;
     for(const h of heroes)delete hp[hpSlot(i,'',h)];
     try{localStorage.setItem(hpKeyFor(r),JSON.stringify(hp))}catch{status.textContent+='。本机兵力缓存未能清除。'}
    }catch(err){
     const reason=err.message.includes('不支持的战报操作')?'当前点将台服务版本过旧，请重启点将台服务并刷新页面。':err.message;
     status.textContent=`${label}重新解析失败。${reason}`;
    }
    finally{reparse.textContent='重新解析';reparse.disabled=picker.disabled=update.disabled=false}
   };
   update.onclick=async()=>{
    if(!selected||update.disabled)return;
    const label=original?'临时队伍「'+original.name+'」':`我的第 ${Number(selected)+1} 队`;
    try{
     const after=ui.snapshot(readSide(fields(),key,i));
     if(!confirm(`永久更新${label}？${original?'':'修改科技与建筑会影响其他个人配队。'}本场兵力只在本机缓存。`))return;
     picker.disabled=update.disabled=true;status.textContent='正在保存…';
     if(original){
      original=await window.temporarySquads.updateReport(original,after);
      library.set(selected,original);
     }else await ui.savePersonal(+selected,before,after);
     before=after;status.textContent=`已更新${label}`;
    }catch(err){status.textContent=err.message}
    finally{picker.disabled=update.disabled=false}
   };
   return {id:()=>selected,options(){
    const group=box.querySelector('[data-rr-library]');
    group.replaceChildren(...Array.from(library,([id,row])=>new Option(row.name,id)));
    picker.value=selected;
   }};
  });
  loadLibrary();refreshDecks();
  const seedField=f.elements.namedItem('seed'),lock=f.elements.namedItem('seedLocked');
  function cacheHP(field,value){
   if(current!==r||!validHP(value))return;
   const i=+field[1],h=activeSides[i].heroes[+field[2]];
   if(!h)return;
   hp[hpSlot(i,sources[i].id(),h)]=value;
   try{
    localStorage.setItem(hpKeyFor(r),JSON.stringify(hp));
    $('rrDraftStatus').textContent='开场兵力已缓存';
   }catch{$('rrDraftStatus').textContent='兵力缓存失败，请检查浏览器存储空间和权限。'}
  }
  $('rrResetDraft').onclick=handle(()=>{
   if(!confirm('清除本场战报所有队伍的兵力缓存，恢复各自的开场兵力？'))return;
   localStorage.setItem(hpKeyFor(r),'{}');localStorage.removeItem(draftKey(r));
   hp={};
   for(const k of Object.keys(overrides))if(k.endsWith('hp'))delete overrides[k];
   f.oninput();$('rrDraftStatus').textContent='已清除本场兵力缓存';
  });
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
     <label>单场复盘 <select aria-label="选择批量演练场次"><option value="">选择场次查看采集差异</option>${result.rows.map((row,i)=>`<option value="${row.seed}">第 ${i+1} 场 · ${verdict[row.outcome]||'平局'} · 种子 ${row.seed}</option>`).join('')}</select></label>`;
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
  function compare(openComparison=false){
   clearTimeout(timeout);if(current!==r||root.hidden)return;
   clearBatch();
   if(!f.checkValidity()){$('rrCompared').textContent='请检查标出的数值范围。';return}
   try{
    const {lineups,seed,rules}=snapshot();
    const result=window.simulateRealReport(lineups,seed,rules,r.stats||[]);
    lastSeed=seed;seedField.value=seed;
    renderCompare(r,result,seed,openComparison);
   }catch(err){$('rrCompared').textContent=err.message}
  }
  f.onsubmit=e=>{e.preventDefault();compare(true);$('rrCompared').scrollIntoView({block:'start'})};
  f.oninput=e=>{
   revision++;clearBatch();
   const hpKey=e?.target.dataset.rrHp;
   if(hpKey){
    // Rebuilding the card on every keystroke would remove the focused input.
    overrides[hpKey]=e.target.valueAsNumber;cacheHP(hpKey,overrides[hpKey]);
    updateTotal(e.target.closest('.rrDeck'));
   }else if(!e||e.target.closest('.rrSet')||e.target.name==='mine')refreshDecks();
   clearTimeout(timeout);$('rrStored').textContent='';$('rrSaved').textContent='';
   if($('rrLive').checked)timeout=setTimeout(compare,200);else $('rrCompared').textContent='参数已变化，请重新对比。';
  };
  f.onclick=e=>{const b=e.target.closest('[data-proof]');if(!b)return;
   $('rrText').value=$('rrRound').value=$('rrKind').value='';lines();
   const index=Number(b.dataset.proof)-1;
   const l=$('rrLog').querySelector(`[data-line="${actualFlow[index]?.mergedInto??index}"]`);
   l?.click();l?.scrollIntoView({block:'center'});
  };
  $('rrDefault').onclick=()=>{for(const d of window.realRuleDefs)f.elements.namedItem(d.key).value=d.value;$('rrStored').textContent='已恢复默认值。';compare()};
  const readRules=()=>{const applied=window.getRealRules();for(const d of window.realRuleDefs)f.elements.namedItem(d.key).value=applied[d.key]??d.value;compare()};
  $('rrReadRules').onclick=()=>{readRules();$('rrApplied').textContent='已读取常规演练参数。'};
  $('rrApplyRules').onclick=handle(()=>{
   if(!f.reportValidity())return;
   const v=fields();window.applyRealRules(Object.fromEntries(window.realRuleDefs.map(d=>[d.key,v[d.key]])));
   $('rrApplied').textContent='已应用。下次常规演练使用这组参数。';compare();
  });
  $('rrClearRules').onclick=handle(()=>{window.applyRealRules({});readRules();$('rrApplied').textContent='已还原本机常规演练和当前表单的默认参数。'});
  for(const button of f.querySelectorAll('[data-rr-temp]'))button.onclick=async()=>{
   const i=+button.dataset.rrTemp,out=$('rrSaved');button.disabled=true;
   try{
    const row=window.reportDeckUI.snapshot(readSide(fields(),wings[i],i));
    row.name=`采集 · ${i?'防守':'进攻'} · ${row.enemy.members.filter(Boolean).map(id=>byHero.get(id).name).join('、')}`;
    const [name]=await window.temporarySquads.add([row]);await loadLibrary();out.textContent=`已存入临时配队库「${name}」`;notice(out.textContent);
   }catch(err){out.textContent=err.message;notice(err.message,true)}finally{button.disabled=false}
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
 function bindReviewHistory(r,id){
  const list=$('rrUsage'),panel=$('rrHistory'),close=$('rrHistoryClose'),content=$('rrHistoryContent');
  let selected=null,selectedId=null,version=0,removing=false;
  close.onclick=()=>{
   version++;panel.hidden=true;content.replaceChildren();
   selected?.removeAttribute('aria-current');selected?.querySelector('button').focus();selected=null;selectedId=null;
  };
  list.onclick=async e=>{
   const row=e.target.closest('[data-review-index]');if(!row)return;
   const call=r.tokens.calls[Number(row.dataset.reviewIndex)];if(!call)return;
   if(e.target.hasAttribute?.('data-remove-review')){
    if(removing||!call.callId||current!==r)return;
    const status=$('rrHistoryStatus'),send=$('rrAI');
    if(send.disabled&&r.count){status.textContent='请等本次复盘结束后再删除。';return}
    if(!confirm(`确定删除 ${time(call.at)}（${call.model||'未知模型'}）的复盘记录？\n本条用量明细及已保存的正文和摘要将永久删除。原战报和其他复盘会保留，已产生的费用不变。`))return;
    const disabled=send.disabled;removing=true;send.disabled=true;e.target.disabled=true;status.textContent='正在删除…';
    try{
     const usage=await api('removeReview',{id,callId:call.callId,confirm:true});
     if(current!==r)return;
     if(selectedId===call.callId)close.onclick();
     updateUsage(r,id,usage);
     if(selectedId){
      const index=usage.calls.findIndex(c=>c.callId===selectedId);
      selected=list.querySelector(`[data-review-index="${index}"]`);
      selected?.setAttribute('aria-current','true');
     }
     status.textContent='已删除该条复盘记录。';
    }catch(err){status.textContent='删除失败。'+err.message}
    finally{removing=false;send.disabled=disabled;e.target.disabled=false}
    return;
   }
   const seq=++version,active=()=>seq===version&&current===r;
   selected?.removeAttribute('aria-current');selected=row;selectedId=call.callId;row.setAttribute('aria-current','true');
   $('rrHistoryStatus').textContent='';
   $('rrHistoryMeta').textContent=`${time(call.at)} · ${call.model||'未知模型'} · ${call.ok?'完成':'失败'} · 输入 ${num(call.input)} · 输出 ${num(call.output)} · 合计 ${num(call.total)} Token`;
   panel.hidden=false;content.scrollTop=0;close.focus({preventScroll:true});panel.scrollIntoView({block:'nearest'});
   if(!call.reviewId){
    content.textContent=call.archiveFailed?'本次复盘保存失败，仅保留用量记录。':call.ok?'这条旧记录只保存了用量，无法查看当时的复盘正文。':'这次请求失败，旧记录未保存失败原因或正文。';
    return;
   }
   content.textContent='正在读取历史复盘…';
   try{
    const saved=await api('review',{id,reviewId:call.reviewId});if(!active())return;
    content.replaceChildren();
    if(!call.ok){
     const error=document.createElement('p');error.className='rrWarning';
     error.textContent=(saved.error||'本次复盘未完成。')+(saved.answer?' 以下为中断前收到的部分内容。':'');content.append(error);
    }
    if(saved.summary){
     const details=document.createElement('details'),title=document.createElement('summary'),summary=document.createElement('div');
     title.textContent='思考摘要';summary.className='rrPlain';summary.textContent=saved.summary;
     details.append(title,summary);content.append(details);
    }
    if(saved.answer){
     const answer=document.createElement('div');answer.className='drillAIAnswer';content.append(answer);
     const text=call.ok?supplementMatchups(saved.answer,r):saved.answer;
     const formatted=await window.reportDeckUI.renderAnalysis(answer,text);if(!active())return;
     answer.classList.toggle('rrPlain',!formatted);linkReviewSkills(answer,r);
    }else if(call.ok)content.append('本次记录没有保存复盘正文。');
   }catch(err){if(active())content.textContent='读取历史复盘失败。'+err.message}
  };
  window.reportDeckUI.bindReport(content);
 }
 function updateUsage(r,id,usage){
  r.tokens=usage;
  const item=items.find(v=>v.id===id);if(item)item.tokens=usage;
  if(current!==r)return;
  $('rrUsage').innerHTML=usageTable(r);detail.querySelector('.rrTokens').textContent=tokens(r);
 }
 let request=0;
 window.addEventListener('reportconsulted',async({detail:id})=>{
  const report=current?.id===id?current:items.find(item=>item.id===id);
  if(!report)return;
  try{updateUsage(report,id,await api('usage',{id}))}
  catch{if(current===report)$('rrHistoryStatus').textContent='用量更新失败，请刷新战报。'}
 });
 function bindRemove(r,id){
  $('rrRemove').onclick=handle(async()=>{if(!confirm('确定移除这场战报及其存档截图、历史复盘和用量明细？原始导入文件不受影响。'))return;await api('remove',{id,confirm:true});try{localStorage.removeItem(draftKey(r));localStorage.removeItem(hpKeyFor(r))}catch{}showList();await refresh()});
 }
 async function open(id){
  const token=++request,seq=epoch,r=await api('detail',{id});if(token!==request||seq!==epoch||root.hidden)return;
  current=r;sessionStorage.setItem(key,id);$('rrList').hidden=true;detail.hidden=false;
  if(r.overview){
   actualFlow=[];
   detail.innerHTML=`<div class="rrCard"><div class="rrActions"><button id="rrBack">← 历史战报</button>${title(r)}<button id="rrRemove">移除</button></div>
    <div class="rrMatch">${overviewTeams(r.overview)}</div>
    <p>仅采集了战果。左右按截图排列，攻守未判定。如需流水和装备，请在游戏打开「战报 → 详情」，选择 WeGame 重新采集。</p>
    <a href="/api/real-reports/${id}/panel-result.webp" target="_blank" rel="noopener"><img class="rrOverview" src="/api/real-reports/${id}/panel-result.webp" alt="查看战果大图"></a></div>`;
   $('rrBack').onclick=showList;bindRemove(r,id);return;
  }
  const rounds=[...new Set(r.lines.map(l=>l.round))],cache=loadHP(r),shots=panelShots(r);
  const retry=local&&r.pages>0?'<button id="rrRetry" title="用已保存的截图重新识别正文，另存为新战报">重新识别</button>':'';
  detail.innerHTML=`<div class="rrCard"><div class="rrActions"><button id="rrBack">← 历史战报</button>${title(r)}${retry}<button id="rrExport" ${r.count?'':'disabled'}>导出文字 JSON</button><button id="rrRemove">移除</button></div>
   <div class="rrMatch" id="rrCaptured" ${r.inferred?'hidden':''}>${team(r.attack,'attack')}${team(r.defense,'defense')}</div>
   <p class="rrWarning" id="rrWarnings">${esc((r.warnings||[]).join(' '))}</p>
   <details open class="rrLab"><summary>双方配置反推与演练校验</summary>${compareForm(r,cache)}</details>
    ${r.panels?.result?`<h3>战果 · ${esc(r.panels.result.outcome)}</h3><div class="rrMatch">${overviewTeams(r.panels.result)}</div>`:''}
    ${captureGallery(r)}
    ${resultPanels(r)}
   <details><summary>武将统计</summary><div id="rrStats">${stats(r)}</div></details>
   <details><summary>AI 复盘与 Token 明细</summary><div class="rrActions"><button id="rrAI" class="primary" ${r.count?'':'disabled'}>在 AI 咨询中新建复盘会话</button><span id="rrAIStatus" role="status"></span></div>
    <p>每次打开都会新建会话，发送时附上本场采集流水、阵容、统计和图鉴资料。可在咨询历史中继续追问。发送可能产生模型费用。</p><div id="rrUsage">${usageTable(r)}</div>
    <div id="rrHistoryStatus" role="status"></div>
    <section id="rrHistory" hidden aria-label="历史复盘"><div class="rrActions"><strong>历史复盘</strong><button type="button" id="rrHistoryClose">收起</button></div><p id="rrHistoryMeta"></p><div id="rrHistoryContent" aria-live="polite"></div></section>
    <p>移除战报会删除此处的复盘存档和用量明细。浏览器中的咨询历史可单独管理。</p>
   </details></div>
   <div class="rrCard"><h3>采集 · 战斗流水</h3><small>左侧进攻方，右侧防守方。悬停查看识别原文，点击行号定位截图。识别文字可能有误。</small>
   <div class="rrActions"><input id="rrText" type="search" aria-label="检索战斗流水" placeholder="搜索武将、状态或战法"><select id="rrRound" aria-label="回合"><option value="">全部回合</option>${rounds.map(n=>`<option value="${n}">${n?'第 '+n+' 回合':'战前'}</option>`).join('')}</select><select id="rrKind" aria-label="行动类型"><option value="">全部记录</option><option value="attack">攻击</option><option value="loss">兵损</option><option value="heal">恢复</option><option value="control">控制</option></select><small id="rrMatched"></small></div>
   <div class="rrBody ${r.pages||shots.length?'':'rrTextOnly'}"><div id="rrLog"></div>
    <section id="rrShots" aria-label="战报与战果截图">${shotControls(r,shots)}
    <div id="rrBodyShots" ${r.pages?'':'hidden'}><div class="rrActions"><button id="rrPrev">上一张</button><select aria-label="选择截图" id="rrPage">${Array.from({length:r.pages},(_,i)=>`<option value="${i}">${i+1} / ${r.pages}</option>`).join('')}</select><button id="rrNext">下一张</button><a id="rrFull" target="_blank" rel="noopener">查看大图</a><button id="rrLong">连续长图</button></div>
     <div id="rrPicture"><img id="rrImage" alt="战报正文"><div id="rrMark" hidden></div></div></div></section></div></div>
     <dialog id="rrStrip"><div class="top"><h3>连续长图</h3><button id="rrEnd">关闭</button></div><div id="rrSlices"></div></dialog>`;
  $('rrBack').onclick=showList;$('rrExport').onclick=()=>download(r);
  if(retry){
   $('rrRetry').disabled=$('rrStart').disabled;
   $('rrRetry').onclick=handle(()=>{
    if(confirm(`用已保存的 ${r.pages} 张截图重新识别正文并另存为新战报？副本沿用战果面板，原战报、校准和复盘记录保持不变。`))return begin('retry',{id});
   });
  }
  bindRemove(r,id);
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
  bindLab(r,cache);
  bindReviewHistory(r,id);
  $('rrAI').onclick=async()=>{
   try{
    await teamsReady;
    if(current!==r)return;
    if(!window.openReportConsult)throw Error('AI 咨询未加载，请刷新页面重试。');
    $('rrAIStatus').textContent='';
    window.openReportConsult({id,title:`${names(r.attack)} 对 ${names(r.defense)} · ${winner[r.winner]} · ${r.rounds||'—'} 回合 · ${time(r.created)}`});
   }catch(err){if(current===r)$('rrAIStatus').textContent=err.message}
  };
  bindShots(r,shots);showPage(0);lines();window.scrollTo(0,0);
 }
})();
