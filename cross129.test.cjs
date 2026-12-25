'use strict';
const assert=require('node:assert/strict');
const {run,loadDb,prior}=require('./daily_auto.cjs');
const u=require('./four-view.js'),{inspect}=require('./cross129-view.js');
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
 const one=run(time,data,h);
 assert.deepEqual(h,{version:1,records:[]});
 const r=one.cross129?.find(x=>x.id===id);
 assert(r,JSON.stringify([one.status,one.arenaStatus,one.cross129Status]));
 assert(inspect(one,r,u));
 assert(r.trace.every(q=>q.tried>0&&q.gap>=0&&Number.isFinite(q.gap)));
 const {base,layout,random,both}=r.sets;
 assert.deepEqual(flat(base),flat(layout));assert.deepEqual(flat(random),flat(both));
 assert.equal(r.periods.length,10);
 for(const [k,g] of Object.entries(r.sets)){
  assert(u.validGroups(g,id));assert.deepEqual(g.map(t=>t.second),base.map(t=>t.second));
  if(k.startsWith('p')&&/^p\d/.test(k))assert.equal(new Set(flat(g)).size,Number(k.slice(1)));
  assert.equal(cover(g,id==='daily539'?39:id==='super638'?38:49),r.quality[k].outcomes);
 }
 assert(r.quality.cap.peak<=4);
 assert.deepEqual(run(time,data,one).cross129,one.cross129);
 assert(!run(new Date(day+'T20:00:00+08:00'),data,h).cross129);
 assert(!run(time,data,h,()=>new Date(day+'T19:00:00+08:00')).cross129);
 const a=one.arena.find(x=>x.id===id),b=one.records.find(x=>x.id===r.recordId);
 const actual={date:day,period:'mock',n:base[0].n,second:id==='super638'?base[0].second:id==='lotto649'?[1,2,3,4,5,6,7].find(x=>!base[0].n.includes(x)):null};
 b.result={actual};assert(!inspect(one,r,u).actual);
 a.source='台彩';a.actual=actual;assert(inspect(one,r,u).actual);
 a.review=true;assert(!inspect(one,r,u));delete a.review;
 a.actual={...actual,period:'wrong'};assert(!inspect(one,r,u).actual);
 assert(!inspect(one,{...r,savedAt:day+'T20:00:00+08:00'},u));
 console.log('PASS',id,r.quality.base,r.quality.layout);
}
