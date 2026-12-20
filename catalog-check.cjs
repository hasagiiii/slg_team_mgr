const vm=require('node:vm'),assert=require('node:assert/strict');
module.exports=(html,heroes,tactics)=>{
 const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const elements=new Map(),saved=new Map([['dianjiang.owned.v1','["马云禄","孙权"]']]);
 function el(id){if(!elements.has(id))elements.set(id,{id,value:'',focus(){},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)}
 const ctx={document:{getElementById:el},localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}};
 vm.runInNewContext(js,ctx);
 const count=()=> (el('grid').innerHTML.match(/data-id=/g)||[]).length;
 const choose=(key,value)=>{el(key).value=value;el(key).onchange()};
 const click=id=>el('grid').onclick({target:{closest:()=>({dataset:{id}})}});
 assert.equal(count(),91);choose('ownership','owned');assert.equal(count(),2);assert.match(el('grid').innerHTML,/马云騄/);
 el('editOwned').onclick();click(10001);el('editOwned').onclick();assert(JSON.parse(saved.get('dianjiang.owned.v1')).includes('曹操'));
 choose('camp','汉');assert.equal(count(),8);el('reset').onclick();choose('missing','itemEffect');assert.equal(count(),12);el('reset').onclick();
 for(const h of heroes){
  click(h.id);assert.equal(el('who').textContent,h.name);
  for(const [i,q] of h.byQuality.entries()){
   if(i)el('detail').onchange({target:{id:'quality',value:i}});
   const text=el('detail').innerHTML.replace(/<[^>]+>/g,'');
   assert(!text.includes('undefined')&&!text.includes('null'),h.name);
   for(const [key,n,g] of q.stats)assert(text.includes(key+n+'+'+g.toFixed(2)),h.name+key);
   assert(text.includes(h.mainSkill.name));
   if(h.id===10202){assert(text.includes('投鞭断流')&&text.includes('孙刘之好')&&text.includes('85%'));const box={};el('detail').onchange({target:{id:'skillLevel',value:'1',closest:()=>box}});assert.match(box.outerHTML,/42.5%/)}
  }
  el('close').onclick();
 }
 el('tacticTab').onclick();choose('tacticType','shared');assert.match(el('tacticGrid').innerHTML,/动如雷震/);assert.doesNotMatch(el('tacticGrid').innerHTML,/投鞭断流/);
 el('clearTactics').onclick();el('tacticName').value='孙权';el('tacticName').oninput();assert.match(el('tacticGrid').innerHTML,/投鞭断流/);
 el('itemTab').onclick();assert.match(el('tacticCount').textContent,/113 \/ 113/);el('heroTab').onclick();assert.equal(count(),91);
 console.log('OK: 91 profiles, grades, level changes, inventory migration, libraries and filters');
};
