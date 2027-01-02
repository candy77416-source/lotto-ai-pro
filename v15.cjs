'use strict';
// Independent research. No fitting on the draw being scored.
const fs=require('node:fs'), {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const hash=s=>createHash('sha256').update(s).digest('hex');
const version='15.0.0',code=hash(fs.readFileSync(__filename));
const games={daily539:[39,5,575757],lotto649:[49,6,13983816],super638:[38,6,2760681]};
const sum=a=>a.reduce((s,n)=>s+n,0);
const check=(b,msg)=>{if(!b)throw Error(msg)};
const cutoff=d=>Date.parse(d+'T07:40:00+08:00');
const dir='data/daily-auto/rank130/v15';
const path=id=>dir+'/'+id+'.json';
function model(fit,max){
 const den=1+sum(fit.models.map(m=>m.w));
 const terms=fit.models.filter(m=>m.w>0).map(m=>({
  name:m.key,count:m.count??30,x:fit.F[m.key].slice(1).map(v=>v*m.w/den)
 }));
 // Shrink both signs. De-duplicate correlated single-number contributions
 // within this draw only. Keep the original scale for all ablations.
 const dot=(a,b)=>sum(a.map((x,i)=>x*b[i]));
 for(const t of terms){
  t.scale=t.count<=10?.25:t.count<=30?.5:t.count<=60?.75:1;
  t.copies=1+terms.filter(u=>u!==t&&Math.abs(dot(t.x,u.x))>.8*Math.sqrt(dot(t.x,t.x)*dot(u.x,u.x))).length;
 }
 const scores=Array.from({length:5},()=>[]);
 for(let i=0;i<max;i++){
  const calc=(small,unique,cap)=>{
   const a=terms.map(t=>t.x[i]*(small?t.scale:1)/(unique?t.copies:1));
   return sum(a.filter(x=>x>0))+Math.max(cap?-.15:-Infinity,sum(a.filter(x=>x<0)));
  };
  const vals=[calc(false,false,false),calc(true,false,false),calc(false,true,false),calc(false,false,true),calc(true,true,true)];
  check(Math.abs(vals[0]-fit.score[i+1])<1e-8,'單號分數不符');
  vals.forEach((v,j)=>scores[j].push(v));
 }
 return scores;
}
// Exhaustive main-number scan. Softmax is a research hypothesis, not
// a calibrated probability. Pairs/triples retain the 100-draw coefficients.
function scan(game,scores,history,actual){
 const [max,k,total]=games[game],p=new Uint16Array(2500),t=new Uint16Array(125000);
 for(const a of history)for(let i=0;i<k;i++)for(let j=0;j<i;j++){
  const pair=a[i]*50+a[j];p[pair]++;
  for(let l=0;l<j;l++)t[pair*50+a[l]]++;
 }
 const top=scores.map(()=>[]),z=scores.map(()=>0),rank=scores.map(()=>1),ties=scores.map(()=>0);
 const a=[],partial=Array.from({length:k+1},()=>new Float64Array(scores.length));
 function extra(b,i){
  let points=0;
  for(let j=0;j<i;j++){
   const pair=b[i]*50+b[j];points+=2*p[pair];
   for(let l=0;l<j;l++)points+=3*t[pair*50+b[l]];
  }
  return points/100;
 }
 const target=actual&&scores.map(s=>actual.reduce((v,n,i)=>v+s[n-1]+extra(actual,i),0));
 let count=0;
 function walk(i,start){
  for(let n=start;n<=max-k+i+1;n++){
   a[i]=n;
   const e=extra(a,i);
   for(let j=0;j<scores.length;j++){
    const v=partial[i+1][j]=partial[i][j]+scores[j][n-1]+e;
    if(i+1<k)continue;
    z[j]+=Math.exp(v);
    if(target){
     if(v>target[j]+1e-10)rank[j]++;
     else if(Math.abs(v-target[j])<=1e-10)ties[j]++;
    }
    const list=top[j];
    if(list.length<8||v>list[7].v){
     list.push({v,n:a.slice()});list.sort((x,y)=>y.v-x.v);list.length=Math.min(8,list.length);
    }
   }
   if(i+1<k)walk(i+1,n+1);else count++;
  }
 }
 walk(0,1);
 check(count===total&&z.every(x=>Number.isFinite(x)&&x>0),'組合總數異常');
 return top.map((l,j)=>({groups:l.map(x=>x.n),logZ:Math.log(z[j]),
  ...(target?{rank:rank[j],ties:ties[j],loss:Math.log(z[j])-target[j]+(game==='super638'?Math.log(8):0)}:{})}));
}
function controls(base,scores){
 const [max,k]=games[base.game],ns=Array.from({length:max},(_,i)=>i+1);
 // Deterministic replay, rejection sampling to avoid modulo bias.
 let counter=0;
 function shuffle(arr){
  const a=arr.slice();
  for(let i=a.length;i>1;i--){
   let x;do{x=parseInt(hash(version+'/'+base.id+'/'+counter++).slice(0,8),16)}while(x>=4294967296-4294967296%i);
   const j=x%i;[a[i-1],a[j]]=[a[j],a[i-1]];
  }
  return a;
 }
 const perm=shuffle(ns),sort=a=>a.sort((a,b)=>a-b);
 const G=base.groups.map(g=>sort(g.n.map(n=>perm[n-1]))),F=[],H=[];
 const order=ns.slice().sort((a,b)=>scores[b-1]-scores[a-1]);
 for(const list of [F,H])while(list.length<8){
  const a=list===H?shuffle(ns).slice(0,k):[...shuffle(order.slice(0,10)).slice(0,2),...shuffle(order.slice(10,-10)).slice(0,k-4),...shuffle(order.slice(-10)).slice(0,2)];
  sort(a);if(!list.some(b=>b.join()===a.join()))list.push(a);
 }
 return {F,G,H};
}
function valid(sets,game){
 const [max,k]=games[game];
 return Object.keys(sets).join('')==='ABCDEFGH'&&Object.values(sets).every(list=>list.length===8&&new Set(list.map(a=>a.join())).size===8&&list.every(a=>a.length===k&&a.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=max&&(!i||n>a[i-1]))));
}
function lock(h,{base:b,fit},db,clock,save){
 const {game,id,targetDate:day}=b,d=db[game],end=cutoff(day);
 if(day<'2027-01-03'||+clock()>=end||b.result||b.runId!==h.runId||h.review?.[id]||h.v15?.some(x=>x.id===id))return;
 check(b.sourceHash===d.hash&&d.rows.at(-1).date===b.asOf&&b.asOf<day&&id===game+'-'+day,'來源不符');
 const scores=model(fit,games[game][0]),history=d.rows.slice(-100).map(r=>r.n);
 const models=scan(game,scores,history);
 const sets=Object.fromEntries(models.map((x,i)=>['ABCDE'[i],x.groups]));
 Object.assign(sets,controls(b,scores[0]));
 const second=game==='super638'?b.groups.map(t=>t.second):null;
 check(valid(sets,game)&&(!second||second.slice().sort().join()==='1,2,3,4,5,6,7,8'),'組合不完整');
 const savedAt=clock().toISOString();
 check(Date.parse(savedAt)>=Date.parse(b.generatedAt)&&Date.parse(savedAt)<end,'逾時');
 const row={version,code,id,game,day,runId:h.runId,sourceHash:b.sourceHash,savedAt,sets,second};
 const body=JSON.stringify({row,scores,history,logZ:models.map(m=>m.logZ)})+'\n';
 save(id,body);
 (h.v15??=[]).push({...row,digest:hash(body)});
}
function saveFile(id,body){
 fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path(id),body,{flag:'wx'});
}
function committed(id,digest){
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8'});
 const file=path(id),stamp=git('log','-1','--diff-filter=A','--format=%H %ct','--',file).trim();
 const [sha,time]=stamp.split(' ');
 check(sha&&time&&hash(git('show',sha+':'+file))===digest,'缺少原始提交');
 return {sha,at:Number(time)*1000};
}
function review(h,db,verify,proof=committed){
 for(const x of h.v15||[])try{
  if(x.report||x.code!==code||h.review?.[x.id])continue;
  const b=h.records.find(r=>r.id===x.id),a=b?.result?.actual,d=db[x.game];
  if(!a||!['matched','official'].includes(verify(d,a).verificationStatus)||b.result.verificationStatus==='conflict')continue;
  check(x.id===x.game+'-'+x.day&&b.game===x.game&&a.date===x.day&&x.runId===b.runId&&b.sourceHash===x.sourceHash&&
   h.v15.filter(y=>y.id===x.id).length===1&&JSON.stringify(d.rows.find(r=>r.date===x.day))===JSON.stringify(a),'結果不一致');
  const body=fs.readFileSync(path(x.id),'utf8'),{row,scores,history,logZ}=JSON.parse(body);
  const {digest,...meta}=x;
  check(hash(body)===digest&&JSON.stringify(meta)===JSON.stringify(row)&&valid(row.sets,x.game),'封存不一致');
  const git=proof(x.id,digest);
  check(git.at<cutoff(x.day)&&git.at+999>=Date.parse(x.savedAt),'提交時間不符');
  const models=scan(x.game,scores,history,a.n);
  check(models.every((m,i)=>Math.abs(m.logZ-logZ[i])<1e-8&&JSON.stringify(m.groups)===JSON.stringify(x.sets['ABCDE'[i]])),'重驗失敗');
  x.report={git,period:a.period,models:models.map(({rank,ties,loss})=>({rank,ties,loss}))};
 }catch(e){console.error('V15 review',x.id,e.message)}
}
module.exports={lock,saveFile,review,scan,valid,model};
