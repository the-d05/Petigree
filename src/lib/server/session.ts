import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {database} from './db';
export const sessionMaxAge=12*60*60;
const digest=(token:string)=>createHash('sha256').update(token).digest('hex');
const binding=(secret:string,token:string)=>createHmac('sha256',secret).update(token).digest('hex');
type Session={hash:string;expires:number;binding:string};
function active(){return database().setting<Session[]>('sessions',[]).filter(s=>s.expires>Date.now());}

// Rotation and pruning share one write lock. A second connection cannot
// reintroduce a revoked session between the read and the write.
export function createSession(secret:string,previous?:string){
 const token=randomBytes(32).toString('base64url');
 const replaced=previous?digest(previous):undefined;
 const db=database();
 return db.transaction(()=>{
  const sessions=active().filter(s=>s.hash!==replaced).slice(-99);
  sessions.push({hash:digest(token),expires:Date.now()+sessionMaxAge*1000,binding:binding(secret,token)});
  db.setSetting('sessions',sessions);
  return token;
 });
}
export function validSession(token:string|undefined,secret:string){
 if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return false;
 const hash=digest(token);
 const session=active().find(s=>s.hash===hash);
 return !!session&&/^[a-f0-9]{64}$/.test(session.binding)&&
  timingSafeEqual(Buffer.from(session.binding,'hex'),Buffer.from(binding(secret,token),'hex'));
}
export function revokeSession(token:string|undefined){
 if(!token)return;
 const hash=digest(token),db=database();
 db.transaction(()=>db.setSetting('sessions',active().filter(s=>s.hash!==hash)));
}
