// Synthetic browser-only fault injection at the boundary between a successful
// HTTP write and the IndexedDB commit. Reload removes the injected handler.
import assert from 'node:assert/strict';

async function stored(page){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  const opened=indexedDB.open('petigree-outbox',2);
  opened.onerror=()=>reject(opened.error);
  opened.onsuccess=()=>{
   const db=opened.result,tx=db.transaction(['requests','snapshot']);
   const requests=tx.objectStore('requests').getAll();
   const snapshot=tx.objectStore('snapshot').get('feeding');
   tx.oncomplete=()=>{
    db.close();
    resolve({requests:requests.result,revision:snapshot.result.ledger.revision,expires:snapshot.result.expires});
   };
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }));
}

export async function interruptAcknowledgment(page){
 const before=await stored(page);
 assert.equal(before.requests.length,2);
 await page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   const tx=this.transaction;
   if(this.name==='snapshot'&&tx.objectStoreNames.contains('requests')){
    const result=put.apply(this,args);
    tx.addEventListener('abort',()=>{window.interruptedAck=true;});
    tx.abort();
    return result;
   }
   return put.apply(this,args);
  };
 });
 return async ack=>{
  assert.equal(ack.revision,before.revision+2);
  await page.waitForFunction(()=>window.interruptedAck===true,null,{timeout:5000});
  await page.context().setOffline(true);
  assert.deepEqual(await stored(page),before,'Both local stores must roll back together');
  await page.reload();
  await page.getByText('2 pending record(s).',{exact:false}).waitFor();
  assert.deepEqual(await stored(page),before);
  return async server=>{
   const after=await stored(page);
   assert.equal(server.revision,before.revision+2);
   assert.equal(after.revision,server.revision);
   assert.equal(after.expires,before.expires);
   assert.deepEqual(after.requests,[]);
   for(const entry of before.requests)assert.equal(server.events.filter(e=>e.id===entry.eventId).length,1);
  };
 };
}
