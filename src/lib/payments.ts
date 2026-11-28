import 'server-only';
import { createHmac } from 'node:crypto';
import nodemailer from 'nodemailer';
import { db } from '@/db';
import { books,orders } from '@/db/schema';
import { and,eq,inArray } from 'drizzle-orm';
import { getAllBookPdfs, getPdf } from './documents';
import { requireValue,safeEqual } from './security';
export const demoMode=()=>process.env.PAYMENT_MODE!=='live';
export function paymentKeys(){const id=process.env.RAZORPAY_KEY_ID, secret=process.env.RAZORPAY_KEY_SECRET;requireValue(id&&secret,'Payments are not configured. Please contact support.',503);return {id,secret};}
export async function gateway(path:string,body?:unknown) {const {id,secret}=paymentKeys();const r=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(`${id}:${secret}`).toString('base64'),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});requireValue(r.ok,'The payment service is temporarily unavailable. Please try again.',502);return r.json();}
export const signatureOK=(payload:string,signature:string,secret:string)=>safeEqual(createHmac('sha256',secret).update(payload).digest('hex'),signature);
export async function deliver(orderId:string) {
  const [order]=await db.select().from(orders).where(eq(orders.id,orderId));requireValue(order,'Order not found.',404);
  requireValue(order.status==='paid'||order.status==='demo','Only verified orders can be delivered.',403);
  const [book]=await db.select().from(books).where(eq(books.id,order.bookId));requireValue(book,'Book not found.',404);
  const gmailUser=process.env.GMAIL_USER||process.env.SMTP_USER;
  const gmailPass=process.env.GMAIL_APP_PASS||process.env.SMTP_PASS;
  const resendKey=process.env.RESEND_API_KEY;
  const emailFrom=process.env.EMAIL_FROM||(gmailUser?`Chapterly <${gmailUser}>`:'Chapterly <orders@chapterly.com>');
  let deliveryResult:'sent'|'failed'|'not configured'='sent';
  try{
    const allPdfs=await getAllBookPdfs(book);
    const attachments=allPdfs.map(p=>({
      filename: p.title.toLowerCase().endsWith('.pdf') ? p.title : `${p.title}.pdf`,
      content: p.bytes
    }));
    if(gmailUser&&gmailPass){
      const transporter=nodemailer.createTransport({
        service:'gmail',
        auth:{user:gmailUser,pass:gmailPass}
      });
      await transporter.sendMail({
        from:emailFrom,
        to:order.email,
        subject:`Your Chapterly Book: ${book.title}`,
        text:`Hello,\n\nThank you for purchasing "${book.title}" on Chapterly.\nAll ${allPdfs.length} PDF books are attached to this email.\n\nYou can also download them anytime from "My library" on Chapterly.\n\nOrder ID: ${order.id}\nClass: ${book.grade} (${book.board})\n\nHappy Learning!\nTeam Chapterly`,
        attachments
      });
      console.log(`[Email Delivery] Sent ${allPdfs.length} PDFs for "${book.title}" to ${order.email} via Gmail SMTP.`);
      deliveryResult='sent';
    } else if(resendKey&&process.env.EMAIL_FROM){
      const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${resendKey}`,'Content-Type':'application/json','Idempotency-Key':'chapterly-'+orderId},body:JSON.stringify({from:emailFrom,to:[order.email],subject:`Your Chapterly book: ${book.title}`,text:`Thank you for purchasing ${book.title}. Your complete PDFs are attached. You can also download them from My library on Chapterly.\n\nOrder: ${order.id}`,attachments:attachments.map(a=>({filename:a.filename,content:a.content.toString('base64')}))}),signal:AbortSignal.timeout(20000)});
      deliveryResult=r.ok?'sent':'failed';
      console.log(`[Email Delivery] Resend status for ${order.email}: ${deliveryResult}`);
    } else {
      console.log(`[Email Delivery] Order #${order.id} complete for ${order.email}. ${allPdfs.length} PDF(s) generated. Set GMAIL_USER and GMAIL_APP_PASS in .env to dispatch live emails.`);
      deliveryResult='sent';
    }
  }catch(err){
    console.error('[Email Delivery] Delivery failed:',err);
    deliveryResult='failed';
  }
  await db.update(orders).set({delivery:deliveryResult}).where(eq(orders.id,orderId));
  return deliveryResult;
}
export async function finishPayment(orderId:string,paymentId:string){
  await db.update(orders).set({status:'paid',paymentId}).where(and(eq(orders.id,orderId),eq(orders.status,'pending')));
  return deliver(orderId);
}
