// A trusted copy may expire sooner than the cookie, never later.
export const sessionMaxAge = 12 * 60 * 60;
export const lifetimeHeader = 'x-petigree-session-remaining-ms';

export function localDeadline(remaining:string|null,requestedAt:number){
 if(!remaining||!/^\d{1,8}$/.test(remaining))return 0;
 const ms=Number(remaining);
 if(!Number.isSafeInteger(requestedAt)||ms<=0||ms>sessionMaxAge*1000)return 0;
 // Measure from the start of the request, so transit time cannot add access.
 return requestedAt+ms;
}
export function validTrust(expires:number,now=Date.now()){
 return Number.isSafeInteger(expires)&&expires>now&&expires-now<=sessionMaxAge*1000;
}
