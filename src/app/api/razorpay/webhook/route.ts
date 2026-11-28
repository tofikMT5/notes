import { db } from '@/db';
import { orders } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { finishPayment, signatureOK } from '@/lib/payments';
import { apiError,requireValue } from '@/lib/security';
export const runtime='nodejs';
export async function POST(req:Request){try{
  requireValue(process.env.RAZORPAY_WEBHOOK_SECRET,'Webhook not configured.',503);requireValue(Number(req.headers.get('content-length')||0)<100000,'Payload too large.',413);
  const raw=await req.text();requireValue(signatureOK(raw,req.headers.get('x-razorpay-signature')||'',process.env.RAZORPAY_WEBHOOK_SECRET),'Invalid webhook signature.',403);
  const event=JSON.parse(raw);if(event.event!=='payment.captured')return Response.json({received:true});
  const p=event.payload?.payment?.entity;requireValue(p&&typeof p.order_id==='string'&&typeof p.id==='string'&&p.status==='captured','Invalid captured payment.');
  const [o]=await db.select().from(orders).where(eq(orders.gatewayId,p.order_id));requireValue(o&&o.price*100===p.amount&&p.currency==='INR','Order does not match.');await finishPayment(o.id,p.id);return Response.json({received:true});
}catch(e){return apiError(e);}}
