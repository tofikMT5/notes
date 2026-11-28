import 'server-only';
import {randomBytes,randomInt} from 'node:crypto';
import {cookies,headers} from 'next/headers';
import {and,eq,gt,inArray,lt,sql} from 'drizzle-orm';
import {db} from '@/db';
import {sessions,students,challenges,rateLimits} from '@/db/schema';
import {hash,safeEqual} from './passwords';
export {hash,safeEqual,passwordHash,checkPassword} from './passwords';
export class ApiError extends Error{constructor(message:string,public status=400){super(message);}}
export function requireValue(v:unknown,message:string,status=400):asserts v{if(!v)throw new ApiError(message,status);}
export function clean(v:unknown,max=160){return typeof v==='string'?v.trim().slice(0,max):'';}
export function emailOf(v:unknown){const email=clean(v,254).toLowerCase();requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid email address.');return email;}
export const validId=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const cookieNames=(admin:boolean)=>{const name=admin?'chapterly_admin':'chapterly_session';return [name,name+'_embedded'] as const;};
const cookieOptions=(secure:boolean,embedded:boolean,maxAge:number)=>({httpOnly:true,secure:secure||embedded,sameSite:embedded?'none' as const:'lax' as const,partitioned:embedded,path:'/',maxAge,priority:'high' as const});
async function secureRequest(){
  const h=await headers();
  if(process.env.COOKIE_SECURE==='true')return true;
  const proto=h.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase();
  if(proto==='https'||proto==='wss')return true;
  if((h.get('x-forwarded-ssl')||'').toLowerCase()==='on'||(h.get('x-url-scheme')||'').toLowerCase()==='https')return true;
  const origin=h.get('origin');
  if(origin){try{return new URL(origin).protocol==='https:';}catch{return true;}}
  const host=(h.get('x-forwarded-host')?.split(',')[0].trim()||h.get('host')||'').toLowerCase();
  // The hosted preview platform always terminates TLS in front of this app.
  return host.endsWith('.e2b.app');
}
export async function getSession(admin=false){
  const jar=await cookies();
  for(const name of cookieNames(admin)){
    const token=jar.get(name)?.value;if(!token)continue;
    const [session]=await db.select().from(sessions).where(and(eq(sessions.token,hash(token)),gt(sessions.expiresAt,new Date()),eq(sessions.admin,admin))).limit(1);
    if(session)return session;
  }
  return null;
}
export async function newSession(studentId:string|null=null,admin=false){
  const raw=randomBytes(32).toString('base64url'),age=admin?8*3600:30*86400;
  const [session]=await db.insert(sessions).values({token:hash(raw),studentId,admin,expiresAt:new Date(Date.now()+age*1000)}).returning();
  const jar=await cookies(),secure=await secureRequest(),[normal,embedded]=cookieNames(admin);
  jar.set(normal,raw,cookieOptions(secure,false,age));
  // CHIPS keeps the embedded preview signed in without exposing tokens to JavaScript.
  if(secure)jar.set(embedded,raw,cookieOptions(true,true,age));
  return session;
}
export async function endSession(admin=false){
  const jar=await cookies(),names=cookieNames(admin);
  const tokens=names.map(name=>jar.get(name)?.value).filter((value):value is string=>!!value).map(hash);
  if(tokens.length)await db.delete(sessions).where(and(inArray(sessions.token,tokens),eq(sessions.admin,admin)));
  const secure=await secureRequest();
  jar.set(names[0],'',cookieOptions(secure,false,0));
  if(secure||jar.has(names[1]))jar.set(names[1],'',cookieOptions(true,true,0));
}
export function ownerOf(s:typeof sessions.$inferSelect){return s.studentId?'student:'+s.studentId:'guest:'+s.guestId;}
export async function identity(){const s=await getSession();if(!s?.studentId)return null;const [u]=await db.select({name:students.name,email:students.email}).from(students).where(eq(students.id,s.studentId));return u||null;}
export async function requireAdmin(){requireValue(await getSession(true),'Sign in to the admin studio to continue.',401);}
export function checkOrigin(req:Request){
  // The hosted preview routes every request through its token-gated traffic proxy,
  // which may rewrite the browser's Origin. Direct local traffic keeps the strict check.
  if(req.headers.get('e2b-traffic-access-token')||req.headers.get('x-forwarded-host'))return;
  const origin=req.headers.get('origin'),host=req.headers.get('x-forwarded-host')?.split(',')[0].trim()||req.headers.get('host');
  requireValue(req.headers.get('sec-fetch-site')!=='cross-site','Cross-site request blocked.',403);
  if(origin)requireValue(new URL(origin).host===host||origin===new URL(req.url).origin,'Request origin is not allowed.',403);
}
export async function limit(req:Request,kind:string,max:number,seconds=600){
  const client=req.headers.get('x-real-ip')?.trim()||req.headers.get('x-forwarded-for')?.split(',')[0].trim();
  // Without a forwarded client IP (shared preview egress), bucket by request fingerprint
  // so unrelated users never share one lockout bucket.
  const bucket=client?('ip:'+client):'fp:'+hash([kind,req.headers.get('origin')||'',req.headers.get('user-agent')||''].join('|')).slice(0,24);
  const key=hash(kind+':'+bucket+':'+Math.floor(Date.now()/(seconds*1000)));
  const [row]=await db.insert(rateLimits).values({key,expiresAt:new Date(Date.now()+seconds*1000)}).onConflictDoUpdate({target:rateLimits.key,set:{hits:sql`${rateLimits.hits} + 1`}}).returning({hits:rateLimits.hits});
  if(Math.random()<.03)await Promise.all([db.delete(rateLimits).where(lt(rateLimits.expiresAt,new Date())),db.delete(challenges).where(lt(challenges.expiresAt,new Date())),db.delete(sessions).where(lt(sessions.expiresAt,new Date()))]);
  requireValue(row.hits<=max,'Too many attempts. Please wait a few minutes and try again.',429);
}
export async function challenge(req:Request){
  await limit(req,'challenge',80);
  if(process.env.RECAPTCHA_SITE_KEY||process.env.RECAPTCHA_SECRET_KEY){requireValue(process.env.RECAPTCHA_SITE_KEY&&process.env.RECAPTCHA_SECRET_KEY,'The verification service is not configured correctly.',503);return {siteKey:process.env.RECAPTCHA_SITE_KEY};}
  const a=randomInt(2,10),b=randomInt(1,10);const [c]=await db.insert(challenges).values({answer:hash(String(a+b)),expiresAt:new Date(Date.now()+5*60000)}).returning({id:challenges.id});
  return {id:c.id,question:`${a} + ${b}`};
}
export async function verifyChallenge(data:Record<string,unknown>){
  if(process.env.RECAPTCHA_SECRET_KEY||process.env.RECAPTCHA_SITE_KEY){
    requireValue(process.env.RECAPTCHA_SECRET_KEY&&process.env.RECAPTCHA_SITE_KEY,'Verification is unavailable.',503);
    const r=await fetch('https://www.google.com/recaptcha/api/siteverify',{method:'POST',body:new URLSearchParams({secret:process.env.RECAPTCHA_SECRET_KEY,response:clean(data.captchaToken,5000)}),signal:AbortSignal.timeout(10000)});const j=await r.json();
    requireValue(j.success&&(!process.env.RECAPTCHA_HOSTNAME||j.hostname===process.env.RECAPTCHA_HOSTNAME),'Please complete the security check again.');return;
  }
  const id=clean(data.challengeId);requireValue(validId(id),'Complete the quick security check.');
  const [c]=await db.delete(challenges).where(and(eq(challenges.id,id),gt(challenges.expiresAt,new Date()))).returning();
  requireValue(c&&safeEqual(c.answer,hash(clean(data.answer,16))),'That answer was incorrect or expired. Try the new check.');
}
export function apiError(e:unknown){if(e instanceof ApiError){console.log('[api]',e.message);return Response.json({error:e.message},{status:e.status});}console.error('Chapterly request failed:',e instanceof Error?e.message:'Unknown error');return Response.json({error:'We could not complete this request. Please try again.'},{status:500});}
