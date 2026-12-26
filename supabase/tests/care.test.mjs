import assert from 'node:assert/strict';
import {test} from 'node:test';
const config={SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-server-secret',MANAGER_PASSWORD:'test-manager-password',ALLOWED_ORIGINS:'https://example.test'};
globalThis.Deno={env:{get:key=>config[key]}};
let limited=false;
const tables={care_sessions:[],care_orders:[],care_representatives:[]};
globalThis.fetch=async(url,options={})=>{
 const u=new URL(url),table=u.pathname.split('/').at(-1);
 if(table==='care_take_rate_limit')return Response.json(!limited);
 assert.equal(options.headers.apikey,'test-server-secret');
 const match=row=>[...u.searchParams].every(([key,value])=>['select','order','limit','offset'].includes(key)||value.startsWith('eq.')&&String(row[key])===value.slice(3)||value.startsWith('gt.')&&row[key]>Number(value.slice(3))||value.startsWith('lt.')&&row[key]<Number(value.slice(3)));
 const method=options.method||'GET';let result;
 if(method==='POST'){const body=JSON.parse(options.body);result=(Array.isArray(body)?body:[body]).map(x=>({id:crypto.randomUUID(),...x}));tables[table].push(...result);}
 else if(method==='DELETE'){result=tables[table].filter(match);tables[table]=tables[table].filter(x=>!match(x));if(table==='care_representatives')tables.care_orders.forEach(o=>{if(result.some(r=>r.id===o.rep))o.rep=null});}
 else if(method==='PATCH'){result=tables[table].filter(match);result.forEach(x=>Object.assign(x,JSON.parse(options.body)));}
 else result=tables[table].filter(match);
 return Response.json(result);
};
const {default:app}=await import('../functions/care/index.ts');
async function call(body,token,origin='https://example.test'){
 const response=await app.fetch(new Request('https://function.test',{method:body?'POST':'GET',headers:{Origin:origin,...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})}));
 return {status:response.status,data:await response.json()};
}
test('patient submissions, authorization, CRUD, session revocation and limits',async()=>{
 assert.equal((await call()).status,401);
 assert.equal((await call({action:'delete-request',id:crypto.randomUUID()})).status,401);
 assert.equal((await call({action:'login',password:'wrong'})).status,401);
 assert.equal((await call({action:'request',patient:'Test Patient',phone:'09170000000',items:[]})).status,400);
 assert.equal((await call({action:'request',patient:'Test Patient',phone:'09170000000',note:'Call after lunch',items:[{medication:'Test medicine',preparation:'Test preparation',brand:'Preferred brand'}]})).status,200);
 const login=await call({action:'login',password:config.MANAGER_PASSWORD});assert.equal(login.status,200);const token=login.data.token;
 assert.notEqual(tables.care_sessions[0].id,token);
 let data=(await call(undefined,token)).data;assert.equal(data.orders[0].note,'Call after lunch');assert.equal(data.orders[0].brand,'Preferred brand');const id=data.orders[0].id;
 assert.equal((await call({action:'rep',name:'Test Representative',company:'Test Company',phone:'09170000001'},token)).status,200);
 const rep=(await call(undefined,token)).data.reps[0].id;
 assert.equal((await call({action:'assign',id,rep},token)).status,200);
 assert.equal((await call({action:'delete-rep',id:rep},token)).status,200);
 data=(await call(undefined,token)).data;assert.equal(data.orders.length,1);assert.equal(data.orders[0].rep,null);
 assert.equal((await call({action:'delete-request',id},token)).status,200);assert.equal((await call(undefined,token)).data.orders.length,0);
 assert.equal((await call({action:'logout'},token)).status,200);assert.equal((await call(undefined,token)).status,401);
 assert.equal((await call({action:'request'},undefined,'https://other.test')).status,403);
 limited=true;assert.equal((await call({action:'login',password:config.MANAGER_PASSWORD})).status,429);
});
