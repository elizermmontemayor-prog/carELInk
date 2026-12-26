// Public patient submissions; all manager operations require an app session.
// Service credentials are available only inside this Supabase Edge Function.
const get=(key:string)=>Deno.env.get(key)||'';
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const valid=(v:unknown,n=200):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const optional=(v:unknown,n:number)=>v==null||(typeof v==='string'&&v.length<=n);
const phone=(v:unknown)=>valid(v,30)&&/^[+\d\s().-]{7,30}$/.test(v)&&v.replace(/\D/g,'').length>=7;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function db(path:string,method='GET',body?:unknown){
 const key=get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(get('SUPABASE_SECRET_KEYS')||'{}').default;
 if(!key)throw Error('Missing server database credentials');
 const result=await fetch(`${get('SUPABASE_URL')}/rest/v1/${path}`,{method,headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:`Bearer ${key}`} : {}),'Content-Type':'application/json',Prefer:'return=representation'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!result.ok)throw Error('Database operation failed');
 return result.status===204?null:await result.json();
}
async function rate(bucket:string,max:number,seconds:number){return await db('rpc/care_take_rate_limit','POST',{bucket,max_hits:max,window_seconds:seconds});}
async function allRows(table:string,sort:string){
 const rows=[];
 for(let offset=0;;offset+=500){const page=await db(`${table}?select=*&order=${sort}&limit=500&offset=${offset}`);rows.push(...page);if(page.length<500)return rows;}
}
export default {async fetch(request:Request):Promise<Response>{
 const origin=request.headers.get('origin')||'';
 const allowed=get('ALLOWED_ORIGINS').split(',').map(v=>v.trim()).filter(Boolean);
 const cors={'Access-Control-Allow-Origin':allowed.includes(origin)?origin:'null','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type','Vary':'Origin','Cache-Control':'no-store'};
 const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
 if(!allowed.length)return reply({error:'Backend setup is incomplete.'},503);
 if(origin&&!allowed.includes(origin))return reply({error:'Origin is not allowed.'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(!['GET','POST'].includes(request.method))return reply({error:'Method not allowed.'},405);
 try {
 let b:Record<string,any>={};
 if(request.method==='POST'){
  const input=await request.text();if(input.length>65536)return reply({error:'Request is too large.'},413);
  try{b=JSON.parse(input)}catch{return reply({error:'Invalid request.'},400)}
  if(!b||typeof b!=='object'||Array.isArray(b))return reply({error:'Invalid request.'},400);
 }
 if(b.action==='login'||b.action==='request'){
  const ip=request.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';
  if(!await rate(`${b.action}:${await hash(ip)}`,b.action==='login'?10:30,900))return reply({error:'Too many attempts. Please try again in 15 minutes.'},429);
 }
 if(b.action==='login'){
  const password=get('MANAGER_PASSWORD');
  if(!password)return reply({error:'Manager access is not configured.'},503);
  if(typeof b.password!=='string'||b.password.length>500||await hash(b.password)!==await hash(password))return reply({error:'Incorrect manager password.'},401);
  const token=crypto.randomUUID()+crypto.randomUUID();
  await db(`care_sessions?expires=lt.${Date.now()}`,'DELETE');
  await db('care_sessions','POST',{id:await hash(token),expires:Date.now()+28800000});
  return reply({ok:true,token});
 }
 if(b.action==='request'){
  if(!valid(b.patient)||!phone(b.phone)||!optional(b.note,2000)||!Array.isArray(b.items)||b.items.length<1||b.items.length>50||b.items.some((i:any)=>!i||!valid(i.medication)||!valid(i.preparation)||!optional(i.brand,200)))return reply({error:'Enter your name, contact number, and a medication and preparation for every filled row.'},400);
  const now=Date.now();
  await db('care_orders','POST',b.items.map((i:any,k:number)=>({patient:b.patient.trim(),phone:b.phone.trim(),medication:i.medication.trim(),preparation:i.preparation.trim(),note:b.note?.trim()||null,brand:i.brand?.trim()||null,created:now+k})));
  return reply({ok:true});
 }
 const token=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 if(!token||token.length>200)return reply({error:'Please sign in as manager.'},401);
 const sessionId=await hash(token);
 const sessions=await db(`care_sessions?id=eq.${sessionId}&expires=gt.${Date.now()}&select=id`);
 if(!sessions.length)return reply({error:'Please sign in as manager.'},401);
 if(request.method==='GET')return reply({orders:await allRows('care_orders','created.asc,id.asc'),reps:await allRows('care_representatives','name.asc,id.asc')});
 if(b.action==='logout'){await db(`care_sessions?id=eq.${sessionId}`,'DELETE');return reply({ok:true});}
 if(b.action==='rep'){
  if(!valid(b.name)||!valid(b.company)||!phone(b.phone))return reply({error:'Enter a name, company, and valid contact number.'},400);
  await db('care_representatives','POST',{name:b.name.trim(),company:b.company.trim(),phone:b.phone.trim()});return reply({ok:true});
 }
 if(['assign','delete-request','delete-rep'].includes(b.action)&&!uuid(b.id))return reply({error:'Invalid record.'},400);
 if(b.action==='assign'){
  if(b.rep&&!uuid(b.rep))return reply({error:'Invalid Medical Representative.'},400);
  if(b.rep&&!(await db(`care_representatives?id=eq.${b.rep}&select=id`)).length)return reply({error:'Medical Representative not found.'},404);
  const result=await db(`care_orders?id=eq.${b.id}`,'PATCH',{rep:b.rep||null});
  return result.length?reply({ok:true}):reply({error:'Request not found.'},404);
 }
 if(b.action==='delete-request'){await db(`care_orders?id=eq.${b.id}`,'DELETE');return reply({ok:true});}
 if(b.action==='delete-rep'){await db(`care_representatives?id=eq.${b.id}`,'DELETE');return reply({ok:true});}
 return reply({error:'Unknown action.'},400);
 }catch{return reply({error:'Unable to complete your request. Please try again.'},500)}
}};
