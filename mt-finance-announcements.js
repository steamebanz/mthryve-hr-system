(function(){
'use strict';
var KEY='mt_finance_announcements_v1';
var state;
var ANNOUNCEMENT_AUDIENCES=['all','management','hr','oic','contractors','interns'];
var announcementRows=[];
var acknowledgementIds={};
var announcementStatus='idle';
var acknowledgementStatus='idle';
var announcementError='';
var acknowledgementError='';
var acknowledgementPending={};
var announcementActionPending=false;
var announcementFilters={search:'',audience:'',status:''};
var personnel=[
 {id:'P-001',name:'Ana Reyes',department:'Live Operations',position:'Live Anchor / Brand Ambassador',role:'Independent Contractor'},
 {id:'P-002',name:'Jun Santos',department:'Live Operations',position:'Live Anchor / Brand Ambassador',role:'Independent Contractor'},
 {id:'P-003',name:'Samantha Nicole',department:'Marketing',position:'Marketing Intern',role:'General Intern'},
 {id:'P-004',name:'Bea Clarisse',department:'HR and Admin',position:'HR Intern',role:'HR Intern'},
 {id:'P-005',name:'Mia Lim',department:'Marketing',position:'Graphic Artist',role:'Independent Contractor'}
];
var esc=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function now(){return new Date().toISOString();}
function isDemoMode(){return !!(window.MTAuth&&window.MTAuth.providerName()==='demo');}
function user(){try{var u=window.MTAuth&&window.MTAuth.getUser();if(u)return u;}catch(e){}return isDemoMode()?{id:'demo-user',fullName:'Demo User',role:'management'}:null;}
function role(){var u=user();return u&&u.role||'';}
function canAdminAnnouncements(value){return ['management','hr_admin','hr_intern'].indexOf(value||role())>=0;}
function defaultState(){
 var announcements=[
  {id:'ANN-1001',title:'November Operations Reminder',content:'Please submit required operational reports before the scheduled cut-off.',category:'Reminders',createdBy:'Demo HR Admin',createdDate:today(),publishDate:today(),expirationDate:'',audience:'All Personnel',priority:'High',status:'Published',requireAck:true,acknowledgments:[
   {personnelId:'P-001',status:'Acknowledged',date:now()},
   {personnelId:'P-002',status:'Acknowledged',date:now()},
   {personnelId:'P-003',status:'Pending',date:''},
   {personnelId:'P-004',status:'Pending',date:''},
   {personnelId:'P-005',status:'Pending',date:''}
  ]},
  {id:'ANN-1002',title:'Updated Policy Brief',content:'The revised internal policy brief will take effect after the announcement period.',category:'Policy Updates',createdBy:'Management',createdDate:today(),publishDate:'',expirationDate:'',audience:'Management',priority:'Normal',status:'Draft',requireAck:false,acknowledgments:[{personnelId:'P-004',status:'Pending',date:''}]}
 ];
 return {announcements:announcements};
}
function load(){
 if(!isDemoMode()){state={announcements:[]};return;}
 try{var s=JSON.parse(localStorage.getItem(KEY)||'null');state=s&&Array.isArray(s.announcements)?{announcements:s.announcements}:defaultState();}catch(e){state=defaultState();}
}
function save(){
 if(!isDemoMode())return;
 try{var stored=JSON.parse(localStorage.getItem(KEY)||'null')||{};stored.announcements=state.announcements;localStorage.setItem(KEY,JSON.stringify(stored));}catch(e){}
}
function personForRole(){
 if(role()==='independent_contractor')return personnel[0];
 if(role()==='intern'||role()==='intern_admin')return personnel[2];
 if(role()==='hr_admin'||role()==='hr_intern')return personnel[3];
 return personnel[0];
}
function badge(v){var c='p9-badge';if(/On Hold|Rejected|Archived/.test(v))c+=' danger';else if(/Draft|Scheduled|Pending/.test(v))c+=' warn';else c+=' ok';return '<span class="'+c+'">'+esc(v)+'</span>';}
function table(headers,rows){return '<div class="overflow-x-auto"><table class="p9-table"><thead><tr>'+headers.map(function(h){return '<th>'+esc(h)+'</th>';}).join('')+'</tr></thead><tbody>'+ (rows.length?rows.join(''):'<tr><td colspan="'+headers.length+'" class="p9-empty">No records match the current filters.</td></tr>')+'</tbody></table></div>';}
function modal(title,sub,body){document.getElementById('p9ModalTitle').textContent=title;document.getElementById('p9ModalSub').textContent=sub||'';document.getElementById('p9ModalBody').innerHTML=body;document.getElementById('p9Modal').classList.remove('hidden');}
function closeModal(){document.getElementById('p9Modal').classList.add('hidden');}

function dataService(){
 var service=window.MTDataService;
 if(!service||['select','insert','update','delete'].some(function(method){return typeof service[method]!=='function';}))throw new Error('The authenticated announcement data service is unavailable.');
 return service;
}
function mapAnnouncementRow(row){
 return {id:row.id,author_id:row.author_id,title:row.title,body:row.body,audience:row.audience,published_at:row.published_at,created_at:row.created_at,updated_at:row.updated_at,acknowledged:false};
}
function buildAnnouncementPayload(currentUser,values){
 if(!currentUser||!canAdminAnnouncements(currentUser.role))throw new Error('Only HR roles may manage announcements.');
 var title=String(values.title||'').trim(),body=String(values.body||'').trim();
 if(!title||!body)throw new Error('Title and announcement body are required.');
 if(ANNOUNCEMENT_AUDIENCES.indexOf(values.audience)<0)throw new Error('Choose a supported announcement audience.');
 var publishedAt=values.published_at||null;
 if(publishedAt){var date=new Date(publishedAt);if(Number.isNaN(date.getTime()))throw new Error('Enter a valid publication time.');publishedAt=date.toISOString();}
 return {title:title,body:body,audience:values.audience,published_at:publishedAt};
}
function mapDemoAnnouncement(item){
 var audienceMap={'All Personnel':'all','Management':'management','HR':'hr','Interns':'interns','Independent Contractors':'contractors'};
 var ownId=(user()||{}).id,acknowledgements=item.acknowledgments||[];
 var acknowledged=acknowledgements.some(function(record){return record.userId===ownId||record.personnelId===personForRole().id&&record.status==='Acknowledged';});
 return {id:item.id,author_id:item.createdBy,title:item.title,body:item.content,audience:audienceMap[item.audience]||item.audience||'all',
  published_at:item.status==='Published'?(item.publishDate||item.createdDate||today()):null,created_at:item.createdDate||today(),updated_at:item.updatedDate||item.createdDate||today(),acknowledged:acknowledged};
}
function loadProductionAnnouncements(){
 return dataService().select('announcements',{columns:'id,author_id,title,body,audience,published_at,created_at,updated_at',order:{column:'created_at',ascending:false}});
}
function loadOwnAcknowledgements(currentUser){
 return dataService().select('announcement_acknowledgements',{
  columns:'announcement_id,user_id,acknowledged_at',
  filters:[{column:'user_id',value:currentUser.id}],
  order:{column:'acknowledged_at',ascending:false}
 });
}
function findAcknowledgement(currentUser,announcementId){
 return dataService().select('announcement_acknowledgements',{
  columns:'announcement_id,user_id,acknowledged_at',
  filters:[{column:'user_id',value:currentUser.id},{column:'announcement_id',value:announcementId}]
 });
}
function acknowledgeAnnouncement(currentUser,announcementId){
 if(!currentUser||!currentUser.id) return Promise.reject(new Error('Sign in before acknowledging an announcement.'));
 var announcement=announcementRows.find(function(item){return item.id===announcementId;});
 if(!announcement||!announcement.published_at)return Promise.reject(new Error('Only a visible published announcement can be acknowledged.'));
 var key=currentUser.id+':'+announcementId;
 if(acknowledgementPending[key])return acknowledgementPending[key];
 var operation=(async function(){
  if(isDemoMode()){
   var demo=state.announcements.find(function(item){return item.id===announcementId;});
   if(!demo)throw new Error('The announcement is no longer available.');
   demo.acknowledgments=demo.acknowledgments||[];
   var own=demo.acknowledgments.find(function(item){return item.userId===currentUser.id;});
   if(own)return {already:true,record:own};
   var record={userId:currentUser.id,acknowledged_at:now(),status:'Acknowledged'};
   demo.acknowledgments.push(record);save();return {already:false,record:record};
  }
  var existing=await findAcknowledgement(currentUser,announcementId);
  if(existing.data&&existing.data.length)return {already:true,record:existing.data[0]};
  try{
   var inserted=await dataService().insert('announcement_acknowledgements',{
    announcement_id:announcementId,user_id:currentUser.id
   },{returning:'*',single:true});
   return {already:false,record:inserted.data||{announcement_id:announcementId,user_id:currentUser.id,acknowledged_at:now()}};
  }catch(error){
   if(error.code!=='23505'&&error.supabaseCode!=='23505')throw error;
   var raced=await findAcknowledgement(currentUser,announcementId);
   if(raced.data&&raced.data.length)return {already:true,record:raced.data[0]};
   throw error;
  }
 })();
 acknowledgementPending[key]=operation.then(function(result){delete acknowledgementPending[key];return result;},function(error){delete acknowledgementPending[key];throw error;});
 return acknowledgementPending[key];
}
async function refreshAnnouncements(){
 var currentUser=user();
 announcementStatus='loading';acknowledgementStatus='loading';announcementError='';acknowledgementError='';renderAnnouncements();
 try{
  if(isDemoMode()){
   announcementRows=(state.announcements||[]).map(mapDemoAnnouncement);
   acknowledgementIds={};
   announcementRows.forEach(function(row){if(row.acknowledged)acknowledgementIds[row.id]=true;});
   announcementStatus='ready';acknowledgementStatus='ready';
  }else{
   if(!currentUser||!currentUser.id)throw new Error('Sign in to load announcements.');
   var result=await loadProductionAnnouncements();
   announcementRows=(result.data||[]).map(mapAnnouncementRow);
   announcementStatus='ready';
   try{
    var acknowledgementResult=await loadOwnAcknowledgements(currentUser);
    acknowledgementIds={};
    (acknowledgementResult.data||[]).forEach(function(record){acknowledgementIds[record.announcement_id]=true;});
    acknowledgementStatus='ready';
   }catch(ackError){
    acknowledgementIds={};acknowledgementStatus='error';
    acknowledgementError=ackError.message||'Your acknowledgement state could not be loaded.';
   }
  }
 }catch(error){
  announcementRows=[];acknowledgementIds={};announcementStatus='error';acknowledgementStatus='error';
  announcementError=error.message||'Announcements could not be loaded.';
 }
 renderAnnouncements();
 return {ok:announcementStatus==='ready',error:announcementError,acknowledgementError:acknowledgementError};
}
async function persistAnnouncement(currentUser,payload,existing){
 if(!currentUser||!canAdminAnnouncements(currentUser.role))throw new Error('Only HR roles may manage announcements.');
 if(existing&&!announcementRows.some(function(item){return item.id===existing.id;}))throw new Error('The announcement is no longer available.');
 if(isDemoMode()){
  var demo=existing?state.announcements.find(function(item){return item.id===existing.id;}):null;
  if(!demo){demo={id:'DEMO-ANN-'+Date.now(),createdBy:currentUser.fullName||'Demo User',createdDate:today(),acknowledgments:[]};state.announcements.unshift(demo);}
  demo.title=payload.title;demo.content=payload.body;demo.audience=payload.audience;
  demo.status=payload.published_at?'Published':'Draft';demo.publishDate=payload.published_at;
  save();
 }else if(existing){
  var updated=await dataService().update('announcements',Object.assign({},payload,{updated_at:now()}),{filters:[{column:'id',value:existing.id}]});
  if(updated.error)throw updated.error;
 }else{
  var inserted=await dataService().insert('announcements',payload);
  if(inserted.error)throw inserted.error;
 }
}
function announcementStatusLabel(item){return item.published_at?'Published':'Draft';}
function announcementDate(value){
 var date=new Date(value);
 return value&&!Number.isNaN(date.getTime())?date.toLocaleString('en-PH',{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Date unavailable';
}
function wireAnnouncementControls(host){
 if(host.dataset.announcementControlsWired)return;
 host.dataset.announcementControlsWired='true';
 host.addEventListener('click',function(event){
  var button=event.target&&typeof event.target.closest==='function'?event.target.closest('button'):null;
  if(!button||!host.contains(button))return;
  if(button.dataset.annAction==='create'){openAnnouncementForm(null);return;}
  if(button.dataset.annAction==='refresh'){return refreshAnnouncements();}
  if(button.dataset.annView){openAnnouncementDetail(announcementRows.find(function(item){return item.id===button.dataset.annView;}));return;}
  if(button.dataset.annEdit){openAnnouncementForm(announcementRows.find(function(item){return item.id===button.dataset.annEdit;}));return;}
  if(button.dataset.annDelete){return deleteAnnouncement(button.dataset.annDelete);}
  if(button.dataset.annAck){return acknowledgeFromUi(button.dataset.annAck);}
 });
 host.addEventListener('input',function(event){
  if(event.target&&event.target.id==='p9AnnSearch'){
   announcementFilters.search=event.target.value;drawAnnouncements();
  }
 });
 host.addEventListener('change',function(event){
  if(!event.target)return;
  if(event.target.id==='p9AnnAudience')announcementFilters.audience=event.target.value;
  if(event.target.id==='p9AnnStatus')announcementFilters.status=event.target.value;
  if(event.target.id==='p9AnnAudience'||event.target.id==='p9AnnStatus')drawAnnouncements();
 });
}
function renderAnnouncements(){
 var host=document.getElementById('tab-hub-content');if(!host)return;
 var published=announcementRows.filter(function(item){return !!item.published_at;}).length;
 var drafts=announcementRows.length-published;
 host.innerHTML='<div class="p9-toolbar mb-4"><div><h1 class="text-xl font-extrabold text-slate-900">Announcement Hub</h1><p class="text-xs text-slate-500">Announcements visible to your account.</p></div>'+
  (canAdminAnnouncements()?'<button id="p9CreateAnnouncement" data-ann-action="create" class="p9-btn primary">Create Announcement</button>':'')+'</div>'+
  '<div class="p9-grid p9-ann-stats mb-4"><div class="p9-stat"><strong>'+announcementRows.length+'</strong><span>Visible</span></div><div class="p9-stat"><strong>'+published+'</strong><span>Published</span></div><div class="p9-stat"><strong>'+drafts+'</strong><span>Draft</span></div></div>'+
  (announcementStatus==='loading'||announcementStatus==='idle'?'<div class="p9-empty" role="status">Loading announcements…</div>':'')+
  (announcementError?'<div class="p9-empty" role="alert">'+esc(announcementError)+'</div>':'')+
  (acknowledgementError?'<div class="p9-empty" role="alert">Your acknowledgement state is unavailable: '+esc(acknowledgementError)+'</div>':'')+
  '<div class="p9-controls p9-ann-controls mb-4"><input id="p9AnnSearch" class="p9-input" placeholder="Search title or content" value="'+esc(announcementFilters.search)+'">'+
  '<select id="p9AnnAudience" class="p9-select"><option value="">All audiences</option>'+ANNOUNCEMENT_AUDIENCES.map(function(audience){return '<option value="'+audience+'" '+(announcementFilters.audience===audience?'selected':'')+'>'+audience+'</option>';}).join('')+'</select>'+
  '<select id="p9AnnStatus" class="p9-select"><option value="">All statuses</option><option value="Draft" '+(announcementFilters.status==='Draft'?'selected':'')+'>Draft</option><option value="Published" '+(announcementFilters.status==='Published'?'selected':'')+'>Published</option></select>'+
  '<button id="p9AnnRefresh" data-ann-action="refresh" class="p9-btn p9-ann-refresh" aria-label="Refresh announcements" title="Refresh announcements"><i class="fa-solid fa-rotate" aria-hidden="true"></i></button></div><div id="p9AnnouncementRows"></div>';
 wireAnnouncementControls(host);
 drawAnnouncements();
}
function drawAnnouncements(){
 var host=document.getElementById('p9AnnouncementRows');if(!host)return;
 if(announcementStatus==='loading'||announcementStatus==='idle'){host.innerHTML='';return;}
 if(announcementStatus==='error'){host.innerHTML='<div class="p9-empty">Announcement data is unavailable.</div>';return;}
 var query=(document.getElementById('p9AnnSearch').value||'').trim().toLowerCase();
 var audience=document.getElementById('p9AnnAudience').value,status=document.getElementById('p9AnnStatus').value;
 var rows=announcementRows.filter(function(item){
  var currentStatus=announcementStatusLabel(item);
  return (!query||(item.title+' '+item.body).toLowerCase().indexOf(query)!==-1)&&
   (!audience||item.audience===audience)&&(!status||currentStatus===status);
 });
 host.innerHTML=rows.length?rows.map(function(item){
  var acknowledged=!!acknowledgementIds[item.id];
  return '<div class="p9-card p-4 mb-3"><div class="flex items-start justify-between gap-3"><div><h2 class="font-bold text-sm">'+esc(item.title)+'</h2>'+
   '<p class="text-[11px] text-slate-500">'+esc(item.audience)+' · '+esc(item.published_at?'Published '+announcementDate(item.published_at): 'Draft')+'</p></div>'+
   '<div class="flex items-start gap-2">'+badge(announcementStatusLabel(item))+
   (canAdminAnnouncements()?'<details class="relative"><summary class="p9-btn" aria-label="Announcement actions">⋮</summary><div class="absolute right-0 top-full mt-1 min-w-28 rounded-lg border bg-white p-1 shadow"><button type="button" class="p9-btn w-full" data-ann-edit="'+esc(item.id)+'">Edit</button><button type="button" class="p9-btn danger w-full" data-ann-delete="'+esc(item.id)+'">Delete</button></div></details>':'')+
   '</div></div><p class="text-xs text-slate-600 mt-3 whitespace-pre-wrap">'+esc(item.body)+'</p>'+
   '<div class="flex justify-end gap-2 mt-3">'+
   (item.published_at?acknowledgementError?'<span class="p9-badge warn">Acknowledgement unavailable</span>':acknowledged?'<span class="p9-badge ok">Acknowledged</span>':'<button class="p9-btn primary" data-ann-ack="'+esc(item.id)+'">Acknowledge</button>':'')+
   '</div></div>';
 }).join(''):'<div class="p9-empty">No announcements match the current filters.</div>';
}
function openAnnouncementForm(item){
 if(!canAdminAnnouncements())return;
 var announcement=item||{title:'',body:'',audience:'all',published_at:null};
 var audiences=ANNOUNCEMENT_AUDIENCES.map(function(value){return '<option value="'+value+'" '+(announcement.audience===value?'selected':'')+'>'+value+'</option>';}).join('');
 var body='<form id="p9AnnouncementForm" class="p9-form"><label class="p9-field full">Announcement Title<input id="p9AnnTitle" value="'+esc(announcement.title)+'" required></label>'+
  '<label class="p9-field full">Announcement Body<textarea id="p9AnnBody" required>'+esc(announcement.body)+'</textarea></label>'+
  '<label class="p9-field">Audience<select id="p9AnnAudienceEdit">'+audiences+'</select></label>'+
  '<label class="p9-field">Publication<select id="p9AnnPublished"><option value="draft" '+(!announcement.published_at?'selected':'')+'>Draft</option><option value="published" '+(announcement.published_at?'selected':'')+'>Published</option></select></label>'+
  '<div class="p9-field full flex justify-end gap-2"><button type="submit" class="p9-btn primary">'+(item?'Save Announcement':'Create Announcement')+'</button></div></form>';
 modal(item?'Edit Announcement':'Create Announcement','Drafts are unpublished; published_at controls publication.',body);
 document.getElementById('p9AnnouncementForm').onsubmit=function(event){event.preventDefault();return saveAnnouncement(item);};
}
async function saveAnnouncement(existing){
 if(announcementActionPending)return;
 var currentUser=user(),published=document.getElementById('p9AnnPublished').value==='published';
 var formValues={
  title:document.getElementById('p9AnnTitle').value,
  body:document.getElementById('p9AnnBody').value,
  audience:document.getElementById('p9AnnAudienceEdit').value,
  published_at:published?(existing&&existing.published_at||now()):null
 };
 var payload;
 try{payload=buildAnnouncementPayload(currentUser,formValues);}catch(error){alert(error.message);return;}
 announcementActionPending=true;
 try{
  await persistAnnouncement(currentUser,payload,existing);
  closeModal();
  var refreshed=await refreshAnnouncements();
  if(!refreshed.ok)announcementError='Announcement saved, but refresh failed: '+refreshed.error;
  renderAnnouncements();
 }catch(error){
  announcementError='The announcement was not saved: '+(error.message||'The data service failed.');
  renderAnnouncements();
 }finally{announcementActionPending=false;}
}
async function deleteAnnouncement(id){
 if(!canAdminAnnouncements()||announcementActionPending||!confirm('Delete this announcement?'))return;
 announcementActionPending=true;
 try{
  if(isDemoMode())state.announcements=state.announcements.filter(function(item){return item.id!==id;});
  else{
   var result=await dataService().delete('announcements',{filters:[{column:'id',value:id}]});
   if(result.error)throw result.error;
  }
  if(isDemoMode())save();
  var refreshed=await refreshAnnouncements();
  if(!refreshed.ok)announcementError='Announcement deleted, but refresh failed: '+refreshed.error;
  renderAnnouncements();
 }catch(error){
  announcementError='The announcement was not deleted: '+(error.message||'The data service failed.');
  renderAnnouncements();
 }finally{announcementActionPending=false;}
}
async function acknowledgeFromUi(id){
 var item=announcementRows.find(function(row){return row.id===id;});
 if(!item||!item.published_at||acknowledgementIds[id]||acknowledgementError||announcementActionPending)return;
 var currentUser=user();
 announcementActionPending=true;
 try{
  var result=await acknowledgeAnnouncement(currentUser,id);
  acknowledgementIds[id]=true;
  acknowledgementError='';
  announcementStatus='ready';
  if(result.already)announcementError='';
  renderAnnouncements();
 }catch(error){
  acknowledgementError='Acknowledgement was not saved: '+(error.message||'The data service failed.');
  renderAnnouncements();
 }finally{announcementActionPending=false;}
}
function openAnnouncementDetail(item){
 if(!item)return;
 var acknowledged=!!acknowledgementIds[item.id],canManage=canAdminAnnouncements();
 var body='<div class="text-xs"><h2 class="font-black text-base">'+esc(item.title)+'</h2><p class="mt-2 whitespace-pre-wrap">'+esc(item.body)+'</p>'+
  '<dl class="grid md:grid-cols-2 gap-3 mt-4"><dt class="text-slate-500">Audience</dt><dd>'+esc(item.audience)+'</dd><dt class="text-slate-500">Status</dt><dd>'+badge(announcementStatusLabel(item))+'</dd>'+
  '<dt class="text-slate-500">Published At</dt><dd>'+esc(item.published_at?announcementDate(item.published_at):'Not published')+'</dd><dt class="text-slate-500">Acknowledged by me</dt><dd>'+
  (acknowledgementError?'Unavailable':acknowledged?'Yes':'No')+'</dd></dl></div>'+
  (item.published_at&&!acknowledged&&!acknowledgementError?'<div class="flex justify-end mt-4"><button id="p9AcknowledgeMe" class="p9-btn primary">Acknowledge</button></div>':'')+
  (canManage?'<div class="flex justify-end gap-2 mt-4"><button id="p9EditDetail" class="p9-btn">Edit</button><button id="p9DeleteDetail" class="p9-btn danger">Delete</button></div>':'');
 modal(item.title,'Announcement details',body);
 var ackButton=document.getElementById('p9AcknowledgeMe');if(ackButton)ackButton.onclick=function(){closeModal();acknowledgeFromUi(item.id);};
 var editButton=document.getElementById('p9EditDetail');if(editButton)editButton.onclick=function(){openAnnouncementForm(item);};
 var deleteButton=document.getElementById('p9DeleteDetail');if(deleteButton)deleteButton.onclick=function(){closeModal();deleteAnnouncement(item.id);};
}
function announcementApi(){
 return {audiences:ANNOUNCEMENT_AUDIENCES.slice(),canManage:canAdminAnnouncements,mapAnnouncement:mapAnnouncementRow,
  buildPayload:buildAnnouncementPayload,isPublished:function(item){return !!item.published_at;},
  load:loadProductionAnnouncements,loadOwnAcknowledgements:loadOwnAcknowledgements,acknowledge:acknowledgeAnnouncement,
  persist:persistAnnouncement,refresh:refreshAnnouncements};
}
window.MTAnnouncements=announcementApi();

function boot(){
 load();
 var css=document.createElement('link');css.rel='stylesheet';css.href='mt-finance-announcements.css?v=1';document.head.appendChild(css);
 var main=document.querySelector('main');if(!main)return;
 main.insertAdjacentHTML('beforeend','<div id="p9Modal" class="p9-modal hidden"><div class="p9-dialog"><div class="p9-modal-head"><div><h2 id="p9ModalTitle" class="font-bold text-sm"></h2><p id="p9ModalSub" class="text-[10px] text-slate-500"></p></div><button id="p9ModalClose" class="p9-btn">&times;</button></div><div id="p9ModalBody" class="p9-modal-body"></div></div></div>');
 document.getElementById('p9ModalClose').onclick=closeModal;document.getElementById('p9Modal').onclick=function(e){if(e.target.id==='p9Modal')closeModal();};
 var hub=document.getElementById('tab-hub-content');if(!hub){hub=document.createElement('section');hub.id='tab-hub-content';hub.className='tab-content space-y-6 hidden';main.appendChild(hub);}
 var old=window.switchTab;window.switchTab=function(id){if(typeof old==='function')old(id);if(id==='hub')setTimeout(refreshAnnouncements,0);};
 refreshAnnouncements();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,1500);});else setTimeout(boot,1500);
})();
