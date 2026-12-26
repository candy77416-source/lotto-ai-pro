'use strict';
const {limits,inspect}=require('./rank130.js');
const u=require('./four-view.js');
const asc=(a,b)=>a-b;
const common=(a,b)=>a.filter(x=>b.includes(x)).length;
const unique=rows=>new Set(rows.map(n=>n.join())).size;
// Every draw containing a four-subset qualifies. Encode sorted sets as exact 49-bit integers.
function coverage(rows,max){
 const seen=new Set(), k=rows[0].length;
 for(const n of rows)for(let a=0;a<k;a++)for(let b=a+1;b<k;b++)
 for(let c=b+1;c<k;c++)for(let d=c+1;d<k;d++){
  const fixed=[n[a],n[b],n[c],n[d]],mask=fixed.reduce((m,x)=>m+2**(x-1),0);
  for(let x=1;x<=max;x++)if(!fixed.includes(x)){
   const key=mask+2**(x-1);
   if(k===5)seen.add(key);
   else for(let y=x+1;y<=max;y++)if(!fixed.includes(y))seen.add(key+2**(y-1));
  }
 }
 return seen.size;
}
// For a k-number draw to hit both tickets at least four times they must share >= 8-k numbers.
function cost(a,b){return Math.max(0,common(a,b)+a.length-7)**2}
function pick(rounds,spreading){
 const out=[];
 for(const rows of rounds){
  let best=null,loss=Infinity,score=-Infinity;
  for(const [n,v,s] of rows){
   if(out.some(t=>common(n,t)===n.length))continue;
   const l=spreading?out.reduce((z,t)=>z+cost(n,t),0):0, value=spreading?v:s;
   if(l<loss||l===loss&&value>score){loss=l;score=value;best=n}
  }
  if(!best)throw Error('候選不足');
  out.push(best.slice());
 }
 return out;
}
function rearrange(base,max){
 let rows=base.map(n=>n.slice());
 const loss=g=>g.reduce((z,n,i)=>z+g.slice(0,i).reduce((s,t)=>s+cost(n,t),0),0);
 let best=loss(rows);
 for(let pass=0;pass<16&&best;pass++){
  let next=null;
  for(let i=0;i<7;i++)for(let j=i+1;j<8;j++)
  for(const x of rows[i])if(!rows[j].includes(x))for(const y of rows[j])if(!rows[i].includes(y)){
   const g=rows.slice();
   g[i]=rows[i].map(t=>t===x?y:t).sort(asc);
   g[j]=rows[j].map(t=>t===y?x:t).sort(asc);
   const v=loss(g);
   if(v<best&&unique(g)===8){next=g;best=v}
  }
  if(!next)break;
  rows=next;
 }
 return coverage(rows,max)>coverage(base,max)?rows:base.map(n=>n.slice());
}
function build(h,r,rounds,clock){
 const item=inspect(h,r,u);
 if(!item||item.actual||item.wait||r.runId!==h.runId||rounds.length!==8)throw Error('原版未通過事前核對');
 const base=item.groups.original,orig=base.map(t=>t.n),max=limits[r.id];
 const G=pick(rounds,true),H=pick(rounds,false),I=rearrange(orig,max);
 const J=G.map(n=>n.map(x=>r.shuffle[x-1]).sort(asc));
 const sets={},counts={original:coverage(orig,max)};
 for(const [key,rows] of Object.entries({G,H,I,J})){
  const groups=rows.map((n,i)=>({n,second:base[i].second??null}));
  if(!u.validGroups(groups,r.id)||unique(rows)!==8)throw Error('組合檢查未通過');
  sets[key]=groups;counts[key]=coverage(rows,max);
 }
 const pool=rounds.flat().map(x=>x[0]);
 const poolCoverage=max===39?coverage(pool,max):null;
 const at=Math.max(+clock(),Date.parse(r.savedAt));
 if(!(at<Date.parse(r.day+'T19:00:00+08:00')))throw Error('超過封存時間');
 return {version:1,id:r.id,day:r.day,recordId:r.recordId,digest:r.digest,savedAt:new Date(at).toISOString(),
  sets,counts,poolCoverage,unique:unique(pool)};
}
module.exports={build,coverage,rearrange};
