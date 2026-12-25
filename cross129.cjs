'use strict';
const {createHash}=require('node:crypto');
const {scheduled,prior}=require('./draw_calendar.cjs');
const {cover,improvedLayout}=require('./theory127.cjs');
const {validGroups}=require('./four-view.js');
const maxes={daily539:39,lotto649:49,super638:38};
const asc=(a,b)=>a-b;
const flat=g=>g.flatMap(t=>t.n);
const count=(g,x)=>g.filter(t=>t.n.includes(x)).length;
function build(id,day,base,rows,other){
 const max=maxes[id],all=Array.from({length:max},(_,i)=>i+1),k=base[0].n.length;
 const hash=x=>createHash('sha256').update(['129',id,day,x].join('/')).digest('hex');
 const shuffle=(a,key)=>a.slice().sort((x,y)=>hash(key+x).localeCompare(hash(key+y)));
 const tie=shuffle(all,'tie');
 const stats=all.map(n=>{
  const f=[3,5,10].map(j=>count(rows.slice(-j),n));
  const pairs=rows.filter(t=>t.n.includes(n)).flatMap(t=>t.n.filter(x=>x!==n));
  const repeated=(a)=>a.length-new Set(a).size;
  const triples=rows.filter(t=>t.n.includes(n)).flatMap(t=>t.n.filter(x=>x!==n).flatMap(x=>t.n.filter(y=>y!==n&&y>x).map(y=>x*50+y)));
  const links=[1,2,10,20,30,0].map(d=>+rows.at(-1).n.some(x=>d?Math.abs(x-n)===d:x!==n&&x%10===n%10));
  const cross=+other.n.includes(n);
  return {n,f,links,cross,pair:repeated(pairs),triple:repeated(triples),score:f[0]+f[1]+f[2]};
 });
 const rank=fn=>stats.slice().sort((a,b)=>fn(b)-fn(a)||tie.indexOf(a.n)-tie.indexOf(b.n)).map(t=>t.n);
 const order=rank(t=>t.score),perm=shuffle(all,'map');
 const map=(g,ids)=>g.map(t=>({second:t.second??null,n:t.n.map(x=>ids[x-1]).sort(asc)}));
 const layout=improvedLayout(base,max);
 const sets={base,layout,random:map(base,perm),both:map(layout,perm)};
 // Limit exposure while keeping every original candidate.
 const cap=structuredClone(base);
 for(const x of all)for(let i=7;i>=0&&count(cap,x)>4;i--){
  if(!cap[i].n.includes(x))continue;
  for(const y of order.slice().sort((a,b)=>count(cap,a)-count(cap,b))){
   if(count(cap,y)>=4||cap[i].n.includes(y))continue;
   const n=cap[i].n.map(v=>v===x?y:v).sort(asc);
   if(cap.some(t=>t.n.join()===n.join()))continue;
   cap[i].n=n;break;
  }
 }
 sets.cap=cap;
 // Balance exposure. Select a deterministic template without consulting draws.
 function pool(size,ids){
  let best,loss=Infinity;
  for(let pass=0;pass<16;pass++){
   const used=Array(size).fill(0);
   const g=base.map((t,i)=>{
    const slots=shuffle([...used.keys()],size+'-'+pass+'-'+i+'/').sort((x,y)=>used[x]-used[y]).slice(0,k);
    slots.forEach(j=>used[j]++);
    return {second:t.second??null,n:slots.map(j=>ids[j]).sort(asc)};
   });
   if(!validGroups(g,id)||new Set(g.map(t=>t.n.join())).size!==8)continue;
   const cost=require('./four.cjs').cost(g);
   if(cost<loss){best=g;loss=cost}
   if(!cost)break;
  }
  if(!best)throw Error('pool '+size);
  return best;
 }
 const sizes=[14,20,26,33,Math.min(max,8*k)];
 for(const size of sizes){sets['p'+size]=pool(size,order);sets['r'+size]=map(sets['p'+size],perm)}
 const template=sets.p14;
 const replace=ids=>map(template,all.map(x=>ids[order.indexOf(x)]));
 sets.middle=replace(order.slice(Math.floor((max-14)/2)));
 sets.low=replace(order.slice().reverse());

 for(const [i,name] of ['adj','gap2','gap10','gap20','gap30','tail'].entries())sets[name]=replace(rank(t=>t.links[i]));
 for(const name of ['cross','pair','triple'])sets[name]=replace(rank(t=>t[name]));
 const quality={};
 for(const [key,g] of Object.entries(sets)){
  if(!validGroups(g,id)||g.some((t,i)=>t.second!==base[i].second))throw Error('invalid '+key);
  const distinct=new Set(flat(g)).size,peak=Math.max(...all.map(x=>count(g,x)));
  if(key==='cap'&&peak>4)throw Error('cap');
  const outcomes=/^r[0-9]/.test(key)?quality['p'+key.slice(1)].outcomes:key==='random'?quality.base.outcomes:key==='both'?quality.layout.outcomes:
   ['base','layout','cap'].includes(key)||/^p\d/.test(key)?cover(g,max):quality.p14.outcomes;
  quality[key]={distinct,peak,outcomes};
 }
 if(flat(base).sort(asc).join()!==flat(layout).sort(asc).join()||quality.layout.outcomes<quality.base.outcomes)throw Error('layout');
 return {sets,quality,order,stats,perm,upper:8*(k===5?1+5*(max-5):1+6*(max-6)+15*(max-6)*(max-7)/2)};
}
function append(h,db,now,clock,continuity,verify,traces={}){
 const day=new Date(+now+28800000).toISOString().slice(0,10),end=Date.parse(day+'T19:00:00+08:00');
 if(day<'2026-12-26'||+now<end-13*3600000||+now>=end)return;
 h.cross129Status={day};
 for(const id of Object.keys(maxes)){
  const match=x=>x.id===id&&x.day===day;
  if(!scheduled(id,day)||h.cross129?.some(match))continue;
  try{
   const r=h.records.find(x=>x.id===id+'-'+day&&x.game===id&&x.targetDate===day),a=h.arena?.find(match);
   const c=id==='daily539'?h.combo128?.find(match):null;
   const d=db[id],rows=d?.rows?.slice(-10),other=db[a?.from]?.rows?.filter(t=>t.date<day).at(-1);
   if(!r||!a||a.version!==1||r.result||r.review||h.review?.[r.id]||a.review||a.actual||
    (id==='daily539'&&(!c||c.review||c.version!==1||c.recordId!==r.id||c.inputs[0]!==d.hash)))throw Error('等待事前基準');
   if(!other||other.date!==prior(a.from,day)||other.date!==a.fromDate||a.inputs[1]!==db[a.from].hash||
    verify(db[a.from],other).verificationStatus==='conflict'||rows?.length!==10||continuity(rows,10)||
    rows.at(-1).date!==prior(id,day)||d.hash!==r.sourceHash||a.inputs[0]!==d.hash||
    rows.some(x=>x.date>=day||verify(d,x).verificationStatus==='conflict'))throw Error('資料待核對');
   const base=c?c.sets.test:id==='super638'?a.sets.hot5:r.groups;
   if(!validGroups(base,id))throw Error('基準格式錯誤');
   const output=build(id,day,base,rows,other);
   const saved=new Date(Math.max(+now,+clock()));
   if(+saved>=end||![r.generatedAt,a.savedAt,c?.savedAt??a.savedAt].every(t=>Date.parse(t)>=end-13*3600000&&Date.parse(t)<=+saved))throw Error('封存時間不符');
   h.cross129??=[];
   h.cross129.push({version:1,id,day,recordId:r.id,runId:h.runId,savedAt:saved.toISOString(),inputs:a.inputs,
    periods:rows.map(t=>t.period),from:a.from,fromDate:other.date,sourceStatus:d.status,trace:traces[id]??null,...output});
  }catch(e){h.cross129Status[id]=e.message;console.warn('12.9',id,e.message)}
 }
}
module.exports={append,build};
