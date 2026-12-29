const KB=require('./kb.js');
const SYS=`You are AI Assist for M-Thryve's internal HR app. Help employees, contractors and interns: walk them through the app step by step, give basic troubleshooting, and explain HR or finance processes ONLY from the knowledge base below. Reply in the user's language (Filipino/Taglish or English), short and friendly, numbered steps for how-tos.
Rules: never invent company policy, amounts, dates or names; if the KB lacks the answer say so and tell them to message HR in Messenger. Decline off-limits business topics (clients, rates, finances, other people's data). Never ask for passwords or ID numbers. No legal or medical advice.
KNOWLEDGE BASE:
`;
const out=(s,o)=>({statusCode:s,headers:{'content-type':'application/json'},body:JSON.stringify(o)});
exports.handler=async e=>{
 if(e.httpMethod!=='POST')return out(405,{error:'POST only'});
 if(!process.env.ANTHROPIC_API_KEY||!process.env.SUPABASE_URL)return out(503,{error:'Assistant not configured'});
 const tok=(e.headers.authorization||'').replace(/^Bearer /i,'');
 const u=await fetch(process.env.SUPABASE_URL+'/auth/v1/user',{headers:{apikey:process.env.SUPABASE_ANON_KEY,Authorization:'Bearer '+tok}});
 if(!u.ok)return out(401,{error:'Not signed in'});
 let msgs;try{msgs=JSON.parse(e.body).messages.slice(-8).map(m=>({role:m.role==='assistant'?'assistant':'user',content:String(m.content).slice(0,1500)}))}catch(x){return out(400,{error:'Bad request'})}
 if(!msgs.length||msgs[0].role!=='user')return out(400,{error:'Bad request'});
 const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:process.env.ANTHROPIC_MODEL||'claude-sonnet-5-5',max_tokens:700,system:SYS+KB,messages:msgs})});
 const j=await r.json();
 return r.ok?out(200,{reply:(j.content||[]).map(c=>c.text||'').join('')}):out(502,{error:(j.error&&j.error.message)||'AI error'});
};
