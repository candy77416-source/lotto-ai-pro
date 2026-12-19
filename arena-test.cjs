'use strict';
const assert=require('node:assert/strict');
const {run,loadDb}=require('./daily_auto.cjs');

const fs=require('node:fs');
const db=loadDb();
const blank={version:1,records:[],t10:[]};
const days={daily539:'2026-12-19',lotto649:'2026-12-18',super638:'2026-12-17'};
const combined=[];
for(const [id,day] of Object.entries(days)){
 const cut=structuredClone(db);
 for(const d of Object.values(cut))d.rows=d.rows.filter(x=>x.date<day);
 const time=new Date(day+'T07:00:00+08:00');
 const h=run(time,cut,blank);
 const r=h.arena.find(x=>x.id===id);
 assert(r&&r.fromDate<day,id);
 const key=t=>t.n.join(',');
 for(const set of Object.values(r.sets)){
  assert.equal(new Set(set.map(key)).size,8);
  const count=new Map();
  for(const t of set){
   assert.equal(new Set(t.n).size,id==='daily539'?5:6);
   for(const n of t.n){assert(n>=1&&n<={daily539:39,lotto649:49,super638:38}[id]);count.set(n,(count.get(n)||0)+1)}
   if(id==='super638')assert(t.second>=1&&t.second<=8);
  }
  assert([...count.values()].every(x=>x===2));
 }
 const numbers=set=>set.flatMap(t=>t.n).sort();
 assert.deepEqual(numbers(r.sets.vote),numbers(r.sets.tight));
 assert.deepEqual(numbers(r.sets.plain),numbers(r.sets.shuffleTight));
 assert.deepEqual(run(time,cut,h).arena,h.arena);
 const late=new Date(day+'T19:00:00+08:00');
 assert.equal(run(late,cut,blank).arena.length,0);
 assert.equal(run(time,cut,blank,()=>late).arena.length,0);
 assert(!run(time,db,blank).arena.some(x=>x.id===id));
 const changed=structuredClone(db),row=changed[id].rows.find(a=>a.date===day);
 changed[id].verifications.set(row.period,{officialVerified:true});
 const scored=run(new Date(day+'T23:30:00+08:00'),changed,h);
 const s=scored.arena.find(x=>x.id===id);
 assert.deepEqual(s.actual,row);assert.deepEqual(s.sets,r.sets);
 combined.push(s);
 const check=structuredClone(changed);
 check[id].rows.find(x=>x.date===day).n.reverse();
 assert(run(late,check,scored).arena.find(x=>x.id===id).review);
}
if(process.env.ARENA_FIXTURE)fs.writeFileSync(process.env.ARENA_FIXTURE,JSON.stringify({...blank,updated:new Date().toISOString(),arena:combined}));
console.log('Arena tests passed');