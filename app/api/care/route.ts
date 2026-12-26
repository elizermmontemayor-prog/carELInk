import { env } from 'cloudflare:workers';
import { getDb } from '../../../db';
import { orders,reps,sessions } from '../../../db/schema';
import { eq,asc,gt,and } from 'drizzle-orm';
const json=(data:any,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
const valid=(v:any,n=200)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const optional=(v:any,n:number)=>v===undefined||v===null||(typeof v==='string'&&v.length<=n);
const phone=(v:any)=>valid(v,30)&&/^[+\d\s().-]{7,30}$/.test(v)&&v.replace(/\D/g,'').length>=7;
async function authorized(r:Request){const id=r.headers.get('cookie')?.match(/(?:^|; )care_session=([^;]+)/)?.[1];return id&&(await getDb().select().from(sessions).where(and(eq(sessions.id,id),gt(sessions.expires,Date.now())))).length>0;}
export async function GET(r:Request){if(!await authorized(r))return json({error:'Please sign in as manager.'},401);return json({orders:await getDb().select().from(orders).orderBy(asc(orders.created),asc(orders.id)),reps:await getDb().select().from(reps).orderBy(asc(reps.name))});}
export async function POST(r:Request){try{
if(r.headers.get('origin')&&r.headers.get('origin')!==new URL(r.url).origin)return json({error:'Invalid request origin.'},403);
const b:any=await r.json(),db=getDb();
if(b.action==='login'){if(b.password!==(env as any).MANAGER_PASSWORD||!(env as any).MANAGER_PASSWORD)return json({error:'Incorrect manager password.'},401);const id=crypto.randomUUID()+crypto.randomUUID();await db.insert(sessions).values({id,expires:Date.now()+28800000});return json({ok:true},200,{'Set-Cookie':`care_session=${id}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`});}
if(b.action==='request'){if(!optional(b.note,2000)||!valid(b.patient)||!phone(b.phone)||!Array.isArray(b.items)||b.items.length<1||b.items.length>50||b.items.some((i:any)=>!i||!valid(i.medication)||!valid(i.preparation)||!optional(i.brand,200)))return json({error:'Enter your name, a valid contact number, and a medication and preparation for every filled row.'},400);const now=Date.now();await db.insert(orders).values(b.items.map((i:any,k:number)=>({id:crypto.randomUUID(),patient:b.patient.trim(),phone:b.phone.trim(),medication:i.medication.trim(),preparation:i.preparation.trim(),note:b.note?.trim()||null,brand:i.brand?.trim()||null,created:now+k})));return json({ok:true});}
if(!await authorized(r))return json({error:'Please sign in as manager.'},401);
if(b.action==='logout'){const id=r.headers.get('cookie')?.match(/(?:^|; )care_session=([^;]+)/)?.[1];if(id)await db.delete(sessions).where(eq(sessions.id,id));return json({ok:true},200,{'Set-Cookie':'care_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'});}
if(b.action==='rep'){if(!valid(b.name)||!valid(b.company)||!phone(b.phone))return json({error:'Enter a name, company, and valid contact number.'},400);await db.insert(reps).values({id:crypto.randomUUID(),name:b.name.trim(),company:b.company.trim(),phone:b.phone.trim()});return json({ok:true});}
if(b.action==='delete-request'){if(!valid(b.id))return json({error:'Invalid request.'},400);await db.delete(orders).where(eq(orders.id,b.id));return json({ok:true});}
if(b.action==='delete-rep'){if(!valid(b.id))return json({error:'Invalid Medical Representative.'},400);await db.batch([db.update(orders).set({rep:null}).where(eq(orders.rep,b.id)),db.delete(reps).where(eq(reps.id,b.id))]);return json({ok:true});}
if(b.action==='assign'){if(b.rep&&!(await db.select().from(reps).where(eq(reps.id,b.rep))).length)return json({error:'Representative not found.'},400);await db.update(orders).set({rep:b.rep||null}).where(eq(orders.id,b.id));return json({ok:true});}
return json({error:'Unknown action.'},400);
}catch{return json({error:'Unable to save. Please try again.'},500);}}
