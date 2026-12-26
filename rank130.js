(function(){
'use strict';
const limits={daily539:39,lotto649:49,super638:38};
const titles={original:'原版 AI',mixed:'原版排名混合',ten:'近十期排名混合',control:'同排法隨機換號'};
const asc=(a,b)=>a-b;
const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const pad=n=>String(n).padStart(2,'0');
function quotas(id){
 return [[3,1,1],[2,2,1],[2,1,2],[1,2,2],[1,3,1],[1,1,3],[2,0,3],[0,3,2]].map((q,i)=>{
  if(id!=='daily539')q[i%3]++;
  return q;
 });
}
function bands(order){
 const n=order.length,a=Math.round(n/3);
 return [order.slice(0,a),order.slice(a,n-a),order.slice(n-a)];
}
function template(id,day,order,base){
 // Use the same rank positions across all three arms, cycling without replacement.
 let seed=2166136261;
 for(const ch of 'V13/'+id+'/'+day)seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0;
 const pools=bands(order),cursor=[0,0,0];
 for(const a of pools)for(let j=a.length-1;j>0;j--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const i=Math.floor((seed/4294967296)*(j+1));[a[i],a[j]]=[a[j],a[i]];
 }
 return quotas(id).map((q,i)=>({
  n:q.flatMap((size,b)=>Array.from({length:size},()=>pools[b][cursor[b]++%pools[b].length])).sort(asc),
  second:base[i].second??null
 }));
}
function inspect(h,r,u){
 const {id,day}=r,match=t=>t.id===id&&t.day===day;
 const b=h.records.find(t=>t.id===id+'-'+day&&t.game===id&&t.targetDate===day);
 const a=h.arena?.find(match),x=h.cross129?.find(match),at=Date.parse(r.savedAt),end=Date.parse(day+'T19:00:00+08:00');
 if(!b||!a||!x||a.version!==1||x.version!==1||r.version!==1||r.review||a.review||b.review||x.review||h.review?.[b.id]||
    r.recordId!==b.id||r.runId!==b.runId||r.sourceHash!==b.sourceHash||a.inputs[0]!==r.sourceHash||
    !eq(x.inputs,a.inputs)||!eq(x.periods,r.periods)||r.periods.length!==10||!x.trace||
    ![h.rank130,h.arena,h.cross129].every(list=>list.filter(match).length===1)||
    ![b.generatedAt,a.savedAt,x.savedAt,r.savedAt].every(t=>Date.parse(t)>=end-13*3600000&&Date.parse(t)<=at&&at<end)||
    !/^[a-f0-9]{64}$/.test(r.digest)||!u.validGroups(b.groups,id))return null;
 const order=x.trace.slice().sort((l,v)=>l.rank-v.rank).map(t=>t.n);
 const orders={mixed:order,ten:x.order,control:r.shuffle};
 for(const [k,list] of Object.entries(orders)){
  if(list.length!==limits[id]||!list.slice().sort(asc).every((n,i)=>n===i+1)||!u.validGroups(r.sets[k],id)||
   !eq(template(id,day,list,b.groups),r.sets[k]))return null;
 }
 const actual=['中信','台彩'].includes(a.source)?u.trustedActual(h,r,b,a):null;
 return {r,actual,order,groups:{original:b.groups,...r.sets},wait:a.actual||b.result};
}
function audit(item,archive){
 const {r,actual,groups}=item;
 if(!actual||archive.recordId!==r.recordId||archive.savedAt!==r.savedAt||archive.rounds.length!==8)throw Error('archive');
 const counts=Array(7).fill(0),hits=[],k=actual.n.length;
 let total=0;
 archive.rounds.forEach((rows,i)=>{
  if(rows.length!==r.sizes[i]||rows.length<1||rows.length>1100||!eq(rows[0][0],groups.original[i].n))throw Error('round');
  for(const [j,[n,v,s,p]] of rows.entries()){
   if(n.length!==k||n.some((x,l)=>!Number.isInteger(x)||x<1||x>limits[r.id]||(l&&x<=n[l-1]))||
    ![v,s,p].every(Number.isFinite)||j&&rows[j-1][1]<v)throw Error('candidate');
   const hit=n.filter(x=>actual.n.includes(x)).length;
   counts[hit]++;total++;
   if(hit>=3)hits.push({i,j,n,hit,gap:rows[0][1]-v,s,p,links:v-s+p});
  }
 });
 hits.sort((a,b)=>b.hit-a.hit||a.j-b.j||a.i-b.i);
 return {counts,hits,total};
}
function show(root,h,id,u){
 const {add,diagnose}=u,card=add(root,'section','','theoryCard v130');
 add(card,'h3','V13.0｜高、中、低分混合');
 add(card,'p','每套 8 組。先比較同組是否中 4 個主號，再看八組合計涵蓋。'+(id==='super638'?'第二區逐組固定。':''),'fine');
 const info=add(card,'details','');add(info,'summary','八組如何分配？');
 const sizes=bands(Array(limits[id])).map(a=>a.length);
 add(info,'p','按分數由高至低分為 '+sizes.join('、')+' 碼。原版沿用既有長期模型，近十期版只用最近 10 期排名。隨機對照保留每組位置與重複結構。','fine');
 add(info,'p','各組高／中／低碼數'+(id==='daily539'?'':'，第六碼依序輪流分配')+'。','fine');
 for(const i of [0,4])add(info,'p','第 '+(i+1)+'–'+(i+4)+' 組　'+quotas(id).slice(i,i+4).map(x=>x.join('/')).join('　'),'fine');
 const rows=(h.rank130||[]).filter(r=>r.id===id).sort((a,b)=>b.day.localeCompare(a.day));
 const list=rows.map(r=>{try{return inspect(h,r,u)}catch{return null}});
 if(h.rank130Status?.[id])add(card,'p',h.rank130Status.day+' · '+h.rank130Status[id],'fourDiagnosis');
 if(!rows.length){add(card,'strong','等待首期開獎前封存');add(card,'p','只記錄新版上線後的開獎日。舊期不補造。','fine');return}
 const done=list.filter(x=>x?.actual).slice(0,10);
 const stats=add(card,'details','');add(stats,'summary','近 '+done.length+' 期共同有效紀錄');
 if(!done.length)add(stats,'p','等待獎號核對。');
 for(const [key,label] of Object.entries(titles)){
  const d=done.map(x=>diagnose(x.groups[key],x.actual));
  if(d.length)add(stats,'p',label+' · 同組四碼以上 '+d.filter(t=>t.best>=4).length+'/'+d.length+' 期，合計選到至少四碼 '+d.filter(t=>t.pool>=4).length+'/'+d.length+' 期','fine');
 }
 add(stats,'p','各套獨立比較，重複組合不合計獎金。短期成績不能證明能提高中獎率。','fine');
 for(const [i,item] of list.slice(0,10).entries()){
  const box=add(card,'details','');box.open=i===0;
  add(box,'summary',rows[i].day+' · '+(!item?'封存待核對':item.actual?'已核對 '+item.actual.period:item.wait?'獎號待核對':'開獎前已封存'));
  if(!item)continue;
  const {r,actual,groups,order}=item;
  add(box,'p','台灣時間 '+new Date(Date.parse(r.savedAt)+28800000).toISOString().slice(11,16)+' · 本期有效候選 '+r.sizes.reduce((a,b)=>a+b,0).toLocaleString()+' 次','fine');
  if(actual){
   add(box,'strong',actual.n.map(pad).join(' ')+(id==='daily539'?'':(id==='super638'?' 第二區 ':' 特別號 ')+pad(actual.second)));
   add(box,'p','原版排名分區命中　高／中／低 '+bands(order).map(a=>a.filter(n=>actual.n.includes(n)).length).join('／'),'fine');
  }
  for(const [key,label] of Object.entries(titles)){
   const g=groups[key],d=actual&&diagnose(g,actual),arm=add(box,'details','');
   add(arm,'summary',label+(d?' · 最佳 '+d.best+' 碼，合計 '+d.pool+' 碼':' · 查看 8 組'));
   if(d)add(arm,'p',d.kind+'。漏選 '+(d.missing.map(pad).join('、')||'無'),'fine');
   g.forEach((t,j)=>{
    const line=add(arm,'div','','fourRow');add(line,'small',String(j+1));
    t.n.forEach(n=>add(line,'span',pad(n),actual?.n.includes(n)?'fourHit':''));
    if(id==='super638')add(line,'b','+'+pad(t.second),actual?.second===t.second?'fourHit':'');
    if(d)add(line,'small',d.hits[j]+'碼'+(id==='lotto649'&&t.n.includes(actual.second)?'+特':''));
   });
  }
  const detail=add(box,'details','');add(detail,'summary','原版 AI 候選淘汰分析');
  add(detail,'p','候選可重複，僅統計主號。每輪第 1 名才是當時選出的組合，其他候選不計入成績。','fine');
  if(!actual){add(detail,'p','核對開獎結果後才能檢視。','fine');continue}
  const out=add(detail,'div','');
  detail.ontoggle=async()=>{
   if(!detail.open||out.dataset.busy)return;
   out.dataset.busy='1';out.textContent='核對事前檔案…';
   try{
    const res=await fetch('data/daily-auto/rank130/'+r.recordId+'.json',{cache:'no-store'});
    if(!res.ok)throw Error('missing');
    const bytes=await res.arrayBuffer(),sha=await crypto.subtle.digest('SHA-256',bytes);
    if(Array.from(new Uint8Array(sha),b=>b.toString(16).padStart(2,'0')).join('')!==r.digest)throw Error('hash');
    const {hits,counts,total}=audit(item,JSON.parse(new TextDecoder().decode(bytes)));
    out.replaceChildren();
    add(out,'strong',total.toLocaleString()+' 次評分 · '+counts.slice(3,actual.n.length+1).map((n,j)=>(j+3)+' 碼 '+n+' 次').join('、'));
    add(out,'p','按命中數、輪內名次排序。總分由單號分與配對、三碼共現加分組成，再扣除重疊分。','fine');
    for(const t of hits){
     const d=add(out,'details','');
     add(d,'summary','中 '+t.hit+' 碼 · 第 '+(t.i+1)+' 輪第 '+(t.j+1)+' 名'+(t.j?'（淘汰）':'（入選）'));
     add(d,'p',t.n.map(pad).join(' ')+' · 落後 '+t.gap.toFixed(3)+' 分');
     add(d,'p','單號 '+t.s.toFixed(3)+' · 共現 +'+t.links.toFixed(3)+' · 重疊 −'+t.p.toFixed(3),'fine');
     add(d,'p','原版排名 '+t.n.map(n=>pad(n)+' 第'+(order.indexOf(n)+1)).join('、'),'fine');
    }
   }catch{out.textContent='候選檔待同步或驗證未通過，請收合後再試。';delete out.dataset.busy}
  };
 }
}
if(typeof window!=='undefined')window.rank130=Object.assign(show,{inspect,audit});
if(typeof module!=='undefined')module.exports={show,inspect,audit,template,bands,quotas,limits};
})();
