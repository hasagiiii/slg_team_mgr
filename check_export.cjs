'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('pool.js','utf8');
const start=source.indexOf('function playerSummary('),end=source.indexOf("setupTacticSearch($('peakTools'))",start);
assert.ok(start>0&&end>start);
const pool={teams:[{level:42,members:[1,null,2],troop:1000,shape:15501,stones:{7:3}},...Array.from({length:4},()=>({members:[],level:1}))],
 heroes:{1:42,2:42,3:1},training:{1:{tier:4,stars:3,points:[2,4,3,1],innateLevel:5}},items:{11:7},treasureQuality:{11:4},treasureStars:{i11:3},
 research:{totem魏:8,65092:6,1:2},equipment:{1:[null,11]},tacit:{0:{1:95}},tacticSlots:{1:[7,null,null]},teamNotes:{0:{id:7}},
 heroKit:{1:{weapon:{id:91,stats:{武力:1234},skills:[5,null]}}},kitLibrary:{}};
pool.kitLibrary={first:{owner:'1',piece:pool.heroKit[1].weapon},second:{owner:null,piece:pool.heroKit[1].weapon},mount:{owner:null,piece:{id:92,stats:{},skills:[null,null]}}};
const snapshot={personalPool:pool,savedRoster:['曹操','郭嘉','张辽'],avatarId:2,plans:[{id:7,title:'方案',body:{teams:[]}}],savedFoes:[{name:'甲队'}]};
const button={},files=[];let blob,requests=0,release,status=200,revoked=0,loggedIn=true;
const ctx={Blob,playerName:'owner',version:'1.0',permitted:()=>loggedIn,$:()=>button,notice:()=>{},
 writeQueue:new Promise(r=>{release=r}),setTimeout:fn=>fn(),
 byHero:new Map(snapshot.savedRoster.map((name,i)=>[i+1,{name,mainSkill:{name:'专属'},byQuality:[{quality:4,grade:'名将'}]}])),
 byItem:new Map([[11,{name:'玉杯'}]]),byTactic:new Map([[7,{name:'乘胜追击'}]]),
 kitGrades:['','','蓝','紫','橙'],kitKinds:{mount:'坐骑',weapon:'战具'},totemCamps:['魏','蜀','吴','群'],
 heroGear:{items:{91:{name:'剑',kind:'weapon',quality:4},92:{name:'马',kind:'mount',quality:3}},skills:{5:{name:'词条甲'}}},
 armyRules:{arms:{1:{tech:'枪兵精通'}},statTech:{65092:{name:'雄杰'}},troops:{1000:{name:'枪兵'}},shapes:{15501:{name:'方阵'}}},
 window:{localStorage:{getItem:key=>key==='dianjiang.drill.1.owner'?'{"seed":42}':'other'},sessionStorage:{getItem:key=>key==='dianjiang.compare.v1.owner'?'{"hp":5000}':'other'}},
 URL:{createObjectURL:b=>{blob=b;return 'blob:test'},revokeObjectURL:()=>revoked++},
 document:{body:{append(){}},createElement:()=>({click(){files.push(this.download)},remove(){}})},
 fetch:async(url,req)=>{requests++;assert.equal(url,'/api/export');assert.deepEqual(JSON.parse(req.body),{account:'owner'});return {ok:status===200,status,json:async()=>snapshot}}};
vm.runInNewContext(source.slice(start,end),ctx);
async function run(){
 const pending=button.onclick();assert.equal(button.disabled,true);assert.equal(requests,0);
 await button.onclick();release();await pending;
 assert.equal(requests,1);assert.equal(button.disabled,false);assert.match(files[0],/^点将台-我的数据-.*\.json$/);assert.equal(revoked,1);
 const data=JSON.parse(await blob.text());assert.deepEqual(data.personalPool,pool);assert.deepEqual(data.plans,snapshot.plans);
 assert.deepEqual(data.savedFoes,snapshot.savedFoes);
 assert.deepEqual(data.browser,{drill:{seed:42},comparison:{hp:5000}});assert.deepEqual(data.warnings,[]);
 const s=data.明细;assert.equal(s.配队.length,5);assert.deepEqual(s.配队[0].武将,['曹操',null,'郭嘉']);assert.equal(s.配队[0].默契[0],95);
 assert.equal(s.建筑.魏图腾,8);assert.equal(s.属性科技.雄杰,6);assert.equal(s.兵系科技.枪兵精通,2);
 assert.equal(s.武将.length,3);assert.equal(s.武将[0].专属宝物等级,5);assert.equal(s.武将[0].战法[0],'乘胜追击');
 assert.equal(s.宝物[0].品质,'橙');assert.equal(s.战具.length,2);assert.equal(s.战具[0].属性.武力,12.34);assert.equal(s.战具[0].佩戴武将,'曹操');
 assert.equal(s.战具[1].佩戴武将,null);assert.equal(s.坐骑.length,1);assert.equal(s.战具[0].词条[0],'词条甲');
 for(status of [401,409,500]){await button.onclick();assert.equal(button.disabled,false)}
 loggedIn=false;await button.onclick();assert.equal(files.length,1);assert.equal(requests,4);
 loggedIn=true;status=200;ctx.window.localStorage.getItem=()=>'{';await button.onclick();
 assert.deepEqual(JSON.parse(await blob.text()).warnings,['演练设置读取失败']);
 console.log('PASS: full JSON, save queue, names, duplicate gear, account checks and local settings');
}
run().catch(e=>{console.error(e);process.exitCode=1});
