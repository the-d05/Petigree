// Short connection deadline, longer transfer allowance for full ledgers and
// attachments. Keep the total deadline alive after fetch resolves headers.
// Never retry writes here. Only the durable outbox knows their identity.
export const responseWaitMs=10_000;
export const transferWaitMs=60_000;
// Private API endpoints never redirect. An access gateway may send the
// browser to a sign-in page. Do not interpret that as an offline transport.
export function accessDenied(response:Response){
 return response.status===401||response.status===403||response.type==='opaqueredirect'||response.redirected;
}

export const apiFetch:typeof fetch=async(input,init={})=>{
 const url=typeof input==='string'?input:input instanceof URL?input.href:input.url;
 const upload=init.body instanceof FormData;
 const ledger=url.split('?')[0].endsWith('/api/ledger');
 const supplied=init.signal??(input instanceof Request?input.signal:undefined);
 const waiting=new AbortController();
 const signals=[waiting.signal,AbortSignal.timeout(ledger||upload?transferWaitMs:15_000)];
 if(supplied)signals.push(supplied);
 const signal=AbortSignal.any(signals);
 const timer=setTimeout(()=>waiting.abort(),upload?transferWaitMs:responseWaitMs);
 try{return await fetch(input,{...init,redirect:'manual',signal});}
 finally{clearTimeout(timer);}
};
