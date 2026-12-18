// Ten previous draws only. Three experimental portfolios, not estimated probabilities.
function threeModes(id,day,rows){
 const [max,k]={daily539:[39,5],lotto649:[49,6],super638:[38,6]}[id];
 const h=rows.filter(r=>r.date<day).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
 if(h.length!==10||new Set(h.map(r=>r.date)).size!==10||h.some(r=>r.n.length!==k||new Set(r.n).size!==k||r.n.some(n=>!Number.isInteger(n)||n<1||n>max)))throw Error('需要完整十期主號');
 const all=new Set(), groups=[];
 for(let mode=0;mode<3;mode++){
  let seed=12345;
  for(const c of id+day+mode)seed=Math.imul(seed^c.charCodeAt(0),16777619);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const used=Array(max+1).fill(0),out=[];
  const weights=used.map((_,n)=>h.reduce((s,r,i)=>s+(r.n.includes(n)?(i<3?3:i<5?2:1):0),0));
  for(let i=0;i<8;i++){
   let best,high=-Infinity;
   for(let j=0;j<900;j++){
    let set=new Set();while(set.size<k)set.add(1+Math.floor(random()*max));
    const a=[...set].sort((x,y)=>x-y);
    if(all.has(a.join())||k===6&&a.every(n=>n%2===a[0]%2))continue;
    const repeats=a.reduce((s,n)=>s+used[n]**2,0);
    const overlap=out.reduce((s,r)=>s+Math.max(0,r.n.filter(n=>set.has(n)).length-1)**2,0);
    const heat=a.reduce((s,n)=>s+weights[n],0);
    const pairs=h.reduce((s,r)=>{const c=r.n.filter(n=>set.has(n)).length;return s+c*(c-1)/2},0);
    const score=[heat*.05-4*repeats-2*overlap,pairs*.32+heat*.08-1.1*repeats-overlap,heat*.35-.7*repeats-.8*overlap][mode];
    if(score>high){best=a;high=score}
   }
   if(!best)throw Error('找不到相異組合');
   all.add(best.join());best.forEach(n=>used[n]++);
   out.push({n:best,second:id==='super638'?1+(i*3+mode+Number(day.slice(-2)))%8:null});
  }
  groups.push(out);
 }
 return {id,day,asOf:h[0].date,groups};
}
if(typeof module!=='undefined')module.exports=threeModes;

