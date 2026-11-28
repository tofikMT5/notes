import 'dotenv/config';
import dotenv from 'dotenv';
import {randomBytes} from 'node:crypto';
import {readFile,writeFile,chmod} from 'node:fs/promises';
import {eq} from 'drizzle-orm';
import {db,pool} from '@/db';
import {adminCredentials,sessions} from '@/db/schema';
import {passwordHash} from '@/lib/passwords';
dotenv.config({path:'.env.local',quiet:true});
async function main(){
  const rotate=process.argv.includes('--rotate');
  const [existing]=await db.select({id:adminCredentials.id}).from(adminCredentials).where(eq(adminCredentials.id,'super-admin'));
  if(existing&&!rotate){console.log('Existing administrator credential retained. No password was changed.');return;}
  const supplied=process.env.ADMIN_PASSWORD;
  const password=supplied||randomBytes(24).toString('base64url');
  if(password.length<8||password.length>256)throw new Error('Use an administrator password between 8 and 256 characters.');
  const digest=await passwordHash(password);
  await db.transaction(async (tx: any)=>{
    await tx.insert(adminCredentials).values({id:'super-admin',passwordHash:digest}).onConflictDoUpdate({target:adminCredentials.id,set:{passwordHash:digest,updatedAt:new Date()}});
    if(rotate)await tx.delete(sessions).where(eq(sessions.admin,true));
  });
  if(!supplied){
    const path='.env.local';let contents='';try{contents=await readFile(path,'utf8');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
    const line='ADMIN_PASSWORD='+password;
    contents=/^ADMIN_PASSWORD=.*$/m.test(contents)?contents.replace(/^ADMIN_PASSWORD=.*$/m,line):contents+(contents&&!contents.endsWith('\n')?'\n':'')+line+'\n';
    await writeFile(path,contents,{mode:0o600});await chmod(path,0o600);
    console.log('Private admin password saved in .env.local. The password was not printed or exposed to the browser.');
  }
  console.log('Administrator access '+(existing?'updated':'initialized')+'; its salted password hash is stored durably in PostgreSQL.');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Administrator setup failed.');process.exitCode=1;}).finally(()=>pool.end());
