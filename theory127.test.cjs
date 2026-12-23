'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs');
const t=require('./theory127.cjs'), view=require('./four-view.js');
const h=require('./data/daily-auto/history.json'), launch=require('./data/daily-auto/repeat-launch-2026-12-23.json'), pilot=require('./data/daily-auto/theory127-launch-2026-12-23.json');
const freq=g=>g.flatMap(t=>t.n).sort((a,b)=>a-b);
const overlaps=g=>g.map(x=>g.map(y=>x.n.filter(n=>y.n.includes(n)).length));
const numbers=g=>g.map(t=>t.second);
function checks(id,base,result){
 assert.ok(view.validGroups(result.layout,id));assert.ok(view.validGroups(result.random,id));
 assert.equal(new Set(result.layout.map(t=>t.n.join())).size,8);
 assert.deepEqual(freq(base),freq(result.layout));
 assert.deepEqual(overlaps(base),overlaps(result.random));
 assert.deepEqual(numbers(base),numbers(result.layout));assert.deepEqual(numbers(base),numbers(result.random));
 if(id!=='daily539')for(const g of [result.layout,result.random])assert.ok(g.every(t=>t.n.some(n=>n%2)&&t.n.some(n=>!(n%2))));
 assert.ok(result.coverage.layout>=result.coverage.base);
 assert.equal(t.cover(result.random,({daily539:39,lotto649:49,super638:38})[id]),result.coverage.base);
}
checks('daily539',launch.groups,pilot);
assert.deepEqual(pilot.coverage,{base:1300,layout:1352,random:1300});
for(const [id,day] of [['daily539','2026-12-24'],['lotto649','2026-12-25'],['super638','2026-12-24']]){
 const base=h.records.find(r=>r.game===id&&r.groups.every(t=>id==='daily539'||t.n.some(n=>n%2)&&t.n.some(n=>!(n%2))));
 const at=day+'T07:05:00+08:00',date=new Date(at);
 const next={...base,id:id+'-'+day,generatedAt:date.toISOString(),targetDate:day,result:null,review:null};
 const fake={records:[next],four:[{id,day,recordId:next.id,savedAt:date.toISOString()}]};const old=structuredClone(fake);
 t.append(fake,date,()=>date);assert.equal(fake.theory127.length,1);checks(id,base.groups,fake.theory127[0]);
 t.append(fake,date,()=>date);assert.equal(fake.theory127.length,1);
 assert.deepEqual(fake.records,old.records);assert.deepEqual(fake.four,old.four);
 const late=new Date(day+'T19:00:00+08:00');t.append(old,late,()=>late);assert.equal(old.theory127,undefined);
}
const node=(tag)=>({tag,textContent:'',children:[],setAttribute(){},append(x){this.children.push(x)},replaceChildren(){this.children=[]}});
const root=node('root');global.document={getElementById:()=>root,createElement:node};
view.theory(h,launch,pilot);
let c=root.children.filter(x=>x.tag==='section');
assert.deepEqual(c.map(x=>x.children[0].textContent),['原來的八組','① 同號重排','② 同排法換號']);
assert.ok(c.every(x=>x.children.find(y=>y.tag==='details').children.filter(y=>y.className==='fourRow').length===8));
root.children[0].children[2].onclick();
assert.ok(root.children.some(x=>x.textContent.includes('第二區固定')));
assert.ok(root.children.some(x=>x.textContent.includes('下次符合開獎')));
assert.equal(view.theoryRow(h,{...pilot,savedAt:'2026-12-23T19:00:00+08:00'},launch),null);
assert.match(fs.readFileSync('index.html','utf8'),/更多研究與舊紀錄/);
console.log('PASS: today 1300/1352/1300; future three lotteries, labels, 8 groups, same-frequency/same-structure, zone two, cutoff, repeats and old history.');
