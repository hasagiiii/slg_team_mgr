const get=id=>heroes[id];
const sum=ids=>ids.reduce((n,id)=>n+get(id).cost,0);
function traits(ids){
 const members=ids.map(get);
 const same=members.every(h=>h.camp===members[0].camp);
 const arms=members[0].arms.filter(a=>members.every(h=>h.arms.includes(a)));
 return {same,arms};
}
const counters={p:'c',c:'s',s:'b',b:'p'};
function clash(a,b){return counters[a]===b?1:counters[b]===a?-1:0}
function evaluate(ids,mode){
 const {same,arms}=traits(ids);
 const uniform=arms.length>0;
 const partial=new Set(ids.map(id=>get(id).camp)).size===2;
 return (same?(mode==='camp'?13:8):partial?1:0)+(uniform?(mode==='arms'?13:8):0);
}
// 本批只有 5、6 御；每支队最多使用 cap-15 名 6 御将。预留其余队需要的低御名额。
function plan({count,cap,mode,excluded=[],locked=[],random=Math.random}){
 if(locked.length>count) throw Error('目标队数少于锁定队数，请先解锁。');
 if(locked.some(t=>sum(t)>cap)) throw Error('锁定阵容超出御值上限，请先解锁或调高上限。');
 const used=new Set(locked.flat());
 if(used.size!==locked.length*3||excluded.some(id=>used.has(id))) throw Error('锁定武将冲突，请先解锁。');
 let pool=heroes.filter(h=>!used.has(h.id)&&!excluded.includes(h.id)).map(h=>h.id);
 const n=count-locked.length;
 if(pool.length<n*3) throw Error(`还缺 ${3*n-pool.length} 名可用武将，请减少队数或恢复人选。`);
 const low=pool.filter(id=>get(id).cost===5).length;
 if(low<(18-cap)*n) throw Error(`还缺 ${(18-cap)*n-low} 名 5 御武将，请提高上限或减少队数。`);
 const options=[];
 for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++)for(let k=j+1;k<pool.length;k++){
   const ids=[pool[i],pool[j],pool[k]],cost=sum(ids);
   if(cost<=cap)options.push({ids,score:evaluate(ids,mode),low:18-cost});
 }
 // 多次从高分组合构造完整方案，保留全队合计优先级最高的结果。
 let best=[],bestScore=-1;
 for(let pass=0;pass<24&&n;pass++){
   for(const o of options)o.rank=o.score+random()*(pass<12?1:6);
   options.sort((a,b)=>b.rank-a.rank);
   const picked=new Set(),teams=[];
   let available=low,total=0;
   for(let left=n-1;left>=0;left--){
     const pick=options.find(o=>available-o.low>=left*(18-cap)&&o.ids.every(id=>!picked.has(id)));
     if(!pick)throw Error('当前条件下无法配齐，请调整限制。');
     pick.ids.forEach(id=>picked.add(id));
     teams.push(pick.ids); available-=pick.low; total+=pick.score;
   }
   if(total>bestScore){best=teams;bestScore=total}
   if(total===n*(mode==='balanced'?16:21))break;
 }
 return [...locked,...best].map(t=>t.slice());
}
function replaceMember(teams,row,col,id,locks,cap){
 const result=teams.map(t=>t.slice());
 const source=result.findIndex(t=>t.includes(id));
 if(locks.includes(row)||locks.includes(source))throw Error('请先解锁相关阵容。');
 if(source>=0)result[source][result[source].indexOf(id)]=teams[row][col];
 result[row][col]=id;
 if(result.some(t=>sum(t)>cap))throw Error('换将后超出御值上限。');
 return result;
}
