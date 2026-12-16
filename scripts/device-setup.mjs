import assert from 'node:assert/strict';
import {localState} from './queued-reconnect.mjs';

export async function checkDeviceSetup(page,setMode){
 const setup=page.getByRole('region',{name:'Device setup'});
 const button=name=>page.getByRole('button',{name,exact:true});
 const present=setup.getByText('Offline app files present.',{exact:true});
 const saved=setup.getByText(/Feeding copy saved/);
 await setup.getByText('Open Petigree as an app',{exact:true}).waitFor();
 await present.waitFor({timeout:6000});
 await saved.waitFor();
 const before=await localState(page);
 assert.equal(await setup.locator('time').getAttribute('datetime'),new Date(before.expires).toISOString());

 // Lose the launch document and a real compiled chunk, keeping IndexedDB.
 const chunk=await page.evaluate(async()=>{
  const name=(await caches.keys()).find(k=>k.startsWith('petigree-static-'));
  const cache=await caches.open(name);
  const url=(await cache.keys()).find(r=>r.url.endsWith('.js')).url;
  if(!await cache.delete('/offline-shell')||!await cache.delete(url))throw Error('No test cache');
  return url;
 });
 await button('Check offline setup').click();
 await setup.getByText(/Offline app files missing/).waitFor();
 setMode('changed-build');
 await button('Repair app files').click();
 await setup.getByText(/Could not verify offline app files/).waitFor();
 assert.equal(await page.evaluate(async()=>!!await caches.match('/offline-shell')),false);
 setMode('repair');
 await button('Repair app files').click();
 await present.waitFor();
 setMode('online');
 assert(await page.evaluate(async url=>!!await caches.match(url)&&!!await caches.match('/offline-shell'),chunk));
 assert.deepEqual(await localState(page),before);

 // A cache key is not proof of a usable file. Simulate a gateway error
 // previously cached as a successful script response and try repairing it
 // through the same gateway before restoring the actual compiled script.
 await page.evaluate(async url=>{
  const name=(await caches.keys()).find(k=>k.startsWith('petigree-static-'));
  await (await caches.open(name)).put(url,new Response('<html>Synthetic error</html>',{
   headers:{'content-type':'text/html'}
  }));
 },chunk);
 await button('Check offline setup').click();
 await setup.getByText(/Offline app files missing/).waitFor();
 setMode('substituted-script');
 await button('Repair app files').click();
 await setup.getByText(/Could not verify offline app files/).waitFor();
 setMode('repair');
 await button('Repair app files').click();
 await present.waitFor();
 setMode('online');
 assert.match(await page.evaluate(async url=>(await caches.match(url)).headers.get('content-type'),chunk),/javascript/i);
 assert.deepEqual(await localState(page),before);

 // A missing local copy must require explicit consent again. Repairing
 // public files or checking the cache must never grant feeding access.
 await page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('petigree-outbox',2);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   const tx=db.transaction('snapshot','readwrite');
   tx.objectStore('snapshot').delete('feeding');
   tx.oncomplete=()=>{db.close();resolve();};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }));
 await button('Check offline setup').click();
 await setup.getByText('No active feeding copy for offline restart.',{exact:true}).waitFor();
 await button('Enable offline restart').waitFor();
 assert.equal((await localState(page)).expires,undefined);
 await button('Enable offline restart').click();
 await saved.waitFor();
 assert((await localState(page)).expires<=before.expires);
 console.log('Device setup detected eviction, rejected mismatched shell and restored public files without renewing trust');
}
