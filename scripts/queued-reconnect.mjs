import assert from 'node:assert/strict';

export async function localState(page){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('petigree-outbox',2);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction(['requests','snapshot']);
   const requests=tx.objectStore('requests').getAll();
   const snapshot=tx.objectStore('snapshot').get('feeding');
   tx.onabort=()=>{db.close();reject(tx.error);};
   tx.oncomplete=()=>{
    db.close();
    const ids=requests.result.sort((a,b)=>a.expected-b.expected).map(row=>row.eventId);
    resolve({ids,revision:snapshot.result?.ledger.revision,expires:snapshot.result?.expires});
   };
  };
 }));
}

// Fail API transport only. All engines can load the public shell, and none
// depends on navigator.onLine or service worker interception for this check.
export async function checkQueuedReconnect(page,origin){
 const button=name=>page.getByRole('button',{name,exact:true});
 const dinner=page.locator('section').filter({has:page.getByRole('heading',{name:'Dinner',exact:true})});
 const ledger=async()=>await (await page.context().request.get(origin+'/api/ledger')).json();
 const before=await ledger();
 await page.goto(origin);
 await button('Settings').click();
 await button('Enable offline restart').click();
 await button('Remove local feeding copy').click({trial:true});
 await button('Feeding').click();
 const api=origin+'/api/**';
 await page.route(api,route=>route.abort('failed'));
 for(const food of ['Paté','Licky']){
  const serve=dinner.getByRole('button',{name:food+' serve',exact:true});
  if(food==='Licky'){
   // A second failed local write must not borrow the first one's saved status.
   const prior=await localState(page);
   assert.equal(prior.ids.length,1);
   await page.evaluate(()=>{
    const add=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(...args){
     if(this.name!=='requests')return add.apply(this,args);
     IDBObjectStore.prototype.add=add;
     throw new DOMException('Synthetic storage limit','QuotaExceededError');
    };
   });
   await serve.click();
   await page.getByRole('alert').filter({hasText:'Feeding change not saved'}).waitFor();
   assert.deepEqual(await localState(page),prior);
   assert(await serve.isEnabled());
  }
  await serve.click();
  await button('Retry sync').click({trial:true});
 }
 const saved=await localState(page);
 assert.equal(saved.ids.length,2);
 assert.equal(saved.revision,before.revision);
 await page.goto(origin+'/offline-shell');
 await page.getByText('2 pending record(s).',{exact:false}).waitFor();
 await page.getByText('Saved locally',{exact:true}).waitFor();
 for(const food of ['Paté','Licky']){
  await dinner.getByRole('button',{name:food+' served; hold to adjust',exact:true}).waitFor();
 }
 assert.deepEqual(await localState(page),saved);
 assert.equal((await ledger()).revision,before.revision);
 await page.unroute(api);
 // Partial service failure: authentication, profile and history work, but
 // the ledger is unavailable. A trusted cold start must still show the queue.
 const ledgerUrl=origin+'/api/ledger';
 let posts=0;
 await page.route(ledgerUrl,route=>{
  if(route.request().method()==='POST')posts++;
  return route.fulfill({status:503,body:'Synthetic temporary outage'});
 });
 await page.reload();
 await page.getByText('2 pending record(s).',{exact:false}).waitFor();
 await page.getByText(/Offline\. Feeding changes/).waitFor();
 await dinner.getByRole('button',{name:'Licky served; hold to adjust',exact:true}).click({trial:true});
 assert.equal(posts,0);
 assert.deepEqual(await localState(page),saved);
 await page.unroute(ledgerUrl);
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await page.getByText('Synchronized',{exact:true}).waitFor({timeout:12000});
 const after=await ledger();
 assert.equal(after.revision,before.revision+2);
 assert.deepEqual(after.events.slice(-2).map(event=>event.id),saved.ids);
 assert.deepEqual(await localState(page),{ids:[],revision:after.revision,expires:saved.expires});
}
