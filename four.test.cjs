'use strict';
const assert=require('node:assert/strict');
const {cost,rearrange,rename,append}=require('./four.cjs');
const h=require('./data/daily-auto/history.json');
const freq=g=>g.flatMap(t=>t.n).sort();
const overlaps=g=>g.flatMap(x=>g.map(y=>x.n.filter(n=>y.n.includes(n)).length));
for(const r of h.records){
 const b=r.groups,l=rearrange(b),max={daily539:39,super638:38,lotto649:49}[r.game];
 const s=rename(b,max,'four1/'+r.game+'/'+r.targetDate);
 assert.deepEqual(freq(b),freq(l));assert.deepEqual(overlaps(b),overlaps(s));assert.ok(cost(l)<=cost(b));
 const saved=h.four.find(x=>x.recordId===r.id);
 if(saved){assert.deepEqual(saved.sets.layout,l);assert.deepEqual(saved.sets.random,s)}
 for(const g of [l,s,...Object.values(saved?.sets||{})]){
  assert.deepEqual(g.map(t=>t.second),b.map(t=>t.second));
  assert.equal(new Set(g.map(t=>t.n.join())).size,8);
  for(const t of g){assert.equal(new Set(t.n).size,b[0].n.length);assert(t.n.every(n=>Number.isInteger(n)&&n>0&&n<=max))}
 }
}
const end=new Date('2026-12-22T19:00:00+08:00'),empty={};
append(empty,{},end,()=>end);assert.deepEqual(empty,{});
console.log('OK',h.records.length,h.four.length)
