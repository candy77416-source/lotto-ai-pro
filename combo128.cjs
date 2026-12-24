'use strict';
const {scheduled,prior}=require('./draw_calendar.cjs');
const {validGroups}=require('./four-view.js');
const {cover}=require('./theory127.cjs');
const {cost}=require('./four.cjs');
const {createHash}=require('node:crypto');
const asc=(a,b)=>a-b;
function subsets(n,k){
 if(!k)return [[]];
 return n.flatMap((v,i)=>subsets(n.slice(i+1),k-1).map(t=>[v,...t]));
}
function unique(g,k){return new Set(g.flatMap(t=>subsets(t.n,k).map(a=>a.join()))).size}
function split(base,rows,rand){
 const pool=Array.from({length:39},(_,i)=>i+1);
 const count=(g,x)=>g.filter(t=>t.n.includes(x)).length;
 const core=pool.slice().sort((x,y)=>count(base,y)-count(base,x)||x-y)[0];
 const keep=base.filter(t=>t.n.includes(core)).slice(0,4).map(t=>structuredClone(t));
 // Keep original rows wherever possible; complete a sparse core without duplicate tickets.
 for(const t of base){
  if(keep.length===4)break;
  if(t.n.includes(core))continue;
  for(const v of t.n){
   const n=t.n.map(x=>x===v?core:x).sort(asc);
   if(!keep.some(u=>u.n.join()===n.join())){keep.push({n,second:null});break}
  }
 }
 const tie=pool.map(()=>rand(100000));
 const rest=pool.filter(x=>!count(keep,x)).sort((x,y)=>count(rows,y)-count(rows,x)||tie[x-1]-tie[y-1]);
 const groups=keep.slice();
 for(let i=0;i<4;i++)groups.push({n:rest.slice(i*5,i*5+5).sort(asc),second:null});
 return {core,groups};
}
// Swaps conserve the full incidence counts and the second zone at every position.
function permute(base,rand,steps){
 const g=structuredClone(base);
 for(let i=0;i<steps;i++){
  const a=g[rand(8)],b=g[rand(8)],x=rand(a.n.length),y=rand(b.n.length);
  if(a===b||a.n.includes(b.n[y])||b.n.includes(a.n[x]))continue;
  [a.n[x],b.n[y]]=[b.n[y],a.n[x]];
 }
 g.forEach(t=>t.n.sort(asc));
 return new Set(g.map(t=>t.n.join())).size===8?g:structuredClone(base);
}
function build(id,day,base,rows,cross){
 const daily=id==='daily539',max=daily?39:38;
 let s=createHash('sha256').update('combo128-v1/'+id+'/'+day).digest().readUInt32LE();
 const rand=n=>Math.floor(((s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296)*n);
 const {core,groups}=daily?split(base,rows,rand):{core:null,groups:base};
 const control=permute(groups,rand,250);
 const affinity=(n,k)=>rows.reduce((v,r)=>v+subsets(n.filter(x=>r.n.includes(x)),k).length,0);
 function relation(g){
  const [a,b,c,d,e,f,l]=g.map(t=>t.n);
  const consecutive=n=>n.filter(x=>n.includes(x+1)).length;
  const arithmetic=n=>subsets(n,2).filter(([x,y])=>n.includes(x+y)||2*x===y).length;
  const tail=n=>n.length-new Set(n.map(x=>x%10)).size;
  const zone=n=>Math.max(...n.map(x=>n.filter(y=>Math.floor(x/10)===Math.floor(y/10)).length));
  const follow=n=>n.filter(x=>cross.includes(x)).length;
  return affinity(a,2)+3*affinity(b,3)+2*consecutive(c)+2*tail(d)+zone(e)+follow(f)
    +consecutive(l)+tail(l)+follow(l)+affinity(l,2)+arithmetic(l)+unique(g,4);
 }
 // Maximise distinct four-subsets across all eight. Penalise shared winning outcomes on ties.
 let layout=groups,related=groups,score=g=>unique(g,4)*1000-cost(g),best=score(layout),rel=relation(related);
 for(let i=0;i<160;i++){
  const g=permute(groups,rand,80),v=score(g),u=relation(g);
  if(v>best||v===best&&layout===groups&&cost(g)===0){layout=g;best=v}
  if(u>rel){related=g;rel=u}
 }
 if(!daily){
  // 24 numbers used twice: assign one per edge of K8 minus a perfect matching.
  // Two groups share at most one number, so no six-number draw hits 4+ in both.
  const all=base.flatMap(t=>t.n),pool=[...new Set(all)];
  if(pool.length===24&&pool.every(x=>all.filter(v=>v===x).length===2)){
   layout=base.map(t=>({n:[],second:t.second}));
   for(let i=0;i<8;i++)for(let j=0;j<i;j++){
    if((i^1)===j)continue;
    const v=pool.shift();layout[i].n.push(v);layout[j].n.push(v);
   }
   layout.forEach(t=>t.n.sort(asc));
  }
  if(cover(layout,max)<cover(base,max))layout=base;
 }
 const sets={base,test:daily?groups:layout,related,control};
 return {core,sets,coverage:Object.fromEntries(Object.entries(sets).map(([key,g])=>[key,{quads:unique(g,4),outcomes:cover(g,max)}]))};
}
function append(h,db,now,clock){
 const day=new Date(+now+28800000).toISOString().slice(0,10),end=Date.parse(day+'T19:00:00+08:00');
 if(day<'2026-12-25'||+now<end-13*3600000||+now>=end)return;
 for(const id of ['daily539','super638']){
  if(!scheduled(id,day)||h.combo128?.some(r=>r.id===id&&r.day===day))continue;
  const match=x=>x.id===id&&x.day===day;
  const r=h.records.find(x=>x.id===id+'-'+day&&x.game===id&&x.targetDate===day);
  const a=h.arena?.find(match),f=h.four?.find(match);
  if(!r||!a||!f||a.version!==1||f.version!==1||f.recordId!==r.id||h.review?.[r.id]||r.result||r.review||a.actual||a.review||f.review)continue;
  const rows=db[id].rows.slice(-10),other=db[a.from]?.rows.at(-1);
  if(rows.length!==10||rows.at(-1).date!==prior(id,day)||other?.date!==a.fromDate||!other||other.date>=day||
     a.inputs[0]!==db[id].hash||a.inputs[1]!==db[a.from].hash||r.sourceHash!==db[id].hash)continue;
  const base=id==='daily539'?r.groups:a.sets.hot5;
  if(!validGroups(base,id))continue;
  const out=build(id,day,base,rows,other.n);
  const saved=new Date(Math.max(+now,+clock()));
  if(+saved>=end||![r.generatedAt,a.savedAt,f.savedAt].every(t=>Date.parse(t)<=+saved)||
    !Object.values(out.sets).every(g=>validGroups(g,id)))continue;
  h.combo128??=[];
  h.combo128.push({version:1,id,day,recordId:r.id,baseKey:id==='daily539'?'original':'hot5',
    savedAt:saved.toISOString(),runId:h.runId,inputs:a.inputs,periods:rows.map(t=>t.period),...out});
 }
}
module.exports={build,append};
