(function(){
'use strict';
var FINANCE_COLUMNS='id,profile_id,period_start,period_end,description,amount::text,currency,status,published_at,created_by,created_at,updated_at';
var finance={rows:[],profiles:[],status:'idle',error:'',feedback:'',pending:false};
var sequence=0,sessionVersion=0,sessionKey='',activeKey='',authReady=false,booted=false,modalOpen=false;
var esc=function(value){return String(value==null?'':value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
function user(){return window.MTAuth&&window.MTAuth.getUser?window.MTAuth.getUser():null;}
function identity(value){return value?[value.id,value.role,value.status].join('|'):'';}
function canManage(value){return !!(value&&value.id&&value.status==='active'&&['management','hr_admin'].indexOf(value.role)>=0);}
function canRead(value){return !!(value&&value.id&&value.status==='active'&&['management','hr_admin','hr_intern'].indexOf(value.role)>=0);}
function service(){
 var api=window.MTDataService;
 if(!api||['select','insert','update','delete'].some(function(name){return typeof api[name]!=='function';}))throw new Error('The authenticated finance data service is unavailable.');
 return api;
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
function refresh(){
 if(finance.pending)return Promise.resolve(false);
 var current=user(),key=identity(current),request=++sequence;
 finance.rows=[];finance.profiles=[];finance.error='';
 if(!canRead(current)){
  finance.status='error';finance.error='An active authorized account is required.';render();return Promise.resolve(false);
 }
 finance.status='loading';render();
 var options={columns:FINANCE_COLUMNS,order:[{column:'period_start',ascending:false},{column:'id',ascending:true}]};
 if(!canManage(current))options.filters=[{column:'profile_id',value:current.id},{column:'status',value:'published'}];
 var profiles=canManage(current)?readPages('profiles',{columns:'id,full_name,email,role,status',order:{column:'id',ascending:true}}):Promise.resolve([]);
 return Promise.all([readPages('finance_records',options),profiles]).then(function(results){
  if(request!==sequence||identity(user())!==key)return false;
  var rows=canManage(current)?results[0]:results[0].filter(function(row){return row.profile_id===current.id&&row.status==='published';});
  if(rows.some(function(row){return typeof row.amount!=='string';})){
   finance.status='error';finance.error='Finance amounts could not be loaded without precision loss.';render();return false;
  }
  finance.rows=rows;
  finance.profiles=results[1];finance.status='ready';render();return true;
 },function(error){
  if(request!==sequence||identity(user())!==key)return false;
  finance.status='error';finance.error=error.message||'Finance records could not be loaded.';render();return false;
 });
}
function profileName(id){
 var profile=finance.profiles.find(function(item){return item.id===id;});
 var current=user();
 var name=profile&&profile.full_name||current&&current.id===id&&current.fullName;
 return typeof name==='string'&&name.trim()&&name.trim()!==id?name.trim():'Employee name unavailable';
}
function employeeChoices(){
 var named=finance.profiles.filter(function(profile){
  var eligibleStatus=!profile.status||['active','approved','pending'].indexOf(profile.status)>=0;
  return eligibleStatus&&typeof profile.id==='string'&&profile.id&&typeof profile.full_name==='string'&&profile.full_name.trim()&&profile.full_name.trim()!==profile.id;
 });
 return named.map(function(profile){
  var name=profile.full_name.trim(),sameName=named.filter(function(other){return other.full_name.trim().toLowerCase()===name.toLowerCase();});
  if(sameName.length===1)return {id:profile.id,label:name};
  var email=typeof profile.email==='string'?profile.email.trim():'';
  if(!email||sameName.filter(function(other){return typeof other.email==='string'&&other.email.trim().toLowerCase()===email.toLowerCase();}).length!==1)return null;
  return {id:profile.id,label:name+' ('+email+')'};
 }).filter(Boolean);
}
function label(status){return status==='draft'?'Draft':status==='published'?'Published':status==='void'?'Void':String(status||'Unknown');}
function formatAmount(amount,currency){
 var value=String(amount==null?'':amount),parts=/^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
 var formatted=parts?parts[1]+parts[2].replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+(parts[3]||'').padEnd(2,'0'):value;
 return esc((currency||'PHP')==='PHP'?'Php':currency)+' '+esc(formatted);
}
function table(headers,rows){
 return rows.length?'<div class="overflow-x-auto"><table class="p9-table"><thead><tr>'+headers.map(function(h){return '<th>'+esc(h)+'</th>';}).join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':'<div class="p9-empty">No finance records available.</div>';
}
function render(){
 var host=document.getElementById('tab-finance-content');if(!host)return;
 var current=user(),manager=canManage(current);
 host.innerHTML='<div class="p9-toolbar mb-4"><div><h1 class="text-xl font-extrabold text-slate-900">Finance & Payslips</h1><p class="text-xs text-slate-500">'+(manager?'Manage finance records.':'Your published finance records.')+'</p></div><div class="flex gap-2">'+
 (manager&&finance.status==='ready'?'<button type="button" class="p9-btn primary" data-finance-action="create" '+(finance.pending?'disabled':'')+'>Create Record</button>':'')+
 '<button type="button" class="p9-btn" data-finance-action="refresh" '+(finance.pending||finance.status==='loading'?'disabled':'')+'>Refresh</button></div></div>'+
 (finance.feedback?'<p role="status" class="text-xs mb-3">'+esc(finance.feedback)+'</p>':'')+
 (manager?'<p class="text-xs text-amber-700 mb-3">Publishing is unavailable until a trusted server-side publication operation is configured.</p>':'')+
 (finance.status==='idle'||finance.status==='loading'?'<div class="p9-empty" role="status">Loading finance records…</div>':
 finance.status==='error'?'<div class="p9-empty" role="alert">Finance records could not be loaded: '+esc(finance.error)+'</div>':
 '<div class="p9-card p-3 mb-4"><div class="p9-tabs"><button type="button" class="p9-tab active" data-finance-section="overview">Overview</button></div></div><div id="mtFinanceBody" class="p9-card p-4"></div>');
 wire(host);
 if(finance.status!=='ready')return;
 var body=document.getElementById('mtFinanceBody');if(!body)return;
 var summary=manager?'<div class="p9-grid mb-4">'+['draft','published','void'].map(function(status){return '<div class="p9-stat"><strong>'+finance.rows.filter(function(row){return row.status===status;}).length+'</strong><span>'+label(status)+'</span></div>';}).join('')+'</div>':'';
 body.innerHTML=summary+table(['Employee','Period','Description','Amount','Status','Actions'],finance.rows.map(function(row){
  var actions='<button type="button" class="p9-btn" data-finance-view="'+esc(row.id)+'">View / Print</button>';
  if(manager&&row.status==='draft')actions+=' <button type="button" class="p9-btn" data-finance-edit="'+esc(row.id)+'" '+(finance.pending?'disabled':'')+'>Edit</button> <button type="button" class="p9-btn" disabled title="Trusted publication operation is not configured">Publish unavailable</button> <button type="button" class="p9-btn danger" data-finance-delete="'+esc(row.id)+'" '+(finance.pending?'disabled':'')+'>Delete</button>';
  if(manager&&row.status==='published')actions+=' <button type="button" class="p9-btn" data-finance-edit="'+esc(row.id)+'" '+(finance.pending?'disabled':'')+'>Edit</button> <button type="button" class="p9-btn danger" data-finance-void="'+esc(row.id)+'" '+(finance.pending?'disabled':'')+'>Void</button>';
  var amountText=formatAmount(row.amount,row.currency);
  return '<tr><td>'+esc(profileName(row.profile_id))+'</td><td>'+esc(row.period_start)+' – '+esc(row.period_end)+'</td><td class="whitespace-pre-wrap">'+esc(row.description)+'</td><td>'+amountText+'</td><td>'+esc(label(row.status))+'</td><td>'+actions+'</td></tr>';
 }));
}
function wire(host){
 if(host.dataset.financeWired)return;
 host.dataset.financeWired='true';
 host.addEventListener('click',function(event){
  var button=event.target&&event.target.closest?event.target.closest('button'):null;
  if(!button||!host.contains(button)||button.disabled)return;
  if(button.dataset.financeAction==='refresh')return refresh();
  if(button.dataset.financeAction==='create')return openForm(null);
  if(button.dataset.financeView)return openDetail(finance.rows.find(function(row){return row.id===button.dataset.financeView;}));
  if(button.dataset.financeEdit){var item=finance.rows.find(function(row){return row.id===button.dataset.financeEdit;});if(item)return openForm(item);return;}
  if(button.dataset.financeDelete)return changeStatusOrDelete(button.dataset.financeDelete,'delete');
  if(button.dataset.financeVoid)return changeStatusOrDelete(button.dataset.financeVoid,'void');
 });
}
function showModal(title,body){
 var modal=document.getElementById('mtFinanceModal');
 document.getElementById('mtFinanceModalTitle').textContent=title;
 document.getElementById('mtFinanceModalBody').innerHTML=body;
 modal.classList.remove('hidden');modalOpen=true;
}
function closeModal(){
 var modal=document.getElementById('mtFinanceModal');
 if(modal){modal.classList.add('hidden');document.getElementById('mtFinanceModalBody').innerHTML='';}
 modalOpen=false;
}
function openDetail(row){
 if(!row||!canRead(user()))return;
 var body='<div class="p9-payslip"><h2 class="text-center font-black">Finance Record</h2><dl class="grid md:grid-cols-2 gap-3 mt-4 text-xs">'+
 '<dt>Employee</dt><dd>'+esc(profileName(row.profile_id))+'</dd><dt>Period</dt><dd>'+esc(row.period_start)+' – '+esc(row.period_end)+'</dd>'+
 '<dt>Description</dt><dd class="whitespace-pre-wrap">'+esc(row.description)+'</dd><dt>Amount</dt><dd>'+formatAmount(row.amount,row.currency)+'</dd>'+
 '<dt>Status</dt><dd>'+esc(label(row.status))+'</dd><dt>Published at</dt><dd>'+esc(row.published_at||'Not published')+'</dd></dl></div>'+
 '<div class="flex justify-end mt-3"><button type="button" id="mtFinancePrint" class="p9-btn">Print</button></div>';
 showModal('Finance record',body);
 document.getElementById('mtFinancePrint').onclick=function(){
  var content=document.querySelector('#mtFinanceModal .p9-payslip'),printWindow=window.open('','_blank');
  if(!printWindow){alert('The print window was blocked.');return;}
  printWindow.opener=null;
  printWindow.document.write('<html><head><title>Finance Record</title><style>body{font-family:Arial,sans-serif;padding:40px;color:#0f172a}.p9-payslip{max-width:760px;margin:auto;border:1px solid #ccc;padding:30px}dd{margin-bottom:1em}</style></head><body>'+content.outerHTML+'</body></html>');
  printWindow.document.close();printWindow.focus();setTimeout(function(){printWindow.print();},250);
 };
}
function validDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 var date=new Date(value+'T00:00:00Z');return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}
function openForm(row){
 if(!canManage(user())||finance.status!=='ready'||finance.pending||row&&['draft','published'].indexOf(row.status)<0)return;
 var item=row||{profile_id:'',period_start:'',period_end:'',description:'',amount:'',currency:'PHP'};
 var choices=employeeChoices(),hasCurrent=choices.some(function(choice){return choice.id===item.profile_id;});
 var options='<option value="" '+(!hasCurrent?'selected':'')+'>Select an employee</option>'+choices.map(function(choice){return '<option value="'+esc(choice.id)+'" '+(choice.id===item.profile_id?'selected':'')+'>'+esc(choice.label)+'</option>';}).join('');
 var notice=row&&!hasCurrent?'The current employee is unavailable. Select an available employee to save.':choices.length<finance.profiles.length?'Some employees are unavailable because their names are missing or cannot be distinguished.':'';
 if(!choices.length)notice='No identifiable employees are available.';
 showModal(row?'Edit Finance Record':'Create Finance Record','<form id="mtFinanceForm" class="p9-form"><label class="p9-field full">Employee<select id="mtFinanceProfile" required>'+options+'</select></label>'+(notice?'<p class="p9-field full text-xs text-amber-700">'+esc(notice)+'</p>':'')+
 '<label class="p9-field">Period start<input type="date" id="mtFinanceStart" value="'+esc(item.period_start)+'" required></label><label class="p9-field">Period end<input type="date" id="mtFinanceEnd" value="'+esc(item.period_end)+'" required></label>'+
 '<label class="p9-field full">Description<textarea id="mtFinanceDescription" rows="4" style="resize:none" required>'+esc(item.description)+'</textarea></label><label class="p9-field">Amount<input id="mtFinanceAmount" inputmode="decimal" value="'+esc(item.amount)+'" required></label><label class="p9-field">Currency<input id="mtFinanceCurrency" value="'+esc(item.currency)+'" maxlength="3" required></label>'+
 '<p id="mtFinanceFormError" class="p9-field full text-xs text-rose-700" role="alert"></p><div class="p9-field full flex justify-end"><button type="submit" id="mtFinanceSave" class="p9-btn primary">Save</button></div></form>');
 document.getElementById('mtFinanceForm').onsubmit=function(event){event.preventDefault();return saveRecord(row);};
}
function formValues(){
 var values={profile_id:document.getElementById('mtFinanceProfile').value,period_start:document.getElementById('mtFinanceStart').value,period_end:document.getElementById('mtFinanceEnd').value,description:document.getElementById('mtFinanceDescription').value.trim(),amount:document.getElementById('mtFinanceAmount').value.trim(),currency:document.getElementById('mtFinanceCurrency').value.trim()};
 if(!employeeChoices().some(function(choice){return choice.id===values.profile_id;}))throw new Error('Select an available employee.');
 if(!validDate(values.period_start)||!validDate(values.period_end)||values.period_end<values.period_start)throw new Error('Enter a valid period with the end date on or after the start date.');
 if(!values.description)throw new Error('Enter a description.');
 if(!/^\d+(\.\d+)?$/.test(values.amount))throw new Error('Enter a non-negative amount.');
 if(!/^[A-Z]{3}$/.test(values.currency))throw new Error('Enter a three-letter uppercase currency code.');
 return values;
}
function confirmed(result){
 if(!result||result.error||!result.data||!result.data.id)throw new Error('The change could not be confirmed. Refresh before retrying.');
}
async function saveRecord(row){
 var current=user(),key=identity(current),version=sessionVersion,errorEl=document.getElementById('mtFinanceFormError'),saveButton=document.getElementById('mtFinanceSave');
 if(!canManage(current)||finance.pending||finance.status!=='ready'||row&&['draft','published'].indexOf(row.status)<0)return;
 var values;
 try{values=formValues();}catch(error){errorEl.textContent=error.message;return;}
 finance.pending=true;saveButton.disabled=true;errorEl.textContent='';render();
 try{
  var result=row?await service().update('finance_records',values,{filters:[{column:'id',value:row.id},{column:'status',value:row.status}],returning:'id',maybeSingle:true}):
   await service().insert('finance_records',Object.assign({},values,{status:'draft'}),{returning:'id',maybeSingle:true});
  if(identity(user())!==key||sessionVersion!==version)return;
  confirmed(result);closeModal();finance.pending=false;finance.feedback=row?'Finance record saved.':'Draft finance record created.';
  await refresh();
 }catch(error){
  if(identity(user())!==key||sessionVersion!==version)return;
  finance.pending=false;
  if(modalOpen&&document.getElementById('mtFinanceFormError')===errorEl){errorEl.textContent=error.message||'The record could not be saved.';saveButton.disabled=false;}
  else finance.feedback='Error: '+(error.message||'The record could not be saved.');
  render();
 }
}
async function changeStatusOrDelete(id,action){
 var current=user(),row=finance.rows.find(function(item){return item.id===id;}),key=identity(current),version=sessionVersion;
 if(!canManage(current)||finance.pending||finance.status!=='ready'||!row||
  (action==='delete'&&row.status!=='draft')||(action==='void'&&row.status!=='published')||['delete','void'].indexOf(action)<0)return;
 if(!confirm(action==='delete'?'Delete this draft finance record?':'Void this published finance record?'))return;
 finance.pending=true;finance.feedback='';render();
 try{
  var options={filters:[{column:'id',value:id},{column:'status',value:row.status}],returning:'id',maybeSingle:true};
  var result=action==='delete'?await service().delete('finance_records',options):await service().update('finance_records',{status:'void'},options);
  if(identity(user())!==key||sessionVersion!==version)return;
  confirmed(result);finance.pending=false;finance.feedback=action==='delete'?'Draft finance record deleted.':'Published finance record voided.';
  await refresh();
 }catch(error){
  if(identity(user())!==key||sessionVersion!==version)return;
  finance.pending=false;finance.feedback='Error: '+(error.message||'The record could not be changed.');render();
 }
}
function boot(){
 if(booted)return;booted=true;
 var main=document.querySelector('main');if(!main)return;
 var host=document.getElementById('tab-finance-content'),created=!host;
 if(!host){host=document.createElement('section');host.id='tab-finance-content';host.className='tab-content space-y-6 hidden';main.appendChild(host);}
 main.insertAdjacentHTML('beforeend','<div id="mtFinanceModal" class="p9-modal hidden"><div class="p9-dialog"><div class="p9-modal-head"><h2 id="mtFinanceModalTitle" class="font-bold text-sm"></h2><button type="button" id="mtFinanceClose" class="p9-btn">&times;</button></div><div id="mtFinanceModalBody" class="p9-modal-body"></div></div></div>');
 document.getElementById('mtFinanceClose').onclick=closeModal;
 document.getElementById('mtFinanceModal').onclick=function(event){if(event.target.id==='mtFinanceModal')closeModal();};
 function activate(){
  if(host.classList.contains('hidden')){activeKey='';return;}
  var current=user();if(!authReady||!current||!current.id){activeKey='';return;}
  var key=identity(current);if(activeKey===key)return;activeKey=key;
  refresh();
 }
 var observer=new MutationObserver(activate);observer.observe(host,{attributes:true,attributeFilter:['class']});
 var old=window.switchTab;window.switchTab=function(id){if(typeof old==='function')old(id);activate();};
 if(window.MTAuth&&typeof window.MTAuth.onAuthStateChange==='function')window.MTAuth.onAuthStateChange(function(state){
  authReady=!!(state&&state.initialized);
  var key=identity(state&&state.user);
  if(key!==sessionKey){
   sessionKey=key;sessionVersion++;sequence++;activeKey='';finance.rows=[];finance.profiles=[];finance.status='idle';finance.error='';finance.feedback='';finance.pending=false;
   if(modalOpen)closeModal();
   if(!(state&&state.user)&&!host.classList.contains('hidden'))render();
  }
  activate();
 });
 if(created&&authReady&&canRead(user())&&window.location.hash==='#/finance'&&host.classList.contains('hidden')&&typeof window.switchTab==='function')window.switchTab('finance');
 activate();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,1500);});else setTimeout(boot,1500);
})();
