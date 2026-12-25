(function(){
'use strict';
const labels={original:'原版 AI',base:'比較基準',layout:'只重排',random:'只換號',both:'換號再重排',cap:'每碼最多四組',
 middle:'中段 14 碼',low:'低分 14 碼',adj:'鄰號 ±1',gap2:'間隔 2',gap10:'間隔 10',gap20:'間隔 20',gap30:'間隔 30',tail:'同尾',cross:'跨彩原號',pair:'重複配對',triple:'重複三碼'};
const pad=n=>String(n).padStart(2,'0');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const name=k=>labels[k]||(k.startsWith('r')?'隨機對照 ':'高分優先 ')+k.slice(1)+' 碼';
const freq=g=>g.flatMap(t=>t.n).sort((x,y)=>x-y).join();
const key=t=>t.n.join('-')+'/'+(t.second??'');
function inspect(h,r,utils){
 const {id,day,sets:s}=r,match=x=>x.id===id&&x.day===day;
 const b=h.records.find(x=>x.id===r.recordId&&x.game===id&&x.targetDate===day);
 const a=h.arena?.find(match),c=id==='daily539'?h.combo128?.find(match):null;
 const ref=id==='daily539'?c?.sets.test:id==='super638'?a?.sets.hot5:b?.groups;
 const at=Date.parse(r.savedAt),end=Date.parse(day+'T19:00:00+08:00');
 if(r.version!==1||r.review||!b||b.review||a?.version!==1||a.review||c?.review||h.review?.[b.id]||
    h.cross129.filter(match).length!==1||!(at<end&&at>=end-13*3600000)||
    ![b.generatedAt,a.savedAt,c?.savedAt??a.savedAt].every(t=>Date.parse(t)<=at&&Date.parse(t)>=end-13*3600000)||
    !equal(a.inputs,r.inputs)||b.sourceHash!==r.inputs[0]||!equal(ref,s.base)||r.periods.length!==10||
    (id==='daily539'&&(!c||c.recordId!==b.id||!utils.comboRow(h,c)))||
    !utils.validGroups(b.groups,id)||!Object.values(s).every(g=>utils.validGroups(g,id)&&g.every((t,i)=>t.second===ref[i].second))||
    freq(s.base)!==freq(s.layout)||freq(s.random)!==freq(s.both))return null;
 const actual=['台彩','中信'].includes(a.source)?utils.trustedActual(h,r,b,a):null;
 return {r,b,actual,groups:{original:b.groups,...s},waiting:Boolean(a.actual||b.result)};
}
function display(root,h,id,u){
 const {add,diagnose}=u;
 const card=add(root,'section','','theoryCard x129');
 const daily=id==='daily539',power=id==='super638';
 const title=daily?'4＋4':power?'近 5 期熱號':'原版八組';
 add(card,'h3','V12.9｜選號與排法交叉測試');
 add(card,'p','以'+title+'為基準，每套 8 組模擬。重排保留每碼次數，兩套換號共用同一張隨機對照表。'+(power?'第二區逐組固定。':''),'fine');
 const rows=(h.cross129||[]).filter(r=>r.id===id).sort((a,b)=>b.day.localeCompare(a.day));
 const status=h.cross129Status;
 if(status?.[id])add(card,'p',status.day+' · '+status[id],'fourDiagnosis');
 if(!rows.length){
  add(card,'strong','等待首期開獎前封存');
  add(card,'p','從 12/26 起，遇開獎日才建立。舊期不補算。下方仍可查看既有紀錄。','fine');return;
 }
 const checked=rows.map(r=>{try{return inspect(h,r,u)}catch{return null}});
 const done=checked.filter(x=>x?.actual).slice(0,10);
 const stats=add(card,'details','');
 add(stats,'summary','近期達標紀錄 · '+done.length+' 個共同有效期');
 add(stats,'p','每列依序為「八組合計選到至少四碼」與「同組中至少四碼」。最多近 10 期，短期結果不能推論長期勝率。','fine');
 if(done.length)for(const k of Object.keys(done[0].groups)){
  const ds=done.map(t=>diagnose(t.groups[k],t.actual));
  add(stats,'p',name(k)+'　'+ds.filter(x=>x.pool>=4).length+'/'+ds.length+'　'+ds.filter(x=>x.best>=4).length+'/'+ds.length);
 }
 for(const [i,item] of checked.slice(0,10).entries()){
  const wrap=add(card,'details','');wrap.open=i===0;
  const r=rows[i];
  add(wrap,'summary',r.day+' · '+(!item?'封存待核對':item.actual?'已核對 '+item.actual.period:item.waiting?'獎號待核對':'已封存，待開獎'));
  if(!item)continue;
  const {actual,groups,b}=item;
  add(wrap,'p','台灣 '+new Date(Date.parse(r.savedAt)+28800000).toISOString().slice(11,16)+' 封存 · 新排名使用 '+r.periods[0]+' 至 '+r.periods.at(-1)+' 共 10 期。原版設定 '+b.window+' 期'+(daily?'，4＋4 沿用部分原版組合':'')+'。'+(r.sourceStatus==='partial'?'來源標示部分缺漏，已檢查近十期連號。':''),'fine');
  if(actual)add(wrap,'strong',actual.n.map(pad).join('  ')+(daily?'':(power?' 第二區 ':' 特別號 ')+pad(actual.second)));
  const note=add(wrap,'details','');
  add(note,'summary','選號排名與漏選原因');
  add(note,'p','各號近 3、5、10 期出現次數相加，同分以事前固定順序排序。原版另列單號排名、負向加權特徵及含該號的最佳候選與當組入選分數的最小差距。分差接近零可能是同分。','fine');
  for(const n of actual?.n||r.order){
   const f=r.stats.find(z=>z.n===n),rank=r.order.indexOf(n)+1;
   const audit=r.trace?.find(z=>z.n===n);
   const times=g=>g.filter(t=>t.n.includes(n)).length;
   add(note,'p',pad(n)+' ｜ 第 '+rank+' 名 · 近 3/5/10 期 '+f.f.join('/')+' 次 · 原版 '+times(groups.original)+' 組，基準 '+times(groups.base)+' 組。'+(rank>14?'高分 14 碼池未納入。':'入選高分 14 碼池。'),'fine');
   if(audit&&!times(groups.original))add(note,'p','原版第 '+audit.rank+' 名 · '+audit.tried+' 次進入評分，'+audit.blocked+' 次重複或條件未過。'+(audit.tried?'未勝出，最小分差 '+audit.gap+'。':'沒有有效候選。')+(audit.weak?'負向特徵含「'+audit.weak+'」。':''),'fourDiagnosis');
   if(!audit&&!times(groups.original))add(note,'p','原版未保存候選分數，無法判定淘汰原因。','fine');
  }
  add(wrap,'p','覆蓋數為可能讓單組中至少四碼的不同開獎結果數。上限 '+r.upper.toLocaleString()+' 種。重合不合計獎金。','fine');
  let section=wrap;
  for(const [k,g] of Object.entries(groups)){
   if(k==='p14'||k==='middle'||k==='adj'){
    section=add(wrap,'details','');
    add(section,'summary',k==='p14'?'五種候選池與隨機對照':k==='middle'?'中低分對照':'號碼關係實驗');
    add(section,'p',k==='adj'?'與本彩前一期比較間隔和同尾，跨彩參照 '+r.fromDate+' '+(r.from==='daily539'?'今彩539':'大樂透')+'。重複配對及三碼看前十期。各取排名前 14 碼，與 14 碼隨機對照比較。':k==='middle'?'與高分 14 碼及其隨機對照採相同排法。':'依近十期排名選入，隨機對照保留排法與重複次數。','fine');
   }
   const box=add(section,'details',''),d=actual&&diagnose(g,actual);
   const full=d&&g.some(t=>actual.n.every(x=>t.n.includes(x))&&(!power||t.second===actual.second));
   const kind=full?'全中':d?.best>=4?'達標':d?.pool>=4?'分散':'漏選';
   add(box,'summary',(k==='base'?title:name(k))+' · '+(d?kind+'｜合計 '+d.pool+'，單組 '+d.best:'查看 8 組'));
   const q=r.quality[k];
   if(q)add(box,'p','使用 '+q.distinct+' 碼 · 單號最多 '+q.peak+' 組 · 覆蓋 '+q.outcomes.toLocaleString()+' 種','fine');
   const shared=g.filter(t=>groups.base.some(y=>key(t)===key(y))).length;
   if(shared&&k!=='base')add(box,'p','與基準重合 '+shared+' 組','fine');
   if(d)add(box,'p','未選到 '+(d.missing.map(pad).join('、')||'無')+' · 四碼以上 '+d.four+' 組','fine');
   g.forEach((t,j)=>{
    const line=add(box,'div','','fourRow');
    add(line,'small',String(j+1));
    for(const x of t.n)add(line,'span',pad(x),actual?.n.includes(x)?'fourHit':'');
    if(power)add(line,'b','+'+pad(t.second),actual?.second===t.second?'fourHit':'');
    if(d)add(line,'small',d.hits[j]+'碼'+(id==='lotto649'&&t.n.includes(actual.second)?'+特':''));
   });
  }
 }
}
if(typeof window!=='undefined')window.cross129=display;
if(typeof module!=='undefined')module.exports={inspect};
})();
