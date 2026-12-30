'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os');
const {generate,seeded}=require('./daily_auto.cjs'),w=require('./w01.cjs'),{week,verdict}=require('./w01-view.js');
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const original=process.cwd(),tmp=fs.mkdtempSync(os.tmpdir()+'/w01-');
const day='2026-12-31',clock=()=>new Date(day+'T06:00:00+08:00');
const h={records:[],v14:[],runId:'sim'},db={};
try{
 process.chdir(tmp);fs.mkdirSync('data/daily-auto/rank130/v14',{recursive:true});
 for(const [game,M,size] of [['daily539',39,5],['super638',38,6],['lotto649',49,6]]){
  const rows=Array.from({length:100},(_,i)=>({date:new Date(Date.UTC(2026,8,22+i)).toISOString().slice(0,10),
   n:Array.from({length:size},(_,j)=>(i+j*5)%M+1).sort((a,b)=>a-b)}));
  const pool14=Array.from({length:8},()=>[]),candidates=pool14.map(()=>[]);
  const labScore=Array.from({length:M+1},(_,j)=>Math.sin(j)/5);
  const {groups}=generate(game,rows,{window:100,mode:'lab',exclude:[],must:[],core:[],odd:[],zones:[],min:null,max:null,
   allowCrossGroupRepeat:true,second:'balance',count:8,goal:4,labScore,pool14,candidates},[],seeded(815),150);
  const A=groups.map(g=>g.n),id=game+'-'+day;
  const v={id,game,day,runId:h.runId,sourceHash:'sim',version:'14.0.2',savedAt:clock().toISOString(),
   sets:{A},scores:labScore.slice(1),rounds:candidates,second:game==='super638'?groups.map(g=>g.second):null,
   restored:pool14.map((list,i)=>list.flatMap((a,j)=>A.slice(0,i).some(b=>b.join()===a.join())?[[j,a]]:[]))};
  const raw=JSON.stringify(v);
  fs.writeFileSync('data/daily-auto/rank130/v14/'+id+'.json',raw);
  h.v14.push({...v,digest:sha(raw)});h.records.push({id,game,groups,runId:h.runId,sourceHash:'sim'});
  db[game]={rows,hash:'sim',verifications:new Map()};
 }
 const before=JSON.stringify(h.v14);
 w.append(h,db,()=>new Date(day+'T07:40:00+08:00'));assert.equal(h.w01.length,0);
 w.append(h,db,clock);w.append(h,db,clock);assert.equal(h.w01.length,3);
 for(const [i,row] of h.w01.entries()){
  const b=h.records[i],d=db[row.game];assert.deepEqual(row.sets['100'],b.groups.map(g=>g.n));
  assert.equal(Object.keys(row.sets).length,6);
  for(const a of Object.values(row.sets))assert.equal(new Set(a.map(String)).size,8);
  const actual={date:day,period:'test',n:row.sets['075'][0],second:row.game==='daily539'?null:3};
  d.rows.push(actual);b.result={actual};
 }
 w.append(h,db,clock);assert(h.w01.every(x=>!x.report));
 for(const d of Object.values(db))d.verifications.set('test',{officialVerified:true});
 w.append(h,db,clock);assert(h.w01.every(x=>x.report.arms['075'].hit));
 assert.equal(h.w01[1].report.second.filter(Boolean).length,1);
 assert.equal(JSON.stringify(h.v14),before);
 assert.deepEqual(w.structure([4,10,22,24,38],[10,11,14,16,27]),{odd:2,repeat:1,intervals:[[],[11,14,16],[],[27]],distances:[0,1,4,6,3],outside:[]});
 assert.equal(week('2027-01-01'),'2026-12-28');
 const sample=Array(1000).fill({rules:w.rules,report:{arms:{a:{hit:true},b:{hit:false}}}});
 assert.equal(verdict(sample.slice(1),'a','b'),'證據不足');
 assert.equal(verdict(sample,'a','b'),'優於原版');assert.equal(verdict(sample,'b','a'),'劣於原版');
 if(process.env.W01_UI_FIXTURE)fs.writeFileSync(process.env.W01_UI_FIXTURE,JSON.stringify(h));
 console.log('W01 three-game checks passed');
}finally{process.chdir(original);fs.rmSync(tmp,{recursive:true,force:true})}
