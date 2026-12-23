(()=>{
const labels={daily539:'今彩539',lotto649:'大樂透',super638:'威力彩'};
const methods={base:'原版',layout:'四碼重排',random:'同結構隨機換號',mild:'短期熱度減半',shortLong:'539 短長期差・同結構'};
const pads=n=>String(n).padStart(2,'0');
const stamp=t=>Number.isFinite(Date.parse(t))?new Date(Date.parse(t)+28800000).toISOString().slice(11,16):'未記錄';
const sameGroup=(a,b)=>Boolean(a&&b&&JSON.stringify(a.map(t=>[t.n,t.second]))===JSON.stringify(b.map(t=>[t.n,t.second])));
function validGroups(groups,id){
 const [k,max]=({daily539:[5,39],lotto649:[6,49],super638:[6,38]})[id];
 return Array.isArray(groups)&&groups.length===8&&groups.every(t=>Array.isArray(t?.n)&&t.n.length===k&&
  new Set(t.n).size===k&&t.n.every(n=>Number.isInteger(n)&&n>=1&&n<=max)&&
  (id!=='super638'||Number.isInteger(t.second)&&t.second>=1&&t.second<=8))&&
  new Set(groups.map(t=>JSON.stringify([[...t.n].sort((a,b)=>a-b),id==='super638'?t.second:null]))).size===8;
}
function diagnose(g,actual){
 const winning=new Set(actual.n), hits=g.map(t=>t.n.filter(n=>winning.has(n)).length);
 const picked=new Set(g.flatMap(t=>t.n)), missing=actual.n.filter(n=>!picked.has(n));
 const pool=actual.n.length-missing.length,best=Math.max(...hits),selected=actual.n.filter(n=>picked.has(n));
 return {hits,best,pool,selected,missing,four:hits.filter(n=>n>=4).length,kind:best>=4?'單組達四碼':pool<4?'八組漏選，重排也不夠四碼':'已選到至少四碼，但分散在不同組'};
}
function trustedActual(h,r,base,a){
 const b=base.result?.actual;
 if(!b||!a?.actual||h.review?.[base.id]||base.review||a.review||base.result?.verificationStatus==='conflict')return null;
 if(b.date!==r.day||a.actual.date!==r.day||!b.period||b.period!==a.actual.period||b.second!==a.actual.second||
    !Array.isArray(b.n)||!Array.isArray(a.actual.n)||JSON.stringify([...b.n].sort((x,y)=>x-y))!==JSON.stringify([...a.actual.n].sort((x,y)=>x-y)))return null;
 const [k,max]=({daily539:[5,39],lotto649:[6,49],super638:[6,38]})[r.id];
 if(b.n.length!==k||new Set(b.n).size!==k||b.n.some(n=>!Number.isInteger(n)||n<1||n>max))return null;
 if(r.id==='lotto649'&&(!Number.isInteger(b.second)||b.second<1||b.second>49||b.n.includes(b.second)))return null;
 if(r.id==='super638'&&(!Number.isInteger(b.second)||b.second<1||b.second>8))return null;
 return b;
}
function launchFor(launch,r,base){
 if(!launch||launch.version!==1||launch.id!==r.id||launch.day!==r.day||
    launch.originalRecordId!==base.id||launch.engineVersion!=='12.6.2'||
    launch.repeatPolicy!=='allow-cross-group-v1'||launch.asOf!==base.asOf||
    launch.asOfPeriod!==base.asOfPeriod||!validGroups(launch.groups,r.id))return null;
 const saved=Date.parse(launch.generatedAt),cutoff=Date.parse(r.day+'T19:00:00+08:00');
 return saved>Date.parse(base.generatedAt??base.created)&&saved<cutoff?launch:null;
}
function add(p,tag,s,cls=''){
 const n=document.createElement(tag);n.textContent=s;n.className=cls;p.append(n);return n;
}
let active;
function render(h,launch=null){
 const el=document.getElementById('fourBody');
 el.replaceChildren();
 const rows=(h.four||[]).filter(r=>r&&Object.hasOwn(labels,r.id)&&typeof r.day==='string').slice().sort((a,b)=>b.day.localeCompare(a.day));
 active??=rows[0]?.id??'daily539';
 const tabs=add(el,'div','','ringTabs');
 for(const [id,label] of Object.entries(labels)){
  const btn=add(tabs,'button',label,id===active?'':'secondary');
  btn.type='button';btn.setAttribute('aria-pressed',String(id===active));btn.onclick=()=>{active=id;render(h,launch)};
 }
 const list=rows.filter(x=>x.id===active);
 if(active==='daily539')add(el,'p','選號檢驗：保持八組的重疊結構，比較原版、隨機換號與 539 短長期差。新版尚未鎖定的期別不補登。','fine');
 else add(el,'p',active==='super638'?'分組檢驗：固定第一區用號次數和每組的第二區，比較原版與四碼重排。':'分組檢驗：固定用號與每個號碼的出現次數，比較原版與四碼重排。','fine');
 if(!list.length){add(el,'p','尚無事前鎖定紀錄，等下次開獎日。','fine');return}
 const common=['base','layout','random','mild'];
 const counts=Object.fromEntries(common.map(k=>[k,0]));
 const pair={n:0,base:0,random:0,shortLong:0};
 let valid=0,shown=0;
 for(const r of list){
  const base=h.records?.find(x=>x.id===r.recordId&&x.game===r.id&&x.targetDate===r.day);
  const a=h.arena?.find(x=>x.day===r.day&&x.id===r.id);
  if(!base||!a)continue;
  const cutoff=Date.parse(r.day+'T19:00:00+08:00'), lockedAt=Date.parse(r.savedAt), baseAt=Date.parse(base.generatedAt??base.created), arenaAt=Date.parse(a.savedAt);
  const locked=[cutoff,lockedAt,baseAt,arenaAt].every(Number.isFinite)&&lockedAt<cutoff&&baseAt<=lockedAt&&arenaAt<=lockedAt;
  const groups={...r.sets,base:base.groups};
  const keys=common.filter(k=>validGroups(groups[k],r.id));
  if(r.selectionProtocol==='539-short-long-fixed-layout-v1'&&r.id==='daily539'&&validGroups(groups.shortLong,r.id))keys.push('shortLong');
  const actual=locked?trustedActual(h,r,base,a):null;
  const d=actual?Object.fromEntries(keys.map(k=>[k,diagnose(groups[k],actual)])):{};
  if(actual&&common.every(k=>d[k])){
   valid++;
   for(const k of common)if(d[k].four)counts[k]++;
  }
  if(d.base&&d.random&&d.shortLong){
   pair.n++;
   for(const k of ['base','random','shortLong'])if(d[k].four)pair[k]++;
  }
  if(shown>=10)continue;
  const i=shown++,box=i?add(el,'details',''):el;
  const status=actual?'已核對 · '+(a.source||'來源未標註'):!locked?'鎖定時間不完整，不計分':a.actual||base.result?'結果待核對，暫不計分':'已鎖定，待開獎';
  add(box,i?'summary':'strong',r.day+'　'+status);
  add(box,'p','台灣時間 · 基準 '+stamp(base.generatedAt??base.created)+' ／ 實驗 '+stamp(r.savedAt)+(base.repeatPolicy==='allow-cross-group-v1'?' · 基準可跨組重複':' · 舊版基準')+(r.disjoint?' · 重排的四碼結果不重疊':''),'fine');
  const extra=launchFor(launch,r,base);
  if(extra){
   const e=add(box,'details','');e.open=i===0;
   const launchScore=actual?diagnose(extra.groups,actual):null;
   add(e,'summary','今天加跑｜新規則 8 組'+(launchScore?' · 最佳 '+launchScore.best+' 碼':''));
   add(e,'p','台灣時間 '+stamp(extra.generatedAt)+'；保留早上已鎖定的八組。這批單獨對照，不併入下方四種方法的既有統計。','fine');
   for(const [j,t] of extra.groups.entries()){
    const row=add(e,'div','','fourRow');add(row,'small',pads(j+1));
    for(const n of t.n)add(row,'span',pads(n),launchScore&&actual.n.includes(n)?'fourHit':'');
    if(launchScore)add(row,'small',launchScore.hits[j]+'中');
   }
  }
  if(d.base){
   const b=d.base,card=add(box,'div','','fourDiagnosis');
   add(card,'strong','原版｜'+b.kind);
   add(card,'div','單組最多 '+b.best+' 碼；八組共涵蓋 '+b.pool+' 個開獎主號。');
   if(b.missing.length)add(card,'div','沒選到：'+b.missing.map(pads).join('、')+'。');
  }
  for(const key of keys){
   const g=groups[key],det=add(box,'details',''), x=d[key];
   det.open=i===0&&key==='layout';
   add(det,'summary',methods[key]+' · 8 組'+(key!=='base'&&sameGroup(g,base.groups)?'（與原版相同）':'')+(x?'　最佳 '+x.best+' 碼':''));
   if(x)add(det,'p','八組共涵蓋 '+x.pool+' 個開獎主號 · 四碼以上 '+x.four+' 組'+(x.missing.length?' · 漏選 '+x.missing.map(pads).join('、'):''),'fine');
   for(const [j,t] of g.entries()){
    const row=add(det,'div','','fourRow');
    add(row,'small',pads(j+1));
    for(const n of t.n)add(row,'span',pads(n),x&&actual.n.includes(n)?'fourHit':'');
    if(active==='super638')add(row,'b','＋'+pads(t.second),x&&actual.second===t.second?'fourHit':'');
    if(x)add(row,'small',x.hits[j]+'中');
   }
  }
 }
 add(el,'p','至少一組中四碼 · 四種方法同場 '+valid+' 期'+(valid?'｜'+common.map(k=>methods[k]+' '+counts[k]+' 期').join('、'):'，尚無可比較成績。'),'fine');
 if(active==='daily539')add(el,'p','539 同結構選號比較 · 同場 '+pair.n+' 期'+(pair.n?'｜'+['base','random','shortLong'].map(k=>methods[k]+' '+pair[k]+' 期').join('、'):'，等新版事前鎖定後才計分。'),'fine');
}
let theoryGame='daily539';
const direction=[
 ['base','原來的八組','當作比較基準，號碼不變。'],
 ['layout','① 同號重排','號碼和每個號碼出現的次數都不變，只把它們重新分組。'],
 ['random','② 同排法換號','各組之間重複幾個號碼都不變，只把號碼一致換掉。']
];
function launchIssuerActual(h,original,arena,records,day){
 // Only the 12/23 pilot can use a published issuer record before the normal scorer runs.
 if(original.result||original.review||arena?.actual||arena?.review||h.review?.[original.id]||
    !/^115[0-9]{6}$/.test(String(original.asOfPeriod))||!Array.isArray(records))return null;
 const rows=records.filter(r=>r?.date===day);
 if(rows.length!==1)return null;
 const result=rows[0],n=result.n;
 if(String(result.period)!==String(Number(original.asOfPeriod)+1)||!Array.isArray(n)||
    n.length!==5||new Set(n).size!==5||n.some(x=>!Number.isInteger(x)||x<1||x>39))return null;
 return {date:day,period:String(result.period),n:[...n].sort((x,y)=>x-y),second:null};
}
function theoryRow(h,a,launch,issuerRecords){
 if(a?.version!==1||!Object.hasOwn(labels,a.id)||typeof a.day!=='string')return null;
 const original=h.records?.find(r=>r.game===a.id&&r.targetDate===a.day);
 const old=h.four?.find(r=>r.id===a.id&&r.day===a.day);
 if(!original||!old)return null;
 const isLaunch=a.baseRef==='repeat-launch-2026-12-23';
 const reference=isLaunch?launchFor(launch,old,original):original;
 if(!reference||(!isLaunch&&a.baseRef!==original.id)||a.baseAt!==reference.generatedAt||
    ![reference.groups,a.layout,a.random].every(g=>validGroups(g,a.id)))return null;
 const saved=Date.parse(a.savedAt), cutoff=Date.parse(a.day+'T19:00:00+08:00');
 if(!(saved>=Date.parse(a.baseAt)&&saved<cutoff))return null;
 const arena=h.arena?.find(r=>r.day===a.day&&r.id===a.id);
 const cloud=trustedActual(h,old,original,arena);
 const issuer=isLaunch&&!cloud&&a.id==='daily539'&&a.day==='2026-12-23'?launchIssuerActual(h,original,arena,issuerRecords,a.day):null;
 return {a,isLaunch,original,issuerOnly:Boolean(issuer),groups:{base:reference.groups,layout:a.layout,random:a.random},actual:cloud||issuer,awaitReview:Boolean(arena?.actual||original.result||h.review?.[original.id]||arena?.review||original.review)};
}
function theory(h,launch,pilot,issuerRecords){
 const root=document.getElementById('theoryBody');if(!root)return;
 root.replaceChildren();
 const tabs=add(root,'div','','ringTabs');
 for(const [id,label] of Object.entries(labels)){
  const b=add(tabs,'button',label,theoryGame===id?'':'secondary');b.type='button';
  b.setAttribute('aria-pressed',String(theoryGame===id));
  b.onclick=()=>{theoryGame=id;theory(h,launch,pilot,issuerRecords)};
 }
 const rows=[...(Array.isArray(h.theory127)?h.theory127:[]),pilot]
  .filter(a=>a?.id===theoryGame).map(a=>theoryRow(h,a,launch,issuerRecords)).filter(Boolean)
  .sort((a,b)=>b.a.day.localeCompare(a.a.day));
 const item=rows[0];
 if(item){
  add(root,'p',item.a.day+' · '+(item.issuerOnly?'官方獎號已核對 · 雲端紀錄待更新':item.actual?'已對獎':item.awaitReview?'待核對，暫不計分':'已封存，待開獎')+' · '+stamp(item.a.savedAt),'fine');
  if(item.actual)add(root,'p','開獎主號：'+item.actual.n.map(pads).join('、')+'。','fine');
  if(item.isLaunch){
   const stampOriginal=stamp(item.original.generatedAt??item.original.created);
   const orig=item.actual&&validGroups(item.original.groups,item.a.id)?diagnose(item.original.groups,item.actual):null;
   add(root,'p',stampOriginal+' 原版另計'+(orig?'：八組共選到 '+orig.pool+' 碼，單組最多 '+orig.best+' 碼。':'，不併入下方對照。'),'fine');
  }
 }else add(root,'p','這個彩種還沒有新版對照。下次符合開獎及資料條件時才會產生。','fine');
 if(theoryGame==='super638')add(root,'p','威力彩每組的第二區固定，不拿第二區變化代替主號比較。','fine');
 for(const [k,title,desc] of direction){
  const box=add(root,'section','','theoryCard');
  add(box,'h3',k==='base'&&item?.isLaunch?stamp(item.a.baseAt)+' 新規則八組（比較基準）':title);
  add(box,'p',desc);
  if(!item)continue;
  const g=item.groups[k], scored=item.actual?diagnose(g,item.actual):null;
  if(scored){
   add(box,'strong','八組共選到 '+scored.pool+'/'+item.actual.n.length+' 碼｜單組最多 '+scored.best+' 碼');
   add(box,'p',scored.kind,'fine');
   add(box,'p','有選到：'+(scored.selected.map(pads).join('、')||'無')+'｜沒選到：'+(scored.missing.map(pads).join('、')||'無'),'fine');
  }
  const ds=add(box,'details','');
  add(ds,'summary','查看八組號碼'+(k!=='base'&&sameGroup(g,item.groups.base)?'（與基準相同）':''));
  for(const [i,t] of g.entries()){
   const n=add(ds,'div','','fourRow');add(n,'small','第 '+(i+1)+' 組');
   for(const x of t.n)add(n,'span',pads(x),item.actual?.n.includes(x)?'fourHit':'');
   if(theoryGame==='super638')add(n,'b','＋'+pads(t.second),item.actual?.second===t.second?'fourHit':'');
   if(scored)add(n,'small',scored.hits[i]+'中');
  }
 }
 const previous=rows.slice(1).find(r=>r.actual);
 if(!item?.actual&&previous){
  const d=add(root,'details','');add(d,'summary','查看上期已核對結果｜'+previous.a.day);
  if(previous.isLaunch)add(d,'p','比較基準：'+stamp(previous.a.baseAt)+' 新規則八組（試跑）。','fine');
  for(const [k,title] of direction){
   const s=diagnose(previous.groups[k],previous.actual);
   add(d,'p',(k==='base'?'比較基準':title)+'：八組共選到 '+s.pool+'/'+previous.actual.n.length+' 碼，單組最多 '+s.best+' 碼。'+(s.missing.length?'沒選到 '+s.missing.map(pads).join('、')+'。':''),'fine');
  }
 }
 const scoredRows=rows.filter(r=>r.actual&&!r.isLaunch).slice(0,10);
 if(scoredRows.length){
  const wins=Object.fromEntries(direction.map(([k])=>[k,scoredRows.filter(r=>diagnose(r.groups[k],r.actual).best>=4).length]));
  const pick=Object.fromEntries(direction.map(([k])=>[k,scoredRows.filter(r=>diagnose(r.groups[k],r.actual).pool>=4).length]));
  const d=add(root,'details','');add(d,'summary','最近 '+scoredRows.length+' 期實際比較');
  add(d,'p','八組共選到至少 4 碼：基準 '+pick.base+'、重排 '+pick.layout+'、換號 '+pick.random+' 期。','fine');
  add(d,'p','單組中 4 碼以上：基準 '+wins.base+'、重排 '+wins.layout+'、換號 '+wins.random+' 期。','fine');
  add(d,'p','只算已核對的共同期，不含 12/23 試跑。少數期數不能判定哪個方法較準。','fine');
 }
 if(item&&item.a.coverage){
  const d=add(root,'details','');add(d,'summary','理論覆蓋與實際命中有什麼不同？');
  const c=item.a.coverage;add(d,'p','同組四碼以上的理論開獎組合，基準 '+c.base.toLocaleString('zh-TW')+'、重排 '+c.layout.toLocaleString('zh-TW')+'、換號 '+c.random.toLocaleString('zh-TW')+' 種。這不是實際成績，也不代表更容易中頭獎。','fine');
  if(c.layout===c.base)add(d,'p','在固定每個號碼次數的條件下，這次沒有找到覆蓋更多的排法。','fine');
 }
}
if(typeof window!=='undefined'){window.renderFour=render;window.renderTheory127=theory;}
if(typeof module!=='undefined')module.exports={diagnose,trustedActual,validGroups,launchFor,render,theory,theoryRow};
})();
