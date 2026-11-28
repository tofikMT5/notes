import 'server-only';
import {eq} from 'drizzle-orm';
import {db} from '@/db';
import {demoActivity} from '@/db/schema';
export async function getDemoActivity(){
  await db.insert(demoActivity).values({id:'purchase-demo',baseCount:449}).onConflictDoNothing();
  const [activity]=await db.select().from(demoActivity).where(eq(demoActivity.id,'purchase-demo')).limit(1);
  const serverNow=Date.now();
  const elapsedSeconds=Math.max(0,Math.floor((serverNow-activity.startedAt.getTime())/1000));
  return {demo:true,baseCount:activity.baseCount,count:activity.baseCount+Math.floor(elapsedSeconds/60),elapsedSeconds,startedAt:activity.startedAt.toISOString(),serverNow};
}
