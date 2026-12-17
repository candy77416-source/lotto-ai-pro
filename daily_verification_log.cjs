'use strict';
// A companion ledger. It must never replace a saved calculation or checkedAt.
const crypto=require('node:crypto');
const KNOWN=['https://lotto.novice.tw/api/latest.php','https://lotto.ctbcbank.com/result_all.htm'];
const POSITIVE=new Set(['official','issuer','matched']);
function evidence(v, asOf) {
  if (!POSITIVE.has(v?.verificationStatus)) return null;
  const c=v.crossVerification, time=Date.parse(c?.checkedAt), bound=Date.parse(asOf);
  if (c && (c.status!=='matched'||!Array.isArray(c.sources)||c.sources.length!==KNOWN.length||
    !KNOWN.every(x=>c.sources.includes(x))||!Number.isFinite(time)||time>bound)) return null;
  if (v.verificationStatus==='matched'&&!c ||
      v.verificationStatus==='official'&&v.officialVerified!==true ||
      v.verificationStatus==='issuer'&&v.issuerVerified!==true) return null;
  return {
    verificationStatus:v.verificationStatus,officialVerified:v.officialVerified===true,
    issuerVerified:v.issuerVerified===true,
    crossVerification:c?{status:'matched',sources:KNOWN.slice(),checkedAt:new Date(time).toISOString()}:null
  };
}
const proof=(id,period,ev)=>crypto.createHash('sha256').update(JSON.stringify([id,period,ev])).digest('hex');
function verificationAppender(history) {
  const records=new Map(history.records.map(r=>[r.id,r]));
  const existing=Object.hasOwn(history,'verificationLog')?history.verificationLog:[];
  if(!Array.isArray(existing))throw Error('Invalid daily verification log');
  const seen=new Set(),lastCross=new Map();
  const addTime=(id,when)=>{if(Number.isFinite(when))lastCross.set(id,Math.max(when,lastCross.get(id)??-Infinity));};
  for(const r of history.records)addTime(r.id,Date.parse(r.result?.crossVerification?.checkedAt));
  for(const x of existing){
    const row=records.get(x?.recordId), original=row?.result?.actual, observed=Date.parse(x?.observedAt);
    const ev=evidence(x?.evidence,x?.observedAt);
    if(!row||!original||x.period!==original.period||x.date!==row.targetDate||!ev||
      !Number.isFinite(observed)||!Number.isFinite(Date.parse(row.checkedAt))||observed<Date.parse(row.checkedAt)||
      x.id!==proof(x.recordId,x.period,ev)||seen.has(x.id))throw Error('Invalid daily verification event');
    seen.add(x.id);
    addTime(x.recordId,Date.parse(ev.crossVerification?.checkedAt));
  }
  return (r,v,observedAt)=>{
    const time=Date.parse(observedAt),firstAt=Date.parse(r.checkedAt);
    if(!Number.isFinite(time)||!Number.isFinite(firstAt)||time<firstAt)return;
    const ev=evidence(v,observedAt);
    if(!ev)return;
    const latest=lastCross.get(r.id),crossTime=Date.parse(ev.crossVerification?.checkedAt);
    if(Number.isFinite(crossTime)&&latest!==undefined&&crossTime<latest)return;
    const period=r.result.actual.period,id=proof(r.id,period,ev),original=evidence(r.result,observedAt);
    if(seen.has(id)||(original&&id===proof(r.id,period,original)))return;
    (history.verificationLog??=[]).push({id,recordId:r.id,period,date:r.targetDate,observedAt,evidence:ev});
    seen.add(id);
    addTime(r.id,crossTime);
  };
}
module.exports={verificationAppender};
