(()=>{
'use strict';
const names={A:'原版',B:'調整首球權重',C:'整體挑組',D:'調整權重＋整體挑組',E:'完全隨機',F:'原版同排法換號'};
const keys=Object.keys(names),pad=n=>String(n).padStart(2,'0'),fmt=x=>x.toFixed(4);
const hits=(a,w)=>a.filter(x=>w.includes(x)).length;
const games={daily539:['今彩539',5,39,1368],lotto649:['大樂透',6,49,110432],super638:['威力彩',6,38,61064]};
const legal=(a,size,max)=>Array.isArray(a)&&a.length===size&&a.every((n,i)=>Number.isInteger(n)&&n>0&&n<=max&&(!i||n>a[i-1]));
const powerOK=(a)=>Number.isInteger(a)&&a>=1&&a<=8;
const add=(p,t,s='',c='')=>{let e=document.createElement(t);e.textContent=s;e.className=c;p.append(e);return e};
function fold(p,title){const d=add(p,'details');add(d,'summary',title);return d}
function valid(r,b,id){
 const [,size,max,limit]=games[id];
 const power=id==='super638';
 return b&&!b.review&&!r.review&&((r.version==='14.0.1'&&id==='daily539')||(r.version==='14.0.2'&&r.game===id))&&
 r.id===id+'-'+r.day&&/^\d{4}-\d\d-\d\d$/.test(r.day)&&r.day>='2026-12-30'&&
 b.game===id&&b.targetDate===r.day&&b.sourceHash===r.sourceHash&&b.runId===r.runId&&
 Date.parse(r.savedAt)>=Date.parse(b.generatedAt)&&Date.parse(r.savedAt)<Date.parse(r.day+'T07:40:00+08:00')&&
 /^[a-f0-9]{64}$/.test(r.digest)&&r.ranks?.length===max&&
 keys.every(k=>r.sets?.[k]?.length===8&&r.sets[k].every(a=>legal(a,size,max))&&new Set(r.sets[k].map(a=>a.join())).size===8&&
 Number.isInteger(r.counts?.[k])&&r.counts[k]>0&&r.counts[k]<=limit)&&
 r.counts.A===r.counts.F&&r.counts.C===limit&&r.counts.D===limit&&
 JSON.stringify(r.sets.A)===JSON.stringify(b.groups.map(t=>t.n))&&
 (!power||(r.second?.length===8&&new Set(r.second).size===8&&r.second.every((n,i)=>powerOK(n)&&b.groups[i].second===n)));
}
async function detail(r){
 const path='data/daily-auto/rank130/v14/'+r.id+'.json';
 for(const url of [path,'https://raw.githubusercontent.com/candy77416-source/lotto-ai-pro/main/'+path]){
  try{
   const res=await fetch(url,{cache:'no-store',signal:globalThis.AbortSignal?.timeout?.(10000)});
   if(!res.ok)continue;
   const buf=await res.arrayBuffer(),raw=await crypto.subtle.digest('SHA-256',buf);
   if([...new Uint8Array(raw)].map(b=>b.toString(16).padStart(2,'0')).join('')!==r.digest)continue;
   const data=JSON.parse(new TextDecoder().decode(buf));
   if(data.id===r.id&&JSON.stringify(data.second)===JSON.stringify(r.second)&&JSON.stringify(data.sets)===JSON.stringify(r.sets))return data;
  }catch{}
 }
 throw Error('明細仍在同步或驗證失敗，請稍後再試。');
}
function trace(box,r,w,rows,data){
 const {rounds,scores,delta,terms,n}=data;
 const sorted=rounds.map(t=>t.slice().sort((a,b)=>b[1]-a[1]));
 add(box,'p','首球轉移可比較 '+n+' 次，B、D 保留 '+(100*n/(n+10)).toFixed(1)+'% 的加扣分。','fine');
 if(data.support){
  const u=data.support;
  add(box,'p','可用歷史轉移 '+u.available+' 次，匹配中有球序核實紀錄 '+u.verified+' 次。前期首球'+(u.referenceVerified?'有核實紀錄。':'缺少核實紀錄。'),'fine');
 }
 if(w){
  const pool=new Set(sorted.flat().filter(t=>hits(t[0],w)>=4).map(t=>t[0].join()));
  add(box,'p','候選中四碼以上共 '+pool.size+' 種，原版入選 '+r.sets.A.filter(a=>hits(a,w)>=4).length+' 組。');
 }
 const sel=add(box,'select');sel.setAttribute('aria-label','追查原版單號');
 for(let i=1;i<=scores.length;i++)sel.add(new Option(pad(i)+' · 第 '+r.ranks[i-1]+' 名'+(w?.includes(i)?' · 獎號':''),i));
 const out=add(box,'div');
 sel.value=String(w?.find(x=>!r.sets.A.flat().includes(x))||1);
 sel.onchange=()=>{
  out.replaceChildren();
  const num=+sel.value,i=num-1,times=r.sets.A.filter(a=>a.includes(num)).length;
  const rowsWith=sorted.map(t=>t.filter(z=>z[0].includes(num)).length);
  add(out,'p','候選出現 '+rowsWith.reduce((a,b)=>a+b,0)+' 次，原版入選 '+times+' 組。單號分 '+fmt(scores[i])+'，調整後 '+fmt(scores[i]+delta[i])+'。','fourDiagnosis');
  const past=rows.filter(x=>x.r.day<=r.day);
  add(out,'p','單號平均排名（只看 V14 封存）','fine');
  for(const k of [10,30,100]){
   const a=past.slice(-k);
   add(out,'div','近 '+k+' 期 · 有 '+a.length+' 期，平均第 '+(a.reduce((s,x)=>s+x.r.ranks[i],0)/a.length).toFixed(1)+' 名','fine');
  }
  const panel=fold(out,'查看單號加扣分');
  for(const t of terms.slice().sort((a,b)=>Math.abs(b.values[i])-Math.abs(a.values[i])))
   add(panel,'div',t.name+'　'+fmt(t.values[i])+'　權重估計 '+t.count+' 期');
  if(data.viaModel)add(panel,'p','其中首球經邏輯迴歸的貢獻 '+fmt(data.viaModel[i])+'，已計入迴歸項。','fine');
  if(times)return;
  const list=sorted.flatMap((t,j)=>{
   const rank=t.findIndex(x=>x[0].includes(num));if(rank<0)return [];
   const top=t[0],c=t[rank],gap=top[1]-c[1],single=top[2]-c[2],pen=c[3]-top[3];
   return [{j,rank,c,gap,single,pen,pair:gap-single-pen}];
  }).sort((x,y)=>x.gap-y.gap);
  if(!list.length){add(out,'p','各輪有效候選都沒有這個號碼。');return}
  const {j,rank,c,gap,single,pen,pair}=list[0];
  add(out,'p','最接近入選的是第 '+(j+1)+' 輪第 '+(rank+1)+' 名，'+c[0].map(pad).join('、')+'。');
  add(out,'p',gap===0?'與第一名同分，原版按生成順序選出。':pen>0&&pen>=gap?'與前面已選組合重疊，扣分後落選。':'扣除重疊影響前，組合評分已落後。');
  add(out,'div','與首名相差 '+fmt(gap)+' 分。單號 '+fmt(single)+'、搭配 '+fmt(pair)+'、重疊扣分差 '+fmt(pen)+'。正值代表落後，負值代表領先。','fine');
 };
 sel.onchange();
}
window.renderV14=(h,status)=>{
 const host=document.getElementById('v14body');
 const previous=host.querySelector('select')?.value,prior=host.querySelector('[aria-label="選擇研究日期"]')?.value;
 host.replaceChildren();
 const game=add(host,'select');game.setAttribute('aria-label','選擇研究彩種');
 for(const [id,[title]] of Object.entries(games))game.add(new Option(title,id));
 game.value=Object.hasOwn(games,previous)?previous:'daily539';
 const root=add(host,'div');
 game.onchange=()=>draw(root,game.value,h,status,game.value===previous?prior:null);
 game.onchange();
};
function draw(root,id,h,status,prior){
 root.replaceChildren();
 const [title,size,max]=games[id],power=id==='super638',lotto=id==='lotto649';
 const rows=[],records=new Map(h.records.map(b=>[b.id,b])),src=(h.v14||[]).filter(x=>x?.id?.startsWith(id+'-'));
 for(const r of src){
  const b=records.get(r.id);
  if(!valid(r,b,id)||h.review?.[r.id]||src.filter(t=>t.id===r.id).length!==1)continue;
  const actual=b.result?.actual,extra=actual?.second;
  const validExtra=power?powerOK(extra):!lotto||(Number.isInteger(extra)&&extra>=1&&extra<=49&&!actual?.n?.includes(extra));
  const w=['official','matched'].includes(status(b))&&actual?.date===r.day&&legal(actual.n,size,max)&&validExtra?actual.n:null;
  rows.push({r,w,extra});
 }
 rows.sort((l,r)=>l.r.day.localeCompare(r.r.day));
 if(rows.length!==src.length)add(root,'p','部分紀錄待複核，已排除。');
 if(!rows.length){
  add(root,'p',title+' · 等待首期封存。從 12/30 起只收當天有開獎、07:40 前完成運算的新期別。','fourDiagnosis');
  return;
 }
 const done=rows.filter(x=>x.w);
 add(root,'strong',title+' · 已核對 '+done.length+' 期 · 待核對 '+(rows.length-done.length)+' 期');
 const t=add(root,'table');
 const line=(a,k='td')=>{const tr=add(t,'tr');a.forEach(x=>add(tr,k,x))};
 line(['方法','≥4碼','≥3碼',...(size===6?['≥5碼']:[]),'頭獎','涵蓋'],'th');
 for(const k of keys){
  const top=done.map(({r,w})=>Math.max(...r.sets[k].map(a=>hits(a,w))));
  const avg=done.reduce((s,{r,w})=>s+hits(w,r.sets[k].flat()),0);
  const full=done.filter(({r,w,extra})=>r.sets[k].some((a,i)=>hits(a,w)===size&&(!power||r.second[i]===extra))).length;
  line([k,...(size===6?[4,3,5]:[4,3]).map(n=>done.length?top.filter(v=>v>=n).length:'—'),done.length?full:'—',done.length?(avg/done.length).toFixed(2):'—']);
 }
 add(root,'p','命中門檻按主號計算，每期只記一次，涵蓋指八組平均選到幾個不同主號。'+(power?'頭獎須同組命中第一區六碼和第二區。':lotto?'特別號另標，不計入主號。':''),'fine');
 if(power){
  const f=fold(root,'第二區配對成績');
  for(const k of keys){
   const same=done.map(({r,w,extra})=>hits(r.sets[k][r.second.indexOf(extra)],w));
   add(f,'div',k+' · 第一區全中 '+done.filter(({r,w})=>r.sets[k].some(a=>hits(a,w)===6)).length+' 期，四碼以上且同組中第二區 '+same.filter(n=>n>=4).length+' 期');
  }
 }
 const sel=add(root,'select');sel.setAttribute('aria-label','選擇研究日期');
 for(const {r} of rows.slice().reverse())sel.add(new Option(r.day,r.day));
 if(rows.some(x=>x.r.day===prior))sel.value=prior;
 const body=add(root,'div');
 sel.onchange=()=>{
  body.replaceChildren();
  const {r,w,extra}=rows.find(x=>x.r.day===sel.value);
  const at=new Date(Date.parse(r.savedAt)+28800000).toISOString().slice(11,19);
  const label=power?' · 第二區 ':lotto?' · 特別號 ':'';
  add(body,'p',at+' 完成運算 · '+(w?'獎號 '+w.map(pad).join('、')+(label?label+pad(extra):''):'等待獎號核對'),'fine');
  if(power)add(body,'p','六種方法沿用原版各組第二區，藍框為第二區。','fine');
  for(const k of keys){
   const g=r.sets[k],b=fold(body,k+'　'+names[k]+(w?' · 最高 '+Math.max(...g.map(a=>hits(a,w)))+' 碼':' · 8 組'));
   add(b,'p','主號四碼以上涵蓋 '+r.counts[k].toLocaleString('zh-TW')+' 種可能開獎結果。','fine');
   if(w){
    const miss=w.filter(n=>!g.flat().includes(n));
    add(b,'p','漏選 '+(miss.map(pad).join('、')||'無')+(size-miss.length>=4&&g.every(a=>hits(a,w)<4)?' · 獎號分散在不同組':''));
    if(power){
     const j=r.second.indexOf(extra);
     add(b,'p','第 '+(j+1)+' 組中第二區，同組中 '+hits(g[j],w)+' 個主號。');
    }
    if(lotto)add(b,'p','綠框為特別號，黃底為主號。','fine');
   }
   g.forEach((a,i)=>{
    const el=add(b,'div','','fourRow');add(el,'small',i+1);
    a.forEach(x=>add(el,'span',pad(x),w?.includes(x)?'fourHit':lotto&&w&&x===extra?'bonus14':''));
    if(power)add(el,'span',pad(r.second[i]),'zone14'+(w&&extra===r.second[i]?' fourHit':''));
   });
  }
  const btn=add(body,'button','查原版單號與落選原因'),box=add(body,'div');
  btn.onclick=async()=>{btn.disabled=true;box.textContent='核對候選檔…';try{const data=await detail(r);box.replaceChildren();trace(box,r,w,rows,data);btn.hidden=true}catch(e){box.textContent=e.message;btn.disabled=false}};
 };
 sel.onchange();
}
})();
