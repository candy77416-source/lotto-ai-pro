'use strict';
const assert=require('node:assert/strict'),v=require('./v14.cjs'),engine=require('./daily_auto.cjs');
const db=engine.loadDb(),day='2026-12-30',now=new Date(day+'T04:05:00+08:00');
for(const d of Object.values(db))d.rows=d.rows.filter(r=>r.date<'2026-12-29');
db.daily539.rows.push({date:'2026-12-29',period:'115000314',n:[1,3,4,7,8],first:4,second:null});
db.lotto649.rows.push({date:'2026-12-29',period:'115000118',n:[1,5,10,17,33,43],second:8,first:5});
const old={version:1,records:[]};
let data, count=0;
const save=(id,s)=>{count++;data=s};
const h=engine.run(now,db,old,()=>now,null,save);
assert.equal(count,1,JSON.stringify(h.status));
assert.deepEqual(old,{version:1,records:[]});
const x=JSON.parse(data);
assert.deepEqual(x.sets.A,h.records[0].groups.map(t=>t.n));
assert.equal(x.counts.A,x.counts.F);
assert.equal(x.counts.C,1368);assert.equal(x.counts.D,1368);
assert.deepEqual(engine.run(now,db,h,()=>now,null,save).v14,h.v14);
assert.equal(count,1);
const late=new Date(day+'T07:40:00+08:00');
assert(!engine.run(late,db,old,()=>late,null,save).v14);
assert.equal(count,1);
const broken=engine.run(now,db,old,()=>now,null,()=>{throw Error('expected test error')});
assert(!broken.v14);assert.deepEqual(broken.records,h.records);
const rounds=x.sets.A.map(a=>[{a,v:1}]);
rounds[7].push({a:[3,13,19,23,27],v:1});
assert.deepEqual(v.select(rounds,false,'s'),v.select(rounds.map(t=>t.slice().reverse()),false,'s'));
const saved=JSON.parse(data);
assert.equal(saved.rounds.length,8);
assert.equal(saved.ranks.length,39);
for(const k of ['A','B','C','D']){
 saved.sets[k].forEach((a,i)=>assert(saved.rounds[i].some(t=>t[0].join()===a.join())));
}
for(const [i,a] of saved.sets.A.entries()){
 assert.deepEqual(a.map(n=>saved.perm[n-1]).sort((x,y)=>x-y),saved.sets.F[i]);
}
console.log('V14 passed',x.counts);
