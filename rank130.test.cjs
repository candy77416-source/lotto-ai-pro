'use strict';
const assert=require('node:assert/strict');
const {run,loadDb,prior}=require('./daily_auto.cjs');
const u=require('./four-view.js'),{inspect}=require('./rank130.js');
const {cover}=require('./theory127.cjs');
const db=loadDb(),h={version:1,records:[]};
const flat=g=>g.flatMap(t=>t.n).sort((a,b)=>a-b);
for(const [id,day] of Object.entries({daily539:'2026-12-26',lotto649:'2026-12-29',super638:'2026-12-28'})){
 const time=new Date(day+'T07:01:00+08:00');
 const data=structuredClone(db);
 for(const [game,d] of Object.entries(data)){
  d.rows=d.rows.filter(x=>x.date<day);
  const dates=[];
  for(let date=prior(game,day);date>d.rows.at(-1).date;date=prior(game,date))dates.unshift(date);
  for(const date of dates)d.rows.push({...d.rows.at(-1),date,period:String(Number(d.rows.at(-1).period)+1)});
 }
 const {audit,quotas,bands,show}=require('./rank130.js');
 const files=new Map(),save=(k,v)=>{assert(!files.has(k));files.set(k,v)};
 const one=run(time,data,h,()=>time,save);
 const r=one.rank130?.find(t=>t.id===id);
 assert(r,JSON.stringify(one.rank130Status));
 const before=inspect(one,r,u);
 assert(before&&!before.actual);
 const raw=files.get(r.recordId),archive=JSON.parse(raw);
 assert.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),r.digest);
 assert.deepEqual(one.records,run(time,data,h).records);
 assert.deepEqual(run(time,data,one,()=>time,save).rank130,one.rank130);
 assert(!run(time,data,h,()=>new Date(day+'T19:00:00+08:00'),save).rank130);
 const b=one.records.find(t=>t.id===r.recordId),a=one.arena.find(t=>t.id===id);
 const actual={date:day,period:'fixture',n:b.groups[0].n,second:id==='super638'?b.groups[0].second:id==='lotto649'?[1,2,3,4,5,6,7].find(x=>!b.groups[0].n.includes(x)):null};
 b.result={actual};assert(!inspect(one,r,u).actual);
 a.actual=actual;a.source='中信';
 const ok=inspect(one,r,u);
 assert(ok.actual);
 const out=audit(ok,archive);
 assert(out.hits.some(x=>x.hit===actual.n.length&&x.j===0));
 assert.equal(out.total,r.sizes.reduce((s,n)=>s+n));
 assert.deepEqual(r.sets.mixed.map(g=>bands(ok.order).map(band=>g.n.filter(x=>band.includes(x)).length)),quotas(id));
 for(const g of Object.values(r.sets))assert.deepEqual(g.map(t=>t.second),b.groups.map(t=>t.second));
 const make=(tag,textContent)=>({tag,textContent,children:[],dataset:{}});
 const root=make('root'),add=(p,t,s)=>{const z=make(t,s);p.children.push(z);return z};
 show(root,one,id,{...u,add});
 const all=z=>[z,...z.children.flatMap(all)];
 assert(all(root).some(t=>t.textContent?.includes('已核對 fixture')));
 a.review=true;assert(!inspect(one,r,u));delete a.review;
 a.actual={...actual,period:'wrong'};assert(!inspect(one,r,u).actual);
 assert(!inspect(one,{...r,savedAt:day+'T20:00:00+08:00'},u));
 console.log('PASS',id,out.total,raw.length);
}
