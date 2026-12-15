import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {database} from './db';
const lifetime=12*60*60*1000;
const digest=(token:string)=>createHash('sha256').update(token).digest('hex');
const binding=(secret:string,token:string)=>createHmac('sha256',secret).update(token).digest('hex');
type Session={hash:string;expires:number;binding:string};
function active(){return database().setting<Session[]>('sessions',[]).filter(s=>s.expires>Date.now());}
export function createSession(secret:string){
 const token=randomBytes(32).toString('base64url');
 const sessions=active().slice(-99);
 sessions.push({hash:digest(token),expires:Date.now()+lifetime,binding:binding(secret,token)});
 database().setSetting('sessions',sessions);return token;
}
export function validSession(token:string|undefined,secret:string){
 if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return false;
 const session=active().find(s=>s.hash===digest(token));
 return !!session&&timingSafeEqual(Buffer.from(session.binding,'hex'),Buffer.from(binding(secret,token),'hex'));
}
export function revokeSession(token:string|undefined){if(token)database().setSetting('sessions',active().filter(s=>s.hash!==digest(token)));}
export const sessionMaxAge=lifetime/1000;
