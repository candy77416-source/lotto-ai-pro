// Ten previous draws only. Three experimental portfolios, not estimated probabilities.
function threeModes(id,day,rows){
 const [max,k]={daily539:[39,5],lotto649:[49,6],super638:[38,6]}[id];
 const h=rows.filter(r=>r.date<day).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
 if(h.length!==10||new Set(h.map(r=>r.date)).size!==10||h.some(r=>r.n.length!==k||new Set(r.n).size!==k||r.n.some(n=>!Number.isInteger(n)||n<1||n>max)))throw Error('需要完整十期主號');
 const all=new Set(), groups=[];
 for(let mode=0;mode<3;mode++){
  let seed=12345;
  for(const c of id+day+mode)seed=Math.imul(seed^c.charCodeAt(0),16777619);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const used=Array(max+1).fill(0),out=[];
  const weights=used.map((_,n)=>h.reduce((s,r,i)=>s+(r.n.includes(n)?(i<3?3:i<5?2:1):0),0));
  for(let i=0;i<8;i++){
   let best,high=-Infinity;
   for(let j=0;j<900;j++){
    let set=new Set();while(set.size<k)set.add(1+Math.floor(random()*max));
    const a=[...set].sort((x,y)=>x-y);
    if(all.has(a.join())||k===6&&a.every(n=>n%2===a[0]%2))continue;
    const repeats=a.reduce((s,n)=>s+used[n]**2,0);
    const overlap=out.reduce((s,r)=>s+Math.max(0,r.n.filter(n=>set.has(n)).length-1)**2,0);
    const heat=a.reduce((s,n)=>s+weights[n],0);
    const pairs=h.reduce((s,r)=>{const c=r.n.filter(n=>set.has(n)).length;return s+c*(c-1)/2},0);
    const score=[heat*.05-4*repeats-2*overlap,pairs*.32+heat*.08-1.1*repeats-overlap,heat*.35-.7*repeats-.8*overlap][mode];
    if(score>high){best=a;high=score}
   }
   if(!best)throw Error('找不到相異組合');
   all.add(best.join());best.forEach(n=>used[n]++);
   out.push({n:best,second:id==='super638'?1+(i*3+mode+Number(day.slice(-2)))%8:null});
  }
  groups.push(out);
 }
 return {id,day,asOf:h[0].date,groups};
}
if(typeof module!=='undefined')module.exports=threeModes;

if(typeof document!=='undefined'){
 const prefix='lotto_t10_v1_';
 function drawModes(){
  const panel=$('modeResults');panel.replaceChildren();
  const line=(parent,msg,tag='p')=>{let e=document.createElement(tag);e.textContent=msg;parent.append(e);return e};
  try{
   const keys=Object.keys(localStorage).filter(k=>k.startsWith(prefix+game+'_')).sort().reverse();
   for(const key of keys){
    const rec=JSON.parse(localStorage.getItem(key)),actual=db[game]?.rows.find(r=>r.date===rec.day);
    if(rec.id!==game||!targetValid(rec.day,new Date(rec.savedAt)))continue;
    const box=line(panel,'','details');box.open=key===keys[0];
    line(box,G[game].name+' · '+rec.day+' · '+(actual?'已比對':'待開獎'),'summary');
    line(box,'主號資料截至 '+rec.asOf+'｜本機紀錄');
    if(actual)line(box,'開獎 '+actual.n.map(pad).join(' ')+(actual.second!=null?' ＋ '+pad(actual.second):''));
    rec.groups.forEach((g,i)=>{
     const block=line(box,'','details'),hit=actual?labHit(g,actual,game):null;
     line(block,['A 至少四碼｜分散','B 至少五碼｜配對','C 主號全中｜近期頻率'][i]+(hit?' · 最佳 '+hit.best+' 碼，4+ '+g.filter(x=>intersection(x.n,actual.n).length>=4).length+' 組，5+ '+g.filter(x=>intersection(x.n,actual.n).length>=5).length+' 組'+(hit.jack?' · 同組達頭獎條件':''):''),'summary');
     g.forEach((x,j)=>line(block,(j+1)+' · '+x.n.map(pad).join(' ')+(x.second?' ＋ '+pad(x.second):'')+(actual?' ／中 '+intersection(x.n,actual.n)+' 碼'+(game==='super638'&&x.second===actual.second?' ＋第二區':game==='lotto649'&&x.n.includes(actual.second)?' ＋特別號':''):'')));
    });
   }
  }catch(e){line(panel,'無法讀取比較紀錄，請保留原始資料。')}
 }
 $('modeRun').onclick=()=>{
  try{
   const day=$('targetDate').value,key=prefix+game+'_'+day,rows=db[game]?.rows;
   if(localStorage.getItem(key)){drawModes();text('modeStatus','已保留原紀錄，請展開日期查看。');return}
   if(loading||!rows?.length||rows.at(-1).date>=day||!targetValid(day,new Date()))throw Error('請確認已載入資料及未開獎日期');
   const next=threeModes(game,day,rows);next.savedAt=new Date().toISOString();
   if(!targetValid(day,new Date(next.savedAt)))throw Error('已超過截止時間');
   const data=JSON.stringify(next);localStorage.setItem(key,data);
   if(localStorage.getItem(key)!==data)throw Error('未能確認寫入');
   text('modeStatus','本機已存 '+day+' 三種模式各八組。');drawModes()
  }catch(e){text('modeStatus','未確認儲存成功。'+e.message)}
 };
 window.refreshModes=drawModes;drawModes();
}
