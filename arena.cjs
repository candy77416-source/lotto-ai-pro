'use strict';
const {createHash}=require('node:crypto');
const {scheduled,prior}=require('./draw_calendar.cjs');
const limits={daily539:39,lotto649:49,super638:38};
const range=n=>Array.from({length:n},(_,i)=>i+1);
const hash=s=>createHash('sha256').update(s).digest('hex');
function build(id,day,rows,other,abc){
 const max=limits[id],k=id==='daily539'?5:6;
 const order=range(max).map(n=>[n,hash('ring1/'+id+day+'/'+n)]).sort((a,b)=>a[1].localeCompare(b[1])).map(x=>x[0]);
 const ranked=f=>order.slice().sort((a,b)=>f(b)-f(a));
 const hits=(a,n)=>a.filter(x=>x===n).length;
 const hot=m=>ranked(n=>hits(rows.slice(-m).flatMap(x=>x.n),n));
 const prev=rows.at(-1).n;
 const cross=other.n.filter(n=>n<=max);
 const picks={
  plain:order,follow:ranked(n=>+cross.includes(n)),tail:ranked(n=>+cross.some(x=>x%10===n%10)),
  reverse:ranked(n=>-Number(cross.includes(n))),
  hot3:hot(3),hot5:hot(5),hot10:hot(10),
  cold:ranked(n=>rows.length-1-rows.findLastIndex(x=>x.n.includes(n))),
  near:ranked(n=>+prev.some(x=>Math.abs(x-n)===1)),
  ownTail:ranked(n=>+prev.some(x=>x%10===n%10)),
  vote:ranked(n=>abc.filter(g=>g.some(t=>t.n.includes(n))).length)
 };
 // Four rows of k distinct picks, then rotate columns. All layouts use every pick twice.
 const seconds=range(8).sort((a,b)=>order.indexOf(a)-order.indexOf(b));
 function layout(pool,tight=false){
  return Array.from({length:8},(_,i)=>{
   const n=Array.from({length:k},(_,j)=>{
    const offset=i<4?0:tight?Number(j===k-1):j%4;
    return pool[((i+offset)%4)*k+j];
   }).sort((a,b)=>a-b);
   return {n,second:id==='super638'?seconds[i]:null};
  });
 }
 return {...Object.fromEntries(Object.entries(picks).map(([name,p])=>[name,layout(p)])),
  tight:layout(picks.vote,true),shuffleTight:layout(order,true)};
}
function update(h,db,now,clock,verify,continuity){
 const day=new Date(+now+28800000).toISOString().slice(0,10);
 const end=Date.parse(day+'T19:00:00+08:00');
 h.arena??=[];h.arenaStatus={};
 for(const r of h.arena){
  const d=db[r.id],matches=d?.rows?.filter(x=>x.date===r.day);
  if(!matches||matches.length!==1)continue;
  const a=matches[0],v=verify(d,a);
  if(v.verificationStatus==='conflict'||(r.actual&&JSON.stringify(r.actual.n)!==JSON.stringify(a.n))||
   (r.actual&&(r.actual.period!==a.period||r.actual.second!==a.second))){r.review=true;continue}
  if(r.review||r.actual||(!v.officialVerified&&!v.issuerVerified)||(r.id!=='daily539'&&a.second==null))continue;
  r.actual=a;r.checkedAt=now.toISOString();r.source=v.officialVerified?'台彩':'中信';
 }
 for(const id of Object.keys(limits)){
  if(!scheduled(id,day)||h.arena.some(x=>x.day===day&&x.id===id))continue;
  const skip=s=>{h.arenaStatus[id]=s};
  if(+now>=end){skip('缺檔，已截止');continue}
  if(+now<end-13*3600000)continue;
  const p=h.t10.find(x=>x.day===day&&x.id===id);
  const imported=id==='super638'&&day==='2026-12-21'&&p?.origin==='T10-20261218'&&p.sourceCommit==='93331f67f0575fb79c6c2f236b513c0ad4254149';
  if(!p||p.review||p.result||p.asOf!==prior(id,day)||(!imported&&!(Date.parse(p.savedAt)<end))){skip('等待 A／B／C 鎖定');continue}
  const from=id==='daily539'?'lotto649':'daily539';
  const rows=db[id]?.rows?.slice(-10),other=db[from]?.rows?.filter(x=>x.date<day).at(-1);
  if(rows?.length!==10||continuity(rows,10)||rows.at(-1).date!==prior(id,day)||
   rows.some(a=>verify(db[id],a).verificationStatus==='conflict')||
   !other||other.date!==prior(from,day)||verify(db[from],other).verificationStatus==='conflict'){
   skip('跨彩或本彩資料待核對');continue
  }
  const sets=build(id,day,rows,other,p.groups);
  const savedAt=new Date(Math.max(+now,+clock()));
  if(+savedAt>=end){skip('缺檔，已截止');continue}
  h.arena.push({version:1,id,day,savedAt:savedAt.toISOString(),runId:h.runId,
   from,fromDate:other.date,period:other.period,asOf:rows.at(-1).period,
   inputs:[db[id].hash,db[from].hash],sets});
 }
}
module.exports={build,update};
