import assert from 'node:assert/strict';

async function copies(page){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('petigree-outbox',2);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   const count=db.transaction('snapshot').objectStore('snapshot').count('feeding');
   count.onsuccess=()=>{db.close();resolve(count.result);};
   count.onerror=()=>{db.close();reject(count.error);};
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
  await page.goto(origin+'/login');
  assert.equal(await copies(page),1);
  assert.equal((await context.request.post(origin+'/api/session/logout',{headers:{origin}})).status(),204);

  const profile=origin+'/api/profile',journal=origin+'/api/care?view=journal';
  const failed=page.waitForEvent('requestfailed',request=>request.url()===profile);
  await page.route(profile,route=>route.abort('connectionfailed'));
  await page.route(url=>url.href===journal,async route=>{await failed;await route.continue();});
  const denial=page.waitForResponse(response=>response.url()===journal);
  await page.goto(origin+'/offline-shell',{waitUntil:'commit'});
  assert.equal((await denial).status(),401);
  await page.waitForURL(origin+'/login',{timeout:4000});
  assert.equal(await copies(page),0,'A failed profile request must not hide journal session expiry');
 }finally{await context.close();}
}
