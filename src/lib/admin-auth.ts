import 'server-only';
import {eq} from 'drizzle-orm';
import {db} from '@/db';
import {adminCredentials} from '@/db/schema';
import {checkPassword,safeEqual} from './passwords';
const id='super-admin';
export async function adminConfigured(){
  if(process.env.ADMIN_PASSWORD)return true;
  const [credential]=await db.select({id:adminCredentials.id}).from(adminCredentials).where(eq(adminCredentials.id,id)).limit(1);
  return !!credential;
}
export async function verifyAdminPassword(password:string){
  if(process.env.ADMIN_PASSWORD)return safeEqual(password,process.env.ADMIN_PASSWORD);
  const [credential]=await db.select().from(adminCredentials).where(eq(adminCredentials.id,id)).limit(1);
  return checkPassword(password,credential?.passwordHash||'');
}
