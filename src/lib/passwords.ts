import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
export const safeEqual=(left:string,right:string)=>timingSafeEqual(Buffer.from(hash(left)),Buffer.from(hash(right)));
export async function passwordHash(password:string){
  const salt=randomBytes(16).toString('hex');
  return salt+':'+((await derive(password,salt,64)) as Buffer).toString('hex');
}
export async function checkPassword(password:string,stored:string){
  const valid=/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(stored);
  const [salt,digest]=valid?stored.split(':'):['00000000000000000000000000000000','0'.repeat(128)];
  const computed=(await derive(password,salt,64)) as Buffer;
  return timingSafeEqual(computed,Buffer.from(digest,'hex'))&&valid;
}
