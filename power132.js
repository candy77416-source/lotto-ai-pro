// Prospective only. The eight main lines are immutable; no alternate ticket is issued.
(function(){
'use strict';
const id='super638', balls=[1,2,3,4,5,6,7,8], keys=['A','B','C','D','E','F'];
const names=['原版順序','短期熱度','低頻','主號關聯','間隔','隨機對照'];
const pad=x=>String(x).padStart(2,'0'),sum=a=>a.reduce((x,y)=>x+y,0);
const ok=t=>t&&balls.includes(t.second)&&Array.isArray(t.n)&&t.n.length===6&&new Set(t.n).size===6&&t.n.every(n=>Number.isInteger(n)&&n>=1&&n<=38);
const cutoff=d=>Date.parse(d+'T19:00:00+08:00');
const shape=g=>Array.isArray(g)&&g.length===8&&g.every(ok)&&new Set(g.map(t=>t.second)).size===8;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function compute(g,rows,random){
 const freq=(v,k)=>rows.slice(-k).filter(t=>t.second===v).length;
 const rank=f=>balls.slice().sort((a,b)=>f(b)-f(a)||a-b);
 const order={A:g.map(t=>t.second),B:rank(v=>freq(v,3)+freq(v,5)+freq(v,10)),C:rank(v=>-freq(v,10)),
 E:rank(v=>10-rows.map(t=>t.second).lastIndexOf(v)-1),F:random};
 // Match each line to similar historical draws. Use only preceding rows for lag features.
 const adj=n=>n.some(x=>n.includes(x+1)),odd=n=>sum(n.map(x=>x%2));
 const score=g.map(({n})=>balls.map(v=>sum(rows.map(({n:m,second},i)=>{
  if(second!==v)return 0;
  const tail=a=>a.some(x=>x%10===v);
  return n.filter(x=>m.includes(x)).length+Number(adj(n)===adj(m))+Number(odd(n)===odd(m))+
   Number(tail(n)===tail(m))+Number(Math.abs(sum(n)-sum(m))<=10)+
   Number(Math.abs(Math.min(...n)-Math.min(...m))<=3)+Number(Math.abs(Math.max(...n)-Math.max(...m))<=3)+
   Number(i>0&&rows[i-1].n.includes(v)&&rows.at(-1).n.includes(v));
 }))));
 // Maximum weight assignment; ties resolved by ascending ball order.
 function assign(pool){
  const memo=new Map();
  function best(mask,i){
   if(!mask)return {value:0,line:[]};
   if(memo.has(mask))return memo.get(mask);
   let top=null;
   pool.forEach((v,j)=>{
    if(!(mask&(1<<j)))return;
    const rest=best(mask^(1<<j),i+1),value=score[i][v-1]+rest.value;
    if(!top||value>top.value)top={value,line:[v,...rest.line]};
   });
   memo.set(mask,top);return top;
  }
  return best(255,0).line;
 }
 order.D=assign(balls);
 const focused={};
 for(const k of keys)focused[k]=order[k].slice(0,4).concat(order[k].slice(0,4));
 focused.D=assign(rank(v=>sum(score.map(a=>a[v-1]))).slice(0,4).flatMap(v=>[v,v]));
 return {balanced:order,focused};
}
function append(h,d,now,clock,prior,continuity,verify){
 const day=new Date(+now+28800000).toISOString().slice(0,10);
 if(day<'2026-12-28'||+now>=cutoff(day)||+now<cutoff(day)-15*3600000||h.power132?.some(r=>r.day===day))return;
 const b=h.records.find(r=>r.id===id+'-'+day);
 if(!b||b.game!==id||b.targetDate!==day||b.result||b.review||h.review?.[b.id]||!shape(b.groups)||
  !(Date.parse(b.generatedAt||b.created)<=Math.max(+now,+clock()))||d?.error||!d?.rows||d.gaps?.length)return;
 const rows=d.rows.slice(-10);
 if(rows.length!==10||continuity(rows,10)||rows.at(-1).date!==prior(id,day)||rows.at(-1).date!==b.asOf||
  rows.some(t=>t.date>=day||!ok(t)||verify(d,t).verificationStatus==='conflict'))return;
 const random=balls.slice(),{randomInt}=require('node:crypto');
 for(let i=7;i>0;i--){const j=randomInt(i+1);[random[i],random[j]]=[random[j],random[i]]}
 const sets=compute(b.groups,rows,random),savedAt=new Date(Math.max(+now,+clock()));
 if(+savedAt>=cutoff(day))return;
 (h.power132??=[]).push({id,day,version:1,recordId:b.id,savedAt:savedAt.toISOString(),runId:h.runId,
  original:b.groups.map(t=>({n:t.n.slice(),second:t.second})),periods:rows.map(t=>t.period),sourceHash:d.hash,sets});
}
function validate(p,b){
 if(!b||p.version!==1||p.id!==id||p.review||b.review||b.game!==id||p.day!==b.targetDate||p.recordId!==b.id||
  !(Date.parse(p.savedAt)<cutoff(p.day)&&Date.parse(p.savedAt)>=Date.parse(b.generatedAt||b.created)&&Date.parse(p.savedAt)>=cutoff(p.day)-15*3600000)||
  !shape(b.groups)||!same(p.original,b.groups.map(t=>({n:t.n,second:t.second})))||p.periods?.length!==10||
  !same(p.sets?.balanced?.A,b.groups.map(t=>t.second)))return false;
 return ['balanced','focused'].every(mode=>keys.every(k=>{
  const a=p.sets?.[mode]?.[k];
  return Array.isArray(a)&&a.length===8&&a.every(x=>balls.includes(x))&&a.every(x=>a.filter(y=>x===y).length===(mode==='balanced'?1:2));
 }));
}
function score(g,a,w){
 const hits=g.map((t,i)=>({i:i+1,n:t.n.filter(x=>w.n.includes(x)).length,match:a[i]===w.second})).filter(x=>x.match);
 return {hits,best:Math.max(-1,...hits.map(x=>x.n))};
}
function render(root,h,draws,add,trusted){
 const box=add(root,'section','','theoryCard');
 add(box,'h3','V13.2｜第二區六法實驗');
 add(box,'p','第一區沿用原版第 1～8 組。均衡型每號一次，集中型四號各兩次。只比較模擬，不合計獎金。','fine');
 const info=add(box,'details','');add(info,'summary','六種配對怎麼算？');
 add(info,'p','A 沿用原版順序。B 加總近 3、5、10 期頻次。C 先排近 10 期出現最少的號碼。E 先排距上次最久的號碼，未出現算 10 期。同分取小號。F 開獎前隨機洗牌。集中型取各排序前四號，依序重複一次。');
 add(info,'p','D 依前 10 期的主號重合、連號、奇偶、同尾、總和、大小端點及前一期小號計分，找總分最高的配對。集中型取總分前四號各兩次重排。每項都是待驗證假設。');
 const list=(h.power132||[]).filter(p=>p.id===id).sort((a,b)=>b.day.localeCompare(a.day));
 if(!list.length){add(box,'p','尚無開獎前實驗紀錄。');return}
 const results=[];
 for(const p of list){
  const b=h.records.find(r=>r.id===p.recordId);
  if(!validate(p,b)||h.review?.[p.recordId]||list.filter(q=>q.day===p.day).length!==1||
   draws?.t10Conflict?.includes(p.day)||b.result?.verificationStatus==='conflict')continue;
  const arena=h.arena?.find(q=>q.id===id&&q.day===p.day);
  if(arena?.review)continue;
  let w=arena&&trusted(h,p,b,arena);
  if(!b.result?.issuerVerified&&!b.result?.officialVerified)w=null;
  const match=draws?.rows?.filter(x=>x.date===p.day)||[];
  if(w&&(match.length>1||match.some(x=>String(x.period)!==String(w.period)||x.second!==w.second||!w.n.every(n=>x.n.includes(n)))))continue;
  results.push({p,w,wait:!!(b.result||arena?.actual||match.length)});
 }
 const done=results.filter(x=>x.w).slice(0,10);
 const summary=add(box,'details','');add(summary,'summary','近 '+done.length+' 個共同有效期 · 同組命中統計');
 add(summary,'p','每期每法最多計一次。數字依序為第二區命中、同中至少 3／4／5 主號、同中 6 主號（頭獎條件）。分母各為 '+done.length+' 期。','fine');
 if(done.length)for(const mode of ['balanced','focused']){
  add(summary,'strong',mode==='balanced'?'均衡型':'集中型');
  keys.forEach((k,i)=>{
   const best=done.map(({p,w})=>score(p.original,p.sets[mode][k],w).best);
   add(summary,'p',k+' '+names[i]+'　'+[0,3,4,5,6].map(n=>best.filter(v=>v>=n).length).join(' ／ '));
  });
 }
 if(results.length<list.length)add(box,'p','有紀錄衝突或不完整，已排除。');
 for(const {p,w,wait} of results.slice(0,10)){
  const day=add(box,'details','');day.open=p===list[0];
  add(day,'summary',p.day+' · '+(w?'第二區 '+pad(w.second):wait?'待核對':'已封存，待開獎'));
  add(day,'p','台灣 '+new Date(Date.parse(p.savedAt)+28800000).toISOString().slice(11,19)+' 封存 · 前 10 期 '+p.periods[0]+'～'+p.periods.at(-1),'fine');
  for(const mode of ['balanced','focused']){
   const section=add(day,'details','');section.open=mode==='balanced';
   add(section,'summary',mode==='balanced'?'均衡型 · 8 號各一次':'集中型 · 4 號各兩次');
   add(section,'p','左至右對應原版第 1～8 組，點各法可看完整配對。','fine');
   keys.forEach((k,i)=>{
    const a=p.sets[mode][k],d=add(section,'details',''),title=add(d,'summary',k+' '+names[i]);
    const strip=add(title,'div','','powerStrip');
    a.forEach(v=>add(strip,'span',pad(v),'zoneTwo'+(v===w?.second?' fourHit':'')));
    const miss=balls.filter(v=>!a.includes(v));
    if(miss.length)add(d,'p','未涵蓋 '+miss.map(pad).join('、'));
    if(w){
     const q=score(p.original,a,w);
     add(title,'div',q.hits.map(x=>'第 '+x.i+' 組 '+x.n+'＋第二區'+(x.n===6?'（頭獎條件）':'')).join('、')||'第二區未中','fine');
    }
    p.original.forEach((t,j)=>{
     const line=add(d,'div','','fourRow');add(line,'small',String(j+1));
     t.n.forEach(n=>add(line,'span',pad(n),w?.n.includes(n)?'fourHit':''));
     add(line,'b','＋'+pad(a[j]),a[j]===w?.second?'fourHit':'');
    });
   });
  }
 }
}
if(typeof module!=='undefined')module.exports={append,validate,score,compute,render};
if(typeof window!=='undefined')window.power132=render;
})();
