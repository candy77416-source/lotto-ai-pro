'use strict';
// V9.3 cloud research. Engine copied from supplied V9.0 index.html (same generator).
const fs=require('node:fs'), crypto=require('node:crypto');
const range=n=>Array.from({length:n},(_,i)=>i+1), sum=a=>a.reduce((s,n)=>s+n,0), sorted=a=>[...a].sort((a,b)=>a-b), intersection=(a,b)=>a.filter(n=>b.includes(n)).length;
const G={lotto649:{name:'大樂透',en:'BIG LOTTO',max:49,k:6,color:'#F8DA82',ink:'#684c14'},daily539:{name:'今彩539',en:'DAILY 539',max:39,k:5,color:'#ACDECA',ink:'#215c49'},super638:{name:'威力彩',en:'POWER LOTTO',max:38,k:6,color:'#C8B9F0',ink:'#514080'}};
function normalize(j,id){const g=G[id],m=new Map();for(const r of j.records||[]){const a=(r.drawNumberSize||r.drawNumberAppear||[]).map(Number),n=sorted(a.slice(0,g.k)),date=String(r.lotteryDate||'').slice(0,10),period=String(r.period||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d+$/.test(period)||n.length!==g.k||new Set(n).size!==g.k||n.some(x=>!Number.isInteger(x)||x<1||x>g.max))continue;let second=a[g.k];if(id==='super638'){if(!Number.isInteger(second)||second<1||second>8)continue;}else if(id==='lotto649'){if(!Number.isInteger(second)||second<1||second>49||n.includes(second))second=null;}else second=null;m.set(period,{date,period,n,second});}return {rows:[...m.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.period.localeCompare(b.period)),failed:(j.failed_months||[]).map(String),updated:j.updated_at,rejected:(j.records||[]).length-m.size};}
function before(rows,date){for(let i=rows.length-1;i>=0;i--)if(rows[i].date<date)return rows[i].n;return [];}
function combos(a,k){const out=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){if(k===2)out.push(a[i]*50+a[j]);else for(let l=j+1;l<a.length;l++)out.push(a[i]*2500+a[j]*50+a[l]);}return out;}
function features(rows,g){const f=Array(g.max+1).fill(0),gap=Array(g.max+1).fill(rows.length),p=new Map(),t=new Map(),s=Array(9).fill(0);for(const [i,r] of rows.entries()){for(const n of r.n){f[n]++;gap[n]=rows.length-1-i;}for(const x of combos(r.n,2))p.set(x,(p.get(x)||0)+1);for(const x of combos(r.n,3))t.set(x,(t.get(x)||0)+1);if(r.second>=1&&r.second<=8)s[r.second]++;}return{f,gap,p,t,s,N:rows.length};}
function shuffle(a,rng){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function generate(id,rows,o,refs=[],rng=Math.random,attempts=420){const g=G[id],pool=range(g.max).filter(n=>!o.exclude.includes(n)),f=features(rows.slice(-o.window),g),seen=new Set(),used=new Set(),ps=new Set(),ts=new Set(),out=[],secondUsed=Array(9).fill(0);if(o.must.some(n=>!pool.includes(n))||o.must.length>g.k||pool.length<g.k)throw Error('必選與排除條件衝突，或可用號碼不足');const score=n=>f.f[n]/Math.max(1,f.N)*2+Math.min(f.gap[n],30)/150+(o.cross&&refs.includes(n)?.12:0);let core=o.mode==='core'?(o.core.length?o.core:pool.filter(n=>!o.must.includes(n)).sort((a,b)=>score(b)-score(a)).slice(0,Math.min(2,g.k-o.must.length))):[];if(core.some(n=>!pool.includes(n))||new Set([...o.must,...core]).size>g.k)throw Error('核心號碼與限制衝突');
function valid(a){const n=a.filter(x=>x%2).length,z=[...new Set(a.map(x=>Math.floor(x/10)))],s=sum(a);return (!o.odd.length||o.odd.includes(n))&&(!o.zones.length||(z.length===o.zones.length&&z.every(x=>o.zones.includes(x))))&&(o.min===null||s>=o.min)&&(o.max===null||s<=o.max)&&(!o.tail||new Set(a.map(x=>x%10)).size<a.length)&&(!o.consecutive||a.some((x,i)=>i&&x-a[i-1]===1));}
for(let i=0;i<o.count;i++){let best=null,high=-Infinity;const fixed=[...new Set([...o.must,...(i<Math.ceil(o.count/2)?core:[])])],rest=pool.filter(n=>!fixed.includes(n));for(let j=0;j<attempts;j++){const a=sorted([...fixed,...shuffle(rest,rng).slice(0,g.k-fixed.length)]),key=a.join(',');if(seen.has(key)||!valid(a))continue;const p=combos(a,2),t=combos(a,3),cov=a.filter(n=>!used.has(n)).length*2+p.filter(x=>!ps.has(x)).length*.15+t.filter(x=>!ts.has(x)).length*.12;let v=o.mode==='random'?0:o.mode==='coverage'?cov:cov*.38+sum(a.map(score))+sum(p.map(x=>(f.p.get(x)||0)/Math.max(1,f.N)))*2+sum(t.map(x=>(f.t.get(x)||0)/Math.max(1,f.N)))*3;if(v>high){best=a;high=v;}if(o.mode==='random')break;}if(!best)throw Error(`只找到 ${out.length} 組；請放寬條件或減少組數（有限搜尋並非無解證明）`);seen.add(best.join(','));best.forEach(n=>used.add(n));combos(best,2).forEach(n=>ps.add(n));combos(best,3).forEach(n=>ts.add(n));let second=null;if(id==='super638'){const a=shuffle(range(8),rng);if(o.second==='balance')a.sort((x,y)=>secondUsed[x]-secondUsed[y]);if(o.second==='freq')a.sort((x,y)=>f.s[y]-f.s[x]);second=a[0];secondUsed[second]++;}out.push({n:best,second});}return{groups:out,coverage:used.size,pairs:ps.size,triples:ts.size,unused:range(g.max).filter(n=>!used.has(n)),core};}
function seeded(seed){let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}

const models=[['random','隨機基準','random',false],['coverage','最大覆蓋','coverage',false],['combined','智慧綜合','combined',false],['core','核心集中','core',false],['cross','跨彩種綜合','combined',true]];
function metric(){return {draws:0, rounds:0,tickets:0,hits:0,three:0,four:0,full:0,any3:0,second:0,fullBoth:0};}
function add(a,r,actual,id){a.rounds++;let any=false;for(const x of r.groups){const h=intersection(x.n,actual.n),sec=id==='super638'&&x.second===actual.second;a.tickets++;a.hits+=h;a.three+=+(h>=3);a.four+=+(h>=4);a.full+=+(h===G[id].k);a.second+=+sec;a.fullBoth+=+(sec&&h===G[id].k);any||=h>=3;}a.any3+=+any;}
function display(a){return {...a,mean:a.hits/a.tickets,threeRate:a.three/a.tickets,roundRate:a.any3/a.rounds,secondRate:a.second/a.tickets};}
const limit=Number(process.argv[2]||50), repeats=Number(process.argv[3]||3), count=Number(process.argv[4]||8);
if(![20,50,100].includes(limit)||![1,3,5].includes(repeats)||![4,8].includes(count))throw Error('Invalid settings');
const db=Object.fromEntries(Object.keys(G).map(id=>{const raw=fs.readFileSync('data/'+id+'.json');const j=JSON.parse(raw);const d=normalize(j,id);if(d.rejected)throw Error(id+' invalid or duplicate records: '+d.rejected);return [id,{...d,hash:crypto.createHash('sha256').update(raw).digest('hex'),status:j.update_status||{}}];}));
const report={version:'9.3',created:new Date().toISOString(),runId:process.env.GITHUB_RUN_ID||'local',commit:process.env.GITHUB_SHA||null,periods:limit,repeats,count,window:100,attempts:80,seed:20261204,complete:false,games:{}};
fs.mkdirSync('data/triple-cloud',{recursive:true});
function checkpoint(){const file='data/triple-cloud/checkpoint.json';fs.writeFileSync(file+'.tmp',JSON.stringify(report,null,2));fs.renameSync(file+'.tmp',file);}
for(const [id,g] of Object.entries(G)){
 const d=db[id], rows=d.rows, eligible=rows.map((actual,i)=>({actual,i})).filter(({i,actual})=>i>=100&&rows[i-100].date<actual.date&&Object.keys(G).filter(x=>x!==id).every(x=>before(db[x].rows,actual.date).length));
 const targets=eligible.slice(-limit);if(targets.length<limit)throw Error(id+' insufficient targets');
 const split=Math.floor(targets.length*.7), stats=models.map(([key,label])=>({key,label,development:metric(),holdout:metric()}));
 const rec=report.games[id]={name:g.name,latest:rows.at(-1).date,sourceCount:rows.length,sourceHash:d.hash,failedMonths:d.failed,periodGaps:d.status.period_gaps??null,sourceStatus:d.status.status||'unknown',start:targets[0].actual.date,end:targets.at(-1).actual.date,holdoutStart:targets[split].actual.date,done:0,total:targets.length,complete:false,models:[]};
 for(const [k,{actual,i}] of targets.entries()){
  const past=rows.slice(0,i).filter(r=>r.date<actual.date);if(past.length<100)throw Error('Insufficient past data');
  const refs=[...new Set(Object.keys(G).filter(x=>x!==id).flatMap(x=>before(db[x].rows,actual.date)))];
  const stage=k<split?'development':'holdout';
  for(const [m,[key,label,mode,cross]] of models.entries()){
   const a=stats[m][stage];a.draws++;
   for(let rep=0;rep<repeats;rep++){
    const opts={count,mode,window:100,must:[],exclude:[],core:[],odd:[],zones:[],min:null,max:null,tail:false,consecutive:false,cross,second:'balance'};
    const seed=(20261204+Number(actual.period)*31+rep*7919)>>>0;
    const r=generate(id,past,opts,refs,seeded(seed),80);
    add(a,r,actual,id);
   }
  }
  rec.done=k+1;if(rec.done%10===0||rec.done===rec.total){console.log(`${id}: ${rec.done}/${rec.total}`);rec.models=stats.map(s=>({key:s.key,label:s.label,development:s.development.tickets?display(s.development):null,holdout:s.holdout.tickets?display(s.holdout):null}));checkpoint();}
 }
 rec.selected=[...rec.models].sort((a,b)=>b.development.roundRate-a.development.roundRate||a.key.localeCompare(b.key))[0].key;
 rec.complete=true;checkpoint();
}
report.complete=true;report.finished=new Date().toISOString();checkpoint();
fs.writeFileSync('data/triple-cloud/latest.json',JSON.stringify(report,null,2));
console.log('Completed all three games.');
