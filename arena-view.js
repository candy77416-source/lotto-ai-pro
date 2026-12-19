(()=>{
 const labels={daily539:'今彩539',lotto649:'大樂透',super638:'威力彩'};
 const methods={plain:'隨機換號・分散',follow:'跨彩原號',tail:'跨彩同尾',reverse:'跨彩反向',hot3:'近 3 期熱號',hot5:'近 5 期熱號',hot10:'近 10 期熱號',cold:'近 10 期最久未開',near:'上期 ±1',ownTail:'上期同尾',vote:'三模式共識・分散',tight:'同池集中',shuffleTight:'隨機換號・集中'};
 let id='daily539',history;
 const pad=n=>String(n).padStart(2,'0');
 function score(r,k){
  const a=r.actual;
  const lines=r.sets[k].map(t=>{
   const n=t.n.filter(x=>a.n.includes(x)).length;
   const extra=r.id==='super638'?t.second===a.second:r.id==='lotto649'&&t.n.includes(a.second);
   return {n,extra,jack:n===a.n.length&&(r.id!=='super638'||extra)};
  });
  const pool=new Set(r.sets[k].flatMap(t=>t.n));
  return {lines,best:Math.max(...lines.map(l=>l.n)),total:lines.reduce((s,l)=>s+l.n,0),pool:a.n.filter(x=>pool.has(x)).length};
 }
 const add=(e,tag,value='',cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=value;e.append(n);return n};

 function show(){
  const el=document.getElementById('ringBody');el.replaceChildren();
  const tabs=add(el,'div','','ringTabs');
  for(const [key,label] of Object.entries(labels)){
   const b=add(tabs,'button',label,key===id?'':'secondary');b.type='button';b.setAttribute('aria-pressed',String(key===id));b.onclick=()=>{id=key;show()};
  }
  const rows=(history.arena||[]).filter(r=>r.id===id&&r.version===1).sort((a,b)=>b.day.localeCompare(a.day));
  const done=rows.filter(r=>r.actual&&!r.review);
  const status=history.arenaStatus;
  const dates=new Set(rows.map(r=>r.day));
  for(const t of [...(history.t10||[]),...(history.records||[])]){
   const d=t.day||t.targetDate;
   if((t.game||t.id)===id&&d>='2026-12-20'&& Date.parse(d+'T19:00:00+08:00')<=Date.now())dates.add(d);
  }
  const msg=status?.error||status?.[id];
  if(msg)add(el,'p',msg,'fine');
  if(!dates.size)add(el,'p','尚無擂台紀錄。開獎日早上讀取雲端鎖定的 8 組，過期不補號。');
  if(done.length){
   const stats=add(el,'details');add(stats,'summary','長期對照 · 已核對 '+done.length+' 期');
   add(stats,'p','勝／平／負先比最佳單組，再比 8 組合計命中。分散組對隨機分散，集中組另比兩種對照。','fine');
   for(const key of Object.keys(methods).filter(k=>!['plain','shuffleTight'].includes(k))){
    for(const ref of key==='tight'?['vote','shuffleTight']:['plain']){
     const counts=[0,0,0];
     for(const r of done){const a=score(r,key),b=score(r,ref);counts[1-Math.sign(a.best-b.best||a.total-b.total)]++}
     add(stats,'p',methods[key]+' vs '+methods[ref]+'　'+counts.join(' / '),'fine');
    }
   }
  }
  for(const [i,day] of [...dates].sort().reverse().slice(0,10).entries()){
   const r=rows.find(x=>x.day===day);
   if(!r){add(el,'p',day+'　缺檔，不列入比較');continue}
   const box=add(el,'details');box.open=i===0;
   const a=r.review?null:r.actual;
   add(box,'summary',day+'　'+(r.review?'資料衝突，暫停評分':a?'已核對 '+a.period:'已鎖定 · 待核對'));
   add(box,'p','台灣時間 '+new Date(r.savedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+' 鎖定 · 跨彩取 '+r.fromDate+' '+labels[r.from],'fine');
   const extra=id==='super638'?'第二區':'特別號';
   if(a){
    add(box,'strong',r.source+' '+a.n.map(pad).join(' ')+(a.second?' ｜'+extra+' '+pad(a.second):''));
    add(box,'p','每列依序列出最佳單組、恰中 3／4／5 碼的組數及頭獎組數。展開可看 8 組明細。','fine');
   }
   for(const [k,label] of Object.entries(methods)){
    const s=a&&score(r,k),line=add(box,'details','','ringLine');
    const title=add(line,'summary',label);
    if(s){
     const counts=[3,4,5].map(n=>s.lines.filter(l=>l.n===n).length);
     add(title,'span','最佳 '+s.best+'　'+counts.join(' / ')+'　頭獎 '+s.lines.filter(l=>l.jack).length);
     add(line,'p','合計涵蓋 '+s.pool+' 碼 · 平均 '+(s.total/8).toFixed(2)+' 碼'+(id==='daily539'?'':' · '+extra+'中 '+s.lines.filter(l=>l.extra).length+' 組'),'fine');
    }
    r.sets[k].forEach((t,j)=>add(line,'div',(j+1)+'　'+t.n.map(pad).join(' ')+(t.second?' + '+pad(t.second):'')+(s?'　中 '+s.lines[j].n+(s.lines[j].extra?' ＋'+extra:''):''),'ringTicket'));
   }
  }
 }
 window.renderArena=h=>{history=h;try{show()}catch(e){document.getElementById('ringBody').textContent='擂台資料格式待核對，請重新整理。'}};
})();