import {SessionExpired} from './outbox';

// A denied private request invalidates trusted access immediately. The
// component must never interpret a login response as a successful write.
export function privateRequest(expire:()=>Promise<void>):typeof fetch{
 return async (input,init)=>{
  const response=await fetch(input,init);
  if(response.status!==401)return response;
  await expire();
  throw new SessionExpired();
 };
}
