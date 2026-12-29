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

// Consecutive fixtures, including a year boundary. Never write to data/.
function sample(id,date,period,n,second=null){
 db[id].rows.push({date,period:String(period),n,second,first:n[0]});
}
sample('daily539',day,115000315,[7,8,10,22,33]);
function checkDay(date,game,limit){
 const stamp=new Date(date+'T06:21:00+08:00'),files=new Map();
 const expected=engine.run(stamp,db,old);
 const history=engine.run(stamp,db,old,()=>stamp,()=>{},(id,data)=>files.set(id,JSON.parse(data)));
 assert.deepEqual(history.records,expected.records);
 assert.equal(files.size,2);
 assert.equal(history.v14.length,2);
 const row=files.get(game+'-'+date),base=history.records.find(t=>t.game===game);
 assert.deepEqual(row.sets.A,base.groups.map(t=>t.n));
 assert.equal(row.counts.A,row.counts.F);
 assert.equal(row.counts.C,limit);assert.equal(row.counts.D,limit);
 assert.equal(row.ranks.length,game==='super638'?38:49);
 if(game==='super638')assert.deepEqual(row.second,base.groups.map(t=>t.second));
 else assert.equal(row.second,null);
 for(const k of ['A','B','C','D']){
  const list=row.sets[k];
  assert.equal(list.length,8);
  assert.equal(new Set(list.map(a=>a.join())).size,8);
  for(const [j,a] of list.entries()){
   assert(row.rounds[j].some(t=>t[0].join()===a.join())||row.restored[j].some(t=>t[1].join()===a.join()));
   if(k==='C'||k==='D')assert(list.slice(0,j).every(b=>b.filter(n=>a.includes(n)).length<2));
  }
 }
 console.log(date,game,row.counts,row.support);
 return {history,files};
}
checkDay('2026-12-31','super638',61064);
sample('daily539','2026-12-31',115000316,[4,6,7,11,30]);
sample('super638','2026-12-31',115000105,[1,5,7,21,25,29],3);
checkDay('2027-01-01','lotto649',110432);

// Replay a sparse, original (non-holdout) baseline and simulate a repeat
// of the first winning ticket in a later round. A must skip that ticket.
const date='2026-12-25';
const archive=require('./data/daily-auto/history.json');
const base=archive.records.find(r=>r.id==='daily539-'+date);
const make=()=>Array.from({length:8},()=>[]);
const candidates=make(),pool=make();
const opts={goal:4,allowCrossGroupRepeat:true,window:100,must:[],exclude:[],core:[],odd:[],zones:[],min:null,max:null,tail:false,consecutive:false,cross:true,second:'balance',candidates,pool14:pool};
const replay=engine.labPick('daily539',date,opts,0,db);
assert.deepEqual(replay.result.groups,base.groups);
pool[1].unshift(base.groups[0].n);
const test=v.build(base,replay.fit,candidates,db.daily539.rows,pool,db.daily539.verifiedOrders);
assert.equal(test.detail.n,2);
assert(test.detail.delta[35]>0);
assert.deepEqual(test.detail.restored[1][0],[0,base.groups[0].n]);
assert.deepEqual(test.sets.A,base.groups.map(t=>t.n));
console.log('Verified sparse score change and recovered duplicate.');
