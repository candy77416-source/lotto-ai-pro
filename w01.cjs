'use strict';
const fs=require('node:fs'),{createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(x).digest('hex');
const dir='data/daily-auto/rank130/w01';
const rules={version:'W01.1',start:'2026-12-31',cutoff:'07:40',weights:[100,75,50,25,0],
 random:'uniform distinct legal candidates per round',tie:'first generated',penalty:0.35,
 metric:'any of eight hits >=4 main numbers per draw',horizon:1000,alpha:0.05,tests:27,
 controls:['RND','100'],second:'same eight assignments, descriptive only'};
const max={daily539:39,lotto649:49,super638:38};
const key=a=>a.join(','),hits=(a,b)=>a.filter(n=>b.includes(n)).length;
const check=x=>{if(!x)throw Error('W01 archive mismatch')};
const code=hash([__filename,require.resolve('./w01-view.js'),require.resolve('./daily_auto.cjs'),require.resolve('./v14.cjs')].map(f=>hash(fs.readFileSync(f))).join('/'));
function build(v,prev){
 const M=max[v.game],size=M===39?5:6;
 check(M&&v.rounds.length===8&&v.scores.length===M);
 // V14 excludes prior A winners. Restore them in generation order for every arm.
 const pairs=new Map(),triples=new Map(),add=(map,k)=>map.set(k,(map.get(k)||0)+1);
 function visit(a,p,t){
  for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
   const k=a[i]*50+a[j];p(k);
   for(let l=j+1;l<a.length;l++)t(k*50+a[l]);
  }
 }
 for(const r of prev)visit(r.n,k=>add(pairs,k),k=>add(triples,k));
 const pool=v.rounds.map((list,i)=>{
  const raw=list.map(([a])=>a);
  for(const [j,a] of v.restored[i])raw.splice(j,0,a);
  return [...new Map(raw.map(a=>[key(a),a])).values()].map(a=>{
   check(a.length===size&&a.every((n,j)=>Number.isInteger(n)&&n>0&&n<=M&&(!j||n>a[j-1])));
   const single=a.reduce((s,n)=>s+v.scores[n-1],0);
   let pair=0,triple=0;
   visit(a,k=>pair+=(pairs.get(k)||0)/100,k=>triple+=(triples.get(k)||0)/100);
   return {a,single,pair:pair*2,triple:triple*3};
  });
 });
 const sets={},trace={},sizes=pool.map(r=>r.length);
 for(const w of [...rules.weights,'RND']){
  const tag=w==='RND'?w:String(w).padStart(3,'0'),chosen=[],seen=new Set();
  sets[tag]=chosen;
  trace[tag]=pool.map((rows,i)=>{
   const available=rows.filter(r=>!seen.has(key(r.a)));
   check(available.length);
   const ranked=available.map(({a,single,pair,triple})=>{
    const penalty=rules.penalty*chosen.reduce((s,b)=>s+Math.max(0,hits(a,b)-3)**2,0);
    const weighted=w==='RND'?0:single*(w/100);
    const total=w==='RND'?Number.parseInt(hash(v.id+'/W01.1/'+i+'/'+key(a)).slice(0,12),16)/2**48:
      weighted+((pair+triple)-penalty);
    return {a,single:w==='RND'?null:weighted,pair,triple,penalty,total};
   });
   if(w===100){
    const original=new Map(v.rounds[i].map(([a,s])=>[key(a),s]));
    for(const r of ranked){
     check(Math.abs(r.total-original.get(key(r.a)))<1e-9);
     r.total=original.get(key(r.a));
    }
   }
   ranked.sort((a,b)=>b.total-a.total);
   const top=ranked[0];
   if(w===100)check(key(top.a)===key(v.sets.A[i]));
   chosen.push(top.a);seen.add(key(top.a));
   const counts=Array(M+1).fill(0),best=Array(M+1).fill(null);
   for(const r of rows)for(const n of r.a)counts[n]++;
   ranked.forEach((r,j)=>{for(const n of r.a)if(!best[n])best[n]={rank:j+1,...r}});
   return {top,counts,best};
  });
 }
 return {sets,trace,sizes};
}
function structure(prev,a){
 return {odd:a.filter(n=>n%2).length,repeat:hits(prev,a),
 distances:a.map(n=>Math.min(...prev.map(p=>Math.abs(n-p)))),
 intervals:prev.slice(1).map((p,i)=>a.filter(n=>prev[i]<n&&n<p)),
 outside:a.filter(n=>n<prev[0]||n>prev.at(-1))};
}
function review(lock,a){
 const out={actual:a,shape:structure(lock.previous,a.n),arms:{}};
 for(const [tag,groups] of Object.entries(lock.sets)){
  const matches=groups.map(g=>hits(g,a.n));
  const miss=a.n.filter(n=>groups.every(g=>!g.includes(n))).map(n=>{
   const rows=lock.trace[tag],generated=rows.reduce((s,r)=>s+r.counts[n],0);
   const options=rows.flatMap(({top,best},i)=>best[n]?[{round:i+1,top,best:best[n],gap:top.total-best[n].total}]:[]);
   options.sort((x,y)=>x.gap-y.gap);
   return {n,generated,closest:options[0]||null};
  });
  out.arms[tag]={matches,miss,hit:Math.max(...matches)>=4,
   special:lock.game==='lotto649'?groups.map(g=>g.includes(a.second)):null};
 }
 if(lock.second)out.second=lock.second.map(n=>n===a.second);
 return out;
}
function seal(v,rows){
 const prev=rows.filter(r=>r.date<v.day).slice(-100);
 check(prev.length===100);
 const {sets,trace,sizes}=build(v,prev);
 return {id:v.id,game:v.game,day:v.day,rules,code,previous:prev.at(-1).n,
  second:v.second,sets,trace,sizes};
}
function append(h,db,clock){
 const index=h.w01??=[];
 for(const v of h.v14||[])try{
  if(v.day<rules.start||!max[v.game]||v.id!==v.game+'-'+v.day||v.version!=='14.0.2')continue;
  const b=h.records.find(x=>x.id===v.id),d=db[v.game],file=dir+'/'+v.id+'.json';
  if(!b||d.error||h.review?.[v.id]||b.runId!==v.runId||v.sourceHash!==b.sourceHash)continue;
  let row=index.find(x=>x.id===v.id);
  if(!row){
   const cutoff=Date.parse(v.day+'T07:40:00+08:00');
   if(d.hash!==v.sourceHash||b.result||v.runId!==h.runId||!(+clock()<cutoff)||d.rows.some(r=>r.date>=v.day))continue;
   const raw=fs.readFileSync('data/daily-auto/rank130/v14/'+v.id+'.json','utf8');
   check(hash(raw)===v.digest);
   const data=JSON.parse(raw);
   check(data.runId===v.runId&&data.sourceHash===v.sourceHash&&JSON.stringify(data.sets.A)===JSON.stringify(b.groups.map(g=>g.n)));
   check(data.id===v.id&&data.game===v.game&&data.day===v.day&&data.savedAt===v.savedAt);
   const lock=seal(data,d.rows),savedAt=clock().toISOString();
   check(Date.parse(savedAt)>=Date.parse(v.savedAt)&&Date.parse(savedAt)<cutoff);
   const body=JSON.stringify({...lock,savedAt,source:v.digest})+'\n';
   if(+clock()>=cutoff)continue;
   fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file,body,{flag:'wx'});
   index.push({id:v.id,game:v.game,day:v.day,version:rules.version,code,savedAt,
    source:v.digest,digest:hash(body),sets:lock.sets,previous:lock.previous,second:lock.second,rules});
  }else if(!row.report&&b.result&&row.code===code){
   const actual=d.rows.find(x=>x.date===row.day);
   if(!actual||JSON.stringify(actual)!==JSON.stringify(b.result.actual)||
      !['official','matched'].includes(require('./daily_auto.cjs').resultVerification(d,actual).verificationStatus))continue;
   const body=fs.readFileSync(file,'utf8'),lock=JSON.parse(body);
   check(hash(body)===row.digest&&lock.source===v.digest&&lock.code===code&&lock.id===row.id);
   row.report=review(lock,actual);
  }
 }catch(e){console.error('W01 isolated',v.id,e.message)}
}
module.exports={append,build,review,seal,structure,rules};
