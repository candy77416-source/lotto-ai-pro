(()=>{
const labels={daily539:'今彩539',lotto649:'大樂透',super638:'威力彩'};
const methods={layout:'四碼重排',base:'原版',random:'隨機換號',mild:'短期熱度減半'};
const pad=n=>String(n).padStart(2,'0');
const stamp=t=>new Date(Date.parse(t)+28800000).toISOString().slice(11,16);
function add(p,tag,s,cls=''){
 const n=document.createElement(tag);n.textContent=s;n.className=cls;p.append(n);return n;
}
let active;
function render(h){
 const el=document.getElementById('fourBody');
 el.replaceChildren();
 const rows=(h.four||[]).slice().sort((a,b)=>b.day.localeCompare(a.day));
 if(!rows.length){add(el,'p','尚未讀到四碼紀錄，請按更新。');return}
 active??=rows[0].id;
 const tabs=add(el,'div','','ringTabs');
 for(const [id,label] of Object.entries(labels)){
  const btn=add(tabs,'button',label,id===active?'':'secondary');
  btn.type='button';btn.onclick=()=>{active=id;render(h)};
 }
 const list=rows.filter(x=>x.id===active);
 if(!list.length){add(el,'p','尚無事前鎖定紀錄，等下次開獎日。','fine');return}
 const counts={base:0,layout:0,random:0,mild:0};
 let valid=0;
 for(const [i,r] of list.entries()){
  const base=h.records.find(x=>x.id===r.recordId);
  const a=h.arena.find(x=>x.day===r.day&&x.id===r.id);
  if(!base||!a)continue;
  const conflict=a.review||base.review||base.result?.verificationStatus==='conflict';
  const actual=!conflict&&a.actual;
  const groups={base:base.groups,...r.sets};
  if(actual){
   valid++;
   for(const k of Object.keys(methods))if(groups[k].some(t=>t.n.filter(x=>actual.n.includes(x)).length>=4))counts[k]++;
  }
  if(i>=10)continue;
  const box=i?add(el,'details',''):el;
  const status=conflict?'核對中，暫不計分':actual?'已核對 · '+a.source:'待開獎或核對';
  add(box,i?'summary':'strong',r.day+'　'+status);
  add(box,'p','台灣時間 · 原版 '+stamp(base.generatedAt)+' ／ 新版 '+stamp(r.savedAt)+(r.disjoint?' · 重排已達四碼覆蓋上限':' · 重排仍有重疊'),'fine');
  for(const [key,name] of Object.entries(methods)){
   const g=groups[key],det=add(box,'details','');
   det.open=i===0&&key==='layout';
   const same=key!=='base'&&JSON.stringify(g)===JSON.stringify(base.groups);
   const hits=actual&&g.map(t=>t.n.filter(x=>actual.n.includes(x)).length);
   const best=actual&&Math.max(...hits);
   const pool=actual&&actual.n.filter(n=>g.some(t=>t.n.includes(n))).length;
   add(det,'summary',name+' · 8 組'+(same?'（與原版相同）':'')+(actual?'　最佳 '+best+' 碼':''));
   if(actual)add(det,'p','八組合計涵蓋 '+pool+' 個不同主號 · '+(best>=4?'單組達四碼以上':pool<4?'八組選入不足四碼':'選到至少四碼，分散在不同組'),'fine');
   for(const [j,t] of g.entries()){
    const row=add(det,'div','','fourRow');
    add(row,'small',pad(j+1));
    for(const n of t.n)add(row,'span',pad(n),actual&&actual.n.includes(n)?'fourHit':'');
    if(active==='super638')add(row,'b','＋'+pad(t.second),actual&&actual.second===t.second?'fourHit':'');
    if(actual)add(row,'small',hits[j]+'中');
   }
  }
 }
 add(el,'p','單組至少四個主號 · 同期已核對 '+valid+' 期'+(valid?'｜'+Object.keys(methods).map(k=>methods[k]+' '+counts[k]+' 期').join('、'):'，尚無可比較成績。'),'fine');
}
window.renderFour=render;
})();
