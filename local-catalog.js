'use strict';
async function loadCatalog(){
 const message=document.getElementById('storageHint');
 const url='/api/roster';
 async function store(names,merge=false){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({names,merge,account:data.playerName})});
  if(!res.ok)throw Error('名单保存失败');
  return res.json();
 }
 const response=await fetch('/api/catalog');
 if(!response.ok)throw Error('资料加载失败');
 const data=await response.json();
 // Support older local servers until their next restart.
 data.defaultAvatarFace??=data.heroes.find(h=>h.id===data.defaultAvatar)?.face;
 data.heroes=data.heroes.filter(h=>h.isUnlock);
 const visibleIds=new Set(data.heroes.map(h=>h.id));
 data.avatarOptions=data.avatarOptions.filter(id=>visibleIds.has(id));
 const visibleNames=new Set(data.heroes.map(h=>h.name));
 data.savedRoster=data.savedRoster.filter(name=>visibleNames.has(name));
 for(const id of Object.keys(data.personalPool.heroes))if(!visibleIds.has(+id))delete data.personalPool.heroes[id];
 if(data.playerName&&location.hash.startsWith('#import=')){
  const previous=JSON.parse(decodeURIComponent(location.hash.slice(8)));
  if(Array.isArray(previous)&&previous.length)data.savedRoster=(await store(previous.map(s=>s==='马云禄'?'马云騄':s).filter(s=>visibleNames.has(s)),true)).filter(s=>visibleNames.has(s));
  history.replaceState(null,'',location.pathname);
 }
 let queue=Promise.resolve();
 window.saveRoster=names=>{
  queue=queue.then(()=>store(names)).then(()=>{message.hidden=true}).catch(()=>{
   message.hidden=false;message.textContent='名单未能保存到本机数据库。请确认服务已启动，再重新选择。';
  });
 };
 Object.assign(window,data);
 const script=document.createElement('script');script.src='/catalog.js';
 script.onload=()=>{
  const pool=document.createElement('script');pool.src='/pool.js';document.body.append(pool);
 };
 document.body.append(script);
}
loadCatalog().catch(()=>{document.getElementById('found').textContent='读取点将台数据失败，请检查本地服务后刷新。'});
