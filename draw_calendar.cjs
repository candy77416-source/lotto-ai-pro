'use strict';
const {notices}=require('./research/calendar-exceptions.json');
const weekdays={lotto649:[2,5],daily539:[1,2,3,4,5,6],super638:[1,4]};
const offset=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
function special(id,d,asof){
  for(const n of notices){if(n.published_date>=asof)continue;const p=n.additions[id]?.[d];if(p!==undefined)return p;}
  return null;
}
function scheduled(id,d,asof=d){
  return weekdays[id].includes(new Date(d+'T00:00:00Z').getUTCDay())||special(id,d,asof)!==null;
}
function prior(id,date){let d=date;do{d=offset(d,-1);}while(!scheduled(id,d,date));return d;}
function nextPeriod(date,previous){
  const roc=Number(date.slice(0,4))-1911,n=Number(previous);
  if(!Number.isSafeInteger(n))return null;
  const y=Math.trunc(n/1000000);
  return y===roc?n+1:y===roc-1?roc*1000000+1:null;
}
module.exports={special,scheduled,prior,nextPeriod};
