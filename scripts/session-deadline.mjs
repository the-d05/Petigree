import assert from 'node:assert/strict';
import {localState} from './queued-reconnect.mjs';

// The browser suite leaves one unobserved breakfast for the correction dialog.
export async function checkSessionDeadline(browser,origin,password){
 const authorization='Basic '+Buffer.from('petigree:'+password).toString('base64');
 for(const offline of [true,false]){
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
   const login=await context.request.post(origin+'/api/session/login',{headers:{origin,authorization}});
   assert.equal(login.status(),204);
   const page=await context.newPage();
   page.setDefaultTimeout(8000);
   const button=name=>page.getByRole('button',{name,exact:true});
   const header='x-petigree-session-remaining-ms';
   if(offline)await page.route(origin+'/api/profile',async route=>{
    const response=await route.fetch();
    assert(Number(response.headers()[header])>0);
    await route.fulfill({response,headers:{...response.headers(),[header]:'90000'}});
   });
   // Simulate only the display query. Actual launcher acceptance needs Android.
   if(offline)await page.addInitScript(()=>{
    const original=window.matchMedia.bind(window);
    window.matchMedia=query=>original(query==='(display-mode: standalone)'?'all':query);
   });
   await page.goto(origin);
   await page.locator('.food:enabled').first().waitFor();
   await button('Settings').click();
   const setup=page.getByRole('region',{name:'Device setup'});
   if(offline)await setup.getByText('Running in a standalone app window.').waitFor();
   await setup.getByText(/Offline launch unavailable/).waitFor();
   await button('Enable offline restart').click();
   await button('Remove local feeding copy').click({trial:true});
   await setup.getByText(/Feeding copy saved/).waitFor();
   await setup.getByText(/Offline launch unavailable/).waitFor();
   if(offline){
    const {expires}=await localState(page);
    const remaining=expires-await page.evaluate(()=>Date.now());
    assert(remaining>0&&remaining<=90000);
    await button('Feeding').click();
    await context.setOffline(true);
    const bonus=page.locator('section').filter({has:page.getByRole('heading',{name:'Bonus',exact:true})});
    await bonus.locator('.food').filter({hasText:'Licky'}).click();
    await button('Retry sync').click({trial:true});
   }
   await button('Journal').click();
   await page.getByRole('button',{name:/Paté.*unknown/}).first().click();
   const dialog=page.getByRole('dialog',{name:'Adjust recorded consumption'});
   await dialog.waitFor();
   const {ids}=await localState(page);
   if(offline){
    assert.equal(ids.length,1);
    // Simulate resume after sleep, before the next polling tick.
    await page.evaluate(()=>{
     const now=Date.now;
     Date.now=()=>now()+120000;
     document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.getByRole('alert').filter({hasText:'Session ended'}).waitFor({timeout:3000});
   }else{
    // Revoke on the server without a sibling tab broadcasting sign-out.
    const denied=page.waitForResponse(r=>r.url()===origin+'/api/session/status'&&r.status()===401);
    const logout=await context.request.post(origin+'/api/session/logout',{headers:{origin}});
    assert.equal(logout.status(),204);
    await denied;
    await page.waitForURL(origin+'/login');
   }
   assert.equal(await dialog.count(),0);
   assert.equal(await button('Journal').count(),0);
   assert.deepEqual(await localState(page),{ids,revision:undefined,expires:undefined});
  }finally{await context.close();}
 }
}
