import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function testSelectiveConflict(browser,origin,password){
 const local=await browser.newContext({viewport:{width:800,height:1100}});
 const remote=await browser.newContext();
 try{
  const page=await local.newPage(),other=await remote.newPage();
  for(const tab of [page,other]){
   await tab.goto(origin);
   await tab.getByLabel('Household password').fill(password);
   await tab.getByRole('button',{name:'Sign in'}).click();
   await tab.waitForURL(origin+'/');
  }
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Enable offline restart'}).click();
  await page.getByRole('button',{name:'Remove local feeding copy'}).waitFor();
  await page.getByRole('button',{name:'Feeding',exact:true}).click();
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const read=async()=>await (await remote.request.get(origin+'/api/ledger')).json();
  const before=await read();
  const profile=await (await remote.request.get(origin+'/api/profile')).json();
  await local.setOffline(true);
  const bonus=page.locator('section').filter({has:page.getByRole('heading',{name:'Bonus',exact:true})});
  await bonus.locator('.food').filter({hasText:'Licky'}).click();
  await page.getByText('1 pending record(s).',{exact:false}).waitFor();
  await bonus.locator('.food').filter({hasText:'Treats'}).click();
  await page.getByRole('spinbutton',{name:'Pieces (whole count)'}).fill('3');
  await page.getByRole('button',{name:'Record',exact:true}).click();
  await page.getByText('2 pending record(s).',{exact:false}).waitFor();
  const queue=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('petigree-outbox',2);
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{const db=open.result;const req=db.transaction('requests').objectStore('requests').getAll();req.onsuccess=()=>{db.close();resolve(req.result);};req.onerror=()=>{db.close();reject(req.error);};};
  }));
  const entries=await queue();
  const bad=entries.find(e=>e.action.food.category==='lickable'),good=entries.find(e=>e.action.food.category==='chase');
  assert(bad&&good);
  await page.reload();
  await page.getByText('2 pending record(s).',{exact:false}).waitFor();
  const {id,category,kcalPerServing,adequacy,verified}=profile.foods.lickable;
  // The later remote serving makes only the older local Licky offer invalid.
  const remoteId=randomUUID(),remoteEvent=randomUUID();
  const at=new Date(Math.max(Date.now(),Date.parse(bad.at)+1)).toISOString();
  const result=await remote.request.post(origin+'/api/ledger',{headers:{origin},data:{generation:before.generation,eventId:remoteEvent,expected:before.revision,at,action:{type:'serve',id:remoteId,petId:'default',meal:'bonus',food:{id,category,kcalPerServing,adequacy,verified},offered:1}}});
  assert.equal(result.status(),200,await result.text());
  let server=await read();
  await local.setOffline(false);
  const review=page.getByRole('button',{name:'Review pending entries'});
  await review.waitFor({timeout:15000});
  await page.getByText('Review required',{exact:true}).waitFor();
  await page.getByText(/Totals and planning paused/).waitFor();
  assert.equal(await page.locator('.summary').count(),0);
  assert.equal(await page.getByRole('heading',{name:'Remaining-day plan reference'}).count(),0);
  assert.equal(await page.locator('.food').filter({hasText:'Suggested'}).count(),0);
  await review.click();
  const region=page.getByRole('region',{name:'Review pending feeding records'});
  await region.getByRole('alert').filter({hasText:'Serving predates a later serving'}).waitFor();
  const apply=region.getByRole('button',{name:'Apply reviewed entries'});
  assert(await apply.isDisabled());
  await region.getByRole('button',{name:'Cancel review'}).click();
  assert.deepEqual(await queue(),entries);
  assert.equal((await read()).revision,server.revision);
  await review.click();
  await region.locator('fieldset').filter({hasText:'Offer 1 Licky'}).getByRole('checkbox').check();
  assert(await apply.isEnabled());
  // Simulate another tab modifying a reviewed queue row during the review.
  // The transaction must reject the stale review without discarding anything.
  await page.evaluate(id=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('petigree-outbox',2);
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{const db=open.result,tx=db.transaction('requests','readwrite'),store=tx.objectStore('requests'),get=store.get(id);
    get.onsuccess=()=>store.put({...get.result,expected:get.result.expected+1});
    tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};};
  }),good.eventId);
  const changedQueue=await queue();
  page.once('dialog',dialog=>dialog.accept());
  await apply.click();
  await page.getByRole('alert').filter({hasText:'Pending records changed. Review again.'}).waitFor();
  assert.deepEqual(await queue(),changedQueue);
  assert.equal((await read()).revision,server.revision);
  await review.click();
  await region.locator('fieldset').filter({hasText:'Offer 1 Licky'}).getByRole('checkbox').check();
  // An unrelated server write during review must also invalidate the preview.
  const dry=profile.foods.dry;
  const extraId=randomUUID();
  const changedServer=await remote.request.post(origin+'/api/ledger',{headers:{origin},data:{generation:server.generation,eventId:randomUUID(),expected:server.revision,at:new Date().toISOString(),action:{type:'serve',id:extraId,petId:'default',meal:'bonus',food:{id:dry.id,category:dry.category,kcalPerServing:dry.kcalPerServing,adequacy:dry.adequacy,verified:dry.verified},offered:1,dryMode:'top-up'}}});
  assert.equal(changedServer.status(),200,await changedServer.text());
  server=await read();
  page.once('dialog',dialog=>dialog.accept());
  await apply.click();
  await page.getByRole('alert').filter({hasText:'Server history changed. Review again.'}).waitFor();
  assert.deepEqual(await queue(),changedQueue);
  assert.equal((await read()).revision,server.revision);
  await review.click();
  await region.locator('fieldset').filter({hasText:'Offer 1 Licky'}).getByRole('checkbox').check();
  // Expire the *local* session after the server recheck, at the last
  // IndexedDB read before discard. Keep the real cookie for a fresh reload.
  await page.evaluate(()=>{
   const get=IDBObjectStore.prototype.get;
   IDBObjectStore.prototype.get=function(...args){
    const request=get.apply(this,args);
    const tx=this.transaction;
    if(this.name==='snapshot'&&tx.mode==='readwrite'&&tx.objectStoreNames.contains('requests')){
     IDBObjectStore.prototype.get=get;
     request.addEventListener('success',()=>{
      const now=Date.now;
      Date.now=()=>now()+13*60*60*1000;
     },{once:true});
     tx.addEventListener('abort',()=>{window.expiredReviewAborted=true;});
    }
    return request;
   };
  });
  page.once('dialog',dialog=>dialog.accept());
  await apply.click();
  await page.getByRole('alert').filter({hasText:'Session ended'}).waitFor({timeout:5000});
  await page.waitForFunction(()=>window.expiredReviewAborted===true,null,{timeout:5000});
  assert.deepEqual(await queue(),changedQueue,'Expiry must preserve both complete queue payloads');
  assert.equal((await read()).revision,server.revision);
  await page.reload();
  await review.click({timeout:15000});
  await region.getByRole('alert').filter({hasText:'Serving predates a later serving'}).waitFor();
  assert.equal(await region.getByRole('checkbox',{checked:true}).count(),0);
  assert.deepEqual(await queue(),changedQueue);
  await region.locator('fieldset').filter({hasText:'Offer 1 Licky'}).getByRole('checkbox').check();
  page.once('dialog',dialog=>dialog.accept());
  await apply.click();
  await page.getByRole('status').filter({hasText:'pending record(s)'}).waitFor({state:'detached',timeout:15000});
  await page.locator('.summary').waitFor();
  await page.getByRole('heading',{name:'Remaining-day plan reference'}).waitFor();
  const after=await read();
  assert.equal(after.revision,server.revision+1);
  assert(after.events.some(e=>e.id===good.eventId));
  assert(!after.events.some(e=>e.id===bad.eventId));
  assert.deepEqual(after.records[remoteId],server.records[remoteId]);
  assert.deepEqual(after.records[extraId],server.records[extraId]);
  assert.equal(after.records[good.action.id].consumed,3);
  assert.deepEqual(await queue(),[]);
  await page.reload();
  assert.equal((await read()).revision,after.revision);
 }finally{await local.close();await remote.close();}
}
