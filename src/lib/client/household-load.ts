import {SessionExpired} from './outbox';

// A dropped connection must not mask the other endpoint denying access.
// Keep transport failures as values until both responses arrive, but act on
// a 401 immediately. Bound the wait for a stalled connection at startup.
export async function loadHousehold():Promise<[Response,Response]>{
 const controller=new AbortController();
 const deadline=setTimeout(()=>controller.abort(),10_000);
 async function read(path:string){
  let response:Response;
  try{response=await fetch(path,{signal:controller.signal});}
  catch(error){return {error};}
  if(response.status===401){
   controller.abort();
   throw new SessionExpired();
  }
  return response;
 }
 try{
  const [profile,care]=await Promise.all([read('/api/profile'),read('/api/care?view=journal')]);
  if('error' in profile)throw profile.error;
  if('error' in care)throw care.error;
  return [profile,care];
 }finally{clearTimeout(deadline);}
}
