import {load,tx,category,subcategory,item,warehouse,location,closeProject,stock,nextItem,today,OP,download,reset,save,assert} from './data.js';
import {transact,inventory,mode,conservation} from './inventory.js';
import {csv} from './data.js';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const opts=(rows,value)=>rows.map(([v,t])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(t)}</option>`).join('');
const field=(k,label,v='',type='text')=>`<label>${label}<input name="${k}" type="${type}" value="${esc(v)}" ${type==='number'?'step="any" min="0"':''}></label>`;
const select=(k,label,rows,v)=>`<label>${label}<select name="${k}">${opts(rows,v)}</select></label>`;
const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const btn=(action,id,label)=>`<button type="button" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
const form=(id,body)=>`<form id="${id}">${body}<button type="submit">儲存</button></form>`;
const section=(title,body)=>`<section><h2>${title}</h2>${body}</section>`;
let edit={},selectedCategory='CB',selectedWarehouse='W-1';
const routes={home:'首頁',categories:'分類管理',items:'品號主檔',warehouses:'倉庫管理',inbound:'採購入庫',transfer:'物料調撥',returns:'專案退料',adjust:'庫存調整',inventory:'庫存查詢',logs:'異動紀錄',maintenance:'資料維護'};
function bind(id,fn){$(id).onsubmit=e=>{e.preventDefault();try{const v=Object.fromEntries(new FormData(e.target));tx(s=>fn(s,v));edit={};render()}catch(err){alert(err.message)}}}
function route(){const k=window.location.hash.slice(1);return Object.hasOwn(routes,k)?k:'home'}
function render(){
const s=load(),page=route(),m=$('main'),cats=s.categories.map(x=>[x.code,x.code+' '+x.name]);
$('nav').innerHTML=Object.entries(routes).map(([k,v])=>`<a class="${page===k?'active':''}" href="#${k}">${v}</a>`).join('');
m.innerHTML=`<h1>${routes[page]}</h1>`;
if(page==='home')m.innerHTML+=section('階段二｜庫存異動',`<p>示範品號：${s.items.length} 筆；總倉：${s.warehouses.filter(w=>w.type==='main').length} 座；專案：${s.warehouses.filter(w=>w.type==='project').length} 個。</p><p>本階段提供入庫、調撥、退料、調整及庫存查詢。盤點於階段三加入。</p>`);
if(page==='categories'){
const selected=s.categories.find(x=>x.code===selectedCategory)||s.categories[0];
const c=s.categories.find(x=>x.code===edit.cat)||{},b=s.subs.find(x=>x.code===edit.sub&&x.category===selected?.code)||{};
m.innerHTML+=section('主類別管理','<div class="actions">'+btn('newCat','','＋ 新增類別')+'</div>'+form('cat',field('code','類別碼',c.code)+field('name','名稱',c.name))+table(['代碼','名稱','子類數','操作'],s.categories.map(x=>[esc(x.code),esc(x.name),s.subs.filter(b=>b.category===x.code).length,btn('chooseCat',x.code,x.code===selected?.code?'目前選擇':'選擇')+' '+btn('cat',x.code,'編輯')])));
if(selected){
m.innerHTML+=section(esc(selected.code+' '+selected.name)+'｜所屬子類別','<div class="actions">'+btn('newSub','','＋ 新增子類別')+'</div>'+form('sub','<label>所屬類別（自動帶入）<input readonly value="'+esc(selected.code+' '+selected.name)+'"></label><input type="hidden" name="category" value="'+esc(selected.code)+'">'+field('code','子類碼',b.code)+field('name','子類名稱',b.name)+'<p id="subPreview"></p>')+table(['組合代碼','子類名稱','操作'],s.subs.filter(x=>x.category===selected.code).map(x=>[esc(x.category+'-'+x.code),esc(x.name),btn('sub',x.code,'編輯')])));
const sf=$('sub');const preview=()=>{$('subPreview').textContent='組合代碼：'+selected.code+'-'+(sf.elements.code.value.toUpperCase()||'XX')};sf.elements.code.oninput=preview;preview();
if(b.code)sf.elements.code.readOnly=true;
bind('sub',(s,v)=>subcategory(s,{...v,category:selected.code,code:v.code.trim().toUpperCase()},edit.sub));
}
if(c.code)$('cat').elements.code.readOnly=true;
bind('cat',(s,v)=>{v.code=v.code.trim().toUpperCase();category(s,v,edit.cat);selectedCategory=v.code});
}
if(page==='items'){
const x=s.items.find(x=>x.id===edit.item)||{};
const fields=[['name','品名'],['unit','庫存單位'],['purchase','採購單位'],['ratio','換算率','number',1],['min','最小可用段長 M','number',0],['safety','安全庫存','number',0],['gauge','線徑 mm²','number',0],['cores','芯數','number',0],['insulation','絕緣材質'],['color','顏色'],['voltage','額定電壓'],['brand','廠牌'],['weight','單重 g','number',0],['tare','容器皮重 g','number',0],['note','備註']];
m.innerHTML+=section(x.id?'編輯 '+esc(x.id):'新增品號','<p class="tip">品名建議：品類 + 型號 + 規格 + 顏色</p>'+form('item',select('category','類別',cats,x.category)+select('sub','子類',[],x.sub)+ '<label>品號<input id="preview" readonly aria-readonly="true"></label>'+fields.map(([k,l,t,d])=>field(k,l,x[k]??d??'',t)).join('')));
const f=$('item');
function refresh(first=false){const b=s.subs.find(b=>b.code===f.elements['sub'].value);$('preview').value=x.id|| (b?nextItem(s,b.category,b.code):'請先新增子類別')}
function update(first=false){const subs=s.subs.filter(b=>b.category===f.elements['category'].value);f.elements['sub'].innerHTML=opts(subs.map(b=>[b.code,b.code+' '+b.name]),first?x.sub:undefined);refresh(first)}
f.elements['category'].onchange=()=>update();f.elements['sub'].onchange=()=>refresh();update(true);
if(x.id){f.elements.category.disabled=true;f.elements.sub.disabled=true;}
bind('item',(s,v)=>{if(x.id){v.category=x.category;v.sub=x.sub;}for(const [k,,t] of fields)if(t==='number')v[k]=Number(v[k]);item(s,v,edit.item)});
m.insertAdjacentHTML('beforeend',section('品號清單',`<div class="actions"><input id="search" placeholder="搜尋品號或品名"><select id="filterCat">${opts([['','全部類別'],...cats])}</select></div><div id="itemList"></div>`));
function listing(){const q=$('search').value.toLowerCase();$('itemList').innerHTML=table(['品號','品名','單位','狀態','操作'],s.items.filter(x=>(x.id+x.name).toLowerCase().includes(q)&&(!$('filterCat').value||x.category===$('filterCat').value)).map(x=>[esc(x.id),esc(x.name),esc(x.unit),x.active?'啟用':'停用',btn('item',x.id,'編輯')+' '+btn('toggleItem',x.id,x.active?'停用':'啟用')]))}
for(const id of ['search','filterCat'])$(id).oninput=listing;listing();
}
if(page==='warehouses'){
const w=s.warehouses.find(x=>x.id===edit.wh),selected=s.warehouses.find(x=>x.id===selectedWarehouse)||s.warehouses[0],l=s.locations.find(x=>x.id===edit.loc&&x.warehouse===selected?.id)||{};
m.innerHTML+=section('倉庫清單','<div class="actions">'+btn('newWarehouse','','＋ 新建實體倉庫')+' '+btn('newProject','','＋ 新建專案倉')+'</div>'+table(['代碼','名稱','類型','站點','負責人','起始日','狀態','操作'],s.warehouses.map(w=>[esc(w.id),esc(w.name),w.type==='main'?'實體倉庫':'專案倉',esc(w.site),esc(w.owner),esc(w.date),w.status==='active'?(w.type==='main'?'啟用':'進行中'):'已結案',btn('chooseWarehouse',w.id,w.id===selected?.id?'目前選擇':'選擇')+' '+btn('wh',w.id,'編輯')+(w.type==='project'&&w.status==='active'?' '+btn('close',w.id,'結案'):'')])));
if(edit.newWarehouse||w){
const type=w?.type||edit.newWarehouse;
m.innerHTML+=section(w?'編輯倉庫':type==='main'?'新建實體倉庫':'新建專案倉',form('wh','<label>倉庫類型<input readonly value="'+(type==='main'?'實體倉庫':'專案倉')+'"></label>'+field('name','倉庫名稱',w?.name)+field('site','站點／地址',w?.site)+field('owner','負責人',w?.owner)+field('date','起始日',w?.date||today(),'date')));
bind('wh',(s,v)=>{if(w){assert(v.name.trim(),'名稱必填');assert(!s.warehouses.some(a=>a.id!==w.id&&a.name===v.name.trim()),'倉庫名稱重複');Object.assign(s.warehouses.find(a=>a.id===w.id),{...v,name:v.name.trim()});selectedWarehouse=w.id}else selectedWarehouse=warehouse(s,{...v,type})});
}
if(selected){
m.innerHTML+=section(esc(selected.name)+'｜儲位管理',(selected.status==='active'?'<div class="actions">'+btn('newLocation','','＋ 新建儲位')+'</div>'+form('loc','<label>所屬倉庫<input readonly value="'+esc(selected.name)+'"></label>'+field('name','儲位名稱',l.name)+select('purpose','用途',['新品','餘料','短料','一般'].map(x=>[x,x]),l.purpose||'一般')):'<p>已結案，不可新增儲位。</p>')+table(['儲位代碼','儲位名稱','用途','狀態','操作'],s.locations.filter(a=>a.warehouse===selected.id).map(a=>[esc(a.id),esc(a.name),esc(a.purpose),a.active?'啟用':'停用',selected.status==='active'?btn('loc',a.id,'編輯')+' '+btn('toggleLoc',a.id,a.active?'停用':'啟用'):''])));
if(selected.status==='active')bind('loc',(s,v)=>location(s,{...v,warehouse:selected.id},edit.loc));
}
}
if(['inbound','transfer','returns','adjust'].includes(page)){
const items=s.items.filter(i=>i.active&&mode(i)!=='excluded'),locations=s.locations.filter(l=>l.active&&s.warehouses.some(w=>w.id===l.warehouse&&w.status==='active'));
const label=l=>s.warehouses.find(w=>w.id===l.warehouse)?.name+' / '+l.name;
const kinds=page==='adjust'?[['gain','調整增加'],['loss','調整減少'],['scrap','報廢'],['consume','專案耗用']]:[[{inbound:'in',transfer:'transfer',returns:'return'}[page],routes[page]]];
m.innerHTML+=section('新增異動單',form('movement',select('kind','異動類型',kinds)+select('item','品號',[['','請選擇'],...items.map(i=>[i.id,i.id+' '+i.name])])+'<div id="moveFields" style="display:contents"></div>'+field('note','備註／原因')));
const f=$('movement'),box=$('moveFields');
function redraw(){
const i=items.find(i=>i.id===f.elements.item.value),k=f.elements.kind.value;
if(!i){box.innerHTML='<p>請先選擇品號</p>';return}
const m=mode(i),src=['transfer','return','loss','scrap','consume'].includes(k),dst=['in','transfer','return','gain'].includes(k);
const eligible=(l,source)=>{const w=s.warehouses.find(w=>w.id===l.warehouse);return source?(!['return','consume'].includes(k)||w.type==='project'):(!['in','return'].includes(k)||w.type==='main')};
const choices=source=>[['','請選擇'],...locations.filter(l=>eligible(l,source)).map(l=>[l.id,label(l)])];
box.innerHTML=(src?select('from','來源倉庫／儲位',choices(true)):'')+(dst?select('to',k==='return'&&m==='segment'?'退回倉庫（自動分配儲位）':'目的倉庫／儲位',choices(false)):'')+'<p id="available" class="tip"></p><div id="detailFields" style="display:contents"></div>';
function details(){
const from=f.elements.from?.value,rows=inventory(s).filter(x=>x.item===i.id&&x.location===from);
$('available').textContent=src?'來源帳面庫存：'+rows.reduce((a,x)=>a+x.qty,0)+' '+i.unit:'庫存單位：'+i.unit+'；採購換算：'+i.ratio;
const area=$('detailFields'),ta=(name,title,value='')=>'<label>'+title+'<textarea name="'+name+'" rows="4">'+esc(value)+'</textarea></label>';
if(m==='quantity')area.innerHTML=field('qty',k==='in'?'採購數量（'+i.purchase+'）':'異動數量（'+i.unit+'）',1,'number');
else if(m==='serial')area.innerHTML=(k==='in'?field('qty','採購數量（'+i.purchase+'）',1,'number'):'')+ta('serials','序號（每行一筆）')+(src?'<p>'+esc(rows.map(x=>x.detail).join('、'))+'</p>':'');
else if(k==='in'||k==='gain')area.innerHTML=(k==='in'?field('qty','採購捲數',1,'number'):'')+ta('lengths','每捲／段實際長度 M（每行一筆）',k==='in'?String(i.ratio):'');
else area.innerHTML=select('segment','來源段號',[['','請選擇'],...rows.map(x=>[x.detail,x.detail+' / '+x.qty+' M / '+x.status])])+(k==='return'?ta('lengths','實際退回段長 M（每行一筆；留空表示全部耗用）'):field('qty','異動長度 M（留空為整段）','','number'));
if(k==='in'&&m==='segment')f.elements.qty.onchange=()=>{const n=Number(f.elements.qty.value);if(Number.isInteger(n)&&n>0&&n<=1000)f.elements.lengths.value=Array(n).fill(i.ratio).join('\n')};
}
if(src)f.elements.from.onchange=details;details();
}
f.elements.item.onchange=redraw;f.elements.kind.onchange=redraw;redraw();
f.onsubmit=e=>{e.preventDefault();try{const v=Object.fromEntries(new FormData(f));const doc=tx(s=>transact(s,v));alert('已儲存 '+doc);render()}catch(err){alert(err.message)}};
}
if(page==='inventory'||page==='logs'){
const isLog=page==='logs',rows=isLog?[...s.logs].reverse():inventory(s);
const name=id=>s.items.find(i=>i.id===id)?.name||'',unit=id=>s.items.find(i=>i.id===id)?.unit||'',place=id=>{const l=s.locations.find(l=>l.id===id);return l?(s.warehouses.find(w=>w.id===l.warehouse)?.name||'')+' / '+l.name:''};
m.innerHTML+=section('查詢條件','<div class="actions"><input id="query" placeholder="搜尋品號、品名或單號"><select id="whFilter">'+opts([['','全部倉庫'],...s.warehouses.map(w=>[w.id,w.name])])+'</select><select id="locFilter"></select>'+(isLog?'<select id="typeFilter">'+opts([['','全部異動'],...Array.from(new Set(s.logs.map(x=>x.type))).map(x=>[x,x])])+'</select><label>起日<input id="dateFrom" type="date"></label><label>迄日<input id="dateTo" type="date"></label>':'')+'<button id="exportCsv">匯出 CSV</button></div><div id="result"></div>');
const headers=isLog?['時間（台北）','單據','類型','品號','品名','數量','單位','明細','來源','目的','作業人員','備註']:['品號','品名','倉庫／儲位','數量','單位','段號／序號','狀態'];
const date=x=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'medium'}).format(new Date(x));
function filtered(){const q=$('query').value.toLowerCase(),w=$('whFilter').value,l=$('locFilter').value;return rows.filter(x=>{const ids=isLog?[x.from,x.to]:[x.location];return (x.item+name(x.item)+(x.doc||'')+(x.detail||'')).toLowerCase().includes(q)&&(!w||ids.some(id=>s.locations.some(a=>a.id===id&&a.warehouse===w)))&&(!l||ids.includes(l))&&(!isLog||((!$('typeFilter').value||x.type===$('typeFilter').value)&&(!$('dateFrom').value||date(x.time).slice(0,10)>=$('dateFrom').value)&&(!$('dateTo').value||date(x.time).slice(0,10)<=$('dateTo').value)))})}
function values(x){return isLog?[date(x.time),x.doc,x.type,x.item,name(x.item),x.qty,unit(x.item),x.detail,place(x.from),place(x.to),x.operator,x.note]:[x.item,name(x.item),place(x.location),x.qty,unit(x.item),x.detail,x.status]}
function listing(){$('result').innerHTML=table(headers,filtered().map(x=>values(x).map(esc)))}
function locs(){$('locFilter').innerHTML=opts([['','全部儲位'],...s.locations.filter(l=>!$('whFilter').value||l.warehouse===$('whFilter').value).map(l=>[l.id,place(l.id)])]);listing()}
$('whFilter').onchange=locs;for(const id of ['query','locFilter','typeFilter','dateFrom','dateTo'])if($(id))$(id).oninput=listing;locs();
$('exportCsv').onclick=()=>download((isLog?'movements-':'inventory-')+today()+'.csv',csv([headers,...filtered().map(values)]),'text/csv;charset=utf-8');
if(!isLog)m.insertAdjacentHTML('beforeend',section('庫存守恆檢查',table(['品號','帳面','異動累計','差異'],conservation(s).map(x=>[x.item,x.actual,x.expected,x.diff].map(esc))))); 
}
if(page==='maintenance'){
m.innerHTML+=section('本機資料備份','<div class="actions"><button id="export">匯出 JSON</button><button id="reset" class="danger">重置為示範資料</button><input id="import" type="file" accept=".json,application/json"></div><p>匯入會覆蓋本機資料，請先備份。</p>');
$('export').onclick=()=>download('inv-demo-'+today()+'.json',JSON.stringify(load(),null,2),'application/json');
$('reset').onclick=()=>{if(confirm('確定重置？此動作將覆蓋本機資料。')){reset();render()}};
$('import').onchange=async e=>{try{const f=e.target.files?.[0];if(!f)return;const v=JSON.parse(await f.text());assert(v.version===1&&['categories','subs','items','warehouses','locations','segments','serials','balances','logs','counts'].every(k=>Array.isArray(v[k]))&&v.counters&&v.tolerance,'格式不符');if(confirm('確定覆蓋本機資料？')){save(v);render()}}catch(err){alert(err.message)}};
}
m.onclick=e=>{const b=e.target.closest('[data-action]');if(!b)return;const {action,id}=b.dataset;try{
if(action==='chooseCat'||action==='newSub'||action==='newCat'){if(action==='chooseCat')selectedCategory=id;edit={};render();if(action==='newSub')$('sub')?.elements.code.focus();if(action==='newCat')$('cat')?.elements.code.focus();return}
if(action==='cat')selectedCategory=id;
if(['newWarehouse','newProject','chooseWarehouse','newLocation'].includes(action)){if(action==='chooseWarehouse')selectedWarehouse=id;edit=action==='newWarehouse'?{newWarehouse:'main'}:action==='newProject'?{newWarehouse:'project'}:{};render();if(action==='newWarehouse'||action==='newProject')$('wh')?.elements.name.focus();if(action==='newLocation')$('loc')?.elements.name.focus();return}
if(action==='wh')selectedWarehouse=id;
if(['cat','sub','item','loc','wh'].includes(action)){edit={[action]:id};render();window.scrollTo(0,0);return}
if(action==='close'&&confirm('確認結案？'))tx(s=>closeProject(s,id));
if(action==='toggleItem')tx(s=>{const x=s.items.find(x=>x.id===id);if(x.active)assert(!s.segments.some(a=>a.item===id&&a.status!=='已用罄'&&a.length>0)&&!s.serials.some(a=>a.item===id&&a.status==='在庫')&&!s.balances.some(a=>a.item===id&&a.qty>0),'有庫存不可停用');x.active=!x.active});
if(action==='toggleLoc')tx(s=>{const x=s.locations.find(x=>x.id===id);assert(!x.active||!stock(s,id),'有庫存不可停用');x.active=!x.active});
render()}catch(err){alert(err.message)}};
}
$('operator').value=localStorage.getItem(OP)||'';
$('operator').oninput=e=>localStorage.setItem(OP,e.target.value);
window.addEventListener('hashchange',()=>{edit={};render()});
render();
