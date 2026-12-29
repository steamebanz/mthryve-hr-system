(function(){
'use strict';
var REQUEST_KEY='mt_frontend_requests_v1';
var active='coc';
var filters={search:'',department:'',status:'',from:'',to:'',sort:'personnel'};
var esc=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
function role(){try{var u=window.MTAuth&&window.MTAuth.getUser();if(u)return u.role;}catch(e){}return localStorage.getItem('mt_demo_role')||'';}
function management(){return role()==='management';}
function certificateSource(){return window.MTDocumentRecords?window.MTDocumentRecords.certificates():{status:'error',error:'Certificate records are unavailable.',records:[]};}
function readDocumentState(){return certificateSource().records;}
function readRequests(){if(!window.MTAuth||window.MTAuth.providerName()!=='demo')return [];try{var r=JSON.parse(localStorage.getItem(REQUEST_KEY)||'[]');return Array.isArray(r)?r.filter(function(x){return x.category==='Manpower Requisition';}):[];}catch(e){return [];}}
function cocRows(){
 return readDocumentState().filter(function(r){return r.type==='COC';}).map(function(r){
  var names={in1:'Samantha Nicole',in2:'John Mark Arceo'};
  return {id:r.id,name:r.personnelName||names[r.personnelId]||'Profile unavailable',school:r.school||'—',course:r.course||'—',department:r.department||'—',completion:r.completionDate||'—',required:r.requiredHours||'—',rendered:r.renderedHours||'—',issue:r.issueDate?r.issueDate.slice(0,10):'—',status:r.status||'Generated'};
 });
}
function coeRows(){
 return readDocumentState().filter(function(r){return r.type==='COE';}).map(function(r){
  var names={ic1:'Ana Reyes',ic2:'Jun Santos',ic3:'Mia Lim'};
  return {id:r.id,name:r.personnelName||names[r.personnelId]||'Profile unavailable',department:r.department||'—',position:r.position||'—',engagement:r.engagement||'—',start:r.startDate||'—',end:r.endDate||'—',issue:r.issueDate?r.issueDate.slice(0,10):'—',status:r.status||'Generated'};
 });
}
function manpowerRows(){
 return readRequests().map(function(r){
  var f=r.fields||{},requested=Number(f.personnelCount)||0,allocated=Number(r.allocated)||0;
  return {id:r.id,department:f.department||'Not specified',position:f.position||'Not specified',employment:f.employmentType||'Not specified',requested:requested,filled:allocated,remaining:Math.max(requested-allocated,0),status:r.status||'Pending',progress:requested?Math.round(allocated/requested*100)+'%':'0%'};
 });
}
function filtered(rows){
 var q=filters.search.trim().toLowerCase();
 rows=rows.filter(function(r){
  var hay=Object.keys(r).map(function(k){return r[k];}).join(' ').toLowerCase();
  var dep=!filters.department||r.department===filters.department;
  var status=!filters.status||r.status===filters.status;
  var date=filters.from||filters.to;
  var rowDate=r.issue||r.completion||r.requiredDate||r.start||'';
  var dateOk=(!filters.from||!rowDate||rowDate>=filters.from)&&(!filters.to||!rowDate||rowDate<=filters.to);
  return (!q||hay.indexOf(q)>=0)&&dep&&status&&(!date||dateOk);
 });
 return rows.slice().sort(function(a,b){var key=filters.sort==='department'? 'department':'personnel';var av=key==='department'?a.department:(a.name||a.position||'');var bv=key==='department'?b.department:(b.name||b.position||'');return String(av).localeCompare(String(bv));});
}
function departments(rows){return Array.from(new Set(rows.map(function(r){return r.department||'';}).filter(Boolean))).sort();}
function statuses(rows){return Array.from(new Set(rows.map(function(r){return r.status||'';}).filter(Boolean))).sort();}
function table(headers,rows,renderRow){return '<div class="overflow-x-auto rounded-xl border border-slate-200"><table class="mt-report-table"><thead><tr>'+headers.map(function(h){return '<th>'+esc(h)+'</th>';}).join('')+'</tr></thead><tbody>'+ (rows.length?rows.map(renderRow).join(''):'<tr><td colspan="'+headers.length+'" class="mt-report-empty">No records match the selected filters.</td></tr>')+'</tbody></table></div>'; }
function render(){
 var host=document.getElementById('tab-reports-content');if(!host)return;
 host.innerHTML='<div class="mt-reports-toolbar mb-4"><div><h1 class="text-xl font-extrabold text-slate-900">Reports</h1><p class="mt-1 text-xs text-slate-500">Unified COC, COE, and manpower reporting.</p></div><div class="mt-report-tabs">'+
 [['coc','COC Reports'],['coe','COE Reports'],['manpower','Manpower Reports']].map(function(x){return '<button class="mt-report-tab '+(active===x[0]?'active':'')+'" data-report-tab="'+x[0]+'">'+x[1]+'</button>';}).join('')+'</div></div>'+
 '<div class="mt-report-card p-4 mb-4"><div class="mt-report-controls">'+
 '<label class="mt-report-field">Search<input id="mtReportSearch" type="search" class="mt-report-input" value="'+esc(filters.search)+'" placeholder="Search reports"></label>'+
 '<label class="mt-report-field" id="mtReportDepartmentField">Department<select id="mtReportDepartment" class="mt-report-select"><option value="">All departments</option></select></label>'+
 '<label class="mt-report-field" id="mtReportStatusField">Status<select id="mtReportStatus" class="mt-report-select"><option value="">All statuses</option></select></label>'+
 '<label class="mt-report-field" id="mtReportFromField">From<input id="mtReportFrom" type="date" class="mt-report-input" value="'+esc(filters.from)+'"></label>'+
 '<label class="mt-report-field" id="mtReportToField">To<input id="mtReportTo" type="date" class="mt-report-input" value="'+esc(filters.to)+'"></label>'+
 '<label class="mt-report-field">Sort<select id="mtReportSort" class="mt-report-select"><option value="personnel" '+(filters.sort==='personnel'?'selected':'')+'>Name / Position</option><option value="department" '+(filters.sort==='department'?'selected':'')+'>Department</option></select></label>'+
 '<button id="mtReportExport" class="mt-report-btn primary">Export CSV</button><button id="mtReportRefresh" class="mt-report-btn">Refresh</button></div></div>'+
 '<div class="mt-report-card p-4" id="mtReportContent"></div>';
 document.querySelectorAll('[data-report-tab]').forEach(function(b){b.onclick=function(){active=b.dataset.reportTab;render();};});
 document.getElementById('mtReportSearch').oninput=function(e){filters.search=e.target.value;renderContent();};
 document.getElementById('mtReportDepartment').onchange=function(e){filters.department=e.target.value;renderContent();};
 document.getElementById('mtReportStatus').onchange=function(e){filters.status=e.target.value;renderContent();};
 document.getElementById('mtReportFrom').onchange=function(e){filters.from=e.target.value;renderContent();};
 document.getElementById('mtReportTo').onchange=function(e){filters.to=e.target.value;renderContent();};
 document.getElementById('mtReportSort').onchange=function(e){filters.sort=e.target.value;renderContent();};
 document.getElementById('mtReportExport').onclick=exportCsv;
 document.getElementById('mtReportRefresh').onclick=render;
 renderContent();
}
function setOptions(){
 var rows=active==='coc'?cocRows():active==='coe'?coeRows():manpowerRows();
 var dep=document.getElementById('mtReportDepartment'),st=document.getElementById('mtReportStatus');
 if(!dep||!st)return;
 dep.innerHTML='<option value="">All departments</option>'+departments(rows).map(function(v){return '<option value="'+esc(v)+'" '+(filters.department===v?'selected':'')+'>'+esc(v)+'</option>';}).join('');
 st.innerHTML='<option value="">All statuses</option>'+statuses(rows).map(function(v){return '<option value="'+esc(v)+'" '+(filters.status===v?'selected':'')+'>'+esc(v)+'</option>';}).join('');
}
function renderContent(){
 setOptions();
 var content=document.getElementById('mtReportContent');if(!content)return;
 if(active==='coc'||active==='coe'){var source=certificateSource();if(source.status!=='ready'){content.innerHTML='<div class="mt-report-empty">'+esc(source.error||'Loading certificate records...')+'</div>';return;}}
 if(active==='coc'){
  var rows=filtered(cocRows());
  content.innerHTML=table(['Certificate ID','Personnel','School','Course','Department','Completion','Required','Rendered','Issue date','Status'],rows,function(r){return '<tr><td>'+esc(r.id)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.school)+'</td><td>'+esc(r.course)+'</td><td>'+esc(r.department)+'</td><td>'+esc(r.completion)+'</td><td>'+esc(r.required)+'</td><td>'+esc(r.rendered)+'</td><td>'+esc(r.issue)+'</td><td>'+esc(r.status)+'</td></tr>';});
 }else if(active==='coe'){
  var rows2=filtered(coeRows());
  content.innerHTML=table(['Certificate ID','Personnel','Department','Position','Engagement','Start','End','Issue date','Status'],rows2,function(r){return '<tr><td>'+esc(r.id)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.department)+'</td><td>'+esc(r.position)+'</td><td>'+esc(r.engagement)+'</td><td>'+esc(r.start)+'</td><td>'+esc(r.end)+'</td><td>'+esc(r.issue)+'</td><td>'+esc(r.status)+'</td></tr>';});
 }else{
  var rows3=filtered(manpowerRows());
  content.innerHTML=table(['Requisition','Department','Position','Employment','Requested','Filled','Remaining','Status','Progress'],rows3,function(r){return '<tr><td>'+esc(r.id)+'</td><td>'+esc(r.department)+'</td><td>'+esc(r.position)+'</td><td>'+esc(r.employment)+'</td><td>'+esc(r.requested)+'</td><td>'+esc(r.filled)+'</td><td>'+esc(r.remaining)+'</td><td>'+esc(r.status)+'</td><td>'+esc(r.progress)+'</td></tr>';});
 }
}
function exportCsv(){
 if((active==='coc'||active==='coe')&&certificateSource().status!=='ready')return alert(certificateSource().error||'Certificate records are not ready.');
 var rows=active==='coc'?filtered(cocRows()):active==='coe'?filtered(coeRows()):filtered(manpowerRows());
 var keys=rows.length?Object.keys(rows[0]):[],csv=[keys.join(',')].concat(rows.map(function(r){return keys.map(function(k){var v=String(r[k]==null?'':r[k]).replace(/"/g,'""');return '"'+v+'"';}).join(',');})).join('\n');
 var blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='reports-'+active+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},500);
}
function boot(){
 if(!management()){var h=document.getElementById('tab-reports-content');if(h)h.remove();return;}
 var css=document.createElement('link');css.rel='stylesheet';css.href='mt-unified-reports.css?v=1';document.head.appendChild(css);
 var main=document.querySelector('main');if(!main)return;
 var host=document.getElementById('tab-reports-content');if(!host){host=document.createElement('section');host.id='tab-reports-content';host.className='tab-content space-y-6 hidden';main.appendChild(host);}
 ['cocreports','coereports','manpowerreports'].forEach(function(id){var n=document.getElementById('nav-'+id);if(n)n.remove();var p=document.getElementById('tab-'+id+'-content');if(p)p.remove();});
 var old=window.switchTab;window.switchTab=function(id){if(id==='cocreports'||id==='coereports'||id==='manpowerreports')id='reports';if(typeof old==='function')old(id);if(id==='reports')setTimeout(render,0);};
 var oldRoute=window.routeFromHash; // reserved; access-control owns routing
 if(window.MTDocumentRecords)window.MTDocumentRecords.subscribe(function(){if(document.getElementById('mtReportContent'))renderContent();});
 render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,1200);});else setTimeout(boot,1200);
})();
