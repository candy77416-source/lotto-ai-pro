'use strict';
const {createHash}=require('node:crypto');
const {scheduled,prior}=require('./draw_calendar.cjs');
const limits={daily539:39,lotto649:49,super638:38};
const sort=a=>a.sort((a,b)=>a-b);
const legal=a=>a.length===5||a.some(n=>n%2)&&a.some(n=>!(n%2));
// A shared 4+ outcome requires intersection >= 8-k. Zero cost proves disjoint coverage.
function cost(g){
 let v=0;
 for(let i=0;i<8;i++)for(let j=0;j<i;j++){
  const a=g[i].n,b=g[j].n;
  v+=Math.max(0,a.filter(n=>b.includes(n)).length+a.length-7)**2;
 }
 return v;
}
function rearrange(base){
 const g=structuredClone(base);
 let v=cost(g);
 for(let pass=0;pass<32;pass++){
  let best=v,move;
  outer:for(let i=0;i<8;i++)for(let j=0;j<i;j++){
   const a=g[i].n,b=g[j].n;
   for(let x=0;x<a.length;x++)for(let y=0;y<b.length;y++){
    if(a.includes(b[y])||b.includes(a[x]))continue;
    [a[x],b[y]]=[b[y],a[x]];
    const z=legal(a)&&legal(b)?cost(g):Infinity;
    [a[x],b[y]]=[b[y],a[x]];
    if(z<best||(!v&&!z&&!move)){
     best=z;move=[a,b,x,y];if(!z)break outer;
    }
   }
  }
  if(!move)break;
  const [a,b,x,y]=move;[a[x],b[y]]=[b[y],a[x]];
  sort(a);sort(b);v=best;if(!v)break;
 }
 return g;
}
function rename(base,max,seed){
 for(let i=0;i<128;i++){
  const order=Array.from({length:max},(_,j)=>j+1).map(n=>[n,createHash('sha256').update(seed+'/'+i+'/'+n).digest('hex')]).sort((a,b)=>a[1]<b[1]?-1:1);
  const g=base.map(t=>({...t,n:sort(t.n.map(n=>order[n-1][0]))}));
  if(g.every(t=>legal(t.n)))return g;
 }
 throw Error('no legal permutation');
}
function reduced(id,day,db,fit){
 const f=fit(id,day,true,db);
 const models=f.models.map(m=>({...m,w:/^熱度(3|7|14)$/.test(m.key)?m.w/2:m.w}));
 const den=1+models.reduce((v,m)=>v+m.w,0);
 const score=f.score.map((_,n)=>models.reduce((v,m)=>v+m.w*f.F[m.key][n],0)/den);
 return {...f,score};
}
const selectionStart='2026-12-24';
function fixedLayout539(base,rows,day,originalScore){
 const past=rows.filter(x=>x.date<day).slice(-100);
 if(past.length!==100||!Array.isArray(originalScore)||originalScore.length!==40||
    !originalScore.slice(1).every(Number.isFinite))throw Error('539 selection inputs incomplete');
 const frequencies=(rows)=>{const f=Array(40).fill(0);for(const r of rows)for(const n of r.n)f[n]++;return f;};
 const wide=frequencies(past),short=frequencies(past.slice(-10));
 const numbers=Array.from({length:39},(_,i)=>i+1);
 // Freeze recipe: short-minus-long frequency, integer-scaled (10·short−wide).
 // A bijection leaves all within- and cross-ticket intersections unchanged.
 const source=numbers.slice().sort((a,b)=>originalScore[b]-originalScore[a]||a-b);
 const target=numbers.slice().sort((a,b)=>(10*short[b]-wide[b])-(10*short[a]-wide[a])||a-b);
 const map=new Map(source.map((n,i)=>[n,target[i]]));
 return base.map(t=>({...t,n:sort(t.n.map(n=>map.get(n)))}));
}
function append(h,db,now,clock,fit,pick){
 const day=new Date(+now+28800000).toISOString().slice(0,10);
 const end=Date.parse(day+'T19:00:00+08:00');
 if(+now>=end||+now<end-13*3600000)return;
 h.four??=[];
 for(const id of Object.keys(limits)){
  if(!scheduled(id,day)||h.four.some(x=>x.id===id&&x.day===day))continue;
  const r=h.records.find(x=>x.id===id+'-'+day);
  const a=h.arena?.find(x=>x.id===id&&x.day===day);
  if(!r||r.review||r.result||!a||a.review||a.actual||r.asOf!==prior(id,day)||r.groups.length!==8||
    ![r.generatedAt,a.savedAt].every(t=>Date.parse(t)<end)||
    Object.keys(limits).some(k=>!db[k]?.hash||db[k].hash!==r.inputHashes?.[k]||db[k].rows.some(x=>x.date>=day)))continue;
  const opts={count:8,goal:4,allowCrossGroupRepeat:r.repeatPolicy==='allow-cross-group-v1',window:100,must:[],exclude:[],core:[],odd:[],zones:[],min:null,max:null,tail:false,consecutive:false,cross:true,second:'balance'};
  const base=r.groups,layout=rearrange(base),seed='four1/'+id+'/'+day;
  const random=rename(base,limits[id],seed);
  const mild=pick(id,day,opts,0,db,reduced(id,day,db,fit)).result.groups;
  mild.forEach((g,i)=>g.second=base[i].second);
  const sets={layout,random,mild};
  if(id==='daily539'&&day>=selectionStart){
   try{sets.shortLong=fixedLayout539(base,db[id].rows,day,fit(id,day,true,db).score)}
   catch(e){console.error('539 selection skipped:',e.message);}
  }
  const saved=new Date(Math.max(+now,+clock()));
  if(+saved>=end||+saved<Math.max(Date.parse(r.generatedAt),Date.parse(a.savedAt)))continue;
  h.four.push({version:1,id,day,recordId:r.id,seed,savedAt:saved.toISOString(),disjoint:cost(layout)===0,sets,...(sets.shortLong?{selectionProtocol:'539-short-long-fixed-layout-v1'}:{})});
 }
}
module.exports={append,rearrange,cost,rename,fixedLayout539};
