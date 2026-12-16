/// <reference lib="webworker" />
import {immutable,assets as files} from '$app/manifest';
import {version} from '$app/env';
const worker=globalThis as unknown as ServiceWorkerGlobalScope;
const cacheName='petigree-static-'+version;
const assets=[...immutable,...files].map(file=>'/'+file.path).filter(path=>!path.endsWith('.map'));
const shell='/offline-shell';
const gatewayErrors=new Set([502,503,504]);

worker.addEventListener('install',event=>{
 // A redirect to a sign-in page must never become the offline shell.
 const requests=[...assets,shell].map(path=>new Request(path,{credentials:'omit',redirect:'error'}));
 event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(requests)));
});
worker.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('petigree-static-')&&key!==cacheName)await caches.delete(key);await worker.clients.claim();})());});

async function fallback(path:string){
 const cache=await caches.open(cacheName);
 return await cache.match(path)??new Response('Offline',{status:503});
}

// Only the two small application entry documents get a deadline. A private
// report, export or sign-in page must never be replaced by the feeding UI.
async function enter(request:Request){
 const controller=new AbortController();
 const deadline=setTimeout(()=>controller.abort(),5000);
 const cancel=()=>controller.abort();
 request.signal.addEventListener('abort',cancel,{once:true});
 try{
  const response=await fetch(request,{signal:controller.signal,redirect:'manual'});
  if(response.type==='opaqueredirect'||response.redirected)return response;
  if(gatewayErrors.has(response.status)){
   void response.body?.cancel().catch(()=>{});
   return fallback(shell);
  }
  // Headers can arrive while the document body stalls. Keep the original
  // response and its security headers intact for successful navigations.
  if(response.status===200)await response.clone().arrayBuffer();
  return response;
 }catch(error){
  if(request.signal.aborted)throw error;
  return fallback(shell);
 }finally{
  clearTimeout(deadline);
  request.signal.removeEventListener('abort',cancel);
 }
}

worker.addEventListener('fetch',event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==worker.location.origin)return;
 if(request.mode==='navigate'){
  event.respondWith(url.pathname==='/'||url.pathname===shell
   ? enter(request)
   : fetch(request).catch(()=>fallback('/offline.html')));
  return;
 }
 if(!assets.includes(url.pathname))return;
 // Never cache private HTML, API responses or credentials.
 event.respondWith((async()=>{const cache=await caches.open(cacheName);return await cache.match(request)||fetch(request);})());
});
