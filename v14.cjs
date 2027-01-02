'use strict';
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const hash=x=>createHash('sha256').update(x).digest('hex');
const key=a=>a.join(',');
const sum=a=>a.reduce((x,y)=>x+y,0);
const hits=(a,b)=>a.filter(n=>b.includes(n)).length;
const games={
 daily539:{max:39,k:5,limit:1368},lotto649:{max:49,k:6,limit:110432},super638:{max:38,k:6,limit:61064}
};
function coverage(groups,max=39){
 // Enumerate draws that differ in at most k-4 positions. Base 50 is exact for six balls.
 const all=new Set(),k=groups[0].length;
 function add(b){b.sort((a,c)=>a-c);all.add(b.reduce((x,y)=>50*x+y,0))}
 for(const a of groups){
  const unused=Array.from({length:max},(_,i)=>i+1).filter(n=>!a.includes(n));
  add(a.slice());
  for(let i=0;i<k;i++){
   const one=a.filter((_,j)=>j!==i);
   for(const n of unused)add([...one,n]);
   if(k===6)for(let j=i+1;j<k;j++){
    const four=one.filter(n=>n!==a[j]);
    for(let p=0;p<unused.length;p++)for(let q=0;q<p;q++)add([...four,unused[p],unused[q]]);
   }
  }
 }
 return all.size;
}
// Six-ball draws: two tickets with at most one shared number cannot
// both hit four. Search eight round orders and refine by replacing one
// ticket at a time. This optimizes coverage, not necessarily total score.
function sixPlan(rounds,seed){
 const feasible=(a,path,i)=>path.every((b,j)=>j===i||!b||hits(a,b.a)<2);
 const plans=[];
 for(let start=0;start<8;start++){
  const path=Array(8).fill(null);
  for(let pass=0;pass<9;pass++){
   let changed=false;
   for(let j=0;j<8;j++){
    const i=(j+start)%8;
    const best=rounds[i].find(t=>feasible(t.a,path,i));
    if(best&&best!==path[i]){path[i]=best;changed=true}
   }
   if(!changed)break;
  }
  if(path.every(Boolean)){
   const groups=path.map(t=>t.a);
   plans.push({groups,v:sum(path.map(t=>t.v)),tie:hash(seed+JSON.stringify(groups))});
  }
 }
 if(!plans.length)throw Error('no full coverage portfolio');
 return plans.sort((a,b)=>b.v-a.v||a.tie.localeCompare(b.tie))[0].groups;
}
// Both arms use the same score before the path-dependent overlap penalty.
// Keep all exact greedy ties. Global search requires all 1,368 outcomes
// (no pair shares three numbers), then maximizes the sum across eight rounds.
function select(rounds,global,seed,max=39){
 const size=rounds[0][0].a.length;
 if(global&&size===6)return sixPlan(rounds,seed);
 let best=-Infinity,winner,tie,area=-1,visits=0;
 const cap=Array(9).fill(0);
 for(let i=7;i>=0;i--)cap[i]=cap[i+1]+rounds[i][0].v;
 function visit(path,total){
  if(++visits>150000)throw Error('search budget exceeded');
  const i=path.length;
  if(i===8){
   if(total<best)return;
   const c=global?1368:coverage(path,max),k=hash(seed+JSON.stringify(path));
   if(total>best||c>area||(c===area&&k<tie)){winner=path;area=c;best=total;tie=k}
   return;
  }
  // Tighten the optimistic bound using only exclusions already forced
  // by this prefix. Keep equal-score paths for the original tie breaker.
  if(global && best!==-Infinity){
   let upper=total;
   for(let j=i;j<8;j++){
    const top=rounds[j].find(t=>path.every(b=>hits(t.a,b)<3));
    if(!top)return;
    upper+=top.v;
    if(upper+cap[j+1]<best-1e-10)return;
   }
  }
  let high=-Infinity,choices=[];
  for(const {a,v} of rounds[i]){
   if(global&&total+v+cap[i+1]<best-1e-10)break;
   if(!global&&v<high)break;
   const overlap=path.map(b=>hits(a,b));
   if(overlap.some(n=>n>=(global?3:size)))continue;
   const score=v-.35*sum(overlap.map(n=>Math.max(0,n-3)**2));
   if(global)visit([...path,a],total+score);
   else if(score>=high){
    if(score>high)choices=[];
    high=score;choices.push(a);
   }
  }
  if(!global)for(const a of choices)visit([...path,a],total+high);
 }
 visit([],0);
 if(!winner)throw Error('no complete plan');
 return winner;
}
function build(base,fit,candidates,rows,pool,verified=new Set()){
 const {max,k,limit}=games[base.game],numbers=Array.from({length:max},(_,i)=>i+1);
 const legal=a=>a.length===k&&a.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=max&&(!i||n>a[i-1]));
 const day=base.targetDate,seed=base.game+'/v14.0.2/20261229/'+day;
 if(base.game==='super638'&&base.groups.map(t=>t.second).sort().join()!=='1,2,3,4,5,6,7,8')throw Error('bad second zone');
 const ordered=(tag,list)=>list.slice().sort((a,b)=>hash(seed+tag+a).localeCompare(hash(seed+tag+b)));
 const hist=rows.filter(r=>r.date<day),last=hist.at(-1);
 if(!last||last.date!==base.asOf||base.repeatPolicy!=='allow-cross-group-v1'||base.engineVersion!=='12.6.2'||candidates.length!==8)throw Error('baseline mismatch');
 const A=base.groups.map(t=>t.n);
 const available=hist.slice(Math.max(20,hist.length-300),-1).filter(x=>x.first);
 const matches=available.filter(x=>last.first&&x.first===last.first),n=matches.length;
 const support={available:available.length,verified:matches.filter(x=>verified.has(x.period)).length,referenceVerified:verified.has(last.period)};
 const den=1+sum(fit.models.map(m=>m.w));
 const terms=fit.models.filter(m=>m.w>0).map(m=>({name:m.key,count:m.count,weight:m.w/den,values:fit.F[m.key].slice(1).map(x=>x*m.w/den)}));
 const first=terms.find(m=>m.name==='首球轉移');
 const logistic=terms.find(m=>m.name==='邏輯迴歸');
 const viaModel=numbers.map(i=>(logistic?.weight||0)*(fit.firstBeta||0)*(fit.F['首球轉移']?.[i]||0));
 const delta=numbers.map(i=>-((first?.values[i-1]||0)+viaModel[i-1])*10/(n+10));
 const scores=fit.score.slice(1);
 if(!scores.every((s,i)=>Number.isFinite(s)&&Math.abs(s-sum(terms.map(m=>m.values[i])))<1e-9))throw Error('factor mismatch');
 // Filter only for reproducing A. Restore previously selected tickets to
 // other arms at their original position, using their round-independent score.
 const known=new Map();
 const rounds=candidates.map((list,i)=>{
  if(!list.length||list.length>1100)throw Error('missing round');
  const top=list.reduce((x,y)=>x[1]>=y[1]?x:y);
  if(key(top[0])!==key(A[i]))throw Error('baseline replay failed');
  const unique=new Map();
  for(const [a,v,s,p] of list){
   if(!legal(a)||![v,s,p].every(Number.isFinite)||Math.abs(s-sum(a.map(x=>scores[x-1])))>1e-9)throw Error('bad row');
   const penalty=.35*sum(A.slice(0,i).map(b=>Math.max(0,hits(a,b)-3)**2));
   if(p!==penalty)throw Error('penalty mismatch');
   known.set(key(a),v+p);
  }
  const raw=pool[i],prior=A.slice(0,i).map(key);
  const replay=raw.filter(a=>!prior.includes(key(a)));
  if(replay.length!==list.length||replay.some((a,j)=>key(a)!==key(list[j][0])))throw Error('candidate order');
  for(const a of raw){
   const v=known.get(key(a));
   if(!Number.isFinite(v))throw Error('missing score');
   unique.set(key(a),{a,v});
  }
  return [...unique.values()];
 });
 const sorted=adjust=>rounds.map(list=>list.map(({a,v})=>({a,v:adjust?v+sum(a.map(x=>delta[x-1])):v}))
   .sort((l,r)=>r.v-l.v||hash(seed+key(l.a)).localeCompare(hash(seed+key(r.a)))));
 const original=sorted(false),adjusted=sorted(true);
 const B=select(adjusted,false,seed,max),C=select(original,true,seed,max),D=select(adjusted,true,seed,max);
 const E=[];
 for(let i=0;E.length<8;i++){
  const a=ordered('/E/'+i+'/',numbers).slice(0,k).sort((x,y)=>x-y);
  if(!E.some(t=>key(t)===key(a)))E.push(a);
 }
 const perm=ordered('/F/',numbers),F=A.map(a=>a.map(x=>perm[x-1]).sort((l,r)=>l-r));
 const sets={A,B,C,D,E,F},counts={};
 for(const [k,list] of Object.entries(sets)){
  if(list.length!==8||!list.every(legal)||new Set(list.map(key)).size!==8)throw Error('invalid portfolio');
  counts[k]=coverage(list,max);
 }
 if(counts.A!==counts.F||counts.C!==limit||counts.D!==limit)throw Error('coverage');
 return {sets,counts,detail:{seed,n,support,terms,scores,delta,viaModel,perm,rounds:candidates,
  restored:pool.map((a,i)=>a.flatMap((t,j)=>A.slice(0,i).some(b=>key(t)===key(b))?[[j,t]]:[]))}};
}
function saveFile(id,data){
 const dir='data/daily-auto/rank130/v14';
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(dir+'/'+id+'.json',data,{flag:'wx'});
}
function appendOne(h,item,candidates,db,clock,save){
 const {base,fit,id:game,pool14}=item,day=base.targetDate,id=game+'-'+day;
 const cutoff=Date.parse(day+'T07:40:00+08:00');
 if(day<'2026-12-30'||base.id!==id||base.game!==game||base.result||base.runId!==h.runId||
    !(Date.parse(base.generatedAt)<cutoff)||+clock()>=cutoff||
    h.v14?.some(x=>x.id===id)||h.v14?.filter(x=>x.id.startsWith(game+'-')).length>=1000)return;
 const {sets,counts,detail}=build(base,fit,candidates[game],db[game].rows,pool14,db[game].verifiedOrders);
 const savedAt=clock().toISOString();
 if(!(Date.parse(savedAt)>=Date.parse(base.generatedAt)&&Date.parse(savedAt)<cutoff))return;
 const second=game==='super638'?base.groups.map(t=>t.second):null;
 const row={version:'14.0.2',day,id,game,second,savedAt,runId:h.runId,sourceHash:base.sourceHash,sets,counts,
  ranks:detail.scores.map(v=>1+detail.scores.filter(s=>s>v).length)};
 const data=JSON.stringify({...row,...detail})+'\n';
 save(id,data);
 (h.v14??=[]).push({...row,digest:hash(data)});
}
function append(h,paired,candidates,db,clock,save){
 if(!save)return;
 for(const item of paired)try{appendOne(h,item,candidates,db,clock,save)}
 catch(e){(h.researchErrors??={})[item.base.id]='V14 '+e.message; console.error('V14 isolated',item.id,e.message)}
}
module.exports={append,build,select,saveFile,coverage};
