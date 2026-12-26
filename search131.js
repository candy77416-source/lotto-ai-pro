(function(){
'use strict';
const names={original:'原版 AI',G:'G 四碼涵蓋',H:'H 單號分對照',I:'I 核心重排',J:'J 隨機換號'};
const pad=n=>String(n).padStart(2,'0');
const key=t=>t.n.join(',')+'/'+t.second;
const freq=g=>g.flatMap(t=>t.n).sort((a,b)=>a-b).join();
function inspect(h,x,u){
 const same=t=>t.day===x.day&&t.id===x.id;
 const r=h.rank130.find(same);
 if(!r||x.version!==1||x.review||x.day<'2026-12-27'||x.recordId!==r.recordId||x.digest!==r.digest||
  h.search131.filter(same).length!==1||!(Date.parse(x.savedAt)>=Date.parse(r.savedAt)&&Date.parse(x.savedAt)<Date.parse(x.day+'T19:00:00+08:00')))return;
 const item=window.rank130.inspect(h,r,u);
 if(!item)return;
 const b=item.groups.original;
 for(const k of ['G','H','I','J']){
  const g=x.sets[k];
  if(!u.validGroups(g,x.id)||g.some((t,i)=>(t.second??null)!==(b[i].second??null))||
     !Number.isInteger(x.counts[k])||x.counts[k]<1)return;
 }
 if(freq(b)!==freq(x.sets.I)||x.counts.I<x.counts.original||x.counts.G!==x.counts.J||
  x.sets.G.some((t,i)=>t.n.map(n=>r.shuffle[n-1]).sort((a,b)=>a-b).join()!==x.sets.J[i].n.join()))return;
 return {item,x,groups:{original:b,...x.sets},trace:h.cross129.find(same).trace};
}
function show(root,h,id,u){
 const {add,diagnose}=u,card=add(root,'section','','theoryCard');
 add(card,'h3','V13.1｜候選搜尋與淘汰');
 const info=add(card,'details','');
 add(info,'summary','G～J 怎麼比？');
 for(const s of ['G 每輪優先減少四碼命中範圍的重疊，再比原評分。','H 同批候選只比單號總分，觀察配對加分和重疊扣分的影響。','I 沿用原版各號次數，交換組員。涵蓋沒有增加時保留原排法。','J 對 G 做固定隨機換號，保留重複結構。','涵蓋數是至少一組中四主號的可能開獎結果數。各法 8 組，威力彩第二區固定，不合計獎金。'])add(info,'p',s,'fine');
 const rows=(h.search131||[]).filter(x=>x.id===id).sort((a,b)=>b.day.localeCompare(a.day));
 if(h.search131Status?.[id]&&(!rows.length||h.search131Status[id].day>rows[0].day))add(card,'p',h.search131Status[id].day+' 封存未完成，缺測。');
 if(!rows.length){add(card,'p','等待下個開獎日事前封存。舊期不補算。','fine');return}
 const good=rows.map(x=>{try{return inspect(h,x,u)}catch{return null}});
 const done=good.filter(z=>z?.item.actual).slice(0,10);
 if(done.length)add(card,'p','近 '+done.length+' 個共同有效期，單組四碼以上達標期數　'+Object.keys(names).map(k=>(k==='original'?'原版':k)+' '+done.filter(z=>diagnose(z.groups[k],z.item.actual).four).length+'/'+done.length).join('　'),'fourDiagnosis');
 for(const [i,z] of good.slice(0,10).entries()){
  if(!z){add(card,'p',rows[i].day+' 資料待核對，不計分。');continue}
  const {item,x,groups,trace}=z,{actual,r}=item,box=add(card,'details','');
  box.open=i===0;
  add(box,'summary',x.day+' · '+(actual?'第 '+actual.period+' 期':item.wait?'獎號待核對':'等待開獎'));
  add(box,'p','台灣時間 '+new Date(Date.parse(x.savedAt)+28800000).toISOString().slice(11,19)+' 封存 · '+x.unique.toLocaleString()+' 組不同候選','fine');
  if(x.poolCoverage)add(box,'p','整批候選涵蓋 '+x.poolCoverage.toLocaleString()+'／575,757 種，最終八組另計。','fine');
  if(actual)add(box,'strong','開獎 '+actual.n.map(pad).join(' ')+(actual.second?(id==='super638'?'　第二區 ':'　特別號 ')+pad(actual.second):''));
  for(const k of Object.keys(names)){
   const g=groups[k],d=actual&&diagnose(g,actual),part=add(box,'details','');
   add(part,'summary',names[k]+(d?' · 最佳 '+d.best+' 碼 · 聯集 '+d.pool+' 碼':' · 查看 8 組'));
   add(part,'p','涵蓋 '+x.counts[k].toLocaleString()+' 種'+(k==='original'?'':' · 與原版重合 '+g.filter(t=>groups.original.some(b=>key(b)===key(t))).length+' 組'),'fine');
   if(d)add(part,'p',d.kind+' · 漏選 '+(d.missing.map(pad).join(' ')||'無'),'fine');
   g.forEach((t,j)=>{
    const row=add(part,'div','','fourRow');add(row,'small',String(j+1));
    for(const n of t.n)add(row,'span',pad(n),actual?.n.includes(n)?'fourHit':'');
    if(id==='super638')add(row,'b','+'+pad(t.second),actual?.second===t.second?'fourHit':'');
    if(d)add(row,'small',d.hits[j]+'碼'+(id==='lotto649'&&t.n.includes(actual.second)?'+特':''));
   });
  }
  const note=add(box,'details','');add(note,'summary','H｜逐號查看原版淘汰紀錄');
  for(const t of trace){
   const uses=groups.original.filter(v=>v.n.includes(t.n)).length;
   add(note,'p',pad(t.n)+' · 第 '+t.rank+' 名 · 評分 '+t.tried+' 次 · 入選 '+uses+' 組'+(!uses&&t.tried?' · 最小落差 '+t.gap+' 分':'')+(t.weak?' · 最大負向特徵 '+t.weak:''),'fine');
  }
  if(!actual)continue;
  const out=add(box,'p','核對候選檔中…','fourDiagnosis');
  async function check(){
   if(!box.open||out.dataset.busy)return;
   out.dataset.busy='1';
   try{
    const res=await fetch('data/daily-auto/rank130/'+r.recordId+'.json',{cache:'no-store'});
    if(!res.ok)throw Error();
    const bytes=await res.arrayBuffer(),hash=await crypto.subtle.digest('SHA-256',bytes);
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==r.digest)throw Error();
    const a=window.rank130.audit(item,JSON.parse(new TextDecoder().decode(bytes)));
    const four=a.hits.filter(t=>t.hit>=4),picked=diagnose(groups.original,actual).four;
    out.textContent='原候選中四碼以上 '+new Set(four.map(t=>t.n.join())).size+' 組（去重） · 原版入選 '+picked+' 組。'+(picked?'已達標。':four.length?'候選有四碼，原版排序未選中。':'候選未找到四碼。');
   }catch{out.textContent='候選檔尚未通過核對，搜尋與排序診斷待補。';delete out.dataset.busy}
  }
  box.ontoggle=check;check();
 }
}
if(typeof window!=='undefined')window.search131=show;
if(typeof module!=='undefined')module.exports={inspect,show};
})();
