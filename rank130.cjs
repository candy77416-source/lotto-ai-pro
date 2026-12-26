'use strict';
const {template,limits,inspect}=require('./rank130.js');
const utils=require('./four-view.js');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const sha=s=>createHash('sha256').update(s).digest('hex');
function append(h,now,clock,candidates,save){
 const day=new Date(+now+28800000).toISOString().slice(0,10),end=Date.parse(day+'T19:00:00+08:00');
 if(day<'2026-12-26'||+now>=end||+now<end-13*3600000)return;
 h.rank130Status={day};
 for(const id of Object.keys(limits)){
  const match=x=>x.id===id&&x.day===day;
  if(h.rank130?.some(match))continue;
  const b=h.records.find(t=>t.id===id+'-'+day&&t.game===id&&t.targetDate===day);
  if(!b||b.result)continue;
  try{
   const x=h.cross129?.find(match),a=h.arena?.find(match);
   if(!x?.trace||!a||a.actual||!candidates[id]||b.runId!==h.runId)throw Error('沒有同期事前候選，暫不計分');
   const order=x.trace.slice().sort((l,r)=>l.rank-r.rank).map(t=>t.n);
   const shuffle=order.slice().sort((l,r)=>sha(id+day+'/blind/'+l).localeCompare(sha(id+day+'/blind/'+r)));
   const sets={};
   for(const [key,rank] of Object.entries({mixed:order,ten:x.order,control:shuffle}))sets[key]=template(id,day,rank,b.groups);
   const rounds=candidates[id].map((rows,i)=>{
    const sorted=rows.slice().sort((a,b)=>b[1]-a[1]);
    if(!sorted.length||sorted.length>1100||sorted[0][0].join()!==b.groups[i].n.join())throw Error('候選與原版不符');
    return sorted;
   });
   const at=Math.max(+now,+clock());
   if(at>=end)throw Error('封存逾時');
   const savedAt=new Date(at).toISOString(),recordId=b.id;
   const data=JSON.stringify({version:1,recordId,savedAt,rounds})+'\n';
   const r={version:1,id,day,recordId,runId:h.runId,sourceHash:b.sourceHash,savedAt,periods:x.periods,
    sizes:rounds.map(g=>g.length),digest:sha(data),shuffle,sets};
   const rank130=[...(h.rank130||[]),r];
   if(!inspect({...h,rank130},r,utils)||+clock()>=end)throw Error('封存檢查未通過');
   if(!save)throw Error('未提供候選儲存位置');
   save(recordId,data);
   h.rank130=rank130;
   if(day>="2026-12-27"&&!h.search131?.some(match)){
    try{const row=require("./search131.cjs").build(h,r,rounds,clock);
     h.search131=[...(h.search131||[]),row];
    }catch(e){console.warn("V13.1 isolated",id,e.message);(h.search131Status??={})[id]={day,error:true}}
   }
  }catch(e){h.rank130Status[id]=e.message;console.warn('V13',id,e.message)}
 }
}
function archive(recordId,data){
 if(!/^(daily539|lotto649|super638)-\d{4}-\d\d-\d\d$/.test(recordId))throw Error('invalid id');
 const dir='data/daily-auto/rank130';
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,recordId+'.json'),data,{flag:'wx'});
}
module.exports={append,archive};
