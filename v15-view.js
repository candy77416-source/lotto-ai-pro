'use strict';
window.renderV15=function(h,status){
 const root=document.getElementById('v15body'),old=root.querySelector('select')?.value;
 const open=new Set([...root.querySelectorAll('details[open]')].map(d=>d.dataset.arm));
 root.replaceChildren();
 const games={daily539:['今彩539',575757],lotto649:['大樂透',13983816],super638:['威力彩',2760681]};
 const names={O:'原版八組',A:'完整組合',B:'小樣本降權',C:'單號訊號去重',D:'單號負分設限',E:'合併修正',F:'高中低分混合',G:'原排法換號',H:'均勻隨機主號'};
 function tag(p,t,s,cls){const e=document.createElement(t);e.textContent=s;if(cls)e.className=cls;p.append(e);return e}
 const rows=(h.v15||[]).slice().sort((a,b)=>b.day.localeCompare(a.day));
 if(!rows.length){tag(root,'p','尚無 V15 新期封存。只收當日 07:40 前產生的研究組合，過往期別不補造。');return}
 const sel=tag(root,'select','');sel.setAttribute('aria-label','選擇彩種及開獎日');
 for(const x of rows)tag(sel,'option',x.day+' · '+games[x.game][0]).value=x.id;
 if(rows.some(x=>x.id===old))sel.value=old;
 const body=tag(root,'div','');
 function read(x){
  const b=h.records.find(b=>b.id===x.id);
  if(!b||b.sourceHash!==x.sourceHash||x.runId!==b.runId||h.review?.[x.id]||status(b)==='conflict'||rows.filter(r=>r.id===x.id).length!==1)return null;
  const a=b.result?.actual;
  const ok=x.report&&a&&a.date===x.day&&a.period===x.report.period&&['official','matched'].includes(status(b))&&x.report.git.at<Date.parse(x.day+'T07:40:00+08:00');
  return {x,b,a:ok?a:null};
 }
 function groups({x,b},key){return key==='O'?b.groups.map(g=>g.n):x.sets[key]}
 function show(){
  body.replaceChildren();
  const x=rows.find(r=>r.id===sel.value),r=read(x);
  if(!r){tag(body,'p','資料衝突或缺少原版，暫停核對。');return}
  const {a}=r,power=x.game==='super638',num=n=>String(n).padStart(2,'0');
  const valid=rows.filter(y=>y.game===x.game&&y.day<=x.day&&y.code===x.code).map(read).filter(z=>z?.a).slice(0,10);
  tag(body,'p',new Date(x.savedAt).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour12:false})+' 台灣時間封存 · '+(a?'第 '+a.period+' 期 '+a.n.map(num).join(' ')+(power?' ＋'+num(a.second):''):'待核對獎號及提交'));
  tag(body,'p','同版近 '+valid.length+' 個有效期 · 全中按同組計算，重合不合計。'+(power?'第二區沿用原版，排名僅看第一區。':''),'fine');
  const total=games[x.game][1],baseline=Math.log(total*(power?8:1));
  for(const [key,label] of Object.entries(names)){
   const list=groups(r,key),i='ABCDE'.indexOf(key),m=a&&x.report.models[i];
   const d=tag(body,'details','');d.dataset.arm=key;d.open=open.has(key);
   const wins=valid.filter(z=>groups(z,key).some((g,j)=>g.every(n=>z.a.n.includes(n))&&(!power||z.x.second[j]===z.a.second))).length;
   const best=a?Math.max(...list.map(g=>g.filter(n=>a.n.includes(n)).length)):null;
   tag(d,'summary',(key==='O'?'':key+' · ')+label+(a?' ｜ 最高 '+best+' 碼':'')+(valid.length?' ｜ 全中 '+wins+'/'+valid.length:''));
   if(m){
    tag(d,'p','獎號主號排名 '+m.rank.toLocaleString()+' / '+total.toLocaleString()+'（同分 '+m.ties+' 組）');
   }
   if(i>=0&&valid.length){
    const mean=valid.reduce((s,z)=>s+z.x.report.models[i].loss,0)/valid.length;
    tag(d,'p','近 '+valid.length+' 期平均對數損失 '+mean.toFixed(4)+' · 均勻 '+baseline.toFixed(4)+'（越低越好）','fine');
   }
   if(a){
    const missing=a.n.filter(n=>!list.flat().includes(n));
    tag(d,'p','聯集涵蓋 '+(a.n.length-missing.length)+' 碼 · '+(missing.length?'漏選 '+missing.map(num).join(' '):best<a.n.length?'選齊但分散':'同組主號全中'));
   }
   list.forEach((g,j)=>{
    const line=tag(d,'div','','v15line');tag(line,'small',j+1);
    for(const n of g)tag(line,'span',num(n),a?.n.includes(n)?'hit15':'');
    if(power)tag(line,'span','＋'+num(x.second[j]),a?.second===x.second[j]?'hit15':'sec15');
    if(a)tag(line,'small','中'+g.filter(n=>a.n.includes(n)).length);
   });
  }
 }
 sel.onchange=()=>{open.clear();show()};show();
};
