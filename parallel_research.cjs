'use strict';
// V10.2 prospective, zero-cost research. Never writes daily-auto or draw databases.
const fs=require('node:fs'), crypto=require('node:crypto'), path=require('node:path');
const {loadDb,prior}=require('./daily_auto.cjs');
const G={lotto649:{max:49,k:6},daily539:{max:39,k:5},super638:{max:38,k:6}};
const names=['combined','random','hotcold','gap','pair','triple','core','coverage'];
const dest='data/parallel-research/history.json', dailyFile='data/daily-auto/history.json';
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const dateAt=n=>new Date(n.getTime()+8*3600000).toISOString().slice(0,10);
const cutoff=d=>Date.parse(d+'T19:00:00+08:00');
const pool=g=>Array.from({length:g.max},(_,i)=>i+1);
const sort=a=>[...a].sort((a,b)=>a-b);
function rng(seed){let c=0;return n=>{if(!Number.isInteger(n)||n<1)throw Error('bad RNG bound');const limit=Math.floor(4294967296/n)*n;let x;do{x=crypto.createHash('sha256').update(seed+'|'+c++).digest().readUInt32LE();}while(x>=limit);return x%n;};}
function sample(a,k,r){a=[...a];for(let i=0;i<k;i++){const j=i+r(a.length-i);[a[i],a[j]]=[a[j],a[i]];}return a.slice(0,k);}
function combos(a,k){const out=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){if(k===2)out.push(a[i]*50+a[j]);else for(let l=j+1;l<a.length;l++)out.push(a[i]*2500+a[j]*50+a[l]);}return out;}
function valid(id,t){const g=G[id];return Array.isArray(t?.n)&&t.n.length===g.k&&new Set(t.n).size===g.k&&t.n.every(x=>Number.isInteger(x)&&x>=1&&x<=g.max)&&(id==='super638'?Number.isInteger(t.second)&&t.second>=1&&t.second<=8:t.second==null);}
function validGroups(id,a){return Array.isArray(a)&&a.length===8&&a.every(t=>valid(id,t))&&new Set(a.map(t=>sort(t.n).join(','))).size===8;}
function actualValid(id,a){return !!a&&valid(id,{n:a.n,second:id==='super638'?a.second:null})&&(id!=='lotto649'||Number.isInteger(a.second)&&a.second>=1&&a.second<=49&&!a.n.includes(a.second));}
function generate(id,rows,mode,seed){const g=G[id],p=pool(g),r=rng(seed),f=Array(g.max+1).fill(0),gap=Array(g.max+1).fill(rows.length),pairs=new Map(),triples=new Map(),seen=new Set(),used=new Set(),up=new Set(),ut=new Set(),out=[];
 rows.forEach((x,i)=>{for(const n of x.n){f[n]++;gap[n]=rows.length-1-i;}for(const c of combos(x.n,2))pairs.set(c,(pairs.get(c)||0)+1);for(const c of combos(x.n,3))triples.set(c,(triples.get(c)||0)+1);});
 const core=[...p].sort((a,b)=>f[b]-f[a]||gap[a]-gap[b]||a-b).slice(0,2);
 const secondOrder=id==='super638'?sample([1,2,3,4,5,6,7,8],8,r):[];
 for(let i=0;i<8;i++){let best=null,hi=-Infinity;const fixed=mode==='core'&&i<4?core:[],rest=p.filter(n=>!fixed.includes(n));for(let j=0;j<420;j++){const a=sort([...fixed,...sample(rest,g.k-fixed.length,r)]);if(seen.has(a.join(',')))continue;const ps=combos(a,2),ts=combos(a,3);let v=0;if(mode==='hotcold')v=a.reduce((s,n)=>s+(i<4?f[n]:-f[n]),0);else if(mode==='gap')v=a.reduce((s,n)=>s+gap[n],0);else if(mode==='pair')v=ps.reduce((s,n)=>s+(pairs.get(n)||0),0);else if(mode==='triple')v=ts.reduce((s,n)=>s+(triples.get(n)||0),0);else if(mode==='coverage')v=a.filter(n=>!used.has(n)).length*100+ps.filter(n=>!up.has(n)).length+ts.filter(n=>!ut.has(n)).length/100;if(v>hi){best=a;hi=v;}if(mode==='random'||mode==='core')break;}
 if(!best)throw Error('candidate search exhausted');seen.add(best.join(','));best.forEach(n=>used.add(n));combos(best,2).forEach(n=>up.add(n));combos(best,3).forEach(n=>ut.add(n));out.push({n:best,second:id==='super638'?(mode==='random'?1+r(8):secondOrder[i]):null});}
 return out;}
function grade(id,groups,a){let hits=0,wins=0,max=0;const hist=Array(G[id].k+1).fill(0);for(const t of groups){const h=t.n.filter(n=>a.n.includes(n)).length,s=id==='lotto649'?t.n.includes(a.second):id==='super638'?t.second===a.second:false;hits+=h;hist[h]++;max=Math.max(max,h);wins+=Number(id==='daily539'?h>=2:id==='lotto649'?h>=3||(h===2&&s):h>=3||(h>=1&&s));}return{hits,wins,max,hist};}
function status(d,a){const u=d.updateStatus||{},v=d.verifications?.get(a.period);if((u.cross_verification_status==='conflict'||u.verification?.latest==='conflict')&&(u.latest_draw===a.date||u.cross_verification_expected===a.date||u.public_latest_date===a.date))return 'conflict';return v?.officialVerified?'official':v?.crossVerification?'matched':v?.issuerVerified?'issuer':'unverified';}
function verificationIndex(h) {
 const entries=h.verificationLog??[];
 if(!Array.isArray(entries))throw Error('Invalid append-only verification log');
 const base=new Set(h.records.map(r=>r.id)),out=new Map();
 for(const e of entries){
  if(!base.has(e?.recordId)||!Number.isFinite(Date.parse(e.checkedAt))||!e.result||typeof e.result.verificationStatus!=='string')throw Error('Invalid verification event');
  out.set(e.recordId,e);
 }
 return out;
}
function validate(h){if(h.version!==1||!Array.isArray(h.records)||new Set(h.records.map(r=>r.id)).size!==h.records.length)throw Error('Invalid research history');for(const r of h.records){if(!G[r.game]||r.id!==r.game+'-'+r.targetDate||!Number.isFinite(Date.parse(r.created))||Date.parse(r.created)>=cutoff(r.targetDate)||!names.every(n=>validGroups(r.game,r.strategies?.[n])))throw Error('Invalid saved research record: '+r.id);}return h;}
function run(now,db,old,daily){const h=structuredClone(validate(old)),today=dateAt(now),created=now.toISOString();h.updated=created;h.status={};h.runId=process.env.GITHUB_RUN_ID||'local-test';
 const current=verificationIndex(h);
 for(const r of h.records){
  const d=db[r.game];if(!d||d.error)continue;
  const m=d.rows.filter(a=>a.date===r.targetDate);if(m.length!==1||!actualValid(r.game,m[0]))continue;
  const a=m[0],observed=status(d,a),last=current.get(r.id),previous=last?.result??r.result;
  const changed=previous?.actual&&JSON.stringify(previous.actual)!==JSON.stringify(a);
  const next=changed||observed==='conflict'
    ?{...(previous||{actual:a}),verificationStatus:'conflict'}
    :{actual:a,verificationStatus:observed,grades:Object.fromEntries(names.map(n=>[n,grade(r.game,r.strategies[n],a)]))};
  if(JSON.stringify(previous)===JSON.stringify(next))continue;
  const event={recordId:r.id,checkedAt:created,sourceHash:d.hash??null,result:next};
  if(changed||observed==='conflict')event.observedActual=a;
  (h.verificationLog??=[]).push(event);current.set(r.id,event);
 }
 for(const id of Object.keys(G)){const key=id+'-'+today,d=db[id];if(h.records.some(r=>r.id===key)){h.status[id]='已保存，不重產';continue;}const src=(daily.records||[]).find(r=>r.id===key);if(!src){h.status[id]='尚無當日原版8組／非開獎日';continue;}if(now.getTime()>=cutoff(today)||!Number.isFinite(Date.parse(src.created))||Date.parse(src.created)>now.getTime()||Date.parse(src.created)>=cutoff(today)){h.status[id]='已過19:00截止，不補做';continue;}if(!d||d.error||d.rows.some(r=>r.date>=today)||d.hash!==src.sourceHash||src.strategy!=='combined'||src.window!==100||!validGroups(id,src.groups)||src.asOf!==prior(id,today)){h.status[id]='原版資料快照或條件不一致，跳過';continue;}const rows=d.rows.filter(r=>r.date<today).slice(-100);if(rows.length!==100||rows.at(-1)?.period!==src.asOfPeriod||!actualValid(id,rows.at(-1))||!Array.isArray(d.gaps)||d.gaps.length||status(d,rows.at(-1))==='conflict'){h.status[id]='前期資料不足或衝突，跳過';continue;}const seed=hash('parallel-v1|'+key+'|'+d.hash),strategies={combined:structuredClone(src.groups)};for(const n of names.slice(1))strategies[n]=generate(id,rows,n,seed+'|'+n);h.records.push({id:key,game:id,targetDate:today,created,runId:h.runId,originalCreated:src.created,sourceHash:d.hash,asOf:src.asOf,asOfPeriod:src.asOfPeriod,window:100,sourceStatus:d.status,strategies,result:null});h.status[id]='已保存8策略×8組（含原版）';}
 return validate(h);}
function main(){const daily=JSON.parse(fs.readFileSync(dailyFile,'utf8'));if(daily.version!==1||!Array.isArray(daily.records))throw Error('Invalid original daily history');const old=fs.existsSync(dest)?JSON.parse(fs.readFileSync(dest,'utf8')):{version:1,records:[]};const h=run(new Date(),loadDb(),old,daily);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest+'.tmp',JSON.stringify(h,null,2)+'\n');fs.renameSync(dest+'.tmp',dest);console.log(JSON.stringify(h.status));const checked=verificationIndex(h);console.log('Research saved',h.records.length,'draws; checked',h.records.filter(r=>{const result=checked.get(r.id)?.result??r.result;return result&&result.verificationStatus!=='conflict';}).length);}
if(require.main===module)main();module.exports={run,grade,generate,validate,names,verificationIndex};
