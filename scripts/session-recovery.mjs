import {localState} from './queued-reconnect.mjs';
import assert from 'node:assert/strict';

// Populate one more synthetic record than fits in one HTTP batch.
// Clone the actual persisted offer so the test covers the current format.
async function extendQueue(page){
 await page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('petigree-outbox',2);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('requests','readwrite');
   const store=tx.objectStore('requests'),read=store.getAll();
   read.onsuccess=()=>{
    const [row]=read.result;
    for(let i=1;i<=24;i++){
     store.add({...row,eventId:crypto.randomUUID(),expected:row.expected+i,
      action:{...row.action,id:crypto.randomUUID()}});
    }
   };
   tx.oncomplete=()=>{db.close();resolve();};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }));
}

// Simulate a trusted restart after session revocation. The profile request
// fails before the server can return the journal's actual denial.
export async function checkSessionRecovery(browser,origin,password){
 const context=await browser.newContext({serviceWorkers:'block'});
 try{
  const page=await context.newPage();
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.goto(origin);
  await page.getByLabel('Household password').fill(password);
  await button('Sign in').click();
  await page.locator('.food:enabled').first().waitFor();
  await button('Settings').click();
  await button('Enable offline restart').click();
  await button('Remove local feeding copy').click({trial:true});
  await button('Feeding').click();
  const url=origin+'/api/ledger';
  const read=async()=>await (await context.request.get(url)).json();
  const before=await read();
  assert(before.events.length);
  await page.route(url,route=>route.abort('failed'));
  const bonus=page.locator('section').filter({has:page.getByRole('heading',{name:'Bonus',exact:true})});
  await bonus.locator('.food').filter({hasText:'Licky'}).click();
  await button('Retry sync').click({trial:true});
  await page.goto(origin+'/login');
  await page.unroute(url);
  await extendQueue(page);
  const {ids,revision}=await localState(page);
  assert.equal(ids.length,25);
  assert.equal(revision,before.revision);
  assert.equal((await context.request.post(origin+'/api/session/logout',{headers:{origin}})).status(),204);

  const profile=origin+'/api/profile',journal=origin+'/api/care?view=journal';
  const failed=page.waitForEvent('requestfailed',request=>request.url()===profile);
  await page.route(profile,route=>route.abort('connectionfailed'));
  await page.route(url=>url.href===journal,async route=>{await failed;await route.continue();});
  const denial=page.waitForResponse(response=>response.url()===journal);
  await page.goto(origin+'/offline-shell',{waitUntil:'commit'});
  assert.equal((await denial).status(),401);
  await page.waitForURL(origin+'/login',{timeout:4000});
  await page.unrouteAll();
  const retained={ids,revision:undefined,expires:undefined};
  assert.deepEqual(await localState(page),retained);

  // A restored server can have the same revision number as the original.
  // A fresh login has no trusted snapshot to compare against this response.
  const fork=structuredClone(before);
  fork.events.at(-1).id='different-event-at-same-revision';
  let posts=0;
  await page.route(url,route=>{
   if(route.request().method()==='POST'){posts++;return route.abort('failed');}
   return route.fulfill({json:fork});
  });
  await page.getByLabel('Household password').fill(password);
  await button('Sign in').click();
  await page.getByRole('alert').filter({hasText:'Server history differs'}).waitFor({timeout:8000});
  assert.equal(posts,0);
  assert.equal(await page.locator('.food:enabled').count(),0);
  assert.equal(await button('Review pending entries').count(),0);
  assert.deepEqual(await localState(page),retained);
  assert.equal((await read()).revision,before.revision);

  // Accept one group but cut transport before the next. The final record
  // must now depend on the acknowledged group even without a trusted copy.
  await page.unroute(url);
  const interrupted=page.waitForEvent('requestfailed',r=>r.url()===url&&r.method()==='POST');
  await page.route(url,route=>{
   if(route.request().method()==='POST'&&++posts>1)return route.abort('failed');
   return route.continue();
  });
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await interrupted;
  const partial=await read();
  assert.equal(partial.revision,before.revision+24);
  assert.deepEqual((await localState(page)).ids,[ids[24]]);
  partial.events.at(-1).id='alternate-acknowledgment';
  await page.unroute(url);
  await page.route(url,route=>{
   if(route.request().method()==='POST'){posts++;return route.abort('failed');}
   return route.fulfill({json:partial});
  });
  await page.reload();
  await page.getByRole('alert').filter({hasText:'Server history differs'}).waitFor({timeout:8000});
  assert.equal(posts,2);
  assert.deepEqual((await localState(page)).ids,[ids[24]]);
  await page.unroute(url);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.getByText('Synchronized',{exact:true}).waitFor({timeout:12000});
  const after=await read();
  assert.equal(after.revision,before.revision+ids.length);
  assert.deepEqual(after.events.slice(-ids.length).map(event=>event.id),ids);
  assert.deepEqual(await localState(page),{...retained,ids:[]});
 }finally{await context.close();}
}
