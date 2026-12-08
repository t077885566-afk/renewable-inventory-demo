import {assert,today,OP} from './data.js';
export const mode=i=>i.grade==='A'?'serial':i.grade==='B'?'segment':i.grade==='E'?'excluded':'quantity';
const round=n=>Math.round(n*1e6)/1e6;
const positive=v=>{const n=Number(v);assert(Number.isFinite(n)&&n>0,'數量須大於零');return round(n)};
const lines=v=>String(v||'').split(/[\n,，]+/).map(x=>x.trim()).filter(Boolean);
const lengths=v=>lines(v).map(positive);
const live=x=>x.status!=='已用罄'&&x.length>0;
const wh=(s,l)=>s.warehouses.find(w=>w.id===l.warehouse);
function loc(s,id){const l=s.locations.find(x=>x.id===id);assert(l?.active&&wh(s,l)?.status==='active','儲位或倉庫不可用');return l}
function material(s,id){const i=s.items.find(x=>x.id===id);assert(i?.active&&mode(i)!=='excluded','品號不可異動');return i}
function operator(){const op=(localStorage.getItem(OP)||'').trim();assert(op,'請先輸入作業人員');return op}
function document(s,p){const k=p+'-'+today().replaceAll('-','');const n=(s.counters.docs[k]||0)+1;assert(n<=999,'當日單據流水號已滿');s.counters.docs[k]=n;return k+'-'+String(n).padStart(3,'0')}
function log(s,doc,type,i,qty,detail,from,to,note,effect,op){s.logs.push({time:new Date().toISOString(),doc,type,item:i.id,qty,detail,from:from||null,to:to||null,operator:op,note:note||'',effect})}
function balance(s,i,l,delta){let b=s.balances.find(x=>x.item===i.id&&x.location===l);const n=round((b?.qty||0)+delta);assert(n>=0,'庫存不足');if(b)b.qty=n;else s.balances.push({item:i.id,location:l,qty:n})}
function segment(s,i,l,len,source=null,whole=false){const id='S-'+String(++s.counters.segment).padStart(6,'0');const status=len<i.min?'短料待報廢':whole?'整捲':'可用餘料';const x={id,item:i.id,location:l,length:len,status,source,date:today(),note:''};s.segments.push(x);return x}
function target(s,i,l,len,whole=false){if(wh(s,l).type==='project'){assert(len>=i.min,'短料不可領用');return l}const p=len<i.min?'短料':whole?'新品':'餘料';assert(l.purpose===p||l.purpose==='一般','段料應放入'+p+'儲位或一般儲位');return l}
function autoLoc(s,w,p){const l=s.locations.find(x=>x.warehouse===w&&x.purpose===p&&x.active);assert(l,'目的倉缺少'+p+'儲位');return loc(s,l.id)}
function serialList(s,i,from,v){const ids=lines(v);assert(ids.length&&new Set(ids).size===ids.length,'請輸入不重複序號');return ids.map(id=>{const x=s.serials.find(a=>a.id===id&&a.item===i.id&&a.location===from&&a.status==='在庫');assert(x,'序號不在來源庫存：'+id);return x})}
function addSerials(s,i,to,v){const ids=lines(v);assert(ids.length&&new Set(ids).size===ids.length,'請輸入不重複序號');for(const id of ids)assert(!s.serials.some(x=>x.id===id),'序號已存在：'+id);ids.forEach(id=>s.serials.push({id,item:i.id,location:to,status:'在庫'}));return ids}
function getSegment(s,i,from,id){const x=s.segments.find(a=>a.id===id&&a.item===i.id&&a.location===from&&live(a));assert(x,'段號不在來源庫存');return x}
export function transact(s,v){
const i=material(s,v.item),m=mode(i),op=operator(),note=String(v.note||'').trim(),kind=v.kind;
assert(['in','transfer','return','gain','loss','scrap','consume'].includes(kind),'異動類型錯誤');
const from=['transfer','return','loss','scrap','consume'].includes(kind)?loc(s,v.from):null;
const to=['in','transfer','return','gain'].includes(kind)?loc(s,v.to):null;
if(from&&to)assert(from.id!==to.id,'來源與目的儲位不可相同');
if(kind==='in')assert(wh(s,to).type==='main','採購入庫限實體倉');
if(kind==='return')assert(wh(s,from).type==='project'&&wh(s,to).type==='main','退料須由專案退回實體倉');
if(kind==='transfer'){assert(!(wh(s,from).type==='project'&&wh(s,to).type==='main'),'專案退回請使用退料');if(wh(s,from).type==='project'&&wh(s,to).type==='project')assert(note,'專案間調撥須填原因')}
if(kind==='consume')assert(wh(s,from).type==='project','耗用限專案倉');
if(['gain','loss','scrap','consume'].includes(kind))assert(note,'請填寫異動原因');
const names={in:'採購入庫',transfer:'調撥',return:'專案退料',gain:'調整增加',loss:'調整減少',scrap:'報廢',consume:'專案耗用'},prefix={in:'IN',transfer:'TR',return:'RT',gain:'AD',loss:'AD',scrap:'AD',consume:'AD'};
const doc=document(s,prefix[kind]);const record=(q,detail,f=from?.id,t=to?.id,e=0,type=names[kind])=>log(s,doc,type,i,q,detail,f,t,note,e,op);
if(m==='quantity'){
const q=positive(v.qty)*(kind==='in'?i.ratio:1),n=positive(q);
if(from)balance(s,i,from.id,-n);if(to)balance(s,i,to.id,n);record(n,'',from?.id,to?.id,(to&&!from)?n:(from&&!to)?-n:0);
}else if(m==='serial'){
if(kind==='in'||kind==='gain'){const ids=addSerials(s,i,to.id,v.serials);if(kind==='in')assert(ids.length===positive(v.qty)*i.ratio,'序號數量與採購換算不符');record(ids.length,ids.join(', '),null,to.id,ids.length)}
else{const xs=serialList(s,i,from.id,v.serials);xs.forEach(x=>{if(to)x.location=to.id;else x.status=kind==='scrap'?'報廢':'已用罄'});record(xs.length,xs.map(x=>x.id).join(', '),from.id,to?.id,to?0:-xs.length)}
}else{
if(kind==='in'||kind==='gain'){const ls=lengths(v.lengths);assert(ls.length,'請輸入每段長度');if(kind==='in')assert(ls.length===positive(v.qty),'捲數與長度筆數不符');for(const len of ls){const whole=kind==='in';target(s,i,to,len,whole);const x=segment(s,i,to.id,len,null,whole);record(len,x.id,null,to.id,len)}}
else{const x=getSegment(s,i,from.id,v.segment),original=x.length;
if(kind==='return'){const ls=lengths(v.lengths),sum=round(ls.reduce((a,b)=>a+b,0));assert(sum<=original,'退料總長不可超過原段');x.status='已用罄';for(const len of ls){const whole=ls.length===1&&len===original;const dest=autoLoc(s,to.warehouse,len<i.min?'短料':whole?'新品':'餘料');const y=segment(s,i,dest.id,len,x.id,whole);record(len,x.id+' → '+y.id,from.id,dest.id,0)}const used=round(original-sum);if(used)record(used,x.id,from.id,null,-used,'專案耗用')}
else if(kind==='transfer'){const n=v.qty===''||v.qty==null?original:positive(v.qty);assert(n<=original,'調撥長度超過原段');assert(n>=i.min,'短料不可調撥');if(n===original){target(s,i,to,n,x.status==='整捲');x.location=to.id;record(n,x.id)}else{target(s,i,to,n,false);x.status='已用罄';const a=segment(s,i,to.id,n,x.id),b=segment(s,i,from.id,round(original-n),x.id);record(n,x.id+' → '+a.id+'；留存 '+b.id)}}
else{const n=v.qty===''||v.qty==null?original:positive(v.qty);assert(n<=original,'異動長度超過原段');x.status='已用罄';let detail=x.id;if(n<original){const b=segment(s,i,from.id,round(original-n),x.id);detail+='；留存 '+b.id}record(n,detail,from.id,null,-n)}
}}
return doc;
}
export function inventory(s){return [...s.balances.filter(x=>x.qty>0).map(x=>({...x,detail:'',status:'在庫'})),...s.serials.filter(x=>x.status==='在庫').map(x=>({item:x.item,location:x.location,qty:1,detail:x.id,status:x.status})),...s.segments.filter(live).map(x=>({item:x.item,location:x.location,qty:x.length,detail:x.id,status:x.status}))]}
export function conservation(s){return s.items.map(i=>{const actual=round(inventory(s).filter(x=>x.item===i.id).reduce((a,x)=>a+x.qty,0)),expected=round(s.logs.filter(x=>x.item===i.id).reduce((a,x)=>a+(x.effect||0),0));return {item:i.id,actual,expected,diff:round(actual-expected)}})}
