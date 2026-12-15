/// <reference lib="webworker" />
import {immutable,assets as files} from '$app/manifest';
import {version} from '$app/env';
const worker=globalThis as unknown as ServiceWorkerGlobalScope;
const cacheName='petigree-static-'+version;
const assets=[...immutable,...files].map(file=>'/'+file.path).filter(path=>!path.endsWith('.map'));
worker.addEventListener('install',event=>{event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...assets,'/offline-shell'])));});
worker.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('petigree-static-')&&key!==cacheName)await caches.delete(key);await worker.clients.claim();})());});
worker.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method==='GET'&&url.origin===worker.location.origin&&event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(async()=>{const cache=await caches.open(cacheName);return await cache.match(url.pathname==='/'||url.pathname==='/offline-shell'?'/offline-shell':'/offline.html')||new Response('Offline',{status:503});}));return;}
 if(event.request.method!=='GET'||url.origin!==worker.location.origin||!assets.includes(url.pathname))return;
 // Never cache private HTML, API responses or credentials.
 event.respondWith((async()=>{const cache=await caches.open(cacheName);return await cache.match(event.request)||fetch(event.request);})());
});
