(function(){
'use strict';
var section='time';
var live={attendance:[],ojt:[],assignedProfiles:[],profileNames:{},profileNamesError:'',attendanceStatus:'idle',ojtStatus:'idle',attendanceError:'',ojtError:'',feedback:'',pending:false};
var loadSequence=0, sessionKey='', sessionVersion=0;
var profileNameSequence=0,profileNameRequests={};
var reports={rows:[],status:'idle',error:'',feedback:'',pending:false};
var reportLoadSequence=0;
var footprints={rows:[],names:{},status:'idle',error:'',page:0,pageSize:50,total:0,diagnostics:[]},footprintLoadSequence=0;
var productionMode=window.MT_FRONTEND_MODE==='production',productionHost=null,stylesLoaded=false;
var esc=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
function role(){var u=currentUser();return u?u.role:'';}
function canManage(){return ['management','hr_admin','hr_intern'].indexOf(role())>=0;}
function canViewFootprints(){return ['management','hr_admin'].indexOf(role())>=0;}
function canViewOwnFootprints(){return ['hr_intern','independent_contractor','intern'].indexOf(role())>=0;}
function currentUser(){return window.MTAuth&&window.MTAuth.getUser?window.MTAuth.getUser():null;}
function identity(u){return u?[u.id,u.role,u.status].join('|'):'';}
function productionAuthAllowsRequests(){
 if(!productionMode)return true;
 var u=currentUser();
 return !!(authReady&&u&&u.id&&u.status==='active');
}
function manilaDate(value){
 var date=value?new Date(value):new Date();if(Number.isNaN(date.getTime()))return '';
 var parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 var value={};parts.forEach(function(p){value[p.type]=p.value;});return value.year+'-'+value.month+'-'+value.day;
}
function timestamp(value){
 if(!value)return '—';
 var date=new Date(value);
 return Number.isNaN(date.getTime())?'Invalid timestamp':new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true}).format(date);
}
function canClock(u){return !!(u&&u.id&&u.role==='intern'&&u.status==='active'&&productionAuthAllowsRequests());}
function validAttendanceRecord(record){
 if(!record||!record.id||!record.user_id||typeof record.attendance_date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(record.attendance_date))return false;
 var date=new Date(record.attendance_date+'T00:00:00.000Z');
 var timeIn=new Date(record.time_in);
 if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==record.attendance_date||!record.time_in||Number.isNaN(timeIn.getTime()))return false;
 if(record.time_out){
  var timeOut=new Date(record.time_out);
  if(Number.isNaN(timeOut.getTime())||timeOut<timeIn)return false;
 }
 if(record.rendered_hours!=null){
  var hours=Number(record.rendered_hours);
  if(record.rendered_hours===''||!Number.isFinite(hours)||hours<0)return false;
 }
 return true;
}
function isOpen(record){return !!(record&&!record.time_out);}
function loadAssignedProfiles(userId){
 if(!window.MTOICAssignedPersonnel||typeof window.MTOICAssignedPersonnel.load!=='function')return Promise.reject(new Error('Assigned personnel are unavailable.'));
 return Promise.resolve().then(function(){return window.MTOICAssignedPersonnel.load(userId);}).then(function(profiles){
  if(!Array.isArray(profiles))throw new Error('Assigned personnel returned an invalid response.');
  return profiles.filter(function(profile){
   return profile&&profile.id&&profile.status==='active'&&['intern','independent_contractor'].indexOf(profile.role)>=0;
  });
 });
}
function service(){
 if(!productionAuthAllowsRequests())throw new Error('An active authenticated account is required.');
 if(!window.MTDataService||typeof window.MTDataService.select!=='function'||typeof window.MTDataService.rpc!=='function')throw new Error('The authenticated data service is unavailable.');
 return window.MTDataService;
}
function readPages(table,options){
 var rows=[],page=0,size=500;
 function next(){
  return Promise.resolve().then(function(){return service().select(table,Object.assign({},options,{range:{from:page*size,to:(page+1)*size-1}}));}).then(function(result){
   if(!result||!Array.isArray(result.data))throw new Error('Invalid '+table+' response.');
   rows=rows.concat(result.data);if(result.data.length===size){page++;return next();}return rows;
  });
 }
 return next();
}
function refreshProfileNames(ids,isCurrent){
 ids=Array.from(new Set(ids.filter(Boolean)));
 if(!ids.length)return Promise.resolve();
 var request=++profileNameSequence;
 live.profileNamesError='';
 ids.forEach(function(id){profileNameRequests[id]=request;delete live.profileNames[id];});
 return readPages('profiles',{columns:'id,full_name',filters:[{column:'id',operator:'in',value:ids}]}).then(function(rows){
  if(!isCurrent())return;
  rows.forEach(function(profile){
   var name=typeof profile.full_name==='string'?profile.full_name.trim():'';
   if(profileNameRequests[profile.id]===request&&name)live.profileNames[profile.id]=name;
  });
 },function(error){
  if(!isCurrent())return;
  if(ids.some(function(id){return profileNameRequests[id]===request;}))live.profileNamesError=error.message||'Profile names could not be refreshed.';
  console.error('[Time Tracking] Unable to refresh linked profile names:',error);
 });
}
function refreshLive(requested){
 var loadAttendance=requested?requested.attendance===true:!productionMode||section==='time'||section==='reminders';
 var loadOjt=requested?requested.ojt===true:!productionMode||section==='hours'||section==='reminders';
 if(!productionAuthAllowsRequests()){
  if(productionHost)render();
  return Promise.resolve();
 }
 var u=currentUser(),key=identity(u),sequence=++loadSequence;
 if(loadAttendance){live.attendance=[];live.attendanceError='';}
 if(loadOjt){live.ojt=[];live.ojtError='';live.assignedProfiles=[];}
 live.profileNames={};live.profileNamesError='';
 if(!u||!u.id||u.status!=='active'){
  if(loadAttendance){live.attendanceStatus='error';live.attendanceError='An active authenticated account is required.';}
  if(loadOjt){live.ojtStatus='error';live.ojtError='An active authenticated account is required.';}
  if(section==='time'||section==='hours'||section==='reminders')render();return Promise.resolve();
 }
 var canReadOjt=canManage()||u.role==='intern'||u.role==='oic';
 if(loadAttendance)live.attendanceStatus='loading';
 if(loadOjt)live.ojtStatus=canReadOjt?'loading':'unavailable';
 if(section==='time'||section==='hours'||section==='reminders')render();
 function current(){return sequence===loadSequence&&identity(currentUser())===key;}
 var assignedProfiles=u.role==='oic'&&(loadAttendance||loadOjt)?loadAssignedProfiles(u.id):null;
 var attendanceOptions={columns:'id,user_id,attendance_date,time_in,time_out,rendered_hours',order:[{column:'attendance_date',ascending:false},{column:'id',ascending:true}]};
 if(!canManage()&&u.role!=='oic')attendanceOptions.filters=[{column:'user_id',value:u.id}];
 var attendance=Promise.resolve();
 if(loadAttendance&&u.role==='oic'){
  attendance=assignedProfiles.then(function(profiles){
   var ids=profiles.map(function(profile){return profile.id;});
   if(current())live.assignedProfiles=profiles;
   if(!current()||!ids.length)return [];
   var options={columns:attendanceOptions.columns,order:attendanceOptions.order,filters:[{column:'user_id',operator:'in',value:ids}]};
   return readPages('attendance',options).then(function(rows){
    if(rows.some(function(row){return ids.indexOf(row.user_id)<0;}))throw new Error('Attendance query returned records outside assigned personnel.');
    return rows;
   });
  }).then(function(rows){
   if(current()){live.attendance=rows;live.attendanceStatus='ready';if(section==='time'||section==='hours'||section==='reminders')render();}
  }).catch(function(error){
   if(current()){live.attendanceStatus='error';live.attendanceError=error.message||'Assigned attendance could not be loaded.';if(section==='time'||section==='hours'||section==='reminders')render();}
  });
 }else if(loadAttendance){
  attendance=readPages('attendance',attendanceOptions).then(function(rows){
   if(current()){live.attendance=rows;live.attendanceStatus='ready';if(section==='time'||section==='hours'||section==='reminders')render();}
  },function(error){
   if(current()){live.attendanceStatus='error';live.attendanceError=error.message||'Attendance could not be loaded.';if(section==='time'||section==='hours'||section==='reminders')render();}
  });
 }
 var ojtOptions={columns:'id,profile_id,name,status,required_hours,rendering_hours',order:{column:'id',ascending:true}};
 if(u.role==='intern')ojtOptions.filters=[{column:'profile_id',value:u.id}];
 var ojt=Promise.resolve();
 if(loadOjt&&u.role==='oic'){
  ojt=assignedProfiles.then(function(profiles){
   var ids=profiles.map(function(profile){return profile.id;});
   if(current())live.assignedProfiles=profiles;
   if(!current()||!ids.length)return [];
   ojtOptions.filters=[{column:'profile_id',operator:'in',value:ids}];
   return readPages('ojt_masterlist',ojtOptions).then(function(rows){
    if(rows.some(function(row){return ids.indexOf(row.profile_id)<0;}))throw new Error('OJT query returned records outside assigned personnel.');
    return rows;
   });
  }).then(function(rows){
   if(current()){live.ojt=rows;live.ojtStatus='ready';if(section==='time'||section==='hours'||section==='reminders')render();}
  },function(error){
   if(current()){live.ojtStatus='error';live.ojtError=error.message||'Assigned OJT progress could not be loaded.';if(section==='time'||section==='hours'||section==='reminders')render();}
  });
 }else if(loadOjt&&canReadOjt){
  ojt=readPages('ojt_masterlist',Object.assign({},ojtOptions,{filters:ojtOptions.filters})).then(function(rows){
  if(current()){live.ojt=rows;live.ojtStatus='ready';if(section==='time'||section==='hours'||section==='reminders')render();}
 },function(error){
  if(current()){live.ojtStatus='error';live.ojtError=error.message||'OJT progress could not be loaded.';if(section==='time'||section==='hours'||section==='reminders')render();}
  });
 }
 return Promise.all([attendance,ojt]).then(function(){
  if(!current())return;
  var ids=(loadAttendance?live.attendance.map(function(row){return row.user_id;}):[])
   .concat(loadOjt?live.ojt.map(function(row){return row.profile_id;}):[]);
  return refreshProfileNames(ids,current);
 }).then(function(){
  if(current()&&(section==='time'||section==='hours'||section==='reminders'))render();
 });
}
function ensureClockReport(kind,u,body,key,version){
 var type=kind==='in'?'SOD':'EOD',date=manilaDate();
 return Promise.resolve().then(function(){
  if(identity(currentUser())!==key||version!==sessionVersion)throw new Error('The active session changed before the daily report was saved.');
  return service().select('daily_reports',{
   columns:'id,user_id,report_date,report_type,body,status',
   filters:[{column:'user_id',value:u.id},{column:'report_date',value:date},{column:'report_type',value:type}]
  });
 }).then(function(result){
  if(identity(currentUser())!==key||version!==sessionVersion)return null;
  if(!result||!Array.isArray(result.data))throw new Error('The daily report check returned an invalid response.');
  if(result.data.length>1)throw new Error('Multiple '+type+' reports exist for today. Contact HR before clocking.');
  if(result.data.length){
   var existing=result.data[0];
   if(existing.user_id!==u.id||existing.report_date!==date||existing.report_type!==type||!existing.id||!String(existing.body||'').trim()){
    throw new Error('The existing '+type+' report is incomplete. Contact HR before clocking.');
   }
   if(existing.status==='needs_revision')throw new Error('Your existing '+type+' report needs revision before clocking.');
   return existing;
  }
  return service().insert('daily_reports',{
   user_id:u.id,report_date:date,report_type:type,body:body,status:'submitted'
  },{returning:'id,user_id,report_date,report_type,body,status',single:true}).then(function(saved){
   if(identity(currentUser())!==key||version!==sessionVersion)return null;
   if(!saved||!saved.data||!saved.data.id||saved.data.user_id!==u.id||
      saved.data.report_date!==date||saved.data.report_type!==type){
    throw new Error('The '+type+' report could not be confirmed as saved.');
   }
   if(reports.status==='ready'&&!reports.rows.some(function(row){return row.id===saved.data.id;}))reports.rows.unshift(saved.data);
   return saved.data;
  });
 });
}
function clockAction(kind){
 var u=currentUser();
 if(!canClock(u)||live.pending||live.attendanceStatus!=='ready'||['in','out'].indexOf(kind)<0)return Promise.resolve();
 var mine=live.attendance.filter(function(a){return a.user_id===u.id;}),openRows=mine.filter(isOpen);
 var open=openRows.filter(validAttendanceRecord);
 var todayRecord=mine.some(function(a){return a.attendance_date===manilaDate();});
 var invalidOpen=openRows.length>1||openRows.some(function(a){return !validAttendanceRecord(a);});
 if(invalidOpen||openRows.length>1){
  live.feedback='Error: An incomplete or conflicting open attendance record needs HR review before clocking.';
  if(section==='time'||section==='hours')render();
  return Promise.resolve();
 }
 if((kind==='in'&&(openRows.length||todayRecord))||(kind==='out'&&open.length!==1))return Promise.resolve();
 var reportType=kind==='in'?'SOD':'EOD';
 var reportInput=document.getElementById(kind==='in'?'mtTfSod':'mtTfEod');
 var reportBody=reportInput?String(reportInput.value||'').trim():'';
 if(!reportBody){
  live.feedback='Error: Enter a '+(kind==='in'?'start-of-day':'end-of-day')+' report before '+(kind==='in'?'Time In.':'Time Out.');
  if(section==='time'||section==='hours')render();
  return Promise.resolve();
 }
 var key=identity(u),version=sessionVersion,reportSaved=false;live.pending=true;live.feedback='';render();
 return ensureClockReport(kind,u,reportBody,key,version).then(function(report){
  if(identity(currentUser())!==key||version!==sessionVersion)return null;
  reportSaved=!!report;
  return service().rpc(kind==='in'?'intern_time_in':'intern_time_out');
 }).then(function(result){
  if(identity(currentUser())!==key||version!==sessionVersion)return;
  if(!result||!result.data||result.data.user_id!==u.id||!validAttendanceRecord(result.data)||
     (kind==='in'&&result.data.time_out)||(kind==='out'&&!result.data.time_out)){
   throw new Error('The attendance operation returned no valid record. Refresh to check its status.');
  }
  live.feedback=kind==='in'?'Time In recorded.':'Time Out recorded.';
  if(identity(currentUser())===key&&version===sessionVersion)return refreshLive({attendance:true,ojt:true});
 }).catch(function(error){
  if(identity(currentUser())!==key||version!==sessionVersion)return;
  live.feedback='Error: '+(reportSaved?'The '+reportType+' report was saved, but attendance was not recorded. Retry to reuse the report. ':'')+
   (error.message||'Attendance could not be recorded.');if(section==='time'||section==='hours')render();
 }).then(function(){
  if(identity(currentUser())===key&&version===sessionVersion){live.pending=false;if(section==='time'||section==='hours'||section==='reminders')render();}
 });
}
function badge(v){
 var c='mt-tf-badge';if(/Late|Overdue|Missing|Incomplete|High|Rejected/.test(v))c+=' danger';else if(/Pending|Timed In|Nearing|Submitted|Active|Medium/.test(v))c+=' warn';else if(/Timed Out|Completed|Reviewed|Resolved|Acknowledged|Low|On time/.test(v))c+=' ok';return '<span class="'+c+'">'+esc(v)+'</span>';
}
function render(){
 var host=productionHost||document.getElementById('tab-timetracking-content');if(!host)return;
 var contractor=role()==='independent_contractor';
 var intern=role()==='intern';
 if((contractor&&['time','footprints'].indexOf(section)<0)||(!productionMode&&intern&&['time','reports','footprints'].indexOf(section)<0))section='time';
 var ojtProgressPage=section==='hours'&&(intern||role()==='oic');
 host.innerHTML='<div class="mb-4"><h1 class="text-xl font-extrabold text-slate-900">'+(ojtProgressPage?(intern?'My OJT Progress':'Assigned OJT Progress'):contractor?'Time Tracking':intern?'Time Tracking / Rendered Hours':'Time Tracking & Footprints')+'</h1><p class="text-xs text-slate-500">'+(ojtProgressPage?(intern?'Your own OJT record and persisted rendered hours.':'Rendered hours for OIC-assigned personnel.'):contractor?'Your attendance and rendered hours.':intern?'Your attendance, rendered hours, and daily reports.':'Intern attendance, rendered hours, SOD/EOD reports, activity logs, and reminders.')+'</p></div>'+
 '<div class="mt-tf-card p-3 mb-4"><div class="mt-tf-tabs">'+
 (contractor?
 [['time','My Attendance / Rendered Hours'],['footprints','My Footprints']]:
 (intern?
 [['time','Time Tracking / Rendered Hours'],['reports','SOD / EOD'],['footprints','My Footprints']]:
 (canViewFootprints()?
 [['time','Time Tracking'],['hours','Rendered Hours'],['reports','SOD / EOD'],['footprints','Footprints'],['reminders','Reminders']]:
 (canManage()?
 [['time','Time Tracking'],['hours','Rendered Hours'],['reports','SOD / EOD'],['footprints','My Footprints'],['reminders','Reminders']]:
 (role()==='intern'||role()==='intern_admin'?
 [['time','Time Tracking'],['hours','Rendered Hours'],['reports','SOD / EOD'],['reminders','Reminders']]:
 [['time','Time Tracking'],['hours','Rendered Hours'],['reports','SOD / EOD'],['reminders','Reminders']]))))).map(function(x){return '<button class="mt-tf-tab '+(section===x[0]?'active':'')+'" data-tf-section="'+x[0]+'">'+x[1]+'</button>';}).join('')+'</div></div>'+
 '<div id="mtTfSection" class="mt-tf-card p-4"></div>'+
 '<div id="mtTfModal" class="mt-tf-modal hidden"><div class="mt-tf-dialog"><div class="mt-tf-modal-head"><div><h2 id="mtTfModalTitle" class="font-bold text-sm"></h2><p id="mtTfModalSub" class="text-[10px] text-slate-500"></p></div><button id="mtTfModalClose" class="mt-tf-btn">&times;</button></div><div id="mtTfModalBody" class="mt-tf-modal-body"></div></div></div>';
 document.querySelectorAll('[data-tf-section]').forEach(function(b){b.onclick=function(){section=b.dataset.tfSection;if(productionMode){render();loadProductionSection();}else if(section==='reports')refreshReports();else if(section==='footprints')refreshFootprints();else if(section==='reminders')refreshReminders();else render();};});
 document.getElementById('mtTfModalClose').onclick=closeModal;document.getElementById('mtTfModal').onclick=function(e){if(e.target.id==='mtTfModal')closeModal();};
 renderSection();
}

function modal(title,sub,body){document.getElementById('mtTfModalTitle').textContent=title;document.getElementById('mtTfModalSub').textContent=sub||'';document.getElementById('mtTfModalBody').innerHTML=body;document.getElementById('mtTfModal').classList.remove('hidden');}
function closeModal(){document.getElementById('mtTfModal').classList.add('hidden');}
function table(headers,rows){return rows.length?' <div class="overflow-x-auto"><table class="mt-tf-table"><thead><tr>'+headers.map(function(h){return '<th>'+esc(h)+'</th>';}).join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':'<div class="mt-tf-empty">No records match the current filters.</div>'; }
function renderSection(){
 var h=document.getElementById('mtTfSection');if(!h)return;
 if(productionMode&&!authReady){h.innerHTML='<div class="mt-tf-empty" role="status">Checking authentication…</div>';return;}
 if(productionMode&&!productionAuthAllowsRequests()){h.innerHTML='<div class="mt-tf-empty" role="alert">An active authenticated account is required.</div>';return;}
 if(section==='time')renderLiveTime(h);else if(section==='hours')renderLiveHours(h);else if(section==='reports')renderReports(h);else if(section==='footprints')renderFootprints(h);else renderReminders(h);
}

function liveName(id){
 return live.profileNames[id]||id;
}
function liveOjtName(record){return record.profile_id?live.profileNames[record.profile_id]||'Profile unavailable':record.name||'—';}
function profileNameNotice(){return live.profileNamesError?'<p role="status" class="text-xs mb-3">Linked profile names could not be refreshed; profile IDs remain visible.</p>':'';}
function renderLiveTime(h){
 if(live.attendanceStatus==='idle'||live.attendanceStatus==='loading'){
  h.innerHTML='<div class="mt-tf-empty" role="status">Loading attendance…</div>';return;
 }
 if(live.attendanceStatus==='error'){
  h.innerHTML=(live.feedback?'<p role="status" class="text-xs mb-3">'+esc(live.feedback)+'</p>':'')+'<div class="mt-tf-empty" role="alert">Attendance could not be loaded: '+esc(live.attendanceError)+'</div><button id="mtTfRefresh" class="mt-tf-btn mt-3">Retry</button>';
  document.getElementById('mtTfRefresh').onclick=refreshLive;return;
 }
 var u=currentUser(),mine=u?live.attendance.filter(function(a){return a.user_id===u.id;}):[];
 var openRows=mine.filter(isOpen),validOpen=openRows.filter(validAttendanceRecord);
 var open=validOpen.length===1&&openRows.length===1?validOpen[0]:null;
 var invalidOpen=openRows.some(function(a){return !validAttendanceRecord(a);});
 var todayRecord=mine.some(function(a){return a.attendance_date===manilaDate();});
 var disabledIn=live.pending||!!openRows.length||!!todayRecord,disabledOut=live.pending||!open||invalidOpen;
 var todayRows=live.attendance.filter(function(a){return a.attendance_date===manilaDate();});
 var reportType=openRows.length?'EOD':'SOD',reportId=reportType==='EOD'?'mtTfEod':'mtTfSod';
 var buttonStyle='display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--line,#e2e8f0);background:var(--card,#fff);color:var(--ink,#0f172a);border-radius:.55rem;padding:.48rem .75rem;font-size:.72rem;font-weight:800;';
 var clockControls=canClock(u)?'<div class="mt-tf-card p-4 mb-4"><p class="text-xs mb-3">'+(invalidOpen?'An incomplete attendance record needs HR review. Clock actions are disabled.':open?'Open session: '+esc(timestamp(open.time_in)):todayRecord?'Today’s session is complete. Time In and Time Out are disabled for today.':'No open session.')+'</p>'+
  (invalidOpen?'<p class="text-xs text-rose-700" role="alert">Refresh attendance or contact HR before clocking again.</p>':'')+
  '<label class="mt-tf-field mb-3">'+(reportType==='SOD'?'SOD report':'EOD report')+'<textarea id="'+reportId+'" required '+((reportType==='SOD'?disabledIn:disabledOut)?'disabled':'')+' placeholder="'+(reportType==='SOD'?'Describe your start-of-day plan':'Summarize completed work')+'"></textarea></label>'+
  '<div class="flex gap-2" style="display:flex;gap:.5rem"><button type="button" id="mtTfTimeIn" class="mt-tf-btn primary" style="'+buttonStyle+'background:var(--acc,#10b981);color:var(--onacc,#fff);border-color:var(--acc,#10b981);'+(disabledIn?'opacity:.55;cursor:not-allowed;':'cursor:pointer;')+'" '+(disabledIn?'disabled':'')+'>Time In</button><button type="button" id="mtTfTimeOut" class="mt-tf-btn" style="'+buttonStyle+(disabledOut?'opacity:.55;cursor:not-allowed;':'cursor:pointer;')+'" '+(disabledOut?'disabled':'')+'>Time Out</button></div></div>':'';
 h.innerHTML=profileNameNotice()+'<div class="mt-tf-grid mb-4"><div class="mt-tf-stat"><strong>'+live.attendance.filter(function(a){return !a.time_out;}).length+'</strong><span>Open sessions</span></div><div class="mt-tf-stat"><strong>'+todayRows.length+'</strong><span>Today&apos;s attendance</span></div><div class="mt-tf-stat"><strong>'+todayRows.filter(function(a){return !!a.time_out;}).length+'</strong><span>Completed today</span></div><div class="mt-tf-stat"><strong>'+live.attendance.length+'</strong><span>Attendance records</span></div></div>'+
 '<div class="mt-tf-toolbar mb-4"><div><h2 class="font-bold text-sm">Attendance history</h2><p class="text-xs text-slate-500">Timestamps shown in Philippine time. Records are provided by Supabase.</p></div><button id="mtTfRefresh" class="mt-tf-btn" '+(live.pending?'disabled':'')+'>Refresh</button></div>'+
 (live.feedback?'<p role="'+(live.feedback.indexOf('Error:')===0?'alert':'status')+'" class="text-xs mb-3">'+esc(live.feedback)+'</p>':'')+
 clockControls+
 (u&&u.role==='independent_contractor'?'<p class="text-xs mb-3" role="status">Attendance is read-only for this role because no contractor clock operation is available in the supported service.</p>':'')+
 '<div class="mt-tf-controls mb-3"><input id="mtAttSearch" class="mt-tf-input" placeholder="'+(u&&u.role==='independent_contractor'?'Search attendance':'Search intern name or profile ID')+'"><select id="mtAttStatus" class="mt-tf-select"><option value="">All statuses</option><option value="open">Timed In</option><option value="closed">Timed Out</option></select><input id="mtAttFrom" type="date" class="mt-tf-input"><input id="mtAttTo" type="date" class="mt-tf-input"></div><div id="mtAttRows"></div>';
 document.getElementById('mtTfRefresh').onclick=refreshLive;
 var inButton=document.getElementById('mtTfTimeIn'),outButton=document.getElementById('mtTfTimeOut');
 if(inButton)inButton.onclick=function(){return clockAction('in');};
 if(outButton)outButton.onclick=function(){return clockAction('out');};
 function draw(){
  var q=document.getElementById('mtAttSearch').value.toLowerCase(),status=document.getElementById('mtAttStatus').value,from=document.getElementById('mtAttFrom').value,to=document.getElementById('mtAttTo').value;
  var rows=live.attendance.filter(function(a){return (!q||String(liveName(a.user_id)).toLowerCase().indexOf(q)>=0||String(a.user_id).toLowerCase().indexOf(q)>=0)&&(!status||(status==='open'?isOpen(a):!isOpen(a)))&&(!from||a.attendance_date>=from)&&(!to||a.attendance_date<=to);});
  document.getElementById('mtAttRows').innerHTML=table([u&&u.role==='independent_contractor'?'Profile ID':'Intern / Profile ID','Attendance date','Time In','Time Out','Rendered hours','Status'],rows.map(function(a){
   var statusLabel=validAttendanceRecord(a)?(isOpen(a)?'Timed In':'Timed Out'):'Invalid record';
   return '<tr><td>'+esc(liveName(a.user_id))+'</td><td>'+esc(a.attendance_date||'—')+'</td><td>'+esc(timestamp(a.time_in))+'</td><td>'+esc(timestamp(a.time_out))+'</td><td>'+esc(a.rendered_hours==null?'—':a.rendered_hours)+'</td><td>'+badge(statusLabel)+'</td></tr>';
  }));
 }
 ['mtAttSearch','mtAttStatus','mtAttFrom','mtAttTo'].forEach(function(id){var el=document.getElementById(id);el.oninput=draw;el.onchange=draw;});draw();
}
function renderLiveHours(h){
 if(live.ojtStatus==='idle'||live.ojtStatus==='loading'){h.innerHTML='<div class="mt-tf-empty" role="status">Loading OJT progress…</div>';return;}
 if(live.ojtStatus==='unavailable'){h.innerHTML='<div class="mt-tf-empty">OJT progress is unavailable for your role.</div>';return;}
 if(live.ojtStatus==='error'){
  h.innerHTML='<div class="mt-tf-empty" role="alert">OJT progress could not be loaded: '+esc(live.ojtError)+'</div><button id="mtHoursRefresh" class="mt-tf-btn mt-3">Retry</button>';
  document.getElementById('mtHoursRefresh').onclick=refreshLive;return;
 }
 var statuses=Array.from(new Set(live.ojt.map(function(record){return String(record.status||'').trim();}).filter(Boolean))).sort();
 var statusOptions='<option value="">All statuses</option>'+statuses.map(function(status){return '<option value="'+esc(status)+'">'+esc(status)+'</option>';}).join('');
 h.innerHTML='<div class="mt-tf-toolbar mb-3"><div><h2 class="font-bold text-sm">OJT progress</h2><p class="text-xs text-slate-500">Hours are read from linked OJT masterlist records. Assigned personnel without a linked record are listed separately.</p></div><button id="mtHoursRefresh" class="mt-tf-btn" '+(live.pending?'disabled':'')+'>Refresh</button></div>'+
 (role()==='oic'?'<h3 class="font-bold text-xs mb-2">Assigned Personnel</h3>'+table(['Personnel','Role','Position','OJT association'],live.assignedProfiles.map(function(profile){
  var linked=live.ojt.some(function(record){return record.profile_id===profile.id;});
  return '<tr><td>'+esc(profile.full_name||'Name unavailable')+'</td><td>'+esc(profile.role==='intern'?'Intern':'Independent Contractor')+'</td><td>'+esc(profile.position||'Position unavailable')+'</td><td>'+ (linked?'Linked OJT record available':'No linked OJT record')+'</td></tr>';
 })):'')+
 '<div class="mt-tf-controls mb-3"><input id="mtHoursSearch" class="mt-tf-input" placeholder="Search intern name" aria-label="Search intern name"><select id="mtHoursStatus" class="mt-tf-select" aria-label="Filter by status">'+statusOptions+'</select></div><div id="mtHoursRows"></div>';
 document.getElementById('mtHoursRefresh').onclick=refreshLive;
 function draw(){
  var query=document.getElementById('mtHoursSearch').value.trim().toLowerCase(),status=document.getElementById('mtHoursStatus').value;
  var rows=live.ojt.filter(function(r){return (!status||r.status===status)&&(!query||String(liveOjtName(r)).toLowerCase().indexOf(query)>=0);}).map(function(r){
   var rendered=Number(r.rendering_hours),required=r.required_hours==null?null:Number(r.required_hours);
   if(r.rendering_hours==null||r.rendering_hours===''||!Number.isFinite(rendered)||rendered<0||(required!==null&&(r.required_hours===''||!Number.isFinite(required)||required<0)))return '<tr><td>'+esc(liveOjtName(r))+'</td><td colspan="5">Invalid hours data</td></tr>';
   var progress=required>0?Math.min(rendered/required*100,100):null;
   return '<tr><td>'+esc(liveOjtName(r))+'</td><td>'+esc(r.status||'Status unavailable')+'</td><td>'+rendered.toFixed(2)+'</td><td>'+(required===null?'Unavailable':required.toFixed(2))+'</td><td>'+(required===null?'Unavailable':Math.max(required-rendered,0).toFixed(2))+'</td><td>'+(progress===null?'Unavailable':'<div class="mt-tf-progress"><div style="width:'+progress+'%"></div></div>'+progress.toFixed(1)+'%')+'</td></tr>';
  });
  var empty=live.ojt.length?'No records match the current filters.':'No linked OJT masterlist records are available.';
  document.getElementById('mtHoursRows').innerHTML=profileNameNotice()+
   (rows.length?table(['Intern','Status','Rendered','Required','Remaining','Progress'],rows):'<div class="mt-tf-empty" role="status">'+empty+'</div>');
 }
 ['mtHoursSearch','mtHoursStatus'].forEach(function(id){var el=document.getElementById(id);el.oninput=draw;el.onchange=draw;});draw();
}

function canReviewReports(u){return !!(u&&u.id&&u.status==='active'&&['management','hr_admin','hr_intern'].indexOf(u.role)>=0&&productionAuthAllowsRequests());}
function reportRender(){if(section==='reports'||section==='reminders')render();}
function refreshReports(){
 if(!productionAuthAllowsRequests()){if(productionHost)render();return Promise.resolve();}
 if(reports.pending){reportRender();return Promise.resolve();}
 var u=currentUser(),key=identity(u),sequence=++reportLoadSequence;
 reports.rows=[];reports.error='';
 if(!u||!u.id||u.status!=='active'){
  reports.status='error';reports.error='An active authenticated account is required.';reportRender();return Promise.resolve();
 }
 reports.status='loading';reportRender();
 var options={columns:'id,user_id,report_date,report_type,body,status,reviewed_by,reviewed_at,review_notes,created_at,updated_at',order:[{column:'report_date',ascending:false},{column:'id',ascending:true}]};
 if(!canReviewReports(u))options.filters=[{column:'user_id',value:u.id}];
 return readPages('daily_reports',options).then(function(rows){
  if(sequence!==reportLoadSequence||identity(currentUser())!==key)return;
  reports.rows=rows;
  return refreshProfileNames(rows.map(function(row){return row.user_id;}),function(){
   return sequence===reportLoadSequence&&identity(currentUser())===key;
  }).then(function(){
   if(sequence!==reportLoadSequence||identity(currentUser())!==key)return;
   reports.status='ready';reportRender();
  });
 },function(error){
  if(sequence!==reportLoadSequence||identity(currentUser())!==key)return;
  reports.status='error';reports.error=error.message||'Reports could not be loaded.';reportRender();
 });
}
function reportStatus(status){
 return status==='submitted'?'Submitted':status==='reviewed'?'Reviewed':status==='needs_revision'?'Needs Revision':String(status||'Unknown');
}
function renderReports(h){
 if(reports.status==='idle'||reports.status==='loading'){h.innerHTML='<div class="mt-tf-empty" role="status">Loading SOD/EOD reports…</div>';return;}
 if(reports.status==='error'){
  h.innerHTML=(reports.feedback?'<p role="status" class="text-xs mb-3">'+esc(reports.feedback)+'</p>':'')+'<div class="mt-tf-empty" role="alert">Reports could not be loaded: '+esc(reports.error)+'</div><button id="mtReportsRefresh" class="mt-tf-btn mt-3">Retry</button>';
  document.getElementById('mtReportsRefresh').onclick=refreshReports;return;
 }
 var u=currentUser(),canSubmit=canClock(u),canReview=canReviewReports(u);
 var sod=reports.rows.filter(function(r){return r.report_type==='SOD'&&r.report_date===manilaDate();}).length;
 var eod=reports.rows.filter(function(r){return r.report_type==='EOD'&&r.report_date===manilaDate();}).length;
 var pending=reports.rows.filter(function(r){return r.status==='submitted';}).length;
 var revisions=reports.rows.filter(function(r){return r.status==='needs_revision';}).length;
 h.innerHTML=profileNameNotice()+'<div class="mt-tf-grid mb-4"><div class="mt-tf-stat"><strong>'+sod+'</strong><span>SOD today</span></div><div class="mt-tf-stat"><strong>'+eod+'</strong><span>EOD today</span></div><div class="mt-tf-stat"><strong>'+pending+'</strong><span>Submitted</span></div><div class="mt-tf-stat"><strong>'+revisions+'</strong><span>Needs revision</span></div></div>'+
 '<div class="mt-tf-toolbar mb-4"><div><h2 class="font-bold text-sm">SOD / EOD Reports</h2><p class="text-xs text-slate-500">Timestamps shown in Philippine time.</p></div><button id="mtReportsRefresh" class="mt-tf-btn" '+(reports.pending?'disabled':'')+'>Refresh</button></div>'+
 (reports.feedback?'<p role="'+(reports.feedback.indexOf('Error:')===0?'alert':'status')+'" class="text-xs mb-3">'+esc(reports.feedback)+'</p>':'')+
 (canSubmit?'<div class="mt-tf-card p-4 mb-4"><h2 class="font-bold text-sm mb-3">Submit daily report</h2><div class="flex gap-2"><button id="mtNewSod" class="mt-tf-btn primary" '+(reports.pending?'disabled':'')+'>New SOD</button><button id="mtNewEod" class="mt-tf-btn primary" '+(reports.pending?'disabled':'')+'>New EOD</button></div></div>':'')+
 '<div class="mt-tf-controls mb-3"><input id="mtReportSearch" class="mt-tf-input" placeholder="Search name or profile ID"><select id="mtReportTypeFilter" class="mt-tf-select"><option value="">All report types</option><option value="SOD">SOD</option><option value="EOD">EOD</option></select><select id="mtReportStatusFilter" class="mt-tf-select"><option value="">All statuses</option><option value="submitted">Submitted</option><option value="reviewed">Reviewed</option><option value="needs_revision">Needs Revision</option></select><input id="mtReportDateFilter" type="date" class="mt-tf-input"></div><div id="mtReportRows"></div>';
 document.getElementById('mtReportsRefresh').onclick=refreshReports;
 if(canSubmit){
  document.getElementById('mtNewSod').onclick=function(){openReportForm('SOD');};
  document.getElementById('mtNewEod').onclick=function(){openReportForm('EOD');};
 }
 function draw(){
  var q=document.getElementById('mtReportSearch').value.toLowerCase(),type=document.getElementById('mtReportTypeFilter').value,status=document.getElementById('mtReportStatusFilter').value,date=document.getElementById('mtReportDateFilter').value;
  var rows=reports.rows.filter(function(r){return (!q||String(liveName(r.user_id)).toLowerCase().indexOf(q)>=0||String(r.user_id).toLowerCase().indexOf(q)>=0)&&(!type||r.report_type===type)&&(!status||r.status===status)&&(!date||r.report_date===date);});
  document.getElementById('mtReportRows').innerHTML=table(['Intern / Profile ID','Report date','Type','Status','Submitted','Actions'],rows.map(function(r){
   return '<tr><td>'+esc(liveName(r.user_id))+'</td><td>'+esc(r.report_date)+'</td><td>'+esc(r.report_type)+'</td><td>'+badge(reportStatus(r.status))+'</td><td>'+esc(timestamp(r.created_at))+'</td><td><button class="mt-tf-btn" data-report-view="'+esc(r.id)+'">'+(canReview?'View / Review':'View')+'</button></td></tr>';
  }));
  document.querySelectorAll('[data-report-view]').forEach(function(b){b.onclick=function(){var r=reports.rows.find(function(item){return item.id===b.dataset.reportView;});if(r)openReportDetail(r);};});
 }
 ['mtReportSearch','mtReportTypeFilter','mtReportStatusFilter','mtReportDateFilter'].forEach(function(id){var el=document.getElementById(id);el.oninput=draw;el.onchange=draw;});draw();
}
function openReportForm(type){
 if(!canClock(currentUser())||reports.status!=='ready'||reports.pending||['SOD','EOD'].indexOf(type)<0)return;
 modal('Submit '+type+' Report','One report per type and date','<div class="grid md:grid-cols-2 gap-3"><label class="mt-tf-field">Report date<input id="mtReportDateInput" type="date" value="'+manilaDate()+'" required></label><label class="mt-tf-field full">Report body<textarea id="mtReportText" required></textarea></label></div><p id="mtReportFormError" class="text-xs text-rose-700 mt-2" role="alert"></p><div class="flex justify-end mt-4"><button id="mtSaveReport" class="mt-tf-btn primary">Submit '+type+'</button></div>');
 var dateInput=document.getElementById('mtReportDateInput'),errorEl=document.getElementById('mtReportFormError'),saveButton=document.getElementById('mtSaveReport');
 function duplicate(){var u=currentUser();return !!u&&reports.rows.some(function(r){return r.user_id===u.id&&r.report_date===dateInput.value&&r.report_type===type;});}
 function updateDuplicate(){var exists=duplicate();saveButton.disabled=reports.pending||exists;errorEl.textContent=exists?type+' has already been submitted for this date.':'';}
 dateInput.onchange=updateDuplicate;updateDuplicate();
 saveButton.onclick=function(){
  var u=currentUser(),body=document.getElementById('mtReportText').value.trim(),date=dateInput.value;
  if(!canClock(u)||reports.pending||reports.status!=='ready')return;
  if(!date||!body){errorEl.textContent='Enter a report date and report body.';return;}
  if(duplicate()){updateDuplicate();return;}
  var key=identity(u),version=sessionVersion;reports.pending=true;saveButton.disabled=true;errorEl.textContent='';
  return Promise.resolve().then(function(){
   if(identity(currentUser())!==key||version!==sessionVersion)return null;
   return service().select('daily_reports',{columns:'id',filters:[{column:'user_id',value:u.id},{column:'report_date',value:date},{column:'report_type',value:type}]});
  }).then(function(result){
   if(identity(currentUser())!==key||version!==sessionVersion)return null;
   if(!result||!Array.isArray(result.data))throw new Error('The duplicate check returned an invalid response.');
   if(result.data.length)throw new Error(type+' has already been submitted for this date. Refresh reports to see it.');
   return service().insert('daily_reports',{user_id:u.id,report_date:date,report_type:type,body:body,status:'submitted'},{returning:'id',single:true});
  }).then(function(result){
   if(identity(currentUser())!==key||version!==sessionVersion)return;
   if(!result||result.error||!result.data||!result.data.id)throw new Error('The report submission could not be confirmed. Refresh reports before retrying.');
   reports.feedback=type+' report submitted.';
   if(identity(currentUser())===key&&version===sessionVersion){reports.pending=false;return refreshReports();}
  }).catch(function(error){
   if(identity(currentUser())!==key||version!==sessionVersion)return;
   reports.pending=false;
   if(document.getElementById('mtReportFormError')===errorEl){errorEl.textContent=error.message||'Report submission failed.';saveButton.disabled=false;}
   else{reports.feedback='Error: '+(error.message||'Report submission failed.');reportRender();}
  });
 };
}
function openReportDetail(r){
 var u=currentUser();if(!u||reports.status!=='ready'||reports.pending)return;
 var review=canReviewReports(u);
 var body='<dl class="text-xs grid grid-cols-[8rem_1fr] gap-2"><dt>Profile ID</dt><dd>'+esc(r.user_id)+'</dd><dt>Report date</dt><dd>'+esc(r.report_date)+'</dd><dt>Status</dt><dd>'+badge(reportStatus(r.status))+'</dd><dt>Submitted</dt><dd>'+esc(timestamp(r.created_at))+'</dd><dt>Updated</dt><dd>'+esc(timestamp(r.updated_at))+'</dd><dt>Reviewed by</dt><dd>'+esc(r.reviewed_by||'—')+'</dd><dt>Reviewed at</dt><dd>'+esc(timestamp(r.reviewed_at))+'</dd><dt>Review notes</dt><dd class="whitespace-pre-wrap">'+esc(r.review_notes||'No review notes')+'</dd><dt>Report body</dt><dd class="whitespace-pre-wrap">'+esc(r.body)+'</dd></dl>';
 if(review)body+='<div class="mt-3"><label class="mt-tf-field">Review notes<textarea id="mtReportReviewNotes">'+esc(r.review_notes||'')+'</textarea></label><p id="mtReportReviewError" class="text-xs text-rose-700 mt-2" role="alert"></p><div class="flex justify-end gap-2 mt-3"><button id="mtReportReviewed" class="mt-tf-btn primary">Mark Reviewed</button><button id="mtReportRevision" class="mt-tf-btn">Needs Revision</button></div></div>';
 modal(r.report_type+' Report · '+r.report_date,'SOD / EOD report details',body);
 if(!review)return;
 function submitReview(status){
  var reviewer=currentUser(),errorEl=document.getElementById('mtReportReviewError'),notes=document.getElementById('mtReportReviewNotes').value.trim();
  if(!canReviewReports(reviewer)||reports.pending||reports.status!=='ready')return;
  var key=identity(reviewer),version=sessionVersion;
  reports.pending=true;document.getElementById('mtReportReviewed').disabled=true;document.getElementById('mtReportRevision').disabled=true;errorEl.textContent='';
  return Promise.resolve().then(function(){
   if(identity(currentUser())!==key||version!==sessionVersion)return null;
   return service().rpc('review_daily_report',{p_report_id:r.id,p_status:status,p_review_notes:notes||null});
  }).then(function(result){
   if(identity(currentUser())!==key||version!==sessionVersion)return;
   if(!result||result.error)throw new Error('The report review could not be confirmed.');
   reports.feedback='Report marked '+reportStatus(status)+'.';
   if(identity(currentUser())===key&&version===sessionVersion){reports.pending=false;return refreshReports();}
  }).catch(function(error){
   if(identity(currentUser())!==key||version!==sessionVersion)return;
   reports.pending=false;
   if(document.getElementById('mtReportReviewError')===errorEl){errorEl.textContent=error.message||'Report review failed.';document.getElementById('mtReportReviewed').disabled=false;document.getElementById('mtReportRevision').disabled=false;}
   else{reports.feedback='Error: '+(error.message||'Report review failed.');reportRender();}
  });
 }
 document.getElementById('mtReportReviewed').onclick=function(){return submitReview('reviewed');};
 document.getElementById('mtReportRevision').onclick=function(){return submitReview('needs_revision');};
}

function refreshFootprints(){
 if(!productionAuthAllowsRequests()){if(productionHost)render();return Promise.resolve();}
 var u=currentUser(),key=identity(u),sequence=++footprintLoadSequence;
 footprints.rows=[];footprints.names={};footprints.error='';
 if(!u||!u.id||u.status!=='active'||(!canViewFootprints()&&!canViewOwnFootprints())){
  footprints.status='error';footprints.error='Footprints are unavailable for this account.';if(section==='footprints')render();return Promise.resolve();
 }
 footprints.status='loading';if(section==='footprints')render();
 var from=footprints.page*footprints.pageSize,to=from+footprints.pageSize-1;
 var options={columns:'id,actor_id,action,entity_type,entity_id,metadata,created_at',count:'exact',order:[{column:'created_at',ascending:false},{column:'id',ascending:true}],range:{from:from,to:to}};
 if(!canViewFootprints())options.filters=[{column:'actor_id',value:u.id}];
 return service().select('footprints',options).then(function(result){
  if(sequence!==footprintLoadSequence||identity(currentUser())!==key)return;
  if(!result||!Array.isArray(result.data))throw new Error('Invalid footprints response.');
  if(!canViewFootprints()&&result.data.some(function(row){return row.actor_id!==u.id;}))throw new Error('The activity query returned records outside your account.');
  footprints.rows=result.data;footprints.total=typeof result.count==='number'?result.count:footprints.rows.length;
  var ids=Array.from(new Set(result.data.map(function(row){return row.actor_id;}).filter(Boolean)));
  if(!canViewFootprints()){
   if(u.fullName&&u.fullName!==u.email)footprints.names[u.id]=u.fullName;
   return [];
  }
  return ids.length?readPages('profiles',{columns:'id,full_name',filters:[{column:'id',operator:'in',value:ids}],order:{column:'id',ascending:true}}):[];
 }).then(function(profiles){
  if(sequence!==footprintLoadSequence||identity(currentUser())!==key)return;
  (profiles||[]).forEach(function(profile){if(profile.full_name)footprints.names[profile.id]=profile.full_name;});
  footprints.status='ready';
  if(window.MTDataService&&typeof window.MTDataService.getActivityDiagnostics==='function')footprints.diagnostics=window.MTDataService.getActivityDiagnostics();
  if(section==='footprints')render();
 }).catch(function(error){
  if(sequence!==footprintLoadSequence||identity(currentUser())!==key)return;
  footprints.status='error';footprints.error=error.message||'Footprints could not be loaded.';if(section==='footprints')render();
 });
}
function renderFootprints(h){
 if(footprints.status==='idle'||footprints.status==='loading'){h.innerHTML='<div class="mt-tf-empty" role="status">Loading footprints…</div>';return;}
 if(footprints.status==='error'){
  h.innerHTML='<div class="mt-tf-empty" role="alert">Footprints could not be loaded: '+esc(footprints.error)+'</div><button id="mtFootRefresh" class="mt-tf-btn mt-3">Retry</button>';
  document.getElementById('mtFootRefresh').onclick=refreshFootprints;return;
 }
 var todayCount=footprints.rows.filter(function(r){return manilaDate(r.created_at)===manilaDate();}).length;
 var deniedCount=footprints.rows.filter(function(r){var m=r.metadata&&typeof r.metadata==='object'?r.metadata:{};return m.result==='denied'||m.result==='failed'||/^access\.denied|^permission\.denied|^security\./.test(r.action||'');}).length;
 var users={};footprints.rows.forEach(function(r){if(r.actor_id)users[r.actor_id]=true;});
 h.innerHTML= '<div class="mt-tf-toolbar mb-3"><div><h2 class="font-extrabold text-sm">'+(canViewFootprints()?'System Footprints':'My Footprints')+'</h2><p class="text-xs text-slate-500">Persistent application activity history. Sensitive form values are excluded. Activity entries are not a complete or tamper-proof audit trail where database triggers or RLS are not configured.</p></div><button id="mtFootRefresh" class="mt-tf-btn">Refresh</button></div>'+
 '<div class="mt-tf-grid mb-4"><div class="mt-tf-stat"><strong>'+footprints.total+'</strong><span>Total activities</span></div><div class="mt-tf-stat"><strong>'+todayCount+'</strong><span>Loaded today</span></div><div class="mt-tf-stat"><strong>'+Object.keys(users).length+'</strong><span>Distinct users loaded</span></div><div class="mt-tf-stat"><strong>'+deniedCount+'</strong><span>Failed or denied</span></div></div>'+
 '<div class="mt-tf-controls mb-3"><input id="mtFootSearch" class="mt-tf-input" placeholder="Search user, action, description, or record"><input id="mtFootUser" class="mt-tf-input" placeholder="User name"><input id="mtFootRole" class="mt-tf-input" placeholder="Role"><input id="mtFootModule" class="mt-tf-input" placeholder="Module"><select id="mtFootResult" class="mt-tf-select"><option value="">All results</option><option value="success">Success</option><option value="failed">Failed</option><option value="denied">Denied</option></select><input id="mtFootFrom" type="date" class="mt-tf-input"><input id="mtFootTo" type="date" class="mt-tf-input"></div><div id="mtFootRows"></div>'+
 '<div class="mt-tf-toolbar mt-3"><button id="mtFootPrev" class="mt-tf-btn">Previous</button><span class="text-xs text-slate-500">Page '+(footprints.page+1)+'</span><button id="mtFootNext" class="mt-tf-btn">Next</button></div>'+
 (footprints.diagnostics.length?'<p role="alert" class="text-xs mt-3">Recent internal footprint write failures: '+esc(footprints.diagnostics.length)+'</p>':'');
 document.getElementById('mtFootRefresh').onclick=refreshFootprints;
 document.getElementById('mtFootPrev').disabled=footprints.page===0;
 document.getElementById('mtFootPrev').onclick=function(){if(footprints.page>0){footprints.page--;refreshFootprints();}};
 document.getElementById('mtFootNext').disabled=(footprints.page+1)*footprints.pageSize>=footprints.total;
 document.getElementById('mtFootNext').onclick=function(){if((footprints.page+1)*footprints.pageSize<footprints.total){footprints.page++;refreshFootprints();}};
 function draw(){
  var q=document.getElementById('mtFootSearch').value.toLowerCase(),user=document.getElementById('mtFootUser').value.toLowerCase(),roleFilter=document.getElementById('mtFootRole').value.toLowerCase(),module=document.getElementById('mtFootModule').value.toLowerCase(),result=document.getElementById('mtFootResult').value,from=document.getElementById('mtFootFrom').value,to=document.getElementById('mtFootTo').value;
  var rows=footprints.rows.filter(function(r){
   var date=r.created_at?manilaDate(r.created_at):'';
   var m=r.metadata&&typeof r.metadata==='object'?r.metadata:{};
   var name=footprints.names[r.actor_id]||'Profile unavailable';
   var text=[name,r.action,r.entity_type,r.entity_id,m.description,m.actor_role,m.module].join(' ').toLowerCase();
   return (!q||text.indexOf(q)>=0)&&(!user||name.toLowerCase().indexOf(user)>=0)&&(!roleFilter||String(m.actor_role||'').toLowerCase().indexOf(roleFilter)>=0)&&(!module||String(m.module||r.entity_type||'').toLowerCase().indexOf(module)>=0)&&(!result||String(m.result||'success')===result)&&(!from||date>=from)&&(!to||date<=to);
  });
  document.getElementById('mtFootRows').innerHTML=table(['Timestamp','User','Role','Module','Activity','Affected record','Result','Details'],rows.map(function(r){
   var m=r.metadata&&typeof r.metadata==='object'?r.metadata:{};
   return '<tr><td>'+esc(timestamp(r.created_at))+'</td><td>'+esc(footprints.names[r.actor_id]||'Profile unavailable')+'</td><td>'+esc(m.actor_role||'—')+'</td><td>'+esc(m.module||r.entity_type||'—')+'</td><td>'+esc(r.action||'—')+'</td><td>'+esc(r.entity_type&&r.entity_id?r.entity_type+' · '+r.entity_id:r.entity_id||'—')+'</td><td>'+esc(m.result||'success')+'</td><td class="break-words">'+esc(m.description||'—')+'</td></tr>';
  }));
 }
 ['mtFootSearch','mtFootUser','mtFootRole','mtFootModule','mtFootResult','mtFootFrom','mtFootTo'].forEach(function(id){var el=document.getElementById(id);el.oninput=draw;el.onchange=draw;});draw();
}
function refreshReminders(){
 if(!productionAuthAllowsRequests()){if(productionHost)render();return Promise.resolve();}
 var a=refreshLive({attendance:true,ojt:true}),b=refreshReports();
 return Promise.all([a,b]);
}
function renderReminders(h){
 if(live.attendanceStatus==='idle'||live.attendanceStatus==='loading'||live.ojtStatus==='idle'||live.ojtStatus==='loading'||reports.status==='idle'||reports.status==='loading'||reports.pending||live.pending){
  h.innerHTML='<div class="mt-tf-empty" role="status">Loading reminder sources…</div>';return;
 }
 var errors=[];
 if(live.attendanceStatus==='error')errors.push('Attendance: '+live.attendanceError);
 if(live.ojtStatus==='error')errors.push('OJT progress: '+live.ojtError);
 if(reports.status==='error')errors.push('Reports: '+reports.error);
 if(errors.length){
  h.innerHTML='<div class="mt-tf-empty" role="alert">Reminders could not be derived: '+esc(errors.join(' · '))+'</div><button id="mtReminderRefresh" class="mt-tf-btn mt-3">Retry</button>';
  document.getElementById('mtReminderRefresh').onclick=refreshReminders;return;
 }
 var rows=[];
 live.attendance.filter(function(a){return !a.time_out;}).forEach(function(a){
  rows.push({person:liveName(a.user_id),type:'Open Time In',description:'Attendance session remains open since '+timestamp(a.time_in)+'.',date:a.attendance_date});
 });
 reports.rows.filter(function(r){return r.status==='needs_revision';}).forEach(function(r){
  rows.push({person:liveName(r.user_id),type:'Report needs revision',description:r.report_type+' report for '+r.report_date+' needs revision.',date:r.report_date});
 });
 var invalidHours=false;
 live.ojt.forEach(function(r){
  if(!r.profile_id||r.required_hours==null)return;
  var required=Number(r.required_hours),rendered=Number(r.rendering_hours);
  if(r.required_hours===''||r.rendering_hours==null||r.rendering_hours===''||!Number.isFinite(required)||!Number.isFinite(rendered)||required<0||rendered<0){invalidHours=true;return;}
  if(required>0&&rendered<required)rows.push({person:liveOjtName(r),type:'OJT hours remaining',description:(required-rendered).toFixed(2)+' hours remaining toward '+required.toFixed(2)+' required hours.',date:'—'});
 });
 h.innerHTML='<div class="mt-tf-toolbar mb-3"><div><h2 class="font-bold text-sm">Derived Reminders</h2><p class="text-xs text-slate-500">Calculated from currently visible records; not saved reminders or scheduled notifications.</p>'+
 (live.ojtStatus==='unavailable'?'<p class="text-xs text-slate-500">OJT progress is unavailable for your role.</p>':'')+
 (invalidHours?'<p role="alert" class="text-xs text-rose-700">Some OJT progress records contain invalid hours and were excluded.</p>':'')+
 '</div><button id="mtReminderRefresh" class="mt-tf-btn">Refresh</button></div>'+
 table(['Person / Profile ID','Type','Details','Record date'],rows.map(function(r){return '<tr><td>'+esc(r.person)+'</td><td>'+esc(r.type)+'</td><td>'+esc(r.description)+'</td><td>'+esc(r.date)+'</td></tr>';}));
 document.getElementById('mtReminderRefresh').onclick=refreshReminders;
}

function loadStyles(){
 if(stylesLoaded)return;
 stylesLoaded=true;
 var css=document.createElement('link');css.rel='stylesheet';
 css.href=(productionMode?'../':'')+'mt-time-footprints.css?v=6';
 document.head.appendChild(css);
}
function loadProductionSection(){
 if(!productionHost)return Promise.resolve();
 if(!authReady||!productionAuthAllowsRequests()){render();return Promise.resolve();}
 if(section==='time')return refreshLive({attendance:true,ojt:false});
 if(section==='hours')return refreshLive({attendance:false,ojt:true});
 if(section==='reports')return refreshReports();
 if(section==='footprints')return refreshFootprints();
 if(section==='reminders')return refreshReminders();
 return Promise.resolve();
}
function mountProduction(target,initialSection){
 if(!productionMode||!target)return false;
 productionHost=target;
 if(['time','hours','reports','footprints','reminders'].indexOf(initialSection)>=0)section=initialSection;
 loadStyles();
 render();
 loadProductionSection();
 return true;
}
function unmountProduction(target){
 if(!target||productionHost===target)productionHost=null;
}
window.MTTimeFootprints=Object.freeze({
 mount:mountProduction,
 unmount:unmountProduction,
 refresh:function(){return productionMode?loadProductionSection():refreshLive();}
});

var booted=false,activeKey='',authReady=false;
function boot(){
 if(booted)return;booted=true;
 loadStyles();
 if(productionMode){
  if(window.MTAuth&&typeof window.MTAuth.onAuthStateChange==='function'){
   window.MTAuth.onAuthStateChange(function(auth){
    authReady=!!(auth&&auth.initialized);
    var key=identity(auth&&auth.user);
    if(key!==sessionKey){
     sessionKey=key;sessionVersion++;loadSequence++;reportLoadSequence++;footprintLoadSequence++;activeKey='';
     live.attendance=[];live.ojt=[];live.assignedProfiles=[];live.attendanceStatus='idle';live.ojtStatus='idle';live.feedback='';live.pending=false;
     reports.rows=[];reports.status='idle';reports.error='';reports.feedback='';reports.pending=false;
     footprints.rows=[];footprints.names={};footprints.status='idle';footprints.error='';
    }
    if(!productionHost)return;
    loadProductionSection();
   });
  }
  return;
 }
 var main=document.querySelector('main');if(!main)return;
 var host=document.getElementById('tab-timetracking-content'),created=!host;if(!host){host=document.createElement('section');host.id='tab-timetracking-content';host.className='tab-content space-y-6 hidden';main.appendChild(host);}
 function activate(){
  if(host.classList.contains('hidden')){activeKey='';return;}
  var u=currentUser();
  if(!authReady||!u||!u.id){activeKey='';return;}
  var key=identity(u);if(activeKey===key)return;activeKey=key;
  if(section==='reminders')refreshReminders();
  else{refreshLive();if(section==='reports')refreshReports();else if(section==='footprints')refreshFootprints();}
 }
 var observer=new MutationObserver(activate);observer.observe(host,{attributes:true,attributeFilter:['class']});
 var old=window.switchTab;window.switchTab=function(id){
  if(id==='timetracking'||id==='time-tracking'||id==='footprints')id='timetracking';
  if(typeof old==='function')old(id);
  activate();
 };
 if(window.MTAuth&&typeof window.MTAuth.onAuthStateChange==='function'){
  window.MTAuth.onAuthStateChange(function(auth){
   authReady=!!(auth&&auth.initialized);
   var key=identity(auth&&auth.user);
   if(key!==sessionKey){
    sessionKey=key;sessionVersion++;loadSequence++;reportLoadSequence++;footprintLoadSequence++;activeKey='';
    live.attendance=[];live.ojt=[];live.assignedProfiles=[];live.attendanceStatus='idle';live.ojtStatus='idle';live.feedback='';live.pending=false;
    reports.rows=[];reports.status='idle';reports.error='';reports.feedback='';reports.pending=false;
    footprints.rows=[];footprints.status='idle';footprints.error='';
    if(section==='footprints'&&(!(auth&&auth.user)||(!canViewFootprints()&&!canViewOwnFootprints())))section='time';
    if(!(auth&&auth.user)&&!host.classList.contains('hidden'))render();
   }
   activate();
  });
 }
 if(created&&authReady&&currentUser()&&currentUser().status==='active'&&window.location.hash==='#/time-tracking'&&host.classList.contains('hidden')&&typeof window.switchTab==='function')window.switchTab('timetracking');
 activate();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,1000);});else setTimeout(boot,1000);
})();
