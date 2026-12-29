/* ThryveOne modules: HR recruitment, masterlist, profile, live ops, creatives, ecommerce, interns, suggestion box. Cloud (Supabase) when configured, otherwise browser-local demo. */
(function(){
const $=id=>document.getElementById(id),M=()=>window.__MT,S=()=>M().sb,ME=()=>M().me;
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const CARD='bg-white p-5 rounded-2xl shadow-sm border border-slate-200',IN='px-3 py-1.5 text-xs border rounded-lg',BT='px-3 py-1.5 text-xs font-bold bg-thryve-600 text-white rounded-lg',GH='px-2 py-1 text-[11px] font-bold border border-slate-300 rounded-lg text-slate-700';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Manila'}),now=()=>new Date().toISOString();
const logModuleActivity=(action,entityType,entityId)=>{
  try{
    const service=window.MTDataService;
    if(!service||typeof service.logActivity!=='function')return;
    Promise.resolve(service.logActivity({
      action,
      module:'HR & Admin',
      entityType,
      entityId:entityId==null?null:String(entityId),
      description:action.replace(/\./g,' ')+' completed.',
      result:'success',
      metadata:{source:'modules_data_layer'}
    })).catch(()=>{});
  }catch(_){}
};
const fmt=t=>t?new Date(t).toLocaleString('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'—';
const isToday=t=>t&&new Date(t).toLocaleDateString('en-CA',{timeZone:'Asia/Manila'})===today();
const role=()=>(ME()||{role:'management'}).role,canEdit=()=>['management','oic'].includes(role());
let cur=null;const cont=()=>$('tab-'+cur+'-content'),V=id=>($(id)||{}).value||'';
const head=(t,s,r)=>`<div class="rounded-2xl bg-gradient-to-r from-thryve-900 via-thryve-800 to-thryve-900 p-5 text-white shadow-lg border border-thryve-700/30 flex items-center justify-between gap-3 flex-wrap"><div><h1 class="text-xl font-extrabold">${t}</h1><p class="text-xs text-white/70">${s}</p></div>${r||''}</div>`;
const sel=(id,a,v)=>`<select id="${id}" class="${IN}">${a.map(x=>`<option ${x===v?'selected':''}>${x}</option>`).join('')}</select>`;
/* ---------- data layer ---------- */
const lk='mt_rec',loc=()=>M().LS.get(lk,[]),fire=k=>window.dispatchEvent(new CustomEvent('mt-rec',{detail:k}));
const DL={async list(k){if(S()){const {data}=await S().from('records').select('*').eq('kind',k).order('created_at');return data||[]}return loc().filter(r=>r.kind===k)},
 async add(k,d,subj){if(S()){
  const {data,error}=await S().from('records').insert({kind:k,data:d,subject:subj||null}).select().single();
  if(error)return alert(error.message);
  if(data)logModuleActivity('record.create',k,data.id);
  return data;}const r={id:'l'+Date.now()+Math.random().toString(36).slice(2,5),kind:k,data:d,subject:subj||null,owner:'demo',created_at:now()};M().LS.set(lk,loc().concat(r));fire(k);return r},
 async upd(id,d){if(S()){
  const {error}=await S().from('records').update({data:d,updated_at:now()}).eq('id',id);
  if(error)alert(error.message);
  else logModuleActivity('record.update', 'record', id);
}else{M().LS.set(lk,loc().map(r=>r.id===id?{...r,data:d}:r));fire()}},
 async del(id){if(S()){
  const {error}=await S().from('records').delete().eq('id',id);
  if(error)alert(error.message);
  else logModuleActivity('record.delete','record',id);
}else{M().LS.set(lk,loc().filter(r=>r.id!==id));fire()}}};
const INF={async list(){if(S()){const {data}=await S().from('infractions').select('*').order('created_at',{ascending:false}).limit(200);return data||[]}return (await DL.list('infraction')).map(r=>({...r.data,id:r.id,created_at:r.created_at})).reverse()},
 async add(u,k,n,r){if(S()){
  const {data,error}=await S().from('infractions')
    .insert({user_id:u,kind:k,points:k==='Merit'?n:-n,reason:r})
    .select('id').single();
  if(error)return alert(error.message);
  logModuleActivity('infraction.create','infraction',data&&data.id);
  M().notify([u],`${k} filed: ${r}`);
}else await DL.add('infraction',{user_id:u,kind:k,points:k==='Merit'?n:-n,reason:r})}};
const DEMO=[['d1','Ana Reyes','employee','Live Operations','Live Anchor/Brand Ambassador'],['d2','Jun Santos','employee','Live Operations','Live Anchor/Brand Ambassador'],['d3','Mia Lim','employee','Marketing','Graphic Artist'],['d4','Carla Go','employee','Business Development','Client Success Manager'],['d5','Samantha Nicole','intern','Marketing','Marketing Intern'],['d6','John Mark Arceo','intern','Live Operations','Intern'],['d7','Paolo Gutierrez','intern','Live Operations','Intern'],['d8','Bea Clarisse','intern','HR and Admin','Intern'],['d9','Gabriel Alonzo','intern','HR and Admin','Intern']].map(x=>({id:x[0],full_name:x[1],role:x[2],dept:x[3],position:x[4],email:x[1].split(' ')[0].toLowerCase()+'@demo.local',status:'approved'}));
async function people(f){f=f||(()=>true);if(S()){const {data}=await S().from('profiles').select('*').order('full_name');return (data||[]).filter(f)}return DEMO.filter(f)}
let rt=0;function initRT(){if(rt||!S())return;rt=1;S().channel('rec').on('postgres_changes',{event:'*',schema:'public',table:'records'},p=>fire((p.new||p.old||{}).kind)).subscribe()}
let tm;window.addEventListener('mt-rec',()=>{clearTimeout(tm);tm=setTimeout(()=>{const c=cur&&$('tab-'+cur+'-content'),a=document.activeElement;if(!c||!R[cur]||(c.contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)))return;R[cur]()},300)});
/* ---------- HR: recruitment ---------- */
const STG=['Sourced','Longlisted','Shortlisted','Screened','Interview','Offered','Hired','Rejected'],COL={Sourced:'#64748b',Longlisted:'#0ea5e9',Shortlisted:'#6366f1',Screened:'#3b82f6',Interview:'#f59e0b',Offered:'#a855f7',Hired:'#10b981',Rejected:'#f43f5e'};
let hrSub='rec',pfBack=null;
async function seed(){if(S()||M().LS.get('mt_seed',0))return;M().LS.set('mt_seed',1);for(const a of [['Angela Vance','Live Streamer','Sourced'],['Marcus Brody','Video Editor','Sourced'],['Liza Soberano','HR Assistant','Screened'],['David Lim','Ecom Manager','Interview'],['Patricia Sy','Graphic Designer','Offered'],['Jerome Torres','Graphic Artist','Hired']])await DL.add('applicant',{name:a[0],position:a[1],stage:a[2],history:[{stage:a[2],at:now()}]});for(const r of [['Senior TikTok Content Host','Creatives',3,'High','Active Sourcing'],['Live Ops Escalations Specialist','Live Operations',5,'Medium','Interviews On-going'],['Shopee / Lazada Store Admin','Ecommerce',2,'Normal','Active Sourcing']])await DL.add('requisition',{title:r[0],dept:r[1],openings:r[2],urgency:r[3],status:r[4]})}
async function hrUI(){cur='hr';const b=cont();if(!b)return;if(!window.MTAuth||window.MTAuth.providerName()!=='demo')return liveMasterlist(b,'');b.innerHTML=head('HR & Admin','Loading...')+`<div class="${CARD}"><p class="text-xs text-slate-500" role="status">Loading HR &amp; Admin...</p></div>`;await seed();initRT();
 const nav=`<div class="flex gap-2">${[['rec','Recruitment'],['ml','Masterlist'],['rq','Requirements']].map(x=>`<button data-sub="${x[0]}" class="${hrSub===x[0]?BT:GH}">${x[1]}</button>`).join('')}</div>`;
 b.onclick=async e=>{const t=e.target.closest('button');if(t&&t.dataset.sub){hrSub=t.dataset.sub;hrUI()}};b.ondragstart=b.ondragover=b.ondrop=null;
 if(hrSub==='ml')return mlUI(b,nav);if(hrSub==='rq'){b.innerHTML=head('HR & Admin','Requirements tracker')+nav;if(S())M().adminReq();else b.insertAdjacentHTML('beforeend',`<div class="${CARD} text-xs text-slate-500">Requirements tracking needs the live backend.</div>`);return}
 const A=await DL.list('applicant'),Q=await DL.list('requisition'),by=s=>A.filter(a=>a.data.stage===s),hired=by('Hired'),off=by('Offered').length;
 const ttl=(()=>{const h=hired.filter(a=>a.data.hired_at);return h.length?Math.round(h.reduce((s,a)=>s+(new Date(a.data.hired_at)-new Date(a.created_at))/864e5,0)/h.length)+' days':'—'})();
 const k=(a,v)=>`<div class="p-4 bg-white rounded-xl border border-slate-200"><p class="text-[11px] text-slate-500 font-semibold uppercase">${a}</p><p class="text-2xl font-black text-slate-800 mt-1">${v}</p></div>`;
 b.innerHTML=head('HR Department Analytics & Recruitment','Drag cards between panels, add or delete applicants.',`<span class="text-xs bg-white/15 rounded-full px-3 py-1">${Q.reduce((s,r)=>s+(+r.data.openings||0),0)} open slots</span>`)+nav+
 `<div class="grid grid-cols-2 lg:grid-cols-4 gap-4">${k('Total applicants',A.length)}${k('Avg time-to-hire',ttl)}${k('Offer acceptance',off+hired.length?Math.round(hired.length/(off+hired.length)*100)+'%':'—')}${k('Rejected',by('Rejected').length)}</div>
 <div class="${CARD}"><div class="flex flex-wrap gap-2 mb-3"><input id="aN" placeholder="Applicant name" class="${IN}"><input id="aP" placeholder="Position" class="${IN}">${sel('aS',STG)}<button data-a="add" class="${BT} create-action">Add applicant</button></div><div class="overflow-x-auto"><div class="grid gap-3" style="grid-template-columns:repeat(8,minmax(170px,1fr));min-width:1400px">${STG.map(s=>`<div data-stage="${s}" class="rounded-xl bg-slate-50 border border-slate-200 p-2 min-h-[160px]" style="border-top:3px solid ${COL[s]}"><div class="flex justify-between text-xs font-bold text-slate-800 mb-2"><span>${s}</span><span>${by(s).length}</span></div>${by(s).map(a=>`<div draggable="true" data-id="${a.id}" class="bg-white border border-slate-200 rounded-lg p-2 mb-2 cursor-grab text-xs"><div class="flex justify-between gap-1"><b class="text-slate-900 break-words">${esc(a.data.name)}</b><span><button data-a="edit" data-i="${a.id}" title="Edit">✎</button> <button data-a="del" data-i="${a.id}" class="text-rose-500" title="Delete">✕</button></span></div><p class="text-slate-500">${esc(a.data.position||'')}</p><select data-mv="${a.id}" class="mt-1 text-[10px] border rounded w-full">${STG.map(x=>`<option ${x===s?'selected':''}>${x}</option>`).join('')}</select></div>`).join('')}</div>`).join('')}</div></div></div>
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Open Job Requisitions</h3><div class="flex flex-wrap gap-2 mb-3"><input id="rT" placeholder="Job title" class="${IN}"><input id="rD" placeholder="Department" class="${IN}"><input id="rO" type="number" min="1" value="1" class="${IN} w-20">${sel('rU',['High','Medium','Normal'])}<button data-a="radd" class="${BT}">Add</button></div><div class="overflow-x-auto"><table class="w-full text-xs text-left"><tr class="text-slate-500"><th class="py-2">Job</th><th>Department</th><th>Openings</th><th>Urgency</th><th>Status</th><th></th></tr>${Q.map(r=>`<tr class="border-t border-slate-100"><td class="py-2 font-bold">${esc(r.data.title)}</td><td>${esc(r.data.dept)}</td><td>${r.data.openings}</td><td>${r.data.urgency}</td><td><button data-a="rcyc" data-i="${r.id}" class="${GH}">${esc(r.data.status)}</button></td><td><button data-a="rdel" data-i="${r.id}" class="text-rose-500">✕</button></td></tr>`).join('')||'<tr><td class="py-2 text-slate-500">No requisitions.</td></tr>'}</table></div></div>`;
 const mv=async(id,st)=>{const a=A.find(x=>x.id===id);if(!a||a.data.stage===st)return;await DL.upd(id,{...a.data,stage:st,hired_at:st==='Hired'?now():a.data.hired_at,history:(a.data.history||[]).concat({stage:st,at:now()})});hrUI()};
 b.ondragstart=e=>{const c=e.target.closest('[data-id]');if(c)e.dataTransfer.setData('text/plain',c.dataset.id)};b.ondragover=e=>{if(e.target.closest('[data-stage]'))e.preventDefault()};b.ondrop=e=>{const c=e.target.closest('[data-stage]');if(c){e.preventDefault();mv(e.dataTransfer.getData('text/plain'),c.dataset.stage)}};
 b.querySelectorAll('[data-mv]').forEach(s=>s.onchange=()=>mv(s.dataset.mv,s.value));
 b.onclick=async e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.sub){hrSub=t.dataset.sub;return hrUI()}const a=t.dataset.a,id=t.dataset.i;
  if(a==='add'){if(!V('aN').trim())return alert('Enter a name.');await DL.add('applicant',{name:V('aN').trim(),position:V('aP').trim(),stage:V('aS'),hired_at:V('aS')==='Hired'?now():undefined,history:[{stage:V('aS'),at:now()}]})}
  if(a==='del'&&confirm('Delete this applicant?'))await DL.del(id);
  if(a==='edit'){const x=A.find(r=>r.id===id),n=prompt('Name',x.data.name);if(n===null)return;const p=prompt('Position',x.data.position||'');await DL.upd(id,{...x.data,name:n.trim()||x.data.name,position:p===null?x.data.position:p.trim()})}
  if(a==='radd'){if(!V('rT').trim())return alert('Enter a job title.');await DL.add('requisition',{title:V('rT').trim(),dept:V('rD').trim(),openings:+V('rO')||1,urgency:V('rU'),status:'Active Sourcing'})}
  if(a==='rdel'&&confirm('Delete this requisition?'))await DL.del(id);
  if(a==='rcyc'){const x=Q.find(r=>r.id===id),o=['Active Sourcing','Interviews On-going','On Hold','Filled'];await DL.upd(id,{...x.data,status:o[(o.indexOf(x.data.status)+1)%o.length]})}
  hrUI()}}
/* ---------- HR: masterlist + profile ---------- */
const RL={management:'Management',oic:'OIC',employee:'Contractor',intern_admin:'Intern Admin',intern:'Intern'};
async function mlDemoUI(b,nav){const P=await people();let pv=[],rq=[];if(S()){pv=(await S().from('profile_private').select('*')).data||[];rq=(await S().from('requirements').select('user_id,doc_type')).data||[]}
 const pct=p=>{if(!S())return '—';const k=p.role==='intern'||p.role==='intern_admin'?'intern':'emp',D=M().DEF[k],det=(pv.find(x=>x.user_id===p.id)||{}).details||{},need=D.info.filter(f=>!f[3]).length+D.docs.filter(d=>d[2]).length,have=D.info.filter(f=>!f[3]&&det[f[0]]).length+D.docs.filter(d=>d[2]&&rq.find(r=>r.user_id===p.id&&r.doc_type===d[0])).length;return Math.round(have/need*100)+'%'};
 const draw=q=>`<table class="w-full text-xs text-left"><tr class="text-slate-500"><th class="py-2">Name</th><th>Role</th><th>Department</th><th>Position</th><th>Contact</th><th>Profile complete</th></tr>${P.filter(p=>(p.full_name+p.dept+p.position).toLowerCase().includes(q)).map(p=>`<tr class="border-t border-slate-100"><td class="py-2"><button data-pf="${p.id}" class="font-bold text-thryve-700 underline">${esc(p.full_name)}</button></td><td>${RL[p.role]||p.role}</td><td>${esc(p.dept||'')}</td><td>${esc(p.position||'')}</td><td>${esc(((pv.find(x=>x.user_id===p.id)||{}).details||{}).contact_no||'—')}</td><td>${pct(p)}</td></tr>`).join('')||'<tr><td class="py-2 text-slate-500">No people yet.</td></tr>'}</table>`;
 b.innerHTML=head('Masterlist','All M-Thryve people. Click a name to open the profile.')+nav+`<div class="${CARD}"><input id="mlQ" placeholder="Search name, department, position" class="${IN} w-full max-w-sm mb-3"><div id="mlT" class="overflow-x-auto">${draw('')}</div></div>`;
 $('mlQ').oninput=()=>{$('mlT').innerHTML=draw($('mlQ').value.toLowerCase())};
 b.onclick=e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.sub){hrSub=t.dataset.sub;hrUI()}if(t.dataset.pf)profile(t.dataset.pf,()=>R[cur]())}}
const ACCOUNT_ROLE_LABELS={management:'Management',hr_admin:'HR Admin',hr_intern:'HR Intern',oic:'OIC',independent_contractor:'Independent Contractor',intern:'Intern'};
const ACCOUNT_STATUS_LABELS={pending:'Pending',active:'Active',suspended:'Suspended',inactive:'Inactive'};
const ACCOUNT_ROLES=Object.keys(ACCOUNT_ROLE_LABELS);
const ACCOUNT_STATUSES=Object.keys(ACCOUNT_STATUS_LABELS);
const ACCOUNT_VIEW_ROLES=['management','hr_admin','hr_intern'];
var liveAccountOwner=null;
var liveAccountHost=null;
var accountMutationPending=false;
var accountLoadSequence=0;
if(window.MTAuth)window.MTAuth.onAuthStateChange(state=>{
 const user=state&&state.user;
 if(liveAccountOwner&&(!user||user.id!==liveAccountOwner||ACCOUNT_VIEW_ROLES.indexOf(user.role)===-1)){
  accountLoadSequence++;
  const host=liveAccountHost||$('tab-hr-content');if(host)host.innerHTML='';
  liveAccountOwner=null;
  liveAccountHost=null;
 }
});
function accountViewer(){
 const user=window.MTAuth&&window.MTAuth.getUser();
 return user&&ACCOUNT_VIEW_ROLES.indexOf(user.role)!==-1?user:null
}
function accountManager(){
 const user=window.MTAuth&&window.MTAuth.getUser();
 return user&&user.role==='management'?user:null
}
function accountFullName(profile){
 const values=profile?[profile.full_name,profile.fullName,profile.personnel_full_name]:[];
 for(const value of values)if(typeof value==='string'&&value.trim())return value.trim();
 return ''
}
function accountDepartment(profile){const relation=profile.departments;if(Array.isArray(relation))return relation[0]&&relation[0].name||'';return relation&&relation.name||''}
function accountStatusClass(status){return status==='active'?'bg-emerald-100 text-emerald-800':status==='pending'?'bg-amber-100 text-amber-800':status==='suspended'?'bg-rose-100 text-rose-800':'bg-slate-100 text-slate-700'}
function accountFeedback(message,type){
 if(!message)return '';
 const classes=type==='success'?'text-emerald-700':'text-rose-700';
 return `<p id="accountFeedback" class="mt-3 text-xs ${classes}" role="${type==='success'?'status':'alert'}">${esc(message)}</p>`
}
function liveAccountProfile(b,nav,profile,notice){
 const viewer=accountViewer();
 if(!viewer)return liveMasterlist(b,nav);
 const manager=accountManager();
 const department=accountDepartment(profile),status=ACCOUNT_STATUS_LABELS[profile.status]||'Unverified';
 const canActivate=!!manager&&profile.role==='intern'&&profile.status==='pending';
 const activationButton=canActivate?`<button id="activateOjtAccount" class="${BT}" ${accountMutationPending?'disabled':''}>Activate eligible OJT intern account</button>`:'';
 b.innerHTML=head('Account Details & Requirements','Review authorized personal details and profile requirements')+nav+
  `<div class="flex flex-wrap gap-2"><button id="accountBack" class="${GH}">← Back to accounts</button>${manager?activationButton:''}</div>${accountFeedback(notice,'success')}<div class="grid md:grid-cols-2 gap-4 mt-4"><div class="${CARD}"><h2 class="font-bold text-sm text-slate-800 mb-3">${esc(profile.full_name||'Unnamed account')}</h2><dl class="grid grid-cols-2 gap-y-2 text-xs"><dt class="text-slate-500">Email</dt><dd class="font-semibold">${esc(profile.email||'—')}</dd><dt class="text-slate-500">Role</dt><dd class="font-semibold">${esc(ACCOUNT_ROLE_LABELS[profile.role]||profile.role||'Unverified')}</dd><dt class="text-slate-500">Status</dt><dd><span class="rounded-full px-2 py-0.5 text-[10px] font-bold ${accountStatusClass(profile.status)}">${esc(status)}</span></dd><dt class="text-slate-500">Department</dt><dd class="font-semibold">${esc(department||'—')}</dd><dt class="text-slate-500">Position</dt><dd class="font-semibold">${esc(profile.position||'—')}</dd><dt class="text-slate-500">Created</dt><dd class="font-semibold">${esc(profile.created_at?String(profile.created_at).slice(0,10):'—')}</dd></dl></div><div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-3">Personal Details</h3><div id="accountProfileDetails"><p class="text-xs text-slate-500" role="status">Loading personal details...</p></div></div></div><div class="${CARD} mt-4"><h3 class="font-bold text-sm text-slate-800 mb-3">Profile Requirements</h3><div id="accountRequirements"><p class="text-xs text-slate-500" role="status">Loading profile requirements...</p></div></div>`;
 $('accountBack').onclick=()=>liveMasterlist(b,nav);
 const activate=$('activateOjtAccount');
 if(activate)activate.onclick=()=>activateOjtAccount(b,nav,profile);
 if(window.MTProfileRecords){
  window.MTProfileRecords.renderDetails($('accountProfileDetails'),profile.id);
  window.MTProfileRecords.renderRequirements($('accountRequirements'),profile.id);
 }else{
  $('accountProfileDetails').innerHTML='<p class="text-xs text-rose-700" role="alert">The profile data components are unavailable.</p>';
  $('accountRequirements').innerHTML='<p class="text-xs text-rose-700" role="alert">The profile data components are unavailable.</p>';
 }
}
async function loadAccountEditor(b,nav,profile,trigger){
 const manager=accountManager();
 if(!manager)return liveMasterlist(b,nav);
 const overlay=document.createElement('div');
 overlay.className='account-management-overlay fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-slate-950/65 p-4 backdrop-blur-sm sm:p-6';
 overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="accountEditTitle" class="${CARD} account-edit-dialog w-full max-w-xl border-slate-300 p-5 shadow-2xl ring-1 ring-black/10 sm:p-6"><h2 id="accountEditTitle" class="font-bold text-base text-slate-900">Edit Account</h2><p class="mt-4 text-sm text-slate-600" role="status">Loading department options...</p><button id="accountEditCancel" class="${GH} account-edit-cancel mt-4">Cancel</button></section>`;
 b.appendChild(overlay);
 let open=true;
 const cancel=()=>{open=false;overlay.remove();if(trigger&&trigger.isConnected)trigger.focus();};
 overlay.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!accountMutationPending){event.preventDefault();cancel();return;}
  if(event.key!=='Tab')return;
  const controls=Array.from(overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'));
  if(!controls.length){event.preventDefault();return;}
  const first=controls[0],last=controls[controls.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 });
 $('accountEditCancel').onclick=cancel;
 $('accountEditCancel').focus();
 try{
  if(!window.MTDataService||typeof window.MTDataService.select!=='function')throw new Error('The centralized profile service is unavailable.');
  const result=await window.MTDataService.select('departments',{columns:'id,name',order:{column:'name',ascending:true}});
  const currentUser=accountManager();
  if(!open||!b.contains(overlay)||!currentUser||currentUser.id!==manager.id)return;
  if(!Array.isArray(result.data))throw new Error('The department query returned an unexpected result.');
  const departments=result.data.slice();
  const currentDepartmentId=profile.department_id==null?'':String(profile.department_id);
  if(currentDepartmentId&&!departments.some(item=>String(item.id)===currentDepartmentId)){
   departments.unshift({id:profile.department_id,name:accountDepartment(profile)||'Current department'});
  }
  const departmentOptions=[`<option value="">No department</option>`].concat(departments.map(item=>
   `<option value="${esc(item.id)}" ${String(item.id)===currentDepartmentId?'selected':''}>${esc(item.name||'Unnamed department')}</option>`
  )).join('');
  const roleOptions=(ACCOUNT_ROLES.indexOf(profile.role)===-1?`<option value="${esc(profile.role)}" selected>${esc(profile.role||'Unverified role')}</option>`:'')+
   ACCOUNT_ROLES.map(role=>`<option value="${role}" ${profile.role===role?'selected':''}>${ACCOUNT_ROLE_LABELS[role]}</option>`).join('');
  const statusOptions=(ACCOUNT_STATUSES.indexOf(profile.status)===-1?`<option value="${esc(profile.status)}" selected>${esc(profile.status||'Unverified status')}</option>`:'')+
   ACCOUNT_STATUSES.map(value=>`<option value="${value}" ${profile.status===value?'selected':''}>${ACCOUNT_STATUS_LABELS[value]}</option>`).join('');
  const fullName=accountFullName(profile);
  const displayName=fullName||'Unnamed account';
  const fieldClass=IN+' mt-1 block w-full border-slate-300 bg-white text-slate-900 focus:border-thryve-600 focus:outline-none focus:ring-2 focus:ring-thryve-600/30';
  overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="accountEditTitle" class="${CARD} account-edit-dialog max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto border-slate-300 p-5 shadow-2xl ring-1 ring-black/10 sm:max-h-[calc(100vh-3rem)] sm:p-6"><div class="border-b border-slate-200 pb-4"><h2 id="accountEditTitle" class="text-base font-bold text-slate-900">Edit Account: ${esc(displayName)}</h2><p class="mt-1 text-xs text-slate-600">Update the selected personnel profile and account settings.</p></div><form id="accountEditForm" class="account-edit-form mt-5 space-y-4"><label class="block text-xs font-semibold text-slate-700">Full name<input name="assigned_full_name" type="text" class="${fieldClass}" value="${esc(fullName)}" required></label><label class="block text-xs font-semibold text-slate-700">Email<input name="assigned_email" type="email" class="${fieldClass}" value="${esc(profile.email||'')}" required></label><label class="block text-xs font-semibold text-slate-700">Role<select name="assigned_role" class="${fieldClass}" required>${roleOptions}</select></label><label class="block text-xs font-semibold text-slate-700">Status<select name="assigned_status" class="${fieldClass}" required>${statusOptions}</select></label><label class="block text-xs font-semibold text-slate-700">Department<select name="assigned_department_id" class="${fieldClass}">${departmentOptions}</select></label><label class="block text-xs font-semibold text-slate-700">Position<input name="assigned_position" type="text" class="${fieldClass}" value="${esc(profile.position==null?'':profile.position)}"></label><div id="accountEditFeedback"></div><div class="account-edit-actions flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4"><button type="submit" class="${BT} account-edit-save px-4 py-2" ${accountMutationPending?'disabled':''}>Save changes</button><button type="button" id="accountEditCancelBottom" class="${GH} account-edit-cancel px-4 py-2">Cancel</button></div></form></section>`;
  $('accountEditCancelBottom').onclick=cancel;
  overlay.querySelector('select').focus();
  const form=$('accountEditForm');
  form.onsubmit=async event=>{
   event.preventDefault();
   if(accountMutationPending)return;
   const current=accountManager();
   if(!current||current.id!==manager.id)return liveMasterlist(b,nav);
   const values=new FormData(form);
   const assignedRole=values.get('assigned_role'),assignedStatus=values.get('assigned_status');
   const departmentValue=String(values.get('assigned_department_id')||'');
   const positionValue=String(values.get('assigned_position')||'');
   const fullNameValue=String(values.get('assigned_full_name')||'').trim();
   const emailValue=String(values.get('assigned_email')||'').trim();
   if(!fullNameValue||!emailValue||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)){
    $('accountEditFeedback').innerHTML=accountFeedback('Enter a full name and valid email address.','error');return;
   }
   if(ACCOUNT_ROLES.indexOf(assignedRole)===-1||ACCOUNT_STATUSES.indexOf(assignedStatus)===-1){
    $('accountEditFeedback').innerHTML=accountFeedback('Choose a supported role and account status.','error');return;
   }
   const validDepartmentIds=departments.map(item=>String(item.id));
   if(departmentValue&&validDepartmentIds.indexOf(departmentValue)===-1){
    $('accountEditFeedback').innerHTML=accountFeedback('Choose a department from the available options.','error');return;
   }
   const assignedDepartmentId=departmentValue===currentDepartmentId
    ?(profile.department_id==null?null:profile.department_id):(departmentValue||null);
   const originalPosition=profile.position==null?'':String(profile.position);
   const assignedPosition=positionValue===originalPosition
    ?(profile.position==null?null:profile.position):(positionValue.trim()||null);
   if(!window.confirm('Save account changes for '+(profile.full_name||profile.email||'this account')+'?'))return;
   accountMutationPending=true;
   const submit=form.querySelector('button[type="submit"]');
   if(submit)submit.disabled=true;
   $('accountEditCancelBottom').disabled=true;
   $('accountEditFeedback').innerHTML=accountFeedback('Saving account changes...','success');
   try{
    if(!window.MTDataService||typeof window.MTDataService.accountManagement!=='function')throw new Error('The account-management service is unavailable.');
    await window.MTDataService.accountManagement({
     action:'update-profile',
     target_profile_id:profile.id,
     full_name:fullNameValue,
     email:emailValue,
     role:assignedRole,
     status:assignedStatus,
     department_id:assignedDepartmentId,
     position:assignedPosition
    });
    accountMutationPending=false;
    cancel();
    const activeManager=accountManager();
    if(!activeManager||activeManager.id!==manager.id)return;
    await liveMasterlist(b,nav,{notice:'Account changes saved successfully.'});
   }catch(error){
    accountMutationPending=false;
    const activeManager=accountManager();
    if(!activeManager||activeManager.id!==manager.id)return;
    const feedback=$('accountEditFeedback');
    if(feedback)feedback.innerHTML=accountFeedback('Could not save account changes: '+(error&&error.message?error.message:'Please try again.'),'error');
    if(submit)submit.disabled=false;
    if(open)$('accountEditCancelBottom').disabled=false;
   }
  };
 }catch(error){
  const currentUser=accountManager();
  if(!open||!b.contains(overlay)||!currentUser||currentUser.id!==manager.id)return;
  const message=error&&error.message?error.message:'Unable to load department options.';
  overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="accountEditTitle" class="${CARD} account-edit-dialog w-full max-w-xl border-slate-300 p-5 shadow-2xl ring-1 ring-black/10 sm:p-6"><h2 id="accountEditTitle" class="font-bold text-base text-slate-900">Edit Account</h2>${accountFeedback('Could not load departments: '+message,'error')}<div class="mt-4 flex flex-wrap gap-2"><button id="accountEditCancel" class="${GH} account-edit-cancel px-4 py-2">Cancel</button><button id="accountDepartmentRetry" class="${BT} account-edit-save px-4 py-2">Retry</button></div></section>`;
  $('accountEditCancel').onclick=cancel;
  $('accountEditCancel').focus();
  $('accountDepartmentRetry').onclick=()=>{cancel();loadAccountEditor(b,nav,profile,trigger);};
 }
}
async function loadAccountCreator(b,nav,trigger){
 const manager=accountManager();
 if(!manager||accountMutationPending)return;
 const overlay=document.createElement('div');
 overlay.className='fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4';
 overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="accountCreateTitle" class="${CARD} w-full max-w-lg max-h-[90vh] overflow-y-auto"><h2 id="accountCreateTitle" class="font-bold text-sm">Create Account</h2><p class="mt-3 text-xs text-slate-500" role="status">Loading department options...</p><button id="accountCreateCancel" class="${GH} mt-3">Cancel</button></section>`;
 b.appendChild(overlay);
 let open=true;
 const cancel=()=>{open=false;overlay.remove();if(trigger&&trigger.isConnected)trigger.focus();};
 try{
  const result=await window.MTDataService.select('departments',{columns:'id,name',order:{column:'name',ascending:true}});
  const current=accountManager();
  if(!open||!b.contains(overlay)||!current||current.id!==manager.id)return;
  if(!Array.isArray(result.data))throw new Error('The department query returned an unexpected result.');
  const departmentOptions=result.data.map(item=>`<option value="${esc(item.id)}">${esc(item.name||'Unnamed department')}</option>`).join('');
  overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="accountCreateTitle" class="${CARD} w-full max-w-lg max-h-[90vh] overflow-y-auto"><h2 id="accountCreateTitle" class="font-bold text-sm">Create Account</h2><form id="accountCreateForm" class="mt-4 space-y-3"><label class="block text-xs font-semibold text-slate-600">Full name<input name="full_name" type="text" class="${IN} mt-1 block w-full" required></label><label class="block text-xs font-semibold text-slate-600">Email<input name="email" type="email" class="${IN} mt-1 block w-full" required></label><label class="block text-xs font-semibold text-slate-600">Temporary password<input name="password" type="password" minlength="8" class="${IN} mt-1 block w-full" required></label><div class="grid sm:grid-cols-2 gap-3"><label class="block text-xs font-semibold text-slate-600">Role<select name="role" class="${IN} mt-1 block w-full" required>${ACCOUNT_ROLES.map(role=>`<option value="${role}">${ACCOUNT_ROLE_LABELS[role]}</option>`).join('')}</select></label><label class="block text-xs font-semibold text-slate-600">Initial status<select name="status" class="${IN} mt-1 block w-full" required><option value="pending">Pending</option><option value="active">Active</option></select></label></div><label class="block text-xs font-semibold text-slate-600">Department<select name="department_id" class="${IN} mt-1 block w-full"><option value="">No department</option>${departmentOptions}</select></label><label class="block text-xs font-semibold text-slate-600">Position<input name="position" type="text" class="${IN} mt-1 block w-full"></label><div id="accountCreateFeedback"></div><div class="flex gap-2"><button type="submit" class="${BT} create-action">Create account</button><button type="button" id="accountCreateCancelBottom" class="${GH}">Cancel</button></div></form></section>`;
  $('accountCreateCancelBottom').onclick=cancel;
  overlay.querySelector('input').focus();
  const form=$('accountCreateForm');
  form.onsubmit=async event=>{
   event.preventDefault();
   if(accountMutationPending)return;
   const values=new FormData(form);
   const fullName=String(values.get('full_name')||'').trim();
   const email=String(values.get('email')||'').trim();
   const password=String(values.get('password')||'');
   if(!fullName||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8){
    $('accountCreateFeedback').innerHTML=accountFeedback('Enter a name, valid email and password of at least 8 characters.','error');return;
   }
   if(!window.confirm('Create this Supabase authentication account and linked personnel profile?'))return;
   accountMutationPending=true;
   const submit=form.querySelector('button[type="submit"]');
   if(submit)submit.disabled=true;
   $('accountCreateCancelBottom').disabled=true;
   $('accountCreateFeedback').innerHTML=accountFeedback('Creating authentication account and personnel profile...','success');
   try{
    await window.MTDataService.accountManagement({
     action:'create',
     full_name:fullName,
     email,
     password,
     role:String(values.get('role')||''),
     status:String(values.get('status')||'pending'),
     department_id:String(values.get('department_id')||'')||null,
     position:String(values.get('position')||'').trim()||null
    });
    accountMutationPending=false;
    cancel();
    await liveMasterlist(b,nav,{notice:'Account and personnel profile created successfully.'});
   }catch(error){
    accountMutationPending=false;
    const feedback=$('accountCreateFeedback');
    if(feedback)feedback.innerHTML=accountFeedback('Could not create account: '+(error&&error.message?error.message:'Please try again.'),'error');
    if(submit)submit.disabled=false;
    $('accountCreateCancelBottom').disabled=false;
   }
  };
 }catch(error){
  if(!open||!b.contains(overlay))return;
  overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="accountCreateTitle" class="${CARD} w-full max-w-lg"><h2 id="accountCreateTitle" class="font-bold text-sm">Create Account</h2>${accountFeedback('Could not load departments: '+(error&&error.message?error.message:'Please try again.'),'error')}<button id="accountCreateCancel" class="${GH} mt-3">Cancel</button></section>`;
  $('accountCreateCancel').onclick=cancel;
 }
}
async function setAccountStatus(b,nav,profile,status,trigger){
 const manager=accountManager();
 if(!manager||accountMutationPending||['pending','active','suspended','inactive'].indexOf(status)===-1)return;
 const labels={pending:'set pending',active:'activate',suspended:'suspend',inactive:'deactivate'};
 if(!window.confirm('Confirm '+labels[status]+': '+(profile.full_name||profile.email||'this account')+'?'))return;
 accountMutationPending=true;
 if(trigger)trigger.disabled=true;
 try{
  if(!window.MTDataService||typeof window.MTDataService.accountManagement!=='function')throw new Error('The account-management service is unavailable.');
  await window.MTDataService.accountManagement({action:'set-status',target_profile_id:profile.id,status});
  accountMutationPending=false;
  await liveMasterlist(b,nav,{selectedId:profile.id,notice:'Account status changed to '+ACCOUNT_STATUS_LABELS[status]+'.'});
 }catch(error){
  accountMutationPending=false;
  if(trigger)trigger.disabled=false;
  if(window.alert)window.alert('Could not change account status: '+(error&&error.message?error.message:'Please try again.'));
 }
}
async function activateOjtAccount(b,nav,profile,trigger){
 const manager=accountManager();
 if(!manager||accountMutationPending||profile.role!=='intern'||profile.status!=='pending')return;
 if(!window.confirm('Activate this pending Intern account if it meets the OJT eligibility requirements?'))return;
 accountMutationPending=true;
 const button=trigger||$('activateOjtAccount');
 if(button)button.disabled=true;
 const feedback=$('accountFeedback');
 if(feedback)feedback.outerHTML=accountFeedback('Checking OJT eligibility and activating account...','success');
 else if(button)button.insertAdjacentHTML('afterend',accountFeedback('Checking OJT eligibility and activating account...','success'));
 try{
  if(!window.MTDataService)throw new Error('The account-management service is unavailable.');
  if(typeof window.MTDataService.accountManagement==='function'){
   await window.MTDataService.accountManagement({action:'set-status',target_profile_id:profile.id,status:'active'});
  }else if(typeof window.MTDataService.rpc==='function'){
   await window.MTDataService.rpc('activate_ojt_intern_account',{target_profile_id:profile.id});
  }else{
   throw new Error('The account-management service is unavailable.');
  }
  accountMutationPending=false;
  await liveMasterlist(b,nav,{selectedId:profile.id,notice:'OJT intern account activation completed.'});
 }catch(error){
  accountMutationPending=false;
  const current=accountManager();
  if(!current||current.id!==manager.id)return;
  const message=error&&error.message?error.message:'The OJT intern account could not be activated.';
  const existing=$('accountFeedback');
  if(existing)existing.outerHTML=accountFeedback('Could not activate this account: '+message,'error');
  else if(button)button.insertAdjacentHTML('afterend',accountFeedback('Could not activate this account: '+message,'error'));
  if(button)button.disabled=false;
 }
}
async function liveMasterlist(b,nav,refresh){
 const sequence=++accountLoadSequence;
 liveAccountHost=b;
 const user=window.MTAuth&&window.MTAuth.getUser();
 const shell=content=>{b.innerHTML=head('Account Management','Registered profiles. Account changes are managed through authorized workflows.')+nav+`<div class="${CARD}">${content}</div>`};
 if(!user){shell('<p class="text-xs text-rose-700">Sign in with an active account to view profiles.</p>');return}
 if(ACCOUNT_VIEW_ROLES.indexOf(user.role)===-1){shell('<p class="text-xs text-rose-700">HR access is required to view account profiles.</p>');return}
 liveAccountOwner=user.id;
 shell('<p class="text-xs text-slate-500" role="status">Loading registered profiles...</p>');
 let profiles;
 let accountLoadStage='registered profiles';
 try{
  if(!window.MTDataService||typeof window.MTDataService.select!=='function')throw new Error('The centralized profile service is unavailable.');
  const result=await window.MTDataService.select('profiles',{
   columns:'id,email,full_name,role,status,department_id,position,created_at,updated_at,departments(name)',
   order:{column:'full_name',ascending:true}
  });
  if(sequence!==accountLoadSequence)return;
  const currentUser=window.MTAuth&&window.MTAuth.getUser();
  if(!currentUser||currentUser.id!==user.id||ACCOUNT_VIEW_ROLES.indexOf(currentUser.role)===-1){
   b.innerHTML='';liveAccountOwner=null;return;
  }
  if(!Array.isArray(result.data))throw new Error('The profile query returned an unexpected result.');
  profiles=result.data;
  const missingNameProfileIds=profiles.filter(profile=>!accountFullName(profile)).map(profile=>profile.id).filter(Boolean);
  if(missingNameProfileIds.length){
   accountLoadStage='linked personnel names';
   const personnelResult=await window.MTDataService.select('personnel',{
    columns:'id,profile_id,details',
    filters:[{column:'profile_id',operator:'in',value:missingNameProfileIds}],
    order:{column:'id',ascending:true}
   });
   if(sequence!==accountLoadSequence)return;
   const currentUser=window.MTAuth&&window.MTAuth.getUser();
   if(!currentUser||currentUser.id!==user.id||ACCOUNT_VIEW_ROLES.indexOf(currentUser.role)===-1){
    b.innerHTML='';liveAccountOwner=null;return;
   }
   if(!Array.isArray(personnelResult.data))throw new Error('The personnel name query returned an unexpected result.');
   const namesByProfile=new Map();
   personnelResult.data.forEach(row=>{
    const profileId=row&&row.profile_id!=null?String(row.profile_id):'';
    const details=row&&row.details&&typeof row.details==='object'?row.details:{};
    const name=typeof details.full_name==='string'?details.full_name.trim():'';
    if(!profileId||!name)return;
    if(!namesByProfile.has(profileId))namesByProfile.set(profileId,new Set());
    namesByProfile.get(profileId).add(name);
   });
   profiles=profiles.map(profile=>{
    const names=namesByProfile.get(String(profile.id));
    return names&&names.size===1?Object.assign({},profile,{personnel_full_name:Array.from(names)[0]}):profile;
   });
  }
 }catch(error){
  if(sequence!==accountLoadSequence)return;
  const currentUser=window.MTAuth&&window.MTAuth.getUser();
  if(!currentUser||currentUser.id!==user.id||ACCOUNT_VIEW_ROLES.indexOf(currentUser.role)===-1)return;
  const message=error&&error.message?error.message:'Unable to load Account Management data.';
   const savedNotice=refresh&&refresh.notice?`<p class="text-xs text-emerald-700" role="status">${esc(refresh.notice)}</p><p class="text-xs text-rose-700 mt-2" role="alert">Could not refresh ${accountLoadStage}: ${esc(message)}</p>`:`<p class="text-xs text-rose-700" role="alert">Could not load ${accountLoadStage}: ${esc(message)}</p>`;
   shell(`${savedNotice}<button id="accountRetry" class="${BT} mt-3">Retry</button>`);
   $('accountRetry').onclick=()=>liveMasterlist(b,nav,refresh);
  return;
 }
  if(refresh&&refresh.selectedId){
   const selected=profiles.find(item=>item.id===refresh.selectedId);
   if(selected)return liveAccountProfile(b,nav,selected,refresh.notice);
 }
 const manager=!!accountManager();
 const render=term=>{
  const q=String(term||'').trim().toLowerCase();
  const filtered=profiles.filter(p=>[accountFullName(p),p.email,accountDepartment(p),p.position,p.role,p.status].join(' ').toLowerCase().includes(q));
  if(!profiles.length)return '<p class="py-3 text-xs text-slate-500">No registered profiles found.</p>';
  if(!filtered.length)return '<p class="py-3 text-xs text-slate-500">No registered profiles match this search.</p>';
  const rows=filtered.map(p=>{
   const lifecycle=manager?(
    p.status==='active'
     ?`<button data-suspend-account-id="${esc(p.id)}" class="${GH}" ${accountMutationPending?'disabled':''}>Suspend</button><button data-deactivate-account-id="${esc(p.id)}" class="${GH}" ${accountMutationPending?'disabled':''}>Deactivate</button>`
     :p.status==='inactive'||p.status==='suspended'
      ?`<button data-reactivate-account-id="${esc(p.id)}" class="${GH}" ${accountMutationPending?'disabled':''}>Reactivate</button>`
      :p.status==='pending'&&p.role==='intern'
       ?`<button data-activate-account-id="${esc(p.id)}" class="${GH}" ${accountMutationPending?'disabled':''}>Activate</button>`
       :''
   ):`<button data-view-account-id="${esc(p.id)}" class="${GH}">View</button>`;
   return `<tr class="border-t border-slate-100"><td class="py-2 font-semibold">${esc(accountFullName(p)||'Unnamed account')}</td><td>${esc(p.email||'—')}</td><td>${esc(ACCOUNT_ROLE_LABELS[p.role]||p.role||'Unverified')}</td><td>${esc(accountDepartment(p)||'—')}</td><td>${esc(p.position||'—')}</td><td><span class="rounded-full px-2 py-0.5 text-[10px] font-bold ${accountStatusClass(p.status)}">${esc(ACCOUNT_STATUS_LABELS[p.status]||'Unverified')}</span></td><td class="whitespace-nowrap py-2"><div class="flex flex-wrap gap-1.5">${manager?`<button data-edit-account-id="${esc(p.id)}" class="${BT} account-edit-button" ${accountMutationPending?'disabled':''}>Edit</button>${lifecycle}`:lifecycle}</div></td></tr>`;
  }).join('');
  return `<div class="overflow-x-auto"><table class="w-full text-xs text-left"><thead><tr class="text-slate-500"><th class="py-2">Name</th><th>Email</th><th>Role</th><th>Department</th><th>Position</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div>`;
 };
 b.innerHTML=head('Account Management','Registered profiles. Account changes are managed through authorized workflows.')+nav+
  (refresh&&refresh.notice?accountFeedback(refresh.notice,'success'):'')+
 `<div class="${CARD}">${manager?'<div class="mb-3"><button id="createAccountButton" class="'+BT+' create-action">Create Account</button></div>':''}<input id="mlQ" placeholder="Search name, email, department, position or status" class="${IN} w-full max-w-sm mb-3"><p class="mb-3 text-[11px] text-slate-500">${manager?'Create and edit personnel accounts without leaving the masterlist.':'View authorized personal details and profile requirements.'}</p><div id="mlT" class="overflow-x-auto">${render('')}</div></div>`;
 $('mlQ').oninput=()=>{$('mlT').innerHTML=render($('mlQ').value)};
 b.onclick=async e=>{const t=e.target.closest('button');if(!t)return;if(t.id==='createAccountButton'){if(accountManager())return loadAccountCreator(b,nav,t);return}if(t.dataset.sub){hrSub=t.dataset.sub;hrUI();return}if(t.dataset.editAccountId){const profile=profiles.find(p=>p.id===t.dataset.editAccountId);if(profile&&accountManager()&&!accountMutationPending)return loadAccountEditor(b,nav,profile,t);return}if(t.dataset.activateAccountId){const profile=profiles.find(p=>p.id===t.dataset.activateAccountId);if(profile&&accountManager())return activateOjtAccount(b,nav,profile,t);return}if(t.dataset.suspendAccountId){const profile=profiles.find(p=>p.id===t.dataset.suspendAccountId);if(profile&&accountManager())return setAccountStatus(b,nav,profile,'suspended',t);return}if(t.dataset.deactivateAccountId){const profile=profiles.find(p=>p.id===t.dataset.deactivateAccountId);if(profile&&accountManager())return setAccountStatus(b,nav,profile,'inactive',t);return}if(t.dataset.reactivateAccountId){const profile=profiles.find(p=>p.id===t.dataset.reactivateAccountId);if(profile&&accountManager())return setAccountStatus(b,nav,profile,'active',t);return}if(t.dataset.viewAccountId){const profile=profiles.find(p=>p.id===t.dataset.viewAccountId);if(profile&&accountViewer()&&!accountMutationPending)return liveAccountProfile(b,nav,profile)}};
}
async function mlUI(b,nav){
 if(window.MTAuth&&window.MTAuth.providerName()==='demo')return mlDemoUI(b,nav);
 return liveMasterlist(b,nav);
}
async function profile(id,back){pfBack=back;const b=cont(),P=(await people(p=>p.id===id))[0]||{},k=P.role==='intern'||P.role==='intern_admin'?'intern':'emp',D=M().DEF[k];let det={},rq=[],rp=[],rs=[],url='';
 const inf=(await INF.list()).filter(x=>x.user_id===id);
 if(S()){const s=S();det=((await s.from('profile_private').select('details').eq('user_id',id).maybeSingle()).data||{}).details||{};rq=(await s.from('requirements').select('*').eq('user_id',id)).data||[];rp=(await s.from('daily_reports').select('*').eq('user_id',id).order('created_at',{ascending:false}).limit(10)).data||[];rs=(await DL.list('request')).filter(r=>r.owner===id);const ph=rq.find(r=>r.doc_type==='profile_photo');if(ph){const {data}=await s.storage.from('requirements').createSignedUrl(ph.file_path,300);url=data?data.signedUrl:''}}
 else{det={birthdate:'2000-01-01',age:26,contact_no:'09•• ••• ••••',address:'Sample address (demo)'};rp=[{day:today(),type:'SOD',body:'Sample report (demo).',similarity:.2}]}
 const net=inf.reduce((s,x)=>s+x.points,0),ini=esc((P.full_name||'?').split(' ').map(w=>w[0]).join('').slice(0,2));
 b.onclick=async e=>{const t=e.target.closest('button');if(!t)return;if(t.id==='pfBack')return pfBack&&pfBack();if(t.dataset.p){const {data}=await S().storage.from('requirements').createSignedUrl(t.dataset.p,120);if(data)window.open(data.signedUrl,'_blank')}if(t.id==='pfM'){const r=V('pmR').trim(),n=Math.abs(+V('pmN')||0);if(!r||!n)return alert('Enter points and reason.');await INF.add(id,V('pmK'),n,r);profile(id,pfBack)}};
 b.innerHTML=`<button id="pfBack" class="${GH}">← Back</button><div class="grid md:grid-cols-3 gap-4"><div class="${CARD}"><div class="flex items-center gap-3 mb-3">${url?`<img src="${url}" style="width:72px;height:72px;border-radius:50%;object-fit:cover">`:`<div style="width:72px;height:72px;border-radius:50%;background:var(--acc);color:var(--onacc);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:22px">${ini}</div>`}<div><p class="font-bold text-slate-900">${esc(P.full_name)}</p><p class="text-xs text-slate-500">${esc(P.position||'')} · ${esc(P.dept||'')}</p></div></div><dl class="grid grid-cols-2 gap-y-1 text-xs">${[['Role',RL[P.role]],['Email',P.email],['Birthdate',det.birthdate],['Age',det.age],['Contact',det.contact_no],['Address',det.address],['Emergency',[det.emergency_name,det.emergency_rel,det.emergency_no].filter(Boolean).join(' · ')],['Payroll',det.payout_method?det.payout_method+' '+det.payout_no:'']].map(x=>`<dt class="text-slate-500">${x[0]}</dt><dd class="font-semibold text-slate-800 break-words">${esc(x[1]||'—')}</dd>`).join('')}</dl></div>
 <div class="${CARD} md:col-span-2"><h3 class="font-bold text-sm text-slate-800 mb-2">Requirements</h3>${D.docs.map(d=>{const r=rq.find(x=>x.doc_type===d[0]);return `<div class="flex items-center gap-2 py-1.5 border-b border-slate-100 text-xs"><b class="flex-1 text-slate-800">${d[1]}${d[2]?' *':''}</b><span class="text-slate-500">${r?'✓ '+esc(r.file_name)+' · '+r.status:'Missing'}</span>${r?`<button data-p="${esc(r.file_path)}" class="${GH}">View</button>`:''}</div>`}).join('')}</div></div>
 <div class="grid md:grid-cols-2 gap-4"><div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Reports</h3>${rp.map(r=>`<details class="py-1 border-b border-slate-100 text-xs"><summary class="cursor-pointer">${r.day} · ${r.type}${r.similarity>=.8?` <span class="text-rose-600 font-bold">⚠ ${Math.round(r.similarity*100)}% similar</span>`:''}</summary><p class="text-slate-600 mt-1">${esc(r.body)}</p></details>`).join('')||'<p class="text-xs text-slate-500">No reports.</p>'}</div>
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Merits and Demerits <span class="text-xs font-normal text-slate-500">net ${net>0?'+':''}${net}</span></h3>${inf.map(x=>`<div class="py-1 border-b border-slate-100 text-xs"><b>${x.points>0?'+':''}${x.points}</b> · ${x.kind} · ${esc(x.reason)} <span class="text-slate-500">(${(x.created_at||'').slice(0,10)})</span></div>`).join('')||'<p class="text-xs text-slate-500">No records.</p>'}${canEdit()?`<div class="flex flex-wrap gap-2 mt-3">${sel('pmK',['Merit','Demerit'])}<input id="pmN" type="number" min="1" value="1" class="${IN} w-16"><input id="pmR" placeholder="Reason" class="${IN} flex-1"><button id="pfM" class="${BT}">File</button></div>`:''}</div></div>
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Requests</h3>${rs.map(r=>`<div class="py-1 border-b border-slate-100 text-xs"><b>${esc(r.data.type)}</b> · ${esc(r.data.status)} <span class="text-slate-500">(${r.created_at.slice(0,10)})</span></div>`).join('')||'<p class="text-xs text-slate-500">No requests recorded.</p>'}</div>`}
/* ---------- Live Operations ---------- */
const ATT=['Present','Late','Absent','Leave','Off'];
async function liveUI(){cur='liveops';const b=cont();initRT();const P=await people(p=>p.dept==='Live Operations'&&p.role==='employee'),L=(await DL.list('live')).filter(r=>r.data.day===today()),inf=(await INF.list()).filter(x=>P.find(p=>p.id===x.user_id)),ed=canEdit();
 const row=id=>(L.find(r=>r.subject===id)||{data:{att:'—',hours:0,gmv:0}}),tot=P.reduce((s,p)=>({h:s.h+(+row(p.id).data.hours||0),g:s.g+(+row(p.id).data.gmv||0)}),{h:0,g:0}),ad=P.length?Math.round(P.filter(p=>['Present','Late'].includes(row(p.id).data.att)).length/P.length*100):0;
 const k=(a,v)=>`<div class="p-4 bg-white rounded-xl border border-slate-200"><p class="text-[11px] text-slate-500 font-semibold uppercase">${a}</p><p class="text-2xl font-black text-slate-800 mt-1">${v}</p></div>`;
 b.innerHTML=head('Live Operations','Attendance, live hours, GMV and merits. Updates in real time.',`<span class="text-xs bg-white/15 rounded-full px-3 py-1">${ed?'You can edit':'View only'}</span>`)+`<div class="grid grid-cols-2 lg:grid-cols-4 gap-4">${k('Shift adherence',ad+'%')}${k('Live hours today',tot.h.toFixed(1))}${k('GMV today','₱'+tot.g.toLocaleString())}${k('GMV / hour',tot.h?'₱'+Math.round(tot.g/tot.h).toLocaleString():'—')}</div>
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Today · ${today()}</h3><div class="overflow-x-auto"><table class="w-full text-xs text-left"><tr class="text-slate-500"><th class="py-2">Employee</th><th>Attendance</th><th>Live hours</th><th>GMV (₱)</th><th>Merit pts</th></tr>${P.map(p=>{const d=row(p.id).data,net=inf.filter(x=>x.user_id===p.id).reduce((s,x)=>s+x.points,0);return `<tr class="border-t border-slate-100" data-row="${p.id}"><td class="py-2"><button data-pf="${p.id}" class="font-bold text-thryve-700 underline">${esc(p.full_name)}</button></td><td>${ed?`<select data-f class="${IN}">${['—'].concat(ATT).map(a=>`<option ${a===d.att?'selected':''}>${a}</option>`).join('')}</select>`:d.att}</td><td>${ed?`<input data-f data-h type="number" min="0" step="0.5" value="${d.hours||0}" class="${IN} w-24">`:d.hours}</td><td>${ed?`<input data-f data-g type="number" min="0" value="${d.gmv||0}" class="${IN} w-28">`:d.gmv}</td><td>${net>0?'+':''}${net}</td></tr>`}).join('')||'<tr><td class="py-2 text-slate-500">No Live Operations staff yet.</td></tr>'}</table></div></div>
 ${ed?`<div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">File Merit / Demerit</h3><div class="flex flex-wrap gap-2"><select id="lmP" class="${IN}">${P.map(p=>`<option value="${p.id}">${esc(p.full_name)}</option>`).join('')}</select>${sel('lmK',['Merit','Demerit'])}<input id="lmN" type="number" min="1" value="1" class="${IN} w-16"><input id="lmR" placeholder="Reason" class="${IN} flex-1"><button id="lmG" class="${BT}">File</button></div></div>`:''}
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Merit & Demerit log</h3>${inf.slice(0,10).map(x=>`<div class="py-1 border-b border-slate-100 text-xs"><b>${esc((P.find(p=>p.id===x.user_id)||{}).full_name)}</b> · ${x.points>0?'+':''}${x.points} ${x.kind} · ${esc(x.reason)} <span class="text-slate-500">(${(x.created_at||'').slice(0,10)})</span></div>`).join('')||'<p class="text-xs text-slate-500">No records.</p>'}</div>`;
 b.onclick=e=>{const t=e.target.closest('[data-pf]');if(t)profile(t.dataset.pf,()=>liveUI());if(e.target.id==='lmG'){const r=V('lmR').trim(),n=Math.abs(+V('lmN')||0);if(!r||!n||!V('lmP'))return alert('Choose a person, points and reason.');INF.add(V('lmP'),V('lmK'),n,r).then(liveUI)}};
 b.querySelectorAll('tr[data-row]').forEach(tr=>tr.querySelectorAll('[data-f]').forEach(i=>i.onchange=async()=>{const id=tr.dataset.row,d={day:today(),att:tr.querySelector('select').value,hours:+tr.querySelector('[data-h]').value||0,gmv:+tr.querySelector('[data-g]').value||0},ex=L.find(r=>r.subject===id);if(ex)await DL.upd(ex.id,d);else{const n=await DL.add('live',d,id);if(n)L.push(n)}}))}
/* ---------- Creatives ---------- */
const ACC=['TikTok Account 1','TikTok Account 2','Shopee Feed','FB Reels','IG Reels'],ST=['Planned','In progress','Done','Posted'];let acc='All';
const loc8=iso=>iso?new Date(iso).toLocaleString('sv-SE',{timeZone:'Asia/Manila'}).replace(' ','T').slice(0,16):'';
async function creUI(){cur='creatives';const b=cont();initRT();const I=(await DL.list('creative')).map(r=>({...r.data,id:r.id})),tb=M().LS.get('mt_tb',10),tv=M().LS.get('mt_tv',6),dn=t=>I.filter(i=>i.type===t&&['Done','Posted'].includes(i.status)&&isToday(i.finished_at)).length,v=acc==='All'?I:I.filter(i=>i.account===acc);
 const bar=(a,c,t)=>`<div class="${CARD}"><div class="flex justify-between"><div><p class="font-bold text-sm text-slate-900">${a}</p></div><b class="text-lg" style="color:var(--acc2)">${c} / ${t}</b></div><div class="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden mt-3"><div style="width:${Math.min(100,t?c/t*100:0)}%;background:var(--acc)" class="h-full"></div></div></div>`;
 b.innerHTML=head('Creatives & Digital Content','Click an account to see when work was finished, scheduled and posted.')+`<div class="grid md:grid-cols-2 gap-4">${bar('Banners finished today · goal <input id="tB" type="number" value="'+tb+'" class="border rounded w-14 px-1">',dn('Banner'),tb)}${bar('Videos finished today · goal <input id="tV" type="number" value="'+tv+'" class="border rounded w-14 px-1">',dn('Video'),tv)}</div>
 <div class="grid grid-cols-2 md:grid-cols-5 gap-3">${['All'].concat(ACC).map(a=>{const m=a==='All'?I:I.filter(i=>i.account===a);return `<button data-acc="${a}" class="rounded-xl border p-3 text-center bg-white" style="${acc===a?'border:2px solid var(--acc)':'border-color:var(--line)'}"><p class="text-xs font-bold text-slate-800">${a}</p><p class="text-lg font-black text-slate-900">${m.filter(i=>i.status==='Posted'&&isToday(i.posted_at)).length} <span class="text-[10px] font-normal text-slate-500">posted today</span></p><p class="text-[10px] text-slate-500">${m.filter(i=>i.status!=='Posted'&&i.scheduled_for).length} scheduled · ${m.filter(i=>['Planned','In progress'].includes(i.status)).length} in work</p></button>`}).join('')}</div>
 <div class="${CARD}"><div class="flex flex-wrap gap-2 mb-3"><input id="cT" placeholder="Title / description" class="${IN} flex-1 min-w-[180px]"><select id="cA" class="${IN}">${ACC.map(a=>`<option ${a===acc?'selected':''}>${a}</option>`).join('')}</select>${sel('cY',['Banner','Video'])}<input id="cS" type="datetime-local" class="${IN}" title="Scheduled post"><button id="cAdd" class="${BT}">Add</button></div><div class="overflow-x-auto"><table class="w-full text-xs text-left"><tr class="text-slate-500"><th class="py-2">Title</th><th>Account</th><th>Type</th><th>Status</th><th>Finished</th><th>Scheduled to post</th><th>Posted</th><th></th></tr>${v.slice().reverse().map(i=>`<tr class="border-t border-slate-100" data-it="${i.id}"><td class="py-2 font-bold break-words">${esc(i.title)}</td><td>${esc(i.account)}</td><td>${i.type}</td><td><select data-st class="${IN}">${ST.map(s=>`<option ${s===i.status?'selected':''}>${s}</option>`).join('')}</select></td><td>${fmt(i.finished_at)}</td><td><input data-sc type="datetime-local" value="${loc8(i.scheduled_for)}" class="${IN}"></td><td>${fmt(i.posted_at)}</td><td><button data-del="${i.id}" class="text-rose-500">✕</button></td></tr>`).join('')||'<tr><td class="py-2 text-slate-500">Nothing here yet.</td></tr>'}</table></div></div>`;
 $('tB').onchange=e=>{M().LS.set('mt_tb',+e.target.value||0);creUI()};$('tV').onchange=e=>{M().LS.set('mt_tv',+e.target.value||0);creUI()};
 b.onclick=async e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.acc){acc=t.dataset.acc;creUI()}if(t.dataset.del&&confirm('Delete this item?')){await DL.del(t.dataset.del);creUI()}
  if(t.id==='cAdd'){if(!V('cT').trim())return alert('Enter a title.');await DL.add('creative',{title:V('cT').trim(),account:V('cA'),type:V('cY'),status:'Planned',scheduled_for:V('cS')?new Date(V('cS')+':00+08:00').toISOString():null});creUI()}};
 b.querySelectorAll('tr[data-it]').forEach(tr=>{const i=I.find(x=>x.id===tr.dataset.it),{id,...d}=i;tr.querySelector('[data-st]').onchange=async e=>{const s=e.target.value;d.status=s;if(['Done','Posted'].includes(s)&&!d.finished_at)d.finished_at=now();if(s==='Posted')d.posted_at=now();await DL.upd(id,d);creUI()};tr.querySelector('[data-sc]').onchange=async e=>{d.scheduled_for=e.target.value?new Date(e.target.value+':00+08:00').toISOString():null;await DL.upd(id,d);creUI()}})}
/* ---------- E-commerce ---------- */
const SHOPS=['Shopee Flagship','Lazada Mall','TikTok Shop'],FLD=['rating','reviews','pending','processing','shipped','delivered','returns'];let shop=SHOPS[0];
async function ecoUI(){cur='ecommerce';const b=cont();initRT();const E=(await DL.list('ecom')).map(r=>({...r.data,id:r.id,at:r.created_at})).reverse(),last=s=>E.find(e=>e.shop===s)||{},c=last(shop),h=E.filter(e=>e.shop===shop).slice(0,10);
 b.innerHTML=head('Ecommerce Store Performance','Click a store. Enter or import the numbers you extracted from the platform. Updates in real time.')+`<div class="grid md:grid-cols-3 gap-4">${SHOPS.map(s=>{const l=last(s);return `<button data-shop="${s}" class="text-left rounded-2xl border p-4 bg-white" style="${shop===s?'border:2px solid var(--acc)':'border-color:var(--line)'}"><p class="text-xs font-bold text-slate-700">${s}</p><p class="text-2xl font-black text-slate-900">${l.rating??'—'} <span class="text-sm font-normal text-slate-500">/ 5.0</span></p><p class="text-[11px] text-slate-500">${l.reviews??'—'} reviews · updated ${fmt(l.at)}</p></button>`}).join('')}</div>
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-3">${shop}: Order fulfillment</h3><div class="grid grid-cols-2 md:grid-cols-5 gap-3">${[['Pending','pending'],['Processing','processing'],['Shipped','shipped'],['Delivered','delivered'],['Returns/Refunds','returns']].map(x=>`<div class="rounded-xl border border-slate-200 p-3 text-center"><p class="text-xs font-bold text-slate-600">${x[0]}</p><p class="text-2xl font-black text-slate-900">${c[x[1]]??'—'}</p></div>`).join('')}</div></div>
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Add report for ${shop}</h3><div class="flex flex-wrap gap-2 mb-2">${FLD.map(f=>`<label class="text-[11px] text-slate-500">${f}<br><input id="ef-${f}" type="number" step="any" class="${IN} w-24"></label>`).join('')}</div><textarea id="eN" rows="2" placeholder="Notes (source: Shopee Seller Center, own tool, etc.)" class="${IN} w-full mb-2"></textarea><div class="flex flex-wrap gap-2 items-center"><button id="eS" class="${BT}">Save report</button><label class="text-xs text-slate-600">Import CSV/text <input id="eF" type="file" accept=".csv,.txt"></label></div><p class="text-[10px] text-slate-500 mt-1">CSV format: "rating,5" lines, or a header row (rating,reviews,...) followed by one row of values.</p></div>
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">History</h3><div class="overflow-x-auto"><table class="w-full text-xs text-left"><tr class="text-slate-500"><th class="py-2">When</th>${FLD.map(f=>`<th>${f}</th>`).join('')}<th>Note</th><th></th></tr>${h.map(e=>`<tr class="border-t border-slate-100"><td class="py-2">${fmt(e.at)}</td>${FLD.map(f=>`<td>${e[f]??'—'}</td>`).join('')}<td class="break-words">${esc(e.note||'')}</td><td><button data-del="${e.id}" class="text-rose-500">✕</button></td></tr>`).join('')||'<tr><td class="py-2 text-slate-500">No reports yet.</td></tr>'}</table></div></div>`;
 b.onclick=async e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.shop){shop=t.dataset.shop;ecoUI()}if(t.dataset.del&&confirm('Delete this report?')){await DL.del(t.dataset.del);ecoUI()}
  if(t.id==='eS'){const d={shop,note:V('eN').trim()};FLD.forEach(f=>{if(V('ef-'+f)!=='')d[f]=+V('ef-'+f)});if(FLD.every(f=>d[f]===undefined)&&!d.note)return alert('Enter at least one number or a note.');await DL.add('ecom',d);ecoUI()}};
 $('eF').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{const L=String(r.result).trim().split(/\r?\n/).map(l=>l.split(/[,:\t]/).map(s=>s.trim()));let m={};if(L.length===2&&L[0].length>1)L[0].forEach((k,i)=>m[k.toLowerCase()]=L[1][i]);else L.forEach(l=>{if(l.length>1)m[l[0].toLowerCase()]=l[1]});FLD.forEach(k=>{if(m[k]!==undefined&&$('ef-'+k))$('ef-'+k).value=m[k]})};r.readAsText(f)}}
/* ---------- Interns ---------- */
async function intUI(){cur='interns';const b=cont();initRT();const P=await people(p=>['intern','intern_admin'].includes(p.role)),H=await DL.list('hours'),ed=['management','intern_admin'].includes(role());
 const R0=S()?((await S().from('daily_reports').select('user_id,type,day,similarity').gte('day',M().addD(-4))).data||[]):P.flatMap((p,i)=>[0,1,2,3,4].flatMap(d=>['SOD','Mid Day','EOD'].filter((t,j)=>(i+d+j)%4!==0).map(t=>({user_id:p.id,type:t,day:M().addD(-d),similarity:i===1&&d<3?.9:.2}))));
 const hd=id=>(H.find(r=>r.subject===id)||{data:{course:'',rendered:0,required:300}}).data,pc=id=>Math.min(100,Math.round((+hd(id).rendered||0)/(+hd(id).required||300)*100)),stg=p=>p>=100?['Tapos na','#f43f5e']:p>=76?['Patapos na','#f97316']:p>=26?['Nakaka-kalahati na','#f59e0b']:['Kakastart lang','#10b981'],days=[0,1,2,3,4].map(d=>M().addD(-d));
 b.innerHTML=head('Intern Progress Tracker','Hours, status and the daily Reporting Tracker. Click a name for the profile.')+`<div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Active Interns</h3><div class="overflow-x-auto"><table class="w-full text-xs text-left"><tr class="text-slate-500"><th class="py-2">Intern</th><th>Course</th><th>Rendered</th><th>Required</th><th>Progress</th><th>Status</th></tr>${P.map(p=>{const d=hd(p.id),pp=pc(p.id),s=stg(pp);return `<tr class="border-t border-slate-100" data-int="${p.id}"><td class="py-2"><button data-pf="${p.id}" class="font-bold text-thryve-700 underline">${esc(p.full_name)}</button></td><td>${ed?`<input data-c value="${esc(d.course||'')}" class="${IN} w-36">`:esc(d.course||'—')}</td><td>${ed?`<input data-r type="number" min="0" value="${d.rendered||0}" class="${IN} w-20">`:d.rendered||0}</td><td>${ed?`<input data-q type="number" min="1" value="${d.required||300}" class="${IN} w-20">`:d.required||300}</td><td><div class="w-28 bg-slate-100 h-2 rounded-full overflow-hidden"><div style="width:${pp}%;background:${s[1]}" class="h-full"></div></div>${pp}%</td><td><span class="px-2 py-0.5 rounded-full text-[10px] font-bold text-white" style="background:${s[1]}">${s[0]}</span></td></tr>`}).join('')||'<tr><td class="py-2 text-slate-500">No interns yet.</td></tr>'}</table></div></div>
 <div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">Reporting Tracker (SOD / Mid Day / EOD, last 5 days)</h3><div class="overflow-x-auto"><table class="w-full text-xs text-left"><tr class="text-slate-500"><th class="py-2">Intern</th>${days.map(d=>`<th>${d.slice(5)}</th>`).join('')}<th>Signal</th></tr>${P.map(p=>{const mine=R0.filter(r=>r.user_id===p.id),rep=mine.filter(r=>r.similarity>=.8).length;return `<tr class="border-t border-slate-100"><td class="py-2 font-bold">${esc(p.full_name)}</td>${days.map(d=>{const n=mine.filter(r=>r.day===d).length,w=mine.some(r=>r.day===d&&r.similarity>=.8);return `<td>${n}/3 ${w?'⚠':''}</td>`}).join('')}<td>${mine.length<8?'Low activity':rep/mine.length>=.5?'Repetitive: review training':'Active'}</td></tr>`}).join('')}</table></div><p class="text-[10px] text-slate-500 mt-1">⚠ = report 80%+ similar to an earlier one. Indicator only: read the reports before deciding.</p></div>`;
 b.onclick=e=>{const t=e.target.closest('[data-pf]');if(t)profile(t.dataset.pf,()=>intUI())};
 b.querySelectorAll('tr[data-int]').forEach(tr=>tr.querySelectorAll('input').forEach(i=>i.onchange=async()=>{const id=tr.dataset.int,d={course:tr.querySelector('[data-c]').value.trim(),rendered:+tr.querySelector('[data-r]').value||0,required:+tr.querySelector('[data-q]').value||300},ex=H.find(r=>r.subject===id);if(ex)await DL.upd(ex.id,d);else{const n=await DL.add('hours',d,id);if(n)H.push(n)}intUI()}))}
/* ---------- Suggestion box ---------- */
async function sugUI(){cur='suggest';const b=cont();initRT();const L=(await DL.list('suggest')).reverse(),adm=role()==='management',nm=(ME()||{}).full_name||'Demo user';
 b.innerHTML=head('Suggestion Box','Tell us how to make ThryveOne better.')+`<div class="${CARD}"><div class="flex flex-wrap gap-2">${sel('sgC',['Website','Process','Tools','Other'])}<textarea id="sgT" rows="2" placeholder="Your suggestion" class="${IN} flex-1 min-w-[220px]"></textarea><button id="sgB" class="${BT}">Send</button></div></div><div class="${CARD}"><h3 class="font-bold text-sm text-slate-800 mb-2">${adm?'All suggestions':'Your suggestions'}</h3>${L.map(r=>`<div class="py-2 border-b border-slate-100 text-xs"><b>${esc(r.data.category)}</b> · ${esc(r.data.author)} · ${r.created_at.slice(0,10)} ${adm?`<select data-ss="${r.id}" class="${IN}">${['New','Reviewed','Done'].map(s=>`<option ${s===r.data.status?'selected':''}>${s}</option>`).join('')}</select>`:`<span class="px-2 py-0.5 rounded-full bg-slate-100">${r.data.status}</span>`} <button data-del="${r.id}" class="text-rose-500">✕</button><p class="text-slate-700 mt-1 break-words">${esc(r.data.text)}</p></div>`).join('')||'<p class="text-xs text-slate-500">Nothing yet.</p>'}</div>`;
 $('sgB').onclick=async()=>{if(!V('sgT').trim())return alert('Write your suggestion.');await DL.add('suggest',{category:V('sgC'),text:V('sgT').trim(),author:nm,status:'New'});sugUI()};
 b.onclick=async e=>{const t=e.target.closest('[data-del]');if(t&&confirm('Delete?')){await DL.del(t.dataset.del);sugUI()}};
 b.querySelectorAll('[data-ss]').forEach(s=>s.onchange=async()=>{const r=L.find(x=>x.id===s.dataset.ss);await DL.upd(r.id,{...r.data,status:s.value})})}
/* ---------- wiring ---------- */
const R={hr:hrUI,liveops:liveUI,creatives:creUI,ecommerce:ecoUI,interns:intUI,suggest:sugUI};
async function renderAccountManagement(host){
 if(!host)return;
 if(!accountManager()){
  host.innerHTML='<div role="alert" class="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Management access is required to manage accounts.</div>';
  return;
 }
 return liveMasterlist(host,'');
}
window.MTHR={render:hrUI,renderAccountManagement};
window.addEventListener('load',()=>{
 const base=$('nav-home'),home=$('tab-home-content');
 if(!base||!home||typeof window.switchTab!=='function')return;
 const b=base.cloneNode(true);b.id='nav-suggest';b.dataset.modes='admin,emp,intern';b.setAttribute('onclick',"switchTab('suggest')");b.innerHTML='<i class="fa-solid fa-lightbulb w-5 text-center mr-3 text-base text-thryve-500"></i><span>Suggestion Box</span>';base.after(b);
 const d=document.createElement('div');d.id='tab-suggest-content';d.className='tab-content space-y-6 hidden';home.parentNode.appendChild(d);
 const st=switchTab;switchTab=function(id){st(id);cur=R[id]?id:null;if(R[id]&&id!=='hr')R[id]()};
 const op=window.MTX&&window.MTX.photo;if(op)window.MTX.photo=function(i){const f=i.files[0];op(i);if(!S()||!ME()||!f||!/^image\//.test(f.type))return;const rd=new FileReader();rd.onload=()=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=256;const m=Math.min(im.width,im.height);c.getContext('2d').drawImage(im,(im.width-m)/2,(im.height-m)/2,m,m,0,0,256,256);c.toBlob(async bl=>{const p=`${ME().id}/profile_photo-${Date.now()}.jpg`,u=await S().storage.from('requirements').upload(p,bl,{contentType:'image/jpeg'});if(!u.error)await S().from('requirements').upsert({user_id:ME().id,doc_type:'profile_photo',file_path:p,file_name:'photo.jpg',status:'submitted'},{onConflict:'user_id,doc_type'})},'image/jpeg',.8)};im.src=rd.result};rd.readAsDataURL(f)}});
})();
