'use strict';
const assert=require('node:assert/strict'),v=require('./v15.cjs'),e=require('./daily_auto.cjs');
const db=e.loadDb();
for(const d of Object.values(db))d.rows=d.rows.filter(r=>r.date<'2027-01-02');
const then=new Date('2027-01-02T05:50:08+08:00');
let archived;
const h=e.run(then,db,{version:1,records:[]},()=>then,null,(id,s)=>archived=JSON.parse(s));
assert.equal(archived.counts.C,1368);
assert.deepEqual(archived.sets.A,require('./data/daily-auto/history.json').records.find(x=>x.id==='daily539-2027-01-02').groups.map(g=>g.n));
const day='2027-01-04',now=new Date(day+'T05:00:00+08:00');
for(const [game,max,k,total] of [['daily539',39,5,575757],['lotto649',49,6,13983816],['super638',38,6,2760681]]){
 const fit={score:Array(max+1).fill(0),F:{},models:[]};
 const id=game+'-'+day,base={id,targetDate:day,game,runId:'test',sourceHash:'x',asOf:'2027-01-01',generatedAt:now.toISOString(),groups:Array.from({length:8},(_,i)=>({n:Array.from({length:k},(_,j)=>i+j+1),second:i+1}))};
 const history={runId:'test',records:[base]},input={[game]:{hash:'x',rows:[{date:base.asOf,n:base.groups[0].n}]}};
 let body;
 v.lock(history,{base,fit},input,()=>now,(_,s)=>body=s);
 assert(v.valid(history.v15[0].sets,game));
 v.lock(history,{base,fit},input,()=>now,()=>assert.fail());
 v.lock({...history,v15:[]},{base,fit},input,()=>new Date(day+'T07:40:00+08:00'),()=>assert.fail());
 const flat=v.scan(game,[fit.score.slice(1)],[],base.groups[0].n)[0];
 assert.equal(flat.rank,1);assert.equal(flat.ties,total);
 assert(Math.abs(flat.loss-Math.log(total*(game==='super638'?8:1)))<1e-8);
 console.log(game,'OK',body.length);
}
