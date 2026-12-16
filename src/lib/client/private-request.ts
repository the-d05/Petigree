import {accessDenied,apiFetch} from './api-fetch';
import {SessionExpired} from './outbox';

// A denied private request invalidates trusted access immediately. The
// component must never interpret a login response as a successful write.
export function privateRequest(expire:()=>Promise<void>):typeof fetch{
 return async (input,init)=>{
  const response=await apiFetch(input,init);
  if(!accessDenied(response))return response;
  await expire();
  throw new SessionExpired();
 };
}
