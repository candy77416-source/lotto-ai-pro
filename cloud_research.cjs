const U=Array.from({length:49},(_,i)=>i+1), sorted=a=>[...a].sort((a,b)=>a-b);
const games={
 lotto649:{name:'大樂透',max:49,size:6},
 super638:{name:'威力彩',max:38,size:6},
 daily539:{name:'今彩539',max:39,size:5}
};

const db={};

const pad=n=>String(n).padStart(2,'0');

function normalize(row,game){
 const cfg=games[game];
 const raw=row.drawNumberSize||row.drawNumberAppear;
 if(!Array.isArray(raw))return null;
 const all=raw.map(Number);
 const nums=all.slice(0,cfg.size);
 if(nums.length!==cfg.size||
 new Set(nums).size!==cfg.size||
 nums.some(n=>!Number.isInteger(n)||n<1||n>cfg.max))return null;
 const date=String(row.lotteryDate||'').slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 let special=null;
 if(game!=='daily539'){
 const s=all[cfg.size];
 const max=game==='super638'?8:49;
 if(Number.isInteger(s)&&s>=1&&s<=max&&
 (game==='super638'||!nums.includes(s)))special=s;
 }
 return {date,period:String(row.period||''),nums:nums.sort((a,b)=>a-b),special};
}

function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function combos(a){const p=[],t=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){p.push(a[i]*50+a[j]);for(let k=j+1;k<a.length;k++)t.push(a[i]*2500+a[j]*50+a[k]);}return [p,t];}
function generate(s, data){const base=U.filter(n=>!s.exclude.includes(n));if(base.length<6)throw Error('候選號碼不足');const hist=data.lotto649.rows.filter(r=>r.date<s.date).slice(-s.window);if(!hist.length)throw Error('沒有目標日前資料');const freq=Array(50).fill(0),gap=Array(50).fill(hist.length),p=new Map(),t=new Map();hist.forEach((r,i)=>{r.nums.forEach(n=>{freq[n]++;gap[n]=hist.length-1-i;});let [a,b]=combos(r.nums);a.forEach(n=>p.set(n,(p.get(n)||0)+1));b.forEach(n=>t.set(n,(t.get(n)||0)+1));});const recent=new Set(hist.slice(-3).flatMap(r=>r.nums));function cross(g){return new Set((data[g]?.rows||[]).filter(r=>r.date<s.date).slice(-1).flatMap(r=>r.nums));}const power=cross('super638'),daily=cross('daily539');if(s.flags[5]&&!power.size||s.flags[6]&&!daily.size)throw Error('跨彩種資料尚未載入');const overlap=(a,b)=>a.filter(n=>b.has(n)).length;
function valid(a){const z=new Set(a.map(n=>Math.floor(n/10))),o=a.filter(n=>n%2).length,sum=a.reduce((x,y)=>x+y,0);return (!s.odd.length||s.odd.includes(o))&&(!s.zones.length||z.size===s.zones.length&&s.zones.every(n=>z.has(n)))&&(s.zc===null||z.size===s.zc)&&sum>=s.min&&sum<=s.max&&(!s.tail||new Set(a.map(n=>n%10)).size<6)&&(!s.consecutive||a.some((n,i)=>i&&n-a[i-1]===1));}
let bestResult=null,bestTotal=-Infinity;const restarts=s.mode==='H'?18:3;for(let attempt=0;attempt<restarts;attempt++){let groups=[],used=new Set(),ps=new Set(),ts=new Set(),seen=new Set(),total=0;const core=s.core.length?s.core:shuffle(base.filter(n=>!s.must.includes(n))).slice(0,2);for(let g=0;g<s.count;g++){const fixed=sorted(new Set([...s.must,...((s.mode==='J'||s.mode==='K'&&g<Math.ceil(s.count/2))?core:[])]));if(fixed.length>6)throw Error('必選與核心合計超過6碼');const pool=base.filter(n=>!fixed.includes(n)&&(s.mode!=='H'||!used.has(n))&&(!s.zones.length||s.zones.includes(Math.floor(n/10))));if(pool.length<6-fixed.length)break;let best=null,bscore=-Infinity;for(let j=0;j<1000;j++){const a=sorted([...fixed,...shuffle(pool).slice(0,6-fixed.length)]);if(seen.has(a.join(','))||!valid(a))continue;let [ap,at]=combos(a),f=s.flags,score=0;if(f[0])score+=a.reduce((v,n)=>v+freq[n],0)/hist.length*5;if(f[1])score+=a.reduce((v,n)=>v+Math.min(gap[n],30),0)/30;if(f[2])score+=ap.reduce((v,n)=>v+(p.get(n)||0),0)/hist.length*10;if(f[3])score+=at.reduce((v,n)=>v+(t.get(n)||0),0)/hist.length*30;if(f[4])score-=Math.abs(overlap(a,recent)-1.5);if(f[5])score-=Math.abs(overlap(a,power)-1);if(f[6])score-=Math.abs(overlap(a,daily)-1);if(s.mode==='I'||s.mode==='K')score+=3*at.filter(n=>!ts.has(n)).length+ap.filter(n=>!ps.has(n)).length+0.25*a.filter(n=>!used.has(n)).length;score+=Math.random()*0.01;if(score>bscore){best=a;bscore=score;}if(s.mode==='A'&&!f.some(Boolean))break;}if(!best)break;groups.push(best);seen.add(best.join(','));best.forEach(n=>used.add(n));let [a,b]=combos(best);a.forEach(n=>ps.add(n));b.forEach(n=>ts.add(n));total+=bscore;}
if(groups.length===s.count&&total>bestTotal){bestTotal=total;bestResult={groups,used:sorted(used),pairs:ps.size,triples:ts.size,settings:s,sourceDates:Object.fromEntries(Object.entries(data).map(([g,d])=>[g,d.rows.filter(r=>r.date<s.date).at(-1)?.date||null]))};}if(bestResult&&s.mode==='H')break;}
if(!bestResult)throw Error('有限搜尋內找不到完整組合；請放寬條件，沒有自動忽略限制。');return bestResult;}


function seeded(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
const models=[['A','A',-1],['I','I',-1],...Array.from({length:7},(_,i)=>['S'+(i+1),'I',i]),['ALL7','I',7]];
async function run(data,limit,repeats,checkpoint){
 const rows=data.lotto649.rows;const eligible=rows.filter((r,i)=>i>=60&&['daily539','super638'].every(g=>data[g].rows.some(x=>x.date<r.date)));const targets=eligible.slice(-limit);if(!targets.length)throw Error('沒有足夠的歷史資料');
 const stats=checkpoint?.stats||models.map(([id])=>({id,total:0,n:0,three:0,four:0,rounds:0,success:0,periods:[]}));
 for(let k=checkpoint?.done||0;k<targets.length;k++){const draw=targets[k];const cfg={date:draw.date,count:8,window:60,must:[],exclude:[],core:[],odd:[0,1,2,4,5],zones:[],zc:4,min:21,max:279,tail:false,consecutive:false};const sums=models.map(()=>({hit:0,three:0,four:0,success:0}));
 for(let rep=0;rep<repeats;rep++){for(let m=0;m<models.length;m++){const [id,mode,f]=models[m];Math.random=seeded((20261202+Number(draw.date.replaceAll('-',''))*31+rep*7919)>>>0);const result=generate({...cfg,mode,flags:Array.from({length:7},(_,i)=>f===7||i===f)},data);const hits=result.groups.map(g=>g.filter(n=>draw.nums.includes(n)).length);const st=stats[m],p=sums[m];const h=hits.reduce((a,b)=>a+b,0),t=hits.filter(x=>x>=3).length,q=hits.filter(x=>x>=4).length,w=Number(t>0);st.total+=h;st.n+=8;st.three+=t;st.four+=q;st.rounds++;st.success+=w;p.hit+=h;p.three+=t;p.four+=q;p.success+=w;}}
 stats.forEach((st,m)=>st.periods.push({date:draw.date,...sums[m],repeats}));if((k+1)%10===0||k+1===targets.length) console.log(`Progress ${k+1}/${targets.length}`);}
 postMessage({kind:'done',stats,periods:targets.length,repeats,start:targets[0].date,end:targets.at(-1).date,seed:20261202});}

const fs=require('node:fs');
let report; function postMessage(d){if(d.kind==='done')report=d;}
(async()=>{const limit=Number(process.argv[2]||30),reps=Number(process.argv[3]||1);if(![5,30,60,100,99999].includes(limit)||![1,3,10,20].includes(reps))throw Error('Invalid settings');const data=Object.fromEntries(Object.keys(games).map(g=>[g,{rows:JSON.parse(fs.readFileSync('data/'+g+'.json')).records.map(r=>normalize(r,g)).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date))}]));await run(data,limit,reps);report.created=new Date().toISOString();report.runId=process.env.GITHUB_RUN_ID||'local';report.limit=limit;fs.mkdirSync('data/cloud-research',{recursive:true});fs.writeFileSync('data/cloud-research/'+report.runId+'.json',JSON.stringify(report));fs.writeFileSync('data/cloud-latest.json',JSON.stringify(report));})().catch(e=>{console.error(e);process.exitCode=1;});
