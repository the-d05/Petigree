/// <reference lib="webworker" />
import {immutable,assets as files} from '$app/manifest';
import {version} from '$app/env';
import {validPublicFile} from './lib/client/public-file';
const worker=globalThis as unknown as ServiceWorkerGlobalScope;
const cacheName='petigree-static-'+version;
const assets=[...immutable,...files].map(file=>'/'+file.path).filter(path=>!path.endsWith('.map'));
const shell='/offline-shell';
const required=[shell,...assets];
const gatewayErrors=new Set([502,503,504]);

worker.addEventListener('install',event=>{
 // Refuse an incomplete or substituted public bundle before activation.
 event.waitUntil(caches.open(cacheName).then(cache=>downloadFiles(cache,required)));
});
worker.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('petigree-static-')&&key!==cacheName)await caches.delete(key);await worker.clients.claim();})());});

async function missingFiles(cache:Cache){
 const missing:string[]=[];
 for(let i=0;i<required.length;i+=6){
  const group=required.slice(i,i+6);
  const bad=await Promise.all(group.map(async path=>validPublicFile(path,await cache.match(path),version)?undefined:path));
  for(const path of bad)if(path)missing.push(path);
 }
 return missing;
}

// Use the same validation during first install and repair. Never populate
// the cache from a redirected, authenticated or incorrectly typed response.
async function downloadFiles(cache:Cache,paths:string[],signal?:AbortSignal){
 const requests=paths.map(path=>new Request(path,{credentials:'omit',redirect:'error',cache:'no-store',signal}));
 for(let i=0;i<requests.length;i+=6){
  await Promise.all(requests.slice(i,i+6).map(async request=>{
   const response=await fetch(request);
   const path=new URL(request.url).pathname;
   if(!validPublicFile(path,response,version))throw Error('Unexpected offline file');
   await cache.put(request,response);
  }));
 }
}

// Repair only entries from this worker's public manifest. A tab cannot
// supply URLs, renew device trust or touch pending feeding records.
async function inspectFiles(repair:boolean){
 const cache=await caches.open(cacheName);
 const missing=await missingFiles(cache);
 if(!missing.length)return 'present';
 if(!repair)return 'missing';
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),12000);
 try{
  await downloadFiles(cache,missing,controller.signal);
  return (await missingFiles(cache)).length?'missing':'present';
 }finally{clearTimeout(timer);controller.abort();}
}

worker.addEventListener('message',event=>{
 const port=event.ports[0];
 if(!port||event.data?.type!=='petigree-offline-files')return;
 if(event.data.version!==version){port.postMessage('outdated');return;}
 event.waitUntil(inspectFiles(event.data.repair===true).then(
  status=>port.postMessage(status),()=>port.postMessage('failed')
 ));
});

async function fallback(path:string){
 const cache=await caches.open(cacheName);
 const response=await cache.match(path);
 if(response&&validPublicFile(path,response,version))return response;
 return new Response('Offline',{status:503});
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
 event.respondWith((async()=>{const cache=await caches.open(cacheName);const cached=await cache.match(request);return cached&&validPublicFile(url.pathname,cached,version)?cached:fetch(request);})());
});
