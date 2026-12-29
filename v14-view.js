(()=>{
'use strict';
const names={A:'原版',B:'調整首球權重',C:'整體挑組',D:'調整權重＋整體挑組',E:'完全隨機',F:'原版同排法換號'};
const keys=Object.keys(names),pad=n=>String(n).padStart(2,'0'),fmt=x=>x.toFixed(4);
const hits=(a,w)=>a.filter(x=>w.includes(x)).length;
const legal=a=>Array.isArray(a)&&a.length===5&&a.every((n,i)=>Number.isInteger(n)&&n>0&&n<40&&(!i||n>a[i-1]));
const add=(p,t,s='',c='')=>{let e=document.createElement(t);e.textContent=s;e.className=c;p.append(e);return e};
function fold(p,title){const d=add(p,'details');add(d,'summary',title);return d}
function valid(r,b){
 return b&&!b.review&&r.version==='14.0.1'&&r.id==='daily539-'+r.day&&r.day>='2026-12-30'&&
 b.game==='daily539'&&b.targetDate===r.day&&b.sourceHash===r.sourceHash&&b.runId===r.runId&&
 Date.parse(r.savedAt)>=Date.parse(b.generatedAt)&&Date.parse(r.savedAt)<Date.parse(r.day+'T07:40:00+08:00')&&
 /^[a-f0-9]{64}$/.test(r.digest)&&r.ranks?.length===39&&
 keys.every(k=>r.sets?.[k]?.length===8&&r.sets[k].every(legal)&&new Set(r.sets[k].map(a=>a.join())).size===8)&&
 JSON.stringify(r.sets.A)===JSON.stringify(b.groups.map(t=>t.n));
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
   if(data.id===r.id&&JSON.stringify(data.sets)===JSON.stringify(r.sets))return data;
  }catch{}
 }
 throw Error('明細仍在同步或驗證失敗，請稍後再試。');
}
function trace(box,r,w,rows,data){
 const {rounds,scores,delta,terms,n}=data;
 const sorted=rounds.map(t=>t.slice().sort((a,b)=>b[1]-a[1]));
 add(box,'p','首球轉移可比較 '+n+' 次，B、D 保留 '+(100*n/(n+10)).toFixed(1)+'% 的加扣分。','fine');
 if(w){
  const pool=new Set(sorted.flat().filter(t=>hits(t[0],w)>=4).map(t=>t[0].join()));
  add(box,'p','候選中四碼以上共 '+pool.size+' 種，原版入選 '+r.sets.A.filter(a=>hits(a,w)>=4).length+' 組。');
 }
 const sel=add(box,'select');sel.setAttribute('aria-label','追查原版單號');
 for(let i=1;i<=39;i++)sel.add(new Option(pad(i)+' · 第 '+r.ranks[i-1]+' 名'+(w?.includes(i)?' · 獎號':''),i));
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
 const root=document.getElementById('v14body'),prior=root.querySelector('select')?.value;
 root.replaceChildren();
 const rows=[],records=new Map(h.records.map(b=>[b.id,b])),src=h.v14||[];
 for(const r of src){
  const b=records.get(r.id);
  if(!valid(r,b)||h.review?.[r.id]||src.filter(t=>t.id===r.id).length!==1)continue;
  const actual=b.result?.actual;
  const w=['official','matched'].includes(status(b))&&actual?.date===r.day&&legal(actual.n)?actual.n:null;
  rows.push({r,w});
 }
 rows.sort((l,r)=>l.r.day.localeCompare(r.r.day));
 if(rows.length!==src.length)add(root,'p','部分紀錄待複核，已排除。');
 if(!rows.length){add(root,'p','等待首期封存。從 12/30 起，僅納入準時完成的新預測，不回填舊期。','fourDiagnosis');return}
 const done=rows.filter(x=>x.w);
 add(root,'strong','已核對 '+done.length+' 期 · 待核對 '+(rows.length-done.length)+' 期');
 const t=add(root,'table');
 const line=(a,k='td')=>{const tr=add(t,'tr');a.forEach(x=>add(tr,k,x))};
 line(['方法','≥4碼','≥3碼','全中','平均涵蓋'],'th');
 for(const k of keys){
  const max=done.map(({r,w})=>Math.max(...r.sets[k].map(a=>hits(a,w))));
  const avg=done.reduce((s,{r,w})=>s+hits(w,r.sets[k].flat()),0);
  line([k,...[4,3,5].map(n=>done.length?max.filter(v=>v>=n).length:'—'),done.length?(avg/done.length).toFixed(2):'—']);
 }
 add(root,'p','次數以期計。平均涵蓋指八組合計選到幾個不同獎號。','fine');
 const sel=add(root,'select');sel.setAttribute('aria-label','選擇研究日期');
 for(const {r} of rows.slice().reverse())sel.add(new Option(r.day,r.day));
 if(rows.some(x=>x.r.day===prior))sel.value=prior;
 const body=add(root,'div');
 sel.onchange=()=>{
  body.replaceChildren();
  const {r,w}=rows.find(x=>x.r.day===sel.value);
  const at=new Date(Date.parse(r.savedAt)+28800000).toISOString().slice(11,19);
  add(body,'p',at+' 完成運算 · '+(w?'獎號 '+w.map(pad).join('、'):'等待獎號核對'),'fine');
  for(const k of keys){
   const g=r.sets[k],b=fold(body,k+'　'+names[k]+(w?' · 最高 '+Math.max(...g.map(a=>hits(a,w)))+' 碼':' · 8 組'));
   add(b,'p','四碼以上涵蓋 '+r.counts[k]+' 種可能開獎結果。','fine');
   if(w){
    const miss=w.filter(n=>!g.flat().includes(n));
    add(b,'p','漏選 '+(miss.map(pad).join('、')||'無')+(miss.length<=1&&g.every(a=>hits(a,w)<4)?' · 獎號分散在不同組':''));
   }
   g.forEach((a,i)=>{const el=add(b,'div','','fourRow');add(el,'small',i+1);a.forEach(x=>add(el,'span',pad(x),w?.includes(x)?'fourHit':''))});
  }
  const btn=add(body,'button','查原版單號與落選原因'),box=add(body,'div');
  btn.onclick=async()=>{btn.disabled=true;box.textContent='核對候選檔…';try{const data=await detail(r);box.replaceChildren();trace(box,r,w,rows,data);btn.hidden=true}catch(e){box.textContent=e.message;btn.disabled=false}};
 };
 sel.onchange();
};
})();
