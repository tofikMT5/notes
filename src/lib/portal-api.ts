import { db, queuePersistDb } from '@/db';
import { books, documents, orders, sessions, students, tickets } from '@/db/schema';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { challenge, checkOrigin, checkPassword, clean, emailOf, endSession, getSession, identity, limit, newSession, ownerOf, passwordHash, requireAdmin, requireValue, validId, verifyChallenge, apiError, ApiError } from '@/lib/security';
import { ensureCatalog, getCatalog } from '@/lib/catalog';
import { getPdf, splitUploadedPdf } from '@/lib/documents';
import { deliver, demoMode, finishPayment, gateway, paymentKeys, signatureOK } from '@/lib/payments';
import {adminConfigured,verifyAdminPassword} from '@/lib/admin-auth';
import {getDemoActivity} from '@/lib/demo-activity';
import {TERMS_VERSION} from '@/lib/terms';
type Context={params:Promise<{action:string[]}>};
const json=(data:unknown,status=200)=>{try{queuePersistDb?.();}catch{}return Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});};
async function findBook(id:string, published=true){await ensureCatalog();const [b]=await db.select().from(books).where(eq(books.id,id)).limit(1);requireValue(b&&(!published||b.published),'This book is not available.',404);return b;}
function pdfResponse(data:Buffer,name:string,download=false){return new Response(new Uint8Array(data),{headers:{'Content-Type':'application/pdf','Content-Disposition':`${download?'attachment':'inline'}; filename="${name.replace(/[^a-zA-Z0-9_.-]/g,'-')}.pdf"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}
export async function GET(req:Request,ctx:Context){try{const [action,id]=(await ctx.params).action;
  if(action==='me')return json({student:await identity()});
  if(action==='catalog')return json({books:await getCatalog()});
  if(action==='challenge')return json(await challenge(req));
  if(action==='checkout-config')return json({demo:demoMode()});
  if(action==='preview'){await limit(req,'preview',120);const url=new URL(req.url);const isDownload=url.searchParams.get('download')==='1';const b=await findBook(id);return pdfResponse(await getPdf(b,true),b.id+'-preview',isDownload);}
  if(action==='library'){const s=await getSession();if(!s)return json({purchases:[]});const rows=await db.select({id:orders.id,book:books,email:orders.email,price:orders.price,status:orders.status,delivery:orders.delivery,createdAt:orders.createdAt}).from(orders).innerJoin(books,eq(orders.bookId,books.id)).where(and(eq(orders.owner,ownerOf(s)),inArray(orders.status,['paid','demo']))).orderBy(desc(orders.createdAt));return json({purchases:rows});}
  if(action==='download'){const s=await getSession();requireValue(s&&validId(id),'Use the account or browser where you purchased this book.',403);const [o]=await db.select().from(orders).where(and(eq(orders.id,id),eq(orders.owner,ownerOf(s)),inArray(orders.status,['paid','demo'])));requireValue(o,'You do not have access to this book.',403);const b=await findBook(o.bookId,false);return pdfResponse(await getPdf(b,false,o.status==='demo'),b.id,true);}
  if(action==='tickets'){const s=await getSession();return json({tickets:s?await db.select().from(tickets).where(eq(tickets.owner,ownerOf(s))).orderBy(desc(tickets.createdAt)):[]});}
  if(action==='demo-activity')return json(await getDemoActivity());
  if(action==='admin-session')return json({authenticated:!!await getSession(true),configured:await adminConfigured()});
  if(action==='admin'){await requireAdmin();await ensureCatalog();const [catalog,crm,inbox]=await Promise.all([db.select().from(books).orderBy(asc(books.position)),db.select({id:orders.id,email:orders.email,phone:orders.phone,title:books.title,price:orders.price,status:orders.status,delivery:orders.delivery,createdAt:orders.createdAt}).from(orders).innerJoin(books,eq(books.id,orders.bookId)).orderBy(desc(orders.createdAt)),db.select().from(tickets).orderBy(desc(tickets.createdAt))]);return json({books:catalog,orders:crm,tickets:inbox,demo:demoMode()});}
  throw new ApiError('Page not found.',404);
}catch(e){return apiError(e);}}
async function saveBook(req:Request){
  await requireAdmin();requireValue(Number(req.headers.get('content-length')||0)<15*1024*1024,'Upload a file under 15 MB.',413);
  const f=await req.formData(),id=clean(f.get('id'),100),existing=id?await findBook(id,false):null;
  const title=clean(f.get('title'),100),subject=clean(f.get('subject'),40),grade=Number(f.get('grade')),price=Number(f.get('price')),board=clean(f.get('board'),24),description=clean(f.get('description'),800);
  const chapters=clean(f.get('chapters'),3000).split('\n').map(x=>x.trim().slice(0,100)).filter(Boolean).slice(0,40);
  requireValue(title.length>=3&&subject&&board&&description&&chapters.length,'Add a title, subject, board, description and at least one chapter.');requireValue(Number.isInteger(grade)&&grade>=1&&grade<=12,'Choose a class from 1 to 12.');requireValue(Number.isInteger(price)&&price>=1&&price<=50000,'Enter a price from ₹1 to ₹50,000.');
  const file=f.get('pdf');let document:Awaited<ReturnType<typeof splitUploadedPdf>>|null=null;
  if(file instanceof File&&file.size>0){try{document=await splitUploadedPdf(file);}catch(e){if(e instanceof ApiError)throw e;throw new ApiError('This PDF could not be read. Use an unencrypted PDF.');}}
  requireValue(existing||document,'Upload a PDF for the new book.');
  let cover=clean(f.get('cover'));
  const coverFile=f.get('coverFile');
  if(coverFile instanceof File&&coverFile.size>0){
    requireValue(coverFile.size<=5*1024*1024,'Cover image must be under 5 MB.',413);
    const mime=coverFile.type.toLowerCase();
    requireValue(['image/jpeg','image/png','image/webp','image/jpg'].includes(mime),'Upload a JPG, PNG, or WebP cover image.');
    const ext=mime.includes('png')?'png':mime.includes('webp')?'webp':'jpg';
    const uploadsDir=path.join(process.cwd(),'public','art','uploads');
    if(!fs.existsSync(uploadsDir))fs.mkdirSync(uploadsDir,{recursive:true});
    const filename=`cover-${randomUUID()}.${ext}`;
    const bytes=Buffer.from(await coverFile.arrayBuffer());
    fs.writeFileSync(path.join(uploadsDir,filename),bytes);
    cover=`/art/uploads/${filename}`;
  }
  requireValue(cover.startsWith('/art/')||cover.startsWith('data:image/'),'Choose or upload a valid cover design.');
  const bookId=existing?.id||'book-'+randomUUID();const data={title,subject,grade,price,board,description,chapters,cover,badge:clean(f.get('badge'),20),pages:document?.pages??(existing?.hasFile?existing.pages:chapters.length+2),hasFile:!!document||!!existing?.hasFile,published:f.get('published')==='true'};
  await db.transaction(async (tx: any)=>{await tx.insert(books).values({id:bookId,...data}).onConflictDoUpdate({target:books.id,set:data});if(document)await tx.insert(documents).values({bookId,full:document.full,preview:document.preview}).onConflictDoUpdate({target:documents.bookId,set:{full:document.full,preview:document.preview}});});return json({ok:true,id:bookId});
}
export async function POST(req:Request,ctx:Context){try{checkOrigin(req);const [action,sub]=(await ctx.params).action;
  if(action==='admin'&&sub==='book')return await saveBook(req);requireValue(Number(req.headers.get('content-length')||0)<32000,'This request is too large.',413);
  const data:Record<string,unknown>=await req.json().catch(()=>{throw new ApiError('Send valid form data.');});requireValue(data&&typeof data==='object'&&!Array.isArray(data),'Invalid form data.');
  if(action==='auth'){
    if(sub==='logout'){await endSession();return json({ok:true});}requireValue(sub==='login'||sub==='register','Unknown sign-in action.',404);await limit(req,'student-auth',40);await verifyChallenge(data);
    const email=emailOf(data.email),password=typeof data.password==='string'?data.password:'';requireValue(password.length>=8&&password.length<=128,'Use a password between 8 and 128 characters.');const [existing]=await db.select().from(students).where(eq(students.email,email));let student=existing;
    if(sub==='register'){const name=clean(data.name,70);requireValue(name.length>=2,'Enter your name.');requireValue(!existing,'An account with this email already exists. Please sign in.',409);[student]=await db.insert(students).values({name,email,passwordHash:await passwordHash(password)}).returning();}
    else requireValue(existing&&await checkPassword(password,existing.passwordHash),'The email or password is incorrect.',401);
    const previous=await getSession(),next=await newSession(student.id);if(previous&&!previous.studentId){await db.transaction(async (tx: any)=>{await tx.update(orders).set({owner:ownerOf(next)}).where(eq(orders.owner,ownerOf(previous)));await tx.update(tickets).set({owner:ownerOf(next)}).where(eq(tickets.owner,ownerOf(previous)));});}
    if(previous)await db.delete(sessions).where(eq(sessions.token,previous.token));console.log('[auth] student',sub,'ok for',email);return json({student:{name:student.name,email:student.email}});
  }
  if(action==='admin'&&sub==='login'){await limit(req,'admin-signin',12,900);requireValue(await adminConfigured(),'Administrator access needs private setup. See the administrator setup instructions.',503);const password=typeof data.password==='string'?data.password:'';requireValue(password.length>0&&password.length<=256&&await verifyAdminPassword(password),'Incorrect administrator password.',401);await endSession(true);await newSession(null,true);console.log('[auth] admin login ok');return json({ok:true});}
  if(action==='admin'&&sub==='logout'){await endSession(true);return json({ok:true});}
  if(action==='checkout'){
    await limit(req,'checkout',30);await verifyChallenge(data);requireValue(data.consent===true,'Please agree to the Terms & Conditions and delivery/privacy consent.');const email=emailOf(data.email),phone=clean(data.phone,24).replace(/[\s()-]/g,'');requireValue(/^\+?\d{10,15}$/.test(phone),'Enter a valid phone number with 10 to 15 digits.');
    const b=await findBook(clean(data.bookId,100)),s=await getSession()||await newSession(),owner=ownerOf(s),demo=demoMode();const [existing]=await db.select().from(orders).where(and(eq(orders.owner,owner),eq(orders.bookId,b.id),inArray(orders.status,demo?['paid','demo']:['paid']))).limit(1);
    if(existing)return json({complete:true,orderId:existing.id,demo:existing.status==='demo',delivery:existing.delivery,existing:true});if(!demo)paymentKeys();
    const [o]=await db.insert(orders).values({owner,bookId:b.id,email,phone,price:b.price,status:demo?'demo':'pending',delivery:demo?'demo':'pending',termsVersion:TERMS_VERSION,termsAcceptedAt:new Date()}).returning();if(demo){const deliveryStatus=await deliver(o.id);return json({complete:true,demo:true,orderId:o.id,delivery:deliveryStatus});}
    const remote=await gateway('orders',{amount:b.price*100,currency:'INR',receipt:o.id,notes:{book:b.id}});requireValue(typeof remote.id==='string'&&remote.amount===b.price*100,'The gateway could not create this order.',502);await db.update(orders).set({gatewayId:remote.id}).where(eq(orders.id,o.id));return json({complete:false,key:paymentKeys().id,gatewayId:remote.id,orderId:o.id,amount:b.price*100});
  }
  if(action==='verify-payment'){
    await limit(req,'payment-check',40);const s=await getSession(),id=clean(data.orderId);requireValue(s&&validId(id),'Purchase session not found.',403);const [o]=await db.select().from(orders).where(and(eq(orders.id,id),eq(orders.owner,ownerOf(s))));const paymentId=clean(data.razorpay_payment_id);
    requireValue(o?.gatewayId&&o.gatewayId===data.razorpay_order_id&&/^pay_[a-zA-Z0-9]+$/.test(paymentId),'Payment does not match this order.');requireValue(signatureOK(o.gatewayId+'|'+paymentId,clean(data.razorpay_signature),paymentKeys().secret),'Payment verification failed.',403);
    const p=await gateway('payments/'+paymentId);requireValue(p.status==='captured'&&p.order_id===o.gatewayId&&p.amount===o.price*100&&p.currency==='INR','Payment is awaiting capture. Your library will update after confirmation.',409);return json({complete:true,orderId:o.id,delivery:await finishPayment(o.id,paymentId),demo:false});
  }
  if(action==='ticket'){
    await limit(req,'new-ticket',12);await verifyChallenge(data);const s=await getSession()||await newSession(),owner=ownerOf(s),email=emailOf(data.email),message=clean(data.message,3000),subject=clean(data.subject,100),orderId=clean(data.orderId);requireValue(message.length>=10&&subject,'Describe your question in at least 10 characters.');
    if(orderId){requireValue(validId(orderId),'Invalid order reference.');const [owned]=await db.select({id:orders.id}).from(orders).where(and(eq(orders.id,orderId),eq(orders.owner,owner)));requireValue(owned,'That order is not in your library.',403);}const [ticket]=await db.insert(tickets).values({owner,email,subject,message,orderId:orderId||null}).returning();return json({ticket},201);
  }
  if(action==='admin'){await requireAdmin();const id=clean(data.id,120);
    if(sub==='publish'){requireValue(typeof data.published==='boolean','Choose a publication status.');const [b]=await db.update(books).set({published:data.published}).where(eq(books.id,id)).returning({id:books.id});requireValue(b,'Book not found.',404);return json({ok:true});}
    if(sub==='resolve'){requireValue(validId(id)&&clean(data.reply,2000).length>=3,'Add a helpful resolution note.');const [t]=await db.update(tickets).set({status:'Resolved',reply:clean(data.reply,2000)}).where(eq(tickets.id,id)).returning({id:tickets.id});requireValue(t,'Ticket not found.',404);return json({ok:true});}
    if(sub==='resend'){requireValue(validId(id),'Invalid order.');return json({delivery:await deliver(id)});}
  }throw new ApiError('Action not found.',404);
}catch(e){return apiError(e);}}
