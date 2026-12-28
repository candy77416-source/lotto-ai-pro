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
 const n=document.createElement(tag);n.textContent=s;n.className=cls;
 if(tag==='b'&&p.className==='fourRow'&&/^[+＋]0[1-8]$/.test(s)){
  p.className+=' powerRow';
  n.textContent=s.slice(1);
  n.className+=' zoneTwo';
  n.setAttribute('aria-label','第二區 '+n.textContent+(cls==='fourHit'?' 命中':''));
 }
 p.append(n);return n;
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
    if(active==='super638')add(row,'b','＋'+pads(t.second),launchScore&&actual.second===t.second?'fourHit':'');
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
const arms=['base','test','related','control'];
function comboRow(h,r){
 const id=r.id,day=r.day,cut=Date.parse(day+'T19:00:00+08:00'),at=Date.parse(r.savedAt);
 const b=h.records.find(x=>x.id===r.recordId&&x.game===id&&x.targetDate===day);
 const a=h.arena?.find(x=>x.id===id&&x.day===day);
 const daily=id==='daily539',ref=daily?b?.groups:a?.sets?.hot5;
 if(!b||!a||r.version!==1||a.version!==1||r.review||a.review||b.review||h.review?.[b.id]||
    !(at<cut&&at>=cut-13*3600000&&at>=Date.parse(b.generatedAt)&&at>=Date.parse(a.savedAt))||
    !arms.every(k=>validGroups(r.sets?.[k],id))||!sameGroup(ref,r.sets.base))return null;
 const counts=m=>m.flatMap(t=>t.n).sort((x,y)=>x-y).join();
 if(!arms.slice(1).every(k=>counts(r.sets[k])===counts(daily?r.sets.test:ref)&&
    (daily||r.sets[k].every((g,i)=>g.second===ref[i].second))))return null;
 if(daily&&!r.sets.test.every((g,i)=>g.n.includes(r.core)===(i<4)))return null;
 const actual=trustedActual(h,r,b,a);
 return {r,actual,wait:!actual&&(b.result||a.actual)};
}
function hitPatterns(groups,winners){
 const sets=[new Set(),new Set(),new Set()];
 for(const g of groups){
  const n=g.n.filter(x=>winners.includes(x)).sort((a,b)=>a-b);
  for(let mask=1;mask<2**n.length;mask++){
   const t=n.filter((_,i)=>mask&(1<<i));
   sets[t.length-2]?.add(t.join());
  }
 }
 return sets.map(s=>s.size);
}
function showCombo(root,h,id){
 const daily=id==='daily539',panel=add(root,'div','','theoryCard');
 add(panel,'h3',daily?'今彩539｜4 組核心＋4 組新候選':'威力彩｜近 5 期熱號重排');
 add(panel,'p',daily?'前四組保留原版最常用的號碼，後四組改用前四組沒選的號碼。':'保留熱號組的每碼次數及每組第二區，優先減少重複的四碼搭配。','fine');
 const raw=(h.combo128||[]).filter(x=>x.id===id).sort((a,b)=>b.day.localeCompare(a.day));
 const rows=raw.map(x=>raw.filter(t=>t.day===x.day).length===1?comboRow(h,x):null);
 const titles=[daily?'原版八組':'近 5 期熱度',daily?'4＋4 分組':'四碼重排','組合關聯','同池隨機重排'];
 const about=add(panel,'details','');add(about,'summary','組合關聯怎麼測？');
 add(about,'p','用'+(daily?' 4＋4 ':'熱號')+'的同一批號碼與相同次數，比較關聯排法和隨機排法。依序偏重歷史配對、三碼、連號、同尾、區間、跨彩、綜合關係，整套兼顧四碼覆蓋。只看前十期及另一彩前一期。','fine');
 add(about,'p','每種排法各 8 組模擬，理論覆蓋只計能讓至少一組中四碼的開獎組合數。短期表現不能證明預測優勢。','fine');
 if(!raw.length){add(panel,'p','等待下一個開獎日事前封存，舊期不補算。','fourDiagnosis');return}
 function show(parent,item){
  if(!item){add(parent,'p','紀錄待核對，暫不計分。');return}
  const {r,actual,wait}=item;
  add(parent,'p',r.day+' · '+stamp(r.savedAt)+' 封存'+(daily?' · 核心 '+pads(r.core):''),'fine');
  add(parent,'strong',actual?'第 '+actual.period+' 期 · '+actual.n.map(pads).join(' ')+(daily?'':' ＋'+pads(actual.second)):wait?'獎號待核對，暫不計分':'等待開獎資料');
  arms.forEach((k,i)=>{
   const g=r.sets[k],d=actual&&diagnose(g,actual),box=add(parent,'details','');
   add(box,'summary',titles[i]+(d?' · 最高 '+d.best+' 碼 · '+(d.four?'達標':d.pool<4?'漏選':'分散'):' · 8 組'));
   const ref=daily&&i>1?r.sets.test:r.sets.base;
   const repeats=g.filter(t=>ref.some(u=>t.n.join()===u.n.join()&&t.second===u.second)).length;
   if(i)add(box,'p','與'+(daily&&i>1?' 4＋4 ':'基準')+'重合 '+repeats+' 組','fine');
   if(d){
    add(box,'p','八組合計選到 '+d.pool+' 碼 · 漏號 '+(d.missing.map(pads).join('、')||'無')+' · 達標 '+d.four+' 組');
    add(box,'p','同組命中的不同雙碼／三碼／四碼搭配共 '+hitPatterns(g,actual.n).join('／')+' 種','fine');
   }
   const c=r.coverage?.[k];
   if(c)add(box,'p','不同四碼搭配 '+c.quads+' 種 · 理論覆蓋 '+c.outcomes+' 種','fine');
   g.forEach((t,j)=>{
    const line=add(box,'div','','fourRow');add(line,'small',String(j+1));
    t.n.forEach(x=>add(line,'span',pads(x),actual?.n.includes(x)?'fourHit':''));
    if(!daily)add(line,'b','＋'+pads(t.second),t.second===actual?.second?'fourHit':'');
    if(d)add(line,'small',d.hits[j]+'中');
   });
  });
 }
 show(panel,rows[0]);
 const done=rows.filter(x=>x?.actual).slice(0,10);
 if(done.length){
  const stats=add(panel,'details','');add(stats,'summary','單組達四碼 · 最近 '+done.length+' 個共同有效期');
  arms.forEach((k,i)=>add(stats,'p',titles[i]+'　'+done.filter(x=>diagnose(x.r.sets[k],x.actual).four).length+' / '+done.length+' 期'));
  for(const past of done)if(past!==rows[0]){
   const detail=add(stats,'details','');add(detail,'summary',past.r.day);show(detail,past);
  }
 }
}
function powerPanel(root,h,draws){
 const id='super638',card=add(root,'section','','theoryCard');
 add(card,'h3','威力彩｜第二區配對');
 add(card,'p','藍色為第一區六碼，橘球為第二區。開獎後，命中的第二區會加上 ✓。','fine');
 const list=(h.records||[]).filter(x=>x.game===id&&x.targetDate>='2026-12-18').sort((a,b)=>b.targetDate.localeCompare(a.targetDate));
 const recent=list[0];
 if(recent&&validGroups(recent.groups,id)){
  add(card,'strong',recent.targetDate+' 原版第 1～8 組');
  const line=add(card,'div','','powerStrip');
  recent.groups.forEach(t=>add(line,'span',pads(t.second),'zoneTwo'));
  add(card,'p','原版優先分配使用次數最少的號碼，同次數隨機排序。A／B／C 按日期和模式輪排。各套涵蓋 01～08 時，八組一定有一組對到第二區。','fine');
 }
 const details=add(card,'details','');add(details,'summary','近 10 期分布與原版同組命中');
 const rows=draws?.rows||[],prev=rows.filter(x=>x.date<recent?.targetDate).slice(-10);
 if(prev.length===10&&prev.every(x=>Number.isInteger(x.second)&&x.second>=1&&x.second<=8&&!draws.t10Conflict?.includes(x.date))){
  add(details,'p','截至 '+prev.at(-1).date+' 的前 10 期第二區開出次數');
  add(details,'div',Array.from({length:8},(_,i)=>pads(i+1)+' × '+prev.filter(x=>x.second===i+1).length).join('　'),'powerFreq');
  add(details,'p','次數只描述過去的結果，不調整已封存號碼。','fine');
 }else add(details,'p','前 10 期資料待核對。');
 let stats=[];
 for(const r of list){
  const day=r.targetDate, arena=h.arena?.find(x=>x.day===day&&x.id===id);
  if(!arena||!validGroups(r.groups,id)||!((r.result?.issuerVerified||r.result?.officialVerified))||
    !(Date.parse(r.generatedAt||r.created)<Date.parse(day+'T19:00:00+08:00'))||
    list.filter(x=>x.targetDate===day).length!==1||draws?.t10Conflict?.includes(day))continue;
  const a=trustedActual(h,{day,id},r,arena);
  if(!a)continue;
  const matches=rows.filter(x=>x.date===day);
  if(matches.length>1||matches.some(x=>String(x.period)!==String(a.period)||x.second!==a.second||!a.n.every(n=>x.n.includes(n))))continue;
  const hits=r.groups.map((t,i)=>({i:i+1,n:t.n.filter(n=>a.n.includes(n)).length,second:t.second})).filter(t=>t.second===a.second);
  stats.push({day,hits,second:a.second});
  if(stats.length===10)break;
 }
 if(!stats.length){add(details,'p','尚無共同核對完成的期別。');return}
 const all=stats.flatMap(x=>x.hits);
 add(card,'p','原版近 '+stats.length+' 個有效期 · 第二區命中 '+all.length+'／'+8*stats.length+' 組 · 同組第一區中 4 碼以上且中第二區 '+all.filter(x=>x.n>=4).length+' 組 · 頭獎條件 '+all.filter(x=>x.n===6).length+' 組');
 add(details,'p','只計 12/18 起原版與擂台獎號一致且來源通過核驗的期別。頭獎須同組六碼及第二區全中。','fine');
 for(const x of stats)add(details,'p',x.day+' 第二區 '+pads(x.second)+' ｜ '+(x.hits.map(t=>'第 '+t.i+' 組同中 '+t.n+' 個主號').join('、')||'未中'));
}
function pairedPanel(root,h,id){
 const box=add(root,'section','','fourCard');
 add(box,'h3','V13.3｜原版 100 期 vs 近 10 期');
 add(box,'p','只改二碼、三碼共同出現的統計期數。兩版共用長期單號評分與隨機種子，各 8 組。'+(id==='super638'?'每組第二區固定，另計命中。':''),'fine');
 const rows=(h.window133||[]).filter(r=>r.id===id&&r.day>='2026-12-29').sort((a,b)=>b.day.localeCompare(a.day));
 const done=[];
 if(!rows.length)add(box,'p','等待首批開獎前對照，不補算舊期。');
 for(const day of new Set(rows.map(r=>r.day))){
  const match=rows.filter(r=>r.day===day),r=match[0],bases=h.records.filter(b=>b.game===id&&b.targetDate===day),b=bases[0];
  const saved=Date.parse(r.savedAt),start=Date.parse(day+'T00:00:00+08:00');
  if(match.length!==1||bases.length!==1||r.version!==1||r.window!==10||r.review||b.window!==100||
     b.id!==r.recordId||!r.sourceHash||b.sourceHash!==r.sourceHash||r.runId!==b.runId||
     !(start<=Date.parse(b.generatedAt)&&Date.parse(b.generatedAt)<=saved&&saved<start+19*3600000)||
     r.periods?.length!==10||new Set(r.periods).size!==10||r.periods.at(-1)!==b.asOfPeriod||
     !validGroups(b.groups,id)||!validGroups(r.groups,id)||r.groups.some((t,i)=>t.second!==b.groups[i].second)){
   add(box,'p',day+' · 紀錄待核對，暫不計分');continue;
  }
  const arenas=(h.arena||[]).filter(a=>a.id===id&&a.day===day);
  const actual=arenas.length===1&&(b.result?.issuerVerified||b.result?.officialVerified)&&trustedActual(h,r,b,arenas[0]);
  const pair=[b.groups,r.groups],stats=actual&&pair.map(g=>diagnose(g,actual));
  if(stats)done.push(stats);
  const panel=add(box,'details','');panel.open=day===rows[0].day;
  add(panel,'summary',day+' · '+(actual?'第 '+actual.period+' 期':b.result||b.review||h.review?.[b.id]||arenas[0]?.actual?'待核對':'等待開獎'));
  const shared=r.groups.filter(t=>b.groups.some(u=>sameGroup([t],[u]))).length;
  add(panel,'p','原版 '+stamp(b.generatedAt)+' ／ 對照 '+stamp(r.savedAt)+' · 重合 '+shared+' 組，不合併計獎','fine');
  if(stats){
   const diff=stats[1].best-stats[0].best||stats[1].hits.reduce((a,n,i)=>a+n-stats[0].hits[i],0);
   add(panel,'strong',diff===0?'本期並列':(diff>0?'近 10 期':'原版')+' 本期領先');
   add(panel,'p','先比單組最高，再比平均。達標須同組中至少四個主號。','fine');
  }
  pair.forEach((g,i)=>{
   const x=stats&&stats[i],det=add(panel,'details','');
   add(det,'summary',(i?'近 10 期':'原版 100 期')+(x?' · 最高 '+x.best+' 碼 · 平均 '+(x.hits.reduce((a,n)=>a+n)/8).toFixed(3):' · 查看 8 組'));
   if(x){
    add(det,'p','第 1～8 組命中 '+x.hits.join('、')+'。合計選到 '+x.pool+' 碼，漏選 '+(x.missing.map(pads).join('、')||'無')+'。'+x.kind+'，達標 '+x.four+' 組。');
    if(id==='super638')add(det,'p','第二區 '+pads(actual.second)+' 命中第 '+g.flatMap((t,j)=>t.second===actual.second?[j+1]:[]).join('、')+' 組');
   }
   g.forEach((t,j)=>{
    const line=add(det,'div','','fourRow');add(line,'small',pads(j+1));
    for(const n of t.n)add(line,'span',pads(n),actual&&actual.n.includes(n)?'fourHit':'');
    if(id==='super638')add(line,'b','＋'+pads(t.second),actual&&actual.second===t.second?'fourHit':'');
   });
  });
 }
 const recent=done.slice(0,10);
 if(recent.length)add(box,'p','最近 '+recent.length+' 個共同有效期，單組四碼以上達標期數　'+['原版','近 10 期'].map((name,i)=>name+' '+recent.filter(s=>s[i].four).length+'/'+recent.length).join(' ／ '));
}
function theory(h,launch,pilot,issuerRecords,draws){
 let root=document.getElementById('theoryBody');if(!root)return;
 root.replaceChildren();
 const tabs=add(root,'div','','ringTabs');
 for(const [id,label] of Object.entries(labels)){
  const b=add(tabs,'button',label,theoryGame===id?'':'secondary');b.type='button';
  b.setAttribute('aria-pressed',String(theoryGame===id));
  b.onclick=()=>{theoryGame=id;theory(h,launch,pilot,issuerRecords,draws)};
 }
 try{pairedPanel(root,h,theoryGame)}catch{add(root,'p','V13.3 對照待核對')}
 if(theoryGame==='super638'&&typeof window!=='undefined')try{window.power132?.(root,h,draws,add,trustedActual)}catch{add(root,'p','第二區實驗待核對')}
 if(theoryGame==='super638')try{powerPanel(root,h,draws)}catch{add(root,'p','第二區統計待核對')}
 if(typeof window!=="undefined")try{window.search131?.(root,h,theoryGame,{add,diagnose,trustedActual,validGroups})}catch{add(root,"p","V13.1 資料待核對")}
 if(typeof window!=='undefined')try{window.rank130?.(root,h,theoryGame,{add,diagnose,trustedActual,validGroups})}catch{add(root,'p','V13.0 資料待核對')}
 if(typeof window!=='undefined')try{window.cross129?.(root,h,theoryGame,{add,diagnose,trustedActual,validGroups,comboRow})}catch{add(root,'p','V12.9 資料待核對')}
 if(theoryGame!=='lotto649'){
  try{showCombo(root,h,theoryGame)}catch{add(root,'p','新實驗資料待核對')}
  if(h.combo128?.some(x=>x.id===theoryGame)){
   root=add(root,'details','');add(root,'summary','查看原有 V12.7 比較');
  }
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
if(typeof module!=='undefined')module.exports={comboRow,hitPatterns,diagnose,trustedActual,validGroups,launchFor,render,theory,theoryRow};
})();
