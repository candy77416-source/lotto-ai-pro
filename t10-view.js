// Public cloud history. Never access or replace private browser selections.
function renderT10(){
 const today=taipeiDay(new Date()),list=[...(Array.isArray(dailyHistory?.t10)?dailyHistory.t10:[])];
 // Pre-draw T10 backup, independently reproduced from the public ten draws.
 const backup=[{"id":"daily539","day":"2026-12-28","asOf":"2026-12-26","groups":[[{"n":[6,7,12,36,38],"second":null},{"n":[4,9,16,19,34],"second":null},{"n":[14,15,27,37,39],"second":null},{"n":[22,25,26,32,35],"second":null},{"n":[8,23,24,28,30],"second":null},{"n":[2,5,11,13,20],"second":null},{"n":[3,18,21,29,31],"second":null},{"n":[1,17,22,33,36],"second":null}],[{"n":[4,6,19,27,34],"second":null},{"n":[3,7,16,36,38],"second":null},{"n":[12,15,20,24,26],"second":null},{"n":[9,11,28,35,39],"second":null},{"n":[1,7,22,25,30],"second":null},{"n":[8,14,17,32,33],"second":null},{"n":[10,13,18,21,37],"second":null},{"n":[2,5,23,25,34],"second":null}],[{"n":[6,7,16,23,34],"second":null},{"n":[6,16,19,26,36],"second":null},{"n":[7,25,27,29,30],"second":null},{"n":[11,15,34,35,36],"second":null},{"n":[4,14,22,33,38],"second":null},{"n":[3,9,12,26,32],"second":null},{"n":[17,20,30,37,38],"second":null},{"n":[8,19,25,31,39],"second":null}]],"savedAt":"2026-12-27T23:14:11.845Z","backup":true},{"id":"super638","day":"2026-12-28","asOf":"2026-12-24","groups":[[{"n":[5,18,20,25,29,31],"second":5},{"n":[2,13,14,19,22,32],"second":8},{"n":[3,8,9,10,15,28],"second":3},{"n":[7,21,24,30,37,38],"second":6},{"n":[11,12,16,23,27,36],"second":1},{"n":[1,8,25,26,34,35],"second":4},{"n":[4,6,9,18,19,33],"second":7},{"n":[5,15,17,22,33,36],"second":2}],[{"n":[13,15,18,19,24,25],"second":6},{"n":[2,5,14,16,29,35],"second":1},{"n":[8,9,12,20,23,28],"second":4},{"n":[3,5,10,17,25,37],"second":7},{"n":[4,18,21,22,26,31],"second":2},{"n":[7,15,20,30,36,38],"second":5},{"n":[6,13,14,31,32,34],"second":8},{"n":[2,8,24,26,27,29],"second":3}],[{"n":[2,5,8,20,24,31],"second":7},{"n":[7,13,14,15,19,24],"second":2},{"n":[8,9,18,19,26,38],"second":5},{"n":[3,5,22,29,30,32],"second":8},{"n":[10,12,15,18,23,28],"second":3},{"n":[6,13,20,25,29,36],"second":6},{"n":[14,31,33,34,35,37],"second":1},{"n":[1,2,9,11,27,37],"second":4}]],"savedAt":"2026-12-27T23:14:11.845Z","backup":true}];
 for(const p of backup){
  const i=list.findIndex(q=>q.id===p.id&&q.day===p.day);
  if(i<0)list.push(p);
  else if(JSON.stringify(list[i].groups)!==JSON.stringify(p.groups))list[i]={...p,review:true};
 }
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
   const actual=conflict?null:(a||b),status=conflict?'待核對':actual?(a&&p.result.verification!=='unverified'?'已對獎':'初對，待核驗'):'待開獎';
   const box=add(root,'details','','cloud24');box.dataset.key=key;box.open=expanded.get(key)??(p.day===today);
   add(box,'summary',g.name+' ｜ 24 組 · '+p.day+' · '+status);
   add(box,'p','資料截至 '+p.asOf+' · '+(p.savedAt?'台灣時間 '+new Date(p.savedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+' 保存':'12/18 事前保存')+' · 前 10 期','fine');
   if(actual)add(box,'p','第 '+actual.period+' 期 ｜ '+actual.n.map(pad).join(' ')+(actual.second!=null?(id==='super638'?' 第二區 ':' 特別號 ')+pad(actual.second):''));
   if(p.backup)add(box,'p',p.review?'與雲端組合不同，顯示早晨備份，暫停計分。':'開獎前備份 · 雲端紀錄尚未同步','fine');
   if(home&&p.day===today){
    const found=dailyHistory?.rank130?.some(x=>x.id===id&&x.day===p.day);
    const jump=add(box,'button',found?'查看 V13.0 四套比較':'V13.0 今日尚未讀到 · 查看歷史','secondary wide');
    jump.type='button';
    jump.onclick=()=>{
     const tab=[...document.querySelectorAll('#theoryBody button[aria-pressed]')].find(b=>b.textContent.replace(/\s/g,'')===g.name.replace(/\s/g,''));
     if(tab)tab.click();
     const el=document.querySelector('#theoryBody .v130')||document.getElementById('theoryBody');
     for(let a=el;a;a=a.parentElement)if(a.tagName==='DETAILS')a.open=true;
     el?.scrollIntoView({block:'start'});
    };
   }
   const scores=p.groups.map(m=>m.map(x=>{if(!actual)return null;const hit=intersection(x.n,actual.n),extra=id==='super638'?actual.second===x.second:id==='lotto649'&&x.n.includes(actual.second);return {hit,extra,win:diagWin(id,hit,extra)}}));
   p.groups.forEach((m,i)=>{
    const label=['A 至少四碼 · 分散','B 至少五碼 · 配對','C 主號全中 · 近期頻率'][i];
    const arm=add(box,'details','','cloud24');
    arm.dataset.key=key+'-'+i;
    arm.open=expanded.get(arm.dataset.key)??false;
    const pool=new Set(m.flatMap(x=>x.n)),missing=actual?.n.filter(n=>!pool.has(n));
    const best=actual&&Math.max(...scores[i].map(x=>x.hit));
    const head=add(arm,'summary',label+(actual?' · 最佳 '+best+' 碼，合計 '+(actual.n.length-missing.length)+' 碼':' · 查看 8 組'));
    head.style.padding='9px 0';
    if(actual)add(arm,'p','八組合計只算不同主號。漏選 '+(missing.map(pad).join('、')||'無')+'。'+(best>=4?'單組達四碼以上。':actual.n.length-missing.length>=4?'選到至少四碼，分散在不同組。':'選到不足四碼。'),'fine');
    if(actual)add(arm,'p','中 4 碼以上 '+scores[i].filter(x=>x.hit>=4).length+' 組 · 中 5 碼以上 '+scores[i].filter(x=>x.hit>=5).length+' 組 · 符合一般獎項 '+scores[i].filter(x=>x.win).length+' 組','fine');
    m.forEach((x,j)=>{
     const line=add(arm,'div','','ticket24');add(line,'small',pad(i*8+j+1));
     for(const n of x.n)add(line,'span',pad(n),actual?.n.includes(n)?'hit24':id==='lotto649'&&actual?.second===n?'bonus24':'');
     if(id==='super638')add(line,'span','+'+pad(x.second),actual?.second===x.second?'bonus24':'');
     const q=scores[i][j];if(q)add(arm,'div','中 '+q.hit+' 主號'+(q.extra?(id==='super638'?' ＋ 第二區':' ＋ 特別號'):'')+(q.hit===g.k&&(id!=='super638'||q.extra)?' · 頭獎條件':q.win?' · 符合獎項':''),'fine');
    });
   });
  }
 }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadDaily();load()}});
window.addEventListener('pageshow',e=>{if(e.persisted){loadDaily();load()}});
