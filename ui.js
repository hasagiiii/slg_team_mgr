const $=id=>document.getElementById(id);
const key='dianjiang.v1';
let teams=[],locks=[],excluded=[],saved=[],limit=18,settings={count:5,mode:'balanced',cap:18};
let timer;
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,2600)}
const opt=(value,label,selected=false)=>`<option value="${value}" ${selected?'selected':''}>${label}</option>`;
$('count').innerHTML=Array.from({length:Math.floor(heroes.length/3)},(_,i)=>opt(i+1,`${i+1} 队`,i===4)).join('');
function picture(id){return `data:image/jpeg;base64,${images[id].face}`}
function card(id,action,flag='',off=false,disabled=false){
 const h=get(id),icons=h.arms.map((a,i)=>`<img alt="${types[a]}兵" src="data:image/png;base64,${images[id][i?'second':'first']}">`).join('');
 return `<button class="card ${off?'off':''}" ${action} ${disabled?'disabled':''} title="${h.name} · ${h.arms.map(a=>types[a]+'兵').join(' / ')} · ${h.cost} 御"><img class="portrait" src="${picture(id)}" alt=""><span class="camp ${h.camp}">${h.camp}</span>${flag?`<span class="flag">${flag}</span>`:''}<span class="icons">${icons}</span><span class="meta"><strong>${h.name}</strong><small>${h.cost}御</small></span></button>`;
}
const isLocked=id=>locks.some(i=>teams[i].includes(id));
function board(){
 $('summary').textContent=`${heroes.length-excluded.length} 名可选 · 已编入 ${teams.flat().length} 人 · 锁定 ${locks.length} 队`;
 $('teams').innerHTML=teams.map((t,i)=>{
  const {same,arms}=traits(t),fixed=locks.includes(i);
  return `<article class="panel team ${fixed?'fixed':''}"><div class="line"><h3>第 ${i+1} 队</h3><span class="cost">${sum(t)} / ${limit} 御</span><button data-lock="${i}">${fixed?'已锁定 · 解锁':'锁定'}</button></div><div class="trio">${t.map((id,j)=>card(id,`data-row="${i}" data-col="${j}"`,excluded.includes(id)?'已排除':'')).join('')}</div><div class="tags"><span class="${same?'':'neutral'}">${same?get(t[0]).camp+' · 同阵营':'混合阵营'}</span><span class="${arms.length?'':'neutral'}">${arms.length?'共同兵种 · '+arms.map(a=>types[a]).join(' / '):'兵种混搭'}</span></div></article>`;
 }).join('');
 $('saved').innerHTML=saved.length?'<h3>已存方案</h3>'+saved.map((s,i)=>`<div class="saveRow"><span>方案 ${saved.length-i}　${s.teams.length} 队 · ${s.settings.cap} 御　${s.teams[0].map(id=>get(id).name).join(' / ')} 等</span><button data-load="${i}">载入</button><button data-remove="${i}">删除</button></div>`).join(''):'';
}
function generate(){
 const next={count:+$('count').value,cap:+$('cap').value,mode:$('mode').value};
 try{
  const fixed=locks.map(i=>teams[i]);
  const result=plan({...next,excluded,locked:fixed});
  const fresh=result.slice(fixed.length),ordered=Array(next.count).fill(null);
  const newLocks=[];
  for(const i of locks.filter(i=>i<next.count)){ordered[i]=teams[i];newLocks.push(i)}
  for(const i of locks.filter(i=>i>=next.count)){const j=ordered.indexOf(null);ordered[j]=teams[i];newLocks.push(j)}
  teams=ordered.map(t=>t||fresh.shift());locks=newLocks;settings=next;limit=next.cap;
  $('notice').textContent='';board();
 }catch(e){$('notice').textContent=e.message+' 当前方案已保留。'}
}
$('generate').onclick=generate;
function book(){
 const found=heroes.filter(h=>h.name.includes($('search').value.trim())&&(!$('camp').value||$('camp').value===h.camp)&&(!$('arm').value||h.arms.includes($('arm').value)));
 $('found').textContent=`${found.length} / ${heroes.length} 人 · 已排除 ${excluded.length} 人`;
 $('cards').innerHTML=found.map(({id})=>card(id,`data-toggle="${id}"`,excluded.includes(id)?'已排除':isLocked(id)?'已锁定':'',excluded.includes(id))).join('')||'<p>没有匹配的武将</p>';
}
for(const id of ['camp','arm','search'])$(id).oninput=book;
$('all').onclick=()=>{excluded=[];book();board()};
$('cards').onclick=e=>{
 const b=e.target.closest('[data-toggle]');if(!b)return;
 const id=+b.dataset.toggle;if(isLocked(id))return toast('请先解锁所在队伍');
 excluded=excluded.includes(id)?excluded.filter(i=>i!==id):[...excluded,id];book();board();
};
$('close').onclick=()=>$('picker').close();
$('teams').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if('lock' in b.dataset){
  const i=+b.dataset.lock;
  if(teams[i].some(id=>excluded.includes(id)))return toast('请先替换已排除的武将');
  locks=locks.includes(i)?locks.filter(x=>x!==i):[...locks,i];board();return;
 }
 const row=+b.dataset.row,col=+b.dataset.col;
 if(locks.includes(row))return toast('请先解锁本队');
 $('pickTitle').textContent='替换 · '+get(teams[row][col]).name;
 const swaps=new Map();
 $('choices').innerHTML=heroes.filter(h=>!teams[row].includes(h.id)).map(({id})=>{
  const from=teams.findIndex(t=>t.includes(id));
  let status=from<0?'候选':`互换 · ${from+1}`;
  if(excluded.includes(id))status='已排除';else if(isLocked(id))status='已锁定';
  else try{swaps.set(id,replaceMember(teams,row,col,id,locks,limit))}catch{status='超御'}
  return card(id,`data-swap="${id}"`,status,false,!swaps.has(id));
 }).join('');
 $('choices').onclick=ev=>{const target=ev.target.closest('[data-swap]');if(!target||target.disabled)return;teams=swaps.get(+target.dataset.swap);$('picker').close();board()};
 $('picker').showModal();
};
function store(next){
 try{localStorage.setItem(key,JSON.stringify(next));saved=next;board();return true}
 catch{toast('浏览器未能保存，请检查本地存储权限。');return false}
}
$('save').onclick=()=>{
 if(teams.flat().some(id=>excluded.includes(id)))return toast('方案含已排除的武将，请先重新配将');
 const copy=JSON.parse(JSON.stringify({teams,locks,settings,excluded}));
 if(store([copy,...saved]))toast('已保存，可在页面下方载入');
};
$('saved').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if('remove' in b.dataset){store(saved.filter((_,i)=>i!==+b.dataset.remove));return}
 const snapshot=JSON.parse(JSON.stringify(saved[+b.dataset.load]));
 ({teams,locks,settings,excluded}=snapshot);limit=settings.cap;
 for(const id of ['count','cap','mode'])$(id).value=settings[id];
 $('notice').textContent='';board();window.scrollTo(0,0);toast('已载入方案');
};
function battle(){
 if(teams.length<2){$('versus').textContent='请先在「多队配将」生成至少两队。';return}
 const active=[0,1],picks=[[],[]];
 function side(i){
  const team=teams[active[i]],shared=traits(team).arms[0];
  picks[i]=team.map(id=>shared||get(id).arms[0]);
  $('side'+i).innerHTML=`<select aria-label="${i?'对方':'我方'}阵容" data-side="${i}">${teams.map((_,j)=>opt(j,`${i?'对方':'我方'} · 第 ${j+1} 队`,active[i]===j)).join('')}</select>`+team.map((id,j)=>`<div class="unit"><img src="${picture(id)}" alt="">${get(id).name}<select aria-label="${get(id).name}兵种" data-i="${i}" data-j="${j}">${get(id).arms.map(a=>opt(a,types[a]+'兵',picks[i][j]===a)).join('')}</select></div>`).join('');
 }
 function matrix(){
  const label=(i,j)=>get(teams[active[i]][j]).name+'·'+types[picks[i][j]];
  $('matrix').innerHTML='<thead><tr><th>我方 / 对方</th>'+picks[1].map((_,j)=>`<th>${label(1,j)}</th>`).join('')+'</tr></thead><tbody>'+picks[0].map((a,i)=>`<tr><th>${label(0,i)}</th>${picks[1].map(b=>{const v=clash(a,b);return v>0?'<td class="win">克制</td>':v<0?'<td class="loss">被克</td>':'<td>—</td>'}).join('')}</tr>`).join('')+'</tbody>';
 }
 $('versus').innerHTML='<div class="fighters"><div class="side" id="side0"></div><div class="side" id="side1"></div></div><table id="matrix"></table>';
 side(0);side(1);matrix();
 $('versus').onchange=e=>{const {side:s,i,j}=e.target.dataset;
  if(s!==undefined){const other=1-s;if(active[other]===+e.target.value){active[other]=active[s];side(other)}active[s]=+e.target.value;side(+s)}
  else picks[i][j]=e.target.value;matrix();
 };
}
for(const tab of document.querySelectorAll('[data-tab]'))tab.onclick=()=>{
 for(const b of document.querySelectorAll('[data-tab]')){b.classList.toggle('active',b===tab);$(b.dataset.tab).hidden=b!==tab}
 if(tab.dataset.tab==='book')book();else if(tab.dataset.tab==='battle')battle();else if(teams.flat().some(id=>excluded.includes(id)))$('notice').textContent='名单已变更，请点击自动配将以替换已排除的武将。';else $('notice').textContent='';
};
try{const data=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(data))saved=data.filter(s=>s?.teams?.length&&s.teams.flat().every(id=>Number.isInteger(id)&&get(id)))}catch{}
generate();
