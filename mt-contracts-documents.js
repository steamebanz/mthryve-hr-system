(function(){
'use strict';
var KEY='mt_contracts_documents_v1';
var state, section='contracts', active=null, activeScope=null, storageKey=null;
var live={status:'idle',owner:'',error:'',message:'',contracts:[],certificates:[],personnel:[],profiles:[]};
var liveSequence=0,liveSaving=false;
var certificateListeners=[];
var contractStatuses=['draft','pending_signature','active','expired','terminated'];
var certificateStatuses=['pending','issued','revoked'];
var isDemoMode=function(){return !!(window.MTAuth&&typeof window.MTAuth.providerName==='function'&&window.MTAuth.providerName()==='demo');};
var demoUserId=function(){var user=isDemoMode()&&window.MTAuth.getUser?window.MTAuth.getUser():null;return user&&user.id?String(user.id):null;};
var demoStorageKey=function(){var id=demoUserId();return id?KEY+':demo:'+encodeURIComponent(id):null;};
var personnel=[
 {id:'ic1',name:'Ana Reyes',type:'Independent Contractor',department:'Live Operations',position:'Live Anchor / Brand Ambassador',school:''},
 {id:'ic2',name:'Jun Santos',type:'Independent Contractor',department:'Live Operations',position:'Live Anchor / Brand Ambassador',school:''},
 {id:'ic3',name:'Mia Lim',type:'Independent Contractor',department:'Marketing',position:'Graphic Artist',school:''},
 {id:'in1',name:'Samantha Nicole',type:'General Intern',department:'Marketing',position:'Marketing Intern',school:'Lyceum of the Philippines University'},
 {id:'in2',name:'John Mark Arceo',type:'General Intern',department:'Live Operations',position:'Intern',school:'De La Salle University'}
];
var esc=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
var pad=function(n){return String(n).padStart(2,'0');};
var today=function(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
var userName=function(){try{return (window.MTAuth&&window.MTAuth.getUser?window.MTAuth.getUser():null||{}).fullName||'Demo User';}catch(e){return localStorage.getItem('mt_demo_role')||'Demo User';}};
var role=function(){try{var r=(window.MTAuth&&window.MTAuth.getUser?window.MTAuth.getUser():null||{}).role;if(r)return r;}catch(e){}var r=localStorage.getItem('mt_demo_role')||'management';if(r==='employee')r='independent_contractor';if(r==='intern_admin')r='hr_intern';if(r==='admin')r='hr_admin';return r;};
var admin=function(){return !!demoUserId()&&['management','hr_admin'].indexOf(role())>=0;};
var sensitiveAllowed=function(){return admin();};
var person=function(id){return personnel.find(function(p){return p.id===id;});};
var defaultState=function(){var t=today();return {contracts:[
 {id:'CON-1001',personnelId:'ic1',personnelType:'Independent Contractor',department:'Live Operations',position:'Live Anchor / Brand Ambassador',contractType:'Independent Contractor',startDate:'2026-01-12',endDate:'2026-12-31',compensation:'₱35,000 monthly',terms:'Standard engagement terms.',notes:'Mock record.',status:'Active'},
 {id:'CON-1002',personnelId:'in1',personnelType:'General Intern',department:'Marketing',position:'Marketing Intern',contractType:'Internship',startDate:'2026-08-10',endDate:'2026-12-20',compensation:'₱8,000 allowance',terms:'Internship requirements apply.',notes:'OJT mock record.',status:'Pending Signature'}],
 signatures:[
 {id:'SIG-1001',documentName:'Independent Contractor Agreement',documentType:'Contract',personnelId:'ic1',issuedDate:t,deadline:'2026-12-05',status:'Pending Signature',signedDate:''},
 {id:'SIG-1002',documentName:'Internship Completion Certificate',documentType:'Certificate',personnelId:'in1',issuedDate:t,deadline:'2026-12-10',status:'Pending Signature',signedDate:''}],
 infractions:[
 {id:'INF-1001',personnelId:'ic2',department:'Live Operations',incidentDate:'2026-11-20',category:'Tardiness',description:'Late arrival recorded for three assigned shifts.',nteStatus:'Issued',issuedDate:'2026-11-21',deadline:'2026-11-26',response:'',caseStatus:'Under Review'},
 {id:'INF-1002',personnelId:'in2',department:'Live Operations',incidentDate:'2026-11-25',category:'Absence',description:'Unscheduled absence pending HR review.',nteStatus:'Not Issued',issuedDate:'',deadline:'',response:'',caseStatus:'Open'}],
 exits:[
 {id:'EXIT-1001',personnelId:'in1',personnelType:'General Intern',department:'Marketing',position:'Marketing Intern',exitType:'Internship Completion',reason:'Completed internship requirement.',filedDate:'2026-11-20',lastDay:'2026-12-20',clearance:'In Progress',exitStatus:'Submitted',property:'Returned: laptop, headset',handover:'Coordinator assigned',interview:'',remarks:''}],
 certificates:[
 {id:'COC-1001',type:'COC',personnelId:'in1',school:'Lyceum of the Philippines University',course:'BS Multimedia Arts',department:'Marketing',position:'Marketing Intern',startDate:'2026-08-10',completionDate:'2026-12-20',requiredHours:'486',renderedHours:'486',issueDate:t,preparedBy:'HR Admin',remarks:'Mock certificate record.'},
 {id:'COE-1001',type:'COE',personnelId:'ic1',department:'Live Operations',position:'Live Anchor / Brand Ambassador',engagement:'Independent Contractor',startDate:'2026-01-12',endDate:'',issueDate:t,preparedBy:'HR Admin',remarks:'Mock certificate record.'}],
 history:[
 {id:'ACT-1001',activity:'Contract status changed',documentId:'CON-1001',personnel:'Ana Reyes',action:'Status changed to Active',user:'Demo HR Admin',at:t+'T09:00:00',status:'Active'},
 {id:'ACT-1002',activity:'NTE Issued',documentId:'INF-1001',personnel:'Jun Santos',action:'Notice to Explain issued',user:'Demo HR Admin',at:t+'T10:15:00',status:'Issued'}]};
};
var emptyState=function(){return {contracts:[],signatures:[],infractions:[],exits:[],certificates:[],history:[]};};
function load(){
 var demo=isDemoMode(),user=window.MTAuth&&window.MTAuth.getUser?window.MTAuth.getUser():null,id=demo?demoUserId():null,nextScope=demo?'demo:'+(id||'signed-out'):'production:'+(user?[user.id,user.role,user.status].join(':'):'signed-out');
 if(activeScope===nextScope&&state)return false;
 activeScope=nextScope;storageKey=demo&&id?KEY+':demo:'+encodeURIComponent(id):null;
 liveSequence++;liveSaving=false;live={status:'idle',owner:'',error:'',message:'',contracts:[],certificates:[],personnel:[],profiles:[]};
 if(!demo||!id){state=emptyState();return true;}
 try{var saved=JSON.parse(localStorage.getItem(storageKey));state=saved&&typeof saved==='object'?Object.assign(defaultState(),saved):defaultState();}
 catch(e){state=defaultState();}
 return true;
}
function save(){if(!isDemoMode()||!storageKey||storageKey!==demoStorageKey())return;try{localStorage.setItem(storageKey,JSON.stringify(state));notifyCertificates();}catch(e){console.error('[Documents] Unable to save demo records:',e);}}
function activity(action,docId,personnelName,status){
 if(!isDemoMode()||!storageKey||storageKey!==demoStorageKey())return;
 state.history.unshift({id:'ACT-'+Date.now(),activity:action,documentId:docId,personnel:personnelName||'—',action:action,user:userName(),at:new Date().toISOString(),status:status||''});save();syncHistory();
}
function badge(v){
 var cls='mt-doc-badge';if(/Overdue|Closed|Cancelled|Terminated|Expired/.test(v))cls+=' danger';else if(/Pending|Draft|Open|In Progress|Under Review|Submitted|Issued/.test(v))cls+=' warn';else if(/Active|Signed|Completed|Resolved|Approved/.test(v))cls+=' ok';return '<span class="'+cls+'">'+esc(v||'—')+'</span>';
}
function field(label,id,value,type){
 type=type||'text';if(type==='textarea')return '<label class="mt-doc-field">'+label+'<textarea id="'+id+'">'+esc(value||'')+'</textarea></label>';
 return '<label class="mt-doc-field">'+label+'<input id="'+id+'" type="'+type+'" value="'+esc(value||'')+'"></label>';
}
function select(label,id,options,value){
 return '<label class="mt-doc-field">'+label+'<select id="'+id+'">'+options.map(function(o){return '<option '+(o===value?'selected':'')+'>'+esc(o)+'</option>';}).join('')+'</select></label>';
}
function modal(title,body,subtitle){
 var el=document.getElementById('mtDocModal');document.getElementById('mtDocModalTitle').textContent=title;document.getElementById('mtDocModalSub').textContent=subtitle||'';document.getElementById('mtDocModalBody').innerHTML=body;el.classList.remove('hidden');
}
function closeModal(){document.getElementById('mtDocModal').classList.add('hidden');active=null;}
function render(){
 var host=document.getElementById('mt-phase7-documents');if(!host)return;
 if(role()==='intern'){
  var user=window.MTAuth&&window.MTAuth.getUser?window.MTAuth.getUser():null;
  host.innerHTML='<div class="mt-doc-toolbar mb-4"><div><h1 class="text-xl font-extrabold text-slate-900">My Requirements &amp; Documents</h1><p class="text-xs text-slate-500">Your profile requirements and their current status.</p></div></div><div id="mtInternRequirementsMount" class="mt-doc-card p-4"><p class="text-xs text-slate-500" role="status">Loading your requirements...</p></div>';
  var requirements=document.getElementById('mtInternRequirementsMount');
  if(!user||user.status!=='active')requirements.innerHTML='<p class="text-xs text-rose-700" role="alert">An active Intern account is required to view requirements.</p>';
  else if(window.MTProfileRecords&&typeof window.MTProfileRecords.renderRequirements==='function')window.MTProfileRecords.renderRequirements(requirements,user.id);
  else requirements.innerHTML='<p class="text-xs text-rose-700" role="alert">Requirements are unavailable because the profile data service did not load.</p>';
  return;
 }
 if(role()==='oic'||!window.MTAuth||typeof window.MTAuth.canAccess!=='function'||!window.MTAuth.canAccess(role(),'documents')){host.innerHTML='<div class="mt-doc-empty" role="status">Contracts and certificates are unavailable for this role.</div>';return;}
 var contractor=role()==='independent_contractor';
 if(contractor&&isDemoMode()){host.innerHTML='<div class="mt-doc-empty" role="status">My Documents are available only in the authenticated workspace.</div>';return;}
 if(contractor&&['contracts','certificates'].indexOf(section)<0)section='contracts';
 host.innerHTML='<div class="mt-docs">'+
 '<div class="mt-doc-toolbar mb-4"><div><h1 class="text-xl font-extrabold text-slate-900">'+(contractor?'My Documents':'Contracts & Certificates')+'</h1><p class="text-xs text-slate-500">'+(contractor?'Your linked contracts and certificates.':isDemoMode()?'Demo records and simulated document workflows.':'Record management only. Electronic signatures and document files are not configured.')+'</p></div>'+
 (isDemoMode()?'<span class="mt-doc-badge warn">'+state.signatures.filter(function(s){return s.status==='Pending Signature'||s.status==='Overdue';}).length+' simulated pending signatures</span>':'')+'</div>'+
 '<div class="mt-doc-card p-3 mb-4"><div class="mt-doc-tabs">'+(contractor?[['contracts','My Contracts'],['certificates','My Certificates']]:[['contracts','Contracts'],['certificates','Certificates'],['generate','Generate Documents'],['templates','Templates']]).map(function(x){return '<button class="mt-doc-tab '+(section===x[0]?'active':'')+'" data-doc-section="'+x[0]+'">'+x[1]+'</button>';}).join('')+'</div></div>'+
 '<div id="mtDocSection" class="mt-doc-card p-3"></div>'+
 '<div id="mtDocModal" class="mt-doc-modal hidden"><div class="mt-doc-dialog"><div class="mt-doc-modal-head"><div><h2 id="mtDocModalTitle" class="font-bold text-sm"></h2><p id="mtDocModalSub" class="text-[10px] text-slate-500"></p></div><button id="mtDocModalClose" class="mt-doc-btn">&times;</button></div><div id="mtDocModalBody" class="mt-doc-modal-body"></div></div></div></div>';
 document.querySelectorAll('[data-doc-section]').forEach(function(b){b.onclick=function(){section=b.dataset.docSection;render();};});
 document.getElementById('mtDocModalClose').onclick=closeModal;document.getElementById('mtDocModal').onclick=function(e){if(e.target.id==='mtDocModal')closeModal();};
 renderSection();
}

function table(rows,columns){
 if(!rows.length)return '<div class="mt-doc-empty">No records match the current filters.</div>';
 return '<div class="overflow-x-auto"><table class="mt-doc-table"><thead><tr>'+columns.map(function(c){return '<th>'+esc(c.label)+'</th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(r){return '<tr>'+columns.map(function(c){return '<td>'+c.value(r)+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>';
}
function personLabel(id){var p=person(id);return p?p.name:'—';}
function nowLabel(v){try{return new Date(v).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});}catch(e){return v||'—';}}
function renderSection(){
 var host=document.getElementById('mtDocSection');if(!host)return;
 if(!isDemoMode()&&(section==='contracts'||section==='certificates'))return renderLiveSection(host);
 if(!isDemoMode()&&section==='signatures'){host.innerHTML='<div class="mt-doc-empty">Electronic signatures and document files are not configured.</div>';return;}
 if(section==='contracts')renderContracts(host);else if(section==='certificates')renderCertificates(host);else if(section==='generate')renderDocumentGenerator(host);else if(section==='templates')renderDocumentTemplates(host);else if(section==='signatures')renderSignatures(host);else if(section==='infractions')renderInfractions(host);else if(section==='exits')renderExits(host);else renderHistory(host);
}
function renderDocumentGenerator(host){
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">Generate Documents</h2></div>'+
 '<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">'+
 '<button type="button" class="mt-doc-card text-left p-4" data-legacy-doc-maker="contract"><b>Generate Contract</b><p class="text-xs text-slate-500 mt-1">Independent Contractor Agreement.</p></button>'+
 '<button type="button" class="mt-doc-card text-left p-4" data-legacy-doc-maker="certificate"><b>Certificates</b><p class="text-xs text-slate-500 mt-1">COC and training completion documents.</p></button>'+
 '<button type="button" class="mt-doc-card text-left p-4" data-legacy-doc-maker="infraction"><b>Infractions / NTE</b><p class="text-xs text-slate-500 mt-1">Notice to Explain, decision, or warning.</p></button>'+
 '<button type="button" class="mt-doc-card text-left p-4" data-legacy-doc-maker="handbook"><b>Handbook</b><p class="text-xs text-slate-500 mt-1">Handbook acknowledgment form.</p></button>'+
 '</div>';
 host.querySelectorAll('[data-legacy-doc-maker]').forEach(function(button){
  button.onclick=function(){if(typeof window.docMaker==='function')window.docMaker(button.dataset.legacyDocMaker);};
 });
 var panel=document.getElementById('docMakerPanel');
 if(panel){
  panel.classList.add('mt-4');
  host.appendChild(panel);
 }
}
function setSection(next){
 section=next;
 document.querySelectorAll('[data-doc-section]').forEach(function(button){button.classList.toggle('active',button.dataset.docSection===next);});
 renderSection();
}
function renderDocumentTemplates(host){
 var templates=[
  ['01_Requisition_Form.docx','Requisition Form'],
  ['02_Accountability_Form.docx','Accountability Form'],
  ['03_COC_Internship_Template.docx','COC Internship Template'],
  ['Contract_Von_Mark_Sara_Production_Repacker_V2.docx','Contract Template']
 ];
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">Templates</h2></div>'+
 '<div class="mt-doc-table"><table class="w-full text-left text-xs"><thead><tr><th>Template</th><th>Action</th></tr></thead><tbody>'+templates.map(function(template){
  return '<tr><td class="py-3">'+esc(template[1])+'</td><td class="py-3"><a class="mt-doc-btn" href="'+esc(template[0])+'" download>Download</a></td></tr>';
 }).join('')+'</tbody></table></div>';
}
function personnelOptions(value){
 return '<option value="">Select personnel</option>'+personnel.map(function(p){return '<option value="'+p.id+'" '+(p.id===value?'selected':'')+'>'+esc(p.name)+' — '+esc(p.type)+'</option>';}).join('');
}

function liveUser(){
 var user=window.MTAuth&&window.MTAuth.getUser&&window.MTAuth.getUser();
 return !isDemoMode()&&user&&user.id&&user.status==='active'&&user.role!=='oic'&&user.role!=='intern'&&window.MTAuth&&typeof window.MTAuth.canAccess==='function'&&window.MTAuth.canAccess(user.role,'documents')?user:null;
}
function liveAdmin(){
 var user=liveUser();
 return !!user&&['management','hr_admin'].indexOf(user.role)>=0;
}
function liveCurrent(sequence,owner){
 var user=liveUser();
 return sequence===liveSequence&&user&&user.id===owner;
}
function notifyCertificates(){
 certificateListeners.forEach(function(listener){try{listener();}catch(error){console.error('[Documents] Certificate report refresh failed:',error);}});
}
function certificateSnapshot(){
 if(isDemoMode()){
  if(!demoUserId()||!state||storageKey!==demoStorageKey())return {status:'error',error:'An active demo session is required.',records:[]};
  return {status:'ready',error:'',records:state.certificates.map(function(r){return Object.assign({},r,{personnelName:personLabel(r.personnelId)});})};
 }
 var user=liveUser();
 if(!user||live.owner!==user.id||activeScope!=='production:'+ [user.id,user.role,user.status].join(':'))return {status:'error',error:'An active session is required.',records:[]};
 return {status:live.status,error:live.error,records:live.status==='ready'?live.certificates.map(function(r){
  return {id:r.id,type:r.certificate_type,personnelId:r.profile_id,personnelName:liveProfileName(r.profile_id),status:r.status,certificateNumber:r.certificate_number,issueDate:r.issued_at,note:r.note};
 }):[]};
}
function liveRows(table,options){
 if(!window.MTDataService||typeof window.MTDataService.select!=='function')return Promise.reject(new Error('The data service is unavailable.'));
 var rows=[],size=500;
 function next(){
  return Promise.resolve().then(function(){return window.MTDataService.select(table,Object.assign({},options,{range:{from:rows.length,to:rows.length+size-1}}));}).then(function(result){
   if(!result||!Array.isArray(result.data))throw new Error('Invalid response while loading '+table+'.');
   rows=rows.concat(result.data);return result.data.length===size?next():rows;
  });
 }
 return next();
}
function loadLive(message){
 var user=liveUser();
 if(!user||liveSaving)return Promise.resolve(false);
 var sequence=++liveSequence,owner=user.id,hr=liveAdmin();
 live={status:'loading',owner:owner,error:'',message:message||'',contracts:[],certificates:[],personnel:[],profiles:[]};
 render();notifyCertificates();
 var own=hr?undefined:[{column:'profile_id',value:owner}];
 var requests=[
  liveRows('contracts',{columns:'id,profile_id,contract_type,title,status,starts_on,ends_on,summary,created_by,created_at,updated_at',filters:own,order:{column:'id'}}),
  liveRows('certificate_records',{columns:'id,profile_id,certificate_type,status,certificate_number,issued_at,note,created_by,created_at,updated_at',filters:own,order:{column:'id'}})
 ];
 if(hr)requests.push(liveRows('personnel',{columns:'id,profile_id,personnel_type,details',order:{column:'id'}}));
 return Promise.all(requests).then(function(results){
  if(!liveCurrent(sequence,owner))return null;
  var people=results[2]||[];
  var ids=Array.from(new Set(people.map(function(p){return p.profile_id;}).concat(results[0].map(function(r){return r.profile_id;}),results[1].map(function(r){return r.profile_id;})).filter(Boolean)));
  var queries=[];
  if(hr)for(var i=0;i<ids.length;i+=100)queries.push(liveRows('profiles',{columns:'id,full_name',filters:[{column:'id',operator:'in',value:ids.slice(i,i+100)}],order:{column:'id'}}));
  return Promise.all(queries).then(function(profiles){return {contracts:results[0],certificates:results[1],personnel:people,profiles:[].concat.apply([],profiles)};});
 }).then(function(data){
  if(!data||!liveCurrent(sequence,owner))return false;
  live=Object.assign({status:'ready',owner:owner,error:'',message:message||''},data);render();notifyCertificates();return true;
 }).catch(function(error){
  if(!liveCurrent(sequence,owner))return false;
  console.error('[Documents] Unable to load records:',error);
  live.status='error';live.error=error&&error.message||'Unable to load records.';render();notifyCertificates();return false;
 });
}
function liveProfileName(id){
 var profile=live.profiles.find(function(p){return p.id===id;});
 var user=liveUser();
 return profile&&profile.full_name||user&&user.id===id&&user.fullName||'Profile unavailable';
}
function livePersonName(person){
 var details=person.details&&typeof person.details==='object'?person.details:{};
 return person.profile_id&&liveProfileName(person.profile_id)!=='Profile unavailable'?liveProfileName(person.profile_id):details.full_name||'Personnel name unavailable';
}
function liveStatusLabel(value){return String(value||'').replace(/_/g,' ').replace(/\b\w/g,function(c){return c.toUpperCase();});}
function liveSelect(label,id,values,value){
 return '<label class="mt-doc-field">'+esc(label)+'<select id="'+id+'">'+values.map(function(v){return '<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(liveStatusLabel(v))+'</option>';}).join('')+'</select></label>';
}
function renderLiveSection(host){
 var user=liveUser();
 if(!user||live.owner&&live.owner!==user.id){
  host.innerHTML='<div class="mt-doc-empty" role="status">An active session is required to view records.</div>';return;
 }
 if(live.status!=='ready'){
  host.innerHTML='<div class="mt-doc-empty" role="status">'+(live.message?esc(live.message)+' ':'')+esc(live.status==='loading'?'Loading records...':live.error||'Records are not loaded.')+'</div>'+(live.status!=='loading'?'<button id="mtLiveRefresh" class="mt-doc-btn">Retry</button>':'');
  var retry=document.getElementById('mtLiveRefresh');if(retry)retry.onclick=function(){loadLive();};return;
 }
 var contracts=section==='contracts',rows=contracts?live.contracts:live.certificates,kind=contracts?'contract':'certificate';
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">'+(role()==='independent_contractor'?(contracts?'My Contracts':'My Certificates'):(contracts?'Contracts':'Certificates of Completion & Employment'))+'</h2><div>'+(liveAdmin()?'<button id="mtLiveAdd" class="mt-doc-btn primary">Create '+kind+'</button> ':'')+'<button id="mtLiveRefresh" class="mt-doc-btn">Refresh</button></div></div>'+
 (live.message?'<p role="status" class="mb-3 text-xs text-emerald-700">'+esc(live.message)+'</p>':'')+
 '<div class="mt-doc-controls mb-3"><input id="mtLiveSearch" class="mt-doc-input mt-doc-search" type="search" aria-label="Search records" placeholder="Search records"><select id="mtLiveFilterStatus" class="mt-doc-select" aria-label="Filter by status"><option value="">All statuses</option>'+
 (contracts?contractStatuses:certificateStatuses).map(function(s){return '<option value="'+s+'">'+esc(liveStatusLabel(s))+'</option>';}).join('')+'</select></div><div id="mtLiveRows"></div>';
 function draw(){
 var query=document.getElementById('mtLiveSearch').value.trim().toLowerCase(),status=document.getElementById('mtLiveFilterStatus').value;
 var visible=rows.filter(function(r){return (!status||r.status===status)&&(!query||[r.id,liveProfileName(r.profile_id),r.title,r.contract_type,r.certificate_type,r.certificate_number].join(' ').toLowerCase().indexOf(query)>=0);});
 document.getElementById('mtLiveRows').innerHTML=table(visible,[{label:'Personnel',value:function(r){return esc(liveProfileName(r.profile_id));}},
 {label:contracts?'Title':'Type',value:function(r){return esc(contracts?r.title:r.certificate_type);}},
 {label:contracts?'Type':'Certificate number',value:function(r){return esc((contracts?r.contract_type:r.certificate_number)||'—');}},
 {label:contracts?'Dates':'Issued at',value:function(r){return esc(contracts?(r.starts_on||'—')+' — '+(r.ends_on||'—'):(r.issued_at||'—'));}},
 {label:'Status',value:function(r){return esc(liveStatusLabel(r.status));}},
 {label:'Actions',value:function(r){return '<button class="mt-doc-btn" data-live-view="'+esc(r.id)+'">View</button>'+(liveAdmin()?' <button class="mt-doc-btn" data-live-edit="'+esc(r.id)+'">Edit</button>':'');}}]);
 host.querySelectorAll('[data-live-view]').forEach(function(button){button.onclick=function(){openLiveDetail(kind,rows.find(function(r){return r.id===button.dataset.liveView;}));};});
 host.querySelectorAll('[data-live-edit]').forEach(function(button){button.onclick=function(){openLiveForm(kind,rows.find(function(r){return r.id===button.dataset.liveEdit;}));};});
 }
 document.getElementById('mtLiveRefresh').onclick=function(){loadLive();};
 var add=document.getElementById('mtLiveAdd');if(add)add.onclick=function(){openLiveForm(kind,null);};
 document.getElementById('mtLiveSearch').oninput=draw;document.getElementById('mtLiveFilterStatus').onchange=draw;draw();
}
function openLiveDetail(kind,r){
 if(!r)return;
 var body='<dl class="grid md:grid-cols-2 gap-3 text-xs"><dt>Personnel</dt><dd>'+esc(liveProfileName(r.profile_id))+'</dd>'+
 (kind==='contract'?'<dt>Title</dt><dd>'+esc(r.title)+'</dd><dt>Type</dt><dd>'+esc(r.contract_type)+'</dd><dt>Dates</dt><dd>'+esc(r.starts_on||'—')+' — '+esc(r.ends_on||'—')+'</dd><dt>Summary</dt><dd>'+esc(r.summary||'—')+'</dd>':
 '<dt>Type</dt><dd>'+esc(r.certificate_type)+'</dd><dt>Certificate number</dt><dd>'+esc(r.certificate_number||'—')+'</dd><dt>Issued at</dt><dd>'+esc(r.issued_at||'—')+'</dd><dt>Note</dt><dd>'+esc(r.note||'—')+'</dd>')+
 '<dt>Status</dt><dd>'+esc(liveStatusLabel(r.status))+'</dd></dl><p class="mt-4 text-xs text-slate-500">Electronic signatures and document files are not configured.</p>';
 modal(kind==='contract'?'Contract details':'Certificate details',body,r.id);
}
function openLiveForm(kind,r){
 if(!liveAdmin()||live.status!=='ready'||live.owner!==liveUser().id)return;
 if(r&&!(kind==='contract'?live.contracts:live.certificates).some(function(row){return row.id===r.id;}))return;
 var editing=!!r;r=r||{};
 var body='<form id="mtLiveForm" class="mt-doc-form">'+(editing?'<p class="mt-doc-field full">Personnel: '+esc(liveProfileName(r.profile_id))+'</p>':
 '<label class="mt-doc-field full">Personnel<select id="mtLivePerson"><option value="">Select linked personnel</option>'+live.personnel.map(function(p){return '<option value="'+esc(p.id)+'" '+(!p.profile_id?'disabled':'')+'>'+esc(livePersonName(p))+(p.profile_id?'':' (no linked profile)')+'</option>';}).join('')+'</select></label>')+
 (kind==='contract'?field('Title','mtLiveTitle',r.title)+field('Contract type','mtLiveType',r.contract_type)+liveSelect('Status','mtLiveStatus',contractStatuses,r.status||'draft')+field('Start date','mtLiveStart',r.starts_on,'date')+field('End date','mtLiveEnd',r.ends_on,'date')+field('Summary','mtLiveSummary',r.summary,'textarea'):
 liveSelect('Certificate type','mtLiveType',['COC','COE'],r.certificate_type||'COC')+liveSelect('Status','mtLiveStatus',certificateStatuses,r.status||'pending')+field('Certificate number','mtLiveNumber',r.certificate_number)+field('Issued at (ISO 8601 with timezone)','mtLiveIssued',r.issued_at)+field('Note','mtLiveNote',r.note,'textarea'))+
 '<p id="mtLiveError" role="alert" class="mt-doc-field full text-xs text-red-700"></p><div class="mt-doc-field full flex justify-end"><button type="submit" class="mt-doc-btn primary">'+(editing?'Save changes':'Create record')+'</button></div></form>';
 modal(editing?'Edit '+kind:'Create '+kind,body,'Electronic signatures and document files are not configured.');
 document.getElementById('mtLiveForm').onsubmit=function(event){
  event.preventDefault();
  var form=event.currentTarget,button=form.querySelector('button[type="submit"]'),error=document.getElementById('mtLiveError');
  var value=function(id){var el=document.getElementById(id);return el?el.value:'';};
  var values={personnelId:value('mtLivePerson'),type:value('mtLiveType'),status:value('mtLiveStatus'),title:value('mtLiveTitle'),start:value('mtLiveStart'),end:value('mtLiveEnd'),summary:value('mtLiveSummary'),number:value('mtLiveNumber'),issued:value('mtLiveIssued'),note:value('mtLiveNote')};
  button.disabled=true;error.textContent='';
  saveLiveRecord(kind,editing?r:null,values).catch(function(err){console.error('[Documents] Unable to save record:',err);if(error.isConnected)error.textContent=err.message||'Unable to save record.';}).finally(function(){if(button.isConnected)button.disabled=false;});
 };
}
function validDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 var date=new Date(value+'T00:00:00Z');return !isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}
async function saveLiveRecord(kind,record,values){
 var user=liveUser();
 if(!liveAdmin()||!user||live.owner!==user.id||live.status!=='ready'||liveSaving)throw new Error('An active HR session is required to manage records.');
 if(kind!=='contract'&&kind!=='certificate')throw new Error('Invalid record type.');
 var rows=kind==='contract'?live.contracts:live.certificates;
 if(record&&!rows.some(function(row){return row.id===record.id;}))throw new Error('The record is no longer available. Refresh and retry.');
 var data={},person;
 if(!record){
  person=live.personnel.find(function(p){return p.id===values.personnelId;});
  if(!person||!person.profile_id)throw new Error('Select personnel with a linked profile.');
  data.profile_id=person.profile_id;
 }
 var type=String(values.type||'').trim(),status=values.status;
 if(kind==='contract'){
  var title=String(values.title||'').trim(),start=values.start||'',end=values.end||'';
  if(!title||!type)throw new Error('Contract title and type are required.');
  if((start&&!validDate(start))||(end&&!validDate(end))||(start&&end&&end<start))throw new Error('Enter valid dates; end date cannot precede start date.');
  if(contractStatuses.indexOf(status)<0)throw new Error('Select a valid contract status.');
  Object.assign(data,{title:title,contract_type:type,status:status,starts_on:start||null,ends_on:end||null,summary:String(values.summary||'').trim()});
 }else{
  var issued=String(values.issued||'').trim();
  if(['COC','COE'].indexOf(type)<0||certificateStatuses.indexOf(status)<0)throw new Error('Select a valid certificate type and status.');
  if(issued&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(issued)||!validDate(issued.slice(0,10))||isNaN(new Date(issued).getTime())))throw new Error('Issued at must be a valid ISO 8601 timestamp with timezone.');
  Object.assign(data,{certificate_type:type,status:status,certificate_number:String(values.number||'').trim()||null,issued_at:issued||null,note:String(values.note||'').trim()});
 }
 if(record)data.updated_at=new Date().toISOString();
 var tableName=kind==='contract'?'contracts':'certificate_records',sequence=liveSequence;
 liveSaving=true;
 try{
  if(!window.MTDataService||typeof window.MTDataService.insert!=='function'||typeof window.MTDataService.update!=='function')throw new Error('The data service is unavailable.');
  var result=record?await window.MTDataService.update(tableName,data,{filters:[{column:'id',value:record.id}],returning:'id',maybeSingle:true}):
   await window.MTDataService.insert(tableName,data,{returning:'id',maybeSingle:true});
  if(!result||!result.data||!result.data.id)throw new Error('The record was not saved or is no longer accessible.');
  if(!liveCurrent(sequence,user.id))return false;
 }finally{if(liveCurrent(sequence,user.id))liveSaving=false;}
 closeModal();await loadLive((record?'Updated ':'Created ')+kind+' record.');return true;
}

function renderContracts(host){
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">Contracts</h2>'+ (admin()?'<button id="mtDocAddContract" class="mt-doc-btn primary">Create Contract</button>':'')+'</div>'+
 '<div class="mt-doc-controls mb-3"><input id="mtContractSearch" class="mt-doc-input mt-doc-search" placeholder="Search personnel or contract ID"><select id="mtContractStatus" class="mt-doc-select"><option value="">All statuses</option>'+['Draft','Pending Signature','Active','Expired','Terminated'].map(function(s){return '<option>'+s+'</option>';}).join('')+'</select><select id="mtContractType" class="mt-doc-select"><option value="">All types</option><option>Independent Contractor</option><option>Internship</option><option>Employment</option></select></div>'+
 '<div id="mtContractRows"></div>';
 function draw(){
  var q=(document.getElementById('mtContractSearch').value||'').toLowerCase(),status=document.getElementById('mtContractStatus').value,type=document.getElementById('mtContractType').value;
  var rows=state.contracts.filter(function(r){var hay=(r.id+' '+personLabel(r.personnelId)+' '+r.department+' '+r.position).toLowerCase();return (!q||hay.indexOf(q)>=0)&&(!status||r.status===status)&&(!type||r.contractType===type);});
  document.getElementById('mtContractRows').innerHTML=table(rows,[{label:'Contract ID',value:function(r){return '<button class="text-thryve-700 font-bold" data-contract-view="'+r.id+'">'+esc(r.id)+'</button>';}},
   {label:'Personnel',value:function(r){var p=person(r.personnelId);return '<b>'+esc(personLabel(r.personnelId))+'</b><br><span class="text-slate-500">'+esc(p?p.type:'')+'</span>';}},
   {label:'Department',value:function(r){return esc(r.department||'—');}},
   {label:'Type',value:function(r){return esc(r.contractType);}},
   {label:'Dates',value:function(r){var near=r.endDate&&r.endDate>today()&&r.endDate<=new Date(Date.now()+30*86400000).toISOString().slice(0,10);return esc(r.startDate)+' — '+esc(r.endDate)+(near?' '+badge('Expires Soon'):'');}},
   {label:'Status',value:function(r){return badge(r.status);}},
   {label:'Actions',value:function(r){return '<button class="mt-doc-btn mr-1" data-contract-view="'+r.id+'">View</button>'+ (admin()?'<button class="mt-doc-btn" data-contract-edit="'+r.id+'">Edit</button>':'');}}]);
  document.querySelectorAll('[data-contract-view]').forEach(function(b){b.onclick=function(){openContractDetail(b.dataset.contractView);};});
  document.querySelectorAll('[data-contract-edit]').forEach(function(b){b.onclick=function(){openContractForm(state.contracts.find(function(r){return r.id===b.dataset.contractEdit;}));};});
 }
 document.getElementById('mtContractSearch').oninput=draw;document.getElementById('mtContractStatus').onchange=draw;document.getElementById('mtContractType').onchange=draw;
 if(document.getElementById('mtDocAddContract'))document.getElementById('mtDocAddContract').onclick=function(){openContractForm(null);};draw();
}
function openContractForm(record){
 if(!admin())return;var r=record||{id:'CON-'+String(Date.now()).slice(-6),personnelId:'',personnelType:'Independent Contractor',department:'',position:'',contractType:'Independent Contractor',startDate:today(),endDate:'',compensation:'',terms:'',notes:'',status:'Draft'};
 var body='<form id="mtContractForm" class="mt-doc-form"><label class="mt-doc-field full">Personnel<select id="mtCPerson">'+personnelOptions(r.personnelId)+'</select></label>'+
  field('Contract ID','mtCId',r.id,'text')+select('Personnel Type','mtCType',['Independent Contractor','General Intern','Employment'],r.personnelType)+
  field('Department','mtCDept',r.department,'text')+field('Position','mtCPos',r.position,'text')+
  select('Contract Type','mtCKind',['Independent Contractor','Internship','Employment'],r.contractType)+select('Contract Status','mtCStatus',['Draft','Pending Signature','Active','Expired','Terminated'],r.status)+
  field('Start Date','mtCStart',r.startDate,'date')+field('End Date','mtCEnd',r.endDate,'date')+
  field('Compensation / Allowance','mtCComp',r.compensation||'','text')+
  '<label class="mt-doc-field full">Contract Terms<textarea id="mtCTerms">'+esc(r.terms||'')+'</textarea></label>'+
  '<label class="mt-doc-field full">Additional Notes<textarea id="mtCNotes">'+esc(r.notes||'')+'</textarea></label>'+
  '<div class="mt-doc-field full flex justify-end gap-2"><button type="button" id="mtCPreview" class="mt-doc-btn">Preview</button><button type="submit" class="mt-doc-btn primary">'+(record?'Save Changes':'Create Contract')+'</button></div></form>';
 modal(record?'Edit Contract':'Create Contract',body,'Frontend mock document; not legally binding.');
 var personSel=document.getElementById('mtCPerson');personSel.onchange=function(){var p=person(personSel.value);if(p){document.getElementById('mtCType').value=p.type;document.getElementById('mtCDept').value=p.department;document.getElementById('mtCPos').value=p.position;}};
 document.getElementById('mtCPreview').onclick=function(){openContractPreview(buildContractFromForm(r));};
 document.getElementById('mtContractForm').onsubmit=function(e){e.preventDefault();saveContract(record);};
}
function buildContractFromForm(r){
 var p=person(document.getElementById('mtCPerson').value);
 return {id:document.getElementById('mtCId').value.trim()||r.id,personnelId:document.getElementById('mtCPerson').value,personnelType:document.getElementById('mtCType').value,department:document.getElementById('mtCDept').value.trim(),position:document.getElementById('mtCPos').value.trim(),contractType:document.getElementById('mtCKind').value,startDate:document.getElementById('mtCStart').value,endDate:document.getElementById('mtCEnd').value,compensation:document.getElementById('mtCComp').value.trim(),terms:document.getElementById('mtCTerms').value.trim(),notes:document.getElementById('mtCNotes').value.trim(),status:document.getElementById('mtCStatus').value,name:p?p.name:'Personnel'};
}
function saveContract(record){
 var r=buildContractFromForm(record||{});if(!r.personnelId||!r.startDate||!r.endDate){alert('Select personnel and complete start and end dates.');return;}if(r.endDate<r.startDate){alert('End date must be on or after start date.');return;}
 if(record){var i=state.contracts.findIndex(function(x){return x.id===record.id;});if(i>=0)state.contracts[i]=r;activity('Contract Updated',r.id,r.name,r.status);}
 else{state.contracts.unshift(r);activity('Contract Created',r.id,r.name,r.status);}
 save();closeModal();render();
}

function openContractDetail(id){
 var r=state.contracts.find(function(x){return x.id===id;});if(!r)return;
 var p=person(r.personnelId);
 var body='<div class="mt-doc-preview"><h2>'+esc(r.contractType)+' Agreement</h2><p>This mock document is for MThryve frontend testing and is not legally binding.</p><p><b>'+esc(r.name||personLabel(r.personnelId))+'</b>, serving in <b>'+esc(r.position||'—')+'</b>, department <b>'+esc(r.department||'—')+'</b>, is engaged from <b>'+esc(r.startDate)+'</b> to <b>'+esc(r.endDate)+'</b>.</p><p><b>Compensation / allowance:</b> '+esc(r.compensation||'Not specified')+'</p><p><b>Terms:</b> '+esc(r.terms||'To be provided')+'</p><p><b>Additional notes:</b> '+esc(r.notes||'None')+'</p><div class="signature"><div>Prepared / Authorized Representative</div><div>Personnel Signature</div></div></div>'+
 '<div class="flex justify-end gap-2 mt-3">'+(admin()?'<button id="mtCReady" class="mt-doc-btn primary">Mark Ready for Signature</button>':'')+'<button id="mtCPrint" class="mt-doc-btn">Print Preview</button></div>';
 modal(r.id,body,'Status: '+r.status+' · '+esc(p?p.type:''));
 if(document.getElementById('mtCReady'))document.getElementById('mtCReady').onclick=function(){
  r.status='Pending Signature';save();
  var existing=state.signatures.find(function(s){return s.documentName.indexOf(r.id)>=0||s.documentName.toLowerCase()===r.contractType.toLowerCase()+' agreement';});
  if(!existing)state.signatures.unshift({id:'SIG-'+String(Date.now()).slice(-6),documentName:r.contractType+' Agreement '+r.id,documentType:'Contract',personnelId:r.personnelId,issuedDate:today(),deadline:r.endDate,status:'Pending Signature',signedDate:''});
  activity('Contract Generated',r.id,r.name||personLabel(r.personnelId),'Pending Signature');activity('Document Issued',existing?existing.id:'SIG-'+r.id,r.name||personLabel(r.personnelId),'Pending Signature');save();closeModal();render();
 };
 if(document.getElementById('mtCPrint'))document.getElementById('mtCPrint').onclick=printPreview;
}
function openContractPreview(r){
 openContractDetailRecord=r||{};
 var p=person(r.personnelId);
 var body='<div class="mt-doc-preview"><h2>'+esc(r.contractType||'Contract')+' Agreement</h2><p>This frontend preview is simulated and not legally binding.</p><p><b>'+esc(p?p.name:'Selected personnel')+'</b>, position <b>'+esc(r.position||'—')+'</b>, department <b>'+esc(r.department||'—')+'</b>.</p><p>Engagement period: <b>'+esc(r.startDate||'—')+'</b> to <b>'+esc(r.endDate||'—')+'</b>.</p><p><b>Terms:</b> '+esc(r.terms||'To be provided')+'</p><p><b>Compensation:</b> '+esc(r.compensation||'Not specified')+'</p><div class="signature"><div>Authorized Representative</div><div>Personnel</div></div></div><div class="flex justify-end mt-3"><button id="mtPreviewPrint" class="mt-doc-btn">Print Preview</button></div>';
 modal(r.id||'Contract Preview',body,'Review permitted information before finalizing');
 document.getElementById('mtPreviewPrint').onclick=printPreview;
}
var openContractDetailRecord=null;
function printPreview(){var host=document.querySelector('.mt-doc-preview');if(!host)return alert('Open a document preview first.');var w=window.open('','_blank','noopener,noreferrer');if(!w)return alert('Pop-up blocked. Allow pop-ups to print.');w.document.write('<html><head><title>Document Preview</title><style>body{font-family:Georgia,serif;color:#0f172a;padding:40px;line-height:1.6}.preview{max-width:760px;margin:auto}.signature{display:grid;grid-template-columns:1fr 1fr;gap:3rem;margin-top:3rem}.signature div{border-top:1px solid #64748b;text-align:center;padding-top:.35rem}</style></head><body>'+host.outerHTML.replace(/class="mt-doc-preview"/,'class="preview"')+'</body></html>');w.document.close();w.focus();setTimeout(function(){w.print();},250);}

function renderSignatures(host){
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">Pending Signatures</h2></div><div class="mt-doc-controls mb-3"><input id="mtSigSearch" class="mt-doc-input mt-doc-search" placeholder="Search document or personnel"><select id="mtSigType" class="mt-doc-select"><option value="">All document types</option><option>Contract</option><option>Certificate</option><option>NTE</option><option>Agreement</option></select><select id="mtSigStatus" class="mt-doc-select"><option value="">All statuses</option>'+['Draft','Ready for Signature','Pending Signature','Signed','Overdue','Cancelled'].map(function(s){return '<option>'+s+'</option>';}).join('')+'</select></div><div id="mtSigRows"></div>';
 function draw(){
  var q=(document.getElementById('mtSigSearch').value||'').toLowerCase(),type=document.getElementById('mtSigType').value,status=document.getElementById('mtSigStatus').value;
  var rows=state.signatures.filter(function(r){var overdue=r.deadline&&r.deadline<today()&&r.status==='Pending Signature';var displayStatus=overdue?'Overdue':r.status;if(overdue)return (!status||status==='Overdue')&&(!type||r.documentType===type)&&(!q||((r.documentName+' '+personLabel(r.personnelId)).toLowerCase().indexOf(q)>=0));return (!status||r.status===status)&&(!type||r.documentType===type)&&(!q||((r.documentName+' '+personLabel(r.personnelId)).toLowerCase().indexOf(q)>=0));});
  document.getElementById('mtSigRows').innerHTML=table(rows,[{label:'Document ID',value:function(r){return esc(r.id);}},
   {label:'Document',value:function(r){return '<b>'+esc(r.documentName)+'</b><br><span class="text-slate-500">'+esc(r.documentType)+'</span>';}},
   {label:'Personnel',value:function(r){return esc(personLabel(r.personnelId));}},
   {label:'Issued',value:function(r){return esc(r.issuedDate||'—');}},
   {label:'Deadline',value:function(r){return esc(r.deadline||'—');}},
   {label:'Status',value:function(r){var s=r.deadline&&r.deadline<today()&&r.status==='Pending Signature'?'Overdue':r.status;return badge(s);}},
   {label:'Actions',value:function(r){var s=r.deadline&&r.deadline<today()&&r.status==='Pending Signature'?'Overdue':r.status;return admin()?'<select class="mt-doc-select" data-sig-status="'+r.id+'">'+['Draft','Ready for Signature','Pending Signature','Signed','Overdue','Cancelled'].map(function(v){return '<option '+(v===s?'selected':'')+'>'+v+'</option>';}).join('')+'</select>':'<button class="mt-doc-btn" data-sig-view="'+r.id+'">View</button>';}}]);
  document.querySelectorAll('[data-sig-status]').forEach(function(s){s.onchange=function(){
   var r=state.signatures.find(function(x){return x.id===s.dataset.sigStatus;});if(!r)return;r.status=s.value;if(s.value==='Signed')r.signedDate=today();activity(s.value==='Signed'?'Document Signed':'Signature Status Updated',r.id,personLabel(r.personnelId),r.status);
   var contractId=(r.documentName||'').match(/(CON-\d+)/);if(contractId){var c=state.contracts.find(function(x){return x.id===contractId[1];});if(c){if(s.value==='Signed')c.status='Active';else c.status=s.value==='Cancelled'?'Terminated':'Pending Signature';activity(s.value==='Signed'?'Contract Signed':'Contract Status Changed',c.id,personLabel(c.personnelId),c.status);}}
   save();draw();
  };});
  document.querySelectorAll('[data-sig-view]').forEach(function(b){b.onclick=function(){var r=state.signatures.find(function(x){return x.id===b.dataset.sigView;});modal(r.documentName,'<p><b>Personnel:</b> '+esc(personLabel(r.personnelId))+'</p><p><b>Document type:</b> '+esc(r.documentType)+'</p><p><b>Issued:</b> '+esc(r.issuedDate)+'</p><p><b>Deadline:</b> '+esc(r.deadline)+'</p><p><b>Status:</b> '+badge(r.status)+'</p>','Simulated signature record');};});
 }
 document.getElementById('mtSigSearch').oninput=draw;document.getElementById('mtSigType').onchange=draw;document.getElementById('mtSigStatus').onchange=draw;draw();
}

function renderInfractions(host){
 if(!sensitiveAllowed()){host.innerHTML='<div class="mt-doc-empty">Sensitive infraction records are not available for this role.</div>';return;}
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">Infractions & NTE</h2>'+ (admin()?'<button id="mtAddInfraction" class="mt-doc-btn primary">Record Infraction</button>':'')+'</div><div class="mt-doc-controls mb-3"><input id="mtInfSearch" class="mt-doc-input mt-doc-search" placeholder="Search personnel or infraction ID"><select id="mtInfCategory" class="mt-doc-select"><option value="">All categories</option>'+['Attendance','Tardiness','Absence','Failure to Follow Instructions','Policy Violation','Performance-Related','Other'].map(function(s){return '<option>'+s+'</option>';}).join('')+'</select><select id="mtInfStatus" class="mt-doc-select"><option value="">All statuses</option>'+['Not Issued','Issued','Response Received','Under Review','Resolved'].map(function(s){return '<option>'+s+'</option>';}).join('')+'</select></div><div id="mtInfRows"></div>';
 function draw(){
  var q=(document.getElementById('mtInfSearch').value||'').toLowerCase(),cat=document.getElementById('mtInfCategory').value,status=document.getElementById('mtInfStatus').value;
  var rows=state.infractions.filter(function(r){var hay=(r.id+' '+personLabel(r.personnelId)+' '+r.description).toLowerCase();return (!q||hay.indexOf(q)>=0)&&(!cat||r.category===cat)&&(!status||r.nteStatus===status);});
  document.getElementById('mtInfRows').innerHTML=table(rows,[{label:'Record',value:function(r){return '<button class="text-thryve-700 font-bold" data-inf-view="'+r.id+'">'+esc(r.id)+'</button>';}},
   {label:'Personnel',value:function(r){return esc(personLabel(r.personnelId));}},
   {label:'Incident',value:function(r){return esc(r.incidentDate)+'<br><span class="text-slate-500">'+esc(r.category)+'</span>';}},
   {label:'NTE Status',value:function(r){return badge(r.nteStatus);}},
   {label:'Deadline',value:function(r){var overdue=r.deadline&&r.deadline<today()&&r.nteStatus==='Issued';return esc(r.deadline||'—')+(overdue?' '+badge('Overdue'):'');}},
   {label:'Case',value:function(r){return badge(r.caseStatus);}},
   {label:'Actions',value:function(r){return '<button class="mt-doc-btn mr-1" data-inf-view="'+r.id+'">View</button>'+ (admin()?'<button class="mt-doc-btn" data-inf-edit="'+r.id+'">Edit</button>':'');}}]);
  document.querySelectorAll('[data-inf-view]').forEach(function(b){b.onclick=function(){openInfraction(state.infractions.find(function(r){return r.id===b.dataset.infView;}));};});
  document.querySelectorAll('[data-inf-edit]').forEach(function(b){b.onclick=function(){openInfractionForm(state.infractions.find(function(r){return r.id===b.dataset.infEdit;}));};});
 }
 document.getElementById('mtInfSearch').oninput=draw;document.getElementById('mtInfCategory').onchange=draw;document.getElementById('mtInfStatus').onchange=draw;
 if(document.getElementById('mtAddInfraction'))document.getElementById('mtAddInfraction').onclick=function(){openInfractionForm(null);};draw();
}
function openInfractionForm(r){
 if(!admin())return;r=r||{id:'INF-'+String(Date.now()).slice(-6),personnelId:'',department:'',incidentDate:today(),category:'Tardiness',description:'',nteStatus:'Not Issued',issuedDate:'',deadline:'',response:'',caseStatus:'Open'};
 var body='<form id="mtInfForm" class="mt-doc-form"><label class="mt-doc-field full">Personnel<select id="mtInfPerson">'+personnelOptions(r.personnelId)+'</select></label>'+field('Incident Date','mtInfDate',r.incidentDate,'date')+select('Infraction Category','mtInfCategory',['Attendance','Tardiness','Absence','Failure to Follow Instructions','Policy Violation','Performance-Related','Other'],r.category)+field('Department','mtInfDept',r.department,'text')+'<label class="mt-doc-field full">Incident Description<textarea id="mtInfDesc">'+esc(r.description||'')+'</textarea></label>'+select('NTE Status','mtInfNte',['Not Issued','Issued','Response Received','Under Review','Resolved'],r.nteStatus)+field('NTE Issued Date','mtInfIssued',r.issuedDate,'date')+field('Response Deadline','mtInfDeadline',r.deadline,'date')+select('Case Status','mtInfCase',['Open','Under Review','Resolved','Closed'],r.caseStatus)+'<label class="mt-doc-field full">Personnel Explanation / Response<textarea id="mtInfResponse">'+esc(r.response||'')+'</textarea></label><div class="mt-doc-field full flex justify-end"><button type="submit" class="mt-doc-btn primary">'+(r?'Save Record':'Record Infraction')+'</button></div></form>';
 modal(r?'Edit Infraction':'Record Infraction',body,'Do not classify the person as guilty; record facts and due-process actions.');
 var ps=document.getElementById('mtInfPerson');ps.onchange=function(){var p=person(ps.value);if(p)document.getElementById('mtInfDept').value=p.department;};
 document.getElementById('mtInfForm').onsubmit=function(e){e.preventDefault();var p=person(document.getElementById('mtInfPerson').value);if(!p||!document.getElementById('mtInfDesc').value.trim()){alert('Select personnel and describe the incident.');return;}var old=r.id?state.infractions.find(function(x){return x.id===r.id;}):null;var data={id:r.id,personnelId:p.id,department:document.getElementById('mtInfDept').value.trim(),incidentDate:document.getElementById('mtInfDate').value,category:document.getElementById('mtInfCategory').value,description:document.getElementById('mtInfDesc').value.trim(),nteStatus:document.getElementById('mtInfNte').value,issuedDate:document.getElementById('mtInfIssued').value,deadline:document.getElementById('mtInfDeadline').value,response:document.getElementById('mtInfResponse').value.trim(),caseStatus:document.getElementById('mtInfCase').value};if(old){var i=state.infractions.findIndex(function(x){return x.id===r.id;});state.infractions[i]=data;activity(data.nteStatus==='Resolved'?'Case Resolved':'Infraction Updated',data.id,p.name,data.caseStatus);}else{state.infractions.unshift(data);activity('Infraction Recorded',data.id,p.name,data.caseStatus);}save();closeModal();render();};
}
function openInfraction(r){
 if(!r)return;var p=person(r.personnelId);
 var body='<dl class="grid md:grid-cols-2 gap-3 text-xs"><dt class="text-slate-500">Personnel</dt><dd class="font-bold">'+esc(p?p.name:'—')+'</dd><dt class="text-slate-500">Department</dt><dd>'+esc(r.department)+'</dd><dt class="text-slate-500">Incident Date</dt><dd>'+esc(r.incidentDate)+'</dd><dt class="text-slate-500">Category</dt><dd>'+esc(r.category)+'</dd><dt class="text-slate-500 full">Description</dt><dd>'+esc(r.description)+'</dd><dt class="text-slate-500">NTE Status</dt><dd>'+badge(r.nteStatus)+'</dd><dt class="text-slate-500">Case Status</dt><dd>'+badge(r.caseStatus)+'</dd><dt class="text-slate-500">Response Deadline</dt><dd>'+esc(r.deadline||'—')+'</dd><dt class="text-slate-500 full">Personnel Response</dt><dd>'+esc(r.response||'No response recorded.')+'</dd></dl><div class="flex justify-end gap-2 mt-4">'+(admin()?'<button id="mtInfNteBtn" class="mt-doc-btn">Preview NTE</button><button id="mtInfResponseBtn" class="mt-doc-btn">Record Response</button>':'')+'</div>';
 modal(r.id,body,'Sensitive personnel record · restricted to authorized roles');
 if(document.getElementById('mtInfNteBtn'))document.getElementById('mtInfNteBtn').onclick=function(){openNtePreview(r);};
 if(document.getElementById('mtInfResponseBtn'))document.getElementById('mtInfResponseBtn').onclick=function(){openResponseForm(r);};
}
function openNtePreview(r){
 var p=person(r.personnelId);
 var body='<div class="mt-doc-preview"><h2>Notice to Explain</h2><p>Personnel: <b>'+esc(p?p.name:'—')+'</b></p><p>Incident date: <b>'+esc(r.incidentDate)+'</b></p><p>Category: <b>'+esc(r.category)+'</b></p><p>'+esc(r.description)+'</p><p>Please submit a written explanation by <b>'+esc(r.deadline||'the assigned response deadline')+'</b>. This mock notice does not impose disciplinary action and does not establish guilt.</p><div class="signature"><div>Authorized HR Representative</div><div>Personnel Received / Response</div></div></div><div class="flex justify-end gap-2 mt-3">'+(admin()?'<button id="mtIssueNte" class="mt-doc-btn primary">Issue NTE</button>':'')+'<button id="mtNtePrint" class="mt-doc-btn">Print Preview</button></div>';
 modal('NTE Preview',body,'Simulated administrative document');
 if(document.getElementById('mtIssueNte'))document.getElementById('mtIssueNte').onclick=function(){r.nteStatus='Issued';r.issuedDate=r.issuedDate||today();r.caseStatus='Under Review';var sig={id:'SIG-'+String(Date.now()).slice(-6),documentName:'Notice to Explain '+r.id,documentType:'NTE',personnelId:r.personnelId,issuedDate:today(),deadline:r.deadline||today(),status:'Pending Signature',signedDate:''};state.signatures.unshift(sig);activity('NTE Issued',r.id,p.name,'Issued');activity('Document Issued',sig.id,p.name,'Pending Signature');save();closeModal();render();};
 document.getElementById('mtNtePrint').onclick=printPreview;
}
function openResponseForm(r){
 var p=person(r.personnelId);var body='<div class="mt-doc-form"><label class="mt-doc-field full">Personnel Explanation<textarea id="mtNteResponse">'+esc(r.response||'')+'</textarea></label><div class="mt-doc-field full flex justify-end"><button id="mtSaveResponse" class="mt-doc-btn primary">Record Response</button></div></div>';modal('Record Personnel Response',body,r.id);
 document.getElementById('mtSaveResponse').onclick=function(){r.response=document.getElementById('mtNteResponse').value.trim();r.nteStatus='Response Received';r.caseStatus='Under Review';activity('Response Received',r.id,p.name,'Response Received');save();openInfraction(r);};
}

function renderExits(host){
 if(!sensitiveAllowed()){host.innerHTML='<div class="mt-doc-empty">Exit documentation is restricted for this role.</div>';return;}
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">Exit Forms</h2>'+ (admin()?'<button id="mtAddExit" class="mt-doc-btn primary">Create Exit Record</button>':'')+'</div><div class="mt-doc-controls mb-3"><input id="mtExitSearch" class="mt-doc-input mt-doc-search" placeholder="Search personnel or exit ID"><select id="mtExitType" class="mt-doc-select"><option value="">All exit types</option>'+['Resignation','Contract Completion','Internship Completion','Termination','Other'].map(function(s){return '<option>'+s+'</option>';}).join('')+'</select><select id="mtExitClearance" class="mt-doc-select"><option value="">All clearance</option>'+['Pending','In Progress','Completed'].map(function(s){return '<option>'+s+'</option>';}).join('')+'</select></div><div id="mtExitRows"></div>';
 function draw(){
  var q=(document.getElementById('mtExitSearch').value||'').toLowerCase(),type=document.getElementById('mtExitType').value,clearance=document.getElementById('mtExitClearance').value;
  var rows=state.exits.filter(function(r){var hay=(r.id+' '+personLabel(r.personnelId)+' '+r.department).toLowerCase();return (!q||hay.indexOf(q)>=0)&&(!type||r.exitType===type)&&(!clearance||r.clearance===clearance);});
  document.getElementById('mtExitRows').innerHTML=table(rows,[{label:'Exit ID',value:function(r){return esc(r.id);}},
   {label:'Personnel',value:function(r){return '<b>'+esc(personLabel(r.personnelId))+'</b><br><span class="text-slate-500">'+esc(r.department||'')+'</span>';}},
   {label:'Exit Type',value:function(r){return esc(r.exitType);}},
   {label:'Dates',value:function(r){return 'Filed '+esc(r.filedDate)+'<br>Last day '+esc(r.lastDay);}},
   {label:'Clearance',value:function(r){return badge(r.clearance);}},
   {label:'Status',value:function(r){return badge(r.exitStatus);}},
   {label:'Actions',value:function(r){return '<button class="mt-doc-btn mr-1" data-exit-view="'+r.id+'">View</button>'+ (admin()?'<button class="mt-doc-btn" data-exit-edit="'+r.id+'">Edit</button>':'');}}]);
  document.querySelectorAll('[data-exit-view]').forEach(function(b){b.onclick=function(){openExitDetail(state.exits.find(function(r){return r.id===b.dataset.exitView;}));};});
  document.querySelectorAll('[data-exit-edit]').forEach(function(b){b.onclick=function(){openExitForm(state.exits.find(function(r){return r.id===b.dataset.exitEdit;}));};});
 }
 document.getElementById('mtExitSearch').oninput=draw;document.getElementById('mtExitType').onchange=draw;document.getElementById('mtExitClearance').onchange=draw;if(document.getElementById('mtAddExit'))document.getElementById('mtAddExit').onclick=function(){openExitForm(null);};draw();
}
function openExitForm(r){
 if(!admin())return;r=r||{id:'EXIT-'+String(Date.now()).slice(-6),personnelId:'',personnelType:'Independent Contractor',department:'',position:'',exitType:'Resignation',reason:'',filedDate:today(),lastDay:'',clearance:'Pending',exitStatus:'Draft',property:'',handover:'',interview:'',remarks:''};
 var body='<form id="mtExitForm" class="mt-doc-form"><label class="mt-doc-field full">Personnel<select id="mtExitPerson">'+personnelOptions(r.personnelId)+'</select></label>'+select('Personnel Type','mtExitType',['Independent Contractor','General Intern','Employment'],r.personnelType)+select('Exit Type','mtExitKind',['Resignation','Contract Completion','Internship Completion','Termination','Other'],r.exitType)+field('Department','mtExitDept',r.department,'text')+field('Position','mtExitPos',r.position,'text')+field('Date Filed','mtExitFiled',r.filedDate,'date')+field('Last Working Day','mtExitLast',r.lastDay,'date')+select('Clearance Status','mtExitClear',['Pending','In Progress','Completed'],r.clearance)+select('Exit Status','mtExitStatus',['Draft','Submitted','Under Review','Approved','Completed'],r.exitStatus)+'<label class="mt-doc-field full">Reason for Exit<textarea id="mtExitReason">'+esc(r.reason||'')+'</textarea></label><label class="mt-doc-field full">Return of Company Property<textarea id="mtExitProperty">'+esc(r.property||'')+'</textarea></label><label class="mt-doc-field full">Handover Status<textarea id="mtExitHandover">'+esc(r.handover||'')+'</textarea></label><label class="mt-doc-field full">Exit Interview Notes<textarea id="mtExitInterview">'+esc(r.interview||'')+'</textarea></label><label class="mt-doc-field full">Additional Remarks<textarea id="mtExitRemarks">'+esc(r.remarks||'')+'</textarea></label><div class="mt-doc-field full flex justify-end"><button type="submit" class="mt-doc-btn primary">'+(r?'Save Exit Record':'Create Exit Record')+'</button></div></form>';
 modal(r?'Edit Exit Form':'Create Exit Form',body,'No real account or personnel record will be changed.');
 var ps=document.getElementById('mtExitPerson');ps.onchange=function(){var p=person(ps.value);if(p){document.getElementById('mtExitType').value=p.type;document.getElementById('mtExitDept').value=p.department;document.getElementById('mtExitPos').value=p.position;}};
 document.getElementById('mtExitForm').onsubmit=function(e){e.preventDefault();var p=person(document.getElementById('mtExitPerson').value);if(!p||!document.getElementById('mtExitLast').value){alert('Select personnel and enter the last working day.');return;}var data={id:r.id,personnelId:p.id,personnelType:document.getElementById('mtExitType').value,exitType:document.getElementById('mtExitKind').value,department:document.getElementById('mtExitDept').value.trim(),position:document.getElementById('mtExitPos').value.trim(),reason:document.getElementById('mtExitReason').value.trim(),filedDate:document.getElementById('mtExitFiled').value,lastDay:document.getElementById('mtExitLast').value,clearance:document.getElementById('mtExitClear').value,exitStatus:document.getElementById('mtExitStatus').value,property:document.getElementById('mtExitProperty').value.trim(),handover:document.getElementById('mtExitHandover').value.trim(),interview:document.getElementById('mtExitInterview').value.trim(),remarks:document.getElementById('mtExitRemarks').value.trim()};
 var old=state.exits.find(function(x){return x.id===r.id;});if(old){var i=state.exits.findIndex(function(x){return x.id===r.id;});state.exits[i]=data;activity('Exit Form Updated',data.id,p.name,data.exitStatus);}else{state.exits.unshift(data);activity('Exit Form Created',data.id,p.name,data.exitStatus);}save();closeModal();render();};
}
function openExitDetail(r){
 var p=person(r.personnelId);var body='<dl class="grid md:grid-cols-2 gap-3 text-xs"><dt class="text-slate-500">Personnel</dt><dd class="font-bold">'+esc(p?p.name:'—')+'</dd><dt class="text-slate-500">Exit Type</dt><dd>'+esc(r.exitType)+'</dd><dt class="text-slate-500">Department</dt><dd>'+esc(r.department||'—')+'</dd><dt class="text-slate-500">Position</dt><dd>'+esc(r.position||'—')+'</dd><dt class="text-slate-500">Filed</dt><dd>'+esc(r.filedDate)+'</dd><dt class="text-slate-500">Last Working Day</dt><dd>'+esc(r.lastDay)+'</dd><dt class="text-slate-500">Clearance</dt><dd>'+badge(r.clearance)+'</dd><dt class="text-slate-500">Exit Status</dt><dd>'+badge(r.exitStatus)+'</dd><dt class="text-slate-500 full">Reason</dt><dd>'+esc(r.reason||'—')+'</dd><dt class="text-slate-500 full">Property / Handover</dt><dd>'+esc(r.property||'—')+' · '+esc(r.handover||'—')+'</dd></dl>'+ (admin()?'<div class="flex flex-wrap justify-end gap-2 mt-4"><button id="mtExitClearBtn" class="mt-doc-btn">Update Clearance</button><button id="mtExitStatusBtn" class="mt-doc-btn primary">Update Exit Status</button><button id="mtExitPrint" class="mt-doc-btn">Print Preview</button></div>':'');
 modal(r.id,body,'Frontend-simulated exit documentation');
 if(document.getElementById('mtExitClearBtn'))document.getElementById('mtExitClearBtn').onclick=function(){var vals=['Pending','In Progress','Completed'],v=prompt('Clearance status',r.clearance);if(v&&vals.indexOf(v)>=0){r.clearance=v;activity('Clearance Updated',r.id,p.name,v);save();openExitDetail(r);}};
 if(document.getElementById('mtExitStatusBtn'))document.getElementById('mtExitStatusBtn').onclick=function(){var vals=['Draft','Submitted','Under Review','Approved','Completed'],v=prompt('Exit status',r.exitStatus);if(v&&vals.indexOf(v)>=0){r.exitStatus=v;activity('Exit Status Changed',r.id,p.name,v);save();openExitDetail(r);}};
 if(document.getElementById('mtExitPrint'))document.getElementById('mtExitPrint').onclick=printExitPreview.bind(null,r,p);
}
function printExitPreview(r,p){var w=window.open('','_blank','noopener,noreferrer');if(!w)return alert('Pop-up blocked. Allow pop-ups to print.');w.document.write('<html><head><title>Exit Form</title><style>body{font-family:Georgia,serif;max-width:760px;margin:auto;padding:40px;line-height:1.6}h1{text-align:center}</style></head><body><h1>Exit Form</h1><p><b>ID:</b> '+esc(r.id)+'</p><p><b>Personnel:</b> '+esc(p?p.name:'—')+'</p><p><b>Exit type:</b> '+esc(r.exitType)+'</p><p><b>Department / Position:</b> '+esc(r.department)+' / '+esc(r.position)+'</p><p><b>Last working day:</b> '+esc(r.lastDay)+'</p><p><b>Clearance:</b> '+esc(r.clearance)+'</p><p><b>Reason:</b> '+esc(r.reason||'—')+'</p><p><b>Property:</b> '+esc(r.property||'—')+'</p><p><b>Handover:</b> '+esc(r.handover||'—')+'</p></body></html>');w.document.close();w.focus();setTimeout(function(){w.print();},250);}

function renderCertificates(host){
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">Certificates of Completion & Employment</h2>'+ (admin()?'<button id="mtAddCertificate" class="mt-doc-btn primary">Generate Certificate</button>':'')+'</div><div class="mt-doc-controls mb-3"><input id="mtCertSearch" class="mt-doc-input mt-doc-search" placeholder="Search personnel or certificate ID"><select id="mtCertType" class="mt-doc-select"><option value="">All certificate types</option><option value="COC">Certificate of Completion</option><option value="COE">Certificate of Employment</option></select></div><div id="mtCertRows"></div>';
 function draw(){
  var q=(document.getElementById('mtCertSearch').value||'').toLowerCase(),type=document.getElementById('mtCertType').value;
  var rows=state.certificates.filter(function(r){return (!type||r.type===type)&&(!q||(r.id+' '+personLabel(r.personnelId)+' '+(r.department||'')).toLowerCase().indexOf(q)>=0);});
  document.getElementById('mtCertRows').innerHTML=table(rows,[{label:'Certificate ID',value:function(r){return esc(r.id);}},
   {label:'Personnel',value:function(r){return esc(personLabel(r.personnelId));}},
   {label:'Type',value:function(r){return badge(r.type==='COC'?'Certificate of Completion':'Certificate of Employment');}},
   {label:'Department',value:function(r){return esc(r.department||'—');}},
   {label:'Issued',value:function(r){return esc(r.issueDate||'—');}},
   {label:'Actions',value:function(r){return '<button class="mt-doc-btn mr-1" data-cert-view="'+r.id+'">Preview</button>'+ (admin()?'<button class="mt-doc-btn" data-cert-edit="'+r.id+'">Edit</button>':'');}}]);
  document.querySelectorAll('[data-cert-view]').forEach(function(b){b.onclick=function(){openCertificate(state.certificates.find(function(r){return r.id===b.dataset.certView;}));};});
  document.querySelectorAll('[data-cert-edit]').forEach(function(b){b.onclick=function(){openCertificateForm(state.certificates.find(function(r){return r.id===b.dataset.certEdit;}));};});
 }
 document.getElementById('mtCertSearch').oninput=draw;document.getElementById('mtCertType').onchange=draw;if(document.getElementById('mtAddCertificate'))document.getElementById('mtAddCertificate').onclick=function(){openCertificateForm(null);};draw();
}
function openCertificateForm(r){
 if(!admin())return;var editing=!!r;r=r||{id:'COC-'+String(Date.now()).slice(-6),type:'COC',personnelId:'',school:'',course:'',department:'',position:'',startDate:'',completionDate:'',requiredHours:'',renderedHours:'',issueDate:today(),preparedBy:userName(),remarks:''};
 var coc=r.type==='COC';
 var body='<form id="mtCertForm" class="mt-doc-form"><label class="mt-doc-field">Personnel<select id="mtCertPerson">'+personnelOptions(r.personnelId)+'</select></label>'+select('Certificate Type','mtCertFormType',['COC','COE'],r.type)+
 '<div id="mtCertDynamic" class="mt-doc-field full"></div><div class="mt-doc-field full flex justify-end gap-2"><button type="button" id="mtCertPreview" class="mt-doc-btn">Preview</button><button type="submit" class="mt-doc-btn primary">'+(editing?'Save Certificate':'Generate Certificate')+'</button></div></form>';
 modal(editing?'Edit Certificate':'Generate Certificate',body,'Simulated print preview; file storage is not configured.');
 function dynamic(){
  var type=document.getElementById('mtCertFormType').value,p=person(document.getElementById('mtCertPerson').value);
  var coc=type==='COC';
  document.getElementById('mtCertDynamic').outerHTML=coc?
   '<div id="mtCertDynamic" class="mt-doc-field full mt-doc-form">'+field('School','mtCertSchool',r.school||'','text')+field('Course','mtCertCourse',r.course||'','text')+field('Department','mtCertDept',r.department||'','text')+field('Internship Role','mtCertPos',r.position||'','text')+field('Start Date','mtCertStart',r.startDate||'','date')+field('Completion Date','mtCertCompletion',r.completionDate||'','date')+field('Required Hours','mtCertRequired',r.requiredHours||'','number')+field('Rendered Hours','mtCertRendered',r.renderedHours||'','number')+field('Issue Date','mtCertIssue',r.issueDate||today(),'date')+field('Prepared By','mtCertPrepared',r.preparedBy||userName(),'text')+'<label class="mt-doc-field full">Remarks<textarea id="mtCertRemarks">'+esc(r.remarks||'')+'</textarea></label></div>':
   '<div id="mtCertDynamic" class="mt-doc-field full mt-doc-form">'+field('Department','mtCertDept',r.department||'','text')+field('Position','mtCertPos',r.position||'','text')+field('Engagement Type','mtCertEngagement',r.engagement||'Employment','text')+field('Start Date','mtCertStart',r.startDate||'','date')+field('End Date','mtCertEnd',r.endDate||'','date')+field('Issue Date','mtCertIssue',r.issueDate||today(),'date')+field('Prepared By','mtCertPrepared',r.preparedBy||userName(),'text')+'<label class="mt-doc-field full">Remarks<textarea id="mtCertRemarks">'+esc(r.remarks||'')+'</textarea></label></div>';
 }
 document.getElementById('mtCertFormType').onchange=dynamic;document.getElementById('mtCertPerson').onchange=function(){var p=person(document.getElementById('mtCertPerson').value);if(p){var d=document.getElementById('mtCertDept');var pos=document.getElementById('mtCertPos');if(d)d.value=p.department;if(pos)pos.value=p.position;}};
 dynamic();
 document.getElementById('mtCertPreview').onclick=function(){var c=buildCertificate(r);openCertificate(c,true);};
 document.getElementById('mtCertForm').onsubmit=function(e){e.preventDefault();var c=buildCertificate(r);if(!c.personnelId){alert('Select a personnel record.');return;}if(c.type==='COC'&&(!c.completionDate||!c.requiredHours||!c.renderedHours||+c.renderedHours<+c.requiredHours)){alert('COC requires completion date and sufficient rendered hours.');return;}
  if(editing){var i=state.certificates.findIndex(function(x){return x.id===r.id;});if(i>=0)state.certificates[i]=c;activity('Certificate Updated',c.id,personLabel(c.personnelId),'Updated');}else{state.certificates.unshift(c);activity(c.type==='COC'?'COC Generated':'COE Generated',c.id,personLabel(c.personnelId),'Generated');}save();closeModal();render();};
}
function buildCertificate(r){
 var type=document.getElementById('mtCertFormType').value,pid=document.getElementById('mtCertPerson').value,p=person(pid),base={id:r.id||((type==='COC'?'COC-':'COE-')+String(Date.now()).slice(-6)),type:type,personnelId:pid,department:document.getElementById('mtCertDept')?document.getElementById('mtCertDept').value.trim():p?p.department:'',position:document.getElementById('mtCertPos')?document.getElementById('mtCertPos').value.trim():p?p.position:'',startDate:document.getElementById('mtCertStart')?document.getElementById('mtCertStart').value:'',issueDate:document.getElementById('mtCertIssue')?document.getElementById('mtCertIssue').value:today(),preparedBy:document.getElementById('mtCertPrepared')?document.getElementById('mtCertPrepared').value.trim():userName(),remarks:document.getElementById('mtCertRemarks')?document.getElementById('mtCertRemarks').value.trim():''};
 if(type==='COC'){base.school=document.getElementById('mtCertSchool')?document.getElementById('mtCertSchool').value.trim():p?p.school:'';base.course=document.getElementById('mtCertCourse')?document.getElementById('mtCertCourse').value.trim():'';base.completionDate=document.getElementById('mtCertCompletion')?document.getElementById('mtCertCompletion').value:'';base.requiredHours=document.getElementById('mtCertRequired')?document.getElementById('mtCertRequired').value:'';base.renderedHours=document.getElementById('mtCertRendered')?document.getElementById('mtCertRendered').value:'';}else{base.engagement=document.getElementById('mtCertEngagement')?document.getElementById('mtCertEngagement').value.trim():'Employment';base.endDate=document.getElementById('mtCertEnd')?document.getElementById('mtCertEnd').value:'';}return base;
}
function openCertificate(r,previewOnly){
 if(!r)return;var p=person(r.personnelId);var coc=r.type==='COC';
 var body='<div class="mt-doc-preview"><h2>'+ (coc?'Certificate of Completion':'Certificate of Employment')+'</h2><p style="text-align:center">This certifies that</p><p style="text-align:center;font-size:1.35rem"><b>'+esc(p?p.name:'—')+'</b></p>'+
 (coc?'<p style="text-align:center">has satisfactorily completed the internship or training program in <b>'+esc(r.department||r.position||'the assigned department')+'</b>, role <b>'+esc(r.position||'—')+'</b>.</p><p>School: <b>'+esc(r.school||'—')+'</b> · Course: <b>'+esc(r.course||'—')+'</b></p><p>Period: <b>'+esc(r.startDate||'—')+'</b> to <b>'+esc(r.completionDate||'—')+'</b> · Rendered hours: <b>'+esc(r.renderedHours||'—')+'/'+esc(r.requiredHours||'—')+'</b></p>':'<p style="text-align:center">was engaged as <b>'+esc(r.position||'—')+'</b> in <b>'+esc(r.department||'—')+'</b>.</p><p>Engagement: <b>'+esc(r.engagement||'—')+'</b> · '+esc(r.startDate||'—')+' to '+esc(r.endDate||'Present')+'</p>')+
 '<p>Issued '+esc(r.issueDate||today())+'.</p><p>'+esc(r.remarks||'')+'</p><div class="signature"><div>'+esc(r.preparedBy||'Prepared By')+'<br>Prepared By</div><div>MThryve Management System<br>Authorized Representative</div></div></div><div class="flex justify-end mt-3"><button id="mtCertPrint" class="mt-doc-btn">Print Preview</button></div>';
 modal(r.id||(previewOnly?'Certificate Preview':'Certificate'),body,'Print-friendly preview · PDF export is not configured');
 document.getElementById('mtCertPrint').onclick=printPreview;
}

function renderHistory(host){
 var q=state.history.slice();
 host.innerHTML='<div class="mt-doc-toolbar mb-3"><h2 class="font-extrabold text-sm">Document History</h2></div><div class="mt-doc-controls mb-3"><input id="mtDocHistorySearch" class="mt-doc-input mt-doc-search" placeholder="Search activity, ID, personnel, or user"></div><div id="mtDocHistoryRows" class="mt-doc-history"></div>';
 function draw(){var s=(document.getElementById('mtDocHistorySearch').value||'').toLowerCase();var rows=q.filter(function(r){return (!s||(r.activity+' '+r.documentId+' '+r.personnel+' '+r.user+' '+r.action).toLowerCase().indexOf(s)>=0);});document.getElementById('mtDocHistoryRows').innerHTML=rows.length?rows.map(function(r){return '<div class="mt-doc-history-row"><div><b>'+esc(nowLabel(r.at))+'</b><br><span class="text-slate-500">'+esc(r.documentId)+'</span></div><div><b>'+esc(r.activity)+'</b><br>'+esc(r.action)+' · <span class="text-slate-500">'+esc(r.personnel)+'</span></div><div>'+badge(r.status||'—')+'<br><span class="text-slate-500">'+esc(r.user)+'</span></div></div>';}).join(''):('<div class="mt-doc-empty">'+(q.length?'No document activity matches the search.':'No document activity yet.')+'</div>');}document.getElementById('mtDocHistorySearch').oninput=draw;draw();
}

function syncHistory(){
 var existing=document.getElementById('mtDocumentHistoryPanel');if(existing)existing.remove();
}

function boot(){
 load();
 window.MTDocumentRecords={certificates:certificateSnapshot,subscribe:function(listener){if(typeof listener==='function')certificateListeners.push(listener);}};
 var css=document.createElement('link');css.rel='stylesheet';css.href='mt-contracts-documents.css?v=1';document.head.appendChild(css);
 var old=window.switchTab;
 window.switchTab=function(id){
  if(typeof old==='function')old(id);
  if(id==='documents'){setTimeout(function(){render();if(!isDemoMode()&&role()!=='intern'&&live.status==='idle')loadLive();},0);}
  if(id==='history'){setTimeout(syncHistory,100);}
 };
 window.MTDocumentHistory={get:function(){return state.history.slice();},sync:syncHistory};
 if(document.getElementById('mt-phase7-documents')){render();if(!isDemoMode()&&role()!=='intern')loadLive();}
 if(window.MTAuth&&typeof window.MTAuth.onAuthStateChange==='function'){
  window.MTAuth.onAuthStateChange(function(){
   if(load()){notifyCertificates();if(document.getElementById('mt-phase7-documents')){render();if(!isDemoMode()&&role()!=='intern')loadLive();}syncHistory();}
  });
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,700);});else setTimeout(boot,700);
})();
