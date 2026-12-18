// Public cloud history. Never access or replace private browser selections.
function renderT10(){
 const today=taipeiDay(new Date()),list=dailyHistory?.t10;
 const add=(el,tag,msg,cls='')=>{const n=document.createElement(tag);n.textContent=msg;n.className=cls;el.append(n);return n};
 for(const root of document.querySelectorAll('[data-t10]')){
  const home=root.dataset.t10==='home';
  const expanded=new Map(Array.from(root.querySelectorAll('details'),d=>[d.dataset.key,d.open]));
  root.replaceChildren();
  if(!Array.isArray(list)||!list.length){add(root,'p','尚未讀到 24 組雲端紀錄，請按上方更新。');continue}
  const order=p=>p.day===today?0:p.day>today?1:2;
  const rows=list.slice().sort((a,b)=>order(a)-order(b)||(a.day>today?a.day.localeCompare(b.day):b.day.localeCompare(a.day))||a.id.localeCompare(b.id));
  if(home&&!rows.some(p=>p.day===today))add(root,'p','目前沒有今天的 24 組紀錄，以下依開獎日期列出。','fine');
  const shown=new Set();
  for(const p of rows){
   const id=p.id,g=G[id],key=id+p.day;
   if(!g||home&&shown.has(id))continue;
   if(p.groups?.length!==3||!p.groups.every(m=>m.length===8)||new Set(p.groups.flat().map(x=>x.n.join())).size!==24){add(root,'p',g.name+' 組合不完整，暫停顯示');continue}
   shown.add(id);
   const d=db[id],match=d?.rows.filter(x=>x.date===p.day)||[],a=p.result?.actual,b=match[0];
   const conflict=p.review||match.length>1||d?.t10Conflict?.includes(p.day)||(a&&b&&(String(a.period)!==String(b.period)||a.n.join()!==b.n.join()||a.second!==b.second));
   const actual=conflict?null:(a||b),status=conflict?'待核對':actual?(a&&p.result.verification!=='unverified'?'已對獎':'初對，待核驗'):'待開獎資料';
   const box=add(root,'details','','cloud24');box.dataset.key=key;box.open=expanded.get(key)??(p.day===today);
   add(box,'summary',g.name+' ｜ 24 組 · '+p.day+' · '+status);
   add(box,'p','資料截至 '+p.asOf+' · '+(p.savedAt?'台灣時間 '+new Date(p.savedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+' 保存':'12/18 事前保存')+' · 前 10 期','fine');
   if(actual)add(box,'p','第 '+actual.period+' 期 ｜ '+actual.n.map(pad).join(' ')+(actual.second!=null?(id==='super638'?' 第二區 ':' 特別號 ')+pad(actual.second):''));
   const scores=p.groups.map(m=>m.map(x=>{if(!actual)return null;const hit=intersection(x.n,actual.n),extra=id==='super638'?actual.second===x.second:id==='lotto649'&&x.n.includes(actual.second);return {hit,extra,win:diagWin(id,hit,extra)}}));
   if(actual)add(box,'p',scores.map((m,i)=>'ABC'[i]+' 最佳 '+Math.max(...m.map(x=>x.hit))+' 碼').join(' ｜ '));
   p.groups.forEach((m,i)=>{
    const label=['A 至少四碼 · 分散','B 至少五碼 · 配對','C 主號全中 · 近期頻率'][i];
    add(box,'h3',label+' ｜ 8 組');
    if(actual)add(box,'p','中 4 碼以上 '+scores[i].filter(x=>x.hit>=4).length+' 組 · 中 5 碼以上 '+scores[i].filter(x=>x.hit>=5).length+' 組 · 符合一般獎項 '+scores[i].filter(x=>x.win).length+' 組','fine');
    m.forEach((x,j)=>{
     const line=add(box,'div','','ticket24');add(line,'small',pad(i*8+j+1));
     for(const n of x.n)add(line,'span',pad(n),actual?.n.includes(n)?'hit24':id==='lotto649'&&actual?.second===n?'bonus24':'');
     if(id==='super638')add(line,'span','+'+pad(x.second),actual?.second===x.second?'bonus24':'');
     const q=scores[i][j];if(q)add(box,'div','中 '+q.hit+' 主號'+(q.extra?(id==='super638'?' ＋ 第二區':' ＋ 特別號'):'')+(q.hit===g.k&&(id!=='super638'||q.extra)?' · 頭獎條件':q.win?' · 符合獎項':''),'fine');
    });
   });
  }
 }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadDaily();load()}});
window.addEventListener('pageshow',e=>{if(e.persisted){loadDaily();load()}});
