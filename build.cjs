const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'apk-1.0.7.0');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const data=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
const source=data('heroes.json');
const pictures=data('illustrations/backgrounds.json');
const preview=process.argv.includes('--check-data');
const files=preview?{heroes:{},tactics:{},treasures:{}}:data('images/index.json');
// Share one copy of every image even when multiple records use the same texture.
const media={}, byFile=new Map();
function embed(file,folder='images'){
 if(!file)return null;
 const ref=folder+'/'+file;
 if(byFile.has(ref))return byFile.get(ref);
 const type={'.webp':'webp','.png':'png','.jpg':'jpeg','.jpeg':'jpeg'}[path.extname(file).toLowerCase()];
 assert(type&& !path.isAbsolute(file)&&!file.includes('..'),file);
 assert(fs.statSync(path.join(root,ref)).size>30,file);
 const key='i'+byFile.size;byFile.set(ref,key);media[key]='/media/'+ref;return key;
}
const heroes=source.heroes.map(({id,name,camp,sex,grade,tags,cost,isUnlock,byQuality,biography,recruitLine,mainSkill,rawCard,treasures,exclusiveTactics,commonTactics})=>{
 const f=files.heroes[id]||{};
 const face=embed(f.avatar||f.card||f.art),card=embed(f.card||f.art||f.avatar),skill=embed(f.skill);
 // The 10408 texture is an empty room. Other shared backgrounds aren't portraits either.
 const key=`${id}_bj`,picture=pictures[key];
 const illustration=!preview&&id!==10408&&picture&&path.basename(rawCard.role_bg).toLowerCase()===key?embed(picture[0],'illustrations'):null;
 const art=illustration||embed(f.art)||card;
 const artLabel=illustration?'立绘':f.art?'分享图':'卡面';
 return {id,name,camp,sex,grade,tags,cost,isUnlock,byQuality,biography,recruitLine,mainSkill,face,card,art,artLabel,skill,arms:Object.values(rawCard.soldiers_type),treasures:treasures.map(t=>t.id),exclusive:exclusiveTactics.map(t=>t.id),common:commonTactics.map(t=>t.id)};
});
console.log('大图',heroes.reduce((a,h)=>{a[h.artLabel]=(a[h.artLabel]||0)+1;return a},{}));
const tactics=data('tactics.json').filter(t=>t.name).map(t=>({...t,icon:embed(files.tactics[t.id]),owner:t.owners.map(id=>heroes.find(h=>h.id===id).name).join('、')}));
const treasures=data('treasures.json').map(t=>({...t,icon:embed(files.treasures[t.id])}));
const arms=[null,...[1,2,3,4].map(id=>embed(files.arms?.[id]))];
assert.equal(heroes.length,91);assert.equal(new Set(heroes.map(h=>h.id)).size,91);
assert.equal(tactics.length,210);assert(tactics.every(t=>t.effect));assert.equal(treasures.length,113);
for(const h of heroes){
 assert(h.byQuality.every(q=>q.stats.length===4&&q.stats.every(x=>x[1]>0&&x[2]>0)),h.name);
 assert(h.treasures.every(id=>treasures.some(t=>t.id===id)),h.name);
 assert(h.common.every(id=>tactics.some(t=>t.id===id)),h.name);
 assert(h.arms.every(a=>a>=1&&a<=4));
}
const record=JSON.stringify({heroes,tactics,treasures,arms,media,version:source.version}).replaceAll('<','\\u003c');
const html=read('catalog.html').replace('/* RECORDS */',()=>`const {heroes,tactics,treasures,arms,media,version}=${record};`).replace('/* CATALOG JS */',()=>read('catalog.js')).replace('/* CATALOG CSS */',()=>read('catalog.css'));
require('./catalog-check.cjs')(html,heroes,tactics);
console.log('images:',byFile.size,'portraits:',heroes.filter(h=>h.face).length,'main skills:',heroes.filter(h=>h.skill).length,'tactics:',tactics.filter(t=>t.icon).length,'treasures:',treasures.filter(t=>t.icon).length,'arms:',arms.filter(Boolean).length);
if(!preview){
 assert(heroes.filter(h=>h.face).length>=79,'武将图不完整');
 const dest=path.resolve(__dirname,'.scratch','catalog-import.json');
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 fs.writeFileSync(dest,record);console.log('Import manifest:',dest);
}
