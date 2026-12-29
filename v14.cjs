'use strict';
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const hash=x=>createHash('sha256').update(x).digest('hex');
const key=a=>a.join(',');
const sum=a=>a.reduce((x,y)=>x+y,0);
const hits=(a,b)=>a.filter(n=>b.includes(n)).length;
const numbers=Array.from({length:39},(_,i)=>i+1);
const legal=a=>a.length===5&&a.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=39&&(!i||n>a[i-1]));
function coverage(groups){
 const all=new Set();
 for(const a of groups)for(let i=0;i<5;i++)for(const n of numbers){
  if(n!==a[i]&&a.includes(n))continue;
  const b=a.slice(); b[i]=n; all.add(key(b.sort((l,r)=>l-r)));
 }
 return all.size;
}
// Both arms use the same score before the path-dependent overlap penalty.
// Keep all exact greedy ties. Global search requires all 1,368 outcomes
// (no pair shares three numbers), then maximizes the sum across eight rounds.
function select(rounds,global,seed){
 let best=-Infinity,winner,tie,area=-1,visits=0;
 const cap=Array(9).fill(0);
 for(let i=7;i>=0;i--)cap[i]=cap[i+1]+rounds[i][0].v;
 function visit(path,total){
  if(++visits>150000)throw Error('search budget exceeded');
  const i=path.length;
  if(i===8){
   if(total<best)return;
   const c=global?1368:coverage(path),k=hash(seed+JSON.stringify(path));
   if(total>best||c>area||(c===area&&k<tie)){winner=path;area=c;best=total;tie=k}
   return;
  }
  let high=-Infinity,choices=[];
  for(const {a,v} of rounds[i]){
   if(global&&total+v+cap[i+1]<best-1e-10)break;
   if(!global&&v<high)break;
   const overlap=path.map(b=>hits(a,b));
   if(overlap.some(n=>n>=(global?3:5)))continue;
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
function build(base,fit,candidates,rows){
 const day=base.targetDate,seed='539/v14.0.1/20261229/'+day;
 const ordered=(tag,list)=>list.slice().sort((a,b)=>hash(seed+tag+a).localeCompare(hash(seed+tag+b)));
 const hist=rows.filter(r=>r.date<day),last=hist.at(-1);
 if(!last||last.date!==base.asOf||base.repeatPolicy!=='allow-cross-group-v1'||base.engineVersion!=='12.6.2'||candidates.length!==8)throw Error('baseline mismatch');
 const A=base.groups.map(t=>t.n),n=last.first?hist.slice(-300,-1).filter(x=>x.first===last.first).length:0;
 const den=1+sum(fit.models.map(m=>m.w));
 const terms=fit.models.filter(m=>m.w>0).map(m=>({name:m.key,count:m.count,weight:m.w/den,values:fit.F[m.key].slice(1).map(x=>x*m.w/den)}));
 const first=terms.find(m=>m.name==='首球轉移');
 const delta=numbers.map(i=>-(first?.values[i-1]||0)*10/(n+10));
 const scores=fit.score.slice(1);
 if(!scores.every((s,i)=>Number.isFinite(s)&&Math.abs(s-sum(terms.map(m=>m.values[i])))<1e-9))throw Error('factor mismatch');
 const rounds=candidates.map((list,i)=>{
  if(!list.length||list.length>1100)throw Error('missing round');
  const top=list.reduce((x,y)=>x[1]>=y[1]?x:y);
  if(key(top[0])!==key(A[i]))throw Error('baseline replay failed');
  const unique=new Map();
  for(const [a,v,s,p] of list){
   if(!legal(a)||![v,s,p].every(Number.isFinite)||Math.abs(s-sum(a.map(x=>scores[x-1])))>1e-9)throw Error('bad row');
   const penalty=.35*sum(A.slice(0,i).map(b=>Math.max(0,hits(a,b)-3)**2));
   if(p!==penalty)throw Error('penalty mismatch');
   unique.set(key(a),{a,v:v+p});
  }
  return [...unique.values()];
 });
 const sorted=adjust=>rounds.map(list=>list.map(({a,v})=>({a,v:adjust?v+sum(a.map(x=>delta[x-1])):v}))
   .sort((l,r)=>r.v-l.v||key(l.a).localeCompare(key(r.a))));
 const original=sorted(false),adjusted=sorted(true);
 const B=select(adjusted,false,seed),C=select(original,true,seed),D=select(adjusted,true,seed);
 const E=[];
 for(let i=0;E.length<8;i++){
  const a=ordered('/E/'+i+'/',numbers).slice(0,5).sort((x,y)=>x-y);
  if(!E.some(t=>key(t)===key(a)))E.push(a);
 }
 const perm=ordered('/F/',numbers),F=A.map(a=>a.map(x=>perm[x-1]).sort((l,r)=>l-r));
 const sets={A,B,C,D,E,F},counts={};
 for(const [k,list] of Object.entries(sets)){
  if(list.length!==8||!list.every(legal)||new Set(list.map(key)).size!==8)throw Error('invalid portfolio');
  counts[k]=coverage(list);
 }
 if(counts.A!==counts.F||counts.C!==1368||counts.D!==1368)throw Error('coverage');
 return {sets,counts,detail:{seed,n,terms,scores,delta,perm,rounds:candidates}};
}
function saveFile(id,data){
 const dir='data/daily-auto/rank130/v14';
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(dir+'/'+id+'.json',data,{flag:'wx'});
}
function append(h,paired,candidates,db,clock,save){
 const item=paired.find(p=>p.id==='daily539');
 if(!item||!save)return;
 const {base,fit}=item,day=base.targetDate,id='daily539-'+day;
 const cutoff=Date.parse(day+'T07:40:00+08:00');
 if(day<'2026-12-30'||base.id!==id||base.result||base.runId!==h.runId||
    !(Date.parse(base.generatedAt)<cutoff)||+clock()>=cutoff||
    h.v14?.some(x=>x.day===day)||h.v14?.length>=1000)return;
 const {sets,counts,detail}=build(base,fit,candidates.daily539,db.daily539.rows);
 const savedAt=clock().toISOString();
 if(!(Date.parse(savedAt)>=Date.parse(base.generatedAt)&&Date.parse(savedAt)<cutoff))return;
 const row={version:'14.0.1',day,id,savedAt,runId:h.runId,sourceHash:base.sourceHash,sets,counts,ranks:detail.scores.map(v=>1+detail.scores.filter(s=>s>v).length)};
 const data=JSON.stringify({...row,...detail})+'\n';
 save(id,data);
 (h.v14??=[]).push({...row,digest:hash(data)});
}
module.exports={append,build,select,saveFile,coverage};
