'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {run,loadDb,labPick,generate,seeded}=require('./daily_auto.cjs');
const {validGroups}=require('./four-view.js');
const html=fs.readFileSync('index.html','utf8'),backend=fs.readFileSync('daily_auto.cjs','utf8');
const chunk=(s)=>s.slice(s.indexOf('function generate('),s.indexOf('return{groups:out,coverage:',s.indexOf('function generate('))).trim();
assert.equal(chunk(html),chunk(backend),'browser and scheduled scoring identical');
for(const x of ['id="labRun"','allowCrossGroupRepeat=true','不必把所有號碼用完','重新載入新版 APP','four-view.js?v=1262'])assert.ok(html.includes(x));
new vm.Script(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
const db=loadDb(),history=require('./data/daily-auto/history.json'),old=JSON.stringify(history);
const examples={daily539:[39,5,'2026-12-24'],lotto649:[49,6,'2026-12-25'],super638:[38,6,'2026-12-24']};
const opts={count:8,goal:4,window:100,must:[],exclude:[],core:[],odd:[],zones:[],min:null,max:null,tail:false,consecutive:false,cross:true,second:'balance'};
for(const [id,[max,k,target]] of Object.entries(examples)){
 const v=labPick(id,target,{...opts,allowCrossGroupRepeat:true},0,db).result.groups;
 assert.ok(validGroups(v,id));
 assert.equal(new Set(v.map(t=>t.n.join())).size,8);
 const uses=new Map();for(const t of v)for(const n of t.n)uses.set(n,(uses.get(n)||0)+1);
 assert.ok(Math.max(...uses.values())>1);
 const labScore=Array(max+1).fill(0);labScore[1]=50;labScore[2]=50;
 const minpool=Array.from({length:max-12},(_,i)=>i+13);
 const focused=generate(id,db[id].rows,{...opts,mode:'lab',labScore,exclude:minpool,allowCrossGroupRepeat:true},[],seeded(12),1100).groups;
 assert.ok(validGroups(focused,id));
 assert.ok(focused.every(t=>t.n.includes(1)&&t.n.includes(2)&&t.n.every(n=>n<=12)));
 assert.ok(new Set(focused.flatMap(t=>t.n)).size<=12);
 if(id==='super638')assert.equal(new Set(v.map(t=>t.second)).size,8);
 const prev=labPick(id,target,opts,0,db).result.groups;
 console.log(id,'distinct old/new',new Set(prev.flatMap(t=>t.n)).size,uses.size,'top reuse',Math.max(...uses.values()),'narrow pool passes');
}
const now=new Date('2026-12-23T09:00:00+08:00'),after=run(now,db,history,()=>now);
assert.equal(JSON.stringify(history),old);
for(const record of history.records){
 const next=after.records.find(r=>r.id===record.id);
 assert.deepEqual(next.groups,record.groups);
 assert.equal(next.generatedAt,record.generatedAt);
}
assert.deepEqual(after.four.slice(0,history.four.length),history.four);
assert.deepEqual(after.t10.map(x=>x.groups),history.t10.map(x=>x.groups));
console.log('PASS: both engines agree, all three generate unique 8 groups and may reuse numbers, fixed narrow pool, iPhone reload control present, existing groups untouched');
