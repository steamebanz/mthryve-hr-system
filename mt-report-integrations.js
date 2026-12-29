(function(){
'use strict';
var categories=[
 {id:'manpower',label:'Manpower Reports',dateLabel:'Created date',note:'Filled and remaining positions are unavailable in this report.',columns:[['id','Requisition'],['department','Department'],['position','Position'],['headcount','Requested'],['status','Status'],['approval','Approval'],['date','Created date']]},
 {id:'coc',label:'COC Reports',dateLabel:'Issue date',note:'School, course, department and OJT hours are unavailable in this report.',columns:[['id','Certificate'],['name','Personnel'],['number','Certificate number'],['status','Status'],['date','Issue date']]},
 {id:'coe',label:'COE Reports',dateLabel:'Issue date',note:'Department and employment details are unavailable in this report.',columns:[['id','Certificate'],['name','Personnel'],['number','Certificate number'],['status','Status'],['date','Issue date']]},
 {id:'attendance',label:'Attendance Reports',dateLabel:'Attendance date',columns:[['name','Intern'],['date','Attendance date'],['timeIn','Time In'],['timeOut','Time Out'],['hours','Rendered hours'],['status','Status']]},
 {id:'ojt',label:'OJT Reports',dateLabel:'',columns:[['name','Intern'],['status','Status'],['required','Required hours'],['rendered','Rendered hours'],['remaining','Remaining hours'],['progress','Progress']]},
 {id:'recruitment',label:'Recruitment Reports',dateLabel:'Application created date',note:'Recruiter information is unavailable in this report.',columns:[['id','Application'],['name','Applicant'],['position','Position'],['department','Department'],['status','Stage'],['date','Created date']]}
];
var mode='reports',category='manpower',filters={search:'',department:'',status:'',from:'',to:''};
var data={status:'idle',rows:[],error:'',generated:''};
var sheets={status:'idle',connected:false,stored:false,busy:false,spreadsheetId:'',category:'manpower',lastSuccess:{},lastSuccessFor:'',message:'',error:''};
var sequence=0,sheetEpoch=0,sessionKey='',activeKey='',authReady=false,booted=false;
var esc=function(value){return String(value==null?'':value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
function user(){return window.MTAuth&&window.MTAuth.getUser?window.MTAuth.getUser():null;}
function identity(value){return value?[value.id,value.role,value.status].join('|'):'';}
function allowed(value){return !!(value&&value.id&&value.status==='active'&&['management','hr_admin','hr_intern'].indexOf(value.role)>=0);}
function config(){return categories.find(function(item){return item.id===category;});}
function readPages(table,options,current){
 var rows=[],size=500;
 function next(){
  if(!current())return Promise.reject(new Error('The session or report changed.'));
  if(!window.MTDataService||typeof window.MTDataService.select!=='function')return Promise.reject(new Error('The authenticated data service is unavailable.'));
  return Promise.resolve().then(function(){
   if(!current())throw new Error('The session or report changed.');
   return window.MTDataService.select(table,Object.assign({},options,{range:{from:rows.length,to:rows.length+size-1}}));
  }).then(function(result){
   if(!result||!Array.isArray(result.data))throw new Error('Invalid response while loading '+table+'.');
   rows=rows.concat(result.data);return result.data.length===size?next():rows;
  });
 }
 return next();
}
function namedProfiles(rows,key,current){
 var ids=Array.from(new Set(rows.map(function(row){return row[key];}).filter(Boolean))),requests=[];
 for(var i=0;i<ids.length;i+=100)requests.push(readPages('profiles',{columns:'id,full_name',filters:[{column:'id',operator:'in',value:ids.slice(i,i+100)}],order:{column:'id'}},current));
 return Promise.all(requests).then(function(parts){
  var names={};parts.forEach(function(part){part.forEach(function(profile){var name=typeof profile.full_name==='string'?profile.full_name.trim():'';if(name)names[profile.id]=name;});});return names;
 });
}
function day(value){return value?String(value).slice(0,10):'';}
function show(value){return value==null||value===''?'—':String(value);}
function attendanceTime(value,other){
 if(!value)return '—';
 var date=new Date(value),otherDate=other?new Date(other):null;
 if(Number.isNaN(date.getTime()))return 'Invalid time';
 var differentDay=otherDate&&!Number.isNaN(otherDate.getTime())&&date.toDateString()!==otherDate.toDateString();
 return date.toLocaleTimeString('en-PH',{hour:'numeric',minute:'2-digit'})+(differentDay?' · '+date.toLocaleDateString('en-PH',{month:'short',day:'numeric'}):'');
}
function previewCell(row,column){
 var key=column[0],value=row[key];
 if(category==='attendance'){
  if(key==='timeIn'||key==='timeOut')return esc(attendanceTime(value,key==='timeIn'?row.timeOut:row.timeIn));
  if(key==='hours')return esc(value==null||value===''?'—':String(value)+' hrs');
  if(key==='status')return '<span class="mri-badge '+(value==='Timed In'?'warn':'ok')+'">'+esc(show(value))+'</span>';
  if(key==='name'&&value==='Profile unavailable')return '<span class="mri-unavailable">Profile unavailable</span>';
 }
 return esc(show(value));
}
function loadCategory(id,current){
 var byId={order:{column:'id',ascending:true}};
 if(id==='manpower')return Promise.all([
  readPages('manpower_records',{columns:'id,department_id,position,headcount,status,approval_status,created_at',order:{column:'id'}},current),
  readPages('departments',{columns:'id,name',order:{column:'id'}},current)
 ]).then(function(result){
  var departments={};result[1].forEach(function(row){departments[row.id]=row.name;});
  return result[0].map(function(row){return {id:row.id,department:departments[row.department_id]||'Department unavailable',position:row.position,headcount:row.headcount,status:row.status,approval:row.approval_status,date:day(row.created_at)};});
 });
 if(id==='coc'||id==='coe')return readPages('certificate_records',{columns:'id,profile_id,certificate_type,status,certificate_number,issued_at',filters:[{column:'certificate_type',value:id.toUpperCase()}],order:{column:'id'}},current).then(function(rows){
  return namedProfiles(rows,'profile_id',current).then(function(names){return rows.map(function(row){return {id:row.id,name:names[row.profile_id]||'Profile unavailable',number:row.certificate_number,status:row.status,date:day(row.issued_at)};});});
 });
 if(id==='attendance')return readPages('attendance',{columns:'id,user_id,attendance_date,time_in,time_out,rendered_hours',order:[{column:'attendance_date',ascending:false},{column:'id'}]},current).then(function(rows){
  return namedProfiles(rows,'user_id',current).then(function(names){return rows.map(function(row){return {name:names[row.user_id]||'Profile unavailable',date:row.attendance_date,timeIn:row.time_in,timeOut:row.time_out,hours:row.rendered_hours,status:row.time_out?'Timed Out':'Timed In'};});});
 });
 if(id==='ojt')return readPages('ojt_masterlist',{columns:'id,profile_id,name,status,required_hours,rendering_hours',order:byId.order},current).then(function(rows){
  return namedProfiles(rows,'profile_id',current).then(function(names){return rows.map(function(row){
   var rendered=row.rendering_hours,required=row.required_hours;
   var validRendered=rendered!=null&&rendered!==''&&Number.isFinite(Number(rendered))&&Number(rendered)>=0;
   var validRequired=required!=null&&required!==''&&Number.isFinite(Number(required))&&Number(required)>=0;
   var name=row.profile_id?names[row.profile_id]||'Profile unavailable':row.name;
   return {name:name,status:row.status,required:required,rendered:rendered,
    remaining:validRendered&&validRequired?Math.max(Number(required)-Number(rendered),0).toFixed(2):null,
    progress:validRendered&&validRequired&&Number(required)>0?Math.min(Number(rendered)/Number(required)*100,100).toFixed(1)+'%':null};
  });});
 });
 if(id==='recruitment')return Promise.all([
  readPages('ats_applications',{columns:'id,applicant_id,requisition_id,stage,created_at',order:{column:'id'}},current),
  readPages('applicants',{columns:'id,full_name',order:{column:'id'}},current),
  readPages('manpower_records',{columns:'id,position,department_id',order:{column:'id'}},current),
  readPages('departments',{columns:'id,name',order:{column:'id'}},current)
 ]).then(function(result){
  var applicants={},requisitions={},departments={};
  result[1].forEach(function(row){applicants[row.id]=row;});result[2].forEach(function(row){requisitions[row.id]=row;});result[3].forEach(function(row){departments[row.id]=row.name;});
  return result[0].map(function(row){var applicant=applicants[row.applicant_id],requisition=requisitions[row.requisition_id];return {id:row.id,name:applicant&&applicant.full_name||'Applicant unavailable',position:requisition&&requisition.position||'Requisition unavailable',department:requisition&&departments[requisition.department_id]||'Department unavailable',status:row.stage,date:day(row.created_at)};});
 });
 return readPages('daily_reports',{columns:'id,user_id,report_date,report_type,body,status,created_at',order:[{column:'report_date',ascending:false},{column:'id'}]},current).then(function(rows){
  return namedProfiles(rows,'user_id',current).then(function(names){return rows.map(function(row){return {name:names[row.user_id]||'Profile unavailable',date:row.report_date,type:row.report_type,body:row.body,status:row.status,submitted:row.created_at};});});
 });
}
function refresh(){
 var currentUser=user(),key=identity(currentUser),requested=category,request=++sequence;
 data={status:'loading',rows:[],error:'',generated:''};
 if(!authReady||!allowed(currentUser)){data.status='error';data.error='An active authorized account is required.';render();return Promise.resolve(false);}
 render();
 function current(){return request===sequence&&identity(user())===key&&category===requested&&authReady;}
 return loadCategory(requested,current).then(function(rows){
  if(!current())return false;
  data.status='ready';data.rows=rows;render();return true;
 },function(error){
  if(!current())return false;
  data.status='error';data.error=error&&error.message||'Report data could not be loaded.';render();return false;
 });
}
function filteredRows(){
 var search=filters.search.trim().toLowerCase();
 return data.rows.filter(function(row){
  var text=config().columns.map(function(column){return row[column[0]]==null?'':row[column[0]];}).join(' ').toLowerCase();
  return (!search||text.indexOf(search)>=0)&&(!filters.department||row.department===filters.department)&&(!filters.status||row.status===filters.status)&&
   (!filters.from||!!row.date&&row.date>=filters.from)&&(!filters.to||!!row.date&&row.date<=filters.to);
 });
}
function csvCell(value){
 var text=String(value==null?'':value);
 if(/^[ \t]*[\t\r\n]/.test(text)||/^[\s\u0000-\u001f\u007f\ufeff]*[=+\-@]/.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
}
function exportCsv(){
 if(!allowed(user())||!authReady||data.status!=='ready')return;
 var rows=filteredRows(),columns=config().columns;
 if(!rows.length){alert('No filtered records to export.');return;}
 var csv=[columns.map(function(column){return csvCell(column[1]);}).join(',')].concat(rows.map(function(row){return columns.map(function(column){return csvCell(row[column[0]]);}).join(',');})).join('\r\n');
 var url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
 link.href=url;link.download='mthryve-'+category+'-report.csv';document.body.appendChild(link);link.click();link.remove();setTimeout(function(){URL.revokeObjectURL(url);},500);
}
function options(values,selected,empty){
 return '<option value="">'+esc(empty)+'</option>'+values.map(function(value){return '<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(value)+'</option>';}).join('');
}
function valuesFor(key){
 var values=Array.from(new Set(data.rows.map(function(row){return row[key];}).filter(function(value){return typeof value==='string'&&value;})));
 if(filters[key]&&values.indexOf(filters[key])<0)values.push(filters[key]);
 return values.sort();
}
function sheetCall(payload){
 if(!window.MTDataService||typeof window.MTDataService.sheetsIntegration!=='function')return Promise.reject(new Error('Google Sheets integration is not configured.'));
 return window.MTDataService.sheetsIntegration(payload);
}
function sheetAction(action,payload){
 if(sheets.busy||!authReady||!allowed(user()))return Promise.resolve();
 var key=identity(user()),epoch=sheetEpoch,request=Object.assign({action:action},payload||{});
 sheets.busy=true;sheets.error='';sheets.message='';render();
 return sheetCall(request).then(function(result){
  if(identity(user())!==key||!authReady||sheetEpoch!==epoch)return;
  if(action==='start'){
   if(!result.url||result.url.indexOf('https://accounts.google.com/')!==0)throw new Error('Google returned an invalid authorization URL.');
   window.location.assign(result.url);return;
  }
  if(action==='status'){sheets.connected=!!result.connected;sheets.stored=!!result.stored;sheets.lastSuccess=result.lastSuccess||{};sheets.lastSuccessFor=result.connected?(request.spreadsheetId||''):'';sheets.status='ready';if(result.needsReconnect)sheets.error='Google authorization could not be verified. Retry, or disconnect and reconnect if it has expired.';}
  if(action==='finish'){sheets.connected=true;sheets.stored=true;sheets.status='ready';sheets.message='Google account connected and verified.';}
  if(action==='disconnect'||action==='forget'){sheets.connected=false;sheets.stored=false;sheets.lastSuccess={};sheets.lastSuccessFor='';sheets.status='ready';sheets.message=action==='disconnect'?'Google access revoked and connection removed.':'Saved connection removed. Google access may still need to be revoked in your Google account.';}
  if(action==='sync'){
   if(sheets.lastSuccessFor!==request.spreadsheetId){sheets.lastSuccess={};sheets.lastSuccessFor='';}
   sheets.lastSuccess[request.category]=result.lastSuccess;
   sheets.message='Synchronized '+result.rows+' records to '+result.worksheet+'.';
  }
 }).catch(function(error){
  if(identity(user())!==key||!authReady||sheetEpoch!==epoch)return;
  sheets.error=error&&error.message||'Google Sheets request failed.';
  if(action==='status'||action==='finish'){sheets.status='error';sheets.connected=false;}
  if(action==='sync'||action==='disconnect'){sheets.status='error';sheets.connected=false;}
 }).then(function(){
  if(identity(user())!==key||!authReady||sheetEpoch!==epoch)return;
  sheets.busy=false;render();
 });
}
function sheetsStatus(){
 var payload={};if(sheets.spreadsheetId.trim())payload.spreadsheetId=sheets.spreadsheetId.trim();
 return sheetAction('status',payload);
}
function finishSheetsRedirect(){
 if(!window.location.search||!window.history||!authReady||!allowed(user()))return;
 var query=new URLSearchParams(window.location.search),state=query.get('sheets_state'),error=query.get('sheets_error');
 if(!state&&!error)return;
 query.delete('sheets_state');query.delete('sheets_error');
 var remaining=query.toString();
 window.history.replaceState(null,'',window.location.pathname+(remaining?'?'+remaining:'')+window.location.hash);
 mode='sheets';
 if(error){sheets.status='error';sheets.error='Google authorization was declined, expired, or could not be verified. Try connecting again.';render();return;}
 sheetAction('finish',{state:state});
}
function renderSheets(html,host){
 var disabled=sheets.busy?'disabled':'';
 var state=sheets.busy?'Checking or updating Google Sheets...':sheets.status==='idle'?'Connection status not checked.':sheets.connected?'Connected and verified.':sheets.stored||sheets.status==='error'?'Connection not verified.':'Not connected.';
 var time=sheetLastSuccessText();
 html+='<div class="mri-card p-4"><h2 class="font-bold">Google Sheets</h2><p class="text-xs text-slate-500 mt-2">One-way export from live records visible to your account. Sheets never writes to MThryve. Sync replaces the entire dedicated category worksheet; other worksheets are unchanged. Report filters do not apply.</p>'+
 '<p role="status" class="text-xs mt-3">'+esc(state)+'</p>'+
 (sheets.error?'<p role="alert" class="text-xs mt-3">'+esc(sheets.error)+'</p>':'')+
 (sheets.message?'<p role="status" class="text-xs mt-3">'+esc(sheets.message)+'</p>':'')+
 '<div class="mri-controls mt-3"><button type="button" class="mri-btn" id="mriSheetsStatus" '+disabled+'>Refresh connection status</button>'+
 (!sheets.stored?'<button type="button" class="mri-btn primary" id="mriSheetsConnect" '+disabled+'>Connect Google</button>':'')+
 (sheets.stored?'<button type="button" class="mri-btn danger" id="mriSheetsDisconnect" '+disabled+'>Disconnect</button> <button type="button" class="mri-btn" id="mriSheetsForget" '+disabled+'>Remove saved connection</button>':'')+'</div>'+
 '<div class="mri-controls mt-3"><label class="mri-field">Destination spreadsheet ID<input id="mriSpreadsheet" class="mri-input" value="'+esc(sheets.spreadsheetId)+'" placeholder="Spreadsheet ID" '+disabled+'></label>'+
 '<label class="mri-field">Report category<select id="mriSheetsCategory" class="mri-select" '+disabled+'>'+categories.map(function(item){return '<option value="'+esc(item.id)+'" '+(item.id===sheets.category?'selected':'')+'>'+esc(item.label)+'</option>';}).join('')+'</select></label>'+
 '<button type="button" class="mri-btn primary" id="mriSheetsSync" '+(!sheets.connected||sheets.busy?'disabled':'')+'>Sync to Google Sheets</button></div>'+
 '<p class="text-xs text-slate-500 mt-3">Last successful sync for this category: <span id="mriSheetsLastSuccess">'+esc(time)+'</span></p></div>';
 host.innerHTML=html;wire(host);
}
function sheetLastSuccessText(){
 var time=sheets.lastSuccess[sheets.category];
 if(time)return time;
 return sheets.lastSuccessFor&&sheets.lastSuccessFor===sheets.spreadsheetId.trim()?'None recorded for this destination.':'Refresh connection status to check this destination.';
}
function renderPreview(){
 var preview=document.getElementById('mriReportPreview');if(!preview)return;
 if(data.status==='loading'||data.status==='idle'){preview.innerHTML='<div class="mri-empty" role="status">Loading report records...</div>';return;}
 if(data.status==='error'){preview.innerHTML='<div class="mri-empty" role="alert">Report could not be loaded: '+esc(data.error)+'</div>';return;}
 var rows=filteredRows(),columns=config().columns;
 preview.innerHTML=(data.generated?'<p role="status" class="text-xs mb-3">Report generated from the current filters.</p>':'')+'<p class="text-xs text-slate-500 mb-3">'+rows.length+' matching records</p>'+
 (rows.length?'<div class="overflow-x-auto"><table class="mri-table"><thead><tr>'+columns.map(function(column){return '<th'+(category==='attendance'&&column[0]==='hours'?' class="mri-hours"':'')+'>'+esc(column[1])+'</th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(row){return '<tr>'+columns.map(function(column){return '<td'+(category==='attendance'&&column[0]==='hours'?' class="mri-hours"':'')+'>'+previewCell(row,column)+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>':'<div class="mri-empty">No records match the current filters.</div>');
}
function render(){
 var host=document.getElementById('tab-reports-content');if(!host)return;
 if(!authReady||!allowed(user())){host.innerHTML='<div class="mri-empty" role="alert">An active authorized account is required to view reports.</div>';return;}
 var html='<div class="mri-toolbar mb-4"><div><h1 class="text-xl font-extrabold text-slate-900">Reports</h1><p class="mt-1 text-xs text-slate-500">Live records visible to your account.</p></div>'+
  '<div class="mri-toolbar-actions"><button type="button" id="mriGenerate" class="mri-btn primary" '+(data.status==='ready'?'':'disabled')+'>Generate Report</button><button type="button" id="mriExportNow" class="mri-btn" '+(data.status==='ready'?'':'disabled')+'>Export CSV</button><button type="button" id="mriRefresh" class="mri-btn" '+(data.status==='loading'?'disabled':'')+'>Refresh</button></div></div>'+
  '<label class="mri-field"><span class="sr-only">Report type</span><select id="mriReportType" class="mri-select">'+categories.map(function(item){return '<option value="'+item.id+'" '+(category===item.id?'selected':'')+'>'+item.label+'</option>';}).join('')+'</select></label>'+
  [['export','Export CSV'],['sheets','Google Sheets'],['sync','Data Sync'],['import','Import CSV']].map(function(item){return '<button type="button" hidden class="mri-tab" data-mri-mode="'+item[0]+'">'+item[1]+'</button>';}).join('')+
  categories.map(function(item){return '<button type="button" hidden data-mri-report="'+item.id+'">'+item.label+'</button>';}).join('');
 if(mode==='sheets'||mode==='sync'){renderSheets(html,host);return;}
 if(mode==='import'){
  var message='CSV import is not configured. No records are imported.';
  host.innerHTML=html+'<div class="mri-empty">'+message+'</div>';wire(host);return;
 }
 var ready=data.status==='ready',hasDepartment=config().columns.some(function(column){return column[0]==='department';}),hasDate=!!config().dateLabel;
 html+='<div class="mri-controls mb-3"><label class="mri-field">Search<input id="mriSearch" class="mri-input" value="'+esc(filters.search)+'" placeholder="Search report"></label>'+
 '<label class="mri-field">Department<select id="mriDepartment" class="mri-select" '+(!hasDepartment?'disabled':'')+'>'+options(valuesFor('department'),filters.department,'All departments')+'</select></label>'+
 '<label class="mri-field">Status<select id="mriStatus" class="mri-select">'+options(valuesFor('status'),filters.status,'All statuses')+'</select></label>'+
 '<label class="mri-field">From<input id="mriFrom" type="date" class="mri-input" value="'+esc(filters.from)+'" '+(!hasDate?'disabled':'')+'></label><label class="mri-field">To<input id="mriTo" type="date" class="mri-input" value="'+esc(filters.to)+'" '+(!hasDate?'disabled':'')+'></label>'+
 '</div>'+
 '<p class="text-xs text-slate-500 mb-3" title="'+esc(hasDate?'Date filter: '+config().dateLabel+'. Records without a date are excluded when filtering.':'Date filtering is unavailable for this report.')+'">Date range help <i class="fa-solid fa-circle-info"></i></p>'+
 (config().note?'<p class="text-xs text-slate-500 mb-3">'+esc(config().note)+'</p>':'')+
 '<div id="mriReportPreview"></div>';
 host.innerHTML=html;wire(host);renderPreview();
}
function wire(host){
 if(host.dataset.mriWired)return;
 host.dataset.mriWired='true';
 host.addEventListener('click',function(event){
  var button=event.target&&event.target.closest?event.target.closest('button'):null;
  if(!button||!host.contains(button)||button.disabled||!allowed(user())||!authReady)return;
  if(button.id==='mriAdminSheets'||(button.dataset.mriMode==='sheets')){mode='sheets';render();if(sheets.status==='idle')sheetsStatus();return;}
  if(button.id==='mriAdminSync'||(button.dataset.mriMode==='sync')){mode='sync';render();if(sheets.status==='idle')sheetsStatus();return;}
  if(button.id==='mriAdminImport'||(button.dataset.mriMode==='import')){mode='import';render();return;}
  if(button.dataset.mriMode){mode=button.dataset.mriMode;render();if((mode==='sheets'||mode==='sync')&&sheets.status==='idle')sheetsStatus();return;}
  if(button.dataset.mriReport){
   if(!categories.some(function(item){return item.id===button.dataset.mriReport;}))return;
   category=button.dataset.mriReport;filters={search:'',department:'',status:'',from:'',to:''};refresh();return;
  }
  if(button.id==='mriRefresh')return refresh();
  if(button.id==='mriSheetsStatus')return sheetsStatus();
  if(button.id==='mriSheetsConnect')return sheetAction('start');
  if(button.id==='mriSheetsDisconnect')return sheetAction('disconnect');
  if(button.id==='mriSheetsForget'&&window.confirm('Remove the saved connection? This does not revoke Google access. Revoke access in your Google account separately.'))return sheetAction('forget');
  if(button.id==='mriSheetsSync')return sheetAction('sync',{spreadsheetId:sheets.spreadsheetId.trim(),category:sheets.category});
  if(button.id==='mriExportNow')return exportCsv();
  if(button.id==='mriGenerate'&&data.status==='ready'){data.generated='yes';renderPreview();}
 });
 function change(event){
  if(!allowed(user())||!authReady)return;
  if(event.target.id==='mriSpreadsheet'){
   if(sheets.spreadsheetId!==event.target.value){
    sheets.spreadsheetId=event.target.value;sheets.lastSuccess={};sheets.lastSuccessFor='';
    var lastSuccess=document.getElementById('mriSheetsLastSuccess');if(lastSuccess)lastSuccess.textContent=sheetLastSuccessText();
   }
   return;
  }
  if(event.target.id==='mriSheetsCategory'){
   if(categories.some(function(item){return item.id===event.target.value;})){sheets.category=event.target.value;render();}
   return;
  }
   if(event.target.id==='mriReportType'){
    if(categories.some(function(item){return item.id===event.target.value;})){category=event.target.value;filters={search:'',department:'',status:'',from:'',to:''};refresh();render();}
    return;
   }
  var keys={mriSearch:'search',mriDepartment:'department',mriStatus:'status',mriFrom:'from',mriTo:'to'},key=keys[event.target.id];
  if(!key||!allowed(user())||!authReady)return;
  filters[key]=event.target.value;data.generated='';renderPreview();
 }
 host.addEventListener('input',change);host.addEventListener('change',change);
}
function boot(){
 if(booted)return;
 var main=document.querySelector('main');if(!main)return;
 booted=true;
 var host=document.getElementById('tab-reports-content'),created=!host;
 if(!host){host=document.createElement('section');host.id='tab-reports-content';host.className='tab-content space-y-6 hidden';main.appendChild(host);}
 var css=document.createElement('link');css.rel='stylesheet';css.href='mt-report-integrations.css?v=1';document.head.appendChild(css);
 function activate(){
  if(host.classList.contains('hidden')){activeKey='';return;}
  var current=user();
  if(!authReady||!allowed(current)){activeKey='';render();return;}
  var key=identity(current);if(activeKey===key)return;
  activeKey=key;refresh();
 }
 var observer=new MutationObserver(activate);observer.observe(host,{attributes:true,attributeFilter:['class']});
 var old=window.switchTab;window.switchTab=function(id){if(typeof old==='function')old(id);activate();};
 if(window.MTAuth&&typeof window.MTAuth.onAuthStateChange==='function')window.MTAuth.onAuthStateChange(function(state){
  authReady=!!(state&&state.initialized);
  var key=identity(state&&state.user);
  if(key!==sessionKey||!authReady){sessionKey=key;sequence++;sheetEpoch++;activeKey='';data={status:'idle',rows:[],error:'',generated:''};filters={search:'',department:'',status:'',from:'',to:''};sheets={status:'idle',connected:false,stored:false,busy:false,spreadsheetId:'',category:'manpower',lastSuccess:{},lastSuccessFor:'',message:'',error:''};render();}
  finishSheetsRedirect();
  activate();
 });
 if(created&&authReady&&allowed(user())&&window.location.hash==='#/reports'&&host.classList.contains('hidden')&&typeof window.switchTab==='function')window.switchTab('reports');
 activate();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,1400);});else setTimeout(boot,1400);
})();
