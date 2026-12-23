'use strict';
const {cost,rearrange,rename}=require('./four.cjs');
const maxes={daily539:39,lotto649:49,super638:38};
const key=g=>g.n.join(',');
function cover(groups,max){
 const hits=new Set(),numbers=Array.from({length:max},(_,i)=>i+1);
 const value=n=>2**(n-1);
 function combos(a,k,fn,i=0,sum=0){if(!k){fn(sum);return;}for(;i<=a.length-k;i++)combos(a,k-1,fn,i+1,sum+value(a[i]));}
 for(const {n} of groups){
  const out=numbers.filter(x=>!n.includes(x));
  for(let k=4;k<=n.length;k++)combos(n,k,inside=>combos(out,n.length-k,outside=>hits.add(inside+outside)));
 }
 return hits.size;
}
function improvedLayout(base,max){
 const start=rearrange(base), ori=cover(base,max);
 let best=cover(start,max)>=ori?start:structuredClone(base);
 if(cost(best)===0)return best;
 let value=cover(best,max), s=109632;
 const rng=n=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return (s>>>8)%n;};
 const legal=a=>a.length===5||a.some(n=>n%2)&&a.some(n=>!(n%2));
 // Fixed deterministic reversals; exact coverage only for improved cost candidates.
 const source=structuredClone(best), originalCost=cost(source);
 let global=originalCost;
 for(let pass=0;pass<(max===39?14:3);pass++){
  const work=structuredClone(pass%2?best:source);let c=cost(work);
  for(let i=0;i<(max===39?8000:1200);i++){
   const a=work[rng(8)].n,b=work[rng(8)].n,x=rng(a.length),y=rng(b.length);
   if(a===b||b.includes(a[x])||a.includes(b[y]))continue;
   [a[x],b[y]]=[b[y],a[x]];
   const w=legal(a)&&legal(b)?cost(work):Infinity;
   if(!Number.isFinite(w)||(w>c&&rng(1000)>=(i<5500?120:30))){[a[x],b[y]]=[b[y],a[x]];continue;}
   c=w;if(c>global)continue;
   if(c===global&&i%49!==0)continue;
   global=c;
   const candidate=work.map(t=>({...t,n:[...t.n].sort((l,r)=>l-r)}));
   if(new Set(candidate.map(key)).size!==8)continue;
   const exact=cover(candidate,max);
   if(exact>value){best=candidate;value=exact;}
   if(!c)return best;
  }
 }
 return best;
}
function create(id,day,groups,baseRef,baseAt,clock){
 const max=maxes[id],cutoff=Date.parse(day+'T19:00:00+08:00');
 if(!max||!Array.isArray(groups)||groups.length!==8||!Number.isFinite(Date.parse(baseAt))||+clock()>=cutoff)return null;
 const seed='theory127/'+id+'/'+day+'/'+baseRef;
 const layout=improvedLayout(groups,max), random=rename(groups,max,seed);
 const baseCount=cover(groups,max), layoutCount=cover(layout,max);
 const savedAt=clock().toISOString();
 if(Date.parse(savedAt)>=cutoff||Date.parse(savedAt)<Date.parse(baseAt))return null;
 return {version:1,id,day,baseRef,baseAt,savedAt,seed,layout,random,coverage:{base:baseCount,layout:layoutCount,random:baseCount}};
}
function append(h,now,clock){
 const day=new Date(+now+28800000).toISOString().slice(0,10);
 // Never backfill the 12/23 standalone pilot or other old locked rows.
 if(day<'2026-12-24'||+now>=Date.parse(day+'T19:00:00+08:00'))return;
 if(h.theory127!=null&&!Array.isArray(h.theory127))throw Error('Invalid comparison history');
 for(const r of h.four||[]){
  if(r.day!==day||h.theory127?.some(a=>a.id===r.id&&a.day===day))continue;
  const b=h.records.find(a=>a.id===r.recordId&&a.game===r.id&&a.targetDate===day);
  if(!b||b.result||b.review||h.review?.[b.id]||!Number.isFinite(Date.parse(r.savedAt))||Date.parse(r.savedAt)>+now&&Date.parse(r.savedAt)>+clock())continue;
  const a=create(r.id,day,b.groups,b.id,b.generatedAt,()=>new Date(Math.max(+now,+clock())));
  if(a){h.theory127??=[];h.theory127.push(a);}
 }
}
module.exports={create,append,cover,improvedLayout};
