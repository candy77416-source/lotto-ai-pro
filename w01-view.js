(()=>{
'use strict';
const tags=['100','075','050','025','000','RND'];
const label=t=>t==='RND'?'隨機':Number(t)+'%';
const nums=a=>a.map(n=>String(n).padStart(2,'0')).join('、')||'無';
const add=(p,t,s='')=>{const e=document.createElement(t);e.textContent=s;p.append(e);return e};
function fold(p,title){const d=add(p,'details');add(d,'summary',title);return d}
function week(day){
 const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 return d.toISOString().slice(0,10);
}
// Two-sided exact paired sign test. Only discordant draws carry information.
function verdict(rows,t,c){
 if(t===c)return '基準';
 const {alpha,tests,horizon}=rows[0]?.rules||{};
 if(!horizon||rows.length!==horizon)return '證據不足';
 let win=0,loss=0;
 for(const {report:{arms:a}} of rows){
  if(a[t].hit!==a[c].hit)a[t].hit?win++:loss++;
 }
 const n=win+loss;
 let term=2**(-n),tail=term;
 for(let j=1;j<=Math.min(win,loss);j++){term*=(n-j+1)/j;tail+=term}
 if(2*tail>alpha/tests)return '證據不足';
 return win>loss?(c==='RND'?'有效':'優於原版'):(c==='RND'?'明顯劣於隨機':'劣於原版');
}
function summary(p,rows,final=false){
 const tbl=add(p,'table'),h=add(tbl,'tr');
 for(const x of ['權重','中 ≥4 期數',...(final?['比隨機','比原版']:[])])add(h,'th',x);
 for(const t of tags){
  const tr=add(tbl,'tr');add(tr,'td',label(t));
  add(tr,'td',rows.filter(r=>r.report.arms[t].hit).length+' / '+rows.length);
  if(final){
   add(tr,'td',verdict(rows,t,'RND'));add(tr,'td',t==='RND'?'—':verdict(rows,t,'100'));
  }
 }
 if(rows[0]?.second)add(p,'p','第二區獨立統計，共命中 '+rows.reduce((s,r)=>s+r.report.second.filter(Boolean).length,0)+' / '+8*rows.length+' 組。六版共用相同配置，不參與主號判定。');
}
function shape(p,r){
 const {shape:s,actual:a}=r.report;
 add(p,'p','主號 '+nums(a.n)+(a.second?' ｜ '+(r.second?'第二區 ':'特別號 ')+nums([a.second]):''));
 add(p,'p',s.odd+' 單 '+(a.n.length-s.odd)+' 雙，留 '+s.repeat+' 碼。依主號順序，距離最近前期號碼各為 '+s.distances.join('、'));
 add(p,'p',s.intervals.map((g,i)=>r.previous[i]+'～'+r.previous[i+1]+' 之間 '+nums(g)).join(' ｜ ')+' ｜ 外圍 '+nums(s.outside));
}
function daily(p,r){
 add(p,'p',r.version+' ｜ 台灣時間 '+new Date(r.savedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+' 封存');
 add(p,'p','前期 '+nums(r.previous));
 if(r.report)shape(p,r);else add(p,'p','待開獎或待核驗，暫不計分。');
 for(const t of tags){
  const a=r.report?.arms[t],d=fold(p,'W01-'+t+' · '+label(t)+(a?' ｜ 最高中 '+Math.max(...a.matches)+' 主號':''));
  r.sets[t].forEach((g,i)=>add(d,'p',(i+1)+'　'+nums(g)+(r.second?' ＋ '+r.second[i]:'')+(a?' ｜ 中 '+a.matches[i]+(a.special?.[i]?' ＋特別號':'')+(r.report.second?.[i]?' ＋第二區':'') :'')));
  if(!a)continue;
  if(!a.miss.length)add(d,'p','八組已涵蓋全部主號。');
  for(const {n,generated,closest:c} of a.miss){
   add(d,'strong',nums([n])+' 漏選 ｜ 合法候選出現 '+generated+' 次');
   if(!c){add(d,'p',generated?'無可選組合':'未進入合法候選池');continue}
   add(d,'p','最接近入選的是第 '+c.round+' 輪第 '+c.best.rank+' 名 '+nums(c.best.a)+'。該輪選入 '+nums(c.top.a)+'。');
   const diff=k=>(c.top[k]-c.best[k]).toFixed(4);
   add(d,'p',t==='RND'?'依固定隨機順序挑選，未使用評分。':'入選組減落選組，單號 '+diff('single')+'、兩碼 '+diff('pair')+'、三碼 '+diff('triple')+'、重疊扣分影響 '+(-diff('penalty')).toFixed(4)+'。總分差 '+c.gap.toFixed(4)+(c.gap===0?'，同分依生成順序。':'。'));
  }
 }
 const link=add(p,'a','查看逐輪封存明細');link.href='data/daily-auto/rank130/w01/'+r.id+'.json';
}
function show(p,rows){
 const done=rows.filter(x=>x.report);
 add(p,'p','每期任一組中至少四個主號計一次。固定 1,000 期後只判定一次，27 項比較合計顯著水準 5%。不自動更換公式。');
 summary(p,done,true);
 for(const [name,key] of [['每週（週一起）',week],['每月',d=>d.slice(0,7)]]){
  const d=fold(p,name+'統計');
  if(!done.length)add(d,'p','尚無核驗期數');
  for(const k of new Set(done.map(r=>key(r.day)))){
   const part=done.filter(r=>key(r.day)===k),box=fold(d,k+' · '+part.length+' 期');
   summary(box,part);
   const shapes=part.map(r=>r.report.shape);
   add(box,'p','依期序列出單號數 '+shapes.map(s=>s.odd).join('、')+'。留號數 '+shapes.map(s=>s.repeat).join('、')+'。');
   const dist=shapes.flatMap(s=>s.distances);
   add(box,'p','距前期 1～4 的主號 '+dist.filter(n=>n>0&&n<=4).length+' / '+dist.length+'，落在前期相鄰號之間 '+shapes.flatMap(s=>s.intervals.flat()).length+' / '+dist.length+'。');
  }
 }
 const select=add(p,'select');select.setAttribute('aria-label','研究日期');
 rows.forEach((r,i)=>add(select,'option',r.day+(r.report?' 已核驗':' 待核驗')).value=i);
 const body=add(p,'div');select.onchange=()=>{body.replaceChildren();daily(body,rows[select.selectedIndex])};select.onchange();
}
function render(h,status){
 const p=document.getElementById('w01body');p.replaceChildren();
 const base=new Map(h.records.map(x=>[x.id,x])),refs=new Map((h.v14||[]).map(x=>[x.id,x]));
 for(const [game,name] of Object.entries({daily539:'今彩539',lotto649:'大樂透',super638:'威力彩'})){
  const seen=new Set(),rows=[];
  for(const r of h.w01||[]){
   if(r.game!==game)continue;
   const b=base.get(r.id),v=refs.get(r.id);
   if(!b||!v||v.digest!==r.source||h.review?.[r.id]||r.version!=='W01.1'||r.day<'2026-12-31'||
    r.id!==game+'-'+r.day||seen.has(r.id)||!(Date.parse(r.savedAt)>=Date.parse(v.savedAt)&&Date.parse(r.savedAt)<Date.parse(r.day+'T07:40:00+08:00'))||
    JSON.stringify(r.sets['100'])!==JSON.stringify(b.groups.map(g=>g.n)))continue;
   seen.add(r.id);
   const ok=r.report&&['official','matched'].includes(status(b))&&JSON.stringify(b.result.actual)===JSON.stringify(r.report.actual);
   rows.push(ok?r:{...r,report:null});
  }
  const d=fold(p,name+' · '+rows.length+' 期封存');
  if(!rows.length)add(d,'p','等待首筆合格封存，舊期不回填。');
  for(const code of new Set(rows.map(r=>r.code)))show(d,rows.filter(r=>r.code===code).sort((a,b)=>a.day.localeCompare(b.day)).reverse());
 }
}
if(typeof window!=='undefined')window.renderW01=render;
if(typeof module!=='undefined')module.exports={verdict,week};
})();
