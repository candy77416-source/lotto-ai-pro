'use strict';
// V12.2 eight groups; preserve prior results and verification metadata.
const fs=require('node:fs'), crypto=require('node:crypto');
const range=n=>Array.from({length:n},(_,i)=>i+1), sum=a=>a.reduce((s,n)=>s+n,0), sorted=a=>[...a].sort((a,b)=>a-b), intersection=(a,b)=>a.filter(n=>b.includes(n)).length;
const G={lotto649:{name:'大樂透',en:'BIG LOTTO',max:49,k:6,color:'#F8DA82',ink:'#684c14'},daily539:{name:'今彩539',en:'DAILY 539',max:39,k:5,color:'#ACDECA',ink:'#215c49'},super638:{name:'威力彩',en:'POWER LOTTO',max:38,k:6,color:'#C8B9F0',ink:'#514080'}};
function normalize(j,id){const g=G[id],m=new Map();for(const r of j.records||[]){const a=(r.drawNumberSize||r.drawNumberAppear||[]).map(Number),n=sorted(a.slice(0,g.k)),date=String(r.lotteryDate||'').slice(0,10),period=String(r.period||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d+$/.test(period)||n.length!==g.k||new Set(n).size!==g.k||n.some(x=>!Number.isInteger(x)||x<1||x>g.max))continue;let second=a[g.k];if(id==='super638'){if(!Number.isInteger(second)||second<1||second>8)continue;}else if(id==='lotto649'){if(!Number.isInteger(second)||second<1||second>49||n.includes(second))second=null;}else second=null;m.set(period,{date,period,n,second,first:r.drawNumberAppear?.length&&sorted(r.drawNumberAppear.slice(0,g.k).map(Number)).join()===n.join()?Number(r.drawNumberAppear[0]):null});}return {rows:[...m.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.period.localeCompare(b.period)),failed:(j.failed_months||[]).map(String),updated:j.updated_at,rejected:(j.records||[]).length-m.size};}
function before(rows,date){for(let i=rows.length-1;i>=0;i--)if(rows[i].date<date)return rows[i].n;return [];}
function combos(a,k){const out=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){if(k===2)out.push(a[i]*50+a[j]);else for(let l=j+1;l<a.length;l++)out.push(a[i]*2500+a[j]*50+a[l]);}return out;}
function features(rows,g){const f=Array(g.max+1).fill(0),gap=Array(g.max+1).fill(rows.length),p=new Map(),t=new Map(),s=Array(9).fill(0);for(const [i,r] of rows.entries()){for(const n of r.n){f[n]++;gap[n]=rows.length-1-i;}for(const x of combos(r.n,2))p.set(x,(p.get(x)||0)+1);for(const x of combos(r.n,3))t.set(x,(t.get(x)||0)+1);if(r.second>=1&&r.second<=8)s[r.second]++;}return{f,gap,p,t,s,N:rows.length};}
function shuffle(a,rng){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function generate(id,rows,o,refs=[],rng=Math.random,attempts=420){const g=G[id],pool=range(g.max).filter(n=>!o.exclude.includes(n)),f=features(rows.slice(-o.window),g),seen=new Set(),used=new Set(),ps=new Set(),ts=new Set(),out=[],secondUsed=Array(9).fill(0);if(o.must.some(n=>!pool.includes(n))||o.must.length>g.k||pool.length<g.k)throw Error('必選與排除條件衝突，或可用號碼不足');const score=n=>f.f[n]/Math.max(1,f.N)*2+Math.min(f.gap[n],30)/150+(o.cross&&refs.includes(n)?.12:0);let core=o.mode==='lab'?o.core:o.mode==='core'?(o.core.length?o.core:pool.filter(n=>!o.must.includes(n)).sort((a,b)=>score(b)-score(a)).slice(0,Math.min(2,g.k-o.must.length))):[];if(core.some(n=>!pool.includes(n))||new Set([...o.must,...core]).size>g.k)throw Error('核心號碼與限制衝突');
if(g.k===6&&o.odd.length&&!o.odd.some(n=>n>0&&n<6))throw Error('六碼組合須同時有奇數與偶數，請選擇 1 至 5 個奇數。');
function valid(a){const n=a.filter(x=>x%2).length,z=[...new Set(a.map(x=>Math.floor(x/10)))],s=sum(a);return (g.k!==6||(n>0&&n<6))&&(!o.odd.length||o.odd.includes(n))&&(!o.zones.length||(z.length===o.zones.length&&z.every(x=>o.zones.includes(x))))&&(o.min===null||s>=o.min)&&(o.max===null||s<=o.max)&&(!o.tail||new Set(a.map(x=>x%10)).size<a.length)&&(!o.consecutive||a.some((x,i)=>i&&x-a[i-1]===1));}
for(let i=0;i<o.count;i++){let best=null,high=-Infinity;const fixed=[...new Set([...o.must,...(i<Math.ceil(o.count/2)?core:[])])],rest=pool.filter(n=>!fixed.includes(n));for(let j=0;j<attempts;j++){const a=sorted([...fixed,...shuffle(rest,rng).slice(0,g.k-fixed.length)]),key=a.join(',');if(o.pool14&&valid(a))o.pool14[i].push(a);if(seen.has(key)||!valid(a)){if(o.trace)for(const n of a)o.trace[n].blocked++;continue;}const p=combos(a,2),t=combos(a,3),cov=a.filter(n=>!used.has(n)).length*2+p.filter(x=>!ps.has(x)).length*.15+t.filter(x=>!ts.has(x)).length*.12;let v=o.mode==='random'?0:o.mode==='coverage'?cov:(o.allowCrossGroupRepeat?0:cov*.38)+sum(a.map(score))+sum(p.map(x=>(f.p.get(x)||0)/Math.max(1,f.N)))*2+sum(t.map(x=>(f.t.get(x)||0)/Math.max(1,f.N)))*3;if(o.mode==='lab'){
 const novel=sum(a.map(n=>Number(!used.has(n)))),repeat=sum(a.map(n=>out.filter(x=>x.n.includes(n)).length**2));
 const overlap=sum(out.map(x=>Math.max(0,intersection(x.n,a)-o.goal+1)**2));
 // Cross-group repeats are allowed. The relaxed rule does not award new numbers
 // or penalize reused numbers; it only mildly discourages near-identical groups.
 v=sum(a.map(n=>o.labScore[n]))+(v-(o.allowCrossGroupRepeat?0:cov*.38)-sum(a.map(score)))+
 (o.allowCrossGroupRepeat?-.35*overlap:
  (.065*(g.k-o.goal)+.025)*novel+.018*t.filter(x=>!ts.has(x)).length-.09*repeat-1.5*overlap);
 }if(o.candidates)o.candidates[i].push([a,v,sum(a.map(n=>o.labScore[n])),.35*sum(out.map(x=>Math.max(0,intersection(x.n,a)-o.goal+1)**2))]);if(o.trace)for(const n of a){const q=o.trace[n];q.tried++;q.best[i]=Math.max(q.best[i]??-Infinity,v);}if(v>high){best=a;high=v;}if(o.mode==='random')break;}if(!best)throw Error(`只找到 ${out.length} 組；請放寬條件或減少組數（有限搜尋並非無解證明）`);if(o.trace)o.trace[0].push(high);seen.add(best.join(','));best.forEach(n=>used.add(n));combos(best,2).forEach(n=>ps.add(n));combos(best,3).forEach(n=>ts.add(n));let second=null;if(id==='super638'){const a=shuffle(range(8),rng);if(o.second==='balance')a.sort((x,y)=>secondUsed[x]-secondUsed[y]);if(o.second==='freq')a.sort((x,y)=>f.s[y]-f.s[x]);second=a[0];secondUsed[second]++;}out.push({n:best,second});}return{groups:out,coverage:used.size,pairs:ps.size,triples:ts.size,unused:range(g.max).filter(n=>!used.has(n)),core};}
// V12 experimental ranking. Every historical feature is cut at its own draw date.
function labSeed(s){return [...s].reduce((v,c)=>Math.imul(v^c.charCodeAt(0),16777619)>>>0,2166136261)}
function labFeatures(id,day,cross,source=db){
 const {max,k}=G[id],ns=range(max),hist=source[id].rows.filter(x=>x.date<day),h=hist.map(x=>x.n),L=h.length;
 if(L<110)throw Error('需要至少 110 期歷史資料');
 const F={},vec=()=>Array(max+1).fill(0),add=(v,a,w=1)=>{for(let n of a)if(n<=max)v[n]+=w},freq=a=>{let v=vec();for(let r of a)add(v,r);return v};
 function put(key,v){let m=sum(v.slice(1))/max,d=Math.sqrt(sum(ns.map(n=>(v[n]-m)**2))/max)||1;F[key]=v.map(x=>Math.max(-3,Math.min(3,(x-m)/d)))}
 const dates=hist.map(x=>Date.parse(x.date)),cut=Date.parse(day);
 for(const w of [3,7,14,30,60,100,'年','三年','全部']){
 let a=typeof w==='number'?h.slice(-w):w==='全部'?h:h.filter((_,i)=>cut-dates[i]<=(w==='年'?365:1095)*86400000);
 let v=freq(a);put('熱度'+w,v.map(x=>(x+10*k/max)/(a.length+10)))}
 let gap=vec(),rev=h.slice().reverse(),trend=vec(),recent=freq(h.slice(-15)),old=freq(h.slice(-60,-15)),latest=h.at(-1);
 for(let n of ns){let a=rev.findIndex(r=>r.includes(n));gap[n]=Math.min(80,a<0?L:a);trend[n]=recent[n]-old[n]/3}
 put('遺漏',gap);put('冷熱轉向',trend);put('反向低頻',freq(h.slice(-30)).map(x=>-x));
 const sig=a=>[sum(a)/max,a.filter(n=>n%2).length,new Set(a.map(n=>n%10)).size,a.filter((n,i)=>i&&n===a[i-1]+1).length];
 let S=h.map(sig),sim=[],graph=vec(),first=vec();
 for(let i=Math.max(20,L-300);i<L-1;i++){
 let d=0;for(let j=0;j<20;j++)d+=sum(S[i-j].map((x,b)=>Math.abs(x-S[L-1-j][b])))/(1+j);
 sim.push([d,i]);if(hist.at(-1).first&&hist[i].first===hist.at(-1).first)add(first,h[i+1]);
 let c=intersection(h[i],latest);if(c)for(let n of h[i])graph[n]+=c-Number(latest.includes(n))
 }
 put('關聯網路',graph);if(hist.at(-1).first)put('首球轉移',first);
 put('相似情境',freq(sim.sort((a,b)=>a[0]-b[0]).slice(0,15).map(x=>h[x[1]+1])));
 for(let lag of [1,2,3,5,7,14]){
 let v=vec();for(let i=Math.max(lag,L-160);i<L;i++)add(v,h[i],intersection(h[i-lag],h[L-lag]));
 put('拖牌'+lag,v)}
 if(cross)for(let s of Object.keys(G).filter(x=>x!==id)){
 const a=source[s]?.rows.filter(x=>x.date<day)||[];if(!a.length)throw Error('缺跨彩資料');
 let last=a.at(-1),v=vec(),near=vec(),t=vec(),adj=cut-Date.parse(last.date)===86400000;
 for(let n of ns)near[n]=sum(last.n.map(x=>x===n?2:Math.abs(n-x)<=2||n%10===x%10?1:0));
 let j=a.length-1;for(let i=L-1;i>=L-100;i--){while(j>=0&&a[j].date>=hist[i].date)j--;if(j<0)break;
 let w=intersection(a[j].n,last.n);add(v,h[i],w);if(dates[i]-Date.parse(a[j].date)===86400000)add(t,h[i],w)}
 put(G[s].name+'同鄰尾',near);put(G[s].name+'轉移',v);if(adj)put(G[s].name+'隔日',t)
 }
 return F
}
function labFit(id,day,cross,source=db){
 const h=source[id].rows.filter(x=>x.date<day),ns=range(G[id].max),F=labFeatures(id,day,cross,source),keys=Object.keys(F);
 if(h.length<140)throw Error('研究版需要至少 140 期');
 const log=keys.map(()=>[]),errors={miss:0,total:0};
 const beta=keys.map(()=>0),prior=G[id].k/G[id].max,intercept=Math.log(prior/(1-prior)),quality=[];
 for(let row of h.slice(-30)){
 let z=labFeatures(id,row.date,cross,source);
 // Fit a regularized logistic model, score before updating it.
 let gradient=keys.map(()=>0),gain=0;
 for(let n of ns){
 let inputs=keys.map(k=>z[k]?.[n]||0),prob=1/(1+Math.exp(-intercept-sum(inputs.map((v,i)=>v*beta[i])))),y=Number(row.n.includes(n));
 gain+=(prior-y)**2-(prob-y)**2;
 inputs.forEach((v,i)=>gradient[i]+=(y-prob)*v/ns.length)
 }
 quality.push(gain/ns.length);gradient.forEach((v,i)=>beta[i]=beta[i]*.95+.16*v);
 keys.forEach((key,i)=>{if(z[key])log[i].push(sum(row.n.map(n=>z[key][n]))/row.n.length)});
 const rank=ns.slice().sort((a,b)=>z['反向低頻'][a]-z['反向低頻'][b]);
 errors.miss+=intersection(rank.slice(0,8),row.n);errors.total+=row.n.length
 }
 let models=keys.map((key,i)=>{let x=log[i],avg=sum(x)/(x.length||1),tail=sum(x.slice(-10))/10;
 let w=x.length<10?0:Math.max(0,Math.min(.55,avg))*(tail<0?.25:1);
 if(key.startsWith('熱度'))w/=3;if(key.startsWith('拖牌'))w/=2;
 return {key,w,avg,tail,count:x.length}}).sort((a,b)=>b.w-a.w);
 let W=sum(models.map(x=>x.w)),score=Array(G[id].max+1).fill(0);
 for(let n of ns)score[n]=sum(models.map(m=>m.w*F[m.key][n]))/(1+W);
 let ml=Array(ns.length+1).fill(0);
 for(let n of ns)ml[n]=sum(keys.map((key,i)=>F[key][n]*beta[i]));
 let gain=sum(quality)/quality.length,w=gain>0&&sum(quality.slice(-10))>0?.25:0;
 F['邏輯迴歸']=ml;models.push({key:'邏輯迴歸',w,avg:gain,tail:sum(quality.slice(-10)),count:quality.length});models.sort((a,b)=>b.w-a.w);
 for(let n of ns)score[n]=(score[n]*(1+W)+ml[n]*w)/(1+W+w);
 return {models,errors,score,F,firstBeta:beta[keys.indexOf('首球轉移')]||0}
}
function labPick(id,day,o,seed=0,source=db,fit=null){
 const h=source[id].rows.filter(x=>x.date<day),f=fit||labFit(id,day,o.cross,source),goal=+o.goal;
 if(![3,4,5,6].includes(goal)||goal>G[id].k)throw Error('目標超過主號數');
 let config={...o,mode:'lab',count:8,labScore:f.score,goal};
 let result=generate(id,h,config,[],seeded(labSeed(id+day+'#'+seed)),1100);
 return {result,fit:f}
}
function labHit(groups,row,id){
 const hits=groups.map(x=>intersection(x.n,row.n));return {best:Math.max(...hits),jack:hits.some((n,i)=>n===G[id].k&&(id!=='super638'||groups[i].second===row.second)),covered:intersection([...new Set(groups.flatMap(x=>x.n))],row.n)}
}
function seeded(seed){let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}

const path=require('node:path');
const dest='data/daily-auto/history.json';
const {scheduled,prior,special,nextPeriod}=require('./draw_calendar.cjs');
const {verificationAppender}=require('./daily_verification_log.cjs');
const day=d=>new Date(d.getTime()+8*3600000).toISOString().slice(0,10);
function validActual(id,r){return r && (id==='daily539'||r.second!==null);}
const CROSS_URLS=['https://lotto.novice.tw/api/latest.php','https://lotto.ctbcbank.com/result_all.htm'];
function verification(raw){const c=raw?.cross_verification;return {officialVerified:Array.isArray(raw?.official_verification)&&raw.official_verification.length>0,issuerVerified:Array.isArray(raw?.issuer_verification)&&raw.issuer_verification.length>0,crossVerification:c?.status==='matched'&&Array.isArray(c.sources)&&CROSS_URLS.every(u=>c.sources.includes(u))&&Number.isFinite(Date.parse(c.checked_at))?{status:'matched',sources:[...CROSS_URLS],checkedAt:c.checked_at}:null};}
function resultVerification(d,a){const v=d.verifications?.get(a.period)||{officialVerified:false,crossVerification:null};const u=d.updateStatus||{};const conflict=(u.cross_verification_status==='conflict'||u.verification?.latest==='conflict')&&(u.latest_draw===a.date||u.cross_verification_expected===a.date||u.public_latest_date===a.date);return {...v,verificationStatus:conflict?'conflict':v.officialVerified?'official':v.crossVerification?'matched':v.issuerVerified?'issuer':'unverified'};}
function loadDb(){return Object.fromEntries(Object.keys(G).map(id=>{try{const raw=fs.readFileSync('data/'+id+'.json'),j=JSON.parse(raw),d=normalize(j,id);if(d.rejected||!d.rows.length)throw Error('invalid or duplicate records');const sources=new Map((j.records||[]).map(r=>[String(r.period),String(r.record_source||j.source||'unknown')]));const verifications=new Map((j.records||[]).map(r=>[String(r.period),verification(r)]));const verifiedOrders=new Set(j.records.filter(r=>r.drawNumberAppear?.length&&Array.isArray(r.draw_order_verification)&&r.draw_order_verification.some(e=>e?.observed_at&&e.sha256&&JSON.stringify(e.values)===JSON.stringify(r.drawNumberAppear))).map(r=>String(r.period)));
return [id,{...d,verifiedOrders,sources,verifications,updateStatus:j.update_status||{},hash:crypto.createHash('sha256').update(raw).digest('hex'),status:j.update_status?.status||'unknown',gaps:j.update_status?.period_gaps??null}];}catch(e){return [id,{error:e.message}];}}));}
const morningTiming=(date,stamp)=>{const n=Date.parse(stamp);return !Number.isFinite(n)?'unknown':n<Date.parse(date+(date>='2026-12-29'?'T07:40:00+08:00':'T08:00:00+08:00'))?'before_deadline':'after_deadline';};
// Check the 100 model rows plus their incoming boundary when available.
function inputContinuity(rows,window){
  const input=rows.slice(-(window+1));
  for(let i=0;i<input.length;i++){
    const {date,period}=input[i], previous=input[i-1];
    const stamp=Date.parse(date+'T00:00:00Z');
    const year=Number(date.slice(0,4))-1911;
    if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==date||
       !/^[1-9][0-9]{1,2}[0-9]{6}$/.test(period)||
       Math.trunc(Number(period)/1000000)!==year||Number(period)%1000000===0)
      return '資料日期或期別格式不符，暫停模擬';
    if(previous?.date===date) return '資料出現同日多筆不同期別，暫停模擬';
    if(previous&&nextPeriod(date,previous.period)!==Number(period))
      return '近期期別不連續，暫停模擬';
  }
  return null;
}
function checkSaved(now,db,h,allow=null){const created=now.toISOString(),addVerification=verificationAppender(h);
 for(const r of h.records){if(allow&&!allow(r))continue;const d=db[r.game];if(!d||d.error)continue;const matches=d.rows.filter(x=>x.date===r.targetDate);if(matches.length!==1||!validActual(r.game,matches[0]))continue;const a=matches[0];if(Date.parse(r.created)>=Date.parse(r.targetDate+'T20:00:00+08:00'))throw Error('late simulation in history');const source=d.sources.get(a.period)||'unknown';const v=resultVerification(d,a);if(r.result){if(v.verificationStatus==='conflict'||JSON.stringify(r.result.actual)!==JSON.stringify(a)){h.review??={};if(!Object.hasOwn(h.review,r.id))h.review[r.id]={observedAt:created,reason:'Result source needs review; original retained'};}else addVerification(r,v,created);continue;}const result={actual:a,source,sourceStatus:d.status,...v,groups:r.groups.map(x=>({main:x.n.filter(n=>a.n.includes(n)),special:r.game==='lotto649'?x.n.includes(a.second):null,second:r.game==='super638'?x.second===a.second:null}))};if(v.verificationStatus!=='conflict'){r.result=result;r.checkedAt=created;}}
 return h;}

// The three portfolios are stored separately from the original eight.
function updateT10(now,db,h,clock){
 const forecast=require('./t10-engine.cjs'), today=day(now);
 h.t10??=[];
 if(!Array.isArray(h.t10)||new Set(h.t10.map(x=>x.id+x.day)).size!==h.t10.length)throw Error('Invalid T10 history');
 h.t10Status={};
 for(const p of h.t10){
  const d=db[p.id];if(!d||d.error||today<p.day)continue;
  const matches=d.rows.filter(x=>x.date===p.day);
  if(matches.length!==1||!validActual(p.id,matches[0]))continue;
  const a=matches[0],v=resultVerification(d,a);
  const same=b=>b.period===a.period&&b.n.join()===a.n.join()&&b.second===a.second;
  if(v.verificationStatus==='conflict'||(p.result&&!same(p.result.actual))){
   p.review=true;continue;
  }
  if(!p.result)p.result={actual:a,checkedAt:now.toISOString(),verification:v.verificationStatus,
   hits:p.groups.map(g=>g.map(x=>({main:intersection(x.n,a.n),extra:p.id==='super638'?x.second===a.second:p.id==='lotto649'&&x.n.includes(a.second)})))};
 }
 for(const id of Object.keys(G)){
  if(!scheduled(id,today)||h.t10.some(x=>x.id===id&&x.day===today))continue;
  const d=db[id],rows=d?.rows?.slice(-10);
  if(+now<Date.parse(today+'T04:00:00+08:00')||+now>=Date.parse(today+'T19:00:00+08:00'))continue;
  if(!rows||rows.length!==10||rows.at(-1).date!==prior(id,today)||inputContinuity(rows,10)||rows.some(x=>!validActual(id,x)||resultVerification(d,x).verificationStatus==='conflict')){
   h.t10Status[id]='前十期資料待核對';continue;
  }
  const locked=today==='2026-12-28'?[{"id":"daily539","day":"2026-12-28","asOf":"2026-12-26","groups":[[{"n":[6,7,12,36,38],"second":null},{"n":[4,9,16,19,34],"second":null},{"n":[14,15,27,37,39],"second":null},{"n":[22,25,26,32,35],"second":null},{"n":[8,23,24,28,30],"second":null},{"n":[2,5,11,13,20],"second":null},{"n":[3,18,21,29,31],"second":null},{"n":[1,17,22,33,36],"second":null}],[{"n":[4,6,19,27,34],"second":null},{"n":[3,7,16,36,38],"second":null},{"n":[12,15,20,24,26],"second":null},{"n":[9,11,28,35,39],"second":null},{"n":[1,7,22,25,30],"second":null},{"n":[8,14,17,32,33],"second":null},{"n":[10,13,18,21,37],"second":null},{"n":[2,5,23,25,34],"second":null}],[{"n":[6,7,16,23,34],"second":null},{"n":[6,16,19,26,36],"second":null},{"n":[7,25,27,29,30],"second":null},{"n":[11,15,34,35,36],"second":null},{"n":[4,14,22,33,38],"second":null},{"n":[3,9,12,26,32],"second":null},{"n":[17,20,30,37,38],"second":null},{"n":[8,19,25,31,39],"second":null}]],"savedAt":"2026-12-27T23:14:11.845Z","backup":true},{"id":"super638","day":"2026-12-28","asOf":"2026-12-24","groups":[[{"n":[5,18,20,25,29,31],"second":5},{"n":[2,13,14,19,22,32],"second":8},{"n":[3,8,9,10,15,28],"second":3},{"n":[7,21,24,30,37,38],"second":6},{"n":[11,12,16,23,27,36],"second":1},{"n":[1,8,25,26,34,35],"second":4},{"n":[4,6,9,18,19,33],"second":7},{"n":[5,15,17,22,33,36],"second":2}],[{"n":[13,15,18,19,24,25],"second":6},{"n":[2,5,14,16,29,35],"second":1},{"n":[8,9,12,20,23,28],"second":4},{"n":[3,5,10,17,25,37],"second":7},{"n":[4,18,21,22,26,31],"second":2},{"n":[7,15,20,30,36,38],"second":5},{"n":[6,13,14,31,32,34],"second":8},{"n":[2,8,24,26,27,29],"second":3}],[{"n":[2,5,8,20,24,31],"second":7},{"n":[7,13,14,15,19,24],"second":2},{"n":[8,9,18,19,26,38],"second":5},{"n":[3,5,22,29,30,32],"second":8},{"n":[10,12,15,18,23,28],"second":3},{"n":[6,13,20,25,29,36],"second":6},{"n":[14,31,33,34,35,37],"second":1},{"n":[1,2,9,11,27,37],"second":4}]],"savedAt":"2026-12-27T23:14:11.845Z","backup":true}].find(x=>x.id===id):null;
  if(locked && (locked.asOf!==rows.at(-1).date||Date.parse(locked.savedAt)>+now)){h.t10Status[id]='早晨備份待核對';continue;}
  const p=locked||forecast(id,today,rows),savedAt=new Date(Math.max(+now,+clock()));
  if(+savedAt>=Date.parse(today+'T19:00:00+08:00'))continue;
  const {backup:flag,...entry}=p;
  h.t10.push({...entry,...(locked?{origin:'t10-view-8e84a3c3',syncedAt:savedAt.toISOString()}:{}),savedAt:locked?.savedAt||savedAt.toISOString(),runId:h.runId,sourceHash:d.hash});
 }
}

function run(now,db,old,clock=()=>now,save=null,save14=null,save15=null){const paired=[],candidates={};const today=day(now),deadline=today>='2026-12-29'?'07:40':'08:00',hour=new Date(now.getTime()+8*3600000).getUTCHours(),created=now.toISOString();const traces={},h=structuredClone(old);h.updated=created;h.runId=process.env.GITHUB_RUN_ID||'local-test';h.status={};checkSaved(now,db,h);updateT10(now,db,h,clock);

 for(const id of Object.keys(G)){const d=db[id];const key=id+'-'+today;const existing=h.records.find(r=>r.id===key);if(existing){const timing=morningTiming(today,existing.generatedAt??existing.created);h.status[id]=timing==='after_deadline'?'已保存當日模擬（'+deadline+' 後）':'已保存當日模擬'+(timing==='before_deadline'?(existing.generatedAt?'（'+deadline+' 前完成運算）':'（'+deadline+' 前建立；舊紀錄未記運算完成時間）'):'');continue;}if(!scheduled(id,today)){h.status[id]='非一般開獎日';continue;}if(hour<4||hour>=19){h.status[id]='非模擬時段（04:00–18:59）';continue;}if(d.error){h.status[id]='資料讀取失敗：'+d.error;continue;}if(d.rows.some(r=>r.date>=today)){h.status[id]='已有當日或更晚資料，不產生事後紀錄';continue;}const rows=d.rows.filter(r=>r.date<today);if(rows.length<100||rows.at(-1)?.date!==prior(id,today)||!validActual(id,rows.at(-1))){h.status[id]='前一期資料不足或過期，暫停模擬；預期 '+prior(id,today);continue;}if(Array.isArray(d.gaps)&&d.gaps.length){h.status[id]='資料回報期別缺漏，暫停模擬';continue;}const extraPeriod=special(id,today,today);if(extraPeriod!==null&&nextPeriod(today,rows.at(-1).period)!==extraPeriod){h.status[id]='加開期別與前期不符，暫停模擬';continue;}const opts={count:8,mode:'lab12',goal:4,allowCrossGroupRepeat:true,window:100,must:[],exclude:[],core:[],odd:[],zones:[],min:null,max:null,tail:false,consecutive:false,cross:true,second:'balance'};const issue=inputContinuity(rows,opts.window);if(issue){h.status[id]=issue;continue;}
 const inputs=Object.values(db);
 if(rows.length<140||inputs.some(x=>x.error||!x.rows?.some(r=>r.date<today)||x.gaps?.length||inputContinuity(x.rows.filter(r=>r.date<today),x.rows.length))){
 h.status[id]='跨彩或歷史資料不足或不連續，暫停模擬';continue;}
 const trace=[[],...range(G[id].max).map(n=>({n,blocked:0,tried:0,best:[]}))];
 if((save||save14)&&today>='2026-12-26')candidates[id]=Array.from({length:8},()=>[]);
 const pool14=save14&&today>='2026-12-30'?Array.from({length:8},()=>[]):null;
 const {result:sim,fit}=labPick(id,today,{...opts,pool14,trace,candidates:candidates[id]},0,db);
 try{
  const rank=range(G[id].max).sort((a,b)=>fit.score[b]-fit.score[a]||a-b);
  traces[id]=trace.slice(1).map(({n,blocked,tried,best})=>{
   const weak=fit.models.filter(m=>m.w>0&&fit.F[m.key]?.[n]<0).sort((a,b)=>a.w*fit.F[a.key][n]-b.w*fit.F[b.key][n])[0];
   const gaps=best.flatMap((v,i)=>[trace[0][i]-v]);
   return {n,rank:rank.indexOf(n)+1,weak:weak?.key??null,blocked,tried,gap:gaps.length?+Math.min(...gaps).toFixed(5):null};
  });
 }catch(e){console.warn('trace unavailable',e.message)}
 const generatedAt=new Date(Math.max(+now,+clock())).toISOString();if(Date.parse(generatedAt)>=Date.parse(today+'T19:00:00+08:00')){h.status[id]='已超過模擬時段，不保存事後模擬';continue;}const morningDeadline=morningTiming(today,generatedAt);h.records.push({id:key,game:id,targetDate:today,created,generatedAt,morningDeadline,runId:h.runId,asOf:rows.at(-1).date,asOfPeriod:rows.at(-1).period,sourceStatus:d.status,failedMonths:d.failed,sourceHash:d.hash,strategy:'lab12',engineVersion:'12.6.2',repeatPolicy:'allow-cross-group-v1',goal:4,cross:true,inputHashes:Object.fromEntries(Object.keys(G).map(s=>[s,db[s].hash])),count:8,window:100,groups:sim.groups,result:null});
 if(today>="2026-12-29")paired.push({id,opts,fit,pool14,base:h.records.at(-1)});
 h.status[id]='已新增 8 組零元模擬'+(morningDeadline==='before_deadline'?'（'+deadline+' 前完成運算）':'（'+deadline+' 後補跑）');}
 try{
  const work={t10:h.t10,runId:h.runId,arena:structuredClone(h.arena||[])};
  require('./arena.cjs').update(work,db,now,clock,resultVerification,inputContinuity);
  h.arena=work.arena;h.arenaStatus=work.arenaStatus;
 }catch(e){console.error('Arena isolated:',e.message);h.arenaStatus={error:'擂台暫停，原版照常'};}
 try{require('./four.cjs').append(h,db,now,clock,labFit,labPick)}catch(e){console.error('Four isolated:',e.message)}
 try{require('./theory127.cjs').append(h,now,clock)}catch(e){console.error('Theory 12.7 isolated:',e.message)}
 try{require('./combo128.cjs').append(h,db,now,clock)}catch(e){console.error('Combo 12.8 isolated',e.message)}
 try{require('./cross129.cjs').append(h,db,now,clock,inputContinuity,resultVerification,traces)}catch(e){console.error('Cross 12.9 isolated',e.message)}
 if(save)try{require('./rank130.cjs').append(h,now,clock,candidates,save)}catch(e){console.error('V13 isolated',e.message)}
 try{require('./power132.js').append(h,db.super638,now,clock,prior,inputContinuity,resultVerification)}catch(e){console.error('Power132 isolated',e.message)}
 if(save14)try{require('./v14.cjs').append(h,paired,candidates,db,clock,save14)}
 catch(e){console.error('V14 isolated',e.message)}
 if(save15)for(const item of paired)try{
  require('./v15.cjs').lock(h,item,db,clock,save15);
 }catch(e){console.error('V15 isolated',item.id,e.message);(h.researchErrors??={})[item.base.id]='V15 '+e.message}
 // Run last. Only newly created baselines qualify, never replay historical records.
 for(const {id,opts,fit,base} of paired)try{
  if(h.window133?.some(r=>r.id===id&&r.day===today))continue;
  const groups=labPick(id,today,{...opts,window:10},0,db,fit).result.groups;
  const {k,max}=G[id];
  if(groups.length!==8||new Set(groups.map(t=>t.n.join(','))).size!==8||
    groups.some((t,i)=>t.n.length!==k||new Set(t.n).size!==k||
      t.n.some(n=>!Number.isInteger(n)||n<1||n>max)||t.second!==base.groups[i].second))
    throw Error('Invalid paired groups');
  const saved=new Date(Math.max(+now,+clock()));
  if(+saved>=Date.parse(today+'T19:00:00+08:00')||+saved<Date.parse(base.generatedAt))continue;
  (h.window133??=[]).push({version:1,id,day:today,recordId:base.id,window:10,
    savedAt:saved.toISOString(),runId:h.runId,sourceHash:base.sourceHash,
    periods:db[id].rows.slice(-10).map(t=>t.period),groups});
 }catch(e){console.error('Window133 isolated',id,e.message)}
 return h;}
function main(){const db=loadDb(),old=fs.existsSync(dest)?JSON.parse(fs.readFileSync(dest,'utf8')):{version:1,records:[]};if(old.version!==1||!Array.isArray(old.records)||new Set(old.records.map(r=>r.id)).size!==old.records.length)throw Error('Invalid history; refusing overwrite');const h=run(new Date(),db,old,()=>new Date(),(id,data)=>require('./rank130.cjs').archive(id,data),(id,data)=>require('./v14.cjs').saveFile(id,data),(id,data)=>require('./v15.cjs').saveFile(id,data));
try{require('./w01.cjs').append(h,db,()=>new Date())}catch(e){console.error('W01 isolated',e.message)}
try{require('./v15.cjs').review(h,db,resultVerification)}catch(e){console.error('V15 review',e.message)}
for(const r of h.records.filter(x=>x.targetDate===day(new Date())&&x.targetDate>='2027-01-03')){
 const missing=['v14','w01','v15'].filter(k=>!h[k]?.some(x=>x.id===r.id));
 if(missing.length)console.warn('::warning::'+r.id+' 缺少事前封存 '+missing.join(',')+'，不補造');
}
fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest+'.tmp',JSON.stringify(h,null,2)+'\n');fs.renameSync(dest+'.tmp',dest);console.log(JSON.stringify(h.status));console.log('Saved',h.records.length,'records; checked',h.records.filter(r=>r.result).length);}
module.exports={run,loadDb,prior,checkSaved,resultVerification,labPick,generate,seeded};
if(require.main===module)main();
